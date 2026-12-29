/* Hearing: plucks and their pitches in a recording, the metronome grid when there is one, and helpers for exact onset times.
   Works on mono samples, no DOM. Every long loop yields, so it can also run on the main thread. */
import { biquad, filtfilt, findPeaks, magnitude, medfilt, median, movingAverage, resample } from './dsp.ts';

export const pause = () => new Promise<void>((r) => setTimeout(r, 0));
export const db10 = (v: number) => 10 * Math.log10(v + 1e-10);

/** Energy of a band in dB, 1 ms steps, zero phase. The 200-1000 Hz band is used to place onsets exactly. */
export function bandEnergy(x16: Float32Array, lo = 200, hi = 1000): Float32Array {
  const bp = filtfilt(x16, [biquad('hp', lo, 0.707, 16000), biquad('lp', hi, 0.707, 16000)]), p = new Float32Array(bp.length);
  for (let i = 0; i < p.length; i++) p[i] = bp[i] * bp[i];
  const s = movingAverage(movingAverage(p, 160), 160), n = Math.floor(bp.length / 16), e = new Float32Array(n);
  for (let k = 0; k < n; k++) e[k] = db10(s[k * 16]);
  return e;
}
export function riseOf(e: Float32Array, half: number): Float32Array { const n = e.length, r = new Float32Array(n); for (let k = half; k < n - half; k++) r[k] = e[k + half] - e[k - half]; return r; }
/** Smoothed slope in dB per ms (Savitzky-Golay 9, 2). */
export function slopeOf(e: Float32Array): Float32Array {
  const c = [-21, 14, 39, 54, 59, 54, 39, 14, -21], n = e.length, s = new Float32Array(n), g = new Float32Array(n);
  for (let k = 4; k < n - 4; k++) { let a = 0; for (let j = 0; j < 9; j++) a += c[j] * e[k - 4 + j]; s[k] = a / 231; }
  for (let k = 1; k < n - 1; k++) g[k] = (s[k + 1] - s[k - 1]) / 2;
  return g;
}
/** Steepest rise near t: the moment of the pluck, to the millisecond. */
export function exactOnset(slope: Float32Array, t: number, w = 0.022): number {
  const a = Math.max(0, Math.round((t - w) * 1000)), b = Math.min(slope.length - 1, Math.round((t + w) * 1000)); let bi = a;
  for (let k = a; k <= b; k++) if (slope[k] > slope[bi]) bi = k; return bi / 1000;
}

/** The moment the string itself comes in: when the partials of its own pitch (f, in hertz) are half way up, near t. A drum struck a little earlier has the steeper rise,
    but not these partials. Null when none of them grows there. */
export function ownOnset(x8: Float32Array, f: number, t: number): number | null {
  const F = 8000, W = 88, a0 = Math.round((t - 0.06) * F), n = Math.round(0.15 * F), T: [number, number][] = [], len = n + 2 * W + 1, re = new Float64Array(len), im = new Float64Array(len), g = Float64Array.from({ length: 2 * W + 1 }, (_, j) => 0.5 + 0.5 * Math.cos((Math.PI * (j - W)) / W));
  const mid = (A: Float64Array, a: number, b: number) => { const s = A.slice(a, b).sort(); return s[s.length >> 1]; };
  for (let h = 1; h <= 8 && h * f < 3300; h++) {
    const w = (2 * Math.PI * h * f) / F, A = new Float64Array(151); for (let i = 0; i < len; i++) { const v = x8[a0 - W + i] || 0; re[i] = v * Math.cos(w * i); im[i] = v * Math.sin(w * i); }
    for (let k = 0; k <= 150; k++) { let r = 0, q = 0; for (let j = 0; j <= 2 * W; j++) { r += re[k * 8 + j] * g[j]; q += im[k * 8 + j] * g[j]; } A[k] = Math.hypot(r, q); }
    const hi = mid(A, 92, 135), lo = mid(A, 8, 34); if (hi < 1.6 * lo) continue; const half = (hi + lo) / 2; let k = 100; while (k > 0 && A[k] > half) k--; if (k > 0) T.push([(k + (half - A[k]) / (A[k + 1] - A[k] || 1)) / 1000 - 0.06 + t, hi - lo]);
  }
  T.sort((a, b) => a[0] - b[0]); const all = T.reduce((s, v) => s + v[1], 0); let c = 0; for (const [q, w] of T) { c += w; if (c >= all / 2) return q - 0.0044; } return null; // half way up is a few thousandths after the pluck
}

