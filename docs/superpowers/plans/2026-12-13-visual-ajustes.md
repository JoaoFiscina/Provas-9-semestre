# Visual, menu em etapas e Ajustes (V. 1.2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Home em etapas (semestre → matéria → prova/Começar), tela de Ajustes, pulse de confirmação em botões e rubberband próprio, publicados como V. 1.2.

**Architecture:** Lógica pura (`etapa`, `deslocamentoElastico`) em `js/nucleo.js` com testes `node --test`; UI e CSS inline em `index.html`, sem arquivos novos (o shell do `sw.js` não muda além do número do cache). Todo CSS/JS novo segue o `DESIGN.md`.

**Tech Stack:** HTML/CSS/JS puro, PWA, Node 24 (`node --test`), preview "banco-questoes" (porta 8000).

**Spec:** `docs/superpowers/specs/2026-12-13-visual-ajustes-design.md` (aprovada) e `DESIGN.md`. Clone de trabalho: `C:\Users\joaov\AppData\Local\Temp\claude\s\602902209524\scratchpad\bq`.

## Global Constraints
- Valores só por token do `:root` (`--bg --card --elev --ink --mute --line --brand --brandbg --onbrand --ok --bad --warnink --sh`); nenhum hex novo; todo texto `calc(Npx*var(--fz))`.
- Animar só `transform`, `opacity`, cor, `box-shadow`; nunca `transition:all`; alvo de toque ≥ 44px; foco global `outline:3px solid var(--brand)`.
- Movimento (DESIGN.md §6): toque 140ms `cubic-bezier(.23,1,.32,1)` `scale(.97)`; estado 180ms `cubic-bezier(.16,1,.3,1)`; entrada de etapa 220ms, `translateY(8px→0)`, escalonada 40ms; pulse ✓ 280ms + halo 450ms (`scale 1→1.2`, `opacity .35→0`) e volta ao rótulo em 1600ms; solta do elástico 450ms `cubic-bezier(.32,.72,0,1)`; `max=110px`, fator `.55`.
- `prefers-reduced-motion`: sem movimento; ✓ estático.
- Ids existentes preservados: `exp expbox imp impbox reset dedup shuf shufo hlauto segT segF pg start escopo segM`.
- Publicar = subir juntos: `APP_VERSION`(== `updates.json` `version`), cache do shell `bq-shell-v28`, `BQB_V='1.2'`, nota em `updates.json`; `node tools/checar_gabaritos.js` 0 erros.
- Testes: `node --test "tools/testes/**/*.test.mjs" "pipeline/test/**/*.test.mjs"`. Arquivos têm CRLF: edições por regex usam `\r?\n`. Commits locais terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus
1. Abrir o app com escopo salvo (semestre/matéria já escolhidos): a etapa certa aparece direto, sem animação e sem piscar etapas anteriores.
2. Escopo salvo inválido ou semestre sem provas: cai na etapa 0 / "Ainda sem provas…", sem tela vazia.
3. Mover os blocos para Ajustes não pode quebrar importar/exportar/zerar nem as opções (ids preservados, valores salvos continuam valendo, `dedup` ainda afeta `filtered()`).
4. Pulse chamado duas vezes seguidas: sem timers acumulados, rótulo volta ao original (nunca "✓ ✓ Copiado").
5. Elástico não pode engatar em `textarea`/`input`, seleção de texto, multitoque, nem em página que rola normalmente no meio; não pode atrapalhar rolagem longa do quiz.

---

### Task 1: Lógica pura (`etapa`, `deslocamentoElastico`)

**Files:**
- Modify: `js/nucleo.js` (função nova + export, perto de `rotuloEscopo`, linha ~151)
- Test: `tools/testes/visual.test.mjs` (novo)

**Interfaces:**
- Produces: `BQ.etapa(esc: {s,m,p}) -> 0|1|2` (0 sem semestre, 1 com semestre sem matéria, 2 com matéria); `BQ.deslocamentoElastico(dedo: number, max = 110, c = 0.55) -> number` (sinal de `dedo`, módulo `max·(1 − 1/(|dedo|·c/max + 1))`).

