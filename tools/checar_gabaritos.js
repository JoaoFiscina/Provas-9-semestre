/* Checagem do banco em Node, para quem não tem Python. Uso: node tools/checar_gabaritos.js
   Faz o mesmo que checar_gabaritos.py (similaridade aproximada do difflib) e confere também
   ids, letras, imagens, grupos de repetidas, updates.json e APP_VERSION. Sai com código 1 se houver erro. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, "..");
const rd = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
// questões montadas pelo catálogo, igual ao app (BQ.montarQ)
const cat = rd('dados/catalogo.json'), arquivos = {};
for (const s of cat.semestres) for (const m of s.materias) for (const p of m.provas) arquivos[p.arquivo] = rd(p.arquivo);
const d = require('../js/nucleo.js').montarQ(cat, arquivos);
const U = JSON.parse(fs.readFileSync(path.join(root, 'updates.json'), 'utf8'));
const norm = s => (s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Ratcliff/Obershelp (como difflib, sem heurística autojunk)
function matches(a, b) {
  if (!a.length || !b.length) return 0;
  let best = 0, bi = 0, bj = 0; const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) { let diag = 0;
    for (let j = 1; j <= b.length; j++) { const tmp = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : 0;
      if (prev[j] > best) { best = prev[j]; bi = i - best; bj = j - best; }
      diag = tmp; } }
  if (!best) return 0;
  return best + matches(a.slice(0, bi), b.slice(0, bj)) + matches(a.slice(bi + best), b.slice(bj + best));
}
const sim = (x, y) => { const a = norm(x), b = norm(y); return a.length + b.length ? 2 * matches(a, b) / (a.length + b.length) : 1; };
const erros = [], avisos = [], info = [];
// questoes.json é só a cópia legada (fonte de dividir_legado.js e de clientes antigos em cache): não pode divergir do catálogo
if (!fs.existsSync(path.join(root, 'questoes.json'))) erros.push('questoes.json (cópia legada) ausente');
else if (!require('util').isDeepStrictEqual(rd('questoes.json'), d.filter(q => q.p != null))) erros.push('questoes.json (cópia legada) diverge das provas em dados/');
const junk = /A ?t ?i ?v ?i ?d ?a ?d ?e +a ?n ?t ?e ?r ?i ?o ?r|At ivi dade|Seguir para\.\.\.|Sala Telepresencial|Conselho de Série|ava\.bahiana|Página \d+ de \d+/i;
const ids = new Set();
for (const q of d) {
  if (ids.has(q.id)) erros.push(`${q.id}: id duplicado`); ids.add(q.id);
  if (q.p == null) { if (!/^s\d+-[a-z0-9-]+\.q\d+$/.test(q.id)) erros.push(`${q.id}: id fora do formato <prova>.q<n>`); }
  else if (q.id !== `${q.p}-${q.n}`) erros.push(`${q.id}: id não bate com p/n (${q.p}-${q.n})`);
  for (const k of ['s', 'o', 'a', 'tm', 'k']) if (q[k] == null || q[k] === '') avisos.push(`${q.id}: campo ${k} vazio`);
  const L = q.o.map(o => o.l);
  if (new Set(L).size !== L.length) erros.push(`${q.id}: letras repetidas ${L}`);
  if (L.some(l => !/^[a-e]$/.test(l))) erros.push(`${q.id}: letra fora de a–e: ${L}`);
  if (q.o.length < 2) erros.push(`${q.id}: menos de 2 alternativas`);
  if (q.g && !L.includes(q.g)) erros.push(`${q.id}: gabarito ${q.g} não existe`);
  if (!q.g) info.push(`${q.id}: sem gabarito`);
  if (q.cia && q.g) { const m = /\*\*([A-E])\*\*/.exec(q.cia); if (!m) avisos.push(`${q.id}: correção por IA sem letra em negrito`); else if (m[1].toLowerCase() !== q.g) erros.push(`${q.id}: correção por IA cita ${m[1]} mas o gabarito é ${q.g}`); }
  if (q.c && q.cia) erros.push(`${q.id}: tem correção oficial e por IA ao mesmo tempo`);
  // explicação por alternativa (ia): cobre todas as letras, só uma é a resposta e ela é o gabarito
  if (q.ia) { const A = q.ia.a || {}, ok = Object.keys(A).filter(l => A[l].ok);
    if (!q.ia.r) erros.push(`${q.id}: explicação por IA sem resumo`);
    for (const l of L) if (!A[l] || !String(A[l].t || '').trim()) erros.push(`${q.id}: explicação por IA sem a alternativa ${l}`);
    for (const l of Object.keys(A)) if (!L.includes(l)) erros.push(`${q.id}: explicação por IA cita alternativa ${l} que não existe`);
    if (ok.length !== 1) erros.push(`${q.id}: explicação por IA marca ${ok.length} alternativas como resposta`);
    else if (q.g && ok[0] !== q.g) erros.push(`${q.id}: explicação por IA marca ${ok[0]} mas o gabarito é ${q.g}`); }
  if (q.img && !fs.existsSync(path.join(root, q.img))) erros.push(`${q.id}: imagem ${q.img} não existe`);
  if (q.g && q.gt) {
    const gt = q.gt.replace(/\(.*?\)\s*$/, '').trim().replace(/^["() ]+|["() ]+$/g, '');
    const sc = q.o.map(o => [sim(o.t, gt), o.l]).sort((a, b) => b[0] - a[0]);
    if (sc[0][0] > 0.6 && sc[0][1] !== q.g && sc[0][0] - sc[1][0] > 0.02) erros.push(`${q.id}: g=${q.g} mas gt bate com ${sc[0][1]} (${sc[0][0].toFixed(2)})`);
    const own = sim(q.o.find(o => o.l === q.g).t, gt);
    if (own < 0.6 && !/^\(/.test(q.gt)) avisos.push(`${q.id}: gt pouco parecido com a alternativa ${q.g} (${own.toFixed(2)})`);
  }
    for (const t of [q.s, q.c, q.x, q.cia, ...q.o.map(o => o.t), ...q.o.map(o => o.c)]) { const m = junk.exec(t || ''); if (m) erros.push(`${q.id}: lixo (${m[0]})`); }
  // asteriscos soltos que o md() transformaria em itálico
  }
