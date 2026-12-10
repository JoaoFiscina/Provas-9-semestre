#!/usr/bin/env node
// Orquestrador de ondas: preparar -> extrair A/B -> cruzar -> verificar gabarito (cego) -> repetidas -> relatório.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lerEstado, gravarEstado, marcar } from './lib/estado.mjs';
import { rodarGemini as rodarGeminiLib, extrairJson, comRetentativa, CotaEsgotada } from './lib/gemini.mjs';
import * as pdfReal from './lib/pdf.mjs';
import { promptExtracao, promptVerificacao } from './lib/prompts.mjs';
import { cruzar, numerar } from './lib/cruza.mjs';
import { agrupar } from './lib/repetidas.mjs';

const ETAPAS = ['preparar', 'extrair', 'cruzar', 'verificar', 'repetidas', 'relatorio'];
const ESPERA_COTA_MS = 5 * 60 * 60 * 1000;
const defaultRodarGemini = (args) => rodarGeminiLib(args);

const lerJson = (c, padrao) => (existsSync(c) ? JSON.parse(readFileSync(c, 'utf8')) : padrao);
const gravarJson = (c, v) => { mkdirSync(join(c, '..'), { recursive: true }); writeFileSync(c, JSON.stringify(v, null, 2) + '\n', 'utf8'); };
const loteId = (l) => `${l.pagIni}-${l.pagFim}`;

async function pool(tarefas, n, fn, parou) {
  let i = 0;
  const worker = async () => { while (!parou() && i < tarefas.length) await fn(tarefas[i++]); };
  await Promise.all(Array.from({ length: Math.max(1, n) }, worker));
}

// Executa um lote (idempotente): pula se 'done'; trata cota e erro; grava estado a cada lote.
async function executarLote(ctx, provaId, etapa, lote, fazer, salvar) {
  if (ctx.estado.provas?.[provaId]?.[etapa]?.[lote]?.status === 'done') return;
  const grava = (status, extra) => { ctx.estado = marcar(ctx.estado, provaId, etapa, lote, status, extra); gravarEstado(ctx.caminhoEstado, ctx.estado); };
  try {
    const dado = await comRetentativa(fazer, { tentativas: 3, esperaMs: ctx.esperaMs });
    salvar(dado);
    grava('done');
  } catch (e) {
    if (e instanceof CotaEsgotada) {
      if (!ctx.cota.pausado_em) {
        const agora = ctx.agora();
        ctx.cota.pausado_em = agora.toISOString();
        ctx.cota.retomar_apos = new Date(agora.getTime() + ESPERA_COTA_MS).toISOString();
        ctx.estado = { ...ctx.estado, retomar_apos: ctx.cota.retomar_apos };
      }
      grava('quota_wait', { erro: e.message });
    } else {
      grava('error', { erro: e.message });
      ctx.erros.push({ prova: provaId, pagina: Number(lote.split('-')[0].replace('v_', '')), tipo: 'extracao', motivo: `lote ${lote} (${etapa}): ${e.message}` });
    }
  }
}

async function chamar(ctx, pasta, arquivo, pedido) {
  pedido = `${pedido}\n\nArquivo a ler: ${arquivo}`;
  ctx.cota.chamadas_gemini++;
  const r = await ctx.rodarGemini({ pasta, pedido });
  return extrairJson(r.resposta);
}

const dirProva = (ctx, p) => join(ctx.raiz, ctx.manifesto.onda, p.id);

// 1. preparar
async function preparar(ctx) {
  for (const p of ctx.manifesto.provas) {
    const d = dirProva(ctx, p);
    const plano = join(d, 'lotes', 'plano.json');
    if (existsSync(plano)) continue;
    const lotes = ctx.pdf.planejarLotes(ctx.pdf.contarPaginas(p.pdf));
    const fatias = await ctx.pdf.fatiarPdf(p.pdf, join(d, 'lotes'), lotes);
    gravarJson(plano, fatias.map((f) => ({ id: loteId(f), arquivo: basename(f.arquivo), pagIni: f.pagIni, pagFim: f.pagFim })));
    ctx.estado = marcar(ctx.estado, p.id, 'preparar', 'tudo', 'done');
    gravarEstado(ctx.caminhoEstado, ctx.estado);
  }
}
const lerPlano = (ctx, p) => lerJson(join(dirProva(ctx, p), 'lotes', 'plano.json'), []);

