/* Plucked oud course: two slightly detuned strings struck one after the other, partials shaped by a spectral envelope
   measured on real oud notes (strong body between 150 and 450 Hz), two-stage decay and plectrum noise. Pure DSP. */
import { rng } from './percussion.ts';

// level of a partial by its frequency, dB. From the median of 117 recorded notes, highs lifted a little for phone speakers.
const ENV: [number, number][] = [[40, -20], [65, -13], [98, -8], [130, -5], [165, -1.5], [220, 0], [300, 0], [360, -2], [440, -5], [520, -9.5], [640, -13.5], [800, -16], [1000, -18.5], [1400, -21], [2000, -25], [3000, -31], [4500, -37], [7000, -46], [11000, -60]];
// time constant (s) of the slow part of the decay, by frequency
const TAU: [number, number][] = [[60, 1.5], [150, 1.15], [300, 0.85], [600, 0.55], [1200, 0.34], [2500, 0.2], [5000, 0.11], [10000, 0.05]];
function lerp(T: [number, number][], f: number): number {
  if (f <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) if (f <= T[i][0]) { const [a, x] = T[i - 1], [b, y] = T[i], w = Math.log(f / a) / Math.log(b / a); return x + (y - x) * w; }
  return T[T.length - 1][1];
}
export interface PluckOpt { up?: boolean; soft?: number; seed?: number }

/** Mono sample of one stroke. Down-strokes are fuller, up-strokes thinner; soft 0..1 darkens the tone. */
export function renderPluck(freq: number, fs: number, seconds = 2.6, o: PluckOpt = {}): Float32Array {
  const len = Math.floor(fs * seconds), y = new Float32Array(len), rand = rng(Math.round(freq * 100) + (o.seed || 0) * 31 + (o.up ? 7 : 0));
  const beta = o.up ? 0.115 : 0.145, tilt = (o.up ? 1.5 : 0) - 5 * (o.soft || 0), B = 0.00006;
  const strings: [number, number, number][] = [[Math.pow(2, 1.1 / 1200), 0, 1], [Math.pow(2, -1.1 / 1200), o.up ? 0.0035 : 0.0055, 0.86]];
  for (const [det, delay, g0] of strings) {
    const start = Math.floor(delay * fs);
    for (let h = 1; h <= 64; h++) {
      const f = freq * det * h * Math.sqrt(1 + B * h * h);
      if (f > Math.min(10500, fs * 0.45)) break;
      const comb = 0.35 + 0.65 * Math.abs(Math.sin(Math.PI * h * beta)) / Math.min(1, Math.sin(Math.PI * Math.min(0.5, beta * 3)) + 0.05);
      const db = lerp(ENV, f) + tilt * Math.max(0, Math.log2(f / 500)) * 0.5 + (rand() - 0.5) * 2.2;
      const a = g0 * comb * Math.pow(10, db / 20); if (a < 2e-5) continue;
      const tau = lerp(TAU, f) * (freq > 330 ? Math.pow(330 / freq, 0.35) : 1), w = (2 * Math.PI * f) / fs, c = 2 * Math.cos(w);
      const ph = rand() * 1.2 - 0.6 + w * start; let y1 = Math.sin(ph), y2 = Math.sin(ph - w); // both strings swing together at first, then beat
      let e1 = a * 0.62, e2 = a * 0.38; const k1 = Math.exp(-1 / (tau * 0.22 * fs)), k2 = Math.exp(-1 / (tau * fs));
      for (let i = start; i < len; i++) { y[i] += (e1 + e2) * y1; const t = c * y1 - y2; y2 = y1; y1 = t; e1 *= k1; e2 *= k2; if ((i & 1023) === 0 && e1 + e2 < 8e-6) break; }
    }
  }
  // plectrum: a short scrape, then the thump of the table
  let l1 = 0, l2 = 0; const nN = Math.floor(fs * 0.012);
  for (let i = 0; i < nN; i++) { const x = rand() * 2 - 1; l1 += 0.45 * (x - l1); l2 += 0.12 * (l1 - l2); y[i] += (l1 - l2) * (o.up ? 0.5 : 0.62) * Math.exp(-i / (fs * 0.0022)); }
  for (let i = 0; i < fs * 0.06; i++) y[i] += 0.22 * Math.sin((2 * Math.PI * 108 * i) / fs) * Math.exp(-i / (fs * 0.012)) * Math.min(1, i / (fs * 0.002));
  let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(y[i]));
  const sc = pk ? 0.86 / pk : 1, fi = Math.max(2, Math.floor(fs * 0.0007)), fo = Math.floor(fs * 0.08);
  for (let i = 0; i < len; i++) y[i] *= sc * Math.min(1, i / fi) * (i > len - fo ? (len - i) / fo : 1);
  return y;
}

export interface Struck { t: number; dur: number; freq: number; v?: number; up?: boolean; glide?: number }
/** Mixes strokes into one track: each note is damped when the next one of the same melody starts. */
export function renderNotes(notes: Struck[], fs: number, total?: number): Float32Array {
  const end = total ?? Math.max(...notes.map((n) => n.t + n.dur)) + 1.2, y = new Float32Array(Math.ceil(end * fs)), cache = new Map<string, Float32Array>();
  for (const n of notes) {
    const key = n.freq.toFixed(2) + (n.up ? 'u' : 'd');
    if (!cache.has(key)) cache.set(key, renderPluck(n.freq, fs, 2.6, { up: n.up }));
    const s = cache.get(key)!, at = Math.round(n.t * fs), hold = Math.round(n.dur * fs), v = n.v ?? 0.8, rel = fs * 0.055;
    for (let i = 0; i < s.length && at + i < y.length; i++) { if (at + i < 0) continue; const g = i < hold ? 1 : Math.exp(-(i - hold) / rel); if (g < 1e-4) break; y[at + i] += s[i] * v * g; }
  }
  return y;
}
