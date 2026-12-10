import { norm, trigramas, jaccard, distEdicao, assinatura } from './normaliza.mjs';
import { normLetra, normNumeroLido } from './limpa.mjs';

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

function mesmaQuestao(a, b) {
  if (a.pag !== b.pag) return { mesma: false, ambigua: false };
  const dist = razao(normTotal(a), normTotal(b));
  if (dist > LIMITE_RUIDO) return { mesma: false, ambigua: false };
  const sa = assinatura(textoTotal(a));
  const sb = assinatura(textoTotal(b));
  const difs = [];
  if (sa.numeros.join('|') !== sb.numeros.join('|')) difs.push({ tipo: 'numeros', detalhe: `A=[${sa.numeros}] B=[${sb.numeros}]` });
  if (sa.negacoes.join('|') !== sb.negacoes.join('|')) difs.push({ tipo: 'negacao', detalhe: `A=[${sa.negacoes}] B=[${sb.negacoes}]` });
  if (normLetra(a.g_letra) !== normLetra(b.g_letra)) difs.push({ tipo: 'gabarito', detalhe: `A=${normLetra(a.g_letra)} B=${normLetra(b.g_letra)}` });
  const nDif = !(a.n == null || b.n == null || a.n === b.n);
  const igual = difs.length === 0 && !nDif;
  // Mesma página lida em lotes diferentes (sobreposição): é a mesma questão lida duas vezes;
  // leituras diferentes viram divergência em vez de questão duplicada.
  const entreLotes = a.lote != null && b.lote != null && a.lote !== b.lote;
  if (entreLotes && !nDif) return { mesma: true, ambigua: false, difs, dist, entreLotes };
  return { mesma: igual, ambigua: !igual, difs, dist };
}

export function deduplicarSobreposicaoComAvisos(questoes) {
  const out = [];
  const avisos = [];
  const absorvidos = []; // por índice de out: lotes já fundidos nele (1:1 entre lotes)
  for (const x of questoes) {
    let dup = -1;
    let melhor = null;
    let ambigua = false;
    for (let k = 0; k < out.length; k++) {
      const r = mesmaQuestao(out[k], x);
      if (r.mesma) {
        if (r.entreLotes && absorvidos[k].has(x.lote)) continue;
        if (!melhor || r.dist < melhor.dist) { melhor = r; dup = k; }
      } else if (r.ambigua) ambigua = true;
    }
    if (dup >= 0) {
      for (const d of melhor.difs ?? []) avisos.push({ pag: x.pag, tipo: d.tipo, detalhe: `leitura diferente na sobreposicao: ${d.detalhe}` });
      if (x.lote != null) absorvidos[dup].add(x.lote);
      const ant = out[dup];
      const maior = alts(x).length > alts(ant).length ||
        (alts(x).length === alts(ant).length && textoTotal(x).length > textoTotal(ant).length);
      if (maior) out[dup] = x;
    } else {
      if (ambigua) avisos.push({ pag: x.pag, detalhe: 'sobreposicao ambigua' });
      out.push(x);
      absorvidos.push(new Set(x.lote != null ? [x.lote] : []));
    }
  }
  return { questoes: out, avisos };
}

export function deduplicarSobreposicao(questoes) {
  return deduplicarSobreposicaoComAvisos(questoes).questoes;
}

// seq sempre 1..N sem buracos (o n impresso só coincidiria com isso; fica preservado em n).
export function numerar(questoes) {
  return questoes.map((x, i) => ({ ...x, seq: i + 1 }));
}

const SIM_MIN_PAREAR = 0.35;

function sims(a, b) {
  return jaccard(trigramas(textoTotal(a)), trigramas(textoTotal(b)));
}

