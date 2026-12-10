# Pipeline de ondas (F0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ler PDFs de provas (prints), extrair questões com dupla leitura do Gemini, cruzar, conferir gabarito, detectar repetidas e entregar um staging validado, com estado retomável.

**Architecture:** Scripts Node (ESM, sem dependências) em `pipeline/`. Cada estágio lê e grava arquivos em `staging/<onda>/` e registra o andamento em `estado.json` (gravação atômica). O Gemini roda só pelo `agy.ps1` da skill, em modo leitura. Um subagente Claude por onda lê `relatorio.json`, resolve divergências e devolve um relatório curto ao gestor.

**Tech Stack:** Node 24 (`node:test`, `node:child_process`, `node:fs`), `qpdf` (fatiar PDF), PowerShell + `agy.ps1`.

**Spec:** `docs/superpowers/specs/2026-12-10-multi-semestre-design.md` (seções "Pipeline de ondas" e "Fases").

## Global Constraints
- Sem dependências externas; testes com `node --test pipeline/test/`.
- Gemini somente via `%USERPROFILE%\.claude\skills\gemini\agy.ps1 -Modo leitura`; no máximo 4 chamadas em paralelo (3 testadas).
- Nenhuma escrita fora de `staging/`; nada de `index.html`/`questoes.json` aqui.
- A IA nunca altera `g`; discordância vira `alerta_gabarito: true`.
- Divergência = qualquer diferença em gabarito, nº de alternativas, figura/tabela, números, negações ("não", "exceto") ou > 2% de texto.
- Repetida: similaridade ≥ 0,92 **e** alternativas, números e negações idênticos; 0,75–0,91 = faixa cinzenta; < 0,75 = nova.
- Lotes de 3–5 páginas com 1 de sobreposição; numerar questões só depois de deduplicar a sobreposição.
- Cota do Gemini: pausar e gravar `retomar_apos` (+5 h); 3 tentativas por lote.

