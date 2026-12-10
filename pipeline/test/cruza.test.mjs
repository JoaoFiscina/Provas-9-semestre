import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cruzar, juntarCortes, deduplicarSobreposicao, deduplicarSobreposicaoComAvisos, numerar } from '../lib/cruza.mjs';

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

test('diferença só de espaço/acento/pontuação => sem divergência, mantém A', () => {
  const r = cruzar([q()], [q({ s: q().s.toUpperCase().replace('TORÁCICA', 'toracica').replace('?', ' ?') })]);
  assert.equal(r.divergencias.length, 0);
  assert.equal(r.consolidado[0].s, q().s);
});

test('hipo vs hiper dentro de enunciado longo => divergência texto', () => {
  const longo = 'palavra '.repeat(60);
  const r = cruzar([q({ s: longo + 'hipotireoidismo grave' })], [q({ s: longo + 'hipertireoidismo grave' })]);
  assert.deepEqual(tipos(r), ['texto']);
  assert.match(r.divergencias[0].detalhe, /hipotireoidismo/);
});

test('alternativa trocada (nome de droga) => divergência texto', () => {
  const r = cruzar([q()], [q({ o: alts('Solicitar ECG', 'Alta hospitalar', 'Observação', 'Heparina') })]);
  assert.deepEqual(tipos(r), ['texto']);
  assert.match(r.divergencias[0].detalhe, /alternativa D/);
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

test('ordem a,b,a2,b2 na mesma página deduplica para a,b', () => {
  const a = q({ pag: 5, n: null, s: 'Questão alfa sobre asma brônquica persistente grave em criança.' });
  const b = q({ pag: 5, n: null, s: 'Questão beta sobre glomerulonefrite pós-estreptocócica em escolar.', g_letra: 'C' });
  const r = deduplicarSobreposicao([a, b, { ...a }, { ...b }]);
  assert.equal(r.length, 2);
  assert.equal(r[0].s, a.s);
  assert.equal(r[1].s, b.s);
});

test('quase idênticas na mesma página que diferem por um número são mantidas, com aviso', () => {
  const longo = 'palavra '.repeat(80);
  const a = q({ n: null, s: longo + 'dose de 5 mg ao dia' });
  const b = q({ n: null, s: longo + 'dose de 6 mg ao dia' });
  const r = deduplicarSobreposicaoComAvisos([a, b]);
  assert.equal(r.questoes.length, 2);
  assert.deepEqual(r.avisos, [{ pag: 1, detalhe: 'sobreposicao ambigua' }]);
  assert.ok(cruzar([a, b], [a, b]).divergencias.some((d) => d.detalhe === 'sobreposicao ambigua'));
});

test('quase idênticas com g_letra ou n diferentes são mantidas', () => {
  assert.equal(deduplicarSobreposicao([q(), q({ g_letra: 'B' })]).length, 2);
  assert.equal(deduplicarSobreposicao([q(), q({ n: 2 })]).length, 2);
});

test('comprimentos diferentes com uma palavra trocada não duplica no consolidado', () => {
  const base = 'Paciente masculino com quadro prolongado de dispneia progressiva e tosse seca crônica, exame físico com estertores';
  const a1 = q({ pag: 1, s: base + ' em velcro bilaterais, qual o diagnóstico mais provável?' });
  const b1 = q({ pag: 1, s: base + ' em bases pulmonares, qual o diagnóstico mais provável?' });
  const a2 = q({ pag: 2, s: 'Segunda questão sobre pneumonia comunitária grave em idoso internado.' });
  const r = cruzar([a1, a2], [b1]);
  assert.equal(r.consolidado.length, 2);
  assert.equal(r.consolidado[0].s, a1.s);
  assert.ok(r.divergencias.some((d) => d.detalhe === 'sem par' && d.pag === 2));
});

test('pareamento forçado na mesma página quando a similaridade é baixa', () => {
  const a1 = q({ pag: 1, s: 'alfa beta gama delta epsilon zeta eta teta iota kappa lambda' });
  const b1 = q({ pag: 1, s: 'um dois tres quatro cinco seis sete oito nove dez onze' });
  const a2 = q({ pag: 2, s: 'Segunda questão sobre pneumonia comunitária grave em idoso internado.' });
  const r = cruzar([a1, a2], [b1]);
  assert.equal(r.consolidado.length, 2);
  assert.ok(r.divergencias.some((d) => d.detalhe === 'pareamento forçado'));
});

test('cortes órfãos são reportados', () => {
  const r = cruzar([q({ corte: 'continua' })], [q({ corte: 'continua' })]);
  assert.ok(r.divergencias.some((d) => d.detalhe === 'corte orfao' && d.pag === 1));
  assert.equal(r.divergencias.filter((d) => d.detalhe === 'corte orfao').length, 1);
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

test('g_letra em caixas diferentes não diverge', () => {
  const r = cruzar([q({ g_letra: 'a' })], [q({ g_letra: 'A' })]);
  assert.equal(r.divergencias.length, 0);
});

test('numeros_lidos diferentes entre A e B => divergência numeros (mesmo com texto igual)', () => {
  const r = cruzar([q({ numeros_lidos: ['95', 'mmHg'] })], [q({ numeros_lidos: ['85', 'mmHg'] })]);
  assert.ok(r.divergencias.some((d) => d.tipo === 'numeros' && /numeros_lidos/.test(d.detalhe) && /95/.test(d.detalhe) && /85/.test(d.detalhe)));
});

test('numeros_lidos iguais em outra ordem, ou ausentes nos dois => sem divergência', () => {
  assert.equal(cruzar([q({ numeros_lidos: ['95', 'mmHg'] })], [q({ numeros_lidos: [' mmHg', '95'] })]).divergencias.length, 0);
  assert.equal(cruzar([q()], [q()]).divergencias.length, 0);
});

test('numeros_lidos presente só em um lado => divergência numeros', () => {
  assert.ok(cruzar([q({ numeros_lidos: ['95'] })], [q()]).divergencias.some((d) => d.tipo === 'numeros'));
});

const longo = 'palavra '.repeat(80);
test('mesma página lida em dois lotes com dígito diferente => uma questão só, divergência numeros', () => {
  const a = q({ n: null, lote: '7-10', s: longo + 'dose de 5 mg ao dia' });
  const b = q({ n: null, lote: '10-13', s: longo + 'dose de 6 mg ao dia' });
  const r = deduplicarSobreposicaoComAvisos([a, b]);
  assert.equal(r.questoes.length, 1);
  assert.equal(r.avisos.length, 1);
  assert.equal(r.avisos[0].tipo, 'numeros');
  assert.ok(cruzar([a, b], [a, b]).divergencias.some((d) => d.tipo === 'numeros'));
});

test('mesma página e mesmo lote com dígito diferente continua sendo duas questões', () => {
  const a = q({ n: null, lote: '7-10', s: longo + 'dose de 5 mg ao dia' });
  const b = q({ n: null, lote: '7-10', s: longo + 'dose de 6 mg ao dia' });
  assert.equal(deduplicarSobreposicaoComAvisos([a, b]).questoes.length, 2);
});

test('lotes diferentes com gabarito diferente => uma questão e aviso de gabarito', () => {
  const a = q({ n: null, lote: '7-10', g_letra: 'B' });
  const b = q({ n: null, lote: '10-13', g_letra: 'C' });
  const r = deduplicarSobreposicaoComAvisos([a, b]);
  assert.equal(r.questoes.length, 1);
  assert.equal(r.avisos[0].tipo, 'gabarito');
});

test('gêmeas quase idênticas na mesma página em cada lote: cada uma funde com a sua par (best-match, 1:1)', () => {
  const a1 = q({ n: null, lote: '7-10', s: longo + 'dose de 5 mg ao dia' });
  const a2 = q({ n: null, lote: '7-10', s: longo + 'dose de 7 mg ao dia' });
  const b1 = q({ n: null, lote: '10-13', s: longo + 'dose de 5 mg ao dia' });
  const b2 = q({ n: null, lote: '10-13', s: longo + 'dose de 7 mg ao dia' });
  for (const ordem of [[a1, a2, b1, b2], [a1, a2, b2, b1]]) {
    const r = deduplicarSobreposicaoComAvisos(ordem);
    assert.equal(r.questoes.length, 2);
    assert.equal(r.avisos.filter((v) => /leitura diferente/.test(v.detalhe)).length, 0); // cada uma achou a sua cópia exata
  }
});

test('1:1: um item do lote 2 não absorve duas do lote 1', () => {
  const a1 = q({ n: null, lote: '7-10', s: longo + 'dose de 5 mg ao dia' });
  const a2 = q({ n: null, lote: '7-10', s: longo + 'dose de 7 mg ao dia' });
  const b1 = q({ n: null, lote: '10-13', s: longo + 'dose de 5 mg ao dia' });
  const r = deduplicarSobreposicaoComAvisos([a1, a2, b1]);
  assert.equal(r.questoes.length, 2);
  const c = deduplicarSobreposicaoComAvisos([a1, b1, a2]);
  assert.equal(c.questoes.length, 2);
});

test('numeros_lidos: só formatação (espaço, vírgula, mmHg) não é divergência', () => {
  const a = q({ numeros_lidos: ['10 anos', '1,5', 'mm Hg'] });
  const b = q({ numeros_lidos: ['10anos', '1.5', 'mmHg'] });
  assert.equal(cruzar([a], [b]).divergencias.length, 0);
  assert.equal(cruzar([q({ numeros_lidos: ['10 anos'] })], [q({ numeros_lidos: ['15 anos'] })]).divergencias.length, 1);
});

test('numeros_lidos: unidade solta de um lado só não é divergência; dígito diferente é', () => {
  assert.equal(cruzar([q({ numeros_lidos: ['anos', 'horas', '160x100'] })], [q({ numeros_lidos: ['160', '100'] })]).divergencias.length, 0);
  assert.equal(cruzar([q({ numeros_lidos: ['5mm'] })], [q({ numeros_lidos: ['9mm'] })]).divergencias.length, 1);
});

test('numeros_lidos: 5 mg vs 5 g e <5 vs >5 divergem; 10 anos vs 10 não', () => {
  const d = (x, y) => cruzar([q({ numeros_lidos: x })], [q({ numeros_lidos: y })]).divergencias.length;
  assert.equal(d(['5 mg'], ['5 g']), 1);
  assert.equal(d(['<5'], ['>5']), 1);
  assert.equal(d(['10 anos'], ['10']), 0);
});
