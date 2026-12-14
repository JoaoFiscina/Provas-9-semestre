import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const pos = id => html.indexOf('id="' + id + '"');

test('ids da interface continuam existindo', () => {
  for (const id of ['exp', 'expbox', 'imp', 'impbox', 'reset', 'dedup', 'shuf', 'shufo', 'hlauto', 'segT', 'segF', 'pg',
    'start', 'escopo', 'segM', 'aju', 'ajvoltar', 'btnAjustes', 'etapa2']) {
    assert.ok(pos(id) > 0, 'falta id="' + id + '"');
  }
});

test('opções gerais ficam dentro de Ajustes', () => {
  const ini = pos('aju'), fim = pos('rev');
  assert.ok(ini > 0 && fim > ini);
  for (const id of ['dedup', 'shuf', 'shufo', 'hlauto', 'segT', 'segF', 'pg', 'exp', 'imp', 'reset']) {
    assert.ok(pos(id) > ini && pos(id) < fim, id + ' deve estar entre #aju e #rev');
  }
});

test('Começar e filtros ficam dentro de #etapa2', () => {
  const e2 = pos('etapa2');
  assert.ok(e2 > 0);
  assert.ok(pos('start') > e2 && pos('segM') > e2);
  assert.ok(pos('escopo') < e2, '#escopo (semestre/matéria/prova) vem antes da etapa 2');
});

test('botão Ajustes é acessível', () => {
  assert.match(html, /id="btnAjustes"[^>]*aria-label="Ajustes"|aria-label="Ajustes"[^>]*id="btnAjustes"/);
});

test('aviso com Desfazer: markup e funções', () => {
  assert.match(html, /<div id="aviso"[^>]*role="status"/);
  for (const f of ['function avisar(', 'function fotografia(', 'function restaurar(']) assert.ok(html.includes(f), f);
});

test('flashcards por etapa: #crdEtapas antes do baralho e etapasHtml genérico', () => {
  assert.ok(html.includes('function etapasHtml('));
  const a = pos('crdEtapas'), b = pos('crdbox');
  assert.ok(a > 0 && b > a, 'crdEtapas deve existir e vir antes de crdbox');
  assert.ok(a > html.indexOf('<section id="crd"'), 'crdEtapas dentro da seção Flashcards');
});

test('revisão e caderno respeitam o escopo: faixas e função', () => {
  assert.ok(html.includes('function faixaEscopo('));
  const r = pos('faixaR'), c = pos('faixaC');
  assert.ok(r > html.indexOf('<section id="rev"') && r < html.indexOf('<section id="cad"'), 'faixaR em Revisão');
  assert.ok(c > html.indexOf('<section id="cad"') && c < html.indexOf('<section id="crd"'), 'faixaC em Caderno');
});

test('botão Voltar acompanha as etapas: pushState em setEsc e popstate com passoAnterior', () => {
  assert.match(html, /history\.pushState\(/);
  assert.match(html, /addEventListener\('popstate'/);
  assert.ok(html.includes('BQ.passoAnterior'));
});

test('sequência de acertos aparece no HUD e no resultado', () => {
  assert.ok(html.includes('function respostasDaRodada('));
  assert.ok(html.includes('BQ.sequencia') && html.includes('BQ.maiorSequencia'));
  assert.ok(html.includes('seguidas'));
});

test('correções da revisão: foto reaproveitada, erro dos flashcards, prova ignorada nos cartões', () => {
  assert.ok(html.includes('(AV&&AV.foto)||fotografia()'), 'zerar/importar reaproveitam a foto do aviso ativo');
  assert.ok(html.includes("$('crdEtapas').innerHTML='<p class=\"mut\">Não consegui carregar"), 'erro dos flashcards aparece em #crdEtapas');
  assert.ok(html.includes('ESC.p?ESCMAT:ESCSET'), 'cartões ignoram a prova escolhida');
  assert.ok(html.includes('.filter(([id])=>hist[id])'), 'sequência ignora respostas sem histórico');
});

test('conta e sincronização: campos, projeto Supabase e merge compartilhado', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  for (const id of ['btnConta', 'syncl', 'conta', 'ctOff', 'ctOn', 'ctOkv', 'ctEmail', 'ctSenha', 'ctSenha2', 'ctGo', 'ctModo', 'ctSync', 'ctSair', 'ctmsg', 'ctUlt'])
    assert.ok(html.includes(`id="${id}"`), `falta #${id}`);
  assert.ok(html.includes("https://ujoabkdobmnxneynzojc.supabase.co"), 'URL do projeto');
  assert.ok(html.includes('sb_publishable_'), 'chave publishable (pública)');
  assert.ok(!/sb_secret_|service_role/.test(html), 'nenhuma chave secreta no app');
  assert.ok(html.includes('function aplicar(r)'), 'merge único usado por Importar e sincronização');
  assert.ok(/\$\('imp'\)\.addEventListener\('click',\(\)=>\{[\s\S]*?aplicar\(r\)/.test(html), 'Importar usa aplicar');
  assert.ok(!/localStorage\.setItem\([^)]*senha/i.test(html), 'senha nunca guardada');
});

test('quadro da conta: dialog modal no topo, fora de Ajustes, com blur e sem transition:all', () => {
  assert.ok(html.indexOf('id="btnConta"') < html.indexOf('id="btnAjustes"'), 'botão de conta antes da engrenagem, no topo');
  const aju = html.slice(html.indexOf('<section id="aju"'), html.indexOf('<section id="rev"'));
  assert.ok(!aju.includes('ctEmail'), 'campos de conta não ficam em Ajustes');
  assert.ok(html.includes('showModal()') && html.includes('.dlg::backdrop') && html.includes('backdrop-filter:blur'), 'quadro modal com fundo desfocado');
  assert.ok(!/\.dlg[^{]*\{[^}]*transition:all/.test(html), 'sem transition:all');
});
