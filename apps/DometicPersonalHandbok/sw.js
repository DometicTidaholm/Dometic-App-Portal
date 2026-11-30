const CACHE = 'personalhandbok-shell-pappersunderskrifter-20261130';
const FILES=['./','index.html','style.css','app.js','dometic-logo.png','icon.svg','icon-192.png','icon-512.png','manifest.webmanifest'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));self.skipWaiting();});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('personalhandbok-shell-')&&k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener('fetch',event=>{if(event.request.method!=='GET')return;const url=new URL(event.request.url);const base=new URL(self.registration.scope);if(url.origin!==base.origin)return;const path=url.pathname.slice(base.pathname.length);if(!FILES.includes(path)&&path!=='')return;event.respondWith(fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(c=>c.put(event.request,copy));}return response;}).catch(()=>caches.match(event.request,{cacheName:CACHE,ignoreSearch:true}).then(cached=>cached||new Response('Ingen anslutning',{status:503}))));});