/* ---------- metronome clicks ---------- */
export interface Grid { period: number; phi: number; frac: number; bpm: number; perBeat: number; heard?: number[] }
/** Looks for clicks above the range of the strings that repeat at the given tempo (within 6 %), at the beat or its divisions. */
export function clickGrid(x16: Float32Array, bpm: number, beatsPerBar: number): Grid | null {
  const hp = filtfilt(x16, [biquad('hp', 4000, 0.707, 16000), biquad('lp', 7500, 0.707, 16000)]), a = new Float32Array(hp.length);
  for (let i = 0; i < a.length; i++) a[i] = Math.abs(hp[i]);
  const env = movingAverage(a, 32), sub: number[] = []; for (let i = 0; i < env.length; i += 16) sub.push(env[i]);
  const med = median(sub) || 1e-9, pk = findPeaks(env, med * 5, 960), T = pk.map((i) => i / 16000), H = pk.map((i) => Math.min(env[i] / med, 40));
  if (T.length < 10) return null;
  const beat = 60 / bpm, res: { s: number; p: number; phi: number; div: number }[] = [];
  for (const div of [4, 3, 2, 1, 1 / beatsPerBar]) {
    let best: any = null;
    for (let sc = 0.94; sc <= 1.0601; sc += 0.0005) {
      const p = (beat / div) * sc, NB = 200, h = new Float64Array(NB);
      for (let i = 0; i < T.length; i++) { const b = Math.floor(((T[i] % p) / p) * NB) % NB; for (let d = -3; d <= 3; d++) h[(b + d + NB) % NB] += H[i] * Math.exp(-0.5 * (d / 1.6) ** 2); }
      let bi = 0; for (let b = 1; b < NB; b++) if (h[b] > h[bi]) bi = b;
      if (!best || h[bi] > best.s) best = { s: h[bi], p, phi: ((bi + 0.5) / NB) * p, div };
    }
    res.push(best);
  }
  const top = Math.max(...res.map((r) => r.s)); const pick = res.slice().reverse().find((r) => r.s >= 0.9 * top)!; // coarsest grid holding nearly all clicks
  const total = Math.floor((x16.length / 16000 - pick.phi) / pick.p); let hit = 0, sw = 0, sd = 0;
  for (let k = 0; k < total; k++) { const g = pick.phi + k * pick.p; for (let i = 0; i < T.length; i++) if (Math.abs(T[i] - g) < 0.012) { hit++; break; } }
  const frac = hit / Math.max(1, total); if (frac < 0.4) return null;
  // the grid must also explain most clicks: plectrum noise falls anywhere
  let on = 0, all = 0; for (let i = 0; i < T.length; i++) { const d = T[i] - (pick.phi + Math.round((T[i] - pick.phi) / pick.p) * pick.p); all += H[i]; if (Math.abs(d) < 0.012) { on += H[i]; sw += H[i]; sd += H[i] * d; } }
  if (on / all < 0.45) return null;
  return { period: pick.p, phi: pick.phi + (sw ? sd / sw : 0), frac, bpm: 60 / (pick.p * pick.div), perBeat: pick.div, heard: T };
}
/** A steady player's own attacks can look like a click. A real one is also heard where no string is plucked. */
export function ownNoise(g: Grid, plucks: number[], dur: number): boolean { let lone = 0, hit = 0; for (let t = g.phi % g.period; t < dur - 0.05; t += g.period) { if (plucks.some((p) => Math.abs(p - t) < 0.05)) continue; lone++; if (g.heard!.some((x) => Math.abs(x - t) < 0.012)) hit++; } return lone >= 5 && hit / lone < 0.5; }

