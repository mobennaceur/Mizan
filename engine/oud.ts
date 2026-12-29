/* The oud, computed. A plectrum pulls two strings aside, one a few thousandths of a second after the other; each of their parts dies away in two steps, first while it pushes the table, then more slowly while it
   moves along it; the bowl and the table colour every part and answer the stroke with a noise of their own. How strong each part is at the beginning, how fast it falls and how much noise stands between the parts was
   measured on single notes of a recorded oud (six open strings, up to 134 parts each) and on notes of a second one, and the voice was refined against both: see docs/SOUND.md.
   It stays a computation. Whoever wants a recorded oud gives the app his own: engine/myoud.ts. */
import { rng } from './percussion.ts';

export type OudId = 'sharqi' | 'turki' | 'baghdadi';
/** How a string is set in motion: struck by the plectrum, or by a finger of the left hand while it still swings (a hammered or a pulled note). */
export type Touch = 'pick' | 'slur';
export interface OudKind {
  id: OudId; ar: string; sub: string;
  /** the bowl against the eastern one: its resonances move with its size */ size: number; /** how long the wood rings, against the eastern one */ ring: number; /** decibels per octave added above 700 Hz */ light: number; /** decibels added below 160 Hz */ deep: number;
  /** where the plectrum strikes, as a part of the string from the bridge */ at: number; /** how long the strings ring, against the eastern oud */ hold: number; /** cents between the two strings of a course */ apart: number; /** the knock of the plectrum on the table */ knock: number;
}
/** What the wood does to each frequency, in decibels, against a string whose parts fall by six decibels for each octave. Below the air in the bowl (about 110 Hz) an oud gives almost nothing: the lowest strings are heard by their second and third parts. Between 700 and 3000 Hz it is loud: that is its nasal, open tone. */
const WOOD: [number, number][] = [[55, -38.1], [65, -29.4], [75, -21.9], [87, -13.2], [98, -7.1], [110, -1.7], [135, -3.3], [160, -0.3], [185, 1.2], [205, 0.9], [230, -0.9], [260, -3.2], [300, -5.7], [340, -7.4], [390, -6.3], [440, -6], [500, -4.4], [570, -2.4], [650, -1.2], [740, -4], [850, -6.5], [970, -8], [1100, -7.3], [1250, -5.2], [1450, -3.5], [1650, -1.5], [1900, 0.9], [2200, -0.3], [2500, -1.7], [2900, -3.7], [3300, -5.5], [3800, -6.7], [4400, -7.5], [5100, -8.6], [5900, -9.8], [6800, -9.7], [8000, -10], [10500, -14.1]];
export const OUDS: OudKind[] = [
  { id: 'sharqi', ar: 'عود شرقي', sub: 'صندوق كبير وصوت دافئ', size: 1, ring: 1, light: 0, deep: 0, at: 0.238, hold: 1, apart: 2.3, knock: 1 },
  { id: 'turki', ar: 'عود تركي', sub: 'صندوق أصغر وصوت ألمع', size: 0.9, ring: 0.9, light: 1.2, deep: -4, at: 0.19, hold: 1.1, apart: 1.9, knock: 0.8 },
  { id: 'baghdadi', ar: 'عود بغدادي', sub: 'فرس متحرك ورنين أطول', size: 0.96, ring: 1.12, light: 0.5, deep: -2, at: 0.165, hold: 1.5, apart: 1.4, knock: 0.7 },
];
export const oudKind = (id?: string): OudKind => OUDS.find((k) => k.id === id) || OUDS[0];

export interface PluckOpt { up?: boolean; /** an open string rings longer and brighter */ open?: boolean; /** 0 soft, 1 ordinary, 2 hard */ force?: number; touch?: Touch; kind?: string; /** another stroke of the same note is never quite the same */ seed?: number }

