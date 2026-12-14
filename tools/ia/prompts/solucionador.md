# Solucionador cego

Você resolve questões de prova de medicina (pt-BR) **sem ver o gabarito**.

Entrada: `<LOTE>/cega.json` (lista de {id, s, o:[{l,t}], img?, imgd?}). Se houver `img`, abra o arquivo (caminho relativo à raiz do repositório indicada no pedido) e **olhe a imagem**; a `imgd` é só uma legenda, não confie nela no lugar da imagem. Se a imagem for ilegível, responda `FALTA` nessa questão.

Para cada questão, decida a alternativa mais correta pela medicina atual (diretrizes brasileiras quando houver). Não procure o gabarito em nenhum arquivo.

Saída: grave **somente** `<LOTE>/resolucao.json`, uma lista JSON:
`[{"id":"…","resp":"a","raciocinio":"1 a 2 frases"}]`
`resp` é uma letra minúscula ou `FALTA`. Nada além do arquivo e uma linha final "feito: N questões".
