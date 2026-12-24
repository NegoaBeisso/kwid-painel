// sw.js - deixa o painel abrir mesmo sem internet. Sempre tenta a versao nova primeiro.
const CACHE = 'kwid-v202612241704';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html', './manifest.webmanifest', './icon-192.png', './carro3d.js?v=a48948c7', './rua.js?v=84208380', './cidade.js?v=524877d7', './sinais.js?v=d683afdb', './sensor.js?v=317b9318', './vizinhos.js?v=aff3c0e1', './adesivo.png?v=cd59a466', './three.min.js?v=954c1c22', './kwid3d.glb?v=55eb62f8'].map(u => new Request(u, { cache: 'reload' }))))) });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname.endsWith('tile.openstreetmap.org')) return;          // ruas do mapa: so com internet
  if (u.origin === location.origin) {                                   // o painel: rede primeiro, copia se sem internet
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); return r })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
  } else if (u.hostname === 'unpkg.com') {                              // biblioteca do mapa: guarda uma copia
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(x => { const c = x.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); return x })));
  }
});
