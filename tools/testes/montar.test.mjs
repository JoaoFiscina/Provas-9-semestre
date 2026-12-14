import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { montarQ } = createRequire(import.meta.url)('../../js/nucleo.js');
const rd = p => JSON.parse(fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8'));
const cat = rd('dados/catalogo.json');
const carrega = () => {
  const m = {};
  for (const s of cat.semestres) for (const ma of s.materias) for (const p of ma.provas) m[p.arquivo] = rd(p.arquivo);
  return m;
};
const clone = o => JSON.parse(JSON.stringify(o));

test('montarQ reproduz questoes.json nas 176 do 9º (mesma ordem) e acrescenta as do 10º', () => {
  const q = montarQ(cat, carrega());
  assert.equal(q.length, cat.semestres.reduce((a, s) => a + s.materias.reduce((b, m) => b + m.provas.reduce((c, p) => c + p.total, 0), 0), 0));
  assert.deepEqual(q.slice(0, 176), rd('questoes.json'));
  assert.ok(q.slice(176).every(x => !/^\d/.test(x.id)));
});
test('arquivo ausente no catálogo', () => {
  const c = clone(cat); delete c.semestres.find(s => s.id === 's09').materias[0].provas[0].arquivo;
  assert.throws(() => montarQ(c, carrega()), /sem arquivo/);
});
test('arquivo não carregado', () => {
  const m = carrega(); delete m[cat.semestres.find(s => s.id === 's09').materias[0].provas[0].arquivo];
  assert.throws(() => montarQ(cat, m), /não carregado/);
});
test('questoes não é array', () => {
  const m = carrega(); m[cat.semestres.find(s => s.id === 's09').materias[0].provas[0].arquivo].questoes = {};
  assert.throws(() => montarQ(cat, m), /sem lista/);
});
test('contagem diferente do catálogo', () => {
  const m = carrega(); m[cat.semestres.find(s => s.id === 's09').materias[0].provas[0].arquivo].questoes.pop();
  assert.throws(() => montarQ(cat, m), /contagem/);
});
test('ordem ausente', () => {
  const c = clone(cat); delete c.semestres.find(s => s.id === 's09').materias[0].provas[1].ordem;
  assert.throws(() => montarQ(c, carrega()), /sem ordem/);
});
