#!/usr/bin/env node
// Orquestrador de ondas: preparar -> extrair A/B -> cruzar -> verificar gabarito (cego) -> repetidas -> relatório.
// relatorio.status: 'pausada_cota' (pausa de cota ativa ou lote em quota_wait) | 'bloqueada' (há pendencias_humano
// ou erro de lote) | 'incompleta' (nada bloqueado, mas falta etapa/lote) | 'concluida'.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lerEstado, gravarEstado, marcar } from './lib/estado.mjs';
import { rodarGemini as rodarGeminiLib, extrairJson, comRetentativa, CotaEsgotada } from './lib/gemini.mjs';
import * as pdfReal from './lib/pdf.mjs';
import { promptExtracao, promptVerificacao } from './lib/prompts.mjs';
import { cruzar, numerar } from './lib/cruza.mjs';
import { agrupar } from './lib/repetidas.mjs';
import { norm } from './lib/normaliza.mjs';
import { normLetra, limparEnunciado, limparAlternativas, limitarConfianca } from './lib/limpa.mjs';

const ETAPAS = ['preparar', 'extrair', 'cruzar', 'verificar', 'repetidas', 'relatorio'];
const ESPERA_COTA_MS = 5 * 60 * 60 * 1000;
const defaultRodarGemini = (args) => rodarGeminiLib(args);

const lerJson = (c, padrao) => (existsSync(c) ? JSON.parse(readFileSync(c, 'utf8')) : padrao);
const gravarJson = (c, v) => { mkdirSync(join(c, '..'), { recursive: true }); writeFileSync(c, JSON.stringify(v, null, 2) + '\n', 'utf8'); };
const loteId = (l) => `${l.pagIni}-${l.pagFim}`;
const dirProva = (ctx, p) => join(ctx.raiz, ctx.manifesto.onda, p.id);
const lerPlano = (ctx, p) => lerJson(join(dirProva(ctx, p), 'lotes', 'plano.json'), []);
const statusLote = (ctx, provaId, etapa, lote) => ctx.estado.provas?.[provaId]?.[etapa]?.[lote]?.status;
const pausada = (ctx) => Boolean(ctx.estado.retomar_apos);

function validarNome(valor, rotulo) {
  if (typeof valor !== 'string' || !/^[A-Za-z0-9._-]+$/.test(valor) || valor.startsWith('.')) {
    throw new Error(`${rotulo} inválido: ${JSON.stringify(valor)} (use letras, números, ponto, hífen, sublinhado; sem começar com ponto)`);
  }
}

async function pool(tarefas, n, fn, parou) {
  let i = 0;
  const worker = async () => { while (!parou() && i < tarefas.length) await fn(tarefas[i++]); };
  await Promise.all(Array.from({ length: Math.max(1, n) }, worker));
}

// Executa um lote (idempotente): pula se 'done'; trata cota e erro; grava estado a cada lote.
async function executarLote(ctx, provaId, etapa, lote, fazer, salvar) {
  if (statusLote(ctx, provaId, etapa, lote) === 'done') return;
  const grava = (status, extra) => { ctx.estado = marcar(ctx.estado, provaId, etapa, lote, status, extra); gravarEstado(ctx.caminhoEstado, ctx.estado); };
  try {
    const dado = await comRetentativa(fazer, { tentativas: 3, esperaMs: ctx.esperaMs });
    salvar(dado);
    grava('done');
  } catch (e) {
    if (e instanceof CotaEsgotada) {
      if (!ctx.estado.retomar_apos) {
        const agora = ctx.agora();
        ctx.estado = { ...ctx.estado, pausado_em: agora.toISOString(), retomar_apos: new Date(agora.getTime() + ESPERA_COTA_MS).toISOString() };
      }
      grava('quota_wait', { erro: e.message });
    } else {
      grava('error', { erro: e.message });
    }
  }
}

async function chamar(ctx, provaId, pasta, arquivo, pedido) {
  ctx.chamadas++;
  const r = await ctx.rodarGemini({ pasta, pedido: `${pedido}\n\nArquivo a ler: ${arquivo}` });
  const u = ctx.estado.uso?.[provaId] ?? { tokens: 0, segundos: 0 };
  ctx.estado = { ...ctx.estado, uso: { ...ctx.estado.uso, [provaId]: {
    tokens: u.tokens + (Number(r.tokens) || 0),
    segundos: Math.round((u.segundos + (Number(r.segundos) || 0)) * 10) / 10,
  } } };
  return extrairJson(r.resposta);
}

