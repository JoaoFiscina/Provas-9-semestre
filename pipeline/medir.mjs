#!/usr/bin/env node
// Mede a extração do pipeline (consolidado.json) contra os dados verificados (questoes.json).
// Casamento por similaridade do enunciado normalizado (não por posição).
// falsos_repetidos = extraídas que duplicam uma esperada já casada com outra extraída (duplicata que sobrou);
// nao_encontradas = esperadas sem nenhuma extraída; extras = todas as extraídas sem par.
// Todos os percentuais usam as ESPERADAS como denominador; *_sobre_encontradas usa só as casadas.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { norm, trigramas, jaccard } from './lib/normaliza.mjs';

const SIM_MIN = 0.4;
const pct = (a, b) => (b === 0 ? 0 : Math.round((a / b) * 1000) / 10);
const alts = (x) => (Array.isArray(x.o) ? x.o : []);
const mapaAlt = (x) => new Map(alts(x).map((a) => [String(a.l ?? '').toLowerCase(), norm(a.t)]));
const textoTotal = (x) => [x.s ?? '', ...alts(x).map((a) => a.t ?? '')].join(' ');

function altsIguais(e, x) {
  const me = mapaAlt(e);
  const mx = mapaAlt(x);
  if (me.size !== mx.size) return false;
  for (const [l, t] of me) if (mx.get(l) !== t) return false;
  return true;
}

export function medir(consolidadoPath, questoesJsonPath, provaNumero) {
  const ext = JSON.parse(readFileSync(consolidadoPath, 'utf8'));
  const esp = JSON.parse(readFileSync(questoesJsonPath, 'utf8')).filter((q) => q.p === provaNumero);
  const te = esp.map((e) => ({ s: trigramas(e.s), t: trigramas(textoTotal(e)) }));
  const tx = ext.map((x) => ({ s: trigramas(x.s), t: trigramas(textoTotal(x)) }));
  const cand = [];
  ext.forEach((_, i) => esp.forEach((_, j) => {
    const sim = jaccard(tx[i].s, te[j].s);
    if (sim >= SIM_MIN) cand.push({ i, j, sim, simT: jaccard(tx[i].t, te[j].t) });
  }));
  cand.sort((a, b) => b.sim - a.sim || b.simT - a.simT);
  const usadoX = new Set();
  const usadoE = new Set();
  const pares = [];
  for (const c of cand) {
    if (usadoX.has(c.i) || usadoE.has(c.j)) continue;
    usadoX.add(c.i); usadoE.add(c.j);
    pares.push({ x: ext[c.i], e: esp[c.j] });
  }
  const divergencias = [];
  let enun = 0, altOk = 0, gabOk = 0, numOk = 0, gabNull = 0;
  for (const { x, e } of pares) {
    const n = e.n;
    if (norm(x.s) === norm(e.s)) enun++; else divergencias.push({ n, campo: 'enunciado', esperado: e.s, obtido: x.s });
    if (altsIguais(e, x)) altOk++; else divergencias.push({ n, campo: 'alternativas', esperado: alts(e), obtido: alts(x) });
    const g = x.g_letra ?? null;
    if (g == null) gabNull++;
    if ((g ?? null) === (e.g ?? null) || (g != null && e.g != null && String(g).toLowerCase() === String(e.g).toLowerCase())) gabOk++;
    else divergencias.push({ n, campo: 'gabarito', esperado: e.g ?? null, obtido: g });
    const num = x.n ?? x.seq;
    if (num === e.n) numOk++; else divergencias.push({ n, campo: 'numeracao', esperado: e.n, obtido: num ?? null });
  }
  const ausentes = esp.filter((_, j) => !usadoE.has(j));
  for (const e of ausentes) divergencias.push({ n: e.n, campo: 'ausente', esperado: e.s.slice(0, 80), obtido: null });
  const extras = ext.filter((_, i) => !usadoX.has(i));
  const duplicadas = ext.filter((_, i) => !usadoX.has(i) && cand.some((c) => c.i === i && usadoE.has(c.j))).length;
  for (const x of extras) divergencias.push({ n: x.n ?? x.seq ?? null, campo: 'extra', esperado: null, obtido: String(x.s ?? '').slice(0, 80) });
  return {
    extraidas: ext.length,
    esperadas: esp.length,
    casadas: pares.length,
    enunciado_exato_pct: pct(enun, esp.length),
    alternativas_exatas_pct: pct(altOk, esp.length),
    gabarito_certo_pct: pct(gabOk, esp.length),
    gabarito_certo_pct_sobre_encontradas: pct(gabOk, pares.length),
    gabarito_null: gabNull,
    numeracao_ok_pct: pct(numOk, esp.length),
    numeracao_ok_pct_sobre_encontradas: pct(numOk, pares.length),
    divergencias,
    falsos_repetidos: duplicadas,
    nao_encontradas: ausentes.length,
    extras: extras.length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cons, quest, num] = process.argv.slice(2);
  if (!cons || !quest || !num) { console.error('uso: node pipeline/medir.mjs <consolidado.json> <questoes.json> <prova_numero>'); process.exit(2); }
  const { divergencias, ...r } = medir(cons, quest, Number(num));
  console.table(r);
  console.log(`divergencias: ${divergencias.length}`);
  for (const d of divergencias) {
    const f = (v) => (typeof v === 'string' ? v.slice(0, 70) : JSON.stringify(v)?.slice(0, 70));
    console.log(`  Q${d.n} ${d.campo}: esperado=${f(d.esperado)} obtido=${f(d.obtido)}`);
  }
}
