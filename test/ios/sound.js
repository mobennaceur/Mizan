/* Which version gives sound on this simulated phone? It opens an account, then starts the metronome, a rhythm and a piece on the oud, and writes down whether the clock of the sound moves and how loud it is. */
(() => {
  const C = window.AudioContext, P = AudioNode.prototype.connect, wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], N = +(localStorage.__n || 0) + 1; localStorage.__n = N;
  const R = { launch: N, version: '', log: [] }; let mine = false; const ctxs = []; window.AudioContext = class extends C { constructor(o) { super(o); if (!mine) ctxs.push(this); } };
  AudioNode.prototype.connect = function (d, ...a) { const r = P.call(this, d, ...a), c = this.context; if (d === c.destination && !c.__an) { c.__an = c.createAnalyser(); c.__an.fftSize = 8192; P.call(this, c.__an); } return r; };
  const out = async () => { const data = JSON.stringify(R); try { await window.Capacitor.Plugins.Filesystem.writeFile({ path: 'sound' + N + '.json', data, directory: 'DOCUMENTS', encoding: 'utf8' }); } catch (e) { window.__no = String(e); } };
  const say = async (what, v) => { R.log.push([what, v, Math.round(performance.now())]); await out(); };
  const hear = async (c, ms = 2600) => { if (!c) return 'no output was made'; const a = c.currentTime, t = performance.now(), B = new Float32Array(8192); let top = 0, first = -1; while (performance.now() - t < ms) { await wait(60); if (first < 0 && c.currentTime > a) first = Math.round(performance.now() - t); if (c.__an) { c.__an.getFloatTimeDomainData(B); for (const v of B) if (!(Math.abs(v) <= top)) top = Number.isFinite(v) ? Math.abs(v) : 99; } } return { state: c.state, clock: +(c.currentTime - a).toFixed(2) + ' of ' + ((performance.now() - t) / 1000).toFixed(2) + ' s', first, peak: +top.toFixed(3), at: +c.currentTime.toFixed(2), base: c.baseLatency, lat: c.outputLatency, rate: c.sampleRate, session: navigator.audioSession?.type }; };
  const bare = () => { mine = true; const c = new window.AudioContext(); mine = false; const o = c.createOscillator(), g = c.createGain(); g.gain.value = 0.05; o.connect(g); g.connect(c.destination); o.start(); return c; };
  const until = async (f, ms, what) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await wait(60); } };
  const name = (b) => (b.getAttribute('aria-label') || b.innerText || '').trim(), seen = (e) => !!e && e.getClientRects().length > 0, btn = (n, x) => $$('button,[role=button]').filter(seen).find((b) => (x ? name(b) === n : name(b).includes(n))), tap = async (n, x) => { const b = await until(() => btn(n, x), 9000, 'button ' + n); b.scrollIntoView({ block: 'center' }); b.click(); await wait(350); };
  const type = (label, v) => { const f = $$('label.field').find((x) => x.innerText.trim().startsWith(label))?.querySelector('input'); f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); };
  const go = async (h) => { location.hash = '#/' + h; await wait(900); };
  addEventListener('load', async () => {
    try {
      let own = null; if (N === 2) { own = bare(); await say('a plain output before the app makes its own', await hear(own)); }
      if (N === 1) { await until(() => $('.gform'), 60000, 'the account'); if (btn('أكمل داخل المتصفح')) await tap('أكمل داخل المتصفح'); type('اسمك', 'سامي'); type('البريد', 'sami'); type('كلمة المرور', 'oud-2026-test'); await tap('أنشئ الحساب'); await until(() => $('.gcode'), 90000, 'the code'); $$('.toggle').find((x) => x.innerText.includes('حفظته')).click(); await wait(300); await tap('تابع'); await tap('ابدأ', true); }
      await until(() => $('.screen'), 60000, 'the first screen'); await wait(4000); R.version = document.documentElement.innerHTML.length + '';
      const at = () => ctxs.at(-1);
      if (N === 1) { await go('pieces'); await tap('أضف أول مقطوعة'); const i = await until(() => $$('.sheet input[type=file]')[2], 9000, 'the place for a file'), d = new DataTransfer(); d.items.add(new File([await (await fetch('walk.musicxml')).text()], 'walk.musicxml', { type: '' })); i.files = d.files; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); await until(() => location.hash.includes('card/'), 60000, 'the piece'); await wait(800); }
      await go('metro'); $('.go').click(); await say('the metronome', await hear(at())); await wait(200); ($('.go') || btn('أوقف'))?.click(); await wait(400);
      await go('rhythm/baladi'); $('.go').click(); await say('a rhythm', await hear(at(), 4000)); $('.go')?.click(); await wait(400);
      await go('piece/' + (await window.__mizan.all('pieces'))[0].id); await tap('تشغيل', true); await say('a piece on the oud', await hear(at(), 5000)); await tap('إيقاف مؤقت').catch(() => 0); await wait(300);
      const c = at(); if (c) { const h = await hear(c, 1200); if (parseFloat(h.clock) < 0.3) {
        const b = bare(); await say('a plain output beside the silent one', await hear(b)); await b.close();
        await Promise.race([c.suspend(), wait(3000)]); await say('put to sleep', c.state); await Promise.race([c.resume(), wait(3000)]); await say('woken again', await hear(c));
        try { navigator.audioSession.type = 'auto'; await say('session auto', await hear(c)); } catch (e) { await say('session', String(e)); } } }
      if (own) await say('the plain output at the end', await hear(own, 1200));
      try { await say('native mode', JSON.stringify(await Promise.race([window.Capacitor.Plugins.AudioMode?.set({ mode: 'play' }) ?? 'none', wait(4000)]) ?? 'no answer')); } catch (e) { await say('native mode', String(e?.message || e)); }
    } catch (e) { await say('stopped', String(e?.message || e)); }
    R.done = true; await out();
  });
})();
