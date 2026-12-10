import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rodarOnda } from '../onda.mjs';
import { planejarLotes } from '../lib/pdf.mjs';
import { CotaEsgotada } from '../lib/gemini.mjs';

// 8 páginas => lotes 1-4, 4-7, 7-8 (pag relativa ao lote, como o Gemini devolve)
const pdf = {
  contarPaginas: () => 8,
  planejarLotes,
  fatiarPdf: async (_p, pasta, lotes) =>
    lotes.map((l) => ({ arquivo: join(pasta, `lote_${l.pagIni}-${l.pagFim}.pdf`), ...l })),
};

const alts = [
  { l: 'A', t: 'Primeira alternativa com texto bem longo' },
  { l: 'B', t: 'Segunda alternativa com outro texto' },
  { l: 'C', t: 'Terceira alternativa distinta das demais' },
];
const Q = (pag, n, s, g = 'A') => ({
  pag, n, corte: 'completo', s, o: alts, numeros_lidos: [], tem_figura: n === 2,
  g_letra: g, g_evidencia: 'círculo', g_confianca: 'alta',
});
const POR_LOTE = {
  '1-4': [[1, 1, 'Paciente de quarenta anos chega ao pronto socorro com febre alta e tosse produtiva persistente. Qual a conduta?'],
          [2, 2, 'Lactente de seis meses apresenta sibilância recorrente e uso de musculatura acessória. Qual o diagnóstico mais provável?']],
  '4-7': [[2, 3, 'Gestante de trinta semanas com pressão arterial elevada e proteinúria significativa. Qual a melhor conduta?']],
  '7-8': [[2, 4, 'Idoso com dor abdominal difusa e distensão importante há três dias sem eliminar flatos. Qual o exame inicial?']],
};

function fakeGemini({ gA = {}, gB = {}, verif = {}, falhaNaChamada = null, falhaSe = null, vazio = false, pagRuim = false } = {}) {
  const f = async ({ pasta, pedido }) => {
    f.chamadas++;
    f.pedidos.push(pedido);
    if (falhaSe && falhaSe(pedido)) throw new Error('falha simulada');
    if (falhaNaChamada && f.chamadas === falhaNaChamada) throw new CotaEsgotada('quota exhausted');
    const arq = /Arquivo a ler: lote_(\d+-\d+)\.pdf/.exec(pedido)[1];
    assert.ok(pasta.endsWith('lotes'));
    const lista = POR_LOTE[arq];
    if (pedido.includes('SEM gabarito')) {
      const verifs = [...pedido.matchAll(/^\d+\. pag (\d+) \| início do enunciado: "(.*?)" \|/gm)].map((m) => {
        const q = lista.find((x) => x[2].startsWith(m[2]));
        return { pag: Number(m[1]), inicio_enunciado: m[2], g_letra: verif[q[1]] ?? 'A', g_evidencia: 'círculo', g_confianca: 'alta', qtd_alt_visiveis: 3, tem_figura: false, alerta_ocr: null };
      });
      return { resposta: JSON.stringify({ verif: verifs }) };
    }
    const g = pedido.includes('da última (') ? gB : gA;
    let qs = lista.map(([pag, n, s]) => Q(pag, n, s, g[n] ?? 'A'));
    if (vazio) qs = [];
    if (pagRuim && arq === '1-4') qs = [...qs, Q(99, 9, 'Questao com pagina absurda que nao existe no lote enviado ao modelo para teste')];
    return { resposta: '```json\n' + JSON.stringify({ questoes: qs }) + '\n```' };
  };
  f.chamadas = 0;
  f.pedidos = [];
  return f;
}

const manifesto = () => ({
  onda: 'O1',
  provas: [{ id: 'p1', pdf: 'x.pdf', semestre: 's9', materia: 'pediatria', periodo: '2026.1' }],
});
const opts = (rodarGemini, raiz, extra = {}) => ({ raiz, rodarGemini, pdf, paralelo: 1, esperaMs: 0, agora: () => new Date('2026-12-10T10:00:00Z'), ...extra });
const lerJ = (c) => JSON.parse(readFileSync(c, 'utf8'));

