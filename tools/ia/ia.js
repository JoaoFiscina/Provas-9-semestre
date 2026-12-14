'use strict';
/* Skill bq-ia: lote | comparar | validar | mesclar. Veja docs/skill-ia-questoes-plano.md.
   O agente nunca grava no repositório: só este script grava (comando mesclar). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { gk } = require('../../js/nucleo.js');
const RAIZ = path.join(__dirname, '..', '..');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ler = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const gravar = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n');
const hash = q => crypto.createHash('sha1').update(q.s + '|' + q.o.map(o => o.l + o.t).join('|')).digest('hex').slice(0, 10);

function provas(raiz = RAIZ) {
  const base = path.join(raiz, 'dados', 'provas');
  const out = [];
  const andar = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) andar(p); else if (e.name.endsWith('.json')) out.push(p); } };
  andar(base);
  return out.map(arq => ({ arq, j: ler(arq) }));
}

function lote(a) {
  const ps = provas(a.raiz).filter(p => (!a.semestre || p.j.semestre === a.semestre) && (!a.prova || p.j.id.startsWith(a.prova)));
  const vistos = new Set();
  const qs = [];
  for (const p of ps) for (const q of p.j.questoes) {
    if (q.ia && !a.refazer) continue;
    const k = gk(q);
    if (vistos.has(k)) continue;
    vistos.add(k);
    qs.push(q);
  }
  const tam = +a.tam || 7;
  const saida = a.saida;
  fs.mkdirSync(saida, { recursive: true });
  const plano = [];
  for (let i = 0; i * tam < qs.length; i++) {
    const nome = 'lote-' + String(i + 1).padStart(2, '0');
    const d = path.join(saida, nome);
    fs.mkdirSync(d, { recursive: true });
    const fatia = qs.slice(i * tam, (i + 1) * tam);
    const base = q => ({ id: q.id, s: q.s, o: q.o, ...(q.img ? { img: q.img, imgd: q.imgd } : {}) });
    gravar(path.join(d, 'cega.json'), fatia.map(base));
    gravar(path.join(d, 'gab.json'), fatia.map(q => ({ ...base(q), g: q.g || '', ...(q.c ? { c: q.c } : {}), ...(q.k ? { k: q.k } : {}), ...(q.gt ? { gt: q.gt } : {}), tm: q.tm || '', a: q.a || '' })));
    plano.push({ lote: nome, ids: fatia.map(q => q.id) });
  }
  gravar(path.join(saida, 'plano.json'), plano);
  return { questoes: qs.length, lotes: plano.length };
}

const lotes = dir => fs.readdirSync(dir).filter(n => /^lote-\d+$/.test(n)).sort().map(n => path.join(dir, n));

function comparar(a) {
  const res = [];
  for (const d of lotes(a.dir)) {
    const f = path.join(d, 'resolucao.json');
    if (!fs.existsSync(f)) continue;
    const gab = Object.fromEntries(ler(path.join(d, 'gab.json')).map(q => [q.id, q]));
    for (const r of ler(f)) {
      const q = gab[r.id]; if (!q) continue;
      const resp = String(r.resp || '').toLowerCase();
      res.push({ id: r.id, g: q.g, resp, status: !q.g ? 'sem-g' : resp === 'falta' ? 'falta' : resp === q.g ? 'ok' : 'DIVERGE', raciocinio: r.raciocinio || '' });
    }
  }
  gravar(path.join(a.dir, 'comparacao.json'), res);
  const c = {}; res.forEach(r => c[r.status] = (c[r.status] || 0) + 1);
  return c;
}

const NUM = /\d+(?:[.,]\d+)?\s?(?:mg|mcg|µg|ml|mL|%|mmHg|mmol|g\/dL|bpm|dias?|semanas?|meses|anos|horas?|h\b|min)/gi;

function validarEntrada(e, q) {
  const erros = [], sinais = [];
  const ia = e.ia;
  if (!ia || typeof ia !== 'object') return { erros: ['sem ia'], sinais };
  const letras = q.o.map(o => o.l).sort().join('');
  if (typeof ia.r !== 'string' || ia.r.length < 40 || ia.r.length > 1200) erros.push('r fora de 40–1200 caracteres');
  if (!ia.a || Object.keys(ia.a).sort().join('') !== letras) erros.push('letras de a não batem com as alternativas');
  else {
    const oks = Object.entries(ia.a).filter(([, v]) => v && v.ok === true).map(([l]) => l);
    for (const [l, v] of Object.entries(ia.a)) {
      if (!v || typeof v.ok !== 'boolean') erros.push(`a.${l}.ok não é booleano`);
      if (!v || typeof v.t !== 'string' || v.t.length < 15 || v.t.length > 1200) erros.push(`a.${l}.t fora de 15–1200 caracteres`);
    }
    if (oks.length !== 1) erros.push('precisa de exatamente uma alternativa ok:true');
    else if (q.g && oks[0] !== q.g && !e.contesta) erros.push(`ok:true é ${oks[0]} mas g é ${q.g} (sem CONTESTA)`);
  }
  if (ia.p != null && (typeof ia.p !== 'string' || ia.p.length > 400)) erros.push('p inválido');
  if (ia.f != null && (!Array.isArray(ia.f) || ia.f.length > 4 || ia.f.some(x => typeof x !== 'string' || x.length > 200 || /https?:|www\./i.test(x)))) erros.push('f inválido (lista de até 4, sem URL)');
  if (e.contesta && (typeof e.contesta !== 'string' || e.contesta.length < 20)) erros.push('contesta vazio');
  const texto = [ia.r, ia.p, ...Object.values(ia.a || {}).map(v => v && v.t)].filter(Boolean).join(' ');
  for (const m of texto.match(NUM) || []) sinais.push(m);
  if (ia.f && ia.f.some(x => /\b(19|20)\d{2}\b/.test(x))) sinais.push('ano em fonte');
  return { erros, sinais: [...new Set(sinais)] };
}

function validar(a) {
  const rel = [];
  for (const d of lotes(a.dir)) {
    const f = path.join(d, 'ia.json');
    if (!fs.existsSync(f)) continue;
    const gab = Object.fromEntries(ler(path.join(d, 'gab.json')).map(q => [q.id, q]));
    const crit = fs.existsSync(path.join(d, 'critica.json')) ? Object.fromEntries(ler(path.join(d, 'critica.json')).map(c => [c.id, c.falhas || []])) : {};
    for (const e of ler(f)) {
      const q = gab[e.id];
      if (!q) { rel.push({ id: e.id, erros: ['id fora do lote'], sinais: [] }); continue; }
      const v = validarEntrada(e, q);
      rel.push({ id: e.id, ...v, contesta: !!e.contesta, critica: crit[e.id] || [] });
    }
  }
  gravar(path.join(a.dir, 'validacao.json'), rel);
  return { total: rel.length, comErro: rel.filter(r => r.erros.length).length, comSinal: rel.filter(r => r.sinais.length).length, contesta: rel.filter(r => r.contesta).length, criticaGrave: rel.filter(r => r.critica.some(x => x.gravidade === 'grave')).length };
}

function mesclar(a) {
  const val = Object.fromEntries(ler(path.join(a.dir, 'validacao.json')).map(r => [r.id, r]));
  const comp = fs.existsSync(path.join(a.dir, 'comparacao.json')) ? Object.fromEntries(ler(path.join(a.dir, 'comparacao.json')).map(r => [r.id, r])) : {};
  const dec = fs.existsSync(path.join(a.dir, 'decisoes.json')) ? ler(path.join(a.dir, 'decisoes.json')) : {};
  const novos = {}; const retidos = [];
  for (const d of lotes(a.dir)) {
    const f = path.join(d, 'ia.json'); if (!fs.existsSync(f)) continue;
    for (const e of ler(f)) {
      const v = val[e.id]; if (!v) continue;
      const diverge = comp[e.id] && comp[e.id].status === 'DIVERGE';
      const grave = v.critica.some(x => x.gravidade === 'grave' || (a.rigido && x.gravidade === 'media'));
      const liberado = dec[e.id] && dec[e.id].liberar === true;
      if (v.erros.length) { retidos.push({ id: e.id, motivo: 'erro de validação' }); continue; }
      if ((diverge || grave || (a.sinais && v.sinais.length)) && !liberado) { retidos.push({ id: e.id, motivo: diverge ? 'divergência' : grave ? 'crítica grave' : 'números/anos a conferir' }); continue; }
      const ia = { ...e.ia };
      const alerta = (dec[e.id] && dec[e.id].alerta) || e.contesta;
      if (alerta) ia.alerta = alerta;
      ia.meta = { modelo: a.modelo || 'sonnet', data: new Date().toISOString().slice(0, 10), h: null };
      novos[e.id] = ia;
    }
  }
  let gravadas = 0;
  const ps = provas(a.raiz);
  const todas = ps.flatMap(p => p.j.questoes);
  const porGrupo = {};
  todas.forEach(q => (porGrupo[gk(q)] = porGrupo[gk(q)] || []).push(q));
  for (const [id, ia] of Object.entries(novos)) {
    const base = todas.find(q => q.id === id);
    if (!base) continue;
    for (const q of porGrupo[gk(base)]) {
      if (q.ia && !a.refazer) continue;
      let alvo = ia;
      if (q !== base) {
        // letras das cópias podem estar embaralhadas: mapear por texto da alternativa
        const mapa = {}; let ok = true;
        for (const o of base.o) { const m = q.o.find(x => norm(x.t) === norm(o.t)); if (!m) { ok = false; break; } mapa[o.l] = m.l; }
        if (!ok) { retidos.push({ id: q.id, motivo: 'cópia com alternativas diferentes' }); continue; }
        alvo = { ...ia, a: Object.fromEntries(Object.entries(ia.a).map(([l, v]) => [mapa[l], v])) };
      }
      q.ia = { ...alvo, meta: { ...alvo.meta, h: hash(q) } };
      gravadas++;
    }
  }
  if (!a.simular) for (const p of ps) gravar(p.arq, p.j);
  return { gravadas, retidos };
}

function args(av) {
  const o = { _: av[0] };
  for (let i = 1; i < av.length; i++) {
    if (!av[i].startsWith('--')) continue;
    const k = av[i].slice(2);
    if (av[i + 1] === undefined || av[i + 1].startsWith('--')) o[k] = true; else o[k] = av[++i];
  }
  return o;
}

module.exports = { lote, comparar, validar, validarEntrada, mesclar, hash };
if (require.main === module) {
  const a = args(process.argv.slice(2));
  const f = { lote, comparar, validar, mesclar }[a._];
  if (!f) { console.error('uso: node tools/ia/ia.js lote|comparar|validar|mesclar --dir <pasta> [--semestre s10] [--prova id] [--saida pasta]'); process.exit(2); }
  console.log(JSON.stringify(f(a), null, 2));
}
