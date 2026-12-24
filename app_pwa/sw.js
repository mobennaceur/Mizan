/* Keeps the whole app on the phone, so it opens without a connection. Saved data is not here: it lives in the phone's database. */
const KEY = 'mizan-4.10.1-c665b74d00', FILES = ["./","app.css","app.js","fonts/plex-ar-400.woff2","fonts/plex-ar-500.woff2","fonts/plex-ar-600.woff2","fonts/plex-ar-700.woff2","fonts/plex-lat-400.woff2","fonts/plex-lat-500.woff2","fonts/plex-lat-600.woff2","fonts/plex-lat-700.woff2","fonts/ruqaa-ar-700.woff2","fonts/ruqaa-lat-700.woff2","icons/icon-180.png","icons/icon-192.png","icons/icon-512-mask.png","icons/icon-512.png","img/spruce.webp","img/walnut.webp","manifest.webmanifest","pdf/pdf.js","pdf/pdf.worker.js","reader/net.wasm","theme.js","worker.js"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(KEY).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('mizan-') && x !== KEY && x !== 'mizan-vision').map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/v1/')) return;
  if (e.request.mode === 'navigate') { e.respondWith(caches.match('./', { ignoreSearch: true }).then((h) => h || fetch(e.request))); return; }
  // the hand tracker is large: it is fetched the first time a film is examined, then kept
  if (u.pathname.includes('/vision/')) { e.respondWith(caches.open('mizan-vision').then(async (c) => { const h = await c.match(e.request); if (h) return h; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; })); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((h) => h || fetch(e.request)));
});
