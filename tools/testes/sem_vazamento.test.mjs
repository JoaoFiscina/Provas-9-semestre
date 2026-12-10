import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

// Apenas os <script> inline do app (sem src): ignora CSS e HTML.
function scriptsApp() {
  const out = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) {
    const linhaIni = html.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length;
    out.push({ codigo: m[1], linhaIni });
  }
  return out;
}

function achar(re) {
  const achados = [];
  for (const { codigo, linhaIni } of scriptsApp()) {
    codigo.split('\n').forEach((l, i) => {
      re.lastIndex = 0;
      if (re.test(l)) achados.push(`linha ${linhaIni + i - 1 + 1}: ${l.trim().slice(0, 100)}`);
    });
  }
  return achados;
}

test('index.html nao acessa .d de questao diretamente (usar gk())', () => {
  assert.deepEqual(achar(/\.d(?![\w$])/g), []);
});

test('index.html nao le .p de questao diretamente (usar numProva/rotuloProva)', () => {
  // x.p em "${x.p?" e "md(x.p)" e o campo "pegadinha" da explicacao IA, nao a prova.
  const re = /(?:\b(?:q|tw|a\.q|b\.q|s\.q|it\.q|items?\[\w+\]\.q)\.p|\.q\.p|(?<!md\()\bx\.p(?!\?)|\bq\.p)(?![\w$])/g;
  assert.deepEqual(achar(re), []);
});
