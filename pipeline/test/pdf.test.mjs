import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contarPaginas, planejarLotes, fatiarPdf } from '../lib/pdf.mjs';

test('planejarLotes(13,4,1) cobre 1-13 sem buraco, 4 pág por lote, sobreposição 1', () => {
  const lotes = planejarLotes(13, 4, 1);
  assert.deepEqual(lotes, [
    { pagIni: 1, pagFim: 4 },
    { pagIni: 4, pagFim: 7 },
    { pagIni: 7, pagFim: 10 },
    { pagIni: 10, pagFim: 13 },
  ]);
  for (let i = 0; i < lotes.length; i++) {
    assert.equal(lotes[i].pagFim - lotes[i].pagIni + 1, 4);
    if (i > 0) assert.equal(lotes[i].pagIni, lotes[i - 1].pagFim);
  }
});

test('planejarLotes trunca o último lote em n', () => {
  const lotes = planejarLotes(11, 4, 1);
  assert.equal(lotes.at(-1).pagFim, 11);
  assert.deepEqual(lotes.at(-1), { pagIni: 10, pagFim: 11 });
});

test('planejarLotes(2,4,1) dá um lote 1-2', () => {
  assert.deepEqual(planejarLotes(2, 4, 1), [{ pagIni: 1, pagFim: 2 }]);
});

test('planejarLotes recusa tamanho <= sobreposicao e n inválido', () => {
  assert.throws(() => planejarLotes(10, 1, 1));
  assert.throws(() => planejarLotes(10, 2, 3));
  assert.throws(() => planejarLotes(0));
});

test('integração: contarPaginas e fatiarPdf (PROVA3_PDF)', { skip: !process.env.PROVA3_PDF }, async () => {
  const pdf = process.env.PROVA3_PDF;
  assert.equal(contarPaginas(pdf), 13);
  const lotes = planejarLotes(13);
  assert.equal(lotes[0].pagFim - lotes[0].pagIni + 1, 4);
  const saida = join(mkdtempSync(join(tmpdir(), 'pdf-')), 'sub');
  const r = await fatiarPdf(pdf, saida, lotes.slice(0, 1));
  assert.equal(r.length, 1);
  assert.ok(existsSync(r[0].arquivo));
  assert.match(r[0].arquivo, /lote_1-4\.pdf$/);
  assert.equal(contarPaginas(r[0].arquivo), 4);
});