// 2. extrair A e B (pag devolvida é relativa ao lote -> vira absoluta)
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
        const j = await chamar(ctx, join(dirProva(ctx, p), 'lotes'), l.arquivo, promptExtracao({ pagIni: 1, pagFim: l.pagFim - l.pagIni + 1, variante }));
        if (!Array.isArray(j.questoes)) throw new Error('resposta sem "questoes"');
        return j.questoes.map((q) => ({ ...q, pag: l.pagIni + Number(q.pag) - 1 }));
      },
      (questoes) => { arq.dados.lotes[l.id] = { pagIni: l.pagIni, pagFim: l.pagFim, questoes }; gravarJson(arq.cam, arq.dados); });
  }, () => ctx.cota.pausado_em);
}

const lotesFeitos = (ctx, p, etapa) => {
  const plano = lerPlano(ctx, p);
  return plano.length > 0 && plano.every((l) => ctx.estado.provas?.[p.id]?.[etapa]?.[l.id]?.status === 'done');
};
const prontaExtracao = (ctx, p) => lotesFeitos(ctx, p, 'extrair_A') && lotesFeitos(ctx, p, 'extrair_B');
const achatar = (arq, plano) => plano.flatMap((l) => arq.lotes[l.id]?.questoes ?? []);

// 3. cruzar
function cruzarProva(ctx, p) {
  if (!prontaExtracao(ctx, p)) return;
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
  for (const q of consolidado) {
    const rot = `questão ${q.n ?? q.seq}`;
    if (q.g_letra == null) add(q.pag, `${rot}: sem marca de gabarito`);
    else if (q.g_confianca !== 'alta') add(q.pag, `${rot}: confiança ${q.g_confianca}`);
    const v = verifs[q.seq];
    if (!v) add(q.pag, `${rot}: sem retorno do verificador`);
    else if ((v.g_letra ?? null) !== (q.g_letra ?? null)) add(q.pag, `${rot}: verificador=${v.g_letra ?? 'null'} difere de A/B=${q.g_letra ?? 'null'}`);
    else if (v.g_confianca !== 'alta') add(q.pag, `${rot}: verificador com confiança ${v.g_confianca}`);
  }
  return pend;
}

async function verificar(ctx) {
  const provas = ctx.manifesto.provas.filter((p) => existsSync(join(dirProva(ctx, p), 'consolidado.json')));
  const ctxs = provas.map((p) => {
    const d = dirProva(ctx, p);
    const cam = join(d, 'gabarito_verif.json');
    const consolidado = lerJson(join(d, 'consolidado.json'), []);
    const dados = lerJson(cam, { lotes: {}, pendencias: [] });
    const plano = lerPlano(ctx, p);
    const porLote = new Map(plano.map((l) => [l.id, []]));
    for (const q of consolidado) {
      const l = plano.find((x) => q.pag >= x.pagIni && q.pag <= x.pagFim);
      if (l) porLote.get(l.id).push(q);
    }
    return { p, d, cam, consolidado, dados, plano, porLote };
  });
  const tarefas = ctxs.flatMap((c) => c.plano.filter((l) => c.porLote.get(l.id).length).map((l) => ({ c, l })));
  await pool(tarefas, ctx.paralelo, async ({ c, l }) => {
    const qs = c.porLote.get(l.id);
    await executarLote(ctx, c.p.id, 'verificar', l.id,
      async () => {
        const itens = qs.map((q) => ({ pag: q.pag - l.pagIni + 1, inicio_enunciado: String(q.s).slice(0, 80), qtd_alt: (q.o ?? []).length }));
        const j = await chamar(ctx, join(c.d, 'lotes'), l.arquivo, promptVerificacao({ itens }));
        if (!Array.isArray(j.verif)) throw new Error('resposta sem "verif"');
        return qs.map((q, k) => {
          const v = j.verif[k] ?? j.verif.find((x) => x.pag === itens[k].pag && x.inicio_enunciado === itens[k].inicio_enunciado);
          return { seq: q.seq, pag: q.pag, ...(v ?? {}), g_letra: v ? (v.g_letra ?? null) : null, ...(v ? {} : { g_confianca: 'baixa' }) };
        });
      },
      (itens) => { c.dados.lotes[l.id] = { itens }; gravarJson(c.cam, c.dados); });
  }, () => ctx.cota.pausado_em);
  for (const c of ctxs) {
    if (!lotesFeitos(ctx, c.p, 'verificar') && c.plano.some((l) => c.porLote.get(l.id).length && ctx.estado.provas?.[c.p.id]?.verificar?.[l.id]?.status !== 'done')) continue;
    const verifs = {};
    for (const lt of Object.values(c.dados.lotes)) for (const it of lt.itens) verifs[it.seq] = it;
    c.dados.pendencias = avaliarGabarito(c.consolidado, lerJson(join(c.d, 'divergencias.json'), []), verifs);
    c.dados.completa = true;
    gravarJson(c.cam, c.dados);
  }
}

