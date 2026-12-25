/* The oud, put together the way the instrument is. A plectrum pulls two strings aside, one shortly after the other. Every part of their swing dies away in two steps:
   quickly while it pushes the table, then slowly while it moves along it. The bowl and the table answer with resonances of their own, first with a knock, then by
   colouring every part of the sound. A finger on a neck without frets shortens a stopped note, an open string rings on, and no two strings of a course are ever
   quite equal, so the high parts shimmer. How loud each part is, how fast it goes and how much stays was measured on the notes of a real oud.
   Pure computation: nothing here is a recording. */
import { rng } from './percussion.ts';

export type OudId = 'sharqi' | 'turki' | 'baghdadi';
/** How a string is set in motion: struck by the plectrum, or by a finger of the left hand while it still swings (a hammered or a pulled note). */
export type Touch = 'pick' | 'slur';
export interface OudKind {
  id: OudId; ar: string; sub: string;
  /** the bowl against the eastern one: its resonances move with its size */ size: number; /** how long the wood rings, against the eastern one */ ring: number; /** decibels per octave added above 700 Hz */ light: number; /** decibels added below 160 Hz */ deep: number;
  /** where the plectrum strikes, as a part of the string from the bridge */ at: number; /** where the plectrum's edge stops exciting high parts, in hertz */ edge: number;
  /** how long the strings ring, against the eastern oud */ hold: number; /** cents between the two strings of a course */ apart: number; /** the knock of the plectrum on the table */ knock: number;
}
/** What the body of a real oud does to each frequency, in decibels: worked out from the levels of the parts of a hundred and nine notes. */
const WOOD: [number, number][] = [[90, -17.9], [105, -14.1], [110, -12.3], [130, -8], [147, -6.8], [170, -1.2], [183, 1.8], [197, 2.1], [250, -1.1], [264, -3.9], [306, -7], [360, -6.3], [381, -5.6], [441, -8.6], [474, -11.8], [510, -17.2], [520, -18.1], [549, -19], [590, -17.4], [683, -10.9], [740, -12.9], [851, -19], [915, -20.8], [985, -20.7], [1050, -19.5], [1140, -16.3], [1500, -8.4], [1527, -8.4], [2200, -15.5], [2367, -17.1], [2740, -11.2], [2948, -10.8], [3200, -13.2], [3411, -13.7], [3948, -7.9], [4600, -11.3], [5289, -14.7], [6121, -11.7], [7000, -15.6], [7085, -16], [8200, -16.4]];
export const OUDS: OudKind[] = [
  { id: 'sharqi', ar: 'عود شرقي', sub: 'صندوق كبير وصوت دافئ', size: 1, ring: 1, light: 0.8, deep: 0, at: 0.158, edge: 5000, hold: 1, apart: 2.6, knock: 1 },
  { id: 'turki', ar: 'عود تركي', sub: 'صندوق أصغر وصوت ألمع', size: 0.88, ring: 0.9, light: 2.2, deep: -5, at: 0.125, edge: 6200, hold: 1.05, apart: 2.1, knock: 0.8 },
  { id: 'baghdadi', ar: 'عود بغدادي', sub: 'فرس متحرك ورنين أطول', size: 0.95, ring: 1.12, light: 1.3, deep: -2, at: 0.11, edge: 5600, hold: 1.55, apart: 1.5, knock: 0.7 },
];
export const oudKind = (id?: string): OudKind => OUDS.find((k) => k.id === id) || OUDS[0];

export interface PluckOpt { up?: boolean; /** an open string rings longer and brighter */ open?: boolean; /** 0 soft, 1 ordinary, 2 hard */ force?: number; touch?: Touch; kind?: string; /** another stroke of the same note is never quite the same */ seed?: number }

