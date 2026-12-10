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
// Enunciado e alternativas longos: uma troca de palavra mantém sim >= 0,92,
// então só as travas (números, negações, gabarito) separam os pares.
const longo = (n) => Array.from({ length: n }, (_, i) => 'termo' + i).join(' ');
const longa = (extra) => ({
  s: `Paciente em seguimento ambulatorial ${extra} ${longo(120)}. Qual a conduta?`,
  o: alts(`conduta um ${longo(25)}`, `conduta dois ${longo(25)}`, `conduta tres ${longo(25)}`),
});

test('número 5 -> 50 => cinza só pela trava de números', () => {
  const r = classificarPar(q(longa('usa 5 comprimidos')), q(longa('usa 50 comprimidos')));
  assert.ok(r.sim >= 0.92, 'sim=' + r.sim);
  assert.equal(r.tipo, 'cinza');
  assert.match(r.motivo, /números/);
});
test('correta -> incorreta => cinza só pela trava de negações', () => {
  const r = classificarPar(q(longa('assinale a correta')), q(longa('assinale a incorreta')));
  assert.ok(r.sim >= 0.92, 'sim=' + r.sim);
  assert.equal(r.tipo, 'cinza');
  assert.match(r.motivo, /negações/);
});
test('negação movida do enunciado para a alternativa => não repetida', () => {
  const a = q({ s: longa('nao').s, o: alts('x ' + longo(20), 'y ' + longo(20)) });
  const b = q({ s: longa('').s, o: alts('x nao ' + longo(20), 'y ' + longo(20)) });
  assert.notEqual(classificarPar(a, b).tipo, 'repetida');
});
test('gabarito diferente => cinza; ausente => sem efeito', () => {
  const base = longa('x');
  const r = classificarPar(q({ ...base, g: 'a' }), q({ ...base, g: 'b' }));
  assert.equal(r.tipo, 'cinza');
  assert.match(r.motivo, /gabarito diferente/);
  assert.equal(classificarPar(q({ ...base, g: 'a' }), q({ ...base })).tipo, 'repetida');
});
test('gabarito comparado pelo texto quando alternativas embaralhadas', () => {
  const base = longa('x');
  const inv = [...base.o].reverse().map((x, i) => ({ l: 'ABC'[i], t: x.t }));
  // A (texto "conduta um") vs C no embaralhado (também "conduta um") => mesmo gabarito
  assert.equal(classificarPar(q({ ...base, g: 'A' }), q({ s: base.s, o: inv, g: 'C' })).tipo, 'repetida');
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

test('agrupar: nova que liga dois grupos existentes não funde nem atribui', () => {
  const e1 = { ...q({}, 'e1'), dup: 'g_aaaaaaaa' };
  const e2 = { ...q({}, 'e2'), dup: 'g_bbbbbbbb' };
  const r = agrupar([q({}, 'n1')], [e1, e2], 'm1');
  assert.deepEqual(r.atribuicoes, []);
  assert.ok(r.cinzas.some((c) => c.motivo === 'liga grupos diferentes'));
});
test('agrupar: fundador = menor id, independente da ordem das novas', () => {
  const ids = ['1-9', '1-10', '1-2', '2-1'];
  const mk = (arr) => arr.map((id) => q({}, id));
  const r1 = agrupar(mk(ids), [], 'm1');
  const r2 = agrupar(mk([...ids].reverse()), [], 'm1');
  const r3 = agrupar(mk([ids[2], ids[0], ids[3], ids[1]]), [], 'm1');
  assert.deepEqual(r1, r2);
  assert.deepEqual(r1, r3);
  assert.equal(r1.atribuicoes.length, 4);
  assert.equal(new Set(r1.atribuicoes.map((a) => a.dup)).size, 1);
  assert.equal(r1.atribuicoes[0].dup, agrupar([q({}, '1-2'), q({}, 'zz')], [], 'm1').atribuicoes[0].dup);
});
test('agrupar: idempotente ao devolver a saída como existentes', () => {
  const novas = [q({}, 'n1'), q({}, 'n2'), q({ s: 'Tema outro sobre cirurgia geral abdome agudo inflamatório em adultos', o: alts('a1 b1', 'c1 d1') }, 'n3')];
  const r1 = agrupar(novas, [], 'm1');
  const dupDe = new Map(r1.atribuicoes.map((a) => [a.id, a.dup]));
  const existentes = novas.map((n) => ({ ...n, ...(dupDe.has(n.id) ? { dup: dupDe.get(n.id) } : {}) }));
  const r2 = agrupar([], existentes, 'm1');
  assert.deepEqual(r2.atribuicoes, []);
  const r3 = agrupar([q({}, 'n4')], existentes, 'm1');
  assert.deepEqual(r3.atribuicoes, [{ id: 'n4', dup: dupDe.get('n1') }]);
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
  assert.equal(grupos.size, 57);
  assert.equal(ok, 57, `recuperados ${ok}/${grupos.size}`);
});
