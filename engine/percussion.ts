/* Percussion instruments of the Arab world. Their strokes are recordings (engine/drumbank.ts); until those are there, or where one is missing, the stroke is worked out: modal membranes,
   jingles, metal, claps. Both give plain samples, so the same code feeds the app, the track for a locked screen and the tests. */
import { type DrumBank, TAKES, openBank, recorded } from './drumbank.ts';

export type InstId = 'darbuka' | 'dohola' | 'riqq' | 'daff' | 'tabl' | 'sagat' | 'bendir' | 'tar' | 'naqqarat' | 'guellal' | 'krakeb' | 'taarija' | 'claps' | 'shaker';
export interface Instrument { id: InstId; ar: string; strokes: string; pan: number; gain: number }
/** strokes: which letters the instrument can sound. D low, T high, K/k/t lighter high strokes, S slap, J/j jingles, x closed metal, o open metal, X clap. */
export const INSTRUMENTS: Instrument[] = [
  { id: 'darbuka', ar: 'دربوكة', strokes: 'DTKSkt', pan: 0, gain: 1 },
  { id: 'dohola', ar: 'دهلة', strokes: 'DTS', pan: -0.12, gain: 0.95 },
  { id: 'riqq', ar: 'رق', strokes: 'DTKJjkt', pan: 0.35, gain: 0.9 },
  { id: 'daff', ar: 'دف', strokes: 'DTKkt', pan: -0.3, gain: 0.85 },
  { id: 'tabl', ar: 'طبل كبير', strokes: 'DTkt', pan: -0.15, gain: 0.95 },
  { id: 'sagat', ar: 'صاجات', strokes: 'ox', pan: 0.45, gain: 0.42 },
  { id: 'bendir', ar: 'بندير', strokes: 'DTKkt', pan: -0.25, gain: 0.95 },
  { id: 'tar', ar: 'طار', strokes: 'DTKJjkt', pan: 0.3, gain: 0.75 },
  { id: 'naqqarat', ar: 'نغارات', strokes: 'DTKkt', pan: -0.4, gain: 0.7 },
  { id: 'guellal', ar: 'قلّال', strokes: 'DTKkt', pan: 0.1, gain: 0.95 },
  { id: 'krakeb', ar: 'قراقب', strokes: 'xo', pan: 0.4, gain: 0.5 },
  { id: 'taarija', ar: 'تعريجة', strokes: 'DTkt', pan: 0.25, gain: 0.7 },
  { id: 'claps', ar: 'كفّ', strokes: 'X', pan: -0.45, gain: 0.6 },
  { id: 'shaker', ar: 'خشخيشة', strokes: 'x', pan: -0.38, gain: 0.7 },
];
export const instById = (id: string) => INSTRUMENTS.find((i) => i.id === id)!;

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type Mode = [f: number, amp: number, tau: number];
type Noise = { fc: number; q: number; amp: number; tau: number; at?: number };
interface Spec { len: number; modes?: Mode[]; glide?: number; glideTau?: number; noise?: Noise[]; buzz?: { amp: number; tau: number; fc: number; f: number }; jing?: { amp: number; tau: number; n: number; lo: number; hi: number; hits: number; spread: number }; peak: number; soft?: number }

// ratios of the first modes of a stretched circular membrane
const MEM = [1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.6, 4.06];
const mem = (f0: number, amps: number[], tau0: number, fall = 0.62): Mode[] => amps.map((a, i) => [f0 * MEM[i], a, tau0 * Math.pow(fall, i)] as Mode);