const curve = (T: [number, number][], f: number): number => { if (f <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (f <= T[i][0]) { const [a, x] = T[i - 1], [b, y] = T[i]; return x + ((y - x) * Math.log(f / a)) / Math.log(b / a); } return T[T.length - 1][1]; };
/** Decibels per second. The quick step that gives the stroke its bite, then what remains: long on an open string, shorter under a finger. Measured note by note. */
const QUICK: [number, number][] = [[100, 101], [150, 106], [300, 115], [400, 125], [600, 137], [700, 132], [900, 131], [1300, 130], [2000, 112], [2200, 113], [4000, 128], [4500, 135], [6000, 142], [9000, 197]];
const UNDER: [number, number][] = [[100, 25.7], [120, 27.2], [170, 25.9], [220, 25.9], [300, 22.7], [350, 21.1], [400, 19.3], [600, 18.1], [700, 18.4], [800, 16.6], [1000, 17.8], [1100, 18.8], [1600, 22.6], [2000, 25], [2600, 60], [3000, 89], [3600, 122.5], [4000, 129], [6000, 202.6], [7000, 254.4], [9000, 338.3]], OPEN: [number, number][] = [[70, 13.3], [120, 13.3], [220, 10.2], [300, 8.5], [350, 7.8], [400, 8.6], [600, 9.2], [700, 9.2], [800, 8.9], [1100, 14.4], [1200, 16.1], [1600, 25.2], [1800, 24.9], [2000, 23.3], [2800, 43.4], [3000, 48.5], [3600, 71.9], [4000, 78.3], [6000, 125.4], [7000, 159.7], [9000, 215.5]];
/** How much of each part stays after the quick step. */
const STAYS: [number, number][] = [[100, 0.73], [150, 0.71], [400, 0.83], [600, 0.88], [700, 0.91], [900, 0.92], [1100, 0.91], [1600, 0.82], [2000, 0.82], [2400, 0.65], [3400, 0.3], [4500, 0.05], [4600, 0.03], [6000, 0.03], [7000, 0.03]], HOLDS: [number, number][] = [[100, 0.84], [150, 0.82], [400, 0.9], [600, 0.9], [700, 0.9], [900, 0.88], [1100, 0.88], [1600, 0.8], [2000, 0.81], [2400, 0.64], [3400, 0.29], [4500, 0.04], [4600, 0.03], [6000, 0.03], [7000, 0.03]];

/** Colour of a body at a frequency, in decibels. */
const wood = (k: OudKind, f: number): number => curve(WOOD, f * k.size) + (f > 700 ? k.light * Math.log2(f / 700) : 0) + (f < 160 ? k.deep : 0);
const knocks = new Map<string, Float32Array>();
/** What one tap on the body sounds like: the air in the bowl, the first shapes of the table, then more and more shapes that lie close together. */
function knockOf(k: OudKind, fs: number): Float32Array {
  const key = k.id + fs, have = knocks.get(key); if (have) return have; const n = Math.round(fs * 0.36), y = new Float64Array(n), r = rng(11);
  for (let f = 101, i = 0; f < 8600; i++) {
    const F = f / k.size, t60 = (0.47 * Math.pow(101 / f, 0.72) + 0.005) * k.ring, a = Math.pow(10, (wood(k, F) + (r() - 0.5) * 4) / 20) * Math.pow(170 / f, 0.3), ph = i ? (r() - 0.5) * 2.6 : 0;
    if (F < fs * 0.45) { const w = (2 * Math.PI * F) / fs, d = Math.exp(-6.908 / (t60 * fs)), c = 2 * d * Math.cos(w), dd = d * d; let y1 = (-a * Math.sin(w - ph)) / d, y2 = (-a * Math.sin(2 * w - ph)) / dd; for (let j = 0; j < n; j++) { const v = c * y1 - dd * y2; y[j] += v; y2 = y1; y1 = v; } }
    f *= 1.62 - 0.52 * Math.min(1, i / 6) + (r() - 0.5) * 0.04;
  }
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(y[i])); const out = new Float32Array(n), fo = Math.round(fs * 0.04); for (let i = 0; i < n; i++) out[i] = (y[i] / pk) * (i > n - fo ? (n - i) / fo : 1); knocks.set(key, out); return out;
}

