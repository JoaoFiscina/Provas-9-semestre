# Refatoração de dados (F1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preparar o app para várias provas (função de grupo única, rótulo de prova, import pelo catálogo, dados por prova, cache em duas camadas) **sem mudar nada do que o usuário vê nem perder progresso salvo**.

**Architecture:** Funções puras num `js/nucleo.js` (carregado por `index.html` e testado em Node). Dados legados divididos em `dados/provas/s09/p1..p3.json` + `dados/catalogo.json`, gerados por scripts a partir do `questoes.json` e verificados por paridade. O app carrega catálogo + as 3 provas no início (carga sob demanda só na F3).

**Tech Stack:** HTML/JS puro, Node 24 (`node:test`), Service Worker.

**Spec:** `docs/superpowers/specs/2026-12-10-multi-semestre-design.md` (seções "Modelo de dados", "Identificadores", "Progresso e código", "Fases/F1").

## Global Constraints
- Zero mudança visível: os textos "Prova 1 · Questão 3", contagens e ordem das questões saem idênticos.
- Zero migração de `localStorage`; ids `1-1…3-116` e grupos `d0…d56` intocados; códigos BQ1/BQ2 continuam importando.
- Sem build, sem bibliotecas; offline-first; `sw.js` hoje apaga todo cache com nome diferente do atual.
- Toda publicação: `APP_VERSION = updates.json version`, sw `bq-vN+1`, `BQB_V` +0.1 (0.9 → 1.0), `node tools/checar_gabaritos.js` com 0 erros.
- Cada tarefa de edição de `index.html` roda em staging (Gemini ou Claude) e só entra após diff conferido.

## Review Focus
- Código BQ2 antigo importado com **nenhuma prova carregada**: respostas, anotações e grifos têm de sobreviver (hoje as linhas 424–426 descartam).
- Questão com `dup` novo e sem `d`: deve cair no mesmo grupo em filtro de repetidas, Revisão e "O que errei".
- Questão sem `a` (área): `errItems` não pode travar.
- Cache de um app antigo + deploy novo: o aparelho que já usa o app atualiza sem perder dados nem ficar sem as provas.
- `updates.json` que cita ids antigos (`1-13`, `1-26`, `3-26`) continua zerando o histórico dessas questões.

## File Structure
- `js/nucleo.js` — `gk`, `idValido`, `numProva`, `rotuloProva` (UMD: `window.BQ` e `module.exports`).
- `tools/dividir_legado.js` — gera `dados/provas/s09/p1..p3.json` a partir de `questoes.json`.
- `tools/catalogar.js` — gera `dados/catalogo.json` a partir das provas.
- `dados/` — `catalogo.json`, `provas/s09/p1.json`, `p2.json`, `p3.json`.
- `tools/testes/*.test.mjs` — testes; `index.html`, `sw.js`, `tools/checar_gabaritos.js`, `README.md` — modificados.

### Task 1: nucleo.js
**Files:** Create `js/nucleo.js`, `tools/testes/nucleo.test.mjs`
**Produces:** `gk(q):string` → `q.dup ?? (q.d != null ? 'd' + q.d : q.id)`; `idValido(id:string, catalogo):boolean` (casa `^\d+-\d+$` legado ou o formato novo `^s\d+-[a-z0-9-]+\.q\d+$` **e**, para o novo, existe no `catalogo`); `numProva(q):number` (legado: `q.p`; novo: `ordem` da prova no catálogo); `rotuloProva(q):string` (legado: `"Prova " + q.p`).
- [ ] Testes: `gk({id:'1-1',d:null})==='1-1'`; `gk({id:'1-2',d:4})==='d4'`; `gk({id:'s09-x-p1.q01',dup:'g_ab12cd34'})==='g_ab12cd34'`; `idValido('3-116',{})===true`; `idValido('xx',{})===false`; `rotuloProva({p:2})==='Prova 2'`.
- [ ] Rodar `node --test tools/testes/` e ver falhar; implementar; passar; commit.

### Task 2: dividir legado e catálogo
**Files:** Create `tools/dividir_legado.js`, `tools/catalogar.js`, `tools/testes/paridade.test.mjs`, `dados/…` (gerados)
**Produces:** `dividir_legado.js` escreve `dados/provas/s09/p{1,2,3}.json` como `{id:'s09-p{N}', semestre:9, titulo:'Prova N', periodo:null, questoes:[...]}` com **cada questão idêntica** à de `questoes.json`. `catalogar.js` escreve `dados/catalogo.json` (formato do spec): semestre 9 com 5 matérias `tipo:'area'` (`filtroArea` = valor de `q.a`), cada uma listando as provas 1–3 com `total/unicas/repetidas/semGabarito` e `grupos:{<gk>:[ids]}`; `ordem` = nº da prova.
- [ ] Teste de paridade: concatenar p1+p2+p3 deve ser **deep-equal** a `questoes.json` (176 itens, mesma ordem); 57 grupos `d`; para cada grupo, exatamente 1 dono na prova de menor `ordem`; soma de `unicas` das 5 matérias = 117; `cartoes.json` segue com 135 e todos os `q` referenciados existem.
- [ ] Implementar, rodar scripts, passar, commit dos dados gerados.