const SPECS: Record<string, Spec> = {
  // goblet drum: low resonance of the cavity with a short pitch fall; the rim stroke rings the high modes
  'darbuka.D': { len: 0.55, modes: [[84, 1, 0.17], [168, 0.24, 0.07], [226, 0.16, 0.05], [352, 0.07, 0.03]], glide: 0.62, glideTau: 0.022, noise: [{ fc: 900, q: 0.8, amp: 0.22, tau: 0.004 }], peak: 0.95 },
  'darbuka.T': { len: 0.2, modes: [[410, 0.32, 0.035], [742, 0.42, 0.036], [1180, 0.4, 0.03], [1760, 0.3, 0.022], [2480, 0.2, 0.015], [3350, 0.12, 0.01]], noise: [{ fc: 3600, q: 1.1, amp: 0.95, tau: 0.007 }, { fc: 6800, q: 1.2, amp: 0.35, tau: 0.004 }], peak: 0.82 },
  'darbuka.K': { len: 0.16, modes: [[390, 0.26, 0.028], [700, 0.32, 0.028], [1090, 0.28, 0.022], [1610, 0.18, 0.016]], noise: [{ fc: 2700, q: 1, amp: 0.6, tau: 0.006 }], peak: 0.6 },
  'darbuka.S': { len: 0.14, modes: [[265, 0.5, 0.02], [520, 0.35, 0.016], [910, 0.3, 0.012]], noise: [{ fc: 1900, q: 0.7, amp: 1, tau: 0.009 }, { fc: 5200, q: 0.9, amp: 0.4, tau: 0.005 }], peak: 0.85 },
  // riqq: small tambourine, five rows of cymbals
  'riqq.D': { len: 0.35, modes: mem(196, [1, 0.35, 0.18, 0.1], 0.07), glide: 0.18, glideTau: 0.02, noise: [{ fc: 1200, q: 0.8, amp: 0.25, tau: 0.004 }], jing: { amp: 0.16, tau: 0.05, n: 10, lo: 5200, hi: 11500, hits: 3, spread: 0.012 }, peak: 0.8 },
  'riqq.T': { len: 0.3, modes: mem(640, [0.6, 0.5, 0.3, 0.2, 0.1], 0.02), noise: [{ fc: 3800, q: 1, amp: 0.7, tau: 0.005 }], jing: { amp: 0.55, tau: 0.055, n: 12, lo: 5000, hi: 12000, hits: 4, spread: 0.014 }, peak: 0.78 },
  'riqq.K': { len: 0.24, modes: mem(600, [0.4, 0.3, 0.2], 0.016), noise: [{ fc: 3200, q: 1, amp: 0.4, tau: 0.005 }], jing: { amp: 0.34, tau: 0.045, n: 10, lo: 5000, hi: 11500, hits: 3, spread: 0.012 }, peak: 0.5 },
  'riqq.J': { len: 0.32, jing: { amp: 1, tau: 0.07, n: 14, lo: 4800, hi: 12500, hits: 5, spread: 0.02 }, peak: 0.6 },
  'riqq.j': { len: 0.24, jing: { amp: 1, tau: 0.045, n: 12, lo: 5200, hi: 12000, hits: 3, spread: 0.012 }, peak: 0.3 },
  // daff: wide frame drum without jingles
  'daff.D': { len: 0.7, modes: mem(92, [1, 0.4, 0.24, 0.16, 0.1, 0.06], 0.2, 0.66), glide: 0.1, glideTau: 0.03, noise: [{ fc: 700, q: 0.7, amp: 0.3, tau: 0.006 }], peak: 0.92 },
  'daff.T': { len: 0.3, modes: mem(248, [0.4, 0.5, 0.42, 0.34, 0.24, 0.16], 0.045, 0.8), noise: [{ fc: 2600, q: 0.8, amp: 0.7, tau: 0.006 }], peak: 0.75 },
  'daff.K': { len: 0.24, modes: mem(236, [0.4, 0.4, 0.3, 0.2], 0.035, 0.8), noise: [{ fc: 2000, q: 0.8, amp: 0.45, tau: 0.006 }], peak: 0.5 },
  // tabl: big two-headed drum, mallet on one side and a thin stick on the other
  'tabl.D': { len: 0.8, modes: mem(58, [1, 0.42, 0.22, 0.14, 0.08], 0.24, 0.6), glide: 0.34, glideTau: 0.03, noise: [{ fc: 420, q: 0.7, amp: 0.45, tau: 0.009 }], peak: 0.97 },
  'tabl.T': { len: 0.2, modes: mem(310, [0.4, 0.4, 0.34, 0.26, 0.18], 0.028, 0.8), noise: [{ fc: 3100, q: 0.9, amp: 0.95, tau: 0.006 }], peak: 0.72 },
  // sagat: finger cymbals, almost harmonic pair with slow beating
  'sagat.o': { len: 1.1, modes: [[2860, 0.7, 0.34], [2894, 0.6, 0.31], [4520, 0.5, 0.22], [6210, 0.42, 0.16], [8080, 0.3, 0.1], [10400, 0.18, 0.06]], noise: [{ fc: 7000, q: 1, amp: 0.35, tau: 0.003 }], peak: 0.6 },
  'sagat.x': { len: 0.12, modes: [[2860, 0.6, 0.014], [4520, 0.5, 0.012], [6210, 0.4, 0.01], [8080, 0.3, 0.008]], noise: [{ fc: 6500, q: 1, amp: 0.6, tau: 0.004 }], peak: 0.45 },
  // bendir: frame drum with gut snares buzzing on the inner side of the skin
  'bendir.D': { len: 0.8, modes: mem(98, [1, 0.46, 0.28, 0.18, 0.12, 0.08], 0.21, 0.68), glide: 0.08, glideTau: 0.04, noise: [{ fc: 800, q: 0.7, amp: 0.3, tau: 0.006 }], buzz: { amp: 0.11, tau: 0.14, fc: 1900, f: 98 }, peak: 0.95 },
  'bendir.T': { len: 0.4, modes: mem(226, [0.4, 0.5, 0.42, 0.32, 0.22, 0.14], 0.05, 0.82), noise: [{ fc: 2400, q: 0.8, amp: 0.6, tau: 0.007 }], buzz: { amp: 0.24, tau: 0.08, fc: 2900, f: 226 }, peak: 0.78 },
  'bendir.K': { len: 0.3, modes: mem(214, [0.36, 0.36, 0.28, 0.2], 0.04, 0.8), noise: [{ fc: 1900, q: 0.8, amp: 0.4, tau: 0.006 }], buzz: { amp: 0.17, tau: 0.06, fc: 2600, f: 214 }, peak: 0.5 },
  // tar of the Maghreb: larger tambourine than the riqq, heavier cymbals
  'tar.D': { len: 0.45, modes: mem(150, [1, 0.4, 0.22, 0.12], 0.1), glide: 0.14, glideTau: 0.025, noise: [{ fc: 1000, q: 0.8, amp: 0.25, tau: 0.005 }], jing: { amp: 0.2, tau: 0.08, n: 10, lo: 3800, hi: 9500, hits: 3, spread: 0.016 }, peak: 0.85 },
  'tar.T': { len: 0.36, modes: mem(470, [0.6, 0.5, 0.3, 0.2], 0.026), noise: [{ fc: 3300, q: 1, amp: 0.6, tau: 0.005 }], jing: { amp: 0.6, tau: 0.09, n: 12, lo: 3600, hi: 10000, hits: 4, spread: 0.018 }, peak: 0.78 },
  'tar.K': { len: 0.28, modes: mem(440, [0.4, 0.3, 0.2], 0.02), noise: [{ fc: 2800, q: 1, amp: 0.4, tau: 0.005 }], jing: { amp: 0.36, tau: 0.06, n: 10, lo: 3700, hi: 9600, hits: 3, spread: 0.014 }, peak: 0.5 },
  'tar.J': { len: 0.42, jing: { amp: 1, tau: 0.1, n: 14, lo: 3500, hi: 10500, hits: 5, spread: 0.026 }, peak: 0.6 },
  'tar.j': { len: 0.3, jing: { amp: 1, tau: 0.06, n: 12, lo: 3800, hi: 10000, hits: 3, spread: 0.014 }, peak: 0.3 },
  // naqqarat: pair of small kettledrums played with sticks
  'naqqarat.D': { len: 0.35, modes: [[186, 1, 0.09], [279, 0.4, 0.07], [372, 0.22, 0.05], [465, 0.12, 0.035]], glide: 0.06, glideTau: 0.02, noise: [{ fc: 1500, q: 0.9, amp: 0.4, tau: 0.004 }], peak: 0.85 },
  'naqqarat.T': { len: 0.26, modes: [[318, 1, 0.055], [477, 0.45, 0.04], [636, 0.26, 0.03], [795, 0.14, 0.02]], glide: 0.05, glideTau: 0.015, noise: [{ fc: 2600, q: 0.9, amp: 0.5, tau: 0.004 }], peak: 0.78 },
  // guellal: long cylinder with one skin and snares, the drum of western Algeria and the Oriental
  'guellal.D': { len: 0.5, modes: [[118, 1, 0.13], [236, 0.3, 0.06], [310, 0.22, 0.05], [452, 0.1, 0.03]], glide: 0.24, glideTau: 0.02, noise: [{ fc: 1000, q: 0.8, amp: 0.3, tau: 0.005 }], buzz: { amp: 0.08, tau: 0.08, fc: 2300, f: 118 }, peak: 0.92 },
  'guellal.T': { len: 0.26, modes: [[520, 0.45, 0.032], [830, 0.42, 0.028], [1290, 0.3, 0.02], [1900, 0.2, 0.014]], noise: [{ fc: 3000, q: 1, amp: 0.8, tau: 0.007 }], buzz: { amp: 0.3, tau: 0.05, fc: 3200, f: 260 }, peak: 0.8 },
  // krakeb: pairs of iron castanets, two plates landing a few milliseconds apart
  'krakeb.x': { len: 0.14, modes: [[1180, 0.5, 0.016], [2050, 0.6, 0.018], [3420, 0.55, 0.014], [5230, 0.4, 0.011], [7150, 0.3, 0.008]], noise: [{ fc: 4200, q: 0.8, amp: 0.7, tau: 0.004 }, { fc: 4200, q: 0.8, amp: 0.5, tau: 0.004, at: 0.008 }], peak: 0.7 },
  'krakeb.o': { len: 0.34, modes: [[1180, 0.5, 0.05], [2050, 0.65, 0.065], [3420, 0.6, 0.05], [5230, 0.42, 0.035], [7150, 0.3, 0.025]], noise: [{ fc: 4500, q: 0.8, amp: 0.7, tau: 0.004 }, { fc: 4500, q: 0.8, amp: 0.55, tau: 0.004, at: 0.009 }], peak: 0.85 },
  // taarija: small clay drum with a snare under the skin
  'taarija.D': { len: 0.26, modes: [[262, 1, 0.06], [415, 0.4, 0.04], [560, 0.25, 0.03]], glide: 0.12, glideTau: 0.015, noise: [{ fc: 1700, q: 0.9, amp: 0.4, tau: 0.004 }], buzz: { amp: 0.12, tau: 0.05, fc: 3000, f: 262 }, peak: 0.78 },
  'taarija.T': { len: 0.18, modes: [[690, 0.6, 0.026], [1090, 0.5, 0.022], [1720, 0.34, 0.016], [2500, 0.2, 0.011]], noise: [{ fc: 4200, q: 1, amp: 0.8, tau: 0.005 }], buzz: { amp: 0.3, tau: 0.035, fc: 3600, f: 340 }, peak: 0.75 },
  'dohola.D': { len: 0.8, modes: [[74, 1, 0.24], [148, 0.26, 0.09], [212, 0.2, 0.07], [330, 0.12, 0.04]], glide: 0.3, glideTau: 0.025, noise: [{ fc: 700, q: 0.8, amp: 0.25, tau: 0.005 }], peak: 0.95 },
  'dohola.T': { len: 0.24, modes: [[300, 0.4, 0.04], [520, 0.42, 0.036], [830, 0.36, 0.028], [1240, 0.24, 0.02]], noise: [{ fc: 2600, q: 1, amp: 0.8, tau: 0.007 }], peak: 0.7 },
  'dohola.S': { len: 0.16, modes: [[180, 0.6, 0.024], [360, 0.35, 0.018], [640, 0.3, 0.013]], noise: [{ fc: 1500, q: 0.7, amp: 0.9, tau: 0.01 }], peak: 0.8 },
  'shaker.x': { len: 0.12, noise: [{ fc: 9500, q: 1.1, amp: 0.8, tau: 0.022, at: 0.006 }, { fc: 7000, q: 1, amp: 0.3, tau: 0.03 }], peak: 0.4 },
  'claps.X': { len: 0.22, noise: [{ fc: 1250, q: 1.3, amp: 0.8, tau: 0.004 }, { fc: 1500, q: 1.2, amp: 0.7, tau: 0.004, at: 0.009 }, { fc: 1100, q: 1.2, amp: 0.75, tau: 0.005, at: 0.019 }, { fc: 1350, q: 0.9, amp: 1, tau: 0.022, at: 0.028 }], peak: 0.8 },
};
/** Lighter strokes reuse the nearest full one at a lower level. */
const FALLBACK: Record<string, [string, number]> = { K: ['T', 0.62], k: ['K', 0.55], t: ['K', 0.7], S: ['T', 1], J: ['T', 0.8], j: ['K', 0.5] };
function resolve(inst: string, s: string): { key: string; g: number } | null {
  let g = 1, c = s;
  for (let n = 0; n < 4; n++) {
    if (SPECS[inst + '.' + c]) return { key: inst + '.' + c, g };
    const f = FALLBACK[c]; if (!f) return null;
    c = f[0]; g *= f[1];
  }
  return null;
}

