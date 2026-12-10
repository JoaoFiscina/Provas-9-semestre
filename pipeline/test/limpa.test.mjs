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

import { compararNumerosLidos, lerNumeros } from '../lib/limpa.mjs';

const dif = (a, b) => compararNumerosLidos(a, b) !== null;

test('compararNumerosLidos: unidade diferente nos dois lados, comparador e sinal divergem', () => {
  assert.ok(dif(['5 mg'], ['5 g']));
  assert.ok(dif(['<5'], ['>5']));
  assert.ok(dif(['<5'], ['≥5']));
  assert.ok(dif(['>5'], ['≥5']));
  assert.ok(dif(['-5'], ['5']));
  assert.ok(dif(['0,5'], ['5']));
  assert.ok(dif(['10 anos'], ['15 anos']));
  assert.ok(dif(['5mm'], ['9mm']));
  assert.ok(dif(['95'], []));
});

test('compararNumerosLidos: ruído de formatação e unidade só de um lado não diverge', () => {
  assert.ok(!dif(['10 anos'], ['10']));
  assert.ok(!dif(['mm Hg', '95 mm Hg'], ['mmHg', '95mmHg']));
  assert.ok(!dif(['0,5'], ['0.5']));
  assert.ok(!dif(['anos', 'horas'], []));
  assert.ok(!dif(['160x100'], ['160', '100']));
  assert.ok(!dif(['10-valente', 'pcv-10'], ['10', '10']));
  assert.ok(!dif(['5 mg'], ['5mg']));
  assert.ok(!dif(['≥5'], ['>=5']));
  assert.ok(!dif(undefined, undefined));
});

test('lerNumeros extrai sinal, número e unidade', () => {
  assert.deepEqual(lerNumeros(['≥ 5,5 mg/dl']), [{ num: '5.5', sinal: '≥', unidade: 'mg/dl' }]);
  assert.deepEqual(lerNumeros(['10 anos de idade']), [{ num: '10', sinal: null, unidade: 'anos' }]);
});
