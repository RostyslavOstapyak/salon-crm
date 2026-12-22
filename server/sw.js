'use strict';
// Кеш інтерфейсу й останніх даних для перегляду без мережі. Версію та список файлів підставляє сервер.
const VERSION='__VERSION__',FILES=__FILES__,SHELL='salon-shell-'+VERSION,DATA='salon-data';
// Копія даних живе не довше звичайного входу.
const MAX_AGE=8*3600000;
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('salon-shell-')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const forget=()=>caches.delete(DATA);
const reply=(body,at)=>new Response(body,{headers:{'Content-Type':'application/json; charset=utf-8','X-Salon-Cached':String(at)}});
async function saved(){
 const r=await (await caches.open(DATA)).match('/api/data');if(!r)return null;
 const at=Number(r.headers.get('X-Salon-Cached'));if(Date.now()-at>MAX_AGE){await forget();return null}
 return {text:await r.text(),at};
}
async function api(request,path){
 const read=request.method==='GET';
 // Інший вхід чи вихід на цьому пристрої не повинен бачити чужу копію, навіть якщо мережі вже немає.
 if(['/api/login','/api/setup','/api/logout','/api/logout-all'].includes(path))await forget();
 let r;
 try{r=await fetch(request)}catch(e){
  const copy=read&&(path==='/api/data'||path==='/api/session')&&await saved();if(!copy)throw e;
  return reply(path==='/api/data'?copy.text:JSON.stringify({setup:false,user:JSON.parse(copy.text).user}),copy.at);
 }
 if(r.status===401||read&&path==='/api/session'&&r.ok&&!(await r.clone().json()).user)await forget();
 else if(read&&path==='/api/data'&&r.ok)await (await caches.open(DATA)).put('/api/data',reply(await r.clone().text(),Date.now()));
 return r;
}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(u.origin!==location.origin)return;
 if(u.pathname.startsWith('/api/'))return e.respondWith(api(e.request,u.pathname));
 if(e.request.method==='GET'&&FILES.includes(u.pathname))e.respondWith(caches.open(SHELL).then(c=>c.match(u.pathname)).then(r=>r||fetch(e.request)));
});
