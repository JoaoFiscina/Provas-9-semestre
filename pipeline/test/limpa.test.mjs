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

import { normNumeroLido, limparAlternativas, limitarConfianca } from '../lib/limpa.mjs';

test('limparEnunciado com acentos decompostos (NFD)', () => {
  const nfd = 'Sobre a PCR:\nEscolha uma opção:'.normalize('NFD');
  assert.equal(limparEnunciado(nfd), 'Sobre a PCR:');
});

test('limparAlternativas limpa o rodapé da última alternativa', () => {
  const o = [{ l: 'A', t: 'um' }, { l: 'B', t: 'dois\nEscolha uma opção:' }];
  assert.deepEqual(limparAlternativas(o), [{ l: 'A', t: 'um' }, { l: 'B', t: 'dois' }]);
  assert.equal(limparAlternativas(undefined), undefined);
});

test('normNumeroLido ignora só formatação', () => {
  assert.equal(normNumeroLido('mm Hg'), normNumeroLido('mmHg'));
  assert.equal(normNumeroLido('10 anos'), normNumeroLido('10anos'));
  assert.equal(normNumeroLido('1,5'), normNumeroLido('1.5'));
  assert.equal(normNumeroLido(' 22,800 '), '22.800');
  assert.equal(normNumeroLido('(95)'), '95');
  assert.notEqual(normNumeroLido('95'), normNumeroLido('85'));
  assert.notEqual(normNumeroLido('10 anos'), normNumeroLido('15 anos'));
});

test('limitarConfianca: dica verde nunca passa de media', () => {
  assert.equal(limitarConfianca({ g_evidencia: 'Dica verde: visto', g_confianca: 'alta' }).g_confianca, 'media');
  assert.equal(limitarConfianca({ g_evidencia: 'dica verde', g_confianca: 'baixa' }).g_confianca, 'baixa');
  assert.equal(limitarConfianca({ g_evidencia: 'a: A resposta correta é', g_confianca: 'alta' }).g_confianca, 'alta');
  assert.equal(limitarConfianca({ g_evidencia: null, g_confianca: 'alta' }).g_confianca, 'alta');
});

import { tokensNumericos } from '../lib/limpa.mjs';

test('tokensNumericos: só os números, sem unidades soltas nem formatação', () => {
  assert.deepEqual(tokensNumericos(['anos', 'horas']), []);
  assert.deepEqual(tokensNumericos(['160x100']), ['100', '160']);
  assert.deepEqual(tokensNumericos(['160', '100']), ['100', '160']);
  assert.deepEqual(tokensNumericos(['1,5 mg', '22,800']), ['1.5', '22.800']);
  assert.deepEqual(tokensNumericos(['10-valente', 'pcv-10']), ['10', '10']);
  assert.deepEqual(tokensNumericos(undefined), []);
});
