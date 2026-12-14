import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const ia = require('../ia/ia.js');

const q = { id: 'x.q1', s: 'Enunciado qualquer da questão de teste.', g: 'b', o: [{ l: 'a', t: 'Alfa' }, { l: 'b', t: 'Beta' }, { l: 'c', t: 'Gama' }] };
const bom = () => ({ id: 'x.q1', ia: { r: 'Resumo longo o bastante para passar na validação de tamanho mínimo.', a: { a: { ok: false, t: 'Alfa não serve porque é outra coisa.' }, b: { ok: true, t: 'Beta é a resposta correta aqui.' }, c: { ok: false, t: 'Gama também não serve nesta situação.' } }, f: ['Ministério da Saúde. Diretriz'] } });

test('validarEntrada: aceita entrada boa', () => assert.deepEqual(ia.validarEntrada(bom(), q).erros, []));
test('validarEntrada: ok:true diferente de g exige CONTESTA', () => {
  const e = bom(); e.ia.a.b.ok = false; e.ia.a.a.ok = true;
  assert.match(ia.validarEntrada(e, q).erros.join(), /sem CONTESTA/);
  e.contesta = 'O gabarito parece desatualizado pela diretriz mais recente.';
  assert.deepEqual(ia.validarEntrada(e, q).erros, []);
});
test('validarEntrada: letra faltando, duas corretas e URL são erros', () => {
  const e = bom(); delete e.ia.a.c;
  assert.match(ia.validarEntrada(e, q).erros.join(), /letras/);
  const d = bom(); d.ia.a.a.ok = true;
  assert.match(ia.validarEntrada(d, q).erros.join(), /exatamente uma/);
  const u = bom(); u.ia.f = ['https://x.com'];
  assert.match(ia.validarEntrada(u, q).erros.join(), /f inválido/);
});
test('validarEntrada: números e anos viram sinal, não erro', () => {
  const e = bom(); e.ia.a.a.t = 'Dose de 500 mg a cada 8 horas não é a indicada aqui.'; e.ia.f = ['Diretriz 2024'];
  const v = ia.validarEntrada(e, q);
  assert.deepEqual(v.erros, []);
  assert.ok(v.sinais.some(s => /mg/.test(s)) && v.sinais.includes('ano em fonte'));
});

function fixture() {
  const raiz = mkdtempSync(join(tmpdir(), 'bqia-'));
  mkdirSync(join(raiz, 'dados', 'provas', 's99', 'm'), { recursive: true });
  const prova = (id, qs) => writeFileSync(join(raiz, 'dados', 'provas', 's99', 'm', id + '.json'), JSON.stringify({ id, semestre: 's99', questoes: qs }));
  prova('p1', [{ ...q }]);
  prova('p2', [{ ...q, id: 'y.q1', dup: 'x.q1', o: [{ l: 'a', t: 'Gama' }, { l: 'b', t: 'Alfa' }, { l: 'c', t: 'Beta' }], g: 'c' }]);
  return raiz;
}

test('lote: uma questão por grupo de repetidas e sem g no arquivo cego', () => {
  const raiz = fixture(); const saida = join(raiz, 'out');
  assert.deepEqual(ia.lote({ raiz, semestre: 's99', saida }), { questoes: 1, lotes: 1 });
  const cega = JSON.parse(readFileSync(join(saida, 'lote-01', 'cega.json'), 'utf8'));
  assert.equal(cega[0].g, undefined);
});

test('mesclar: copia para a repetida remapeando letras e retém divergência', () => {
  const raiz = fixture(); const dir = join(raiz, 'out');
  ia.lote({ raiz, semestre: 's99', saida: dir });
  const d = join(dir, 'lote-01');
  writeFileSync(join(d, 'ia.json'), JSON.stringify([bom()]));
  ia.validar({ dir });
  const r = ia.mesclar({ raiz, dir });
  assert.equal(r.gravadas, 2);
  const p2 = JSON.parse(readFileSync(join(raiz, 'dados', 'provas', 's99', 'm', 'p2.json'), 'utf8')).questoes[0];
  assert.equal(p2.ia.a.c.ok, true);
  assert.equal(p2.ia.a.b.ok, false);
  // divergência retém
  const raiz2 = fixture(); const dir2 = join(raiz2, 'out');
  ia.lote({ raiz: raiz2, semestre: 's99', saida: dir2 });
  const d2 = join(dir2, 'lote-01');
  writeFileSync(join(d2, 'ia.json'), JSON.stringify([bom()]));
  writeFileSync(join(d2, 'resolucao.json'), JSON.stringify([{ id: 'x.q1', resp: 'a' }]));
  ia.comparar({ dir: dir2 }); ia.validar({ dir: dir2 });
  const r2 = ia.mesclar({ raiz: raiz2, dir: dir2 });
  assert.equal(r2.gravadas, 0);
  assert.equal(r2.retidos[0].motivo, 'divergência');
});
