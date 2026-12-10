export function norm(s) {
  return String(s ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function trigramas(s) {
  const w = norm(s).split(' ').filter(Boolean);
  if (w.length === 0) return new Set();
  if (w.length < 3) return new Set([w.join(' ')]);
  const out = new Set();
  for (let i = 0; i + 3 <= w.length; i++) out.add(w.slice(i, i + 3).join(' '));
  return out;
}

export function jaccard(a, b) {
  if (a.size === 0 && b.size === 0) return 1;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export function distEdicao(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

export function assinatura(s) {
  const texto = String(s ?? '');
  const numeros = texto.toLowerCase().match(/\d+(?:[.,]\d+)?/g) ?? [];
  const negacoes = norm(texto).match(/\b(?:nao|nunca|exceto|incorretas?|incorretos?|falsas?|falsos?|errad[ao]s?)\b/g) ?? [];
  return { numeros, negacoes };
}
