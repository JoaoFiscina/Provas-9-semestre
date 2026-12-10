import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lerEstado, gravarEstado, marcar, pendentes } from '../lib/estado.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'estado-'));

test('lerEstado devolve vazio se o arquivo não existe', () => {
  const e = lerEstado(join(tmp(), 'nao-existe.json'));
  assert.deepEqual(e, { onda: '', retomar_apos: null, provas: {} });
});

test('gravar -> ler devolve igual; .tmp não sobra; cria diretório pai', () => {
  const c = join(tmp(), 'a', 'b', 'estado.json');
  let e = marcar(lerEstado(c), 'p1', 'extrair', 'l1', 'done', { n: 3 });
  e = { ...e, onda: 'O1' };
  gravarEstado(c, e);
  assert.deepEqual(lerEstado(c), e);
  assert.equal(existsSync(c + '.tmp'), false);
});

test('gravar duas vezes seguidas não corrompe', () => {
  const c = join(tmp(), 'estado.json');
  const e1 = marcar(lerEstado(c), 'p1', 'x', 'l1', 'pending');
  const e2 = marcar(e1, 'p1', 'x', 'l1', 'done');
  gravarEstado(c, e1);
  gravarEstado(c, e2);
  assert.doesNotThrow(() => JSON.parse(readFileSync(c, 'utf8')));
  assert.deepEqual(lerEstado(c), e2);
  assert.equal(existsSync(c + '.tmp'), false);
});

test('marcar não muta a entrada e mescla extra', () => {
  const e0 = lerEstado(join(tmp(), 'x.json'));
  const e1 = marcar(e0, 'p1', 'et', 'l1', 'quota_wait', { motivo: 'cota' });
  assert.deepEqual(e0.provas, {});
  assert.deepEqual(e1.provas.p1.et.l1, { status: 'quota_wait', motivo: 'cota' });
  const e2 = marcar(e1, 'p1', 'et', 'l2', 'manual_review');
  assert.deepEqual(e1.provas.p1.et.l2, undefined);
  assert.equal(e2.provas.p1.et.l1.status, 'quota_wait');
  assert.equal(e2.provas.p1.et.l2.status, 'manual_review');
});

test('pendentes ignora done e devolve [] para desconhecidos', () => {
  let e = lerEstado(join(tmp(), 'x.json'));
  e = marcar(e, 'p1', 'et', 'a', 'done');
  e = marcar(e, 'p1', 'et', 'b', 'pending');
  e = marcar(e, 'p1', 'et', 'c', 'quota_wait');
  assert.deepEqual(pendentes(e, 'p1', 'et'), ['b', 'c']);
  assert.deepEqual(pendentes(e, 'p1', 'outra'), []);
  assert.deepEqual(pendentes(e, 'pX', 'et'), []);
});
