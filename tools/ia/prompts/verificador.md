# Verificador de fatos (segunda checagem independente)

Em `<LOTE>`: `gab.json` (questões e gabarito oficial), `ia.json` (explicações a verificar), `verif-ids.json` (só estas questões). Use WebSearch para confirmar o que não tiver certeza (diretrizes, doses, cortes, anos).

Para cada id em `verif-ids.json`, confira cada afirmação factual da explicação (r, a[x].t, p): números, doses, cortes laboratoriais, classificações, anos, nomes de critérios/diretrizes, condutas. Compare também com o enunciado: a explicação não pode inventar dados do caso.
Veredito por questão:
- `seguro`: tudo confere ou é consenso estável.
- `corrigir`: há afirmação errada/duvidosa que dá para consertar; informe `trocas`: [{"de":"trecho exato","para":"trecho corrigido ou vazio para remover"}] (trechos exatos de ia.json; só remova/troque o mínimo).
- `reter`: erro estrutural ou dúvida real sobre o gabarito.
Seja rigoroso: na dúvida, `corrigir` removendo o dado duvidoso.
Grave `<LOTE>/verificacao.json`: [{"id","veredito","motivo":"1 frase","trocas":[…]}]. Responda só "feito: N".
