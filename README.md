# Banco de Questões — 9º semestre

App de treino com as Provas 1, 2 e 3 (176 questões, gabarito e correção).

Abrir: https://joaofiscina.github.io/Provas-9-semestre/

No iPhone: abrir no Safari → Compartilhar → Adicionar à Tela de Início.

## Antes de publicar

Rode a checagem do banco (precisa terminar com "0 erros"):

- com Python: `python3 tools/checar_gabaritos.py`
- sem Python: `node tools/checar_gabaritos.js`

## Versão na assinatura (BQB - V. N.N)

A cada atualização publicada, suba `BQB_V` no `index.html` em 0.1 (0.1 → 0.2 → … → 0.9 → 1.0). Junto, como sempre: `APP_VERSION` igual ao `version` do `updates.json` e o cache do shell no `sw.js` (`bq-shell-vN`) com o N seguinte.

## Design e telas

Regras visuais em `DESIGN.md` (leia antes de mexer em CSS). A tela inicial segue semestre → matéria → prova (`BQ.etapa`); as opções gerais ficam em Ajustes (botão ⚙). O escopo escolhido vale em Questões, Revisão, Caderno e Flashcards; ações que apagam mostram um aviso com Desfazer (`avisar`).

## Cadastrar uma prova nova (qualquer semestre)

O catálogo já tem os 12 semestres; os vazios aparecem como "ainda sem provas". Para cadastrar uma prova (as questões vêm do pipeline, `pipeline/`, já conferidas):

```
node tools/adicionar_prova.js --arquivo questoes-da-prova.json --semestre s05 --materia "Pediatria" --titulo "Prova 1" --periodo 2025.1
node tools/checar_gabaritos.js
```

- `--periodo` é obrigatório (AAAA.1 ou AAAA.2): define qual prova é a mais antiga da matéria, que fica com as questões repetidas.
- Cada questão: `s`, `o[{l,t}]`, `g` (letra, ou vazio se não houver gabarito), `a` (área; sem ela vira o nome da matéria) e opcionais `n gt c x img tm k ia`. Ids viram `<prova>.q<n>`.
- Repetida = mesmo enunciado, ignorando acento, caixa e pontuação, na mesma matéria. A cópia recebe `dup` com a chave do grupo da mais antiga.
- `--simular` só mostra o resultado sem gravar. Depois de cadastrar, publique como sempre (suba `APP_VERSION`, `BQB_V`, cache do shell e nota no `updates.json`).
- Não rode `tools/catalogar.js` para "atualizar" o catálogo: ele regenera só o 9º semestre legado e preserva o resto, mas não é o caminho normal.

## Cache e dados

- O `sw.js` usa dois caches: `bq-shell-vN` (app: index, js, manifest, updates, cartões, ícones) e `bq-data-vN` (provas). Suba só o `bq-shell-vN` a cada publicação; o `bq-data-vN` só sobe se a estrutura de `dados/` mudar (o `activate` nunca apaga `bq-data-*`).
- As questões vivem em `dados/` (`dados/catalogo.json` + `dados/provas/<semestre>/pN.json`). Prova cadastrada depois não precisa entrar na lista do `sw.js`: o app baixa todas ao abrir e o cache de dados guarda na primeira visita online. `node --test "tools/testes/**/*.test.mjs"` confere.
- `questoes.json` agora é a cópia legada (clientes antigos em cache ainda a pedem) e a fonte dos scripts de migração. Só se for editar esse arquivo, regenere `dados/` com `node tools/dividir_legado.js && node tools/catalogar.js`; o checador acusa erro se `questoes.json` divergir de `dados/`.