## Review Focus
- Página sem questão (capa, folha de rosto): não pode gerar questão fantasma.
- Questão cortada entre páginas (`corte: continua/anterior`): deve ser juntada, não duplicada.
- Questão com 3 ou 5 alternativas: vira divergência para olhar, não erro nem descarte.
- Gemini devolve JSON dentro de ``` ou com texto antes: leitura tolerante, e nova tentativa se continuar inválido.
- Cota acaba no meio de um lote: estado preservado e retomada sem refazer o que já está `done`.

## File Structure
- `pipeline/lib/normaliza.mjs` — texto: `norm`, `trigramas`, `jaccard`, `distEdicao`, `assinatura`.
- `pipeline/lib/estado.mjs` — `estado.json` atômico.
- `pipeline/lib/gemini.mjs` — chamada ao `agy.ps1` e extração tolerante de JSON.
- `pipeline/lib/pdf.mjs` — fatiar PDF com `qpdf`.
- `pipeline/lib/prompts.mjs` — prompts de extração e de verificação.
- `pipeline/lib/cruza.mjs` — comparação A × B e consolidação.
- `pipeline/lib/repetidas.mjs` — classificação de pares e agrupamento.
- `pipeline/onda.mjs` — orquestrador (CLI).
- `pipeline/medir.mjs` — mede o piloto contra `questoes.json`.
- `pipeline/coordenador.md` — briefing do subagente coordenador e contrato do relatório.
- `pipeline/test/*.test.mjs` — um arquivo de teste por módulo.

### Task 1: normaliza.mjs
**Files:** Create `pipeline/lib/normaliza.mjs`, `pipeline/test/normaliza.test.mjs`
**Produces:** `norm(s:string):string` (sem acento, minúsculas, só `[a-z0-9 ]`, espaços únicos); `trigramas(s):Set<string>` (3-gramas de palavras de `norm`); `jaccard(a:Set,b:Set):number`; `distEdicao(a:string,b:string):number` (Levenshtein); `assinatura(s):{numeros:string[], negacoes:string[]}` (números com unidade colada e as palavras `nao|nunca|exceto|incorreta|falsa|errada` de `norm`).
- [ ] Teste `norm("Não é Verdade!")==="nao e verdade"`; `jaccard` de conjuntos iguais = 1 e de disjuntos = 0; `distEdicao("abc","abd")===1`; `assinatura("Dose 5 mg, EXCETO a b")` dá `numeros:["5"]`, `negacoes:["exceto"]`.
- [ ] Rodar e ver falhar; implementar; ver passar; commit.

### Task 2: estado.mjs
**Files:** Create `pipeline/lib/estado.mjs`, `pipeline/test/estado.test.mjs`
**Produces:** `lerEstado(caminho):Estado` (cria vazio `{onda,retomar_apos:null,provas:{}}` se não existir); `gravarEstado(caminho, estado):void` (escreve `.tmp` e renomeia); `marcar(estado, provaId, etapa, lote, status:'pending'|'done'|'quota_wait'|'manual_review', extra?):Estado`; `pendentes(estado, provaId, etapa):string[]` (lotes não `done`).
- [ ] Testes: gravar→ler devolve igual; arquivo `.tmp` não sobra; `pendentes` ignora `done`; gravar duas vezes seguidas não corrompe.
- [ ] Implementar, passar, commit.

### Task 3: gemini.mjs
**Files:** Create `pipeline/lib/gemini.mjs`, `pipeline/test/gemini.test.mjs`
**Produces:** `rodarGemini({pasta, pedido, modelo='gemini-4-neon-high', timeoutSeg=300}, exec=execPadrao):Promise<{status,resposta,segundos,tokens,erro}>` (grava `pedido` em arquivo temporário e chama `agy.ps1 -Modo leitura -PedidoArquivo`); `extrairJson(texto):object` (remove cercas ```, pega do primeiro `{`/`[` ao último `}`/`]`, lança `JsonInvalido`); `class CotaEsgotada extends Error`; `comRetentativa(fn, {tentativas=3}):Promise`.
- [ ] Testes com `exec` falso: resposta com ```json ... ``` é lida; texto antes do JSON é ignorado; JSON quebrado lança `JsonInvalido`; erro contendo "quota" ou "limit" lança `CotaEsgotada`; `comRetentativa` tenta 3 vezes e não repete `CotaEsgotada`.
- [ ] Nota: o texto exato do erro de cota é **desconhecido** (FALTA): registrar o que aparecer no piloto e ajustar o detector.
- [ ] Implementar, passar, commit.

### Task 4: pdf.mjs
**Files:** Create `pipeline/lib/pdf.mjs`, `pipeline/test/pdf.test.mjs`
**Produces:** `contarPaginas(pdf):number` (`qpdf --show-npages`); `planejarLotes(n, tamanho=4, sobreposicao=1):{pagIni,pagFim}[]`; `fatiarPdf(pdf, pastaSaida, lotes):Promise<{arquivo,pagIni,pagFim}[]>` (`qpdf in --pages in a-b -- out`).
- [ ] Testes puros de `planejarLotes`: `(13,4,1)` cobre 1–13 sem buraco, cada lote tem 4 páginas e começa na última do anterior; `(2,4,1)` dá um lote 1–2.
- [ ] Teste de integração que pula se `PROVA3_PDF` não estiver definido: `contarPaginas` = 13 e o 1º lote tem 4 páginas.
- [ ] Implementar, passar, commit.

### Task 5: prompts.mjs
**Files:** Create `pipeline/lib/prompts.mjs`, `pipeline/test/prompts.test.mjs`
**Produces:** `promptExtracao({pagIni,pagFim,variante:'A'|'B'}):string`; `promptVerificacao({itens:{pag,inicio_enunciado,qtd_alt}[]}):string`. Ambos pedem **somente JSON válido**, texto literal, número impresso ou `null`, `corte:'completo|continua|anterior'`, `g_letra/g_evidencia/g_confianca` (a verificação não recebe `g`). A variante B pede os campos em ordem diferente.
- [ ] Testes: contêm "somente JSON", o intervalo de páginas e "não adivinhe"; A e B diferem na ordem dos campos; a verificação não contém `g_letra` preenchido.
- [ ] Implementar a partir dos rascunhos do Gemini (`gem/plan/out/w3.md`), passar, commit.

### Task 6: cruza.mjs
**Files:** Create `pipeline/lib/cruza.mjs`, `pipeline/test/cruza.test.mjs`
**Consumes:** `normaliza.mjs`.
**Produces:** `cruzar(A:Questao[], B:Questao[]):{consolidado:Questao[], divergencias:{pag,tipo,detalhe}[]}`; `juntarCortes(questoes):Questao[]` (une `continua` com a `anterior` seguinte); `deduplicarSobreposicao(questoes):Questao[]` (mesma `pag` inicial e `distEdicao` ≤ 2% = mesma questão); `numerar(questoes):Questao[]` (`seq` 1..N depois de deduplicar). `tipo` ∈ `gabarito|n_alternativas|figura|numeros|negacao|texto`.
- [ ] Testes: A e B iguais ⇒ 0 divergências; um número trocado ⇒ `numeros`; "exceto" faltando ⇒ `negacao`; gabarito diferente ⇒ `gabarito`; 3 vs 4 alternativas ⇒ `n_alternativas`; questão repetida pela sobreposição aparece uma vez; página sem questão não gera item; `numerar` não deixa buraco.
- [ ] Implementar, passar, commit.

### Task 7: repetidas.mjs
**Files:** Create `pipeline/lib/repetidas.mjs`, `pipeline/test/repetidas.test.mjs`
**Consumes:** `normaliza.mjs`.
**Produces:** `classificarPar(qa,qb):{tipo:'repetida'|'cinza'|'nova', sim:number, motivo?:string}` (usa enunciado + alternativas ordenadas); `agrupar(novas:Questao[], existentes:{id,dup,s,o,materia}[], materiaId):{atribuicoes:{id,dup}[], cinzas:{a,b,sim}[]}` com `dup = 'g_' + 8 hex(sha256(materiaId + ':' + norm(enunciado fundador)))`; nunca troca `dup` já existente.
- [ ] Testes: textos idênticos ⇒ `repetida`; enunciado igual com número 5→50 ⇒ **não** `repetida`; "correta"→"incorreta" ⇒ **não** `repetida`; alternativas embaralhadas ⇒ `repetida`; sim 0,8 ⇒ `cinza`; `agrupar` reaproveita `dup` existente e mesmo `dup` não muda ao rodar duas vezes.
- [ ] Teste de fidelidade com `questoes.json`: os 57 grupos `d` atuais são encontrados (≥ 55 como `repetida`/`cinza`, 0 pares de grupos diferentes fundidos).
- [ ] Implementar, passar, commit.

### Task 8: onda.mjs
**Files:** Create `pipeline/onda.mjs`, `pipeline/test/onda.test.mjs`
**Consumes:** todos os módulos acima.
**Produces:** CLI `node pipeline/onda.mjs <manifesto.json> [--etapa preparar|extrair|cruzar|verificar|repetidas|relatorio] [--paralelo 3]`. Manifesto: `{onda, provas:[{id, pdf, semestre, materia, periodo}]}`. Saída em `staging/<onda>/<provaId>/` (`lotes/`, `extracao_A.json`, `extracao_B.json`, `consolidado.json`, `divergencias.json`, `gabarito_verif.json`, `dedup.json`) e `staging/<onda>/relatorio.json` com `{onda,status:'concluida'|'pausada_cota'|'bloqueada',provas:{total,concluidas,pendentes,bloqueadas},questoes:{extraidas,unicas_novas,repetidas,com_imagem},pendencias_humano:[{prova,pagina,tipo,motivo}],cota:{chamadas_gemini,pausado_em,retomar_apos},staging_pronto:string[]}`.
- [ ] Testes com `rodarGemini` injetado (respostas prontas): (1) onda completa gera todos os arquivos e `status:'concluida'`; (2) fake lança `CotaEsgotada` no 2º lote ⇒ `pausada_cota`, lotes feitos ficam `done`; (3) rodar de novo não chama o Gemini para o que já está `done`; (4) uma divergência de gabarito entra em `pendencias_humano` e a prova fica `bloqueada`.
- [ ] Implementar, passar, commit.

### Task 9: piloto real e medição
**Files:** Create `pipeline/medir.mjs`, `staging/piloto/manifesto.json` (não commitar `staging/`).
**Produces:** `medir(consolidadoPath, questoesJson, provaNumero):{extraidas, esperadas, enunciado_exato_pct, alternativas_exatas_pct, gabarito_certo_pct, gabarito_null, numeracao_ok_pct, divergencias, falsos_repetidos}` impresso em tabela.
- [ ] Rodar `onda.mjs` nos PDFs `Prova 1.pdf` e `Prova 2.pdf` (30 questões cada, gabarito conhecido) e depois `Prova 3.pdf` (116) em `staging/piloto/`, 3 em paralelo.
- [ ] Rodar `medir.mjs` em cada uma. Critério para seguir: enunciados e alternativas ≥ 98% exatos, **gabarito certo ≥ 95% ou todo erro marcado em `pendencias_humano`**, nenhum falso repetido.
- [ ] Se o PDF não trouxer marca de gabarito (`gabarito_null` alto), **parar e decidir com o Fiscina** de onde vem o gabarito. Registrar no spec o formato real do erro de cota e das marcações.
- [ ] Anotar o resultado em `docs/superpowers/specs/2026-12-10-multi-semestre-design.md` (seção Riscos) e commit.

### Task 10: coordenador
**Files:** Create `pipeline/coordenador.md`
- [ ] Briefing do subagente coordenador: entrada (`manifesto`, caminho do staging), o que fazer com `divergencias.json` (resolver só ruído trivial; o resto vai para `pendencias_humano` com página e motivo), proibições (não editar fora de `staging/`, não mudar `g`), formato exato do relatório curto devolvido ao gestor e quando pausar por cota. Commit.

## Self-Review
Cobertura do spec: preparação, dupla extração, cruzamento, gabarito cego (T3,T5,T8), repetidas com identidade de alternativas/números/negações (T7), estado e retomada (T2,T8), relatório (T8), coordenador (T10), piloto (T9). Enriquecimento por IA e codificação/publicação (estágios 6 e 7) ficam para o plano da F4, depois que o piloto validar a leitura.