/* ---------- plucks ---------- */
export interface Pluck {
  t: number;        // seconds
  rise: number;     // dB, how clearly it starts
  sal: Float32Array;// evidence for each pitch bin, 0..1 relative to the best bin
  top: number;      // cents of the best pitch
  conf: number;     // 0..1, how much one pitch stands out
  level: number;    // dB of the note body
  fresh: number;    // dB of the energy that was not there just before
  tone: number;     // 0..1, share of that new energy sitting on the partials of the best pitch: high for a string alone, low for a click or a drum
  broad: number;    // 0..1, how well a pitch in the middle of the row would do: low for a string, whose partials fit few pitches, high for a skin or a cymbal
  deep: number;     // 0..1, share of the first partial among the first ten: a big drum is nearly nothing else, a low string of an oud has most of its sound above it
  harm: number;     // 0..1, how many partials of the best pitch stand out as narrow peaks: a string has a ladder of them, a drum one or two. Holds when a drum falls on the same moment
}
export interface Hearing { plucks: Pluck[]; loCents: number; binCents: number; bins: number; dur: number; x8: Float32Array; energy: Float32Array; slope: Float32Array; noise: number; peakDb: number; clip: number; f0: Float64Array }

const FS8 = 8000;
/** Finds every pluck and scores the pitches it may carry between loCents and hiCents (cents above MIDI 0). */
export async function listen(x16: Float32Array, loCents: number, hiCents: number, a4: number, onProgress: (p: number) => void = () => {}): Promise<Hearing> {
  const x8 = resample(x16, 16000, FS8), dur = x16.length / 16000;
  const energy = bandEnergy(x16), slope = slopeOf(energy), rise = riseOf(energy, 12); onProgress(0.1); await pause();
  // spectral flux on compressed magnitudes: a new pluck brightens many partials at once, even over ringing strings
  const W = 512, HOP = 40, N = Math.max(1, Math.floor((x8.length - W) / HOP)), LO = 5, HI = 160, prev: Float32Array[] = [], flux = new Float32Array(N), work: any = {};
  let ref = 0; for (let i = 0; i < x8.length; i += 7) ref += x8[i] * x8[i]; ref = Math.sqrt(ref / (x8.length / 7)) * W * 0.02 + 1e-9;
  for (let f = 0; f < N; f++) {
    const m = magnitude(x8, f * HOP, W, W, work), y = new Float32Array(HI + 2); for (let k = LO - 1; k <= HI + 1; k++) y[k] = Math.log1p(m[k] / ref);
    if (prev.length >= 4) { const q = prev[prev.length - 4]; let s = 0; for (let k = LO; k <= HI; k++) { const r = Math.max(q[k - 1], q[k], q[k + 1]), d = y[k] - r; if (d > 0) s += d; } flux[f] = s; }
    prev.push(y); if (prev.length > 5) prev.shift();
    if (f % 1500 === 0) { onProgress(0.1 + 0.3 * (f / N)); await pause(); }
  }
  const smooth = movingAverage(flux, 3), base = medfilt(movingAverage(flux, 61), 3), sortF = Array.from(smooth).sort((a, b) => a - b), hiF = sortF[Math.floor(sortF.length * 0.98)] || 1;
  const odf = new Float32Array(N); for (let f = 0; f < N; f++) odf[f] = Math.max(0, smooth[f] - base[f]) / hiF;
  const cand = findPeaks(odf, 0.09, 10).map((f) => ({ t: (f * HOP + W * 0.62) / FS8, o: odf[f] }));
  // the band energy catches soft plucks that the flux misses
  findPeaks(rise, 5, 60).forEach((k) => { const t = k / 1000; if (!cand.some((c) => Math.abs(c.t - t) < 0.05)) cand.push({ t, o: Math.min(1, rise[k] / 25) }); });
  cand.sort((a, b) => a.t - b.t);
  const on: { t: number; o: number; r: number }[] = [];
  for (const c of cand) {
    const t = exactOnset(slope, c.t, 0.035); let r = 0; const k0 = Math.round(t * 1000); for (let k = Math.max(0, k0 - 25); k <= k0 + 25 && k < rise.length; k++) if (rise[k] > r) r = rise[k];
    const l = on[on.length - 1]; if (l && t - l.t < 0.055) { if (c.o > l.o) { l.o = c.o; l.r = Math.max(l.r, r); l.t = r >= l.r ? t : l.t; } continue; }
    on.push({ t, o: c.o, r });
  }
  onProgress(0.45); await pause();
  // pitch evidence per pluck: harmonic sum on the energy that is new since just before it
  const binCents = 20, bins = Math.ceil((hiCents - loCents) / binCents) + 1;
  const f0 = new Float64Array(bins); for (let b = 0; b < bins; b++) f0[b] = a4 * Math.pow(2, (loCents + b * binCents - 6900) / 1200);
  let peak = 0, clip = 0; for (let i = 0; i < x16.length; i++) { const v = Math.abs(x16[i]); if (v > peak) peak = v; if (v > 0.985) clip++; }
  const h: Hearing = { plucks: [], loCents, binCents, bins, dur, x8, energy, slope, noise: 0, peakDb: 20 * Math.log10(peak + 1e-9), clip: clip / x16.length, f0 };
  for (let i = 0; i < on.length; i++) {
    const nx = on[i + 1] ? on[i + 1].t : dur; h.plucks.push({ t: on[i].t, rise: Math.max(on[i].r, on[i].o * 12), ...probe(h, on[i].t, nx - on[i].t) });
    if (i % 24 === 0) { onProgress(0.45 + 0.5 * (i / on.length)); await pause(); }
  }
  const sorted = Array.from(energy).sort((a, b) => a - b);
  h.noise = sorted[Math.floor(sorted.length * 0.05)] || -100; return h;
}
/** What is new in the sound just after t: evidence per pitch bin, the best pitch, and how much energy was added. known is a frequency whose own ladder of partials is wanted too. */
export function probe(h: Hearing, t: number, room: number, known = 0): Pick<Pluck, 'sal' | 'top' | 'conf' | 'level' | 'fresh' | 'tone' | 'harm' | 'broad' | 'deep'> & { own: number } {
  const { bins, binCents, loCents, f0 } = h, NF = 8192, df = FS8 / NF, H = 8, L = Math.round(Math.max(0.085, Math.min(0.2, room - 0.03)) * FS8);
  const A = magnitude(h.x8, Math.round((t + 0.028) * FS8), L, NF, wA), B = magnitude(h.x8, Math.round((t - 0.012) * FS8) - L, L, NF, wB), d = new Float32Array(A.length);
  let e = 0, fr = 0; for (let k = 0; k < d.length; k++) { const v = A[k] - 0.8 * B[k]; d[k] = v > 0 ? Math.sqrt(v) : 0; if (k * df > 60 && k * df < 2000) { e += A[k] * A[k]; if (v > 0) fr += v * v; } }
  const s = new Float32Array(bins); let m = 0, mi = 0;
  for (let b = 0; b < bins; b++) {
    let a = 0; for (let q = 1; q <= H; q++) { const c = (q * f0[b]) / df; if (c > d.length - 4) break; const w = Math.max(1, Math.round(c * 0.0085)); let x = 0; for (let k = Math.round(c) - w; k <= Math.round(c) + w; k++) if (d[k] > x) x = d[k]; a += x / Math.sqrt(q); }
    s[b] = a; if (a > m) { m = a; mi = b; }
  }
  /** share of the first partial among the first ten */
  const first = (b: number) => { let all = 0, one = 0; for (let q = 1; q <= 10; q++) { const c = (q * f0[b]) / df; if (c > d.length - 6) break; const w = Math.max(2, Math.round(c * 0.0085)); let x = 0; for (let k = Math.round(c) - w; k <= Math.round(c) + w; k++) if (d[k] > x) x = d[k]; all += x ** 4; if (q === 1) one = x ** 4; } return all > 0 ? one / all : 0; }; let deep = m > 0 ? first(mi) : 0;
  // a big drum and a string struck together: the string is looked for above the drum, and has its own ladder of partials there
  if (loCents + mi * binCents < 4300 && deep > 0.45) { const top: number[] = []; for (let b = Math.ceil((4300 - loCents) / binCents); b < bins - 1; b++) if (s[b] >= s[b - 1] && s[b] > s[b + 1] && s[b] > 0.35 * m) top.push(b); top.sort((x, y) => s[y] - s[x]); const own = top.slice(0, 5).find((b) => ladder(d, A, f0[b] / df) >= 0.8); if (own !== undefined) { mi = own; m = s[own]; deep = first(own); } }
  // the open strings of an oud are often loudest an octave or a twelfth above their note, for the bowl gives little down there: the lower note is the real one when it accounts for nearly as much and its own parts, which the higher note cannot have, are there
  for (const k of [2, 3]) { const lo = Math.round(mi - (1200 * Math.log2(k)) / binCents); if (lo < 1) continue; const b = [lo - 1, lo, lo + 1].reduce((x, y) => (s[y] > s[x] ? y : x)); if (s[b] >= 0.62 * m && apart(d, A, f0[b] / df, k) >= k + 1) { mi = b; m = s[b]; deep = first(b); break; } }
  let far = 0; for (let b = 0; b < bins; b++) { const c = Math.abs(b - mi) * binCents; if (c > 120 && Math.abs(c - 1200) > 60 && s[b] > far) far = s[b]; }
  let on = 0; { let last = -1; for (let q = 1; q * f0[mi] < 2000; q++) { const c = (q * f0[mi]) / df, w = Math.max(9, Math.round(c * 0.011)); for (let k = Math.max(last + 1, Math.round(c) - w); k <= Math.round(c) + w; k++) { on += d[k] ** 4; last = k; } } }
  const harm = Math.max(ladder(d, A, f0[mi] / df), f0[mi] > 200 ? ladder(d, A, f0[mi] / df / 2) : 0), hz = known ? ladder(d, A, known / df) : 0;
  if (m > 0) for (let b = 0; b < bins; b++) s[b] = Math.min(1, s[b] / m); const broad = m > 0 ? Float32Array.from(s).sort()[bins >> 1] : 1;
  let off = 0; if (mi > 0 && mi < bins - 1) { const p = s[mi - 1], q = s[mi], r = s[mi + 1], den = p - 2 * q + r; if (den < 0) off = (0.5 * (p - r)) / den; }
  return { sal: s, top: loCents + (mi + off) * binCents, conf: m > 0 ? 1 - far / m : 0, level: db10(e / (L * L)), fresh: db10(fr / (L * L)), tone: fr > 0 ? Math.min(1, on / fr) : 0, harm, broad, deep, own: hz };
}
/** Share of the first partials whose new energy rises at least 10 dB out of the sound around them and lies within 30 dB of the strongest. d holds square roots of the new magnitudes, A the whole spectrum, c is the pitch in bins. */
function ladder(d: Float32Array, A: ArrayLike<number>, c: number): number {
  const P: number[] = [], G: number[] = [];
  for (let q = 1; q <= 9 && q * c < 3300 / (FS8 / 8192); q++) {
    const m = q * c, w = Math.max(3, Math.round(m * 0.0085)), W = Math.round(0.5 * c), near = Math.max(16, w + 8); let x = 0; for (let k = Math.round(m) - w; k <= Math.round(m) + w; k++) if (d[k] > x) x = d[k];
    const r: number[] = []; for (let k = Math.max(1, Math.round(m) - W); k <= Math.round(m) + W && k < d.length; k += 2) if (Math.abs(k - m) > near) r.push(A[k]); P.push(x * x); G.push(r.length ? median(r) : 0);
  }
  const top = Math.max(...P); if (!(top > 0)) return 0; let n = 0; for (let i = 0; i < P.length; i++) if (P[i] > 3.2 * G[i] && P[i] > 0.0316 * top) n++; return Math.min(1, n / Math.max(3, Math.min(5, P.length)));
}
/** How many of the first eight partials of a note stand out that no note k times as high can have. */
function apart(d: Float32Array, A: ArrayLike<number>, c: number, k: number): number {
  const X: { q: number; p: number; g: number }[] = []; for (let q = 1; q <= 8; q++) { const m = q * c, w = Math.max(3, Math.round(m * 0.0085)), W = Math.round(0.5 * c), near = Math.max(16, w + 8); if (m + W >= d.length) break; let x = 0; for (let i = Math.round(m) - w; i <= Math.round(m) + w; i++) if (d[i] > x) x = d[i]; const r: number[] = []; for (let i = Math.max(1, Math.round(m) - W); i <= Math.round(m) + W; i += 2) if (Math.abs(i - m) > near) r.push(A[i]); X.push({ q, p: x * x, g: r.length ? median(r) : 0 }); }
  const top = Math.max(0, ...X.map((x) => x.p)); return X.filter((x) => x.q % k && x.p > 3.2 * x.g && x.p > 0.04 * top).length;
}
const wA: any = {}, wB: any = {};
/** Evidence that a pluck carries a given pitch, 0..1. */
export function evidence(h: Hearing, p: Pluck, cents: number, tol = 45): number {
  const a = Math.max(0, Math.ceil((cents - tol - h.loCents) / h.binCents)), b = Math.min(h.bins - 1, Math.floor((cents + tol - h.loCents) / h.binCents)); let m = 0;
  for (let k = a; k <= b; k++) if (p.sal[k] > m) m = p.sal[k]; return p.broad > 0.3 ? Math.max(0, m - (p.broad - 0.3)) : m; // where every pitch would do, none is shown
}