const curve = (T: [number, number][], f: number): number => { if (f <= T[0][0]) { const [a, x] = T[0], [b, y] = T[1]; return x + ((y - x) * Math.log(f / a)) / Math.log(b / a); } for (let i = 1; i < T.length; i++) if (f <= T[i][0]) { const [a, x] = T[i - 1], [b, y] = T[i]; return x + ((y - x) * Math.log(f / a)) / Math.log(b / a); } return T[T.length - 1][1]; };
/** Decibels per second at first, and afterwards; and how much of a part stays after the first step, in decibels. */
const QUICK: [number, number][] = [[80, 36.6], [170, 30.5], [265, 56.6], [380, 23.6], [520, 19.8], [690, 62.2], [900, 74.3], [1140, 75], [1490, 70.5], [1930, 108.3], [2500, 85], [3100, 110.7], [4000, 138.5], [5200, 241.5], [7000, 275.1], [10000, 256.1]], SLOW: [number, number][] = [[80, 8.6], [170, 7.8], [265, 11.2], [380, 6.9], [520, 5], [690, 9.5], [900, 7.5], [1140, 13.9], [1490, 21.1], [1930, 35], [2500, 44], [3100, 59.2], [4000, 94], [5200, 163.2], [7000, 170.4], [10000, 187.3]], STAYS: [number, number][] = [[80, -3.3], [170, -8.6], [265, -7], [380, -2.5], [520, -2], [690, -5.5], [900, -6.7], [1140, -4.4], [1490, -3.7], [1930, -2.1], [2500, -2.4], [3100, -3.4], [4000, -4.6], [5200, -10.9], [7000, -19.6], [10000, -19.9]];
/** A finger on a neck without frets takes the ring out of a note: how many times faster it falls than an open string does. */
const FINGER: [number, number][] = [[200, 1.9], [500, 1.95], [900, 1.85], [1500, 1.75], [2200, 1.5], [3000, 1.7], [4500, 2], [9000, 1.8]];

/** What no smooth curve can say: every string of a real oud has strong and weak parts of its own, and neither its neighbours nor the pitch foretell them. For the six open strings, by which an oud is known first, they were measured: how far each of the first sixteen parts lies from the curve, in decibels. A note between two strings lies between them, with a chance of its own. */
const PARTS: [number, number[]][] = [[65.1, [0, -4, -3, -3, 9, -3, -2, 2, 4, -4, -5, 8, 4, -1, -2, 9]], [87.3, [-3, 8, 0, -3, 4, -5, -2, 3, 9, -9, 1, 3, 0, 5, 5, -1]], [109.8, [0, -7, -2, 7, 0, -7, 7, 0, -5, -6, 3, -9, -4, 7, 0, 1]], [146.7, [-3, 4, -1, -6, 8, -4, 1, 2, -2, -4, 5, 2, -7, 7, 5, -2]], [195.8, [-2, 1, -6, 9, 7, -2, -1, 4, 1, -9, -7, 4, 9, -9, -8, -6]], [261.6, [0, -4, 6, 2, -9, -4, 0, 9, 2, -3, 5, 9, 8, -9, 0, 9]]];
function oddity(f0: number, h: number, chance: number): number {
  let i = 0; while (i < PARTS.length - 2 && f0 > PARTS[i + 1][0]) i++; const [a, A] = PARTS[i], [b, B] = PARTS[i + 1], x = Math.log2(f0 / a), w = Math.log2(b / a), t = (Math.PI / 2) * Math.max(0, Math.min(1, x / w)), far = Math.min(Math.abs(x), Math.abs(x - w)); if (h > 16) return chance;
  return (Math.cos(t) * A[h - 1] + Math.sin(t) * B[h - 1]) * Math.max(0.5, 1 - Math.max(0, far - 0.25)) + chance * 0.7 * Math.min(1, far / 0.2);
}
/** Colour of a body at a frequency, in decibels. */
const wood = (k: OudKind, f: number): number => curve(WOOD, Math.max(50, f * k.size)) + (f > 700 ? k.light * Math.log2(f / 700) : 0) + (f < 160 ? k.deep : 0);
const knocks = new Map<string, Float32Array>();
/** What one tap on the body sounds like: the air in the bowl, the first shapes of the table, then shapes that lie so close together that they are a noise with the colour of the wood. */
function knockOf(k: OudKind, fs: number): Float32Array {
  const key = k.id + fs, have = knocks.get(key); if (have) return have; const n = Math.round(fs * 0.3), y = new Float64Array(n), r = rng(11);
  for (let f = 104, i = 0; f < 10000; i++) {
    const F = f / k.size; if (F < fs * 0.45) { const t60 = (0.42 * Math.pow(104 / f, 0.62) + 0.004) * k.ring, a = Math.pow(10, (wood(k, F) + (r() - 0.5) * 7) / 20) * (f < 700 ? 1 : Math.pow(f / 700, 0.3)) * (i < 5 ? 1.5 : 1), w = (2 * Math.PI * F) / fs, d = Math.exp(-6.908 / (t60 * fs)), ph = r() * 6.28, C = Math.cos(w) * d, S = Math.sin(w) * d; let c = Math.cos(ph) * a, q = Math.sin(ph) * a; for (let j = 0; j < n; j++) { y[j] += q; const e = c * C - q * S; q = c * S + q * C; c = e; if (!(j & 255) && Math.abs(c) + Math.abs(q) < 1e-6) break; } }
    f = f < 420 ? f * (1.45 - 0.25 * Math.min(1, i / 4) + (r() - 0.5) * 0.06) : f + 40 + 70 * r() + f * 0.006;
  }
  let e = 0; const m = fs * 0.03; for (let i = 0; i < m; i++) e += y[i] * y[i]; const g = 1 / Math.sqrt(e / m), out = new Float32Array(n), up = fs * 0.0008, fo = fs * 0.05; for (let i = 0; i < n; i++) out[i] = y[i] * g * Math.min(1, i / up) * (i > n - fo ? (n - i) / fo : 1); knocks.set(key, out); return out;
}

