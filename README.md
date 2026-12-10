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

## Cache e dados

- O `sw.js` usa dois caches: `bq-shell-vN` (app: index, js, manifest, updates, cartões, ícones) e `bq-data-vN` (provas). Suba só o `bq-shell-vN` a cada publicação; o `bq-data-vN` só sobe se a estrutura de `dados/` mudar (o `activate` nunca apaga `bq-data-*`).
- As questões vivem em `dados/` (`dados/catalogo.json` + `dados/provas/<semestre>/pN.json`). Se criar prova nova, inclua o caminho na lista de provas do `sw.js`; `node --test "tools/testes/**/*.test.mjs"` confere.
- `questoes.json` agora é a cópia legada (clientes antigos em cache ainda a pedem) e a fonte dos scripts de migração. Só se for editar esse arquivo, regenere `dados/` com `node tools/dividir_legado.js && node tools/catalogar.js`; o checador acusa erro se `questoes.json` divergir de `dados/`.
