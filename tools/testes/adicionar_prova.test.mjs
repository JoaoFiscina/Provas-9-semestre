import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const B = req('../../js/nucleo.js');
const { adicionar } = req('../adicionar_prova.js');
const raizRepo = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

// cópia de trabalho só com o que a ferramenta lê/escreve
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bq-add-'));
  for (const p of ['dados', 'js', 'tools']) fs.cpSync(path.join(raizRepo, p), path.join(d, p), { recursive: true });
  return d;
}
const q = (s, g = 'a', extra = {}) => ({ s, o: [{ l: 'a', t: 'um' }, { l: 'b', t: 'dois' }, { l: 'c', t: 'três' }], g, a: 'Pediatria', ...extra });
function prova(d, nome, qs) { const f = path.join(d, nome); fs.writeFileSync(f, JSON.stringify(qs)); return f; }
const rd = (d, p) => JSON.parse(fs.readFileSync(path.join(d, p), 'utf8'));
function monta(d) {
  const cat = rd(d, 'dados/catalogo.json'), m = {};
  for (const s of cat.semestres) for (const ma of s.materias) for (const p of ma.provas) m[p.arquivo] = rd(d, p.arquivo);
  return { cat, Q: B.montarQ(cat, m) };
}
const N0 = monta(raizRepo).Q.length; // questões já no catálogo antes do teste
const base = (d, f, extra = {}) => adicionar({ raiz: d, arquivo: f, semestre: 's02', materia: 'Pediatria', titulo: 'Prova 1', periodo: '2025.1', ...extra });

test('cadastra prova nova: arquivo, catálogo, ids e montagem do app', () => {
  const d = tmp();
  const r = base(d, prova(d, 'a.json', [q('Enunciado A'), q('Enunciado B', ''), q('Enunciado C', 'c')]));
  assert.equal(r.total, 3); assert.equal(r.semGabarito, 1);
  assert.equal(r.arquivo, 'dados/provas/s02/pediatria/prova-1.json');
  const { cat, Q } = monta(d);
  assert.equal(Q.length, N0 + 3);
  const novas = Q.slice(N0);
  assert.deepEqual(novas.map(x => x.id), ['s02-pediatria-prova-1.q1', 's02-pediatria-prova-1.q2', 's02-pediatria-prova-1.q3']);
  assert.ok(novas.every(x => B.idValido(x.id, cat)));
  assert.equal(B.rotuloProva(novas[0], cat), 'Prova 1');
  const mat = cat.semestres.find(s => s.id === 's02').materias[0];
  assert.deepEqual([mat.id, mat.tipo], ['s02-pediatria', 'disciplina']);
  assert.deepEqual([mat.provas[0].total, mat.provas[0].unicas, mat.provas[0].repetidas, mat.provas[0].semGabarito], [3, 3, 0, 1]);
  // escopo do app enxerga só as 3 questões novas
  const set = B.idsDoEscopo(cat, { s: 's02', m: mat.id, p: mat.provas[0].id }, Q, B.indicePid(cat));
  assert.equal(set.size, 3);
});

test('segunda prova: repetida entra no grupo da mais antiga e conta como repetida', () => {
  const d = tmp();
  base(d, prova(d, 'a.json', [q('Enunciado A'), q('Enunciado B')]));
  const r = base(d, prova(d, 'b.json', [q('Enunciado  b!'), q('Enunciado novo')]), { titulo: 'Prova 2', periodo: '2025.2' });
  assert.equal(r.repetidas, 1);
  const { cat, Q } = monta(d);
  const rep = Q.find(x => x.id === 's02-pediatria-prova-2.q1');
  assert.equal(rep.dup, 's02-pediatria-prova-1.q2');
  assert.equal(B.gk(rep), B.gk(Q.find(x => x.id === 's02-pediatria-prova-1.q2')));
  const [p1, p2] = cat.semestres.find(s => s.id === 's02').materias[0].provas;
  assert.deepEqual([p1.unicas, p2.unicas, p2.repetidas], [2, 1, 1]);
  assert.deepEqual(Object.keys(cat.semestres.find(s => s.id === 's02').materias[0].grupos).length, 3);
});

