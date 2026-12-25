/* only in the trial copy: tells the local server when the page and its archive answer */
(() => {
  const T0 = Date.now(), say = (m) => { try { fetch('log?' + encodeURIComponent(Math.round((Date.now() - T0) / 100) / 10 + ' ' + m), { cache: 'no-store', keepalive: true }).catch(() => {}); } catch { /* none */ } };
  say('page opens, standalone ' + navigator.standalone + ', controlled ' + !!navigator.serviceWorker?.controller);
  let last = performance.now(); setInterval(() => { const n = performance.now(), g = n - last; last = n; if (g > 2500) say('the page stood still for ' + Math.round(g) + ' ms'); }, 500);
  const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function (n, ...a) { const t = Date.now(), q = o.call(this, n, ...a), w = setTimeout(() => say('open ' + n + ' has no answer after 5 s'), 5000); for (const e of ['success', 'error', 'blocked']) q.addEventListener(e, () => { clearTimeout(w); const ms = Date.now() - t; if (ms > 1500 || e !== 'success') say('open ' + n + ' ' + e + ' after ' + ms + ' ms'); }); return q; };
  const T = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function (s, m, ...a) { const b = Date.now(), t = T.call(this, s, m, ...a), w = setTimeout(() => say((m || 'read') + ' ' + [].concat(s).join('+') + ' has no answer after 5 s'), 5000); for (const e of ['complete', 'error', 'abort']) t.addEventListener(e, () => { clearTimeout(w); const ms = Date.now() - b; if (ms > 1500 || e !== 'complete') say((m || 'read') + ' ' + [].concat(s).join('+') + ' ' + e + ' after ' + ms + ' ms'); }); return t; };
  for (const f of ['deriveBits', 'deriveKey', 'encrypt', 'decrypt', 'wrapKey', 'unwrapKey', 'importKey']) { const C = SubtleCrypto.prototype, g = C[f]; if (g) C[f] = function (...a) { const b = Date.now(), p = g.apply(this, a); p.then(() => { const ms = Date.now() - b; if (ms > 1500) say(f + ' took ' + ms + ' ms'); }, () => {}); return p; }; }
  document.addEventListener('submit', () => say('the form is sent'), true); document.addEventListener('click', (e) => say('click ' + ((e.target.getAttribute?.('aria-label') || e.target.innerText || e.target.tagName) + '').trim().slice(0, 30)), true);
  let was = ''; setInterval(() => { const h = (document.querySelector('.gform h1,.gform h2,main h1')?.innerText || document.querySelector('h1,h2')?.innerText || '').trim().slice(0, 40); if (h !== was) { was = h; say('shows «' + h + '» at ' + location.hash); } }, 400);
  addEventListener('error', (e) => say('error ' + e.message)); addEventListener('unhandledrejection', (e) => say('rejection ' + (e.reason?.message || e.reason)));
  navigator.serviceWorker?.ready.then(() => say('the offline copy is ready'));
  setInterval(() => say('beat'), 5000);
})();
