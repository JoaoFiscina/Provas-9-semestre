const C='bq-v25',F=['./','./index.html','./questoes.json','./cartoes.json','./updates.json','./manifest.json','./js/nucleo.js','./img/q92.jpg','./img/q113.jpg','./img/icon-180.png','./img/icon-512.png'];
// guarda no cache sem a query (?t=…, ?v=…), para não criar uma cópia nova a cada abertura
const key=u=>{const x=new URL(u);x.search='';return x.href};
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const old=(await caches.keys()).filter(x=>x!==C);
  await Promise.all(old.map(x=>caches.delete(x)));
  await self.clients.claim();
  // até o bq-v4 o app abria do cache sem olhar a rede e ficava preso na versão de 01/12:
  // quem vem dessa versão é recarregado na hora para pegar as questões corrigidas
  if(old.some(x=>/^bq-v[1-4]$/.test(x)))for(const c of await self.clients.matchAll({type:'window'}))c.navigate(c.url).catch(()=>{});
})()));
// rede primeiro (pega a versão nova quando há internet), cache como reserva offline
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  const k=key(e.request.url);
  e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(k,c))}return r})
    .catch(()=>caches.match(k).then(r=>r||caches.match(e.request,{ignoreSearch:true}))))});