// 5. repetidas: dentro da mesma matéria (entre as provas da onda, sem as bloqueadas) + existentes opcionais
function repetidas(ctx) {
  const prontas = ctx.manifesto.provas.filter((p) => {
    const v = lerJson(join(dirProva(ctx, p), 'gabarito_verif.json'), null);
    return v?.completa && v.pendencias.length === 0;
  });
  const existentes = ctx.manifesto.existentes_json ? lerJson(ctx.manifesto.existentes_json, []) : [];
  for (const materia of new Set(prontas.map((p) => p.materia))) {
    const dela = prontas.filter((p) => p.materia === materia);
    const novas = dela.flatMap((p) => lerJson(join(dirProva(ctx, p), 'consolidado.json'), []).map((q) => ({ ...q, id: `${p.id}:${q.seq}`, prova: p.id })));
    const ex = existentes.filter((q) => q.materia == null || q.materia === materia);
    const { atribuicoes, cinzas } = agrupar(novas, ex, materia);
    for (const p of dela) {
      const meu = (id) => String(id).startsWith(`${p.id}:`);
      const atrib = atribuicoes.filter((a) => meu(a.id));
      // repetida = membro de grupo que já tinha outro anterior (existente ou nova de índice menor)
      const porDup = new Map();
      for (const a of atribuicoes) porDup.set(a.dup, [...(porDup.get(a.dup) ?? []), a.id]);
      const repetidasIds = atrib.filter((a) => {
        const ids = porDup.get(a.dup);
        const temExistente = ex.some((q) => q.dup === a.dup);
        return temExistente || ids[0] !== a.id;
      }).map((a) => a.id);
      gravarJson(join(dirProva(ctx, p), 'dedup.json'), { atribuicoes: atrib, repetidas: repetidasIds, cinzas: cinzas.filter((c) => meu(c.a)) });
    }
  }
}

// 6. relatório
function relatorio(ctx) {
  const { provas } = ctx.manifesto;
  const info = provas.map((p) => {
    const v = lerJson(join(dirProva(ctx, p), 'gabarito_verif.json'), null);
    const completa = Boolean(v?.completa) && existsSync(join(dirProva(ctx, p), 'dedup.json'));
    const pendencias = (v?.pendencias ?? []).map((x) => ({ prova: p.id, ...x }));
    return { p, v, completa, bloqueada: pendencias.length > 0, pendencias };
  });
  const cons = info.flatMap((i) => (existsSync(join(dirProva(ctx, i.p), 'consolidado.json')) ? lerJson(join(dirProva(ctx, i.p), 'consolidado.json'), []) : []));
  const nRepetidas = info.reduce((s, i) => s + (i.completa ? lerJson(join(dirProva(ctx, i.p), 'dedup.json'), { repetidas: [] }).repetidas.length : 0), 0);
  const bloqueadas = info.filter((i) => i.bloqueada).length;
  const concluidas = info.filter((i) => i.completa && !i.bloqueada);
  const status = ctx.cota.pausado_em ? 'pausada_cota' : bloqueadas ? 'bloqueada' : 'concluida';
  const rel = {
    onda: ctx.manifesto.onda,
    status,
    provas: { total: provas.length, concluidas: concluidas.length, pendentes: provas.length - concluidas.length - bloqueadas, bloqueadas },
    questoes: { extraidas: cons.length, unicas_novas: cons.length - nRepetidas, repetidas: nRepetidas, com_imagem: cons.filter((q) => q.tem_figura).length },
    pendencias_humano: [...info.flatMap((i) => i.pendencias), ...ctx.erros],
    cota: { chamadas_gemini: ctx.cota.chamadas_gemini, pausado_em: ctx.cota.pausado_em, retomar_apos: ctx.cota.retomar_apos },
    staging_pronto: concluidas.map((i) => i.p.id),
  };
  gravarJson(join(ctx.raiz, ctx.manifesto.onda, 'relatorio.json'), rel);
  return rel;
}

export async function rodarOnda(manifesto, {
  raiz = 'staging', rodarGemini = defaultRodarGemini, paralelo = 3, agora = () => new Date(),
  etapa = null, pdf = pdfReal, esperaMs = 2000,
} = {}) {
  const caminhoEstado = join(raiz, manifesto.onda, 'estado.json');
  const estado = { ...lerEstado(caminhoEstado), onda: manifesto.onda, retomar_apos: null };
  const ctx = {
    manifesto, raiz, rodarGemini, paralelo, agora, pdf, esperaMs, caminhoEstado, estado,
    cota: { chamadas_gemini: 0, pausado_em: null, retomar_apos: null }, erros: [],
  };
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
