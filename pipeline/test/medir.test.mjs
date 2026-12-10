import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { medir } from '../medir.mjs';

const alt = (l, t) => ({ l, t });
const esp = (n, s, g, ts = ['um', 'dois', 'tres', 'quatro']) => ({ p: 7, n, s, g, o: ts.map((t, i) => alt('abcd'[i], t)) });
const ext = (seq, s, g, ts = ['um', 'dois', 'tres', 'quatro']) => ({ seq, n: seq, s, g_letra: g, o: ts.map((t, i) => alt('abcd'[i], t)) });

function arquivos(cons, quest) {
  const d = mkdtempSync(join(tmpdir(), 'medir-'));
  writeFileSync(join(d, 'c.json'), JSON.stringify(cons));
  writeFileSync(join(d, 'q.json'), JSON.stringify(quest));
  return [join(d, 'c.json'), join(d, 'q.json')];
}

const S1 = 'Paciente de 40 anos com dor abdominal difusa e febre ha tres dias procura o pronto socorro';
const S2 = 'Sobre a vigilancia epidemiologica das doencas de notificacao compulsoria e correto afirmar que';
const S3 = 'Mulher gestante com hipertensao cronica apresenta proteinuria na vigesima oitava semana';

test('tudo igual, ordem diferente: 100%', () => {
  const [c, q] = arquivos(
    [ext(2, S2, 'b'), ext(1, S1, 'a'), ext(3, S3, 'c')],
    [esp(1, S1, 'a'), esp(2, S2, 'b'), esp(3, S3, 'c'), { p: 8, n: 1, s: 'outra prova', o: [], g: 'a' }]);
  const r = medir(c, q, 7);
  assert.equal(r.extraidas, 3);
  assert.equal(r.esperadas, 3);
  assert.equal(r.enunciado_exato_pct, 100);
  assert.equal(r.alternativas_exatas_pct, 100);
  assert.equal(r.gabarito_certo_pct, 100);
  assert.equal(r.numeracao_ok_pct, 100);
  assert.equal(r.gabarito_null, 0);
  assert.equal(r.falsos_repetidos, 0);
  assert.deepEqual(r.divergencias, []);
});

test('ignora acento, caixa e pontuacao', () => {
  const [c, q] = arquivos([ext(1, S1.toUpperCase() + '!', 'a')], [esp(1, S1, 'a')]);
  assert.equal(medir(c, q, 7).enunciado_exato_pct, 100);
});

test('enunciado, alternativa, gabarito e numeracao divergentes', () => {
  const [c, q] = arquivos(
    [ext(1, S1 + ' extra', 'a'), ext(2, S2, 'c', ['um', 'dois', 'TRES errado', 'quatro']), ext(5, S3, null)],
    [esp(1, S1, 'a'), esp(2, S2, 'b'), esp(3, S3, 'c')]);
  const r = medir(c, q, 7);
  assert.equal(r.extraidas, 3);
  assert.equal(r.enunciado_exato_pct, 66.7);
  assert.equal(r.alternativas_exatas_pct, 66.7);
  assert.equal(r.gabarito_certo_pct, 33.3);
  assert.equal(r.gabarito_null, 1);
  assert.equal(r.numeracao_ok_pct, 66.7);
  const tipos = r.divergencias.map((d) => `${d.n}:${d.campo}`);
  assert.ok(tipos.includes('1:enunciado'));
  assert.ok(tipos.includes('2:alternativas'));
  assert.ok(tipos.includes('2:gabarito'));
  assert.ok(tipos.includes('3:gabarito'));
  assert.ok(tipos.includes('3:numeracao'));
});

test('questao esperada ausente: nao_encontradas, nao falso repetido, e baixa gabarito/numeracao (denominador = esperadas)', () => {
  const [c, q] = arquivos([ext(1, S1, 'a'), ext(2, S3, 'c')], [esp(1, S1, 'a'), esp(2, S2, 'b'), esp(3, S3, 'c')]);
  const r = medir(c, q, 7);
  assert.equal(r.nao_encontradas, 1);
  assert.equal(r.falsos_repetidos, 0);
  assert.equal(r.enunciado_exato_pct, 66.7);
  assert.equal(r.gabarito_certo_pct, 66.7);
  assert.equal(r.gabarito_certo_pct_sobre_encontradas, 100);
  assert.equal(r.numeracao_ok_pct, 33.3); // S3 veio com seq 2, esperado 3
  assert.equal(r.numeracao_ok_pct_sobre_encontradas, 50);
  assert.ok(r.divergencias.some((d) => d.n === 2 && d.campo === 'ausente'));
});

test('extra duplicada nao casa duas vezes com a mesma esperada', () => {
  const [c, q] = arquivos([ext(1, S1, 'a'), ext(2, S1, 'a')], [esp(1, S1, 'a')]);
  const r = medir(c, q, 7);
  assert.equal(r.extraidas, 2);
  assert.equal(r.extras, 1);
  assert.equal(r.falsos_repetidos, 1);
  assert.equal(r.nao_encontradas, 0);
  assert.equal(r.enunciado_exato_pct, 100);
});

test('gabarito esperado null e obtido null conta como certo', () => {
  const [c, q] = arquivos([ext(1, S1, null)], [{ ...esp(1, S1, null), g: null }]);
  const r = medir(c, q, 7);
  assert.equal(r.gabarito_certo_pct, 100);
  assert.equal(r.gabarito_null, 1);
});
