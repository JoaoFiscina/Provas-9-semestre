# Banco de Questões — 9º semestre

App de treino com as Provas 1, 2 e 3 (176 questões, gabarito e correção).

Abrir: https://joaofiscina.github.io/Provas-9-semestre/

No iPhone: abrir no Safari → Compartilhar → Adicionar à Tela de Início.

## Antes de publicar

Rode a checagem do banco (precisa terminar com "0 erros"):

- com Python: `python3 tools/checar_gabaritos.py`
- sem Python: `node tools/checar_gabaritos.js`

## Versão na assinatura (BQB - V. N.N)

A cada atualização publicada, suba `BQB_V` no `index.html` em 0.1 (0.1 → 0.2 → … → 0.9 → 1.0). Junto, como sempre: `APP_VERSION` igual ao `version` do `updates.json` e o cache `bq-vN` do `sw.js` com o N seguinte.
