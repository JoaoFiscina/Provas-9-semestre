import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normLetra, limparEnunciado } from '../lib/limpa.mjs';

test('normLetra: maiúscula, uma letra, sem pontuação', () => {
  assert.equal(normLetra('a'), 'A');
  assert.equal(normLetra(' b) '), 'B');
  assert.equal(normLetra('C.'), 'C');
  assert.equal(normLetra('(d)'), 'D');
  assert.equal(normLetra(null), null);
  assert.equal(normLetra(undefined), null);
  assert.equal(normLetra(''), null);
  assert.equal(normLetra('null'), null);
  assert.equal(normLetra('nenhuma'), null);
  assert.equal(normLetra('ab'), null);
});

test('limparEnunciado remove "Escolha uma opção:" final, só no fim', () => {
  assert.equal(limparEnunciado('Sobre a PCR:\nEscolha uma opção:'), 'Sobre a PCR:');
  assert.equal(limparEnunciado('Sobre a PCR: escolha uma opcao: '), 'Sobre a PCR:');
  assert.equal(limparEnunciado('Texto normal'), 'Texto normal');
  assert.equal(limparEnunciado('Escolha uma opção: e depois mais texto'), 'Escolha uma opção: e depois mais texto');
  assert.equal(limparEnunciado(undefined), undefined);
});