- [ ] **Step 1: Write failing tests** em `visual.test.mjs` (importe `nucleo.js` como `escopo.test.mjs` faz):
  - `etapa({s:null,m:null,p:null})===0`; `etapa({s:'s09',m:null,p:null})===1`; `etapa({s:'s09',m:'x',p:null})===2`; `etapa({s:'s09',m:'x',p:'y'})===2`; `etapa(null)===0`.
  - `deslocamentoElastico(0)===0`; é estritamente crescente em `dedo>0`; `|r| < 110` para `dedo=5000`; `deslocamentoElastico(-80) === -deslocamentoElastico(80)`; para `dedo=200` com `max=110` ≈ 110·(1−1/(200·.55/110+1)) (toBeCloseTo 1 casa).
- [ ] **Step 2:** rodar `node --test tools/testes/visual.test.mjs` → FALHA (funções inexistentes).
- [ ] **Step 3: Implement** as duas funções em `nucleo.js` e exportá-las no objeto de retorno.
- [ ] **Step 4:** rodar a suíte inteira → tudo passa.
- [ ] **Step 5: Commit** `feat: etapa() e deslocamentoElastico() no núcleo`.

### Task 2: Home em etapas + tela de Ajustes

**Files:**
- Modify: `index.html` — markup da home (linhas ~242-315), CSS (bloco `<style>`), `escRender`/`setEsc` (~395-415), `show(v)` (~580), cabeçalho `.topin` (~237)
- Test: `tools/testes/ui_ids.test.mjs` (novo, lê `index.html` como texto)

**Interfaces:**
- Consumes: `BQ.etapa(ESC)` (Task 1).
- Produces: seção `#aju` (view como as abas, `class="home hide"`), botão `#btnAjustes` (`aria-label="Ajustes"`, ≥44px) no `.topin`, botão `#ajvoltar` (rótulo "‹ Voltar"); `show('aju')` e `show('home')` funcionando; wrapper `#etapa2` (Quais questões, estatísticas, Começar); classe `.etapa-in` (entrada 220ms); parâmetro `setEsc(e, animar=true)` (chamadas de restauração passam `false`).

- [ ] **Step 1: Write failing test** `ui_ids.test.mjs`: lê `index.html` e assert que contém `id="` + cada um de: `exp expbox imp impbox reset dedup shuf shufo hlauto segT segF pg start escopo segM aju ajvoltar btnAjustes etapa2`; que `#dedup`, `#shuf`, `#shufo`, `#hlauto`, `#segT`, `#segF`, `#pg`, `#exp`, `#imp`, `#reset` aparecem **depois** de `id="aju"` e antes de `id="rev"` (estão dentro de Ajustes); e que `#start` aparece dentro de `id="etapa2"`.
- [ ] **Step 2:** rodar → FALHA.
- [ ] **Step 3: Markup.** Mover os três `<details class="card dd">` (Opções do treino, Aparência, Seu progresso) para `<section id="aju" class="home hide">` com `<h1>Ajustes</h1>` e `#ajvoltar`, trocando os acordeões por blocos `.card` abertos (mesmos conteúdos e ids). Envolver `segM` + `.stats` + `#start` em `<div id="etapa2" class="hide">`. Botão ⚙ (SVG inline 24px, `currentColor`) em `.topin`, visível só quando a home está ativa.
- [ ] **Step 4: Lógica.** Em `escRender`, `$('etapa2').classList.toggle('hide', BQ.etapa(ESC) < 2)`. Quando uma etapa recém-aparece por clique do usuário (`animar`), aplicar `.etapa-in` aos blocos novos com `animation-delay` 0/40/80ms; na restauração (`setEsc(salvo,false)`, carga do app, `show('home')`) nunca. Em `show(v)`: incluir `'aju'` na lista de seções e esconder a barra de abas e `#sig` também para `'aju'`; `toptxt` = "Ajustes"; `#btnAjustes` só em `home`; `#ajvoltar` → `show('home')`.
- [ ] **Step 5: CSS** (tokens do DESIGN.md): `.etapa-in{animation:etapaIn 220ms cubic-bezier(.16,1,.3,1) both}` `@keyframes etapaIn{from{opacity:0;transform:translateY(8px)}}`; `#btnAjustes` pílula 44×44 com `:active{transform:scale(.97)}` 140ms; sem `transition:all`.
- [ ] **Step 6:** suíte inteira passa; `node tools/checar_gabaritos.js` 0 erros; script inline parseia (`new Function`).
- [ ] **Step 7: Verificar no preview** (375px): início mostra só semestres; escolher 9º → só matérias; escolher matéria → provas, "Quais questões", números e Começar; ⚙ abre Ajustes com os três blocos; opções salvas (`bq-*`) continuam; Voltar volta à home no mesmo ponto; recarregar com escopo salvo mostra a etapa certa sem animação; console limpo.
- [ ] **Step 8: Commit** `feat: home em etapas e tela de Ajustes`.

