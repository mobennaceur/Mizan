// engine/hands.ts
function sidesOf(frames) {
  const xs = frames.flatMap((f) => f.hands.map((h) => (h.lm[0][0] + h.lm[9][0]) / 2));
  if (!xs.length) return { split: 0.5, two: false };
  let c1 = Math.min(...xs), c2 = Math.max(...xs);
  for (let k = 0; k < 12; k++) {
    const m = (c1 + c2) / 2, a = xs.filter((x) => x <= m), b = xs.filter((x) => x > m);
    if (a.length) c1 = a.reduce((s, x) => s + x, 0) / a.length;
    if (b.length) c2 = b.reduce((s, x) => s + x, 0) / b.length;
  }
  return { split: (c1 + c2) / 2, two: c2 - c1 > 0.14 };
}
function bends(w) {
  const d = (a, b) => [w[b].x - w[a].x, w[b].y - w[a].y, w[b].z - w[a].z], ang = (p, q) => {
    const n = Math.hypot(...p) * Math.hypot(...q);
    return n ? Math.acos(Math.max(-1, Math.min(1, (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / n))) * 180 / Math.PI : 0;
  };
  return [5, 9, 13, 17].map((k) => Math.round(ang(d(k, k + 1), d(k + 1, k + 2))));
}

// app/media.ts
var KIND = { mov: "video/quicktime", qt: "video/quicktime", mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", "3gp": "video/3gpp", m4a: "audio/mp4", aac: "audio/aac", mp3: "audio/mpeg", wav: "audio/wav", caf: "audio/x-caf", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", flac: "audio/flac", aif: "audio/aiff", aiff: "audio/aiff" };
function typed(f, or = "video/quicktime") {
  return f.type && f.type !== "application/octet-stream" ? f : f.slice(0, f.size, KIND[(f.name || "").split(".").pop().toLowerCase()] || or);
}

// app/vision/frames.ts
var wait = (ms) => new Promise((r) => setTimeout(r, ms));
var Film = class {
  v;
  f;
  u = "";
  tiny = document.createElement("canvas");
  seen = "";
  seenAt = -9;
  shown = -9;
  tells = false;
  silent = 0;
  mute = false;
  young = 0;
  constructor(f) {
    this.f = typed(f);
    this.tiny.width = 32;
    this.tiny.height = 18;
  }
  ev(n, ms) {
    const v = this.v;
    this.mute = false;
    return new Promise((r) => {
      const t = setTimeout(() => {
        this.mute = true;
        r(false);
      }, ms), end = (ok) => () => {
        clearTimeout(t);
        r(ok);
      };
      v.addEventListener(n, end(true), { once: true });
      v.addEventListener("error", end(false), { once: true });
    });
  }
  /** Phones that name the moment of every picture they put on show are believed; the others are watched for a picture that changes. */
  watch() {
    const v = this.v;
    this.shown = -9;
    this.tells = !!v.requestVideoFrameCallback && this.silent < 3;
    if (!this.tells) return;
    const f = (_, m) => {
      if (this.v !== v) return;
      this.shown = m.mediaTime;
      v.requestVideoFrameCallback(f);
    };
    v.requestVideoFrameCallback(f);
  }
  drop() {
    const v = this.v;
    if (!v) return;
    v.pause();
    v.removeAttribute("src");
    v.load();
    v.remove();
    const u = this.u;
    setTimeout(() => URL.revokeObjectURL(u), 5e3);
  }
  /** Opens the film, or opens it anew. A phone that has only just woken its film player can say nothing for a long while: it is asked a second time, and given longer. False when this phone cannot show it. */
  async open(ms = 9e3) {
    return await this.once(ms) || this.mute && this.once(2 * ms);
  }
  async once(ms) {
    this.drop();
    const v = this.v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    for (const a of ["muted", "playsinline"]) v.setAttribute(a, "");
    v.setAttribute("aria-hidden", "true");
    v.tabIndex = -1;
    v.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none";
    document.body.appendChild(v);
    this.u = URL.createObjectURL(this.f);
    const known = this.ev("loadedmetadata", ms);
    v.src = this.u;
    v.load();
    if (!await known || !v.videoWidth) return false;
    this.watch();
    try {
      await Promise.race([v.play(), wait(2e3)]);
    } catch {
    }
    v.pause();
    let s = this.sign();
    for (let k = 0, same = 0; k < 10 && same < 2; k++) {
      await wait(30);
      const n = this.sign();
      same = n === s ? same + 1 : 0;
      s = n;
    }
    this.seen = s;
    this.seenAt = v.currentTime;
    this.young = 0;
    return true;
  }
  get w() {
    return this.v.videoWidth;
  }
  get h() {
    return this.v.videoHeight;
  }
  get duration() {
    return isFinite(this.v?.duration) ? this.v.duration : 0;
  }
  /** Goes to a moment. False when the phone does not get there. */
  async at(t, ms = 2500) {
    for (let k = 0; ; k++) {
      const s = this.ev("seeked", ms);
      this.shown = -9;
      this.v.currentTime = Math.max(0, Math.min(t, (this.duration || t) - 0.05));
      if (await s) return true;
      if (k > 1 || !await this.open()) return false;
    }
  }
  /** A few dots of the picture on show, to tell one picture from the next. The sheet is one that is read often: another kind is kept by the graphics part of the machine, and some Safari cannot read it back at all. */
  sign() {
    const q = this.tiny.getContext("2d", { willReadFrequently: true });
    q.drawImage(this.v, 0, 0, 32, 18);
    const d = q.getImageData(0, 0, 32, 18).data;
    let s = "";
    for (let i = 0; i < d.length; i += 12) s += String.fromCharCode(d[i] + 1, d[i + 1] + 1);
    return s;
  }
  /** Draws the moment. The picture counts once the phone names its moment; when it is still the last picture then, the new one is given a tenth of a second to arrive. After opening, a film player is ahead of its own pictures: the first ones count only when they no longer change. Where the phone names nothing, a picture equal to the last one is not believed at once: the new one may still be on its way, and a slow phone
      is asked for the moment a second time. False when it is not certain that the picture belongs to the moment. */
  async draw(g, w, h) {
    const t = this.v.currentTime, t02 = performance.now(), names = this.tells;
    let s = "", sure = false, asked = 0, same = 0;
    const young = this.young++ < 4;
    for (let k = 0; ; k++) {
      s = this.sign();
      const told = Math.abs(this.shown - t) < 0.07, past = performance.now() - t02, other = s !== this.seen || Math.abs(t - this.seenAt) < 0.012;
      if (told) this.silent = 0;
      if (told && (other || ++same > 3) || other && (!this.tells || past > 700)) {
        sure = true;
        if (!told && this.tells && ++this.silent >= 3) this.tells = false;
        if (young) for (let q = 0, calm = 0; q < 12 && calm < 3; q++) {
          await wait(40);
          const n = this.sign();
          calm = n === s ? calm + 1 : 0;
          s = n;
        }
        break;
      }
      if (past > (this.tells ? 1600 : 420)) {
        if (this.tells && ++this.silent >= 3) this.tells = false;
        break;
      }
      if (past > 260 * (asked + 1) && asked < 2) {
        asked++;
        const e = this.ev("seeked", 700);
        this.v.currentTime = t + 2e-3 * asked;
        await e;
      } else await wait(k < 2 ? 25 : 50);
    }
    this.seen = s;
    this.seenAt = t;
    g.drawImage(this.v, 0, 0, w, h);
    return sure || !names;
  }
  close() {
    this.drop();
  }
};

// app/vision/track.ts
var loading = null;
function load() {
  return loading ??= new Promise((ok, bad) => {
    const g = globalThis;
    if (g.Hands) return ok(g.Hands);
    const s = document.createElement("script"), base = new URL("vision/", document.baseURI).href;
    s.src = base + "hands.js";
    s.onload = () => g.Hands ? ok(g.Hands) : bad(new Error("hands"));
    s.onerror = () => {
      loading = null;
      bad(new Error("hands"));
    };
    document.head.appendChild(s);
  });
}
function draws() {
  try {
    const c = document.createElement("canvas"), g = c.getContext("webgl2") || c.getContext("webgl"), ok = !!g && !g.isContextLost() && !!g.getContextAttributes();
    if (ok) g.getExtension("WEBGL_lose_context")?.loseContext();
    return ok;
  } catch {
    return false;
  }
}
function watchDrawing(gl) {
  const undo = [];
  for (const C of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas]) {
    const P = C?.prototype, f = P?.getContext;
    if (!f) continue;
    P.getContext = function(k, ...a) {
      const g = f.call(this, k, ...a);
      if (g && /webgl/.test(k) && !gl.some((q) => q.g === g)) {
        const q = { g, n: 0 };
        gl.push(q);
        for (const m of ["drawArrays", "drawElements"]) {
          const d = g[m];
          try {
            g[m] = function(...x) {
              q.n++;
              return d.apply(g, x);
            };
          } catch {
          }
        }
      }
      return g;
    };
    undo.push(() => {
      P.getContext = f;
    });
  }
  return () => undo.forEach((u) => u());
}
var LIMIT = 6e4;
async function trackHands(film, all, less, onP, stop, limit = LIMIT) {
  const Hands = await load(), base = new URL("vision/", document.baseURI).href;
  let got = null, h = null, spare = 2, born = 0;
  const gl = [], gone = () => {
    const u = gl.reduce((a, b) => b.n > a.n ? b : a, { g: null, n: 0 });
    return u.n > 0 && u.g.isContextLost();
  };
  const start = async () => {
    born++;
    gl.length = 0;
    const back = watchDrawing(gl);
    try {
      h = new Hands({ locateFile: (f) => base + (/\.(data|tflite|binarypb)$/.test(f) ? f + ".wasm" : f) });
      h.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: 0.45, minTrackingConfidence: 0.45, selfieMode: false });
      h.onResults((r) => {
        got = r;
      });
      await cap2(Promise.resolve(h.initialize?.()), 12e4);
    } finally {
      back();
    }
  }, end = async () => {
    try {
      await h?.close?.();
    } catch {
    }
    h = null;
  };
  const cap2 = (p, ms) => new Promise((ok, bad) => {
    const t = setTimeout(() => bad(new Error("silent")), ms);
    p.then(() => {
      clearTimeout(t);
      ok();
    }, (e) => {
      clearTimeout(t);
      bad(e);
    });
  });
  const sure = async (f) => {
    for (; ; ) {
      try {
        if (!h) await start();
        return await f();
      } catch (e) {
        if (!spare--) throw e;
        await end();
        for (let k = 0; k < 12; k++) {
          await new Promise((r) => setTimeout(r, 700));
          if (draws()) break;
        }
      }
    }
  };
  const v = new Film(film);
  try {
    if (!await v.open()) throw new Error("film");
    const k = Math.min(1, 640 / Math.max(v.w, v.h)), c = document.createElement("canvas");
    c.width = Math.round(v.w * k);
    c.height = Math.round(v.h * k);
    const g = c.getContext("2d", { willReadFrequently: true }), frames = [];
    await sure(async () => {
    });
    const cost = [], t02 = performance.now();
    let times = all, slow = 0, vague = 0, age = born;
    const blind = () => {
      while (frames.length && !frames[frames.length - 1].hands.length) frames.pop();
    };
    for (let i = 0; i < times.length && !stop.on && !stop.off?.aborted; i++) {
      const a = performance.now();
      if (a - t02 > 1.5 * limit) break;
      if (!await v.at(times[i])) {
        if (++slow > 4) break;
        continue;
      }
      if (!await v.draw(g, c.width, c.height)) {
        if (++vague > 8) break;
        continue;
      }
      got = null;
      try {
        await sure(() => cap2(h.send({ image: c }), 3e4).then(() => {
          if (gone()) throw new Error("lost");
        }));
      } catch (e) {
        blind();
        if (frames.length < 48) throw e;
        break;
      }
      if (born !== age) {
        age = born;
        if (frames.length && !frames[frames.length - 1].hands.length) {
          blind();
          const last = frames.length ? frames[frames.length - 1].t : -1;
          for (i = -1; i + 1 < times.length && times[i + 1] <= last; ) i++;
          continue;
        }
      }
      const r = got, hands = (r?.multiHandLandmarks || []).map((lm, j) => ({ side: r.multiHandedness?.[j]?.label === "Left" ? "L" : "R", score: r.multiHandedness?.[j]?.score ?? 0.5, lm: lm.map((p) => [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4]), ...r.multiHandWorldLandmarks?.[j]?.length === 21 ? { fx: bends(r.multiHandWorldLandmarks[j]) } : {} }));
      frames.push({ t: times[i], hands });
      onP((i + 1) / times.length);
      cost.push(performance.now() - a);
      if (cost.length === 12) {
        const one = cost.slice(3).sort((x, y) => x - y)[4], room = Math.floor(limit / one);
        if (times.length > room) {
          const next = less(room).filter((t) => t > times[i] + 0.012);
          if (!next.length) throw new Error("slow");
          times = [...times.slice(0, i + 1), ...next];
        }
      }
      await new Promise((q) => setTimeout(q, 6));
    }
    if (!frames.length && !stop.on && !stop.off?.aborted) throw new Error("film");
    return { frames, aspect: c.width / c.height };
  } finally {
    await end();
    v.close();
  }
}