function addNoise(y: Float32Array, fs: number, n: Noise, rand: () => number) {
  const w = (2 * Math.PI * n.fc) / fs, al = Math.sin(w) / (2 * n.q), cw = Math.cos(w), a0 = 1 + al;
  const b0 = al / a0, b2 = -al / a0, a1 = (-2 * cw) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const s0 = Math.round((n.at || 0) * fs), N = Math.min(y.length - s0, Math.ceil(n.tau * 9 * fs));
  const comp = Math.sqrt(1 / Math.max(0.02, al)); // keep the level of narrow bands
  for (let i = 0; i < N; i++) {
    const x = rand() * 2 - 1;
    const v = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = v;
    y[s0 + i] += v * comp * n.amp * Math.exp(-i / (n.tau * fs));
  }
}

function renderSpec(sp: Spec, fs: number, seed: number): Float32Array {
  const len = Math.floor(sp.len * fs), y = new Float32Array(len), rand = rng(seed);
  for (const [f, a, tau] of sp.modes || []) {
    if (f > fs * 0.45) continue;
    let ph = rand() * 0.6;
    const gl = sp.glide ? sp.glide * Math.min(1, 160 / f + 0.15) : 0, gt = (sp.glideTau || 0.02) * fs;
    const k = Math.exp(-1 / (tau * fs)); let e = a, g = gl; const gk = Math.exp(-1 / gt), w = (2 * Math.PI * f) / fs;
    for (let i = 0; i < len; i++) { ph += w * (1 + g); y[i] += e * Math.sin(ph); e *= k; g *= gk; if (e < 1e-5) break; }
  }
  for (const n of sp.noise || []) addNoise(y, fs, n, rand);
  if (sp.buzz) { // snares slap the skin once per swing: noise gated by the membrane motion
    const b = sp.buzz, z = new Float32Array(len); addNoise(z, fs, { fc: b.fc, q: 0.8, amp: b.amp, tau: b.tau }, rand);
    for (let i = 0; i < len; i++) { const s = Math.sin((2 * Math.PI * b.f * i) / fs); y[i] += z[i] * Math.max(0, s) * 1.6 * Math.min(1, i / (0.004 * fs)); }
  }
  if (sp.jing) {
    const j = sp.jing;
    for (let h = 0; h < j.hits; h++) {
      const at = Math.round((h === 0 ? 0 : (h - 0.4 + rand() * 0.6) * (j.spread / j.hits)) * fs * 1.6), g = j.amp * (h === 0 ? 1 : 0.45 + rand() * 0.4);
      for (let p = 0; p < j.n; p++) {
        const f = j.lo * Math.pow(j.hi / j.lo, (p + rand() * 0.8) / j.n); if (f > fs * 0.46) continue;
        const w = (2 * Math.PI * f) / fs, tau = j.tau * (1.25 - (0.75 * p) / j.n) * (0.7 + rand() * 0.6), k = Math.exp(-1 / (tau * fs));
        let e = (g * (0.5 + rand() * 0.5)) / Math.sqrt(j.n), ph = rand() * 6.28;
        for (let i = at; i < len; i++) { ph += w; y[i] += e * Math.sin(ph); e *= k; if (e < 1e-5) break; }
      }
    }
  }
  // very short fade-in removes the starting step, the tail fades out; then the level is set
  const fi = Math.max(2, Math.floor(fs * 0.0004)), fo = Math.floor(fs * 0.03);
  let dc = 0; for (let i = 0; i < len; i++) dc += y[i]; dc /= len;
  let pk = 0;
  for (let i = 0; i < len; i++) { y[i] = (y[i] - dc) * (i < fi ? i / fi : 1) * (i > len - fo ? (len - i) / fo : 1); const a = Math.abs(y[i]); if (a > pk) pk = a; }
  const g = pk ? sp.peak / pk : 1; for (let i = 0; i < len; i++) y[i] *= g;
  return y;
}

