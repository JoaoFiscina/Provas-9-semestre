import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const B = createRequire(import.meta.url)('../../js/nucleo.js');

test('etapa: 0 sem semestre, 1 com semestre, 2 com matéria', () => {
  assert.equal(B.etapa({ s: null, m: null, p: null }), 0);
  assert.equal(B.etapa({ s: 's09', m: null, p: null }), 1);
  assert.equal(B.etapa({ s: 's09', m: 'x', p: null }), 2);
  assert.equal(B.etapa({ s: 's09', m: 'x', p: 'y' }), 2);
  assert.equal(B.etapa(null), 0);
  assert.equal(B.etapa(undefined), 0);
});

test('deslocamentoElastico: zero, crescente e limitado', () => {
  assert.equal(B.deslocamentoElastico(0), 0);
  let ant = 0;
  for (const d of [1, 10, 40, 100, 300, 1000]) {
    const r = B.deslocamentoElastico(d);
    assert.ok(r > ant, 'crescente em ' + d);
    ant = r;
  }
  assert.ok(B.deslocamentoElastico(5000) < 110);
});

test('deslocamentoElastico: simétrico e com a fórmula do design', () => {
  assert.equal(B.deslocamentoElastico(-80), -B.deslocamentoElastico(80));
  const esperado = 110 * (1 - 1 / (200 * 0.55 / 110 + 1));
  assert.ok(Math.abs(B.deslocamentoElastico(200) - esperado) < 0.001);
  assert.ok(Math.abs(B.deslocamentoElastico(100, 50, 1) - 50 * (1 - 1 / (100 / 50 + 1))) < 0.001);
});

const ok = { ok: true }, ruim = { ok: false }, na = { ok: false, na: true };
test('sequencia: certas seguidas no fim, sem gabarito não conta nem quebra', () => {
  assert.equal(B.sequencia([]), 0);
  assert.equal(B.sequencia([ok, ok, ok]), 3);
  assert.equal(B.sequencia([ok, ok, ruim, ok]), 1);
  assert.equal(B.sequencia([ok, na, ok]), 2);
  assert.equal(B.sequencia([ok, ok, ok, ruim]), 0);
  assert.equal(B.sequencia([na, na]), 0);
});
test('maiorSequencia: maior corrida em qualquer ponto', () => {
  assert.equal(B.maiorSequencia([]), 0);
  assert.equal(B.maiorSequencia([ok, ok, ok]), 3);
  assert.equal(B.maiorSequencia([ok, ok, ruim, ok]), 2);
  assert.equal(B.maiorSequencia([ok, na, ok]), 2);
  assert.equal(B.maiorSequencia([ok, ok, ok, ruim]), 3);
  assert.equal(B.maiorSequencia([na]), 0);
});
test('passoAnterior: matéria → semestre → tudo', () => {
  assert.deepEqual(B.passoAnterior({ s: 's09', m: 'x', p: 'y' }), { s: 's09', m: null, p: null });
  assert.deepEqual(B.passoAnterior({ s: 's09', m: '*', p: null }), { s: 's09', m: null, p: null });
  assert.deepEqual(B.passoAnterior({ s: 's09', m: null, p: null }), { s: null, m: null, p: null });
  assert.deepEqual(B.passoAnterior({ s: null, m: null, p: null }), { s: null, m: null, p: null });
  assert.deepEqual(B.passoAnterior(null), { s: null, m: null, p: null });
});