test('onda completa gera todos os arquivos e status concluida', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = fakeGemini();
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  const d = join(raiz, 'O1', 'p1');
  for (const f of ['extracao_A.json', 'extracao_B.json', 'consolidado.json', 'divergencias.json', 'gabarito_verif.json', 'dedup.json']) {
    assert.ok(existsSync(join(d, f)), f);
  }
  assert.ok(existsSync(join(d, 'lotes')));
  assert.equal(rel.status, 'concluida');
  assert.deepEqual(rel.provas, { total: 1, concluidas: 1, pendentes: 0, bloqueadas: 0 });
  assert.equal(rel.questoes.extraidas, 4);
  assert.equal(rel.questoes.com_imagem, 1);
  assert.equal(rel.questoes.unicas_novas, 4);
  assert.equal(rel.questoes.repetidas, 0);
  assert.deepEqual(rel.pendencias_humano, []);
  assert.deepEqual(rel.staging_pronto, ['p1']);
  assert.equal(rel.cota.chamadas_gemini, g.chamadas);
  assert.deepEqual(lerJ(join(raiz, 'O1', 'relatorio.json')), rel);
  const cons = lerJ(join(d, 'consolidado.json'));
  assert.deepEqual(cons.map((x) => x.pag), [1, 2, 5, 8]); // pag absoluta
});

test('cota esgotada no 2o lote => pausada_cota, feitos ficam done, retomar_apos', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = fakeGemini({ falhaNaChamada: 2 });
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  assert.equal(rel.status, 'pausada_cota');
  assert.equal(g.chamadas, 2); // parou de agendar
  const est = lerJ(join(raiz, 'O1', 'estado.json'));
  assert.equal(est.provas.p1.extrair_A['1-4'].status, 'done');
  assert.equal(est.provas.p1.extrair_A['4-7'].status, 'quota_wait');
  assert.equal(est.retomar_apos, '2026-12-10T15:00:00.000Z');
  assert.equal(rel.cota.retomar_apos, est.retomar_apos);
  assert.ok(rel.cota.pausado_em);
  assert.deepEqual(rel.staging_pronto, []);
  // retomar completa a onda
  const g2 = fakeGemini();
  const rel2 = await rodarOnda(manifesto(), opts(g2, raiz, { agora: () => new Date('2026-12-10T16:00:00Z') }));
  assert.equal(rel2.status, 'concluida');
  assert.equal(g2.chamadas, 8); // 9 chamadas no total (3 A + 3 B + 3 verif) menos 1 lote A ja feito
});

test('rodar de novo não chama o Gemini para lotes done', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = fakeGemini();
  await rodarOnda(manifesto(), opts(g, raiz));
  const antes = g.chamadas;
  assert.ok(antes > 0);
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  assert.equal(g.chamadas, antes);
  assert.equal(rel.status, 'concluida');
});

test('divergência de gabarito => pendencias_humano e prova bloqueada', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = fakeGemini({ gA: { 2: 'B' }, gB: { 2: 'C' } });
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  assert.equal(rel.status, 'bloqueada');
  assert.equal(rel.provas.bloqueadas, 1);
  assert.ok(rel.pendencias_humano.length >= 1);
  const p = rel.pendencias_humano[0];
  assert.deepEqual(Object.keys(p).sort(), ['motivo', 'pagina', 'prova', 'tipo']);
  assert.equal(p.tipo, 'gabarito');
  assert.equal(p.pagina, 2);
  assert.deepEqual(rel.staging_pronto, []);
});

test('lote com erro (não cota) => bloqueada; rerun refaz só esse lote', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const ruim = fakeGemini({ falhaSe: (p) => p.includes('lote_4-7.pdf') && p.includes('da primeira (') });
  const rel = await rodarOnda(manifesto(), opts(ruim, raiz));
  assert.notEqual(rel.status, 'concluida');
  assert.equal(rel.status, 'bloqueada');
  assert.ok(rel.pendencias_humano.some((x) => x.tipo === 'extracao' && x.prova === 'p1'));
  assert.equal(lerJ(join(raiz, 'O1', 'estado.json')).provas.p1.extrair_A['4-7'].status, 'error');
  const bom = fakeGemini();
  const rel2 = await rodarOnda(manifesto(), opts(bom, raiz));
  assert.equal(rel2.status, 'concluida');
  // 1 lote A refeito + 3 verificações; nenhum lote B nem outro lote A
  assert.equal(bom.chamadas, 4);
  assert.equal(bom.pedidos.filter((p) => p.includes('da última (')).length, 0);
  assert.equal(bom.pedidos.filter((p) => p.includes('da primeira (')).length, 1);
});