// 1. preparar (falha de uma prova não derruba as outras)
async function preparar(ctx) {
  for (const p of ctx.manifesto.provas) {
    const d = dirProva(ctx, p);
    const plano = join(d, 'lotes', 'plano.json');
    if (existsSync(plano)) continue;
    try {
      const lotes = ctx.pdf.planejarLotes(ctx.pdf.contarPaginas(p.pdf));
      const fatias = await ctx.pdf.fatiarPdf(p.pdf, join(d, 'lotes'), lotes);
      gravarJson(plano, fatias.map((f) => ({ id: loteId(f), arquivo: basename(f.arquivo), pagIni: f.pagIni, pagFim: f.pagFim })));
      ctx.estado = marcar(ctx.estado, p.id, 'preparar', 'tudo', 'done');
    } catch (e) {
      ctx.estado = marcar(ctx.estado, p.id, 'preparar', 'tudo', 'error', { erro: e.message });
    }
    gravarEstado(ctx.caminhoEstado, ctx.estado);
  }
}

// 2. extrair A e B (pag devolvida é relativa ao lote -> vira absoluta e é validada)
async function extrair(ctx) {
  const tarefas = [];
  const arquivos = {};
  for (const variante of ['A', 'B']) {
    for (const p of ctx.manifesto.provas) {
      const cam = join(dirProva(ctx, p), `extracao_${variante}.json`);
      arquivos[`${p.id}|${variante}`] = { cam, dados: lerJson(cam, { variante, lotes: {} }) };
      for (const l of lerPlano(ctx, p)) tarefas.push({ p, variante, l });
    }
  }
  await pool(tarefas, ctx.paralelo, async ({ p, variante, l }) => {
    const arq = arquivos[`${p.id}|${variante}`];
    await executarLote(ctx, p.id, `extrair_${variante}`, l.id,
      async () => {
        const j = await chamar(ctx, p.id, join(dirProva(ctx, p), 'lotes'), l.arquivo, promptExtracao({ pagIni: 1, pagFim: l.pagFim - l.pagIni + 1, variante }));
        if (!Array.isArray(j.questoes)) throw new Error('resposta sem "questoes"');
        return j.questoes.map((q) => ({ ...q, pag: l.pagIni + Number(q.pag) - 1, pag_original: q.pag, lote: l.id }));
      },
      (todas) => {
        const valida = (q) => Number.isInteger(q.pag) && q.pag >= l.pagIni && q.pag <= l.pagFim;
        const questoes = todas.filter(valida).map(({ pag_original, ...q }) => limitarConfianca({ ...q, s: limparEnunciado(q.s), o: limparAlternativas(q.o), g_letra: normLetra(q.g_letra) }));
        const invalidas = todas.filter((q) => !valida(q)).map((q) => q.pag_original ?? null);
        arq.dados.lotes[l.id] = { pagIni: l.pagIni, pagFim: l.pagFim, questoes, invalidas };
        gravarJson(arq.cam, arq.dados);
      });
  }, () => pausada(ctx));
}

const lotesFeitos = (ctx, p, etapa) => {
  const plano = lerPlano(ctx, p);
  return plano.length > 0 && plano.every((l) => statusLote(ctx, p.id, etapa, l.id) === 'done');
};
const achatar = (arq, plano) => plano.flatMap((l) => arq.lotes[l.id]?.questoes ?? []);

// 3. cruzar
function cruzarProva(ctx, p) {
  if (!lotesFeitos(ctx, p, 'extrair_A') || !lotesFeitos(ctx, p, 'extrair_B')) return;
  const d = dirProva(ctx, p);
  const plano = lerPlano(ctx, p);
  const A = achatar(lerJson(join(d, 'extracao_A.json'), { lotes: {} }), plano);
  const B = achatar(lerJson(join(d, 'extracao_B.json'), { lotes: {} }), plano);
  const { consolidado, divergencias } = cruzar(A, B);
  gravarJson(join(d, 'consolidado.json'), numerar(consolidado));
  gravarJson(join(d, 'divergencias.json'), divergencias);
}