// engine/neck.ts
function neckLine(g, w, h, a, b, size) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  if (!(size > 6) || L < 1.7 * size) return null;
  const t02 = Math.atan2(dy, Math.abs(dx)), side = Math.sign(dx) || 1, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, U = Math.max(0.55 * size, L / 2 - 0.62 * size), V = Math.round(0.95 * size), du = Math.max(1, U / 45);
  const at = (x, y) => {
    if (x < 0 || y < 0 || x > w - 2 || y > h - 2) return NaN;
    const ix = x | 0, iy = y | 0, ax = x - ix, ay = y - iy, k = iy * w + ix;
    return (g[k] * (1 - ax) + g[k + 1] * ax) * (1 - ay) + (g[k + w] * (1 - ax) + g[k + w + 1] * ax) * ay;
  };
  const sharp = (th) => {
    const c2 = Math.cos(th), s2 = Math.sin(th), P = [];
    for (let v = -V; v <= V; v++) {
      let sum = 0, n = 0;
      for (let u = -U; u <= U; u += du) {
        const q = at(mx + side * u * c2 - side * v * s2, my + u * s2 + v * c2);
        if (q === q) {
          sum += q;
          n++;
        }
      }
      P.push(n > 1.2 * U / du ? sum / n : NaN);
    }
    let e = 0, m = 0, k = 0;
    for (let i = 1; i < P.length; i++) {
      const d = P[i] - P[i - 1];
      if (d === d) {
        e += d * d;
        m += d * d * (i - 0.5 - V);
        k++;
      }
    }
    return { e: k > V ? e / k : 0, v: e ? m / e : 0 };
  };
  const D = Math.PI / 180, all = [];
  for (let q = -26; q <= 26; q += 2) all.push({ th: t02 + q * D, ...sharp(t02 + q * D) });
  const mid = [...all].sort((x, y) => x.e - y.e)[all.length >> 1].e;
  let best = all.reduce((x, y) => y.e > x.e ? y : x);
  if (best.e < 0.35 || Math.abs(best.th - t02) > 25 * D) return null;
  for (const step of [1, 0.5, 0.25]) for (const k of [-1, 1]) {
    const th = best.th + k * step * D, r = sharp(th);
    if (r.e > best.e) best = { th, ...r };
  }
  const clear = best.e / Math.max(0.05, mid);
  if (clear < 2.2) return null;
  const c = Math.cos(best.th), s = Math.sin(best.th), px = mx - side * best.v * s, py = my + best.v * c, end = (u) => [Math.round((px + side * u * c) / w * 1e4) / 1e4, Math.round((py + u * s) / h * 1e4) / 1e4];
  return { deg: Math.round(-best.th / D * 10) / 10 || 0, clear: Math.round(clear * 10) / 10, from: end(-U), to: end(U) };
}