### Task 3: Pulse de confirmação

**Files:**
- Modify: `index.html` — CSS, função `confirmar`, ligações em: `#exp` (~464), `#imp` (~466-476), `#reset` (~577), `#cadcp` (~678-682), `#hlgo` (~646), salvar anotação (~662), `.mktog` (~785)
- Test: verificação no preview (helper depende de DOM)

**Interfaces:**
- Produces: `confirmar(el: HTMLElement, rotulo?: string) -> void` — guarda o rótulo original em `el.dataset.rot` na primeira chamada, troca o conteúdo por `✓ <rotulo>` (SVG ✓ com `stroke-dasharray`/`stroke-dashoffset`), adiciona `.ok-pulse` (halo via `::after`), e restaura em 1600ms; nova chamada cancela o timer anterior (um `timeoutId` em `el._t`) e reinicia, sem reempilhar ✓.

- [ ] **Step 1: CSS:** `.pulse::after` (halo `--ok`, `opacity:0`, `inset:0`, `border-radius:inherit`, `pointer-events:none`) com `@keyframes halo{from{opacity:.35;transform:scale(1)}to{opacity:0;transform:scale(1.2)}}` 450ms `cubic-bezier(.16,1,.3,1)` uma vez; `.pulse svg path{stroke-dasharray:24;animation:ck 280ms cubic-bezier(.16,1,.3,1) both}` `@keyframes ck{from{stroke-dashoffset:24}to{stroke-dashoffset:0}}`; `:active{transform:scale(.97)}` 140ms nos `.btn`, `.seg button`, `.tag.mktog`; botões que usam pulse ganham `position:relative` e largura mínima fixa na troca (sem mover layout); troca de rótulo com `filter:blur(2px)`→0 em 180ms. Sob `prefers-reduced-motion` o ✓ fica estático (a regra global já zera animações).
- [ ] **Step 2: Implement `confirmar`** conforme Interfaces.
- [ ] **Step 3: Ligar** onde a ação realmente teve sucesso (não no caminho de falha/cópia manual): copiar código ("Copiado"), importar ("Importado"), zerar (passo final, "Zerado"), copiar Caderno/relatório, Grifar copiado, anotação salva ("Salvo"), marcar questão (`.mktog`, só ao marcar). Os textos `.msg` continuam.
- [ ] **Step 4: Verificar no preview:** clicar duas vezes rápido em "Copiar código do progresso" → um só ✓, rótulo original volta em ~1,6s (`el.textContent` antes/depois); botão não muda de largura (`getBoundingClientRect().width` igual); com `emulate prefers-reduced-motion` o ✓ aparece sem halo; `read_console_messages` sem erros. Se `navigator.clipboard` falhar no preview, usar a ação "Importar" com código válido para exercitar o pulse.
- [ ] **Step 5:** suíte e checador passam. **Commit** `feat: pulse de confirmação nos botões`.

