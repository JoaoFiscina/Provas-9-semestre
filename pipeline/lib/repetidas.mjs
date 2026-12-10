import { createHash } from 'node:crypto';
import { norm, trigramas, jaccard, assinatura } from './normaliza.mjs';

const LIM_REPETIDA = 0.92;
const LIM_CINZA = 0.75;

const altsNorm = (q) => (q.o ?? []).map((a) => norm(a.t)).sort();
const textoComparacao = (q) => [norm(q.s), ...altsNorm(q)].join(' ');
const numeros = (q) =>
  assinatura(textoCompleto(q)).numeros.map((n) => n.replace(',', '.')).sort();
const negacoes = (q) => assinatura(textoCompleto(q)).negacoes.sort();
const textoCompleto = (q) => [q.s, ...(q.o ?? []).map((a) => a.t)].join(' ');
const igual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export function classificarPar(qa, qb) {
  const sim = jaccard(trigramas(textoComparacao(qa)), trigramas(textoComparacao(qb)));
  if (sim < LIM_CINZA) return { tipo: 'nova', sim };
  const falhas = [];
  if (!igual(altsNorm(qa), altsNorm(qb))) falhas.push('alternativas diferentes');
  if (!igual(numeros(qa), numeros(qb))) falhas.push('números diferentes');
  if (!igual(negacoes(qa), negacoes(qb))) falhas.push('negações diferentes');
  if (sim >= LIM_REPETIDA && falhas.length === 0) return { tipo: 'repetida', sim };
  const motivo = sim >= LIM_REPETIDA ? falhas.join('; ') : 'similaridade intermediária';
  return { tipo: 'cinza', sim, motivo };
}

export const gerarDup = (materiaId, q) =>
  'g_' + createHash('sha256').update(materiaId + ':' + norm(q.s)).digest('hex').slice(0, 8);

export function agrupar(novas, existentes, materiaId) {
  // Nós: existentes (ordem dada = mais antigos primeiro) depois novas.
  const nos = [
    ...existentes.map((q) => ({ q, existente: true })),
    ...novas.map((q) => ({ q, existente: false })),
  ];
  const pai = nos.map((_, i) => i);
  const raiz = (i) => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
  const cinzas = [];
  for (let i = 0; i < nos.length; i++) {
    for (let j = i + 1; j < nos.length; j++) {
      if (nos[i].existente && nos[j].existente) continue;
      const r = classificarPar(nos[i].q, nos[j].q);
      if (r.tipo === 'repetida') {
        const a = raiz(i), b = raiz(j);
        if (a !== b) pai[Math.max(a, b)] = Math.min(a, b);
      } else if (r.tipo === 'cinza') {
        cinzas.push({ a: nos[i].q.id, b: nos[j].q.id, sim: r.sim });
      }
    }
  }
  const comps = new Map();
  nos.forEach((n, i) => {
    const r = raiz(i);
    if (!comps.has(r)) comps.set(r, []);
    comps.get(r).push(n);
  });
  const atribuicoes = [];
  for (const membros of comps.values()) {
    if (membros.length < 2) continue;
    const comDup = membros.find((m) => m.existente && m.q.dup);
    const dup = comDup ? comDup.q.dup : gerarDup(materiaId, membros[0].q);
    for (const m of membros) {
      if (m.q.dup) continue; // nunca troca dup já atribuído
      atribuicoes.push({ id: m.q.id, dup });
    }
  }
  return { atribuicoes, cinzas };
}
