/* Finds drum strokes in a recording and tells low ones (dum) from high ones (tak), so a rhythm can be learned from a sound. */
import { type Biquad, biquad, median, resample, runBiquad } from './dsp.ts';
import type { HeardHit } from './iqa.ts';
const run = (c: Biquad[], x: Float32Array) => c.reduce((y, q) => runBiquad(y, q), x);
const env = (x: Float32Array, hop: number) => { const n = Math.floor(x.length / hop), e = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop; j < (i + 1) * hop; j++) s += x[j] * x[j]; e[i] = 10 * Math.log10(s / hop + 1e-10); } return e; };
export function drumHits(pcm: Float32Array, sr: number): HeardHit[] {
  const fs = 16000, x = sr === fs ? pcm : resample(pcm, sr, fs), hop = 64, step = hop / fs, all = env(x, hop), lo = env(run([biquad('lp', 190, 0.7, fs), biquad('lp', 190, 0.7, fs)], x), hop), hi = env(run([biquad('hp', 900, 0.7, fs)], x), hop), n = all.length, w = Math.round(0.03 / step), rise = new Float32Array(n);
  // the ring of a dum hides a tak in the full sound but not in the upper band, so both are watched
  const up = (e: Float32Array, floor: number) => { for (let i = w; i < n - 2; i++) { let a = 0, b = -200; for (let j = i - w; j < i - 1; j++) a += e[j] / (w - 1); for (let j = i; j < Math.min(n, i + 6); j++) b = Math.max(b, e[j]); if (b > floor) rise[i] = Math.max(rise[i], b - a); } }; const hs = [...hi].sort((a, b) => a - b)[Math.floor(n * 0.995)] ?? -90; up(all, -200); for (let i = w; i < n - 2; i++) if (rise[i] > 0) { let a = 0, b = -200; for (let j = i - w; j < i - 1; j++) a += hi[j] / (w - 1); for (let j = i; j < Math.min(n, i + 6); j++) b = Math.max(b, hi[j]); if (b - a < 4) rise[i] = 0; } up(hi, hs - 30);
  const top = [...all].sort((a, b) => a - b)[Math.floor(n * 0.995)] ?? -90, raw: { t: number; pk: number; d: number; lr: number }[] = [];
  for (let i = w; i < n - 2; i++) {
    if (rise[i] < 8 || rise[i] < rise[i - 1] || rise[i] <= rise[i + 1]) continue; let pk = -200, L = -200, H = -200, L0 = 0; for (let j = i; j < Math.min(n, i + 14); j++) { pk = Math.max(pk, all[j]); L = Math.max(L, lo[j]); H = Math.max(H, hi[j]); } if (pk < top - 30) continue; for (let j = Math.max(0, i - 6); j < i; j++) L0 = Math.min(L0, lo[j]);
    const q = { t: (i + 3) * step, pk, d: L - H, lr: L - L0 }, p = raw[raw.length - 1]; if (p && q.t - p.t < 0.06) { if (pk > p.pk + 4) raw[raw.length - 1] = { ...q, t: p.t }; continue; } raw.push(q);
  }
  // the two families of strokes set the border between them; a low stroke also has to add low energy of its own
  const d = raw.map((r) => r.d); let a = Math.min(...d), b = Math.max(...d); for (let k = 0; k < 20; k++) { const m = (a + b) / 2, x = d.filter((v) => v <= m), y = d.filter((v) => v > m); if (x.length) a = x.reduce((p, v) => p + v, 0) / x.length; if (y.length) b = y.reduce((p, v) => p + v, 0) / y.length; } const cut = b - a > 7 ? (a + b) / 2 : 2;
  const out: HeardHit[] = raw.map((r) => ({ t: r.t, low: r.d > cut && r.lr > 5, level: Math.max(0, Math.min(1, (r.pk - top + 30) / 30)) }));
  return out;
}
/** Length of the cycle, from the gaps that come back most between strokes, near the length the player expects. */
export function cycleOf(h: HeardHit[], guess: number): number { let best = guess, sc = -1; for (let c = guess * 0.8; c <= guess * 1.25; c *= 1.003) { let s = 0; for (const a of h) for (const b of h) { const k = Math.round((b.t - a.t) / c); if (k < 1 || k > 3) continue; const d = Math.abs(b.t - a.t - k * c); if (d < 0.03 * k && a.low === b.low) s += (1 - d / (0.03 * k)) / k; } if (s > sc) { sc = s; best = c; } } return best; }
/** Shift of the grid that puts the strokes closest to the slots, starting on a dum. */
export function startOf(h: HeardHit[], cyc: number, slots: number): number { const g = cyc / slots, dum = h.filter((x) => x.low), first = dum.length ? dum : h; let best = first[0]?.t || 0, sc = -1e9; for (const a of first.slice(0, 12)) { let s = 0; for (const b of h) { const q = (b.t - a.t) / g, d = Math.abs(q - Math.round(q)); s += (0.25 - d) * (b.low && ((Math.round(q) % slots) + slots) % slots === 0 ? 3 : 1); } s -= 0.001 * a.t; if (s > sc + 0.01) { sc = s; best = a.t; } } const off = h.map((b) => { const q = (b.t - best) / g; return (q - Math.round(q)) * g; }).filter((d) => Math.abs(d) < g * 0.3); return best + (off.length ? median(off) : 0); }