test('A pronto e B pendente => rerun chama o Gemini só para B (e verificação)', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const ruim = fakeGemini({ falhaSe: (p) => p.includes('da última (') });
  const rel = await rodarOnda(manifesto(), opts(ruim, raiz));
  assert.notEqual(rel.status, 'concluida');
  const bom = fakeGemini();
  const rel2 = await rodarOnda(manifesto(), opts(bom, raiz));
  assert.equal(rel2.status, 'concluida');
  assert.equal(bom.pedidos.filter((p) => p.includes('da primeira (')).length, 0);
  assert.equal(bom.chamadas, 6); // 3 B + 3 verificações
});

test('paralelo 3 também completa a onda', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = fakeGemini();
  const rel = await rodarOnda(manifesto(), opts(g, raiz, { paralelo: 3 }));
  assert.equal(rel.status, 'concluida');
  assert.equal(g.chamadas, 9);
});

test('PDF ruim em uma prova: a outra conclui e relatorio.json existe', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const m = manifesto();
  m.provas.push({ id: 'p2', pdf: 'ruim.pdf', semestre: 's9', materia: 'cirurgia', periodo: '2026.1' });
  const pdfRuim = { ...pdf, contarPaginas: (f) => { if (f === 'ruim.pdf') throw new Error('qpdf: arquivo corrompido'); return 8; } };
  const rel = await rodarOnda(m, opts(fakeGemini(), raiz, { pdf: pdfRuim }));
  assert.ok(existsSync(join(raiz, 'O1', 'relatorio.json')));
  assert.equal(rel.status, 'bloqueada');
  assert.deepEqual(rel.staging_pronto, ['p1']);
  assert.deepEqual(rel.provas, { total: 2, concluidas: 1, pendentes: 0, bloqueadas: 1 });
  assert.deepEqual(rel.pendencias_humano.map((x) => [x.prova, x.pagina, x.tipo]), [['p2', null, 'preparacao']]);
});

test('--etapa relatorio depois de pausa de cota continua pausada_cota, sem chamadas', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const rel = await rodarOnda(manifesto(), opts(fakeGemini({ falhaNaChamada: 2 }), raiz));
  const g = fakeGemini();
  const rel2 = await rodarOnda(manifesto(), opts(g, raiz, { etapa: 'relatorio' }));
  assert.equal(rel2.status, 'pausada_cota');
  assert.equal(rel2.cota.retomar_apos, rel.cota.retomar_apos);
  assert.equal(g.chamadas, 0);
  // rerun completo antes de retomar_apos também não chama o Gemini
  const rel3 = await rodarOnda(manifesto(), opts(g, raiz));
  assert.equal(rel3.status, 'pausada_cota');
  assert.equal(g.chamadas, 0);
});

test('só algumas etapas rodadas => incompleta, não concluida', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const rel = await rodarOnda(manifesto(), opts(fakeGemini(), raiz, { etapa: 'preparar' }));
  assert.equal(rel.status, 'incompleta');
  assert.deepEqual(rel.provas, { total: 1, concluidas: 0, pendentes: 1, bloqueadas: 0 });
});

test('ids inválidos são rejeitados antes de tocar o disco', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  for (const id of ['a/b', '..', '.', '.oculto', 'x:y', 'a\\b', '']) {
    const m = manifesto();
    m.provas[0].id = id;
    await assert.rejects(rodarOnda(m, opts(fakeGemini(), raiz)), /id de prova inválido/, id);
  }
  const m = manifesto();
  m.onda = '../fora';
  await assert.rejects(rodarOnda(m, opts(fakeGemini(), raiz)), /onda inválido/);
  assert.equal(existsSync(join(raiz, 'O1')), false);
});

test('prova sem nenhuma questão => pendência vazia, não concluida', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const rel = await rodarOnda(manifesto(), opts(fakeGemini({ vazio: true }), raiz));
  assert.notEqual(rel.status, 'concluida');
  assert.ok(rel.pendencias_humano.some((x) => x.tipo === 'vazia'));
});

test('página fora do lote vira pendência de página', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const rel = await rodarOnda(manifesto(), opts(fakeGemini({ pagRuim: true }), raiz));
  assert.equal(rel.status, 'bloqueada');
  assert.ok(rel.pendencias_humano.some((x) => x.tipo === 'pagina'));
  assert.equal(lerJ(join(raiz, 'O1', 'p1', 'consolidado.json')).length, 4);
});

test('verificador devolvendo letra minúscula não gera pendência', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = fakeGemini({ verif: { 1: 'a', 2: 'a', 3: 'a', 4: 'a' } });
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  assert.deepEqual(rel.pendencias_humano, []);
  assert.equal(rel.status, 'concluida');
});

