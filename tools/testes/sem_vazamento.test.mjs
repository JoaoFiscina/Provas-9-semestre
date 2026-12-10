import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

test('index.html nao acessa .d de questao diretamente (usar gk())', () => {
  const re = /\b(q|x|tw|a\.q|b\.q)\.d(?!\w)/g;
  const achados = [];
  html.split('\n').forEach((l, i) => {
    if (re.test(l)) achados.push(`linha ${i + 1}: ${l.trim().slice(0, 100)}`);
    re.lastIndex = 0;
  });
  assert.deepEqual(achados, []);
});