function parear(A, B) {
  let pares;
  if (A.length === B.length) {
    pares = A.map((a, i) => ({ a, b: B[i] }));
  } else {
    pares = [];
    let j = 0;
    for (const a of A) {
      let melhor = -1;
      let melhorSim = SIM_MIN_PAREAR;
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
    // pareamento forçado: sobras de A e B na mesma página
    for (const p of pares) {
      if (!p.a || p.b) continue;
      const alvo = pares.find((o) => !o.a && o.b && o.b.pag === p.a.pag && !o.usado);
      if (alvo) { p.b = alvo.b; p.forcado = true; alvo.usado = true; }
    }
    pares = pares.filter((p) => !p.usado);
  }
  return pares;
}

function diffPalavras(x, y) {
  const wx = norm(x).split(' ').filter(Boolean);
  const wy = norm(y).split(' ').filter(Boolean);
  let i = 0;
  while (i < wx.length && i < wy.length && wx[i] === wy[i]) i++;
  let j = 0;
  while (j < wx.length - i && j < wy.length - i && wx[wx.length - 1 - j] === wy[wy.length - 1 - j]) j++;
  const cut = (w) => w.slice(i, w.length - j).join(' ').slice(0, 60);
  return `A="${cut(wx)}" B="${cut(wy)}"`;
}

function comparar(a, b) {
  const pag = a.pag;
  const div = [];
  const push = (tipo, detalhe) => div.push({ pag, tipo, detalhe });
  const ga = normLetra(a.g_letra);
  const gb = normLetra(b.g_letra);
  if (ga !== gb) push('gabarito', `A=${ga} B=${gb}`);
  if (alts(a).length !== alts(b).length) push('n_alternativas', `A=${alts(a).length} B=${alts(b).length}`);
  if (Boolean(a.tem_figura) !== Boolean(b.tem_figura)) push('figura', `A=${Boolean(a.tem_figura)} B=${Boolean(b.tem_figura)}`);
  const sa = assinatura(textoTotal(a));
  const sb = assinatura(textoTotal(b));
  if (sa.numeros.join('|') !== sb.numeros.join('|')) push('numeros', `A=[${sa.numeros}] B=[${sb.numeros}]`);
  const nl = (x) => (Array.isArray(x.numeros_lidos) ? x.numeros_lidos.map(normNumeroLido).filter(Boolean) : []);
  const la0 = nl(a);
  const lb0 = nl(b);
  if ([...la0].sort().join('|') !== [...lb0].sort().join('|')) {
    const tira = (xs, ys) => { const r = [...ys]; return xs.filter((v) => { const i = r.indexOf(v); if (i >= 0) { r.splice(i, 1); return false; } return true; }); };
    push('numeros', `numeros_lidos A=[${tira(la0, lb0)}] B=[${tira(lb0, la0)}]`);
  }
  if (sa.negacoes.join('|') !== sb.negacoes.join('|')) push('negacao', `A=[${sa.negacoes}] B=[${sb.negacoes}]`);
  if (div.length === 0) {
    if (norm(a.s) !== norm(b.s)) push('texto', `enunciado ${diffPalavras(a.s, b.s)}`);
    const la = alts(a).map((o) => o.l).join('');
    const lb = alts(b).map((o) => o.l).join('');
    if (la !== lb) push('texto', `letras A=${la} B=${lb}`);
    else {
      for (const oa of alts(a)) {
        const ob = alts(b).find((o) => o.l === oa.l);
        if (ob && norm(oa.t) !== norm(ob.t)) push('texto', `alternativa ${oa.l} ${diffPalavras(oa.t, ob.t)}`);
      }
    }
  }
  return div;
}

export function cruzar(A0, B0) {
  const divergencias = [];
  const vistos = new Set();
  const unico = (pag, tipo, detalhe) => {
    const k = `${pag}|${detalhe}`;
    if (vistos.has(k)) return;
    vistos.add(k);
    divergencias.push({ pag, tipo, detalhe });
  };
  const prep = (L) => {
    const r = deduplicarSobreposicaoComAvisos(juntarCortes(L));
    for (const av of r.avisos) unico(av.pag, av.tipo ?? 'texto', av.detalhe);
    for (const x of r.questoes) {
      if (x.corte === 'continua' || x.corte === 'anterior') unico(x.pag, 'texto', 'corte orfao');
    }
    return r.questoes;
  };
  const A = prep(A0);
  const B = prep(B0);
  const consolidado = [];
  for (const p of parear(A, B)) {
    const { a, b } = p;
    if (a && b) {
      if (p.forcado) divergencias.push({ pag: a.pag, tipo: 'texto', detalhe: 'pareamento forçado' });
      divergencias.push(...comparar(a, b));
      consolidado.push(a);
    } else {
      const x = a ?? b;
      divergencias.push({ pag: x.pag, tipo: 'texto', detalhe: 'sem par' });
      consolidado.push(x);
    }
  }
  return { consolidado, divergencias };
}