// 4. verificação cega: o verificador só recebe {pag, inicio_enunciado, qtd_alt}
function avaliarGabarito(consolidado, divergencias, verifs) {
  const pend = [];
  const add = (pagina, motivo) => { if (!pend.some((x) => x.pagina === pagina && x.motivo === motivo)) pend.push({ pagina, tipo: 'gabarito', motivo }); };
  for (const dv of divergencias) if (dv.tipo === 'gabarito') add(dv.pag, `A e B divergem: ${dv.detalhe}`);
  for (const q0 of consolidado) {
    const q = limitarConfianca(q0);
    const rot = `questão ${q.n ?? q.seq}`;
    if (normLetra(q.g_letra) == null) add(q.pag, `${rot}: sem marca de gabarito`);
    else if (q.g_confianca !== 'alta') add(q.pag, `${rot}: confiança ${q.g_confianca}`);
    const v = verifs[q.seq] ? limitarConfianca(verifs[q.seq]) : verifs[q.seq];
    if (!v) add(q.pag, `${rot}: sem retorno do verificador`);
    else if (normLetra(v.g_letra) !== normLetra(q.g_letra)) add(q.pag, `${rot}: verificador=${normLetra(v.g_letra) ?? 'null'} difere de A/B=${normLetra(q.g_letra) ?? 'null'}`);
    else if (v.g_confianca !== 'alta') add(q.pag, `${rot}: verificador com confiança ${v.g_confianca}`);
  }
  return pend;
}

// Casa respostas do verificador com os itens: primeiro pelo início do enunciado (normalizado), depois por posição.
function casarVerif(itens, verif) {
  const usado = new Set();
  const pref = (t) => norm(t ?? '').slice(0, 40);
  const res = itens.map((it) => {
    const j = verif.findIndex((v, k) => !usado.has(k) && pref(v?.inicio_enunciado) !== '' && pref(v.inicio_enunciado) === pref(it.inicio_enunciado));
    if (j >= 0) usado.add(j);
    return j;
  });
  return res.map((j, k) => {
    if (j >= 0) return verif[j];
    if (verif[k] && !usado.has(k)) { usado.add(k); return verif[k]; }
    return null;
  });
}

async function verificar(ctx) {
  const provas = ctx.manifesto.provas.filter((p) => existsSync(join(dirProva(ctx, p), 'consolidado.json')));
  const cs = provas.map((p) => {
    const d = dirProva(ctx, p);
    const cam = join(d, 'gabarito_verif.json');
    const consolidado = lerJson(join(d, 'consolidado.json'), []);
    const plano = lerPlano(ctx, p);
    const porLote = new Map(plano.map((l) => [l.id, []]));
    for (const q of consolidado) {
      const l = plano.find((x) => q.pag >= x.pagIni && q.pag <= x.pagFim); // sobreposição: 1º lote que contém a página
      if (l) porLote.get(l.id).push(q);
    }
    const lotes = plano.filter((l) => porLote.get(l.id).length);
    return { p, d, cam, consolidado, dados: lerJson(cam, { lotes: {}, pendencias: [], completa: false }), lotes, porLote };
  });
  const tarefas = cs.flatMap((c) => c.lotes.map((l) => ({ c, l })));
  await pool(tarefas, ctx.paralelo, async ({ c, l }) => {
    const qs = c.porLote.get(l.id);
    await executarLote(ctx, c.p.id, 'verificar', l.id,
      async () => {
        const itens = qs.map((q) => ({ pag: q.pag - l.pagIni + 1, inicio_enunciado: String(q.s).slice(0, 80), qtd_alt: (q.o ?? []).length }));
        const j = await chamar(ctx, c.p.id, join(c.d, 'lotes'), l.arquivo, promptVerificacao({ itens }));
        if (!Array.isArray(j.verif)) throw new Error('resposta sem "verif"');
        const casadas = casarVerif(itens, j.verif);
        return qs.map((q, k) => {
          const v = casadas[k];
          return v
            ? limitarConfianca({ ...v, seq: q.seq, pag: q.pag, g_letra: normLetra(v.g_letra) })
            : { seq: q.seq, pag: q.pag, g_letra: null, g_confianca: 'baixa' };
        });
      },
      (itens) => { c.dados.lotes[l.id] = { itens }; gravarJson(c.cam, c.dados); });
  }, () => pausada(ctx));
  for (const c of cs) {
    const completa = c.lotes.every((l) => statusLote(ctx, c.p.id, 'verificar', l.id) === 'done');
    const verifs = {};
    if (completa) for (const lt of Object.values(c.dados.lotes)) for (const it of lt.itens) verifs[it.seq] = it;
    c.dados.completa = completa;
    c.dados.pendencias = completa ? avaliarGabarito(c.consolidado, lerJson(join(c.d, 'divergencias.json'), []), verifs) : [];
    gravarJson(c.cam, c.dados);
  }
}