/** A sound starts so many seconds ahead of its beat: the plectrum is on the string before the note begins. */
export const LEAD = 0.013;
/** An upward stroke does not touch the table, and comes up more slowly. It lets go of the string this much earlier, so that it is felt on the beat like a downward one (measured: half of its height 5 to 12 ms after a downward stroke). */
const EARLY = 0.008;
/** Where in a sound the string is let go. */
export const letGo = (up?: boolean): number => (up ? LEAD - EARLY : LEAD);
/** The player's own oud, where he has given its sound: it answers for the kind 'mine'. */
export type OwnPluck = (freq: number, fs: number, seconds: number, o: PluckOpt) => Float32Array | null; let ownPluck: OwnPluck | null = null;
export const setOwn = (f: OwnPluck | null): void => { ownPluck = f; };
/** One stroke of one course as mono sound. */
export function renderPluck(freq: number, fs: number, seconds = 2.6, o: PluckOpt = {}): Float32Array {
  if (o.kind === 'mine' && ownPluck) { const y = ownPluck(freq, fs, seconds, o); if (y) return y; }
  const k = oudKind(o.kind), up = !!o.up, slur = o.touch === 'slur', force = Math.max(0, Math.min(2, o.force ?? 1)), rand = rng(Math.round(freq * 100) + (o.seed || 0) * 977 + (up ? 7 : 0) + (slur ? 13 : 0)), own = rng(Math.round(freq * 100) + 5), nrm = (r = rand) => (r() + r() + r() - 1.5) * 2, len = Math.floor(fs * seconds), y = new Float32Array(len), lead = Math.round(fs * letGo(up && !slur)), top = Math.min(10500, fs * 0.46);
  const at = k.at * (up ? 0.9 : 1) * (1 + (rand() - 0.5) * 0.14), B = 2.4e-5 * Math.pow(freq / 150, 0.4), bass = Math.pow(130 / Math.max(60, Math.min(260, freq)), 0.77), high = Math.pow(Math.max(1, freq / 262), 0.35), bright = Math.max(-4, Math.min(8, 3 + 4.2 * Math.log2(freq / 147))), uneven = 3.6 * Math.pow(Math.min(1, 200 / freq), 0.4), bend = 0.0005778 * [0.8, 2, 4.4][force] * Math.sqrt(Math.min(2, 200 / freq));
  // the plectrum reaches the second string a little later: of a few delays that a hand may take, the one with which the two strings help each other best in the lowest parts
  let second = 0; if (!slur) for (let q = 0, best = -1; q < 7; q++) { const x = (up ? 0.0026 : 0.0036) * (0.7 + 0.6 * rand()); let m = 1; for (let h = 1; h <= 4; h++) m *= Math.hypot(1 + 0.8 * Math.cos(2 * Math.PI * h * freq * x), 0.8 * Math.sin(2 * Math.PI * h * freq * x)); if (m > best) { best = m; second = x; } }
  const strings: [number, number, number][] = up ? [[-0.5, 0, 0.9], [0.5, second, 0.75]] : [[0.5, 0, 1], [-0.5, second, 0.8]];
  for (let h = 1; h < 170; h++) {
    const f = freq * h * Math.sqrt(1 + B * h * h); if (f > top) break;
    // how strongly this part begins: the wood, the place of the stroke, the hand, and what is particular to this note and to this stroke
    const hand = (force === 1 ? 0 : force ? 1.4 * Math.log2(1 + f / 1500) : -2.4 * Math.log2(1 + (f / 1600) ** 1.5)) - (slur ? 3.2 * Math.log2(1 + (f / 900) ** 1.4) : 0) + (up && !slur ? 0.7 * Math.log2(1 + f / 1500) : 0) + bright * Math.max(0, Math.min(1, Math.log2(f / 900))), A = (Math.pow(10, (wood(k, f) + oddity(freq, h, nrm(own) * uneven) + nrm() * 1.2 + hand) / 20) * (0.1 + 0.9 * Math.abs(Math.sin(Math.PI * h * at)))) / h; if (A < 2e-6) continue;
    const low = f > 2200 ? Math.pow(bass, Math.min(1, Math.log2(f / 2200))) : 1, finger = o.open ? 1 : curve(FINGER, f), r1 = (curve(QUICK, f) * low * Math.sqrt(finger)) / Math.sqrt(k.hold), r2 = (curve(SLOW, f) * low * finger * high) / k.hold, stays = Math.min(0.98, Math.pow(10, (curve(STAYS, f) + nrm() * 1.2) / 20)), rise = 0.0053 * (f < 350 ? 1 : Math.pow(350 / f, 0.95)) + 0.0003, ph0 = Math.sin(f * 0.0137) * 1.4;
    strings.forEach(([side, delay, g], s) => {
      const start = lead + Math.round(delay * fs), w = (2 * Math.PI * f * Math.pow(2, (side + nrm() * 0.3) * k.apart / 1200)) / fs, d1 = Math.pow(10, (-r1 * (1 + nrm() * 0.12)) / (20 * fs)), d2 = Math.pow(10, (-r2 * (1 + nrm() * 0.12)) / (20 * fs)), end = Math.min(len, start + Math.round((fs * Math.max(6, 20 * Math.log10((A * g) / 1.5e-5))) / r2)), up1 = Math.exp(-1 / (rise * fs)), flat = Math.min(end, start + Math.round(fs * 0.16));
      let a1 = A * g * (1 - stays), a2 = A * g * stays, c = Math.cos(ph0 + (s ? nrm() * 0.2 : 0)), q = Math.sin(ph0), on = 1, i = start;
      while (i < flat) { const W = w * (1 + bend * Math.exp(-(i - start) / (fs * 0.04))), C = Math.cos(W), S = Math.sin(W), to = Math.min(flat, i + 48); for (; i < to; i++) { y[i] += q * (a1 + a2) * (1 - on); on *= up1; a1 *= d1; a2 *= d2; const e = c * C - q * S; q = c * S + q * C; c = e; } }
      const C = Math.cos(w), S = Math.sin(w); for (; i < end; i++) { y[i] += q * (a1 + a2); a1 *= d1; a2 *= d2; const e = c * C - q * S; q = c * S + q * C; c = e; }
    });
  }
  let e0 = 0; const m = Math.min(len, Math.round(fs * 0.2)); for (let i = 0; i < m; i++) e0 += y[i] * y[i]; const lvl = Math.sqrt(e0 / m) || 1, body = knockOf(k, fs);
  if (slur) { const kn = lvl * 0.05; for (let i = 0; i < body.length && lead + i < len; i++) y[lead + i] += kn * body[i]; }
  else strings.forEach(([, delay, g], s) => { // the body answers, and the plectrum rubs over the string before it lets go and a moment after; a downward stroke ends on the table
    const go = lead + Math.round(delay * fs), kn = 0.22 * lvl * k.knock * g * (up ? 0.5 : 1) * [0.5, 1, 1.7][force] * (s ? 0.6 : 1), drag = Math.round(fs * (up ? 0.003 : 0.004)), nz = 0.2 * lvl * g * [0.55, 1, 1.5][force] * (up ? 0.85 : 1); for (let i = 0; i < body.length && go + i < len; i++) y[go + i] += kn * body[i];
    let l1 = 0, l2 = 0, l3 = 0; const u = 44100 / fs, p1 = 1 - Math.pow(0.45, u), p2 = 1 - Math.pow(0.84, u), p3 = 1 - Math.pow(0.97, u); for (let i = -drag; i < fs * 0.16; i++) { const x = rand() * 2 - 1; l1 += p1 * (x - l1); l2 += p2 * (l1 - l2); l3 += p3 * (l1 - l3); const env = i < 0 ? 0.3 * ((i + drag) / drag) ** 2 : Math.min(1, i / (fs * 0.0008) + 0.3) * (Math.exp(-i / (fs * 0.007)) + 0.3 * Math.exp(-i / (fs * 0.045))), j = go + i; if (j >= 0 && j < len) y[j] += ((l1 - l2) * 2.4 + (l2 - l3) * 0.8) * env * nz; }
  });
  // strokes sound equally loud over the whole range: the ear is measured, not the voltmeter, for a deep first part weighs much and is hardly heard
  let ea = 0, hp = 0; const p = Math.exp((-2 * Math.PI * 600) / fs); { let lp = 0; for (let i = 0; i < m; i++) { lp = p * lp + (1 - p) * y[i]; hp = y[i] - lp; ea += hp * hp; } } const ear = Math.sqrt(ea / m) || 1, want = 0.083 * Math.pow(freq / 200, 0.05), sc = (want / (Math.pow(lvl, 0.25) * Math.pow(ear, 0.75))) * (slur ? 0.6 : up ? 0.9 : 1), fo = Math.floor(fs * 0.12); let pk = 0; for (let i = 0; i < len; i++) { y[i] *= sc * (i > len - fo ? (len - i) / fo : 1); pk = Math.max(pk, Math.abs(y[i])); } if (pk > 0.97) for (let i = 0; i < len; i++) y[i] *= 0.97 / pk; return y;
}