### Task 3: trocar `q.d` por `gk()` (staging → conferir → copiar)
**Files:** Modify `index.html` (linhas 389, 396, 399, 503, 567, 707, 727), Create `tools/testes/sem_vazamento.test.mjs`
**Consumes:** `gk` de Task 1.
- [ ] Teste primeiro: lê `index.html` e falha se encontrar `\b(q|x|tw)\.d\b` fora da definição de `gk`; hoje falha com 7 ocorrências.
- [ ] Carregar `js/nucleo.js` no `index.html` (`<script src="js/nucleo.js"></script>` antes do script do app). Em `grp`, filtro de repetidas, Revisão (que hoje usa `q.d??q.id`, sem o prefixo `d`: unificar), `nkey`, `dupTags` e linha 727, usar `gk(q)` e `grp(q)`.
- [ ] Rodar o teste (passa) e conferir no preview que o filtro "Esconder questões repetidas" continua dando 117 e a Revisão não duplica.
- [ ] Commit.

### Task 4: trocar `q.p` por funções de rótulo
**Files:** Modify `index.html` (todos os usos de `q.p`, `x.p`, `tw.p`, `a.q.p`; conferir por `grep -n "\.p\b"`, ignorando `opts.p` e `c.p`)
**Consumes:** `rotuloProva`, `numProva`.
- [ ] Ampliar `sem_vazamento.test.mjs`: falha se `\b(q|x|tw)\.p\b` ou `a\.q\.p` aparecer no `index.html`.
- [ ] Substituir: rótulos `Prova ${x.p}` → `${rotuloProva(x)}`; ordenações e filtros numéricos → `numProva(x)`.
- [ ] Teste visual no preview: título da questão "Prova 1 · Questão 1", "Também na Prova 3, Q39", Caderno, "O que errei" e relatório em texto idênticos aos de hoje.
- [ ] Commit.

### Task 5: decode pelo catálogo
**Files:** Modify `index.html` (linhas 424, 425, 426 e o carregamento `fetch('questoes.json…')` na 822), `tools/testes/decode.test.mjs`
**Consumes:** `idValido`.
**Produces:** carga em `carregarDados():Promise` que busca `dados/catalogo.json` e as 3 provas, monta `Q` na mesma ordem e `byId`; `decode()` passa a testar `idValido(id, CAT)` em vez de `byId[id]` (respostas, anotações `a[2]`, grifos).
- [ ] Teste (Node, funções extraídas): um BQ2 real com `byId` vazio mantém respostas, anotações e grifos; id inválido (`'xx'`) continua sendo descartado.
- [ ] Implementar a carga e as 3 trocas; no preview, importar um código BQ2 salvo antes e conferir contagens iguais.
- [ ] Commit.

### Task 6: sw.js em duas camadas e checador
**Files:** Modify `sw.js`, `tools/checar_gabaritos.js`, `README.md`; Delete `questoes.json` (só depois da paridade passar)
- [ ] `sw.js`: `bq-shell-v26` (pré-cache de `index.html`, `js/nucleo.js`, `manifest.json`, `updates.json`, `dados/catalogo.json`, `cartoes.json`, ícones) e `bq-data-v1` (provas em `dados/provas/…`, **não apagado** no `activate`; apaga só caches `bq-shell-*` antigos). Resposta de dados: cache primeiro, atualiza em segundo plano comparando `versao` do catálogo.
- [ ] `checar_gabaritos.js` passa a ler as provas por `dados/catalogo.json`; manter as mesmas checagens (176 questões, 0 erros, 31 avisos).
- [ ] README: regra de publicação atualizada.
- [ ] Teste: app aberto uma vez online abre offline (preview com rede desligada) com as 3 provas; atualização do shell mantém `bq-data-v1`.
- [ ] Commit.

### Task 7: verificação e publicação
- [ ] `node --test tools/testes/ pipeline/test/` sem falhas; `node tools/checar_gabaritos.js` → 176 questões, 0 erros.
- [ ] Preview em 360, 390 e 430 px, claro e escuro: início, questão, Revisão, Caderno, Flashcards e Zerar/Importar idênticos à V. 0.9; importar um BQ2 antigo; console sem erros.
- [ ] Subir `APP_VERSION`, `sw`, `BQB_V` (1.0), nota curta em `updates.json` ("Por dentro, o app foi reorganizado para receber provas de todos os semestres; nada muda para você"). Push (autorizado neste app) e conferir o site publicado.

## Self-Review
Cobertura do spec (F1): `gk` única (T3), função de rótulo (T4), `decode` pelo catálogo incluindo anotações (T5), dados por prova + catálogo com `grupos` (T2), cache em duas camadas (T6), testes de paridade e round-trip (T2, T5). Carga sob demanda, navegação e BQ3 ficam para F2/F3.
