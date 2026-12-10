// Prompts dos workers Gemini (somente leitura). Saída esperada: somente JSON.

const ORDEM = {
  A: ['pag', 'n', 'corte', 's', 'o', 'numeros_lidos', 'tem_figura', 'g_letra', 'g_evidencia', 'g_confianca'],
  B: ['g_confianca', 'g_evidencia', 'g_letra', 'tem_figura', 'numeros_lidos', 'o', 's', 'corte', 'n', 'pag'],
};

const EXEMPLO = {
  pag: '1',
  n: '12',
  corte: '"completo|continua|anterior"',
  s: '"enunciado literal"',
  o: '[{"l":"A","t":"texto literal"}]',
  numeros_lidos: '["95","mmHg","10"]',
  tem_figura: 'false',
  g_letra: '"letra da alternativa ou null"',
  g_evidencia: '"regra usada (a, b, dica verde ou nenhuma) + trecho citado"',
  g_confianca: '"alta|media|baixa"',
};

const GABARITO = `Regras do gabarito (use SOMENTE esta ordem de prioridade):
  (a) se houver o texto "A resposta correta é: …", "Resposta correta: …" ou "Gabarito: …", essa é a resposta: ache a alternativa cujo texto é o citado e use a letra dela.
  (b) senão, se houver um gabarito impresso na própria página, use-o.
  (c) senão, "g_letra": null.
  NUNCA use como evidência da resposta a alternativa que o aluno selecionou, um X vermelho / marca de incorreto, nem um círculo ou botão de opção simples. Um visto verde ao lado da alternativa selecionada, sozinho, é apenas uma dica fraca: nesse caso "g_confianca" é no máximo "media".
  "g_evidencia" deve começar dizendo qual regra foi usada: "a", "b", "dica verde" ou "nenhuma", seguida do trecho citado.
  Nunca deduza o gabarito por conhecimento médico.`;

const objeto = (ordem) => '{' + ordem.map((c) => `"${c}":${EXEMPLO[c]}`).join(',') + '}';

export function promptExtracao({ pagIni, pagFim, variante }) {
  if (!ORDEM[variante]) throw new Error(`variante inválida: ${variante}`);
  const leitura = variante === 'B'
    ? `Leia página por página, da última (${pagFim}) para a primeira (${pagIni}), e só então devolva as questões na ordem em que aparecem na prova.`
    : `Leia página por página, da primeira (${pagIni}) à última (${pagFim}).`;
  return `Modo somente leitura. As páginas anexas (${pagIni} a ${pagFim} deste trecho do PDF) são de uma prova de Medicina em português do Brasil. Extraia TODAS as questões.

${leitura}

Regras:
- Copie o texto EXATAMENTE como está impresso, inclusive erros de digitação e acentuação errada: não corrija a ortografia, não resuma, não reescreva. Preserve números, unidades, negações ("não", "exceto") e pontuação.
- Não inclua no enunciado nem nas alternativas texto de interface, como "Escolha uma opção:", "Questão N", "Marcar questão", "Resposta correta", "Sua resposta está correta", "Comentário" ou caixas de feedback. Caixas de feedback NÃO são alternativas: só são alternativas as linhas rotuladas a., b., c., d., e. (ou A) a E)).
- Releia cada número e cada unidade dígito por dígito (valores, doses, idades, pressão arterial, exames). Coloque em "numeros_lidos" cada número encontrado no enunciado e nas alternativas, exatamente como impresso (lista de textos, ex.: "95", "mmHg").
- Não adivinhe. Se algo estiver ilegível, ausente ou incerto, use null. Isso vale para o número da questão e para o gabarito.
- "n": número impresso da questão, ou null se não houver.
- "g_letra": letra da resposta (A a E) segundo as regras do gabarito abaixo; caso contrário null.
- "g_evidencia": regra usada (a, b, dica verde ou nenhuma) e o trecho citado.
- "g_confianca": "alta", "media" ou "baixa".
- "tem_figura": true se a questão tem imagem, figura, gráfico ou tabela em imagem.
- "corte": "completo" (questão inteira no trecho), "continua" (começa aqui e segue além da última página) ou "anterior" (começou antes da primeira página).
- "pag": número da página dentro deste trecho (1 = primeira página do trecho).
- Capa, instruções, folha de respostas ou páginas sem questões: não invente questões; devolva "questoes": [].

${GABARITO}

Responda com somente JSON válido, sem markdown, sem comentários e sem texto fora do JSON, neste formato (a ordem dos campos abaixo é a ordem a seguir):
{"questoes":[${objeto(ORDEM[variante])}]}`;
}

export function promptVerificacao({ itens }) {
  const lista = itens
    .map((i, k) => `${k + 1}. pag ${i.pag} | início do enunciado: "${i.inicio_enunciado}" | alternativas: ${i.qtd_alt}`)
    .join('\n');
  return `Modo somente leitura. Você recebe páginas originais de uma prova de Medicina (português do Brasil) e a lista abaixo de questões a localizar, SEM gabarito:

${lista}

Para cada item, olhe apenas a imagem e identifique a resposta pelas regras do gabarito abaixo.

Regras:
- "pag" em cada item é relativo ao trecho anexado (página 1 = primeira página do PDF anexado).
- Não adivinhe. Sem evidência pelas regras, "g_letra": null. Nunca deduza o gabarito por conhecimento médico.
- "g_evidencia": regra usada (a, b, dica verde ou nenhuma) e o trecho citado.
- "g_confianca": "alta", "media" ou "baixa".
- "qtd_alt_visiveis": quantas alternativas você vê na questão.
- "tem_figura": true se há figura, gráfico ou tabela em imagem.
- "alerta_ocr": texto curto se notar número, unidade ou negação suspeita; senão null.

${GABARITO}

Responda com somente JSON válido, sem markdown e sem texto fora do JSON, neste formato:
{"verif":[{"pag":1,"inicio_enunciado":"...","g_letra":"letra ou null","g_evidencia":"...","g_confianca":"alta|media|baixa","qtd_alt_visiveis":5,"tem_figura":false,"alerta_ocr":null}]}`;
}
