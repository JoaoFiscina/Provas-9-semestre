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
const materias = cat.semestres.find(s => s.id === 's09').materias;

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
    assert.equal(p.periodo, [ '2025.1', '2024.2', null ][i]);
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
    assert.equal(ordens.filter((o) => o === min).length, 1, k);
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
  assert.equal(total, 176); // as matérias do 9º (o 10º tem testes próprios em escopo/montar)
  const do9 = cat.provas.filter((p) => p.id.startsWith('s09-'));
  assert.equal(do9.length, 3);
  const ids = new Set(legado.map((q) => q.id));
  for (const p of do9) for (const id of p.questoes) assert.ok(ids.has(id));
  for (const m of materias) for (const g of Object.values(m.grupos)) for (const id of g) assert.ok(ids.has(id));
});

test('cartoes.json intacto e referencias existem', () => {
  const cartoes = ler('cartoes.json');
  assert.equal(cartoes.length, 135);
  const ids = new Set(legado.map((q) => q.id));
  const comQ = cartoes.filter((c) => c.q != null);
  assert.equal(comQ.length, 135);
  for (const c of comQ) assert.ok(ids.has(c.q), c.q);
});

test('ids legados 1-13, 1-26, 3-26 presentes', () => {
  const ids = new Set(provas.flatMap((p) => p.questoes.map((q) => q.id)));
  for (const id of ['1-13', '1-26', '3-26']) assert.ok(ids.has(id), id);
});

const ESPERADO = {
  's09-saude-coletiva-e-mfc': [[1, 3, 3], [2, 3, 3], [3, 9, 3]],
  's09-clinica-medica': [[1, 6, 6], [2, 6, 4], [3, 11, 2]],
  's09-ginecologia-e-obstetricia': [[1, 8, 8], [2, 8, 8], [3, 47, 31]],
  's09-previdencia-e-saude-do-trabalhador': [[1, 1, 1], [2, 1, 1], [3, 3, 1]],
  's09-pediatria-e-neonatologia': [[1, 12, 12], [2, 12, 12], [3, 46, 22]]
};

test('tabela esperada por materia (ordem, total, unicas)', () => {
  assert.deepEqual(materias.map((m) => m.id).sort(), Object.keys(ESPERADO).sort());
  for (const m of materias) {
    assert.deepEqual(m.provas.map((p) => [p.ordem, p.total, p.unicas]), ESPERADO[m.id], m.id);
  }
});

test('ids das materias distintos', () => {
  assert.equal(new Set(materias.map((m) => m.id)).size, materias.length);
});

test('unicas recalculadas de forma independente batem com o catalogo', () => {
  for (const m of materias) {
    const doArea = provas.map((p) => ({ p, qs: p.questoes.filter((q) => q.a === m.filtroArea) })).filter((x) => x.qs.length);
    // menor ordem em que cada grupo aparece nesta materia
    const menor = new Map();
    for (const { p, qs } of doArea) for (const q of qs) {
      const k = gk(q);
      menor.set(k, Math.min(menor.has(k) ? menor.get(k) : Infinity, p.ordem));
    }
    const recalc = doArea.map(({ p, qs }) => {
      const unicas = qs.filter((q) => menor.get(gk(q)) === p.ordem).length;
      const semGabarito = qs.filter((q) => q.g == null || q.g === '').length;
      return { id: p.id, ordem: p.ordem, total: qs.length, unicas, repetidas: qs.length - unicas, semGabarito };
    });
    const doCatalogo = m.provas.map(({ id, ordem, total, unicas, repetidas, semGabarito }) => ({ id, ordem, total, unicas, repetidas, semGabarito }));
    assert.deepEqual(doCatalogo, recalc, m.id);
  }
});

test('cada grupo d vive numa unica area', () => {
  const areas = new Map();
  for (const q of legado) if (q.d != null) {
    if (!areas.has(q.d)) areas.set(q.d, new Set());
    areas.get(q.d).add(q.a);
  }
  for (const [d, set] of areas) assert.equal(set.size, 1, 'd' + d);
});

test('semGabarito: 4 no total, todos em Ginecologia/Prova 3', () => {
  const lista = materias.flatMap((m) => m.provas.filter((p) => p.semGabarito > 0).map((p) => [m.id, p.id, p.semGabarito]));
  assert.deepEqual(lista, [['s09-ginecologia-e-obstetricia', 's09-p3', 4]]);
});