let bank: DrumBank | null = null;
/** Hands over the file with the recorded strokes. */
export const setDrums = (b: ArrayBuffer | null): void => { bank = b ? openBank(b) : null; };
export const drumsReady = (): boolean => !!bank;
/** Which recordings serve a stroke that has none of its own, and how much weaker they are played: a light tak is a tak, softly struck. */
const LIGHT: Record<string, [string, number][]> = { K: [['T', 0.8]], t: [['T', 1], ['K', 1]], k: [['K', 1], ['T', 0.85]], S: [['T', 1.05]], J: [['T', 0.8]], j: [['K', 0.7], ['T', 0.5]] };
/** How many recordings a stroke can choose from. */
export function takesOf(key: string, hard: boolean): number { const [i, s] = key.split('.'), t = TAKES[key] || (LIGHT[s] || []).map(([c]) => TAKES[i + '.' + c]).find(Boolean); return t ? Math.max(1, hard ? t[0] : t[1] || t[0]) : 2; }
/** One stroke of one instrument, or null when the instrument has no such stroke. variant: which recording, a strong one below 16 and a soft one from there on. */
export function renderStroke(inst: string, stroke: string, fs: number, variant = 0): Float32Array | null {
  if (bank) { const y = recorded(bank, inst + '.' + stroke, variant, fs); if (y) return y; for (const [c, g] of LIGHT[stroke] || []) { const z = recorded(bank, inst + '.' + c, variant, fs); if (z) { if (g !== 1) for (let i = 0; i < z.length; i++) z[i] *= g; return z; } } }
  const r = resolve(inst, stroke);
  if (!r) return null;
  const y = renderSpec(SPECS[r.key], fs, (r.key.charCodeAt(0) * 7919 + r.key.charCodeAt(r.key.length - 1) * 131 + variant * 977) >>> 0);
  if (r.g !== 1) for (let i = 0; i < y.length; i++) y[i] *= r.g;
  return y;
}

