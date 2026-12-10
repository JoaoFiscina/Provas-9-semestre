import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const { gk } = require(path.join(raiz, 'js', 'nucleo.js'));
const ler = (p) => JSON.parse(fs.readFileSync(path.join(raiz, p), 'utf8'));

const legado = ler('questoes.json');
const provas = [1, 2, 3].map((n) => ler(`dados/provas/s09/p${n}.json`));
const cat = ler('dados/catalogo.json');
const materias = cat.semestres[0].materias;

test('p1+p2+p3 reproduzem questoes.json (176, mesma ordem, deep-equal)', () => {
  const todas = provas.flatMap((p) => p.questoes);
  assert.equal(todas.length, 176);
  assert.deepEqual(todas, legado);
});

test('metadados das provas', () => {
  provas.forEach((p, i) => {
    const n = i + 1;
    assert.equal(p.id, `s09-p${n}`);
    assert.equal(p.semestre, 9);
    assert.equal(p.titulo, `Prova ${n}`);
    assert.equal(p.ordem, n);
  });
});

test('57 grupos d distintos', () => {
  const ds = new Set(legado.filter((q) => q.d != null).map((q) => q.d));
  assert.equal(ds.size, 57);
});

test('cada grupo tem um unico dono, na prova de menor ordem', () => {
  const grupos = new Map();
  for (const p of provas) for (const q of p.questoes) {
    const k = gk(q);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(p.ordem);
  }
  const grupoD = [...grupos.entries()].filter(([k]) => k.startsWith('d'));
  assert.equal(grupoD.length, 57);
  for (const [k, ordens] of grupoD) {
    const min = Math.min(...ordens);
    const donos = new Set(ordens.filter((o) => o === min));
    assert.equal(donos.size, 1, k);
  }
});

test('soma de unicas das 5 materias = 117', () => {
  assert.equal(materias.length, 5);
  let soma = 0;
  for (const m of materias) {
    assert.equal(m.tipo, 'area');
    for (const pr of m.provas) {
      assert.equal(pr.unicas + pr.repetidas, pr.total);
      soma += pr.unicas;
    }
  }
  assert.equal(soma, 117);
});

test('catalogo coerente com os dados', () => {
  assert.equal(cat.versao, 1);
  const total = materias.flatMap((m) => m.provas).reduce((s, p) => s + p.total, 0);
  assert.equal(total, 176);
  assert.equal(cat.provas.length, 3);
  const ids = new Set(legado.map((q) => q.id));
  for (const p of cat.provas) for (const id of p.questoes) assert.ok(ids.has(id));
  for (const m of materias) for (const g of Object.values(m.grupos)) for (const id of g) assert.ok(ids.has(id));
});

test('cartoes.json intacto e referencias existem', () => {
  const cartoes = ler('cartoes.json');
  assert.equal(cartoes.length, 135);
  const ids = new Set(legado.map((q) => q.id));
  for (const c of cartoes) if (c.q != null) assert.ok(ids.has(c.q), c.q);
});

test('ids legados 1-13, 1-26, 3-26 presentes', () => {
  const ids = new Set(provas.flatMap((p) => p.questoes.map((q) => q.id)));
  for (const id of ['1-13', '1-26', '3-26']) assert.ok(ids.has(id), id);
});