// app/vision/body.ts
var loading2 = null;
function load2() {
  return loading2 ??= new Promise((ok, bad) => {
    const g = globalThis;
    if (g.Pose) return ok(g.Pose);
    const s = document.createElement("script");
    s.src = new URL("vision/", document.baseURI).href + "pose.js";
    s.onload = () => g.Pose ? ok(g.Pose) : bad(new Error("pose"));
    s.onerror = () => {
      loading2 = null;
      bad(new Error("pose"));
    };
    document.head.appendChild(s);
  });
}
var cap = (p, ms) => new Promise((ok, bad) => {
  const t = setTimeout(() => bad(new Error("silent")), ms);
  p.then((v) => {
    clearTimeout(t);
    ok(v);
  }, (e) => {
    clearTimeout(t);
    bad(e);
  });
});
async function seer() {
  const Pose = await cap(load2(), 6e4), base = new URL("vision/", document.baseURI).href, h = new Pose({ locateFile: (f) => base + (/\.(data|tflite|binarypb)$/.test(f) ? f + ".wasm" : f) });
  let got = null;
  h.setOptions({ modelComplexity: 1, smoothLandmarks: false, enableSegmentation: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5, selfieMode: false });
  h.onResults((r) => {
    got = r;
  });
  await cap(Promise.resolve(h.initialize?.()), 12e4);
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  return { look: async (c) => {
    got = null;
    await cap(h.send({ image: c }), 3e4);
    const L = got?.poseLandmarks;
    return L?.length >= 25 ? L.slice(0, 25).map((p) => [r4(p.x), r4(p.y), r4(p.visibility ?? 0)]) : null;
  }, close: async () => {
    try {
      await h.close();
    } catch {
    }
  } };
}
var LIMIT2 = 4e4;
async function trackBody(film, duration, hands, onP, stop, limit = LIMIT2) {
  const v = new Film(film), out = [], off = () => stop.on || stop.off?.aborted;
  let eye = null, blind;
  const S = sidesOf(hands);
  try {
    if (!await v.open()) throw new Error("film");
    const k = Math.min(1, 640 / Math.max(v.w, v.h)), c = document.createElement("canvas");
    c.width = Math.round(v.w * k);
    c.height = Math.round(v.h * k);
    const g = c.getContext("2d", { willReadFrequently: true }), w = c.width, h = c.height, grey = new Uint8Array(w * h), n = Math.max(6, Math.min(90, Math.floor(duration - 0.6))), t02 = performance.now();
    let times = Array.from({ length: n }, (_, i) => 0.4 + i * (duration - 0.8) / Math.max(1, n - 1)), none = 0;
    const cost = [];
    try {
      eye = await seer();
    } catch (e) {
      blind = e?.message || "pose";
    }
    for (let i = 0; i < times.length && !off(); i++) {
      const a = performance.now(), t = times[i];
      if (a - t02 > 1.6 * limit) break;
      if (!await v.at(t) || !await v.draw(g, w, h)) continue;
      const D = g.getImageData(0, 0, w, h).data;
      for (let q = 0, z = 0; q < grey.length; q++, z += 4) grey[q] = D[z] * 77 + D[z + 1] * 150 + D[z + 2] * 29 >> 8;
      const at = [0, 1].map((s) => {
        let b = null;
        for (const f of hands) {
          const d = Math.abs(f.t - t);
          if (d > 1.6 || b && b.d <= d) continue;
          for (const q of f.hands) {
            const x = (q.lm[0][0] + q.lm[9][0]) / 2;
            if ((S.two && x > S.split ? 1 : 0) !== s) continue;
            let X = 0, Y = 0;
            for (const j of [0, 5, 9, 13, 17]) {
              X += q.lm[j][0] * w / 5;
              Y += q.lm[j][1] * h / 5;
            }
            b = { d, x: X, y: Y, n: Math.hypot((q.lm[0][0] - q.lm[9][0]) * w, (q.lm[0][1] - q.lm[9][1]) * h) };
          }
        }
        return b;
      }), [L, R] = at;
      const neck = S.two && L && R ? neckLine(grey, w, h, [L.x, L.y], [R.x, R.y], (L.n + R.n) / 2) : null;
      let p = null;
      if (eye) try {
        p = await eye.look(c);
      } catch (e) {
        blind = e?.message || "lost";
        await eye.close();
        eye = null;
      }
      if (p) none = 0;
      else if (eye && ++none >= 12 && !out.some((f) => f.p)) {
        await eye.close();
        eye = null;
      }
      out.push({ t, p, neck });
      onP((i + 1) / times.length);
      cost.push(performance.now() - a);
      if (cost.length === 8) {
        const one = [...cost.slice(2)].sort((x, y) => x - y)[3], room = Math.floor(limit / one);
        if (times.length > room) {
          const m = Math.max(12, room), from = times[i], left = Array.from({ length: Math.max(1, m - i - 1) }, (_, q) => from + (q + 1) * (duration - 0.4 - from) / Math.max(1, m - i - 1));
          times = [...times.slice(0, i + 1), ...left];
        }
      }
      await new Promise((q) => setTimeout(q, 6));
    }
    return { frames: out, aspect: w / h, ...blind ? { blind } : {} };
  } finally {
    await eye?.close();
    v.close();
  }
}

