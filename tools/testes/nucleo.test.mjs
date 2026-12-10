import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { gk, idValido, numProva, rotuloProva } = createRequire(import.meta.url)('../../js/nucleo.js');

const cat = { provas: [
  { id: 's09-x-p1', ordem: 3, titulo: 'Prova Especial', questoes: ['s09-x-p1.q01'] },
  { id: 's09-y-p2', ordem: 5, questoes: ['s09-y-p2.q01'] },
] };

test('gk', () => {
  assert.equal(gk({ id: '1-1', d: null }), '1-1');
  assert.equal(gk({ id: '1-2', d: 4 }), 'd4');
  assert.equal(gk({ id: '1-3', d: 0 }), 'd0');
  assert.equal(gk({ id: 's09-x-p1.q01', dup: 'g_ab12cd34' }), 'g_ab12cd34');
});
test('idValido legado e invalido', () => {
  assert.equal(idValido('3-116', {}), true);
  assert.equal(idValido('3-116', null), true);
  assert.equal(idValido('xx', {}), false);
});
test('idValido formato novo', () => {
  assert.equal(idValido('s09-x-p1.q01', cat), true);
  assert.equal(idValido('s09-x-p1.q99', cat), false);
  assert.equal(idValido('s09-x-p1.q01', {}), false);
  assert.equal(idValido('s09-x-p1.q01', null), false);
  assert.equal(idValido('s09-x-p1.q01', { ids: new Set(['s09-x-p1.q01']) }), true);
  assert.equal(idValido('s09-x-p1.q01', { ids: ['s09-x-p1.q01'] }), true);
});
test('numProva / rotuloProva', () => {
  assert.equal(numProva({ p: 2 }), 2);
  assert.equal(rotuloProva({ p: 2 }), 'Prova 2');
  assert.equal(numProva({ id: 's09-x-p1.q01' }, cat), 3);
  assert.equal(numProva({ id: 'zz.q01', prova: 's09-y-p2' }, cat), 5);
  assert.equal(numProva({ id: 's09-x-p1.q01' }, {}), 0);
  assert.equal(rotuloProva({ id: 's09-x-p1.q01' }, cat), 'Prova Especial');
  assert.equal(rotuloProva({ id: 's09-y-p2.q01' }, cat), 'Prova 5');
});
test('rotuloProva com catalogo nulo em id de formato novo nao lanca', () => {
  assert.doesNotThrow(() => rotuloProva({ id: 's09-x-p1.q01' }, null));
  assert.equal(rotuloProva({ id: 's09-x-p1.q01' }, null), 'Prova 0');
});
test('numeros legados de p continuam valendo', () => {
  assert.equal(rotuloProva({ id: '2-5', p: 2 }, null), 'Prova 2');
  assert.equal(numProva({ id: '2-5', p: 2 }, null), 2);
});
