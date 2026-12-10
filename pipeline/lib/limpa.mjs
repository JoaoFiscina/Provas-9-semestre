// Normalizações pequenas e testadas de campos devolvidos pelo Gemini.

// Letra de gabarito: maiúscula, uma só letra A-E, sem pontuação; qualquer outra coisa vira null.
export function normLetra(v) {
  if (v == null) return null;
  const t = String(v).trim().replace(/[^A-Za-z]/g, '').toUpperCase();
  return /^[A-E]$/.test(t) ? t : null;
}

// Remove "Escolha uma opção:" (texto de interface do Moodle) do FIM do enunciado.
export function limparEnunciado(s) {
  if (typeof s !== 'string') return s;
  return s.replace(/\s*escolha\s+uma\s+op[cç][aã]o\s*:?\s*$/i, '').trimEnd();
}
