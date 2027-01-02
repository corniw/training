// Bei jeder neuen Fassung der App die Nummer erhöhen, sonst sieht das Handy die Änderung nicht.
const PRAEFIX = 'corniw-training-';
const CACHE = `${PRAEFIX}1.8.0`;
const DATEIEN = ['./', 'index.html', 'style.css', 'app.js', 'regeln.js', 'intervall.js', 'figuren.js', 'speicher.js', 'abgleich.js', 'abgleich-skript.txt', 'trainingsplan.json', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  // Nur eigene alte Caches löschen. Andere Seiten unter derselben Adresse bleiben unberührt.
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith(PRAEFIX) && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'uebernehmen') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const da = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? await c.match('index.html') : null);
    return da || fetch(e.request);
  }));
});
