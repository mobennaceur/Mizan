/* The melodic line of a recording: one pitch every 20 ms in cents, and how clearly it stands out of the rest. Made for an oud alone, and usable on a voice or a small
   ensemble playing the same tune. The spectrum's peaks vote for the pitches they may belong to (harmonic summation), and a path through the votes is followed in time. */
import { magnitude, resample } from './dsp.ts';
import { pause } from './listen.ts';

export interface Line {
  hop: number;            // seconds between two values
  c: Float32Array;        // cents above MIDI note 0; NaN where no pitch is heard
  s: Float32Array;        // 0..1, strength of the pitch against the strongest of the recording
  dur: number;            // seconds
}
const FS = 8000, W = 1024, NF = 4096, HOP = 160, STEP = 10, LO = 3300, HI = 8900, BINS = (HI - LO) / STEP + 1, NH = 10; // A1 (55 Hz) to F6
const hzToCents = (f: number, a4: number) => 6900 + 1200 * Math.log2(f / a4);

export async function melodyOf(x16: Float32Array, a4 = 440, onProgress: (p: number) => void = () => {}): Promise<Line> {
  const x = resample(x16, 16000, FS), n = Math.max(1, Math.floor((x.length - W / 2) / HOP)), df = FS / NF, work: any = {}, S: Float32Array[] = [], top = new Float32Array(n);
  const reach = 5, near = Float32Array.from({ length: 2 * reach + 1 }, (_, i) => Math.cos((Math.PI / 2) * ((i - reach) / (reach + 1))) ** 2), wh = Float32Array.from({ length: NH }, (_, h) => 0.82 ** h);
  for (let k = 0; k < n; k++) {
    const m = magnitude(x, k * HOP - W / 2, W, NF, work), v = new Float32Array(BINS); let mx = 0; for (let i = 14; i < 1900; i++) if (m[i] > mx) mx = m[i];
    if (mx > 1e-4) for (let i = 14; i < 1900; i++) { // 27 Hz to 3700 Hz
      const b = m[i]; if (b < 0.01 * mx || b <= m[i - 1] || b < m[i + 1]) continue;
      const a = Math.log(m[i - 1] + 1e-12), q = Math.log(b + 1e-12), c = Math.log(m[i + 1] + 1e-12), d = a - 2 * q + c, off = d < 0 ? (0.5 * (a - c)) / d : 0, f = (i + off) * df, pw = Math.sqrt(b);
      for (let h = 1; h <= NH; h++) { const z = (hzToCents(f / h, a4) - LO) / STEP; if (z < -reach) break; if (z > BINS + reach) continue; const z0 = Math.round(z), w = pw * wh[h - 1]; for (let j = -reach; j <= reach; j++) { const y = z0 + j; if (y >= 0 && y < BINS) v[y] += w * near[j + reach]; } }
    }
    let t = 0; for (let i = 0; i < BINS; i++) if (v[i] > t) t = v[i]; top[k] = t; S.push(v); if (k % 400 === 0) { onProgress((0.8 * k) / n); await pause(); }
  }
  const sorted = Array.from(top).sort((a, b) => a - b), ref = sorted[Math.floor(0.95 * (n - 1))] || 1;
  // the best path: a step costs little up to a semitone, a leap costs a fixed amount
  const jump = 0.55, D = 12, cost = Float32Array.from({ length: D + 1 }, (_, i) => (i <= 1 ? 0 : 0.028 * i)); let A = new Float32Array(BINS), B = new Float32Array(BINS); const back: Int16Array[] = [];
  for (let k = 0; k < n; k++) {
    const v = S[k], g = 1 / Math.max(top[k], 0.12 * ref), P = new Int16Array(BINS); let bm = 0; for (let i = 1; i < BINS; i++) if (A[i] > A[bm]) bm = i; const leap = A[bm] - jump;
    for (let i = 0; i < BINS; i++) { let best = leap, from = bm; for (let j = Math.max(0, i - D); j <= Math.min(BINS - 1, i + D); j++) { const q = A[j] - cost[Math.abs(i - j)]; if (q > best) { best = q; from = j; } } B[i] = best + v[i] * g; P[i] = from; }
    back.push(P); [A, B] = [B, A]; let z = A[0]; for (let i = 1; i < BINS; i++) if (A[i] > z) z = A[i]; for (let i = 0; i < BINS; i++) A[i] -= z; if (k % 800 === 0) { onProgress(0.8 + (0.2 * k) / n); await pause(); }
  }
  const c = new Float32Array(n), s = new Float32Array(n); let i = 0; for (let q = 1; q < BINS; q++) if (A[q] > A[i]) i = q;
  for (let k = n - 1; k >= 0; k--) {
    const v = S[k], y = v[i]; let off = 0; if (i > 0 && i < BINS - 1) { const d = v[i - 1] - 2 * y + v[i + 1]; if (d < 0) off = Math.max(-1, Math.min(1, (0.5 * (v[i - 1] - v[i + 1])) / d)); }
    s[k] = Math.min(1, y / ref); c[k] = y > 0.14 * ref && y > 0.55 * top[k] ? LO + (i + off) * STEP : NaN; i = back[k][i];
  }
  onProgress(1); return { hop: HOP / FS, c, s, dur: x16.length / 16000 };
}

/** One held pitch of the line. */
export interface Held { t: number; d: number; c: number; s: number; /** silence after it, in seconds */ rest: number; /** how far the pitch wanders while it is held, in cents */ sway: number }
/** Cuts the line into held pitches. Slides between two notes are left out; a note that trembles stays one note. */
export function heldOf(L: Line, min = 0.07): Held[] {
  const n = L.c.length, m = new Float32Array(n), out: Held[] = [], mid = (a: number[]) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
  for (let k = 0; k < n; k++) { const w: number[] = []; for (let j = Math.max(0, k - 2); j <= Math.min(n - 1, k + 2); j++) if (!isNaN(L.c[j])) w.push(L.c[j]); m[k] = w.length >= 3 ? mid(w) : NaN; }
  let a = -1, ref: number[] = []; const close = (b: number) => { // frames a..b-1
    if (a < 0) return; const len = b - a; if (len * L.hop >= min) { const from = a + Math.min(2, len >> 2), to = b - Math.min(1, len >> 3), v: number[] = [], z: number[] = []; for (let k = from; k < to; k++) if (!isNaN(L.c[k])) { v.push(L.c[k]); z.push(L.s[k]); } if (v.length) { const c = mid(v.slice()), dev = mid(v.map((x) => Math.abs(x - c))); out.push({ t: a * L.hop, d: len * L.hop, c, s: z.reduce((p, x) => p + x, 0) / z.length, rest: 0, sway: dev }); } } a = -1; ref = []; };
  let away = 0; for (let k = 0; k < n; k++) {
    const v = m[k]; if (isNaN(v)) { if (a >= 0 && ++away >= 3) { close(k - away + 1); away = 0; } continue; }
    if (a < 0) { a = k; ref = [v]; away = 0; continue; }
    const r = mid(ref.slice(-15)); if (Math.abs(v - r) > 48) { away++; if (away >= 3 || Math.abs(v - r) > 130) { close(k - away + 1); a = k - away + 1; ref = []; for (let j = a; j <= k; j++) if (!isNaN(m[j])) ref.push(m[j]); away = 0; } } else { away = 0; ref.push(v); }
  }
  close(n); for (let i = 0; i < out.length; i++) out[i].rest = Math.max(0, (i + 1 < out.length ? out[i + 1].t : L.dur) - out[i].t - out[i].d); return out;
}