// Pendências de uma prova, derivadas do estado e dos arquivos (sobrevivem entre execuções).
function pendenciasProva(ctx, p) {
  const out = [];
  const add = (pagina, tipo, motivo) => out.push({ prova: p.id, pagina, tipo, motivo });
  const est = ctx.estado.provas?.[p.id] ?? {};
  const prep = est.preparar?.tudo;
  if (prep?.status === 'error') add(null, 'preparacao', `falha ao preparar o PDF: ${prep.erro}`);
  for (const [etapa, lotes] of Object.entries(est)) {
    if (etapa === 'preparar') continue;
    for (const [lote, v] of Object.entries(lotes)) {
      if (v.status === 'error') add(parseInt(lote, 10), 'extracao', `lote ${lote} (${etapa}): ${v.erro}`);
    }
  }
  for (const variante of ['A', 'B']) {
    const ex = lerJson(join(dirProva(ctx, p), `extracao_${variante}.json`), { lotes: {} });
    for (const [lote, v] of Object.entries(ex.lotes)) {
      for (const pag of v.invalidas ?? []) add(v.pagIni, 'pagina', `lote ${lote} (${variante}): página inválida "${pag}" fora do lote`);
    }
  }
  const plano = lerPlano(ctx, p);
  const ex = { A: lerJson(join(dirProva(ctx, p), 'extracao_A.json'), null), B: lerJson(join(dirProva(ctx, p), 'extracao_B.json'), null) };
  if (ex.A && ex.B) {
    const semCampo = (e, l) => { const qs = e.lotes[l.id]?.questoes ?? []; return qs.length > 0 && qs.every((q) => !Array.isArray(q.numeros_lidos)); };
    for (const l of plano) {
      if (semCampo(ex.A, l) && semCampo(ex.B, l)) add(l.pagIni, 'campo_ausente', `lote ${l.id}: "numeros_lidos" ausente em A e B (o prompt pode ter regredido)`);
    }
  }
  const cons = join(dirProva(ctx, p), 'consolidado.json');
  if (existsSync(cons)) {
    const vistos = new Set();
    for (const dv of lerJson(join(dirProva(ctx, p), 'divergencias.json'), [])) {
      if (dv.tipo === 'gabarito') continue; // gabarito é tratado em avaliarGabarito
      const k = `${dv.pag}|${dv.tipo}|${dv.detalhe}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      add(dv.pag, dv.tipo, String(dv.detalhe).slice(0, 200));
    }
  }
  if (existsSync(cons) && lerJson(cons, []).length === 0) add(null, 'vazia', 'nenhuma questão extraída (A e B)');
  const v = lerJson(join(dirProva(ctx, p), 'gabarito_verif.json'), null);
  if (v?.completa) for (const x of v.pendencias) add(x.pagina, x.tipo, x.motivo);
  return out;
}

// 5. repetidas: dentro da mesma matéria (provas da onda sem pendência) + existentes opcionais
function repetidas(ctx) {
  const prontas = ctx.manifesto.provas.filter((p) => {
    const v = lerJson(join(dirProva(ctx, p), 'gabarito_verif.json'), null);
    return v?.completa && pendenciasProva(ctx, p).length === 0;
  });
  const existentes = ctx.manifesto.existentes_json ? lerJson(ctx.manifesto.existentes_json, []) : [];
  for (const materia of new Set(prontas.map((p) => p.materia))) {
    const dela = prontas.filter((p) => p.materia === materia);
    const novas = dela.flatMap((p) => lerJson(join(dirProva(ctx, p), 'consolidado.json'), []).map((q) => ({ ...q, id: `${p.id}:${q.seq}` })));
    const ordem = new Map(novas.map((q, i) => [q.id, i]));
    const ex = existentes.filter((q) => q.materia == null || q.materia === materia);
    const { atribuicoes, cinzas } = agrupar(novas, ex, materia);
    const exDups = new Set(ex.map((q) => q.dup).filter(Boolean));
    const menorPorDup = new Map(); // única do grupo = a nova de menor ordem
    for (const a of atribuicoes) menorPorDup.set(a.dup, Math.min(menorPorDup.get(a.dup) ?? Infinity, ordem.get(a.id)));
    const ehRepetida = (a) => exDups.has(a.dup) || ordem.get(a.id) !== menorPorDup.get(a.dup);
    for (const p of dela) {
      const meu = (id) => String(id).startsWith(`${p.id}:`);
      const atrib = atribuicoes.filter((a) => meu(a.id));
      gravarJson(join(dirProva(ctx, p), 'dedup.json'), {
        atribuicoes: atrib, repetidas: atrib.filter(ehRepetida).map((a) => a.id), cinzas: cinzas.filter((c) => meu(c.a)),
      });
    }
  }
}

// 6. relatório (construído do estado e dos arquivos, não só da execução atual)
function relatorio(ctx) {
  const { provas } = ctx.manifesto;
  const info = provas.map((p) => {
    const d = dirProva(ctx, p);
    const v = lerJson(join(d, 'gabarito_verif.json'), null);
    const pendencias = pendenciasProva(ctx, p);
    const completa = Boolean(v?.completa) && existsSync(join(d, 'dedup.json'));
    return { p, pendencias, bloqueada: pendencias.length > 0, concluida: completa && pendencias.length === 0 };
  });
  const lerCons = (p) => lerJson(join(dirProva(ctx, p), 'consolidado.json'), []);
  const cons = provas.flatMap(lerCons);
  const nRepetidas = info.reduce((s, i) => s + (i.concluida ? lerJson(join(dirProva(ctx, i.p), 'dedup.json'), { repetidas: [] }).repetidas.length : 0), 0);
  const emQuota = pausada(ctx) || provas.some((p) => Object.values(ctx.estado.provas?.[p.id] ?? {}).some((et) => Object.values(et).some((l) => l.status === 'quota_wait')));
  const bloqueadas = info.filter((i) => i.bloqueada).length;
  const concluidas = info.filter((i) => i.concluida);
  const usoProvas = provas.map((p) => ctx.estado.uso?.[p.id] ?? { tokens: 0, segundos: 0 });
  const status = emQuota ? 'pausada_cota' : bloqueadas ? 'bloqueada' : concluidas.length < provas.length ? 'incompleta' : 'concluida';
  const rel = {
    onda: ctx.manifesto.onda,
    status,
    provas: { total: provas.length, concluidas: concluidas.length, pendentes: provas.length - concluidas.length - bloqueadas, bloqueadas },
    questoes: { extraidas: cons.length, unicas_novas: cons.length - nRepetidas, repetidas: nRepetidas, com_imagem: cons.filter((q) => q.tem_figura).length },
    pendencias_humano: info.flatMap((i) => i.pendencias),
    cota: { chamadas_gemini: ctx.chamadas, tokens_total: usoProvas.reduce((s, u) => s + u.tokens, 0), segundos_total: Math.round(usoProvas.reduce((s, u) => s + u.segundos, 0) * 10) / 10, por_prova: Object.fromEntries(provas.map((p) => [p.id, ctx.estado.uso?.[p.id] ?? { tokens: 0, segundos: 0 }])), pausado_em: ctx.estado.pausado_em ?? null, retomar_apos: ctx.estado.retomar_apos ?? null },
    staging_pronto: concluidas.map((i) => i.p.id),
  };
  gravarJson(join(ctx.raiz, ctx.manifesto.onda, 'relatorio.json'), rel);
  return rel;
}

export async function rodarOnda(manifesto, {
  raiz = 'staging', rodarGemini = defaultRodarGemini, paralelo = 3, agora = () => new Date(),
  etapa = null, pdf = pdfReal, esperaMs = 2000,
} = {}) {
  validarNome(manifesto.onda, 'onda');
  for (const p of manifesto.provas) validarNome(p.id, 'id de prova');
  if (new Set(manifesto.provas.map((p) => p.id)).size !== manifesto.provas.length) throw new Error('ids de prova repetidos');
  const caminhoEstado = join(raiz, manifesto.onda, 'estado.json');
  let estado = { ...lerEstado(caminhoEstado), onda: manifesto.onda };
  // pausa de cota só termina quando retomar_apos passou
  if (estado.retomar_apos && agora() >= new Date(estado.retomar_apos)) estado = { ...estado, retomar_apos: null, pausado_em: null };
  const ctx = { manifesto, raiz, rodarGemini, paralelo, agora, pdf, esperaMs, caminhoEstado, estado, chamadas: 0 };
  const roda = (n) => !etapa || etapa === n;
  if (roda('preparar')) await preparar(ctx);
  if (roda('extrair')) await extrair(ctx);
  if (roda('cruzar')) for (const p of manifesto.provas) cruzarProva(ctx, p);
  if (roda('verificar')) await verificar(ctx);
  if (roda('repetidas')) repetidas(ctx);
  gravarEstado(caminhoEstado, ctx.estado);
  return relatorio(ctx);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const val = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
  const arquivo = args.find((a, i) => !a.startsWith('--') && !['--etapa', '--paralelo'].includes(args[i - 1]));
  const etapa = val('--etapa');
  if (!arquivo || (etapa && !ETAPAS.includes(etapa))) {
    console.error(`uso: node pipeline/onda.mjs <manifesto.json> [--etapa ${ETAPAS.join('|')}] [--paralelo N]`);
    process.exit(2);
  }
  const rel = await rodarOnda(JSON.parse(readFileSync(arquivo, 'utf8')), { etapa, paralelo: Number(val('--paralelo') ?? 3) });
  console.log(JSON.stringify(rel, null, 2));
}
