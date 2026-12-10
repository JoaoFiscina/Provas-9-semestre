'use strict';
/* Cadastra uma prova nova no app (dados/catalogo.json + dados/provas/<semestre>/<matéria>/<prova>.json).
   Uso: node tools/adicionar_prova.js --arquivo questoes.json --semestre s05 --materia "Pediatria" \
          --titulo "Prova 1" --periodo 2025.1 [--raiz <pasta>] [--simular]
   O arquivo é uma lista de questões (ou {questoes:[...]}) com s, o[{l,t}], g (letra ou vazio), a (área; se faltar vira o nome da matéria)
   e, opcionais, n, gt, c, x, img, tm, k, ia. Os ids viram <prova>.q<seq>. Repetidas (mesmo enunciado normalizado, na matéria)
   recebem dup = chave do grupo da questão mais antiga. Depois rode: node tools/checar_gabaritos.js */
const fs = require('fs');
const path = require('path');
const { gk } = require('../js/nucleo.js');

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].slice(0, 2) !== '--') continue;
    const k = argv[i].slice(2);
    if (k === 'simular') o[k] = true; else o[k] = argv[++i];
  }
  return o;
}
const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const normEnun = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const falha = m => { throw new Error(m); };

function adicionar(o) {
  const raiz = path.resolve(o.raiz || path.join(__dirname, '..'));
  const arqCat = path.join(raiz, 'dados', 'catalogo.json');
  const cat = JSON.parse(fs.readFileSync(arqCat, 'utf8'));
  const sem = cat.semestres.find(s => s.id === o.semestre) || falha('semestre desconhecido: ' + o.semestre + ' (use s01 a s12)');
  if (!o.materia) falha('falta --materia'); if (!o.titulo) falha('falta --titulo');
  if (!/^\d{4}\.[12]$/.test(o.periodo || '')) falha('--periodo é obrigatório no formato AAAA.1 ou AAAA.2 (ex.: 2025.1)');
  if (!o.arquivo) falha('falta --arquivo');

  const bruto = JSON.parse(fs.readFileSync(path.resolve(o.arquivo), 'utf8'));
  const lista = Array.isArray(bruto) ? bruto : bruto.questoes;
  if (!Array.isArray(lista) || !lista.length) falha('o arquivo não tem questões');

  const matId = sem.id + '-' + slug(o.materia);
  let mat = sem.materias.find(m => m.id === matId);
  if (mat && mat.tipo === 'area') falha('esta matéria é do tipo área (legado); o cadastro novo é só para disciplinas');
  const provaId = matId + '-' + slug(o.titulo);
  if (cat.provas.some(p => p.id === provaId)) falha('a prova ' + provaId + ' já existe');
  const ordem = cat.provas.reduce((a, p) => Math.max(a, p.ordem), 0) + 1;

  // questões já cadastradas na matéria, para achar as repetidas
  const existentes = [];
  if (mat) mat.provas.forEach(function (p) {
    JSON.parse(fs.readFileSync(path.join(raiz, p.arquivo), 'utf8')).questoes.forEach(function (q) { existentes.push(q); });
  });
  const porEnun = new Map();
  existentes.forEach(q => { const k = normEnun(q.s); if (k && !porEnun.has(k)) porEnun.set(k, q); });

  const avisos = [];
  const novas = lista.map(function (q, i) {
    const seq = i + 1, rot = 'questão ' + seq + ': ';
    if (!q || typeof q.s !== 'string' || !q.s.trim()) falha(rot + 'enunciado (s) vazio');
    if (!Array.isArray(q.o) || q.o.length < 2) falha(rot + 'menos de 2 alternativas');
    const ls = q.o.map(x => x.l);
    if (ls.some(l => !/^[a-e]$/.test(l)) || new Set(ls).size !== ls.length) falha(rot + 'letras das alternativas devem ser únicas, de a a e');
    if (q.o.some(x => !String(x.t || '').trim())) falha(rot + 'alternativa com texto vazio');
    const g = q.g == null ? '' : String(q.g).toLowerCase();
    if (g && ls.indexOf(g) === -1) falha(rot + 'gabarito ' + g + ' não existe nas alternativas');
    const n = {};
    n.id = provaId + '.q' + seq;
    n.n = q.n != null ? q.n : seq;
    ['s', 'o'].forEach(k => { n[k] = q[k]; });
    n.g = g;
    ['gt', 'c', 'x', 'img'].forEach(k => { if (q[k] != null && q[k] !== '') n[k] = q[k]; });
    if (!q.a) avisos.push(rot + 'sem área (a); usei o nome da matéria');
    n.a = q.a || o.materia;
    ['tm', 'k', 'ia'].forEach(k => { if (q[k] != null) n[k] = q[k]; });
    if (q.dup != null) n.dup = q.dup;
    return n;
  });

  // repetidas: mesmo enunciado normalizado na matéria (ou dentro da própria prova) entra no grupo da mais antiga
  novas.forEach(function (n) {
    if (n.dup != null) return;
    const k = normEnun(n.s), f = k && porEnun.get(k);
    if (f) n.dup = gk(f); else if (k) porEnun.set(k, n);
  });

  const { semestre, titulo, periodo } = { semestre: sem.id, titulo: o.titulo, periodo: o.periodo };
  const arqRel = 'dados/provas/' + sem.id + '/' + slug(o.materia) + '/' + slug(o.titulo) + '.json';
  const prova = { id: provaId, semestre, materia: matId, titulo, periodo, ordem, questoes: novas };

  if (!mat) { mat = { id: matId, titulo: o.materia, tipo: 'disciplina', provas: [], grupos: {} }; sem.materias.push(mat); }
  mat.provas.push({ id: provaId, arquivo: arqRel, ordem, titulo, periodo, total: novas.length, unicas: 0, repetidas: 0, semGabarito: novas.filter(q => !q.g).length });
  cat.provas.push({ id: provaId, ordem, titulo, questoes: novas.map(q => q.id) });

  // grupos e únicas/repetidas da matéria: dona = prova mais antiga (período; empate pela ordem de cadastro)
  const todas = existentes.concat(novas);
  mat.grupos = {};
  todas.forEach(q => { (mat.grupos[gk(q)] = mat.grupos[gk(q)] || []).push(q.id); });
  const chave = p => (p.periodo || '9999.9') + '|' + String(p.ordem).padStart(6, '0');
  const ordenadas = mat.provas.slice().sort((a, b) => chave(a) < chave(b) ? -1 : 1);
  const idsProva = {};
  idsProva[provaId] = novas;
  mat.provas.forEach(p => { if (p.id !== provaId) idsProva[p.id] = JSON.parse(fs.readFileSync(path.join(raiz, p.arquivo), 'utf8')).questoes; });
  const vistos = new Set();
  ordenadas.forEach(p => {
    const qs = idsProva[p.id], antes = new Set(vistos);
    p.total = qs.length;
    p.unicas = new Set(qs.map(gk).filter(g => !antes.has(g))).size; // cada grupo conta uma vez por prova
    p.repetidas = p.total - p.unicas;
    qs.forEach(q => vistos.add(gk(q)));
  });
  if (existentes.length && ordenadas[0].id === provaId) avisos.push('a prova nova é a mais antiga da matéria: as repetidas passam a pertencer a ela');

  const resumo = { prova: provaId, arquivo: arqRel, total: novas.length, repetidas: novas.filter(q => q.dup != null).length, semGabarito: novas.filter(q => !q.g).length, avisos };
  if (o.simular) return Object.assign({ simulado: true }, resumo);
  fs.mkdirSync(path.dirname(path.join(raiz, arqRel)), { recursive: true });
  fs.writeFileSync(path.join(raiz, arqRel), JSON.stringify(prova, null, 1) + '\n');
  fs.writeFileSync(arqCat, JSON.stringify(cat, null, 2) + '\n');
  return resumo;
}

module.exports = { adicionar };
if (require.main === module) {
  try { console.log(JSON.stringify(adicionar(args(process.argv.slice(2))), null, 2)); }
  catch (e) { console.error('erro: ' + e.message); process.exit(1); }
}