/** Precise deviation of a sustained note from the pitch fc (Hz), in cents, within +-span. */
export function fineCents(x8: Float32Array, a: number, b: number, fc: number, span = 160): { cents: number; sal: number } | null {
  const i0 = Math.round(a * FS8), len = Math.round(b * FS8) - i0; if (len < 0.05 * FS8 || i0 < 0 || i0 + len > x8.length + 400) return null;
  const nf = 8192, df = FS8 / nf, mag = magnitude(x8, i0, len, nf), W = [1, 1, 0.7, 0.5], n = 2 * span + 1, S = new Float64Array(n);
  for (let i = 0; i < n; i++) { const f0 = fc * Math.pow(2, (i - span) / 1200); let s = 0; for (let h = 1; h <= 4; h++) { const k = Math.round((h * f0) / df); if (k + 4 >= mag.length) continue; let m = 0; for (let q = k - 3; q <= k + 3; q++) if (mag[q] > m) m = mag[q]; s += W[h - 1] * m; } S[i] = s; }
  let bi = 0; for (let i = 1; i < n; i++) if (S[i] > S[bi]) bi = i;
  // plateau of the max filter: take its middle
  let l = bi, r = bi; while (l > 0 && S[l - 1] > 0.995 * S[bi]) l--; while (r < n - 1 && S[r + 1] > 0.995 * S[bi]) r++;
  return { cents: (l + r) / 2 - span, sal: S[bi] };
}

