import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const BQ = createRequire(import.meta.url)('../../js/nucleo.js');
const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

// extrai o texto das funcoes de index.html (encode/decode vivem la, dependem de globais)
function pega(ini, fim) {
  const a = html.indexOf(ini);
  assert.ok(a >= 0, 'nao achei: ' + ini);
  const b = html.indexOf(fim, a);
  assert.ok(b > a, 'nao achei fim: ' + fim);
  return html.slice(a, b);
}
const src = [
  pega('const b64e=', 'function decode('),
  pega('function decode(', '// quando cada questão'),
  pega('function mergeR(', '// envolve os trechos'),
].join('\n');

function monta({ byId = {}, CAT = {}, hist = {}, NOTES = {}, HL = {}, CRD = {}, MARK = {} } = {}) {
  const idValido = BQ.idValido;
  return new Function('byId', 'CAT', 'idValido', 'hist', 'NOTES', 'HL', 'CRD', 'MARK',
    src + '\nreturn {encode,decode}')(byId, CAT, idValido, hist, NOTES, HL, CRD, MARK);
}

const hist = {
  '1-13': { ok: true, pick: 'A', t: 5000 },
  '2-5': { ok: false, pick: 'B', t: 7000 },
  '3-116': { ok: true, pick: 'C', t: 9000 },
};
const NOTES = { '3-26': { t: 'minha nota', u: 3000, id: '3-26' } };
const HL = { '3-26': [[0, 10]] };
const code = monta({ hist, NOTES, HL }).encode();

test('BQ2 real com byId vazio mantém respostas, notas e grifos', () => {
  const r = monta({ byId: {}, CAT: { provas: [{ id: 's09-p1', questoes: [] }] } }).decode(code);
  assert.deepEqual(Object.keys(r.h).sort(), ['1-13', '2-5', '3-116']);
  assert.equal(r.h['1-13'].ok, true);
  assert.equal(r.h['2-5'].pick, 'B');
  assert.equal(r.n['3-26'].t, 'minha nota');
  assert.deepEqual(r.g['3-26'], [[0, 10]]);
});

test('id inválido é descartado em respostas, notas e grifos', () => {
  const b64 = o => 'BQ2:' + Buffer.from(JSON.stringify(o)).toString('base64');
  const c = b64({ h: { xx: [1, 'A', 1], 'xx-yy': [1, 'A', 1], '1-1': [1, 'A', 1] },
    n: { k1: ['n', 1, 'xx'], k2: ['n', 1, 'xx-yy'] }, g: { xx: [[0, 5]], 'xx-yy': [[0, 5]] } });
  const r = monta().decode(c);
  assert.deepEqual(Object.keys(r.h), ['1-1']);
  assert.deepEqual(r.n, {});
  assert.deepEqual(r.g, {});
});

test('BQ1 ainda decodifica', () => {
  const c = 'BQ1:' + Buffer.from(JSON.stringify({ '1-1': [1, 'A', 2] })).toString('base64');
  const r = monta().decode(c);
  assert.equal(r.h['1-1'].ok, true);
  assert.equal(r.h['1-1'].t, 2000);
});

test('id novo só vale se o catálogo lista', () => {
  const id = 's09-x-p1.q01';
  const c = 'BQ1:' + Buffer.from(JSON.stringify({ [id]: [1, 'A', 1] })).toString('base64');
  assert.deepEqual(Object.keys(monta({ CAT: {} }).decode(c).h), []);
  const cat = { provas: [{ id: 's09-x-p1', questoes: [id] }] };
  assert.deepEqual(Object.keys(monta({ CAT: cat }).decode(c).h), [id]);
});
