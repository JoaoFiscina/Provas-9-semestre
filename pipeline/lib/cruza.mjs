import { norm, trigramas, jaccard, distEdicao, assinatura } from './normaliza.mjs';

const LIMITE_RUIDO = 0.02;
const JANELA = 2;
const SIM_MIN = 0.5;

const alts = (x) => (Array.isArray(x.o) ? x.o : []);
const textoTotal = (x) => [x.s ?? '', ...alts(x).map((a) => a.t ?? '')].join(' ');
const normTotal = (x) => norm(textoTotal(x));

function razao(a, b) {
  const len = Math.max(a.length, b.length);
  return len === 0 ? 0 : distEdicao(a, b) / len;
}

export function juntarCortes(questoes) {
  const out = [];
  for (let i = 0; i < questoes.length; i++) {
    const x = questoes[i];
    const prox = questoes[i + 1];
    if (x.corte === 'continua' && prox && prox.corte === 'anterior') {
      out.push({
        ...x,
        s: [x.s, prox.s].filter((t) => t && String(t).trim()).join(' '),
        o: [...alts(x), ...alts(prox)],
        tem_figura: Boolean(x.tem_figura || prox.tem_figura),
        g_letra: x.g_letra ?? prox.g_letra ?? null,
        g_evidencia: x.g_evidencia ?? prox.g_evidencia ?? null,
        g_confianca: x.g_confianca ?? prox.g_confianca ?? null,
        corte: 'completo',
      });
      i++;
    } else {
      out.push(x);
    }
  }
  return out;
}

export function deduplicarSobreposicao(questoes) {
  const out = [];
  for (const x of questoes) {
    const ant = out[out.length - 1];
    if (ant && ant.pag === x.pag && razao(normTotal(ant), normTotal(x)) <= LIMITE_RUIDO) {
      const melhor = alts(x).length > alts(ant).length ||
        (alts(x).length === alts(ant).length && textoTotal(x).length > textoTotal(ant).length);
      if (melhor) out[out.length - 1] = x;
    } else {
      out.push(x);
    }
  }
  return out;
}

// seq sempre 1..N sem buracos; o número impresso (n) só é aproveitado quando já coincide com isso.
export function numerar(questoes) {
  const ns = questoes.map((x) => x.n);
  const usaN = ns.every((n, i) => Number.isInteger(n) && (i === 0 ? n === 1 : n === ns[i - 1] + 1));
  return questoes.map((x, i) => ({ ...x, seq: usaN ? x.n : i + 1 }));
}

function sims(a, b) {
  return jaccard(trigramas(a.s ?? ''), trigramas(b.s ?? ''));
}

function parear(A, B) {
  if (A.length === B.length) return A.map((a, i) => ({ a, b: B[i] }));
  const pares = [];
  let j = 0;
  for (const a of A) {
    let melhor = -1;
    let melhorSim = SIM_MIN;
    for (let k = j; k < Math.min(B.length, j + JANELA + 1); k++) {
      const s = sims(a, B[k]);
      if (s >= melhorSim) { melhorSim = s; melhor = k; }
    }
    if (melhor < 0) {
      pares.push({ a, b: null });
    } else {
      for (let k = j; k < melhor; k++) pares.push({ a: null, b: B[k] });
      pares.push({ a, b: B[melhor] });
      j = melhor + 1;
    }
  }
  for (let k = j; k < B.length; k++) pares.push({ a: null, b: B[k] });
  return pares;
}

function comparar(a, b) {
  const pag = a.pag;
  const div = [];
  const push = (tipo, detalhe) => div.push({ pag, tipo, detalhe });
  const ga = a.g_letra ?? null;
  const gb = b.g_letra ?? null;
  if (ga !== gb) push('gabarito', `A=${ga} B=${gb}`);
  if (alts(a).length !== alts(b).length) push('n_alternativas', `A=${alts(a).length} B=${alts(b).length}`);
  if (Boolean(a.tem_figura) !== Boolean(b.tem_figura)) push('figura', `A=${Boolean(a.tem_figura)} B=${Boolean(b.tem_figura)}`);
  const sa = assinatura(textoTotal(a));
  const sb = assinatura(textoTotal(b));
  if (sa.numeros.join('|') !== sb.numeros.join('|')) push('numeros', `A=[${sa.numeros}] B=[${sb.numeros}]`);
  if (sa.negacoes.join('|') !== sb.negacoes.join('|')) push('negacao', `A=[${sa.negacoes}] B=[${sb.negacoes}]`);
  if (div.length === 0) {
    const r = razao(normTotal(a), normTotal(b));
    if (r > LIMITE_RUIDO) push('texto', `distância ${(r * 100).toFixed(1)}%`);
  }
  return div;
}

export function cruzar(A, B) {
  const consolidado = [];
  const divergencias = [];
  for (const { a, b } of parear(A, B)) {
    if (a && b) {
      divergencias.push(...comparar(a, b));
      consolidado.push(a);
    } else if (a) {
      divergencias.push({ pag: a.pag, tipo: 'texto', detalhe: 'sem par' });
      consolidado.push(a);
    } else {
      divergencias.push({ pag: b.pag, tipo: 'texto', detalhe: 'sem par' });
      consolidado.push(b);
    }
  }
  return { consolidado, divergencias };
}
