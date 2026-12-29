/* Keeps the whole app on the phone, so it opens without a connection. Saved data is not here: it lives in the phone's database. */
const KEY = '__KEY__', FILES = __FILES__, KEEP = __KEEP__, SOUNDS = 'mizan-sounds-1';
// the recorded sounds do not change from one version to the next: they are fetched once, and an update does not wait for them
const sounds = () => caches.open(SOUNDS).then(async (c) => { for (const f of KEEP) if (!(await c.match(f))) await c.add(f); }).catch(() => {});
self.addEventListener('install', (e) => e.waitUntil(caches.open(KEY).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('mizan-') && x !== KEY && x !== 'mizan-vision' && x !== SOUNDS).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'sounds') e.waitUntil(sounds()); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/v1/')) return;
  // the app has one address. Any other one is a file, or a slip of the hand: it is fetched, and without a connection it leads back to the app, never to a page that has nothing to show
  if (e.request.mode === 'navigate') { const home = new URL('./', location.href).pathname; e.respondWith(u.pathname === home || u.pathname === home + 'index.html' ? caches.match('./', { ignoreSearch: true }).then((h) => h || fetch(e.request)) : fetch(e.request).catch(() => Response.redirect(home, 302))); return; }
  // the trackers of the hands and of the body, and the reader of letters, are large: they are fetched the first time they are needed, then kept
  if (/\/(vision|ocr)\//.test(u.pathname)) { e.respondWith(caches.open('mizan-vision').then(async (c) => { const h = await c.match(e.request); if (h) return h; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; })); return; }
  if (u.pathname.includes('/piano/')) { e.respondWith(caches.open(SOUNDS).then(async (c) => { const h = await c.match(e.request); if (h) return h; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; })); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((h) => h || fetch(e.request)));
});