/** A sound starts so many seconds ahead of its beat: the plectrum is on the string before the note begins. */
export const LEAD = 0.013;
/** An upward stroke does not touch the table, and comes up more slowly. It lets go of the string this much earlier, so that it is felt on the beat like a downward one (measured: half of its height 5 to 12 ms after a downward stroke). */
const EARLY = 0.008;
/** Where in a sound the string is let go. */
export const letGo = (up?: boolean): number => (up ? LEAD - EARLY : LEAD);
/** One stroke of one course as mono sound. */
export function renderPluck(freq: number, fs: number, seconds = 2.6, o: PluckOpt = {}): Float32Array {
  const k = oudKind(o.kind), up = !!o.up, slur = o.touch === 'slur', force = Math.max(0, Math.min(2, o.force ?? 1)), rand = rng(Math.round(freq * 100) + (o.seed || 0) * 977 + (up ? 7 : 0) + (slur ? 13 : 0)), nrm = () => (rand() + rand() + rand() - 1.5) * 1.15, len = Math.floor(fs * seconds), y = new Float32Array(len), body = knockOf(k, fs);
  const lead = Math.round(fs * letGo(up && !slur)), at = k.at * (up ? 0.88 : 1) * (1 + (rand() - 0.5) * 0.16), edge = k.edge * [0.55, 1, 1.45][force] * (slur ? 0.24 : up ? 1.12 : 1), hold = k.hold * Math.pow(170 / Math.max(110, freq), o.open ? 0.3 : 0.4), LAST = o.open ? OPEN : UNDER, B = 0.000022 * Math.pow(freq / 150, 0.6);
  // the plectrum reaches the second string a few thousandths of a second later: a whole turn of the string, so that the two swing together and only the stroke sounds double
  const second = slur ? 0 : freq < 105 ? 0.0022 : Math.max(1, Math.round((up ? 0.0032 : 0.0048) * (1 + (rand() - 0.5) * 0.5) * freq)) / freq, strings: [number, number, number][] = up ? [[-0.5, 0, 0.95], [0.5, second, 0.6]] : [[0.5, 0, 1], [-0.5, second, 0.7]];
  const bend = (slur ? 1.5 : [4, 9, 16][force]) * Math.pow(Math.min(1.5, 200 / freq), 0.5) * 0.0005778, top = Math.min(9000, fs * 0.45);
  for (let h = 1; h <= 90; h++) {
    const f = freq * h * Math.sqrt(1 + B * h * h); if (f > top) break; const g = Math.pow(10, wood(k, f) / 20), turn = Math.sin(f * 0.0137) * 1.4, comb = 0.07 + 0.93 * Math.abs(Math.sin(Math.PI * h * at)), a0 = (g * comb * Math.pow(10, (nrm() * 2.6) / 20)) / (h * (1 + (f / edge) ** 2)); if (a0 < 6e-6) continue;
    const rise = 0.00646066 + 0.0187 * Math.pow(150 / Math.max(150, f), 0.95) * (slur ? 0.6 : 1), quick = curve(QUICK, f) / Math.sqrt(hold), slow = curve(LAST, f) / hold, rest = Math.min(0.98, curve(o.open ? HOLDS : STAYS, f) * (0.85 + 0.3 * rand()));
    strings.forEach(([side, delay, g0], s) => {
      const start = lead + Math.round(delay * fs), cents = side * k.apart + nrm() * (0.09 + 0.55 * k.apart) * Math.min(1, 0.25 + f / 2200);
      for (let q = 0; q < 2; q++) {
        const R = (q ? slow : quick) * (1 + nrm() * 0.12), a = a0 * g0 * (q ? rest : Math.max(0.05, 1 - rest)), w = (2 * Math.PI * f * Math.pow(2, (cents + q * nrm() * 0.4 * k.apart) / 1200)) / fs, dec = Math.pow(10, -R / (20 * fs)), end = Math.min(len, start + Math.round((fs * Math.max(8, 20 * Math.log10(a / 1.6e-5))) / R)), up1 = Math.exp(-1 / (rise * fs)), ph = turn + (s ? nrm() * 0.25 : 0);
        let c = Math.cos(ph) * a, d = Math.sin(ph) * a, on = 1, i = start; const flat = Math.min(end, start + Math.round(fs * 0.24));
        while (i < flat) { const t = (i - start) / fs, W = w * (1 + bend * Math.exp(-t / 0.05)), C = Math.cos(W) * dec, S = Math.sin(W) * dec, to = Math.min(flat, i + 48); for (; i < to; i++) { y[i] += d * (1 - on); on *= up1; const e = c * C - d * S; d = c * S + d * C; c = e; } }
        const C = Math.cos(w) * dec, S = Math.sin(w) * dec; for (; i < end; i++) { y[i] += d; const e = c * C - d * S; d = c * S + d * C; c = e; }
      }
    });
  }
  let e0 = 0; const m = Math.min(len, Math.round(fs * 0.2)); for (let i = 0; i < m; i++) e0 += y[i] * y[i]; const lvl = Math.sqrt(e0 / m) || 1;
  if (!slur) strings.forEach(([, delay, g0], s) => { // the plectrum drags over the string before it lets go; it touches the table after a downward stroke
    const go = lead + Math.round(delay * fs), drag = Math.round(fs * (up ? 0.0035 : 0.005)), nz = 0.458 * lvl * [0.5, 0.95, 1.5][force] * (up ? 0.8 : 1) * (s ? 0.75 : 1); let l1 = 0, l2 = 0, l3 = 0; for (let i = -drag; i < fs * 0.02; i++) { const x = rand() * 2 - 1; l1 += 0.12 * (x - l1); l2 += 0.2 * (l1 - l2); l3 += 0.035 * (l1 - l3); const env = i < 0 ? 0.3 * ((i + drag) / drag) ** 2 : Math.exp(-i / (fs * 0.0021)) + 0.09 * Math.exp(-i / (fs * 0.011)), j = go + i; if (j >= 0 && j < len) y[j] += ((l1 - l2) * 1.9 + (l2 - l3) * 0.5) * env * nz; }
    const kn = 2.72 * lvl * k.knock * g0 * (up ? 0.45 : 1.15) * [0.5, 0.95, 1.7][force] * (s ? 0.6 : 1); for (let i = 0; i < body.length && go + i < len; i++) y[go + i] += kn * body[i]; });
  else { const kn = lvl * 0.16; for (let i = 0; i < body.length && lead + i < len; i++) y[lead + i] += kn * body[i]; }
  // strokes sound about equally loud over the whole range; a little of the body's own unevenness stays
  const want = 0.15 * Math.pow(freq / 200, -0.08), sc = (want / lvl) * Math.pow(lvl / (want * 2.2), 0.12) * (slur ? 0.6 : up ? 0.9 : 1), fo = Math.floor(fs * 0.12); let pk = 0; for (let i = 0; i < len; i++) { y[i] *= sc * (i > len - fo ? (len - i) / fo : 1); pk = Math.max(pk, Math.abs(y[i])); } if (pk > 0.97) for (let i = 0; i < len; i++) y[i] *= 0.97 / pk; return y;
}

