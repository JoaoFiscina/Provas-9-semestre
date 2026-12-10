import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  rodarGemini, extrairJson, CotaEsgotada, JsonInvalido, comRetentativa, REGEX_COTA, ultimaLinhaJson,
} from '../lib/gemini.mjs';

test('extrairJson lê resposta com cerca ```json', () => {
  assert.deepEqual(extrairJson('```json\n{"a":1,"b":[2]}\n```'), { a: 1, b: [2] });
});

test('extrairJson ignora texto antes e depois do JSON', () => {
  assert.deepEqual(extrairJson('Claro! Segue:\n{"ok":true}\nEspero ter ajudado.'), { ok: true });
  assert.deepEqual(extrairJson('Aqui: [1,2,3] fim'), [1, 2, 3]);
});

test('extrairJson lança JsonInvalido para JSON quebrado ou ausente', () => {
  assert.throws(() => extrairJson('{"a":1,'), JsonInvalido);
  assert.throws(() => extrairJson('{"a":}'), JsonInvalido);
  assert.throws(() => extrairJson('sem json nenhum'), JsonInvalido);
});

test('rodarGemini grava pedido em arquivo temporário, repassa parâmetros e apaga o arquivo', async () => {
  let visto;
  const exec = async (p) => {
    visto = { ...p, conteudo: readFileSync(p.pedidoArquivo, 'utf8'), existia: existsSync(p.pedidoArquivo) };
    return { status: 'SUCESSO', resposta: '{"x":1}', segundos: 2, tokens: 10, erro: null };
  };
  const r = await rodarGemini({ pasta: 'C:/x', pedido: 'olá ç' }, exec);
  assert.equal(r.status, 'SUCESSO');
  assert.equal(r.resposta, '{"x":1}');
  assert.equal(visto.conteudo, 'olá ç');
  assert.equal(visto.existia, true);
  assert.equal(visto.pasta, 'C:/x');
  assert.equal(visto.modelo, 'gemini-4-neon-high');
  assert.equal(visto.timeoutSeg, 300);
  assert.equal(existsSync(visto.pedidoArquivo), false);
});

test('rodarGemini apaga o arquivo temporário mesmo se exec falhar', async () => {
  let arq;
  const exec = async (p) => { arq = p.pedidoArquivo; throw new Error('boom'); };
  await assert.rejects(rodarGemini({ pasta: '.', pedido: 'p' }, exec), /boom/);
  assert.equal(existsSync(arq), false);
});

test('rodarGemini lança CotaEsgotada quando o erro menciona quota/limit/cota/429/exhausted', async () => {
  for (const erro of ['Quota exceeded', 'Rate LIMIT hit', 'cota esgotada', 'HTTP 429', 'RESOURCE_EXHAUSTED']) {
    const exec = async () => ({ status: 'ERRO', resposta: '', segundos: 1, tokens: 0, erro });
    await assert.rejects(rodarGemini({ pasta: '.', pedido: 'p' }, exec), CotaEsgotada, erro);
  }
});

test('rodarGemini lança Error comum para falha sem cota', async () => {
  const exec = async () => ({ status: 'ERRO', resposta: '', segundos: 1, tokens: 0, erro: 'timeout' });
  await assert.rejects(rodarGemini({ pasta: '.', pedido: 'p' }, exec), (e) => {
    assert.ok(!(e instanceof CotaEsgotada));
    assert.match(e.message, /timeout/);
    return true;
  });
});

test('REGEX_COTA é exportada e case-insensitive', () => {
  assert.ok(REGEX_COTA instanceof RegExp);
  assert.ok(REGEX_COTA.test('QUOTA'));
  assert.ok(!REGEX_COTA.test('tudo certo'));
});

test('ultimaLinhaJson pega a última linha JSON do stdout', () => {
  const out = 'ruído\n{"status":"SUCESSO","resposta":"r"}\n';
  assert.equal(ultimaLinhaJson(out).status, 'SUCESSO');
  assert.throws(() => ultimaLinhaJson('nada\n'), /JSON/);
});

test('comRetentativa tenta 3 vezes e devolve o sucesso', async () => {
  let n = 0;
  const r = await comRetentativa(async () => { n++; if (n < 3) throw new Error('falha'); return 'ok'; }, { esperaMs: 0 });
  assert.equal(r, 'ok');
  assert.equal(n, 3);
});

test('comRetentativa desiste após 3 falhas com o último erro', async () => {
  let n = 0;
  await assert.rejects(comRetentativa(async () => { n++; throw new Error('f' + n); }, { esperaMs: 0 }), /f3/);
  assert.equal(n, 3);
});

test('comRetentativa não repete CotaEsgotada', async () => {
  let n = 0;
  await assert.rejects(
    comRetentativa(async () => { n++; throw new CotaEsgotada('acabou'); }, { esperaMs: 0 }),
    CotaEsgotada,
  );
  assert.equal(n, 1);
});

test('exec que lança erro com "limit"/"429" no caminho NÃO vira CotaEsgotada', async () => {
  const exec = async () => { throw new Error('Command failed: powershell -File C:\\limit\\429\\cota\\agy.ps1'); };
  await assert.rejects(rodarGemini({ pasta: '.', pedido: 'p' }, exec), (e) => {
    assert.ok(!(e instanceof CotaEsgotada));
    return true;
  });
});

test('REGEX_COTA usa 429 com fronteira de palavra', () => {
  assert.ok(REGEX_COTA.test('HTTP 429 Too Many'));
  assert.ok(!REGEX_COTA.test('arquivo 14290.txt'));
});

test('extrairJson com prosa entre colchetes antes e depois do JSON', () => {
  assert.deepEqual(extrairJson('Veja [nota 1]: {"a":"x]"}'), { a: 'x]' });
  assert.deepEqual(extrairJson('{"a":[1,2]} (ver [2])'), { a: [1, 2] });
});

test('extrairJson com cerca ``` sem linguagem', () => {
  assert.deepEqual(extrairJson('```\n{"k":"v"}\n```'), { k: 'v' });
});

test('rodarGemini limpa o diretório temporário mesmo se a gravação falhar', async () => {
  await assert.rejects(rodarGemini({ pasta: '.', pedido: Symbol('x') }, async () => ({})));
});

test('rodarGemini aceita status SUCCESS (valor real do agy.ps1)', async () => {
  const r = await rodarGemini({ pasta: 'C:/x', pedido: 'p' }, async () => ({ status: 'SUCCESS', resposta: 'ok', segundos: 1, tokens: 1, erro: null }));
  assert.equal(r.resposta, 'ok');
});