/** The strings that nobody plucks. When a note is played, every open string that has a part near one of its parts swings along and goes on when the note has ended: that is what makes
    an oud sound like a box of strings and not like one string. This is what they answer to a single click; a sound that is convolved with it has them ringing behind it. */
export const ANSWER = 0.0474, ANSWER_SEC = 2.2;
export function answerOf(open: number[], fs: number, kind?: string): Float32Array {
  const k = oudKind(kind), n = Math.round(fs * ANSWER_SEC), y = new Float32Array(n), r = rng(9);
  open.slice(0, 7).forEach((f0, s) => { for (let h = 1; h < 24; h++) { const f = f0 * h * Math.sqrt(1 + 2e-5 * h * h); if (f > 2600) break; for (const side of [-0.5, 0.6]) { const w = (2 * Math.PI * f * Math.pow(2, (side * k.apart + (r() - 0.5) * 1.6) / 1200)) / fs, t60 = 6 * k.hold * Math.pow(150 / Math.max(150, f), 0.67) * (s < 5 ? 1 : 0.8), d = Math.exp(-6.908 / (t60 * fs)), a = Math.pow(h, -0.78) * (0.6 + 0.8 * r()), ph = r() * 6.283, C = Math.cos(w) * d, S = Math.sin(w) * d; let c = Math.cos(ph) * a, q = Math.sin(ph) * a; for (let i = 0; i < n; i++) { y[i] += q; const e = c * C - q * S; q = c * S + q * C; c = e; } } } });
  const up = fs * 0.006, fo = Math.round(fs * 0.5), m = Math.round(fs * 1.2); let e = 0; for (let i = 0; i < n; i++) { y[i] *= Math.min(1, i / up) * (i > n - fo ? 0.5 - 0.5 * Math.cos((Math.PI * (n - i)) / fo) : 1); if (i < m) e += y[i] * y[i]; } /* in a recording of the player's own oud its strings have answered already */ const g = (ANSWER * (kind === 'mine' ? 0.5 : 1)) / Math.sqrt(e || 1); for (let i = 0; i < n; i++) y[i] *= g; return y;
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