test('prova mais antiga cadastrada depois assume as repetidas e avisa', () => {
  const d = tmp();
  base(d, prova(d, 'a.json', [q('Igual'), q('Só na 2025')]), { periodo: '2025.1' });
  const r = base(d, prova(d, 'b.json', [q('Igual')]), { titulo: 'Prova Antiga', periodo: '2024.2' });
  assert.ok(r.avisos.some(a => /mais antiga/.test(a)));
  const [pa, pb] = rd(d, 'dados/catalogo.json').semestres.find(s => s.id === 's02').materias[0].provas;
  assert.deepEqual([pa.unicas, pa.repetidas, pb.unicas], [1, 1, 1]);
});

test('matérias diferentes não fundem repetidas', () => {
  const d = tmp();
  base(d, prova(d, 'a.json', [q('Igual')]));
  const r = base(d, prova(d, 'b.json', [q('Igual')]), { materia: 'Cirurgia' });
  assert.equal(r.repetidas, 0);
});

test('erros claros e nada gravado', () => {
  const d = tmp(); const antes = fs.readFileSync(path.join(d, 'dados/catalogo.json'), 'utf8');
  const ok = prova(d, 'a.json', [q('A')]);
  assert.throws(() => base(d, ok, { periodo: '2025' }), /periodo/);
  assert.throws(() => base(d, ok, { periodo: undefined }), /periodo/);
  assert.throws(() => base(d, ok, { semestre: 's99' }), /semestre desconhecido/);
  assert.throws(() => base(d, prova(d, 'b.json', [q('A', 'e')])), /gabarito e não existe/);
  assert.throws(() => base(d, prova(d, 'c.json', [{ s: '', o: [] }])), /enunciado/);
  assert.throws(() => base(d, prova(d, 'd.json', [{ s: 'x', o: [{ l: 'a', t: 'u' }, { l: 'a', t: 'v' }] }])), /letras/);
  assert.throws(() => base(d, prova(d, 'e.json', [])), /sem questões|não tem questões/);
  assert.throws(() => adicionar({ raiz: d, arquivo: ok, semestre: 's09', materia: 'Clínica Médica', titulo: 'P9', periodo: '2025.1' }), /tipo área/);
  assert.equal(fs.readFileSync(path.join(d, 'dados/catalogo.json'), 'utf8'), antes);
  assert.ok(!fs.existsSync(path.join(d, 'dados/provas/s02')));
});

test('prova repetida (mesmo id) é recusada e --simular não grava', () => {
  const d = tmp(); const f = prova(d, 'a.json', [q('A')]);
  const r = base(d, f, { simular: true });
  assert.equal(r.simulado, true); assert.ok(!fs.existsSync(path.join(d, 'dados/provas/s02')));
  base(d, f);
  assert.throws(() => base(d, f), /já existe/);
});

test('sem área o app recebe o nome da matéria e há aviso', () => {
  const d = tmp(); const r = base(d, prova(d, 'a.json', [{ s: 'x', o: [{ l: 'a', t: 'u' }, { l: 'b', t: 'v' }], g: 'a' }]));
  assert.equal(r.avisos.length, 1);
  assert.equal(monta(d).Q[N0].a, 'Pediatria');
});

test('rodar catalogar.js depois não apaga o que foi cadastrado', () => {
  const d = tmp();
  base(d, prova(d, 'a.json', [q('A'), q('B')]));
  execFileSync(process.execPath, [path.join(d, 'tools/catalogar.js')], { stdio: 'pipe' });
  const { cat, Q } = monta(d);
  assert.equal(Q.length, N0 + 2);
  assert.equal(cat.semestres.find(s => s.id === 's02').materias.length, 1);
  assert.equal(cat.provas.length, rd(raizRepo, 'dados/catalogo.json').provas.length + 1);
});
