import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classificarPar, agrupar } from '../lib/repetidas.mjs';

const alts = (...ts) => ts.map((t, i) => ({ l: 'ABCDE'[i], t }));
const base = {
  s: 'Paciente de 45 anos com dor torácica típica há 2 horas e supradesnivelamento de ST em parede anterior. Qual a conduta inicial mais adequada neste caso?',
  o: alts('Aspirina e angioplastia primária', 'Alta hospitalar com retorno ambulatorial', 'Observação por 24 horas em enfermaria', 'Solicitar ecocardiograma eletivo', 'Prescrever apenas analgésico oral'),
};
const q = (o = {}, id) => ({ id, ...base, ...o });

test('textos idênticos => repetida', () => {
  assert.equal(classificarPar(q(), q()).tipo, 'repetida');
});
test('número 5 -> 50 => não repetida', () => {
  const r = classificarPar(q({ s: 'Paciente usa 5 comprimidos ao dia de uma medicação para pressão alta há muito tempo e procura atendimento. Qual a conduta?' }),
    q({ s: 'Paciente usa 50 comprimidos ao dia de uma medicação para pressão alta há muito tempo e procura atendimento. Qual a conduta?' }));
  assert.notEqual(r.tipo, 'repetida');
});
test('2,5 equivale a 2.5', () => {
  const s = (n) => `Paciente recebe dose de ${n} mg por quilo de peso corporal ao dia durante o tratamento prolongado da infecção. Qual a conduta mais adequada?`;
  assert.equal(classificarPar(q({ s: s('2,5') }), q({ s: s('2.5') })).tipo, 'repetida');
});
test('correta -> incorreta => não repetida', () => {
  const s = (w) => `Sobre o tratamento do infarto agudo do miocárdio com supradesnivelamento do segmento ST, assinale a alternativa ${w}:`;
  const r = classificarPar(q({ s: s('correta') }), q({ s: s('incorreta') }));
  assert.notEqual(r.tipo, 'repetida');
});
test('alternativas embaralhadas => repetida', () => {
  const o = [...base.o].reverse().map((a, i) => ({ l: 'ABCDE'[i], t: a.t }));
  assert.equal(classificarPar(q(), q({ o })).tipo, 'repetida');
});
test('sim intermediária => cinza', () => {
  const a = q({ s: 'um dois tres quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezesseis dezessete dezoito dezenove vinte vinte-um vinte-dois vinte-tres final1', o: alts('x') });
  const b = q({ s: 'um dois tres quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezesseis dezessete dezoito dezenove vinte vinte-um vinte-dois vinte-tres final2', o: alts('x') });
  const r = classificarPar(a, b);
  assert.equal(r.tipo, 'cinza');
  assert.ok(r.sim >= 0.75 && r.sim < 0.92);
});
test('textos distintos => nova', () => {
  assert.equal(classificarPar(q(), q({ s: 'Outro assunto totalmente diferente sobre pediatria e vacinas', o: alts('a b c', 'd e f') })).tipo, 'nova');
});

test('agrupar reaproveita dup existente e é idempotente', () => {
  const ex = [{ ...q({}, 'e1'), dup: 'g_12345678' }];
  const novas = [q({}, 'n1'), q({ s: 'Tema completamente outro sobre cirurgia geral e abdome agudo inflamatório em adultos', o: alts('a1 b1', 'c1 d1') }, 'n2')];
  const r1 = agrupar(novas, ex, 'm1');
  assert.deepEqual(r1.atribuicoes, [{ id: 'n1', dup: 'g_12345678' }]);
  assert.deepEqual(agrupar(novas, ex, 'm1'), r1);
});
test('agrupar: existente sem dup recebe dup novo; novas repetidas entre si agrupam', () => {
  const r = agrupar([q({}, 'n1'), q({}, 'n2')], [q({}, 'e1')], 'm1');
  assert.equal(r.atribuicoes.length, 3);
  assert.equal(new Set(r.atribuicoes.map((a) => a.dup)).size, 1);
  assert.match(r.atribuicoes[0].dup, /^g_[0-9a-f]{8}$/);
  assert.deepEqual(agrupar([q({}, 'n1'), q({}, 'n2')], [q({}, 'e1')], 'm1'), r);
});
test('agrupar lista cinzas sem atribuir dup', () => {
  const a = q({ s: 'um dois tres quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezesseis dezessete dezoito dezenove vinte vinte-um vinte-dois vinte-tres final1', o: alts('x') }, 'a');
  const b = q({ s: 'um dois tres quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezesseis dezessete dezoito dezenove vinte vinte-um vinte-dois vinte-tres final2', o: alts('x') }, 'b');
  const r = agrupar([b], [a], 'm1');
  assert.deepEqual(r.atribuicoes, []);
  assert.equal(r.cinzas.length, 1);
  assert.equal(r.cinzas[0].a, 'a');
});

test('fidelidade com questoes.json', () => {
  const todas = JSON.parse(readFileSync(new URL('../../questoes.json', import.meta.url), 'utf8'));
  const grupos = new Map();
  for (const x of todas) if (x.d != null) (grupos.get(x.d) ?? grupos.set(x.d, []).get(x.d)).push(x);
  let cinzas = 0, falsas = [];
  const pai = new Map(todas.map((x) => [x.id, x.id]));
  const raiz = (i) => (pai.get(i) === i ? i : (pai.set(i, raiz(pai.get(i))), pai.get(i)));
  for (let i = 0; i < todas.length; i++) for (let j = i + 1; j < todas.length; j++) {
    const a = todas[i], b = todas[j];
    const r = classificarPar(a, b);
    const mesmo = a.d != null && a.d === b.d;
    if (r.tipo === 'repetida' && !mesmo) falsas.push([a.id, b.id, r.sim]);
    if (r.tipo !== 'nova') {
      if (mesmo) { pai.set(raiz(a.id), raiz(b.id)); if (r.tipo === 'cinza') cinzas++; }
    }
  }
  let ok = 0;
  const falhos = [];
  for (const [d, ms] of grupos) {
    if (new Set(ms.map((m) => raiz(m.id))).size === 1) ok++; else falhos.push(d);
  }
  console.log(`fidelidade: ${ok}/${grupos.size} grupos recuperados; falsas repetidas entre grupos: ${falsas.length}; cinza dentro de grupos: ${cinzas}; falhos: ${falhos}`);
  assert.deepEqual(falsas, []);
  assert.ok(ok >= 55, `recuperados ${ok}/${grupos.size}`);
});
