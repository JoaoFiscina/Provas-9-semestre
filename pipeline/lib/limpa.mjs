// Normalizações pequenas e testadas de campos devolvidos pelo Gemini.

// Letra de gabarito: maiúscula, uma só letra A-E, sem pontuação; qualquer outra coisa vira null.
export function normLetra(v) {
  if (v == null) return null;
  const t = String(v).trim().replace(/[^A-Za-z]/g, '').toUpperCase();
  return /^[A-E]$/.test(t) ? t : null;
}

// Remove "Escolha uma opção:" (texto de interface do Moodle) do FIM do texto (aceita acentos decompostos).
export function limparEnunciado(s) {
  if (typeof s !== 'string') return s;
  const t = s.normalize('NFC');
  const r = t.replace(/\s*escolha\s+uma\s+op[cç][aã]o\s*:?\s*$/i, '').trimEnd();
  return r.length === t.length ? s : r;
}

// Mesma limpeza no texto da última alternativa (o rodapé costuma colar nela).
export function limparAlternativas(o) {
  if (!Array.isArray(o) || o.length === 0) return o;
  const i = o.length - 1;
  return o.map((a, k) => (k === i && a && typeof a.t === 'string' ? { ...a, t: limparEnunciado(a.t) } : a));
}

// Número lido: ignora só formatação (caixa, espaços, vírgula/ponto decimal, pontuação nas pontas).
export function normNumeroLido(s) {
  return String(s ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/^[([{"'<>]+/, '')
    .replace(/[)\]}"';:<>.]+$/, '');
}

// Dica verde (visto ao lado da alternativa do aluno) nunca vale mais que confiança "media".
export function limitarConfianca(x) {
  if (/^\s*dica verde/i.test(String(x?.g_evidencia ?? '')) && x.g_confianca === 'alta') return { ...x, g_confianca: 'media' };
  return x;
}

// Só os números (ordenados) de uma lista de "numeros_lidos": ignora unidades soltas e formatação.
export function tokensNumericos(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.flatMap((v) => normNumeroLido(v).match(/\d+(?:\.\d+)?/g) ?? []).sort();
}