// ../../../tmp/eyes/eyes.ts
var t0 = performance.now();
var say = (s) => {
  document.body.append(Object.assign(document.createElement("pre"), { textContent: s }));
  return fetch("/say", { method: "POST", body: Math.round(performance.now() - t0) + " " + s }).catch(() => {
  });
};
for (const k of ["warn", "error"]) {
  const f = console[k];
  console[k] = (...a) => {
    say(k + ": " + a.map((x) => x && x.stack || String(x)).join(" ").slice(0, 300));
    f.apply(console, a);
  };
}
addEventListener("error", (e) => say("ERR " + e.message));
addEventListener("unhandledrejection", (e) => say("REJ " + (e.reason && e.reason.stack || e.reason)));
(async () => {
  await say("UA " + navigator.userAgent);
  const gl = {};
  for (const k of ["webgl2", "webgl"]) {
    const g = document.createElement("canvas").getContext(k), d = g && !g.isContextLost() && g.getExtension("WEBGL_debug_renderer_info");
    gl[k] = g ? g.isContextLost() ? "lost" : String(g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER)) + " " + g.getParameter(g.VERSION) : null;
  }
  await say("GL " + JSON.stringify(gl));
  const film = await (await fetch("sit.mov")).blob();
  await say("film " + film.size);
  const times = Array.from({ length: 24 }, (_, i) => 0.5 + i * 0.5), stop = { on: false };
  let hands = [];
  try {
    const a = performance.now(), r = await trackHands(film, times, (m) => times.slice(0, m), () => {
    }, stop);
    hands = r.frames;
    await say("HANDS " + JSON.stringify({ pictures: r.frames.length, seen: r.frames.map((f) => f.hands.length).join(""), aspect: r.aspect, ms: Math.round(performance.now() - a) }));
  } catch (e) {
    await say("HANDS failed: " + (e && e.stack || e));
  }
  try {
    const a = performance.now(), r = await trackBody(film, 13, hands, () => {
    }, stop);
    await say("BODY " + JSON.stringify({ pictures: r.frames.length, blind: r.blind, first: JSON.stringify(r.frames[0] ?? null).slice(0, 700), ms: Math.round(performance.now() - a) }));
  } catch (e) {
    await say("BODY failed: " + (e && e.stack || e));
  }
  await say("END");
})();
