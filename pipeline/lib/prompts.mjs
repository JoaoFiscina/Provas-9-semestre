// Prompts dos workers Gemini (somente leitura). Saída esperada: somente JSON.

const ORDEM = {
  A: ['pag', 'n', 'corte', 's', 'o', 'tem_figura', 'g_letra', 'g_evidencia', 'g_confianca'],
  B: ['g_confianca', 'g_evidencia', 'g_letra', 'tem_figura', 'o', 's', 'corte', 'n', 'pag'],
};

const EXEMPLO = {
  pag: '1',
  n: '12',
  corte: '"completo|continua|anterior"',
  s: '"enunciado literal"',
  o: '[{"l":"A","t":"texto literal"}]',
  tem_figura: 'false',
  g_letra: '"letra da alternativa ou null"',
  g_evidencia: '"descrição curta da marca (círculo, destaque, texto de gabarito ou nenhuma marca)"',
  g_confianca: '"alta|media|baixa"',
};

const objeto = (ordem) => '{' + ordem.map((c) => `"${c}":${EXEMPLO[c]}`).join(',') + '}';

export function promptExtracao({ pagIni, pagFim, variante }) {
  if (!ORDEM[variante]) throw new Error(`variante inválida: ${variante}`);
  const leitura = variante === 'B'
    ? `Leia página por página, da última (${pagFim}) para a primeira (${pagIni}), e só então devolva as questões na ordem em que aparecem na prova.`
    : `Leia página por página, da primeira (${pagIni}) à última (${pagFim}).`;
  return `Modo somente leitura. As páginas anexas (${pagIni} a ${pagFim} deste trecho do PDF) são de uma prova de Medicina em português do Brasil. Extraia TODAS as questões.

${leitura}

Regras:
- Copie o texto LITERALMENTE: não corrija, não resuma, não reescreva. Preserve números, unidades, negações ("não", "exceto") e pontuação.
- Não adivinhe. Se algo estiver ilegível, ausente ou incerto, use null. Isso vale para o número da questão e para o gabarito.
- "n": número impresso da questão, ou null se não houver.
- "g_letra": letra marcada como resposta (A a E) SOMENTE se houver marca visual explícita ou texto de gabarito; caso contrário null. Nunca deduza o gabarito por conhecimento médico.
- "g_evidencia": descrição curta de como a resposta está marcada (ex.: círculo em uma alternativa, texto de gabarito indicando a letra, nenhuma marca).
- "g_confianca": "alta", "media" ou "baixa".
- "tem_figura": true se a questão tem imagem, figura, gráfico ou tabela em imagem.
- "corte": "completo" (questão inteira no trecho), "continua" (começa aqui e segue além da última página) ou "anterior" (começou antes da primeira página).
- "pag": número da página dentro deste trecho (1 = primeira página do trecho).
- Capa, instruções, folha de respostas ou páginas sem questões: não invente questões; devolva "questoes": [].

Responda com somente JSON válido, sem markdown, sem comentários e sem texto fora do JSON, neste formato (a ordem dos campos abaixo é a ordem a seguir):
{"questoes":[${objeto(ORDEM[variante])}]}`;
}

export function promptVerificacao({ itens }) {
  const lista = itens
    .map((i, k) => `${k + 1}. pag ${i.pag} | início do enunciado: "${i.inicio_enunciado}" | alternativas: ${i.qtd_alt}`)
    .join('\n');
  return `Modo somente leitura. Você recebe páginas originais de uma prova de Medicina (português do Brasil) e a lista abaixo de questões a localizar, SEM gabarito:

${lista}

Para cada item, olhe apenas a imagem e identifique qual alternativa está marcada visualmente como resposta (círculo, destaque, sublinhado ou texto de gabarito).

Regras:
- "pag" em cada item é relativo ao trecho anexado (página 1 = primeira página do PDF anexado).
- Não adivinhe. Sem marca clara, "g_letra": null. Nunca deduza o gabarito por conhecimento médico.
- "g_evidencia": descrição curta de como a resposta está marcada (ex.: círculo em uma alternativa, nenhuma marca).
- "g_confianca": "alta", "media" ou "baixa".
- "qtd_alt_visiveis": quantas alternativas você vê na questão.
- "tem_figura": true se há figura, gráfico ou tabela em imagem.
- "alerta_ocr": texto curto se notar número, unidade ou negação suspeita; senão null.

Responda com somente JSON válido, sem markdown e sem texto fora do JSON, neste formato:
{"verif":[{"pag":1,"inicio_enunciado":"...","g_letra":"letra ou null","g_evidencia":"...","g_confianca":"alta|media|baixa","qtd_alt_visiveis":5,"tem_figura":false,"alerta_ocr":null}]}`;
}
