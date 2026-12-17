import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const raiz = new URL('../../', import.meta.url);
const src = fs.readFileSync(new URL('sw.js', raiz), 'utf8');
const cat = JSON.parse(fs.readFileSync(new URL('dados/catalogo.json', raiz), 'utf8'));
const SHELL = 'bq-shell-v43', DATA = 'bq-data-v1';

function carregar({ existentes = [], falhaRede = false, cacheado = null } = {}) {
  const ls = {}, abertos = [], addAll = {}, puts = {}, apagados = [];
  const store = n => (puts[n] ||= []);
  const caches = {
    open: async n => { abertos.push(n); return { addAll: async l => { addAll[n] = [...l]; }, put: async (k, r) => { store(n).push([k, r]); } }; },
    keys: async () => existentes,
    delete: async n => { apagados.push(n); return true; },
    match: async () => cacheado,
  };
  const resposta = { ok: true, clone() { return this; } };
  const self = {
    addEventListener: (t, f) => { ls[t] = f; },
    skipWaiting() {}, clients: { claim: async () => {}, matchAll: async () => [] },
  };
  const ctx = { self, caches, URL, location: { origin: 'https://x.test' },
    fetch: async () => { if (falhaRede) throw new Error('offline'); return resposta; }, Promise, Array, RegExp };
  vm.runInNewContext(src, ctx);
  const evento = (extra = {}) => { const e = { ...extra, ps: [], waitUntil(p) { e.ps.push(p); }, respondWith(p) { e.resp = p; } }; return e; };
  return { ls, abertos, addAll, puts, apagados, evento, resposta };
}
const tudo = async e => { await Promise.all(e.ps); };
const req = u => ({ method: 'GET', url: 'https://x.test' + u });

test('todo caminho pré-cacheado existe no disco e as provas batem com o catálogo', async () => {
  const t = carregar(); const e = t.evento(); t.ls.install(e); await tudo(e);
  for (const l of Object.values(t.addAll)) for (const p of l)
    if (p !== './') assert.ok(fs.existsSync(new URL(p, raiz)), 'falta ' + p);
  const arqs = []; for (const s of cat.semestres) for (const m of s.materias) for (const p of m.provas) if (!arqs.includes(p.arquivo)) arqs.push(p.arquivo);
  // o pré-cache guarda as provas do legado; as cadastradas depois entram no cache de dados na primeira visita online (rede primeiro)
  assert.ok(t.addAll[DATA].length >= 3);
  for (const p of t.addAll[DATA]) assert.ok(arqs.includes(p.slice(2)), 'pré-cache fora do catálogo: ' + p);
});
test('install abre exatamente os dois caches com as listas certas', async () => {
  const t = carregar(); const e = t.evento(); t.ls.install(e); await tudo(e);
  assert.deepEqual([...t.abertos].sort(), [DATA, SHELL].sort());
  assert.deepEqual(t.addAll[SHELL], ['./', './index.html', './cartoes.json', './updates.json', './manifest.json', './js/nucleo.js', './dados/catalogo.json', './img/q92.jpg', './img/q113.jpg','./img/s10-2023-q11.jpg','./img/s10-2023-q16.jpg','./img/s10-2020-p2-rx.jpg','./img/s04-bio-q1.jpg','./img/s04-bio-q8.jpg','./img/s04-bio-q23.jpg','./img/s04-bio-q28.jpg','./img/s05-av1-dpoc.jpg','./img/s05-av1-jrs.jpg','./img/s05-av1-rx-icc.jpg','./img/s05-av4-melanoma.jpg','./img/s05-av4-tc-cranio.jpg','./img/s06-ci2b-q13.jpg','./img/s07-ci3b-q18.jpg','./img/s07-ci3b-q20.jpg', './img/icon-180.png', './img/icon-512.png']);
  assert.ok(!t.addAll[SHELL].some(p => /questoes\.json/.test(p)));
});
test('activate apaga só bq-v25 e bq-shell-v25', async () => {
  const t = carregar({ existentes: ['bq-v25', 'bq-shell-v25', SHELL, DATA, 'outro-app'] });
  const e = t.evento(); t.ls.activate(e); await tudo(e);
  assert.deepEqual([...t.apagados].sort(), ['bq-shell-v25', 'bq-v25']);
});
test('fetch: /dados/ vai para bq-data-v1 e o resto para o shell', async () => {
  const t = carregar();
  for (const u of ['/dados/provas/s09/p1.json?t=1', '/index.html']) {
    const e = t.evento({ request: req(u) }); t.ls.fetch(e); await e.resp; await new Promise(r => setTimeout(r, 0));
  }
  assert.equal(t.puts[DATA].length, 1); assert.match(t.puts[DATA][0][0], /dados\/provas\/s09\/p1\.json$/);
  assert.equal(t.puts[SHELL].length, 1); assert.match(t.puts[SHELL][0][0], /index\.html$/);
});
test('fetch sem rede responde do cache', async () => {
  const doCache = { ok: true, de: 'cache' };
  const t = carregar({ falhaRede: true, cacheado: doCache });
  const e = t.evento({ request: req('/dados/provas/s09/p2.json') }); t.ls.fetch(e);
  assert.equal(await e.resp, doCache);
});
