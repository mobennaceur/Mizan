/* Finds drum strokes in a recording and tells low ones (dum) from high ones (tak), so a rhythm can be learned from a sound. */
import { type Biquad, biquad, median, resample, runBiquad } from './dsp.ts';
import type { HeardHit } from './iqa.ts';
const run = (c: Biquad[], x: Float32Array) => c.reduce((y, q) => runBiquad(y, q), x);
/** Power in short frames, not yet in decibels: what a stroke adds is the difference between after and before. */
const power = (x: Float32Array, hop: number) => { const n = Math.floor(x.length / hop), e = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop; j < (i + 1) * hop; j++) s += x[j] * x[j]; e[i] = s / hop + 1e-10; } return e; };
const dB = (v: number) => 10 * Math.log10(Math.max(1e-10, v)), at = (v: number[], q: number) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * q))] ?? -100;
export function drumHits(pcm: Float32Array, sr: number): HeardHit[] {
  const fs = 16000, x = sr === fs ? pcm : resample(pcm, sr, fs), hop = 64, step = hop / fs, lo = power(run([biquad('lp', 230, 0.7, fs), biquad('lp', 230, 0.7, fs), biquad('hp', 45, 0.7, fs)], x), hop), hi = power(run([biquad('hp', 1400, 0.7, fs), biquad('hp', 1400, 0.7, fs)], x), hop), n = hi.length, W = 8;
  // the ring of a dum hides a tak in the full sound but not in the upper band, and jingles hide a dum there but not in the lower one: both are watched
  const rise = (e: Float32Array, len: number) => { const r = new Float32Array(n); for (let i = W; i < n - len; i++) { let a = 0, b = 0; for (let j = i - W; j < i - 1; j++) a += e[j] / (W - 1); for (let j = i; j < i + len; j++) b = Math.max(b, e[j]); r[i] = dB(b) - dB(a); } return r; }, rh = rise(hi, 5), rl = rise(lo, 8), raw: { t: number; h: number; l: number }[] = [];
  const add = (e: Float32Array, i: number, len: number, keep: number) => { let a = 0, b = 0; for (let j = i - 6; j < i - 1; j++) a += e[j] / 5; for (let j = i; j < Math.min(n, i + len); j++) b = Math.max(b, e[j]); return dB(b - keep * a); };
  for (let i = W; i < n - 12; i++) {
    const s = Math.max(rh[i], 0.9 * rl[i]); if (s < 6) continue; let top = true; for (let j = Math.max(W, i - 7); j < Math.min(n, i + 9); j++) if (Math.max(rh[j], 0.9 * rl[j]) > s || (Math.max(rh[j], 0.9 * rl[j]) === s && j < i)) { top = false; break; } if (!top) continue;
    // the moment itself: where the power climbs the most
    let m = i, best = 0; for (let j = i - 3; j < i + 6; j++) { const d = (hi[j] - hi[j - 1]) / (hi[i + 2] + hi[i + 4] + 1e-9) + (0.4 * (lo[j] - lo[j - 1])) / (lo[i + 4] + lo[i + 7] + 1e-9); if (d > best) { best = d; m = j; } }
    raw.push({ t: m * step, h: add(hi, i, 9, 1), l: add(lo, i, 14, 0.8) });
  }
  if (!raw.length) return []; const ht = at(raw.map((r) => r.h), 0.93), lt = at(raw.map((r) => r.l), 0.93), quiet = (e: Float32Array) => { const c = Float32Array.from(e).sort(); return dB(c[Math.floor(c.length * 0.3)]); }, qh = quiet(hi), ql = quiet(lo), L = raw.filter((r) => (r.h > ht - 30 && r.h > qh + 8) || (r.l > lt - 14 && r.l > ql + 11)).filter((r) => Math.max(r.h, r.l) > -62);
  if (!L.length) return []; const kinds = (v: number[]) => { let a = at(v, 0.06), b = at(v, 0.94); for (let k = 0; k < 20; k++) { const m = (a + b) / 2, u = v.filter((x) => x <= m), w = v.filter((x) => x > m); if (u.length) a = u.reduce((p, x) => p + x, 0) / u.length; if (w.length) b = w.reduce((p, x) => p + x, 0) / w.length; } return { a, b, cut: (a + b) / 2 }; }, M = L.filter((r) => r.h > ht - 14 || r.l > lt - 7), d = M.map((r) => r.l - r.h);
  // the two families of strokes set the border between them; a low stroke is also about as low as the lowest ones are loud. On drums with jingles there is a third one, the jingles alone: then the other two are parted again
  const one = kinds(d), up = d.filter((x) => x > one.cut), two = kinds(up), low3 = up.filter((x) => x <= two.cut).length, deep = (t: boolean) => { const v = M.filter((r) => r.l - r.h > one.cut && (r.l - r.h > two.cut) === t).map((r) => r.l); return v.reduce((p, x) => p + x, 0) / Math.max(1, v.length); }, cut = one.b - one.a <= 5 ? 2 : one.b - one.a > 9 && two.b - two.a > 5 && deep(true) - deep(false) > 3 && low3 > up.length * 0.2 && low3 < up.length * 0.85 ? two.cut : one.cut, hh = at(L.filter((r) => r.l - r.h <= cut).map((r) => r.h), 0.85), ll = at(L.filter((r) => r.l - r.h > cut).map((r) => r.l), 0.85);
  return L.map((r) => { const low = r.l - r.h > cut && r.l > lt - 12, rel = low ? r.l - ll : r.h - hh; return { t: r.t, low, level: Math.max(0, Math.min(1, 1 + rel / 30)), rel }; });
}
/** Length of the cycle, from the gaps that come back most between strokes, near the length the player expects. */
export function cycleOf(h: HeardHit[], guess: number): number {
  const w = h.map((x) => 10 ** (Math.max(-20, Math.min(0, x.rel ?? 0)) / 20)); let best = guess, sc = -1;
  for (let c = guess * 0.8; c <= guess * 1.25; c *= 1.003) { let s = 0; for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) { const u = h[j].t - h[i].t, k = Math.round(u / c); if (k > 3) break; if (k < 1) continue; const e = Math.abs(u - k * c), tol = Math.max(0.03, 0.012 * c) * k; if (e < tol && h[i].low === h[j].low) s += ((1 - e / tol) / k) * w[i] * w[j]; } if (s > sc) { sc = s; best = c; } }
  return best;
}
/** Shift of the grid that puts the strokes closest to the slots, starting on a dum. */
export function startOf(h: HeardHit[], cyc: number, slots: number): number { const g = cyc / slots, few = h.filter((x) => x.t < h[0].t + 3.2 * cyc), w = (x: HeardHit) => 10 ** (Math.max(-20, Math.min(0, x.rel ?? 0)) / 20), dum = few.filter((x) => x.low && (x.rel ?? 0) > -8), first = dum.length ? dum : few; let best = first[0]?.t || 0, sc = -1e9; for (const a of first.slice(0, 12)) { let s = 0; for (const b of few) { const q = (b.t - a.t) / g, d = Math.abs(q - Math.round(q)); s += (0.25 - d) * w(b) * (b.low && ((Math.round(q) % slots) + slots) % slots === 0 ? 3 : 1); } s -= 0.001 * a.t; if (s > sc + 0.01) { sc = s; best = a.t; } } const off = few.map((b) => { const q = (b.t - best) / g; return (q - Math.round(q)) * g; }).filter((d) => Math.abs(d) < g * 0.3); return best + (off.length ? median(off) : 0); }
