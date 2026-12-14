const S='bq-shell-v37',D='bq-data-v1';
const FS=['./','./index.html','./cartoes.json','./updates.json','./manifest.json','./js/nucleo.js','./dados/catalogo.json','./img/q92.jpg','./img/q113.jpg','./img/s10-2023-q11.jpg','./img/s10-2023-q16.jpg','./img/s10-2020-p2-rx.jpg','./img/s04-bio-q1.jpg','./img/s04-bio-q8.jpg','./img/s04-bio-q23.jpg','./img/s04-bio-q28.jpg','./img/s05-av1-dpoc.jpg','./img/s05-av1-jrs.jpg','./img/s05-av1-rx-icc.jpg','./img/s05-av4-melanoma.jpg','./img/s05-av4-tc-cranio.jpg','./img/s06-ci2b-q13.jpg','./img/s07-ci3b-q18.jpg','./img/s07-ci3b-q20.jpg','./img/icon-180.png','./img/icon-512.png'];
// provas: caminhos fixos (tools/testes/sw.test.mjs confere que batem com dados/catalogo.json)
const FD=['./dados/provas/s03/semiologia/avaliacao-3-semestre-mp-20-2.json','./dados/provas/s04/biofuncao/avaliacao-integrada-fisio-semio-2024-1.json','./dados/provas/s05/clinica-integrada-i/av1.json','./dados/provas/s05/clinica-integrada-i/av2.json','./dados/provas/s05/clinica-integrada-i/av3.json','./dados/provas/s05/clinica-integrada-i/av4.json','./dados/provas/s06/clinica-integrada-ii/2-avaliacao-teorica-2025-1.json','./dados/provas/s06/clinica-integrada-ii/avaliacao-integrada-2-grupo-c1-2024-2.json','./dados/provas/s06/raciocinio-clinico-baseado-em-evidencias-rcbe/avaliacao-2025-1.json','./dados/provas/s06/sistemas-de-informacao-em-saude/mini-teste-19-05-2025.json','./dados/provas/s07/clinica-integrada-iii/avaliacao-t1-2026-1.json','./dados/provas/s07/clinica-integrada-iii/avaliacao-2026-2.json','./dados/provas/s09/p1.json','./dados/provas/s09/p2.json','./dados/provas/s09/p3.json','./dados/provas/s09/p1.json','./dados/provas/s09/p2.json','./dados/provas/s09/p3.json','./dados/provas/s09/p1.json','./dados/provas/s09/p2.json','./dados/provas/s09/p3.json','./dados/provas/s09/p1.json','./dados/provas/s09/p2.json','./dados/provas/s09/p3.json','./dados/provas/s09/p1.json','./dados/provas/s09/p2.json','./dados/provas/s09/p3.json','./dados/provas/s10/internato/avaliacao-semestral-2023-2.json','./dados/provas/s10/internato/avaliacao-integrada-2020-2.json'];
// guarda no cache sem a query (?t=…, ?v=…), para não criar uma cópia nova a cada abertura
const key=u=>{const x=new URL(u);x.search='';return x.href};
self.addEventListener('install',e=>{e.waitUntil(Promise.all([caches.open(S).then(c=>c.addAll(FS)),caches.open(D).then(c=>c.addAll(FD))]));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  // apaga só shells antigos e o cache único das versões anteriores; bq-data-* nunca é apagado
  const old=(await caches.keys()).filter(x=>(/^bq-shell-/.test(x)&&x!==S)||/^bq-v\d+$/.test(x));
  await Promise.all(old.map(x=>caches.delete(x)));
  await self.clients.claim();
  // até o bq-v4 o app abria do cache sem olhar a rede e ficava preso na versão de 01/12:
  // quem vem dessa versão é recarregado na hora para pegar as questões corrigidas
  if(old.some(x=>/^bq-v[1-4]$/.test(x)))for(const c of await self.clients.matchAll({type:'window'}))c.navigate(c.url).catch(()=>{});
})()));
// rede primeiro (pega a versão nova quando há internet), cache como reserva offline
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  const k=key(e.request.url),n=new URL(k).pathname.includes('/dados/')?D:S;
  e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{if(r.ok){const c=r.clone();caches.open(n).then(x=>x.put(k,c))}return r})
    .catch(()=>caches.match(k).then(r=>r||caches.match(e.request,{ignoreSearch:true}))))});
