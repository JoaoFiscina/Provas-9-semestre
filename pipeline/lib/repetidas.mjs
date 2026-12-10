import { createHash } from 'node:crypto';
import { norm, trigramas, jaccard, assinatura } from './normaliza.mjs';

const LIM_REPETIDA = 0.92;
const LIM_CINZA = 0.75;

const altsNorm = (q) => (q.o ?? []).map((a) => norm(a.t)).sort();
const textoComparacao = (q) => [norm(q.s), ...altsNorm(q)].join(' ');
const sig = (textos) => {
  const r = assinatura(textos.join(' '));
  return {
    numeros: r.numeros.map((n) => n.replace(',', '.')).sort(),
    negacoes: r.negacoes.sort(),
  };
};
const sigStem = (q) => sig([q.s]);
const sigAlts = (q) => sig((q.o ?? []).map((a) => a.t));
const igual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const gabarito = (q) => {
  const l = q.g_letra ?? q.g;
  if (typeof l !== 'string' || !l) return null;
  const alt = (q.o ?? []).find((a) => String(a.l).toLowerCase() === l.toLowerCase());
  return alt ? norm(alt.t) : null;
};

export function classificarPar(qa, qb) {
  const sim = jaccard(trigramas(textoComparacao(qa)), trigramas(textoComparacao(qb)));
  if (sim < LIM_CINZA) return { tipo: 'nova', sim };
  const falhas = [];
  if (!igual(altsNorm(qa), altsNorm(qb))) falhas.push('alternativas diferentes');
  const [ea, eb, aa, ab] = [sigStem(qa), sigStem(qb), sigAlts(qa), sigAlts(qb)];
  if (!igual(ea.numeros, eb.numeros) || !igual(aa.numeros, ab.numeros)) falhas.push('números diferentes');
  if (!igual(ea.negacoes, eb.negacoes) || !igual(aa.negacoes, ab.negacoes)) falhas.push('negações diferentes');
  const ga = gabarito(qa), gb = gabarito(qb);
  if (ga !== null && gb !== null && ga !== gb) falhas.push('gabarito diferente');
  if (sim >= LIM_REPETIDA && falhas.length === 0) return { tipo: 'repetida', sim };
  const motivo = sim >= LIM_REPETIDA ? falhas.join('; ') : 'similaridade intermediária';
  return { tipo: 'cinza', sim, motivo };
}

export const gerarDup = (materiaId, q) =>
  'g_' + createHash('sha256').update(materiaId + ':' + norm(q.s)).digest('hex').slice(0, 8);

const cmpId = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });

export function agrupar(novas, existentes, materiaId) {
  const nos = [
    ...existentes.map((q) => ({ q, existente: true })),
    ...novas.map((q) => ({ q, existente: false })),
  ];
  const cinzas = [];
  const arestas = [];
  for (let i = 0; i < nos.length; i++) {
    for (let j = i + 1; j < nos.length; j++) {
      if (nos[i].existente && nos[j].existente) continue;
      const r = classificarPar(nos[i].q, nos[j].q);
      if (r.tipo === 'repetida') arestas.push([i, j, r.sim]);
      else if (r.tipo === 'cinza') cinzas.push({ a: nos[i].q.id, b: nos[j].q.id, sim: r.sim, motivo: r.motivo });
    }
  }
  // Nova que liga existentes de dups diferentes: não funde, não atribui nada.
  const dupsVizinhos = new Map();
  for (const [i, j] of arestas) {
    for (const [n, e] of [[i, j], [j, i]]) {
      if (!nos[n].existente && nos[e].existente && nos[e].q.dup) {
        if (!dupsVizinhos.has(n)) dupsVizinhos.set(n, new Set());
        dupsVizinhos.get(n).add(nos[e].q.dup);
      }
    }
  }
  const bloqueadas = new Set([...dupsVizinhos].filter(([, d]) => d.size > 1).map(([n]) => n));
  const pai = nos.map((_, i) => i);
  const raiz = (i) => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
  for (const [i, j, sim] of arestas) {
    if (bloqueadas.has(i) || bloqueadas.has(j)) {
      cinzas.push({ a: nos[i].q.id, b: nos[j].q.id, sim, motivo: 'liga grupos diferentes' });
      continue;
    }
    const a = raiz(i), b = raiz(j);
    if (a !== b) pai[Math.max(a, b)] = Math.min(a, b);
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
    const dups = new Set(membros.filter((m) => m.q.dup).map((m) => m.q.dup));
    if (dups.size > 1) {
      // caminho indireto liga grupos diferentes: não atribui nada
      const ids = membros.filter((m) => !m.existente).map((m) => m.q.id);
      for (const id of ids) cinzas.push({ a: id, b: id, sim: 1, motivo: 'liga grupos diferentes' });
      continue;
    }
    let dup = [...dups][0];
    if (!dup) {
      const ordenados = [...membros].sort((x, y) =>
        (x.existente === y.existente ? 0 : x.existente ? -1 : 1) || cmpId(x.q.id, y.q.id));
      dup = gerarDup(materiaId, ordenados[0].q);
    }
    for (const m of membros) if (!m.q.dup) atribuicoes.push({ id: m.q.id, dup });
  }
  atribuicoes.sort((x, y) => cmpId(x.id, y.id));
  return { atribuicoes, cinzas };
}