### Task 4: Rubberband próprio

**Files:**
- Modify: `index.html` — CSS (`html{overscroll-behavior-y:none}`, `#pagina` transição), `<main>` envolto por um contêiner `#pagina` (ou o próprio `main.wrap`), módulo `elastico` ao fim do script
- Test: `tools/testes/visual.test.mjs` (já cobre a fórmula)

**Interfaces:**
- Consumes: `BQ.deslocamentoElastico(dedo, 110, .55)`.
- Produces: módulo interno `elastico` (sem API pública). Engata em `touchstart` quando `scrollY<=0` (puxar para baixo) ou `scrollY+innerHeight>=document.documentElement.scrollHeight-1` (puxar para cima); aplica `transform:translateY(Npx)` em `#pagina` (nunca `.top` nem `#foot`); `touchmove` registrado com `{passive:false}` só enquanto engatado, chama `preventDefault`; `touchend/touchcancel` solta com `transition:transform 450ms cubic-bezier(.32,.72,0,1)` e limpa o transform no `transitionend`.

- [ ] **Step 1:** CSS `html{overscroll-behavior-y:none}`; `#pagina{will-change:transform}` só durante o arraste.
- [ ] **Step 2: Implement** conforme Interfaces. Ignorar (não engatar): `touches.length>1` (e cancelar se aparecer segundo dedo), alvo dentro de `textarea,input,select,[contenteditable]`, seleção de texto ativa (`getSelection().toString()`), `matchMedia('(prefers-reduced-motion:reduce)').matches`, e `#hlbar` visível. Se o dedo volta ao ponto inicial, o deslocamento retorna a 0 e desengata. Uma retomada durante a solta pega o valor atual (`getComputedStyle` → matrix) e segue o dedo.
- [ ] **Step 3: Verificar no preview** com emulação de toque (`resize_window` mobile; disparar `TouchEvent`s via `javascript_tool`): na home (página curta) arrastar 150px para baixo → `#pagina` translateY entre 0 e 110 e crescente; soltar → volta a `none` após ≈450ms; num `textarea` (Ajustes › importar) arrastar → sem deslocamento; com 2 toques → sem deslocamento; no meio de página longa (Revisão, `scrollTo(0,400)`) arrastar → sem deslocamento; `.top` e `#foot` sem transform; console limpo. Limite declarado: o toque real no iPhone só o Fiscina confirma.
- [ ] **Step 4:** suíte e checador passam. **Commit** `feat: rubberband próprio nos limites da tela`.

### Task 5: Versão, notas e publicação

**Files:**
- Modify: `index.html` (`APP_VERSION='2026-12-13.1'`, `BQB_V='1.2'`), `updates.json` (nota "Mais vivo e mais simples"), `sw.js` (`bq-shell-v28`), `tools/testes/sw.test.mjs` (nome do cache v28), `README.md` (uma linha sobre Ajustes/etapas), `ESTETICA.md` intocado

- [ ] **Step 1:** subir os quatro itens juntos; `updates.json` `version` == `APP_VERSION`.
- [ ] **Step 2:** suíte inteira + `node tools/checar_gabaritos.js` (0 erros) + parse dos scripts inline.
- [ ] **Step 3:** revisão final do ramo por um revisor Opus (`code-review` nível `medium`, ignorando estilo) com foco no Review Focus; corrigir o que for real.
- [ ] **Step 4: Commit** `release: V. 1.2`, `git push origin main` (push liberado neste app pelo Fiscina).
- [ ] **Step 5: Verificar no ar** (aguardar o Pages): `updates.json` mostra `2026-12-13.1`; `sw.js` começa com `bq-shell-v28`; página 200 com `BQB_V='1.2'`; no navegador, home mostra só semestres e ⚙ abre Ajustes; console limpo.
- [ ] **Step 6:** nota no arquivo de memória `banco-questoes-9-semestre.md` (V. 1.2 publicada, DESIGN.md criado, elástico só validado por emulação).
