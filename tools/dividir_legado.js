'use strict';
// Divide questoes.json (legado, intocado) em dados/provas/s09/p{N}.json.
// Idempotente. Uso: node tools/dividir_legado.js
const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const questoes = JSON.parse(fs.readFileSync(path.join(raiz, 'questoes.json'), 'utf8'));
const PERIODOS = { 1: '2025.1', 2: '2024.2' };
const destino = path.join(raiz, 'dados', 'provas', 's09');
fs.mkdirSync(destino, { recursive: true });

[1, 2, 3].forEach(function (n) {
  const prova = {
    id: 's09-p' + n,
    semestre: 9,
    titulo: 'Prova ' + n,
    periodo: PERIODOS[n] || null,
    ordem: n,
    questoes: questoes.filter(function (q) { return q.p === n; })
  };
  fs.writeFileSync(path.join(destino, 'p' + n + '.json'), JSON.stringify(prova, null, 2) + '\n');
  console.log('p' + n + '.json: ' + prova.questoes.length + ' questoes');
});
