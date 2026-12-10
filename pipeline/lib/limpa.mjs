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

const STOP = new Set(['de', 'da', 'do', 'e', 'a', 'o', 'com', 'em', 'por', 'para', 'ou', 'no', 'na', 'ao', 'as', 'os']);

// Cada item de "numeros_lidos" vira tokens {num, sinal, unidade}: sinal/comparador opcional (< > ≤ ≥ -),
// número (',' vira '.') e unidade opcional (a palavra/símbolo logo depois, minúscula, sem espaços; "%" vale).
export function lerNumeros(lista) {
  if (!Array.isArray(lista)) return [];
  const out = [];
  for (const item of lista) {
    const t = String(item ?? '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/(\d)\s*x\s*(\d)/g, '$1 $2')
      .replace(/mm\s*hg/g, 'mmhg')
      .replace(/>\s*=|=\s*>/g, '≥')
      .replace(/<\s*=|=\s*</g, '≤')
      .replace(/=/g, '');
    const re = /(?<![\w.])([<>≤≥]\s*|-)?(\d+(?:\.\d+)?)(?:\s*([a-z%°µ]+(?:\/[a-z]+)?))?/g;
    for (const m of t.matchAll(re)) {
      const unidade = m[3] && !STOP.has(m[3]) ? m[3] : null;
      out.push({ num: m[2], sinal: (m[1] ?? '').replace(/\s+/g, '') || null, unidade });
    }
  }
  return out;
}

const mostra = (t) => `${t.sinal ?? ''}${t.num}${t.unidade ?? ''}`;

// Compara duas listas de numeros_lidos. null = sem divergência; senão {a, b} com os tokens que diferem.
// Números e sinais/comparadores: exatos (multiconjunto). Unidade: só diverge se presente nos DOIS lados para o mesmo número e diferente.
export function compararNumerosLidos(la, lb) {
  const A = lerNumeros(la);
  const B = lerNumeros(lb);
  const grupos = new Map();
  for (const t of A) (grupos.get(t.num) ?? grupos.set(t.num, { a: [], b: [] }).get(t.num)).a.push(t);
  for (const t of B) (grupos.get(t.num) ?? grupos.set(t.num, { a: [], b: [] }).get(t.num)).b.push(t);
  const da = [];
  const db = [];
  for (const { a, b } of grupos.values()) {
    const sa = a.map((t) => t.sinal ?? '').sort().join('|');
    const sb = b.map((t) => t.sinal ?? '').sort().join('|');
    const ua = a.map((t) => t.unidade).filter(Boolean).sort().join('|');
    const ub = b.map((t) => t.unidade).filter(Boolean).sort().join('|');
    const difere = a.length !== b.length || sa !== sb || (ua && ub && ua !== ub);
    if (difere) { da.push(...a); db.push(...b); }
  }
  return da.length === 0 && db.length === 0 ? null : { a: da.map(mostra), b: db.map(mostra) };
}
