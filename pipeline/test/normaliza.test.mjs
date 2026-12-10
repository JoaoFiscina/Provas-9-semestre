import { test } from 'node:test';
import assert from 'node:assert/strict';
import { norm, trigramas, jaccard, distEdicao, assinatura } from '../lib/normaliza.mjs';

test('norm remove acento, minúsculas, pontuação', () => {
  assert.equal(norm('Não é Verdade!'), 'nao e verdade');
  assert.equal(norm('  A   B\n C '), 'a b c');
});

test('trigramas', () => {
  assert.deepEqual([...trigramas('a b c d')], ['a b c', 'b c d']);
  assert.deepEqual([...trigramas('a b')], ['a b']);
  assert.equal(trigramas('').size, 0);
});

test('jaccard', () => {
  assert.equal(jaccard(new Set(['a', 'b']), new Set(['a', 'b'])), 1);
  assert.equal(jaccard(new Set(['a']), new Set(['b'])), 0);
  assert.equal(jaccard(new Set(), new Set()), 1);
  assert.equal(jaccard(new Set(['a', 'b']), new Set(['b', 'c'])), 1 / 3);
});

test('distEdicao', () => {
  assert.equal(distEdicao('abc', 'abd'), 1);
  assert.equal(distEdicao('', 'abc'), 3);
  assert.equal(distEdicao('kitten', 'sitting'), 3);
  assert.equal(distEdicao('a', 'a'), 0);
});

test('assinatura', () => {
  assert.deepEqual(assinatura('Dose 5 mg, EXCETO a b'), { numeros: ['5'], negacoes: ['exceto'] });
  assert.deepEqual(assinatura('Não use 2,5 mg. Nunca não'), { numeros: ['2,5'], negacoes: ['nao', 'nunca', 'nao'] });
  assert.deepEqual(assinatura('nada'), { numeros: [], negacoes: [] });
});

test('assinatura: negações no plural e no masculino', () => {
  assert.deepEqual(assinatura('Assinale as incorretas, os falsos e as erradas').negacoes, ['incorretas', 'falsos', 'erradas']);
  assert.deepEqual(assinatura('Item incorreto, falso ou errado').negacoes, ['incorreto', 'falso', 'errado']);
  assert.deepEqual(assinatura('falsamente correto').negacoes, []);
});
