/* Tuner: which note is sounding, its frequency and how far it is from its target. Pure functions on one frame of sound. */
import { biquad, filtfilt, magnitude, median } from './dsp.ts';
import { AR_STEP, AR_ACC, type Acc, type Step, STEP_SEMI, spell, noteName, pitchSettings } from './score.ts';

export interface Tuning { id: string; ar: string; notes: string[]; note?: string; custom?: number[] }
/** Courses from the lowest to the highest. Letters are sounding pitches; k = half-flat. */
export const TUNINGS: Tuning[] = [
  { id: 'ar', ar: 'عربي: دو فا لا ري صول دو', notes: ['C2', 'F2', 'A2', 'D3', 'G3', 'C4'], note: 'الأشيع اليوم في المشرق وتونس' },
  { id: 'ar_g', ar: 'عربي: ري صول لا ري صول دو', notes: ['D2', 'G2', 'A2', 'D3', 'G3', 'C4'], note: 'الضبط القديم' },
  { id: 'iq', ar: 'عراقي: فا لا ري صول دو فا', notes: ['F2', 'A2', 'D3', 'G3', 'C4', 'F4'], note: 'بوتر جواب فا' },
  { id: 'c_e', ar: 'دو مي لا ري صول دو', notes: ['C2', 'E2', 'A2', 'D3', 'G3', 'C4'], note: 'مي في الوتر الخامس' },
  { id: 'tn', ar: 'عود تونسي: دو ري صول ري', notes: ['C3', 'D3', 'G2', 'D3'], note: 'أربعة أوتار مزدوجة، ضبط راجع' },
  { id: 'tr', ar: 'تركي', notes: ['C#2', 'F#2', 'B2', 'E3', 'A3', 'D4'], note: 'أعلى بنغمة من الضبط العربي' },
];
export interface Course { i: number; id: string; ar: string; step: Step; acc: Acc; oct: number; freq: number }
const CH: Record<string, Acc> = { '#': 2, b: -2, k: -1, '+': 1 };
export function parsePitch(s: string): { step: Step; acc: Acc; oct: number } {
  const m = /^([A-G])([#bk+]?)(-?\d)$/.exec(s)!; return { step: m[1] as Step, acc: (m[2] ? CH[m[2]] : 0) as Acc, oct: +m[3] };
}
export const pitchCents = (p: { step: Step; acc: Acc; oct: number }) => (12 * (p.oct + 1) + STEP_SEMI[p.step]) * 100 + p.acc * 50;
export const centsToHz = (c: number, a4 = pitchSettings.a4) => a4 * Math.pow(2, (c - 6900) / 1200);
export const hzToCents = (f: number, a4 = pitchSettings.a4) => 6900 + 1200 * Math.log2(f / a4);
/** custom = frequencies chosen by the player, one per course; empty slots keep the preset. */
export function coursesOf(t: Tuning, a4 = pitchSettings.a4): Course[] {
  return t.notes.map((s, i) => { const p = parsePitch(s), c = t.custom && t.custom[i]; return { i, id: s, ar: AR_STEP[p.step] + (AR_ACC[String(p.acc)] ? ' ' + AR_ACC[String(p.acc)] : ''), ...p, freq: c && c > 20 ? c : centsToHz(pitchCents(p), a4) }; });
}

export const GATE_DB = -58;
/** YIN on the end of the frame. */
export function yin(x: Float32Array, fs: number, fmin: number, fmax: number): { f: number; conf: number } | null {
  const W = Math.min(1024, x.length >> 1), tMax = Math.min(Math.floor(fs / fmin), x.length - W - 1), tMin = Math.max(2, Math.floor(fs / fmax));
  const off = x.length - W - tMax - 1, d = new Float32Array(tMax + 2), c = new Float32Array(tMax + 2);
  for (let tau = 1; tau <= tMax; tau++) { let s = 0; for (let j = 0; j < W; j++) { const q = x[off + j] - x[off + j + tau]; s += q * q; } d[tau] = s; }
  c[0] = 1; let run = 0;
  for (let tau = 1; tau <= tMax; tau++) { run += d[tau]; c[tau] = run > 0 ? (d[tau] * tau) / run : 1; }
  let tau = -1;
  for (let t = tMin; t <= tMax; t++) if (c[t] < 0.16) { while (t + 1 <= tMax && c[t + 1] < c[t]) t++; tau = t; break; }
  if (tau < 0) { let b = tMin; for (let t = tMin; t <= tMax; t++) if (c[t] < c[b]) b = t; if (c[b] > 0.45) return null; tau = b; }
  let ti = tau; if (tau > 1 && tau < tMax) { const a = c[tau - 1], b = c[tau], g = c[tau + 1], den = a - 2 * b + g; if (den) ti = tau + (0.5 * (a - g)) / den; }
  return { f: fs / ti, conf: 1 - c[tau] };
}
const interp = (m: Float64Array, p: number) => { const i = Math.floor(p), w = p - i; return i < 0 || i + 1 >= m.length ? 0 : m[i] * (1 - w) + m[i + 1] * w; };
/** Offset in cents of the harmonic series that fits best around ft. */
export function refine(x: Float32Array, fs: number, ft: number, span = 110): { cents: number; edge: boolean } {
  // low strings need the whole frame to be resolved; high ones only its recent part, so the needle answers faster
  const use = ft < 130 ? x.length : Math.min(x.length, Math.round(fs * 0.17)), nfft = 32768, mag = magnitude(x, x.length - use, use, nfft), df = fs / nfft, H = Math.max(1, Math.min(6, Math.floor((0.45 * fs) / ft))), n = 2 * span + 1, S = new Float64Array(n);
  for (let i = 0; i < n; i++) { const f0 = ft * Math.pow(2, (i - span) / 1200); let s = 0; for (let h = 1; h <= H; h++) s += interp(mag, (h * f0) / df); S[i] = s; }
  let b = 0; for (let i = 1; i < n; i++) if (S[i] > S[b]) b = i;
  let off = 0; if (b > 0 && b < n - 1) { const p = S[b - 1], q = S[b], r = S[b + 1], den = p - 2 * q + r; if (den < 0) off = (0.5 * (p - r)) / den; }
  return { cents: b - span + off, edge: b === 0 || b === n - 1 };
}

/** Two strings ringing together share a lower period (re + la read as a low re). When the partial at f itself is missing, the real note is a multiple. */
export function realNote(x: Float32Array, fs: number, f: number): number {
  const nfft = 16384, m = magnitude(x, Math.max(0, x.length - 4096), Math.min(4096, x.length), nfft), df = fs / nfft;
  const at = (q: number) => { let v = 0; const k = Math.round(q / df); for (let i = k - 3; i <= k + 3; i++) if (m[i] > v) v = m[i]; return v; };
  const a = [1, 2, 3, 4].map((k) => at(f * k)), top = Math.max(...a), here = [1, 2, 3, 4].filter((k) => a[k - 1] >= (f * k < 100 ? 0.03 : 0.1) * top);
  // partials 5 and 7 belong to neither of two notes in a 2:3 relation: when they sound, f is a single note with a weak first partial
  if (a[0] >= 0.1 * top || at(f * 5) >= 0.07 * top || at(f * 7) >= 0.07 * top) return below() || f;
  // a multiple only counts as a note of its own when no lower present one explains it
  const own = here.filter((k) => !here.some((j) => j < k && k % j === 0)).sort((p, q) => a[q - 1] - a[p - 1]);
  return own.length ? f * own[0] : f;
  // the opposite slip: a strong third or second partial read as the note. On an oud the lowest strings are often heard by those, for the bowl gives little under a hundred hertz.
  // The lower note is the real one when the parts that only it has stand out from what lies between them
  function below(): number {
    const base = (q: number, g: number) => { const v: number[] = []; for (const d of [-0.5, -0.42, -0.34, 0.34, 0.42, 0.5]) v.push(m[Math.round((q + d * g) / df)] || 0); return v.sort((x, y) => x - y)[3]; };
    for (const k of [3, 2]) { const g = f / k; if (g <= 50) continue; const own = [1, 2, 3, 4, 5, 6, 7, 8].filter((h) => h % k && h * g < fs * 0.45), out = own.filter((h) => { const v = at(h * g); return v >= 0.018 * top && v > 3 * base(h * g, g); }), sum = own.slice(0, 4).reduce((s, h) => s + at(h * g), 0); if (out.filter((h) => h <= (own[4] ?? 9)).length >= 3 && sum >= 0.16 * top) return g; }
    return 0;
  }
}

export interface Reading { ok: boolean; level: number; hz?: number; conf?: number; course?: number; cents?: number; target?: number; far?: boolean; name?: string; oct?: number; weak?: boolean }
function prepare(frame: Float32Array, fs: number) {
  const k = Math.max(1, Math.round(fs / 12000)), fd = fs / k, lp = biquad('lp', 0.4 * fd, 0.707, fs), f = filtfilt(frame, [lp, lp]);
  const n = Math.floor(frame.length / k), x = new Float32Array(n); let m = 0;
  for (let i = 0; i < n; i++) { x[i] = f[i * k]; m += x[i]; } m /= n; for (let i = 0; i < n; i++) x[i] -= m;
  return { x, fd };
}
const levelOf = (f: Float32Array) => { let e = 0; for (let i = 0; i < f.length; i++) e += f[i] * f[i]; return 10 * Math.log10(e / f.length + 1e-12); };

/** Reading against the courses of a tuning. lock = a course chosen by the player, or null for automatic. */
export function readCourse(frame: Float32Array, fs: number, courses: Course[], lock: number | null): Reading {
  const level = levelOf(frame); if (level < GATE_DB) return { ok: false, level };
  const { x, fd } = prepare(frame, fs), lo = Math.min(...courses.map((c) => c.freq)) * 0.8, hi = Math.max(...courses.map((c) => c.freq)) * 1.25;
  const y = yin(x, fd, Math.max(40, lo), Math.min(1000, hi)); if (!y || y.conf < 0.55) return { ok: false, level, weak: true };
  y.f = realNote(x, fd, y.f);
  let ci = 0, ko = 0, best = 1e9;
  for (const c of lock != null ? [courses[lock]] : courses) for (const k of [-1, 0, 1]) { const d = Math.abs(1200 * Math.log2(y.f / (c.freq * Math.pow(2, k)))) + (k ? 30 : 0); if (d < best) { best = d; ci = c.i; ko = k; } }
  const target = courses[ci].freq * Math.pow(2, ko), direct = 1200 * Math.log2(y.f / target);
  if (Math.abs(direct) > 105) return { ok: true, level, conf: y.conf, hz: y.f, course: ci, cents: direct, target, far: true };
  const r = refine(x, fd, target);
  return { ok: true, level, conf: y.conf, course: ci, cents: r.cents, hz: target * Math.pow(2, r.cents / 1200), target, far: r.edge };
}
/** Free reading: the nearest note on the quarter-tone scale, for checking any fingered pitch. */
export function readFree(frame: Float32Array, fs: number, a4 = pitchSettings.a4): Reading {
  const level = levelOf(frame); if (level < GATE_DB) return { ok: false, level };
  const { x, fd } = prepare(frame, fs), y = yin(x, fd, 55, 1000); if (!y || y.conf < 0.6) return { ok: false, level, weak: true };
  y.f = realNote(x, fd, y.f);
  const r = refine(x, fd, y.f, 60), hz = y.f * Math.pow(2, r.cents / 1200), c = hzToCents(hz, a4), n = spell(c), tc = (12 * (n.oct + 1) + STEP_SEMI[n.step]) * 100 + n.acc * 50;
  return { ok: true, level, conf: y.conf, hz, cents: c - tc, target: centsToHz(tc, a4), name: noteName(n), oct: n.oct };
}
export type TuneState = 'ok' | 'near' | 'low' | 'high';
export const stateOf = (cents: number): TuneState => (Math.abs(cents) <= 4 ? 'ok' : Math.abs(cents) <= 12 ? 'near' : cents < 0 ? 'low' : 'high');

/** Smooths readings over time and holds the last one for a moment while the string dies away. */
export class Steady {
  hist: number[] = []; key = -99; last: Reading | null = null; lastAt = 0;
  push(r: Reading, now: number): (Reading & { hold: boolean; steady: boolean }) | null {
    if (r.ok) {
      const key = r.course ?? Math.round(r.target! * 10);
      if (key !== this.key) { this.hist = []; this.key = key; }
      this.hist.push(r.cents!); if (this.hist.length > 6) this.hist.shift();
      const c = median(this.hist); this.last = { ...r, cents: c, hz: r.target! * Math.pow(2, c / 1200) }; this.lastAt = now;
      return { ...this.last, hold: false, steady: this.hist.length >= 3 };
    }
    if (this.last && now - this.lastAt < 1400) return { ...this.last, level: r.level, hold: true, steady: true };
    this.last = null; this.hist = []; this.key = -99; return null;
  }
}
