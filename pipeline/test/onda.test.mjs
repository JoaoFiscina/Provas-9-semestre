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
  pag, n, corte: 'completo', s, o: alts, tem_figura: n === 2,
  g_letra: g, g_evidencia: 'círculo', g_confianca: 'alta',
});
const POR_LOTE = {
  '1-4': [[1, 1, 'Paciente de quarenta anos chega ao pronto socorro com febre alta e tosse produtiva persistente. Qual a conduta?'],
          [2, 2, 'Lactente de seis meses apresenta sibilância recorrente e uso de musculatura acessória. Qual o diagnóstico mais provável?']],
  '4-7': [[2, 3, 'Gestante de trinta semanas com pressão arterial elevada e proteinúria significativa. Qual a melhor conduta?']],
  '7-8': [[2, 4, 'Idoso com dor abdominal difusa e distensão importante há três dias sem eliminar flatos. Qual o exame inicial?']],
};

function fakeGemini({ gA = {}, gB = {}, verif = {}, falhaNaChamada = null } = {}) {
  const f = async ({ pasta, pedido }) => {
    f.chamadas++;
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
    const g = pedido.includes('da última') ? gB : gA;
    const qs = lista.map(([pag, n, s]) => Q(pag, n, s, g[n] ?? 'A'));
    return { resposta: '```json\n' + JSON.stringify({ questoes: qs }) + '\n```' };
  };
  f.chamadas = 0;
  return f;
}

const manifesto = () => ({
  onda: 'O1',
  provas: [{ id: 'p1', pdf: 'x.pdf', semestre: 's9', materia: 'pediatria', periodo: '2026.1' }],
});
const opts = (rodarGemini, raiz) => ({ raiz, rodarGemini, pdf, paralelo: 1, esperaMs: 0, agora: () => new Date('2026-12-10T10:00:00Z') });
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
  const rel2 = await rodarOnda(manifesto(), opts(g2, raiz));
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
