import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promptExtracao, promptVerificacao } from '../lib/prompts.mjs';

const campos = ['n', 's', 'o', 'g_letra', 'g_evidencia', 'g_confianca', 'tem_figura', 'corte', 'pag'];

test('extração A: somente JSON, intervalo, não adivinhe, campos e corte', () => {
  const p = promptExtracao({ pagIni: 3, pagFim: 7, variante: 'A' });
  assert.match(p, /somente JSON/i);
  assert.match(p, /3 a 7/);
  assert.match(p, /não adivinhe/i);
  assert.match(p, /"questoes"/);
  assert.match(p, /completo\|continua\|anterior/);
  for (const c of campos) assert.ok(p.includes(c), c);
  assert.match(p, /null/);
  assert.doesNotMatch(p, /\bem [A-E]\b|Gabarito:\s*[A-E]/);
});

test('A e B diferem na ordem dos campos; B manda ler da última para a primeira', () => {
  const a = promptExtracao({ pagIni: 1, pagFim: 4, variante: 'A' });
  const b = promptExtracao({ pagIni: 1, pagFim: 4, variante: 'B' });
  assert.notEqual(a, b);
  const fmt = (p) => p.slice(p.indexOf('{"questoes"'));
  assert.ok(fmt(a).indexOf('"pag"') < fmt(a).indexOf('"g_confianca"'));
  assert.ok(fmt(b).indexOf('"g_confianca"') < fmt(b).indexOf('"pag"'));
  assert.doesNotMatch(a, /da última.*para a primeira/is);
  assert.match(b, /somente JSON/i);
  assert.match(b, /não adivinhe/i);
});

test('extração rejeita variante inválida', () => {
  assert.throws(() => promptExtracao({ pagIni: 1, pagFim: 2, variante: 'C' }));
});

test('verificação: somente JSON, itens listados, sem g_letra preenchido', () => {
  const p = promptVerificacao({ itens: [
    { pag: 2, inicio_enunciado: 'Paciente de 45 anos', qtd_alt: 5 },
    { pag: 3, inicio_enunciado: 'Sobre a sepse', qtd_alt: 4 },
  ] });
  assert.match(p, /somente JSON/i);
  assert.match(p, /não adivinhe/i);
  assert.match(p, /Paciente de 45 anos/);
  assert.match(p, /Sobre a sepse/);
  assert.match(p, /g_evidencia/);
  assert.match(p, /g_confianca/);
  assert.doesNotMatch(p, /"g_letra"\s*:\s*"[A-E]"/);
  assert.doesNotMatch(p, /\bem [A-E]\b|Gabarito:\s*[A-E]/);
  assert.match(p, /relativo ao trecho anexado/);
  assert.match(p, /conhecimento médico/i);
});