/** Where all drums meet. What a hand plays goes through untouched, with everything that stands between a strong stroke and a weak one; only the peak of several strong strokes together is rounded, so that it
    never pushes the oud down in the common limiter. The live sound and the rendered tracks go through the same curve. */
export const soft = (x: number): number => { const a = Math.abs(x), k = 0.62; return a <= k ? x : Math.sign(x) * (k + (0.98 - k) * Math.tanh((a - k) / (0.98 - k))); };

/* ---------- metronome voices ---------- */
export type ClickVoice = 'wood' | 'click' | 'bell' | 'riqq' | 'darbuka';
export const CLICK_VOICES: { id: ClickVoice; ar: string }[] = [
  { id: 'wood', ar: 'خشب' }, { id: 'click', ar: 'نقرة' }, { id: 'bell', ar: 'جرس' }, { id: 'riqq', ar: 'رق' }, { id: 'darbuka', ar: 'دربوكة' },
];
/** level: 2 bar accent, 1 beat, 0 subdivision. */
export function renderClick(voice: ClickVoice, level: 0 | 1 | 2, fs: number): Float32Array {
  const g = level === 2 ? 1 : level === 1 ? 0.72 : 0.5; // three clicks that are told apart by their pitch as well: high, middle, low. The soft one is six decibels under the strong one, so that it is still heard beside a drum
  if (voice === 'riqq' || voice === 'darbuka') {
    const y = renderStroke(voice, level === 2 ? 'D' : level === 1 ? 'T' : 'K', fs)!;
    for (let i = 0; i < y.length; i++) y[i] *= level === 0 ? 0.75 : 1;
    return y;
  }
  const sp: Spec = voice === 'wood'
    ? { len: 0.09, modes: (level === 2 ? [[1320, 1, 0.012], [2240, 0.5, 0.008], [3580, 0.25, 0.005]] : level === 1 ? [[930, 1, 0.012], [1610, 0.45, 0.008], [2600, 0.2, 0.005]] : [[760, 1, 0.012], [1330, 0.6, 0.009], [2180, 0.3, 0.006]]) as Mode[], noise: [{ fc: 3000, q: 0.8, amp: 0.25, tau: 0.002 }], peak: 0.95 * g }
    : voice === 'bell'
      ? { len: 0.6, modes: (level === 2 ? [[1568, 1, 0.12], [3150, 0.4, 0.08], [4720, 0.25, 0.05]] : level === 1 ? [[1175, 1, 0.08], [2360, 0.35, 0.05], [3540, 0.2, 0.03]] : [[880, 1, 0.07], [1765, 0.45, 0.05], [2650, 0.25, 0.03]]) as Mode[], peak: 0.8 * g }
      : { len: 0.05, modes: [[level === 2 ? 1900 : level === 1 ? 1250 : 940, 1, 0.009]], peak: 0.95 * g };
  return renderSpec(sp, fs, 11 + level);
}
