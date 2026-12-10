import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { numProva, rotuloProva } = createRequire(import.meta.url)('../../js/nucleo.js');
const raw = JSON.parse(readFileSync(new URL('../../questoes.json', import.meta.url), 'utf8'));
const Q = Array.isArray(raw) ? raw : (raw.questoes || raw.Q);

test('rotulos: 176 questoes, Prova 1/2/3 = 30/30/116 e numProva === q.p', () => {
  assert.equal(Q.length, 176);
  const c = {};
  for (const q of Q) {
    assert.equal(numProva(q), q.p);
    c[rotuloProva(q)] = (c[rotuloProva(q)] || 0) + 1;
  }
  assert.deepEqual(c, { 'Prova 1': 30, 'Prova 2': 30, 'Prova 3': 116 });
});
