'use strict';
// Gera dados/catalogo.json a partir de dados/provas/s09/p*.json.
// Idempotente. Uso: node tools/catalogar.js (depois de dividir_legado.js)
const fs = require('fs');
const path = require('path');
const { gk } = require('../js/nucleo.js');

const raiz = path.resolve(__dirname, '..');
const dirProvas = path.join(raiz, 'dados', 'provas', 's09');
const provas = fs.readdirSync(dirProvas)
  .filter(function (f) { return /^p\d+\.json$/.test(f); })
  .map(function (f) { return JSON.parse(fs.readFileSync(path.join(dirProvas, f), 'utf8')); })
  .sort(function (a, b) { return a.ordem - b.ordem; });

function slug(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const areas = [];
provas.forEach(function (p) {
  p.questoes.forEach(function (q) { if (areas.indexOf(q.a) === -1) areas.push(q.a); });
});

const materias = areas.map(function (area) {
  const grupos = {};
  const provasMat = [];
  provas.forEach(function (p) {
    const qs = p.questoes.filter(function (q) { return q.a === area; });
    if (qs.length) provasMat.push({ prova: p, qs: qs });
    qs.forEach(function (q) { (grupos[gk(q)] = grupos[gk(q)] || []).push(q.id); });
  });
  const lista = provasMat.map(function (pm) {
    const p = pm.prova;
    const unicas = pm.qs.filter(function (q) {
      return !provasMat.some(function (o) {
        return o.prova.ordem < p.ordem && o.qs.some(function (r) { return gk(r) === gk(q); });
      });
    }).length;
    return {
      id: p.id,
      arquivo: 'dados/provas/s09/p' + p.ordem + '.json',
      ordem: p.ordem,
      titulo: p.titulo,
      periodo: p.periodo,
      total: pm.qs.length,
      unicas: unicas,
      repetidas: pm.qs.length - unicas,
      semGabarito: pm.qs.filter(function (q) { return q.g == null || q.g === ''; }).length
    };
  });
  return { id: 's09-' + slug(area), titulo: area, tipo: 'area', filtroArea: area, provas: lista, grupos: grupos };
});

const catalogo = {
  versao: 1,
  semestres: [{ id: 's09', titulo: '9º semestre', materias: materias }],
  provas: provas.map(function (p) {
    return { id: p.id, ordem: p.ordem, titulo: p.titulo, questoes: p.questoes.map(function (q) { return q.id; }) };
  })
};
fs.writeFileSync(path.join(raiz, 'dados', 'catalogo.json'), JSON.stringify(catalogo, null, 2) + '\n');
materias.forEach(function (m) {
  console.log(m.id + ': ' + m.provas.map(function (p) { return p.id + ' ' + p.total + '/' + p.unicas + 'u'; }).join(', '));
});
