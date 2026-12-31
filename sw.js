const CACHE='ajc-oficina-v18-7-4-rc-20261231';
const APP='./v18.7.4.html';
const CORE=[APP,'./manifest.webmanifest','./ajc-icon-192.png','./ajc-icon-512.png',
  './ajc-banner-v17-7.png','./ajc-banner-v16.png','./ajc-install-art-v17-7.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // The app shell is mandatory; optional images must not block installation.
  await cache.add(new Request(APP,{cache:'reload'}));
  await Promise.allSettled(CORE.filter(x=>x!==APP).map(x=>cache.add(new Request(x,{cache:'reload'}))));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('ajc-oficina-')&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url),scope=new URL(self.registration.scope);
  if(req.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  if(req.mode==='navigate'){
    const relative=url.pathname.slice(scope.pathname.length);
    if(!['','index.html','v18.7.3.html','v18.7.3-mobile-test.html','v18.7.3/','v18.7.3/index.html','v18.7.4.html'].includes(relative))return;
    event.respondWith((async()=>{
      try{const res=await fetch(req,{cache:'no-store'});if(!res.ok)throw new Error('HTTP '+res.status);return res;}
      catch(e){return await caches.match(APP)||Response.error()}
    })());
    return;
  }
  const optional=CORE.some(p=>new URL(p,scope).pathname===url.pathname);
  if(!optional)return;
  event.respondWith((async()=>{
    try{const res=await fetch(req,{cache:'no-store'});if(!res.ok)throw new Error('HTTP '+res.status);return res;}
    catch(e){return await caches.match(req,{ignoreSearch:true})||Response.error()}
  })());
});
