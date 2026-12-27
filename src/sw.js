// Service worker : le site reste utilisable avec un réseau faible ou coupé (les ouvertures expirent hors ligne).
// - /api/public : réseau uniquement, les ouvertures expirent
// - pages : réseau d'abord (4 s), sinon cache, sinon secours explicite
// - /assets : cache d'abord, rafraîchi en arrière-plan
// Jamais en cache : /admin, le reste de l'API, tout ce qui n'est pas GET ou vient d'un autre site.
const V = 'bz-__V__';
const PAGES=[...__PAGES__,'/guide'];
const SHELL = [...PAGES,'/assets/js/access.js?v=__V__','/assets/js/prices.js?v=__V__', '/assets/img/logo.png', '/assets/img/photos/plan-pistes-800.webp', '/assets/css/site.css?v=__V__', '/assets/js/site.js?v=__V__', '/assets/js/guide.js?v=__V__', '/assets/fonts/barlow-condensed-latin-800-normal.woff2', '/assets/fonts/barlow-condensed-latin-800-italic.woff2', '/assets/img/favicon.svg', '/assets/fonts/dmsans-var.woff'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('bz-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
async function networkFirst(req, ms) {
  const cache=await caches.open(V);
  const path=new URL(req.url).pathname.replace(/\/$/,'')||'/';
  try {
    const res=await Promise.race([fetch(req),timeout(ms)]);
    if(res.ok&&!res.redirected&&PAGES.includes(path))await cache.put(path,res.clone()).catch(()=>{});
    return res;
  }catch{
    if(PAGES.includes(path)){
      const saved=await cache.match(path);
      if(saved)return saved;
    }
    return new Response('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hors connexion</title><h1>Page indisponible hors connexion</h1><p>Vérifiez les conditions avant de partir.</p><a href="">Réessayer</a> · <a href="/">Accueil</a></html>',{status:503,headers:{'Content-Type':'text/html;charset=utf-8'}});
  }
}
async function cacheFirst(req) {
  const cache = await caches.open(V);
  const hit = await cache.match(req);
  if(hit)return hit;
  const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => Response.error());
  return net;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) return;
  if (u.pathname.startsWith('/admin')) return;

  if (u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/assets/')) { e.respondWith(cacheFirst(req)); return; }
  if (req.mode === 'navigate') e.respondWith(networkFirst(req, 4000));
});
