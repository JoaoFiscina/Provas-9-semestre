import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const B = createRequire(import.meta.url)('../../js/nucleo.js');
const rd = p => JSON.parse(fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8'));
const cat = rd('dados/catalogo.json');
const Q = rd('questoes.json');
const pid = B.indicePid(cat);
const ids = esc => B.idsDoEscopo(cat, esc, Q, pid);
const N = { s: null, m: null, p: null };

test('indicePid cobre todas as questões do catálogo', () => {
  assert.equal(Object.keys(pid).length, cat.semestres.reduce((a, s) => a + s.materias.reduce((b, m) => b + m.provas.reduce((c, p) => c + p.total, 0), 0), 0));
  assert.equal(pid['1-1'], 's09-p1'); assert.equal(pid['3-116'], 's09-p3');
});
test('escopo vazio = tudo (null)', () => assert.equal(ids(N), null));
test('semestre 9 = todas as 176', () => assert.equal(ids({ s: 's09', m: null, p: null }).size, 176));
test('as 5 matérias do 9º particionam as 176 sem sobra nem repetição', () => {
  const s9 = cat.semestres.find(s => s.id === 's09');
  assert.equal(s9.materias.length, 5);
  const todos = [];
  for (const m of s9.materias) todos.push(...ids({ s: 's09', m: m.id, p: null }));
  assert.equal(todos.length, 176); assert.equal(new Set(todos).size, 176);
});
test('matéria + prova filtra por prova e por área', () => {
  const m = cat.semestres.find(s => s.id === 's09').materias.find(x => x.id === 's09-clinica-medica');
  const set = ids({ s: 's09', m: m.id, p: 's09-p2' });
  const esperado = Q.filter(q => q.p === 2 && q.a === 'Clínica Médica').map(q => q.id);
  assert.deepEqual([...set].sort(), esperado.sort());
  assert.ok(esperado.length > 0);
});
test('semestre sem provas dá conjunto vazio', () => {
  assert.equal(ids({ s: 's01', m: null, p: null }).size, 0);
});
test('semestre inexistente dá conjunto vazio, escopoValido volta para tudo', () => {
  assert.equal(ids({ s: 'xx', m: null, p: null }).size, 0);
  assert.deepEqual(B.escopoValido(cat, { s: 'xx', m: 'a', p: 'b' }), N);
  assert.deepEqual(B.escopoValido(cat, { s: 's09', m: 'inexistente', p: 's09-p1' }), { s: 's09', m: null, p: null });
  assert.deepEqual(B.escopoValido(cat, { s: 's09', m: 's09-clinica-medica', p: 'nao' }), { s: 's09', m: 's09-clinica-medica', p: null });
  assert.deepEqual(B.escopoValido(cat, { s: 's09', m: 's09-clinica-medica', p: 's09-p3' }), { s: 's09', m: 's09-clinica-medica', p: 's09-p3' });
  assert.deepEqual(B.escopoValido(cat, null), N);
});
test('rótulos', () => {
  assert.equal(B.rotuloEscopo(cat, N), 'Todas as provas');
  assert.equal(B.rotuloEscopo(cat, { s: 's09', m: null, p: null }), '9º semestre');
  assert.equal(B.rotuloEscopo(cat, { s: 's09', m: 's09-clinica-medica', p: 's09-p2' }), 'Clínica Médica · Prova 2');
});
test('catálogo tem os 12 semestres, só do 3º ao 7º, 9º e 10º com matérias', () => {
  assert.deepEqual(cat.semestres.map(s => s.id), Array.from({ length: 12 }, (_, i) => 's' + String(i + 1).padStart(2, '0')));
  assert.deepEqual(cat.semestres.filter(s => s.materias.length).map(s => s.id), ['s03', 's04', 's05', 's06', 's07', 's09', 's10']);
});

test('"todas as matérias" (m = "*") cobre o semestre inteiro e filtra por prova', () => {
  const T = { s: 's09', m: '*', p: null };
  assert.equal(ids(T).size, 176);
  assert.deepEqual([...ids({ ...T, p: 's09-p1' })].sort(), Object.keys(pid).filter(i => pid[i] === 's09-p1').sort());
  assert.equal(B.materiasDoEscopo(cat, T).length, 5);
  assert.equal(B.etapa(T), 2);
});
test('"todas as matérias": escopoValido e rótulo', () => {
  assert.deepEqual(B.escopoValido(cat, { s: 's09', m: '*', p: null }), { s: 's09', m: '*', p: null });
  assert.deepEqual(B.escopoValido(cat, { s: 's09', m: '*', p: 's09-p2' }), { s: 's09', m: '*', p: 's09-p2' });
  assert.deepEqual(B.escopoValido(cat, { s: 's09', m: '*', p: 'nao' }), { s: 's09', m: '*', p: null });
  const um = { semestres: [{ id: 's02', titulo: '2º semestre', materias: [{ id: 'a', titulo: 'A', tipo: 'disciplina', provas: [] }] }], provas: [] };
  assert.deepEqual(B.escopoValido(um, { s: 's02', m: '*', p: null }), { s: 's02', m: null, p: null });
  assert.equal(B.rotuloEscopo(cat, { s: 's09', m: '*', p: null }), '9º semestre · Todas as matérias');
  assert.equal(B.rotuloEscopo(cat, { s: 's09', m: '*', p: 's09-p2' }), '9º semestre · Todas as matérias · Prova 2');
});
