/* Keeps the whole app on the phone, so it opens without a connection. Saved data is not here: it lives in the phone's database. */
const KEY = 'mizan-4.12.0-5e6536e808', FILES = ["./","app.css","app.js","fonts/plex-ar-400.woff2","fonts/plex-ar-500.woff2","fonts/plex-ar-600.woff2","fonts/plex-ar-700.woff2","fonts/plex-lat-400.woff2","fonts/plex-lat-500.woff2","fonts/plex-lat-600.woff2","fonts/plex-lat-700.woff2","fonts/ruqaa-ar-700.woff2","fonts/ruqaa-lat-700.woff2","icons/icon-180.png","icons/icon-192.png","icons/icon-512-mask.png","icons/icon-512.png","img/spruce.webp","img/walnut.webp","manifest.webmanifest","pdf/pdf.js","pdf/pdf.worker.js","reader/net.wasm","theme.js","worker.js"], KEEP = ["piano/As1.mp3","piano/As2.mp3","piano/As3.mp3","piano/As4.mp3","piano/As5.mp3","piano/C2.mp3","piano/C3.mp3","piano/C4.mp3","piano/C5.mp3","piano/C6.mp3","piano/D2.mp3","piano/D3.mp3","piano/D4.mp3","piano/D5.mp3","piano/E1.mp3","piano/E2.mp3","piano/E3.mp3","piano/E4.mp3","piano/E5.mp3","piano/Fs1.mp3","piano/Fs2.mp3","piano/Fs3.mp3","piano/Fs4.mp3","piano/Fs5.mp3","piano/Gs1.mp3","piano/Gs2.mp3","piano/Gs3.mp3","piano/Gs4.mp3","piano/Gs5.mp3"], SOUNDS = 'mizan-sounds-1';
// the recorded sounds do not change from one version to the next: they are fetched once, and an update does not wait for them
const sounds = () => caches.open(SOUNDS).then(async (c) => { for (const f of KEEP) if (!(await c.match(f))) await c.add(f); }).catch(() => {});
self.addEventListener('install', (e) => e.waitUntil(caches.open(KEY).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('mizan-') && x !== KEY && x !== 'mizan-vision' && x !== SOUNDS).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'sounds') e.waitUntil(sounds()); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/v1/')) return;
  if (e.request.mode === 'navigate') { e.respondWith(caches.match('./', { ignoreSearch: true }).then((h) => h || fetch(e.request))); return; }
  // the hand tracker is large: it is fetched the first time a film is examined, then kept
  if (u.pathname.includes('/vision/')) { e.respondWith(caches.open('mizan-vision').then(async (c) => { const h = await c.match(e.request); if (h) return h; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; })); return; }
  if (u.pathname.includes('/piano/')) { e.respondWith(caches.open(SOUNDS).then(async (c) => { const h = await c.match(e.request); if (h) return h; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; })); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((h) => h || fetch(e.request)));
});