/** The strings that nobody plucks. When a note is played, every open string that has a part near one of its parts swings along and goes on when the note has ended: that is what makes
    an oud sound like a box of strings and not like one string. This is what they answer to a single click; a sound that is convolved with it has them ringing behind it. */
export const ANSWER = 0.0474, ANSWER_SEC = 2.2;
export function answerOf(open: number[], fs: number, kind?: string): Float32Array {
  const k = oudKind(kind), n = Math.round(fs * ANSWER_SEC), y = new Float32Array(n), r = rng(9);
  open.slice(0, 7).forEach((f0, s) => { for (let h = 1; h < 24; h++) { const f = f0 * h * Math.sqrt(1 + 2e-5 * h * h); if (f > 2600) break; for (const side of [-0.5, 0.6]) { const w = (2 * Math.PI * f * Math.pow(2, (side * k.apart + (r() - 0.5) * 1.6) / 1200)) / fs, t60 = 6 * k.hold * Math.pow(150 / Math.max(150, f), 0.67) * (s < 5 ? 1 : 0.8), d = Math.exp(-6.908 / (t60 * fs)), a = Math.pow(h, -0.78) * (0.6 + 0.8 * r()), ph = r() * 6.283, C = Math.cos(w) * d, S = Math.sin(w) * d; let c = Math.cos(ph) * a, q = Math.sin(ph) * a; for (let i = 0; i < n; i++) { y[i] += q; const e = c * C - q * S; q = c * S + q * C; c = e; } } } });
  const up = fs * 0.006, fo = Math.round(fs * 0.5), m = Math.round(fs * 1.2); let e = 0; for (let i = 0; i < n; i++) { y[i] *= Math.min(1, i / up) * (i > n - fo ? 0.5 - 0.5 * Math.cos((Math.PI * (n - i)) / fo) : 1); if (i < m) e += y[i] * y[i]; } const g = ANSWER / Math.sqrt(e || 1); for (let i = 0; i < n; i++) y[i] *= g; return y;
}

export interface Struck { t: number; dur: number; freq: number; v?: number; up?: boolean; glide?: number }
/** Mixes strokes into one track: each note is damped when the next one of the same melody starts. */
export function renderNotes(notes: Struck[], fs: number, total?: number): Float32Array {
  const end = total ?? Math.max(...notes.map((n) => n.t + n.dur)) + 1.2, y = new Float32Array(Math.ceil(end * fs)), cache = new Map<string, Float32Array>();
  for (const n of notes) {
    const key = n.freq.toFixed(2) + (n.up ? 'u' : 'd');
    if (!cache.has(key)) cache.set(key, renderPluck(n.freq, fs, 2.6, { up: n.up }));
    const s = cache.get(key)!, at = Math.round((n.t - letGo(n.up)) * fs), hold = Math.round((n.dur + letGo(n.up)) * fs), v = n.v ?? 0.8, rel = fs * 0.055;
    for (let i = 0; i < s.length && at + i < y.length; i++) { if (at + i < 0) continue; const g = i < hold ? 1 : Math.exp(-(i - hold) / rel); if (g < 1e-4) break; y[at + i] += s[i] * v * g; }
  }
  return y;
}