/** Energy (dB) of the harmonic comb of each pitch over time, one value every `step` seconds. */
export async function combSeries(x8: Float32Array, freqs: number[], step = 0.01, onProgress: (p: number) => void = () => {}): Promise<Float32Array[]> {
  const win = 1366, nf = 4096, hop = Math.round(step * FS8), df = FS8 / nf, frames = Math.floor(x8.length / hop) + 1, E = freqs.map(() => new Float32Array(frames)), work: any = {};
  const bands = freqs.map((f0) => { const a: [number, number, number][] = []; for (let h = 1; h <= 6; h++) { if (h * f0 > 0.45 * FS8) break; let lo = Math.ceil((h * f0 * Math.pow(2, -30 / 1200)) / df), hi = Math.floor((h * f0 * Math.pow(2, 30 / 1200)) / df); if (lo > hi) lo = hi = Math.round((h * f0) / df); a.push([lo, hi, 1 / Math.sqrt(h)]); } return a; });
  for (let f = 0; f < frames; f++) {
    const mag = magnitude(x8, f * hop - (win >> 1), win, nf, work);
    for (let p = 0; p < freqs.length; p++) { let s = 0; for (const [lo, hi, w] of bands[p]) { let m = 0; for (let k = lo; k <= hi; k++) if (mag[k] > m) m = mag[k]; s += m * w; } E[p][f] = 20 * Math.log10((s / win) * 4 + 1e-6); }
    if (f % 400 === 0) { onProgress(f / frames); await pause(); }
  }
  return E;
}