const grp = {};
for (const q of d) if (q.d != null) (grp[q.d] ||= []).push(q);
let nGrupos = 0;
for (const [k, qs] of Object.entries(grp)) { nGrupos++;
  if (qs.length < 2) avisos.push(`grupo d=${k} só tem ${qs[0].id}`);
  const g = qs.filter(q => q.g); if (g.length > 1) { const ts = g.map(q => q.o.find(o => o.l === q.g).t);
    if (ts.slice(1).some(t => sim(t, ts[0]) < 0.9)) erros.push('repetidas com respostas diferentes: ' + g.map(q => `${q.id}=${q.g}`).join(', ')); }
  const as = new Set(qs.map(q => q.a)); if (as.size > 1) avisos.push(`grupo d=${k} com áreas diferentes: ${qs.map(q => q.id + '=' + q.a).join(', ')}`);
}
// updates.json
const vre = /^\d{4}-\d{2}-\d{2}(\.\d+)?$/;
// compara "AAAA-MM-DD.N" com o N numérico (.10 vem depois de .9), igual ao app
const cmpV = (a, b) => { const x = String(a).split('.'), y = String(b).split('.'); return x[0] !== y[0] ? (x[0] < y[0] ? -1 : 1) : (+x[1] || 0) - (+y[1] || 0); };
if (!vre.test(U.version)) erros.push('updates.version fora do formato');
U.changes.forEach((c, i) => { if (!c.v) erros.push(`updates.changes[${i}] sem v`);
  if (i && cmpV(c.v, U.changes[i - 1].v) >= 0) erros.push(`updates.changes fora de ordem em ${i}`);
  for (const it of c.items) if (!ids.has(it.id)) erros.push(`updates: id ${it.id} não existe`); });
// a versão pode passar da última nota (publicação sem novidade para avisar), nunca ficar atrás dela
if (cmpV(U.version, U.changes[0].v) < 0) erros.push('updates.version mais velha que changes[0].v');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const av = /APP_VERSION='([^']+)'/.exec(html)[1];
if (av !== U.version) erros.push(`APP_VERSION ${av} ≠ updates.version ${U.version}`);
const bv = /BQB_V='([^']+)'/.exec(html);
if (!bv || !/^\d+\.\d$/.test(bv[1])) erros.push(`BQB_V ausente ou fora do formato N.N (${bv && bv[1]})`);
else console.log(`assinatura: BQB - V. ${bv[1]}`);
for (const q of d) for (let i = 0; i < q.o.length; i++) for (let j = i + 1; j < q.o.length; j++) if (sim(q.o[i].t, q.o[j].t) > 0.93) avisos.push(`${q.id}: alternativas ${q.o[i].l} e ${q.o[j].l} quase idênticas, confira o gabarito no original`);
// cartões: cada um aponta para uma questão que existe, tipo conhecido, frente e verso preenchidos, ids únicos
if (fs.existsSync(path.join(root, 'cartoes.json'))) {
  const CR = JSON.parse(fs.readFileSync(path.join(root, 'cartoes.json'), 'utf8')), ids = new Set();
  const byQ = Object.fromEntries(d.map(q => [q.id, q]));
  for (const c of CR) {
    if (ids.has(c.id)) erros.push(`cartão ${c.id} repetido`); ids.add(c.id);
    if (!byQ[c.q]) erros.push(`cartão ${c.id} aponta para questão inexistente ${c.q}`);
    if (!['pegadinha', 'tratamento', 'corte', 'chave'].includes(c.t)) erros.push(`cartão ${c.id} com tipo ${c.t}`);
    if (!String(c.f || '').trim() || !String(c.v || '').trim()) erros.push(`cartão ${c.id} sem frente ou verso`);
    if (byQ[c.q] && byQ[c.q].a !== c.a) avisos.push(`cartão ${c.id}: área diferente da questão ${c.q}`);
  }
  console.log('cartões', CR.length);
} else erros.push('cartoes.json ausente');
// resumo
const by = (f) => d.reduce((m, q) => (m[f(q)] = (m[f(q)] || 0) + 1, m), {});
console.log('por prova', by(q => q.p)); console.log('por área', by(q => q.a));
console.log('gabaritos', by(q => q.g)); console.log('nº alternativas', by(q => q.o.length));
console.log('grupos de repetidas', nGrupos, 'questões em grupos', Object.values(grp).flat().length);
console.log('com comentário geral c', d.filter(q => q.c).length, '| com x', d.filter(q => q.x).length, '| correção por IA', d.filter(q => q.cia).length, '| explicação por alternativa', d.filter(q => q.ia).length, '| sem nenhuma explicação (nem da cópia repetida)', d.filter(q => !q.c && !q.x && !q.cia && !(q.o.find(o => o.l === q.g) || {}).c && !(q.d != null && d.some(x => x.d === q.d && x.c))).map(q => q.id).join(' '));
info.forEach(x => console.log('INFO ', x)); avisos.forEach(x => console.log('AVISO', x)); erros.forEach(x => console.log('ERRO ', x));
console.log(`${d.length} questões, ${erros.length} erros, ${avisos.length} avisos`);
process.exit(erros.length ? 1 : 0);
