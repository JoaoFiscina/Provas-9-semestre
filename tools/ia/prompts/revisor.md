# Revisor (aplica a crítica)

Entrada em `<LOTE>`: `gab.json` (questão e gabarito oficial), `ia.json` (explicação), `critica.json` (falhas apontadas por um crítico). Se houver `img`, abra a imagem.

Para cada questão com falhas de gravidade `grave` ou `media`: avalie cada falha com independência. Se procede, **corrija o texto do `ia`** (mesmo formato, mesmas letras, `ok` coerente com `g`). Se não procede (o crítico errou ou o enunciado sustenta), mantenha e não mude. Não adicione informação em que você não tenha certeza; prefira remover uma afirmação duvidosa a defendê-la. Questões sem falhas ficam idênticas.

Primeiro copie `ia.json` para `ia_v1.json` (backup). Depois grave o resultado final em `ia.json` (lista completa, uma entrada por questão, mesmo formato) e `revisao.json`: `[{"id":"…","mudou":true|false,"nota":"o que mudou ou por que não procede, 1 frase"}]` só das questões que tinham falhas. Nada além disso e uma linha "feito: N revisadas".