test('Escolha uma opção: no fim do enunciado é removido na extração', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const base = fakeGemini();
  const g = async (a) => {
    const r = await base(a);
    return { resposta: r.resposta.replace(/Qual a conduta\?/g, 'Qual a conduta?\\nEscolha uma opção:') };
  };
  await rodarOnda(manifesto(), opts(g, raiz));
  const c = lerJ(join(raiz, 'O1', 'p1', 'consolidado.json'));
  assert.ok(c.every((x) => !/escolha uma op/i.test(x.s)));
  assert.ok(c.some((x) => x.s.endsWith('Qual a conduta?')));
});

test('cada questão extraída guarda o lote de origem (usado na deduplicação da sobreposição)', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  await rodarOnda(manifesto(), opts(fakeGemini(), raiz));
  const c = lerJ(join(raiz, 'O1', 'p1', 'consolidado.json'));
  assert.deepEqual(c.map((x) => x.lote), ['1-4', '1-4', '4-7', '7-8']);
});

test('tokens e segundos do agy são somados por prova em cota.tokens_total/segundos_total e sobrevivem a nova execução', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const base = fakeGemini();
  const g = async (a) => ({ ...(await base(a)), tokens: 10, segundos: 1.5 });
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  assert.equal(rel.cota.chamadas_gemini, base.chamadas);
  assert.equal(rel.cota.tokens_total, 10 * base.chamadas);
  assert.equal(rel.cota.segundos_total, 1.5 * base.chamadas);
  assert.deepEqual(rel.cota.por_prova, { p1: { tokens: 10 * base.chamadas, segundos: 1.5 * base.chamadas } });
  const rel2 = await rodarOnda(manifesto(), opts(g, raiz));
  assert.equal(rel2.cota.tokens_total, 10 * base.chamadas);
});

test('resposta sem tokens/segundos (fake simples) soma zero', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const rel = await rodarOnda(manifesto(), opts(fakeGemini(), raiz));
  assert.equal(rel.cota.tokens_total, 0);
  assert.equal(rel.cota.segundos_total, 0);
});

const comTroca = (base, de, para, soB = false) => async (a) => {
  const r = await base(a);
  if (soB && !a.pedido.includes('da última (')) return r;
  return { ...r, resposta: r.resposta.split(de).join(para) };
};

test('divergência de texto entre A e B vira pendência tipo texto e bloqueia a prova', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = comTroca(fakeGemini(), 'febre alta', 'febre baixa', true);
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  const p = rel.pendencias_humano.filter((x) => x.tipo === 'texto');
  assert.equal(p.length, 1);
  assert.equal(p[0].prova, 'p1');
  assert.equal(p[0].pagina, 1);
  assert.match(p[0].motivo, /alta|baixa/);
  assert.equal(rel.status, 'bloqueada');
});

test('divergência de numeros_lidos vira pendência tipo numeros', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const base = fakeGemini();
  const g = async (a) => {
    const r = await base(a);
    const nl = a.pedido.includes('da última (') ? '["85"]' : '["95"]';
    return { ...r, resposta: r.resposta.replace(/"numeros_lidos":\[\]/g, `"numeros_lidos":${nl}`) };
  };
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  assert.ok(rel.pendencias_humano.some((x) => x.tipo === 'numeros' && /95/.test(x.motivo) && /85/.test(x.motivo)));
});

test('dica verde com confiança alta é rebaixada para media (pendência)', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = comTroca(fakeGemini(), '"g_evidencia":"círculo"', '"g_evidencia":"dica verde: visto"');
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  assert.ok(rel.pendencias_humano.some((x) => x.tipo === 'gabarito' && /confiança media/.test(x.motivo)));
  assert.equal(rel.status, 'bloqueada');
});

test('numeros_lidos ausente em A e B de um lote => pendência campo_ausente', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = comTroca(fakeGemini(), ',"numeros_lidos":[]', '');
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  const p = rel.pendencias_humano.filter((x) => x.tipo === 'campo_ausente');
  assert.equal(p.length, 3); // 3 lotes com questões
  assert.match(p[0].motivo, /numeros_lidos/);
});

test('numeros_lidos presente só em A não dispara campo_ausente', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'onda-'));
  const g = comTroca(fakeGemini(), ',"numeros_lidos":[]', '', true);
  const rel = await rodarOnda(manifesto(), opts(g, raiz));
  assert.equal(rel.pendencias_humano.filter((x) => x.tipo === 'campo_ausente').length, 0);
});
