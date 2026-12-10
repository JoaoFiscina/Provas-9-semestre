import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cruzar, juntarCortes, deduplicarSobreposicao, numerar } from '../lib/cruza.mjs';

const alts = (...ts) => ts.map((t, i) => ({ l: 'ABCDE'[i], t }));
const q = (o = {}) => ({
  pag: 1, n: 1, corte: 'completo',
  s: 'Paciente de 45 anos com dor torácica há 2 horas. Qual a conduta mais adequada?',
  o: alts('Solicitar ECG', 'Alta hospitalar', 'Observação', 'Cateterismo'),
  tem_figura: false, g_letra: 'A', g_evidencia: 'gabarito oficial', g_confianca: 'alta',
  ...o,
});
const tipos = (r) => r.divergencias.map((d) => d.tipo);

test('A e B iguais => 0 divergências', () => {
  const r = cruzar([q(), q({ pag: 2, n: 2, s: 'Outra pergunta totalmente diferente sobre diabetes tipo 2.' })],
    [q(), q({ pag: 2, n: 2, s: 'Outra pergunta totalmente diferente sobre diabetes tipo 2.' })]);
  assert.equal(r.divergencias.length, 0);
  assert.equal(r.consolidado.length, 2);
});

test('número trocado => numeros', () => {
  const r = cruzar([q()], [q({ s: q().s.replace('45', '54') })]);
  assert.deepEqual(tipos(r), ['numeros']);
  assert.equal(r.divergencias[0].pag, 1);
  assert.equal(r.consolidado[0].s, q().s);
});

test('exceto faltando => negacao', () => {
  const a = q({ s: 'Todas as alternativas são causas de hipertensão, exceto uma, qual é essa alternativa agora?' });
  const b = q({ s: 'Todas as alternativas são causas de hipertensão, uma, qual é essa alternativa agora?' });
  assert.deepEqual(tipos(cruzar([a], [b])), ['negacao']);
});

test('gabarito diferente => gabarito', () => {
  assert.deepEqual(tipos(cruzar([q()], [q({ g_letra: 'B' })])), ['gabarito']);
});

test('3 vs 4 alternativas => n_alternativas', () => {
  const r = cruzar([q()], [q({ o: alts('Solicitar ECG', 'Alta hospitalar', 'Observação') })]);
  assert.ok(tipos(r).includes('n_alternativas'));
});

test('figura diferente => figura', () => {
  assert.deepEqual(tipos(cruzar([q()], [q({ tem_figura: true })])), ['figura']);
});

test('diferença só de ruído (<=2%) => sem divergência, mantém A', () => {
  const longo = 'palavra '.repeat(60) + 'final';
  const r = cruzar([q({ s: longo })], [q({ s: longo.replace('final', 'finai') })]);
  assert.equal(r.divergencias.length, 0);
  assert.equal(r.consolidado[0].s, longo);
});

test('texto diferente sem número/negação => texto', () => {
  const r = cruzar([q()], [q({ s: 'Paciente de 45 anos com dor torácica há 2 horas. Escolha a opção correta para manejo imediato do caso descrito.' })]);
  assert.deepEqual(tipos(r), ['texto']);
});

test('comprimentos diferentes: pareia por similaridade e reporta sem par', () => {
  const x = q({ pag: 1, s: 'Primeira questão sobre insuficiência cardíaca congestiva descompensada aguda.' });
  const y = q({ pag: 2, s: 'Segunda questão sobre pneumonia comunitária grave em idoso internado.' });
  const z = q({ pag: 3, s: 'Terceira questão sobre cetoacidose diabética em paciente jovem emergência.' });
  const r = cruzar([x, y, z], [x, z]);
  assert.equal(r.divergencias.length, 1);
  assert.equal(r.divergencias[0].tipo, 'texto');
  assert.equal(r.divergencias[0].detalhe, 'sem par');
  assert.equal(r.divergencias[0].pag, 2);
});

test('juntarCortes une continua + anterior', () => {
  const r = juntarCortes([
    q({ pag: 3, corte: 'continua', s: 'Parte um', o: alts('a1', 'a2') }),
    q({ pag: 4, corte: 'anterior', s: 'parte dois', o: alts('a3', 'a4') }),
    q({ pag: 4, n: 2 }),
  ]);
  assert.equal(r.length, 2);
  assert.equal(r[0].s, 'Parte um parte dois');
  assert.equal(r[0].o.length, 4);
  assert.equal(r[0].corte, 'completo');
  assert.equal(r[0].pag, 3);
});

test('questão repetida pela sobreposição aparece uma vez', () => {
  const curta = q({ o: alts('Solicitar ECG', 'Alta hospitalar', 'Observação', 'Cateterismo'), s: q().s.slice(0, -1) });
  const r = deduplicarSobreposicao([curta, q(), q({ pag: 2, n: 2, s: 'Outra coisa completamente diferente aqui.' })]);
  assert.equal(r.length, 2);
  assert.equal(r[0].s, q().s);
});

test('mesmo texto em páginas diferentes não é deduplicado', () => {
  assert.equal(deduplicarSobreposicao([q({ pag: 1 }), q({ pag: 2 })]).length, 2);
});

test('lote/página vazia não gera item', () => {
  assert.deepEqual(juntarCortes([]), []);
  assert.deepEqual(deduplicarSobreposicao([]), []);
  assert.deepEqual(cruzar([], []), { consolidado: [], divergencias: [] });
});

test('numerar sem buracos', () => {
  const r = numerar([q({ n: 1 }), q({ n: 7, pag: 2 }), q({ n: null, pag: 3 })]);
  assert.deepEqual(r.map((x) => x.seq), [1, 2, 3]);
  const r2 = numerar([q({ n: 1 }), q({ n: 2, pag: 2 })]);
  assert.deepEqual(r2.map((x) => x.seq), [1, 2]);
});
