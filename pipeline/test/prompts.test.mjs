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

const itens = [{ pag: 1, inicio_enunciado: 'Paciente', qtd_alt: 4 }];
const regrasGabarito = (p) => {
  assert.match(p, /A resposta correta é: …/);
  assert.match(p, /Resposta correta: …/);
  assert.match(p, /Gabarito: …/);
  assert.match(p, /\(a\)[\s\S]*\(b\)[\s\S]*\(c\)[\s\S]*null/);
  assert.match(p, /NUNCA use[\s\S]*selecionou[\s\S]*X vermelho[\s\S]*círculo/);
  assert.match(p, /visto verde[\s\S]*dica fraca[\s\S]*"media"/);
  assert.match(p, /"a", "b", "dica verde" ou "nenhuma"/);
  assert.match(p, /conhecimento médico/i);
  assert.doesNotMatch(p, /\bem [A-E]\b|Gabarito:\s*[A-E]/);
};

test('regras de gabarito (prioridade a/b/c, nunca a marca do aluno) em A, B e verificação', () => {
  regrasGabarito(promptExtracao({ pagIni: 1, pagFim: 3, variante: 'A' }));
  regrasGabarito(promptExtracao({ pagIni: 1, pagFim: 3, variante: 'B' }));
  regrasGabarito(promptVerificacao({ itens }));
});

test('extração: transcrição literal, sem texto de interface, feedback não é alternativa', () => {
  for (const variante of ['A', 'B']) {
    const p = promptExtracao({ pagIni: 1, pagFim: 3, variante });
    assert.match(p, /EXATAMENTE como está impresso, inclusive erros de digitação/);
    assert.match(p, /não corrija a ortografia/);
    assert.match(p, /Escolha uma opção:/);
    assert.match(p, /Marcar questão/);
    assert.match(p, /caixas de feedback NÃO são alternativas/i);
    assert.match(p, /a\., b\., c\., d\., e\./);
  }
});

test('extração: releitura de números dígito por dígito e campo numeros_lidos', () => {
  for (const variante of ['A', 'B']) {
    const p = promptExtracao({ pagIni: 1, pagFim: 3, variante });
    assert.match(p, /dígito por dígito/);
    assert.match(p, /"numeros_lidos"/);
    assert.ok(p.slice(p.indexOf('{"questoes"')).includes('"numeros_lidos"'));
  }
});
