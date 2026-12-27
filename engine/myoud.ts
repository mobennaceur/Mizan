/* The player's own oud as the voice of the app. From a recording of single notes it takes every stroke that stands alone, is steady in pitch and clear of noise, measures it, and plays with it: a note that was
   recorded sounds as it was recorded, and the notes between two recorded ones are the nearest one, moved by at most a tone and a half. Nothing is computed into it. Where no stroke lies near enough the
   computed oud plays, and where a note lasts longer than the recorded one it goes on from there; the page says how much of the neck was recorded. The recordings stay on the player's device.
   Pitches are counted from A = 440 Hz here, whatever the player tunes to: a string that was recorded sounds as high as it was. */
import { median, resample } from './dsp.ts';
import { fineCents, listen } from './listen.ts';
import { LEAD, type PluckOpt, renderPluck, setOwn } from './oud.ts';
import { realNote } from './tuner.ts';
import { toWav } from './metronome.ts';

/** One stroke. c: its pitch in cents above MIDI note 0, as measured. up: the plectrum went up; null where nobody knows. g: what it is multiplied with to be as loud as the others. snr: how far the noise lies below it. whole: it rang until it was gone. */
export interface Take { c: number; up: boolean | null; sec: number; g: number; snr: number; whole: boolean; y: Int16Array }
export interface OwnVoice { fs: number; takes: Take[] }
/** Why a stroke was left out. */
export type Refusal = 'short' | 'noisy' | 'loud' | 'unsure' | 'moving';
export const REFUSED: Record<Refusal, string> = { short: 'قُطعت قبل أن ترن', noisy: 'تحتها ضجيج أو نغمة ما زالت ترن', loud: 'أعلى مما يحتمل الميكروفون', unsure: 'طبقتها غير واضحة', moving: 'تحركت طبقتها' };
export const VOICE_FS = 32000;
/** A recorded stroke is moved by this much at the most, in cents: a tone and a half. */
export const REACH = 320;
const LONG = 3.4;

const db = (x: number) => 20 * Math.log10(x + 1e-9);
/** How loud the ear finds the first fifth of a second: a deep first part weighs much and is hardly heard. The same measure as for the computed oud. */
export function earLevel(y: ArrayLike<number>, a: number, n: number, fs: number, scale = 1): number { const p = Math.exp((-2 * Math.PI * 600) / fs); let lp = 0, e = 0, h = 0, m = 0; for (let i = a; i < a + n && i < y.length; i++) { const v = (i < 0 ? 0 : y[i]) * scale; lp = p * lp + (1 - p) * v; e += v * v; h += (v - lp) ** 2; m++; } return Math.pow(Math.sqrt(e / Math.max(1, m)) + 1e-9, 0.25) * Math.pow(Math.sqrt(h / Math.max(1, m)) + 1e-9, 0.75); }
const wanted = (f: number) => 0.083 * Math.pow(f / 200, 0.05);

/** Finds the usable strokes in a recording. `twice`: every note was struck down and then up, as the page asks for it. */
export async function harvest(pcm: Float32Array, sr: number, o: { twice?: boolean } = {}, say: (p: number) => void = () => {}): Promise<{ takes: Take[]; heard: number; why: Record<Refusal, number> }> {
  const a4 = 440, x16 = resample(pcm, sr, 16000), H = await listen(x16, 3500, 8600, a4, (p) => say(p * 0.7)), y = sr === VOICE_FS ? pcm : resample(pcm, sr, VOICE_FS), fs = VOICE_FS, why: Record<Refusal, number> = { short: 0, noisy: 0, loud: 0, unsure: 0, moving: 0 }, found: (Take & { t: number })[] = [];
  let pk = 0; for (const v of pcm) pk = Math.max(pk, Math.abs(v)); pk = pk > 0.96 ? pk * 0.988 : 2; const P = H.plucks.filter((p) => p.harm > 0.3 || p.rise > 12), S = P.filter((p) => p.harm > 0.45 && p.rise > 6); let heard = 0;
  // the envelope above 1200 Hz, where a stroke begins sharply, a thousandth of a second apart
  const step = Math.round(fs / 1000), env = new Float32Array(Math.ceil(y.length / step)); { const q = Math.exp((-2 * Math.PI * 1200) / fs); let lp = 0; for (let i = 0; i < y.length; i++) { lp = q * lp + (1 - q) * y[i]; const v = Math.abs(y[i] - lp), k = (i / step) | 0; if (v > env[k]) env[k] = v; } }
  const rms = (a: number, b: number) => { let e = 0, n = 0; for (let i = Math.max(0, Math.round(a * fs)); i < Math.min(y.length, Math.round(b * fs)); i++) { e += y[i] * y[i]; n++; } return Math.sqrt(e / Math.max(1, n)); };
  // how loud the room is when nobody plays
  const calm: number[] = []; for (let t = 0; t + 0.05 < y.length / fs; t += 0.05) calm.push(rms(t, t + 0.05)); calm.sort((a, b) => a - b); const hush = calm[Math.floor(calm.length * 0.04)] || 0;
  S.forEach((p, k) => {
    const next = P.find((q) => q.t > p.t + 0.09), end = Math.min(next ? next.t - 0.02 : H.dur, p.t + LONG); if (end - p.t < 0.25) return; heard++; // a run is not a row of single notes: it is passed over without a word
    if (end - p.t < 0.5) { why.short++; return; }
    // where exactly it begins
    const k0 = Math.round(p.t * 1000), E = env.subarray(Math.max(0, k0 - 60), k0 + 50), top = Math.max(...E.subarray(Math.max(0, E.length - 75))), rest = median(Array.from(E.subarray(0, 25))), from = Math.max(rest * 3, top * 0.12); let i0 = E.findIndex((v, i) => i > 8 && v > from && (E[i + 1] || 0) > from * 0.7); if (i0 < 0) i0 = Math.min(60, k0); const at = (Math.max(0, k0 - 60) + i0) / 1000;
    const loud = rms(at, at + 0.15), under = rms(at - 0.07, at - 0.012), same = P.some((q) => q.t < p.t - 0.1 && q.t > p.t - 6 && Math.abs(q.top - p.top) < 60 && !P.some((r) => r.t > q.t + 0.05 && r.t < p.t - 0.1)), snr = Math.min(db(loud) - db(hush), 90); /* the same string struck again stops its own ring; another one must have fallen silent, or it is heard in every note that is played with this stroke */ if (snr < 26 || (at > 0.08 && db(loud) - db(under) < (same ? 9 : 28))) { why.noisy++; return; }
    let clip = 0; for (let i = Math.round(at * sr); i < (at + 0.2) * sr && i < pcm.length; i++) if (Math.abs(pcm[i]) >= pk) clip++; if (clip > 6) { why.loud++; return; }
    // until it is gone in the noise, or until the next one
    const floor = Math.max(hush * 1.5, loud * 10 ** (-46 / 20)); let stop = end, whole = false; for (let t = at + 0.4; t < end; t += 0.05) { const e = rms(t, t + 0.05); if (e < floor) { stop = t; whole = e < loud * 0.012; break; } } if (stop - at < 0.5) { why.short++; return; }
    // its pitch, in its first half second and again later
    const from1 = Math.round((at + 0.05) * 16000), f0 = a4 * 2 ** ((p.top - 6900) / 1200), f = realNote(resample(x16.subarray(from1, from1 + 5600), 16000, 12000), 12000, f0), top0 = p.top + 1200 * Math.log2(f / f0), a = fineCents(H.x8, at + 0.04, Math.min(end, at + 0.45), f, 90), b = fineCents(H.x8, at + 0.25, Math.min(end, at + 0.75), f, 90); if (!a || p.harm < 0.6 || Math.abs(a.cents) > 80) { why.unsure++; return; } if (b && Math.abs(a.cents - b.cents) > 14) { why.moving++; return; }
    const n0 = Math.round((at - LEAD) * fs), len = Math.round((stop - at + LEAD) * fs), out = new Float32Array(len), up = Math.round(fs * 0.004), fo = Math.round(fs * (whole || stop < end ? 0.08 : 0.03)), pre = Math.round((LEAD - 0.007) * fs); let q = 0; for (let i = 0; i < len; i++) { const v = (y[n0 + i] || 0) * (i < pre ? 0 : i < pre + up ? (i - pre) / up : 1) * (i > len - fo ? (len - i) / fo : 1); out[i] = v; q = Math.max(q, Math.abs(v)); }
    const c = top0 + a.cents, hz = a4 * 2 ** ((c - 6900) / 1200), k1 = q > 0 ? 32000 / q : 1, Y = new Int16Array(len); for (let i = 0; i < len; i++) Y[i] = Math.round(out[i] * k1); const g = wanted(hz) / earLevel(Y, Math.round(LEAD * fs), Math.round(0.2 * fs), fs, 1 / 32768);
    found.push({ t: at, c: Math.round(c * 10) / 10, up: null, sec: Math.round((stop - at) * 100) / 100, g, snr: Math.round(Math.min(90, snr)), whole, y: Y }); say(0.7 + (0.3 * (k + 1)) / S.length);
  });
  // down and then up: only where the same note comes twice in a row
  if (o.twice) for (let i = 0; i + 1 < found.length; i++) if (found[i].up === null && Math.abs(found[i].c - found[i + 1].c) < 45 && (i + 2 >= found.length || Math.abs(found[i + 2].c - found[i].c) >= 45)) { found[i].up = false; found[i + 1].up = true; i++; }
  return { takes: found.map(({ t, ...x }) => x), heard, why };
}
const worth = (t: Take) => Math.min(2.4, t.sec) * 10 + Math.min(50, t.snr) * 0.4 + (t.whole ? 4 : 0);
/** Puts new strokes beside the ones that are there. Of one note, struck one way, the three best are kept. */
export function merge(old: OwnVoice | null, more: Take[]): OwnVoice {
  const all = [...(old?.takes || []), ...more].sort((a, b) => worth(b) - worth(a)), keep: Take[] = []; for (const t of all) if (keep.filter((k) => Math.abs(k.c - t.c) < 38 && k.up === t.up).length < 3) keep.push(t); return { fs: VOICE_FS, takes: keep.sort((a, b) => a.c - b.c || Number(a.up) - Number(b.up)) };
}
const NATURAL = [0, 200, 400, 500, 700, 900, 1100];
/** What is asked for, string by string: the open string and the natural notes above it up to the next string, and on the highest string the fifth above it. From these no note of the neck is further than a tone away.
    `more` are notes further up the highest string that may be left out. `open` are the pitches of the open strings in cents. */
export function guide(open: number[]): { course: number; c: number; more?: boolean }[] {
  const O = open.map((c, course) => ({ c, course })).sort((a, b) => a.c - b.c).filter((o, i, L) => !i || o.c - L[i - 1].c > 60), out: { course: number; c: number; more?: boolean }[] = []; O.forEach(({ c, course }, i) => { out.push({ course, c }); const last = i === O.length - 1, end = last ? c + 1210 : O[i + 1].c - 80; for (let n = Math.floor(c / 1200) * 1200; n < end; n += 1200) for (const d of NATURAL) { const q = n + d; if (q > c + 80 && q < end && !(last && q > c + 710 && ![900, 1200].some((x) => Math.abs(q - c - x) < 60))) out.push({ course, c: q, ...(last && q > c + 710 ? { more: true } : {}) }); } }); return out;
}
/** The strokes that belong to each of these notes: the nearest within a half tone and a quarter. What lies further from all of them comes back as the rest. */
export function sorted<T extends { c: number }>(L: T[], G: { c: number }[]): { at: T[][]; rest: T[] } { const at: T[][] = G.map(() => []), rest: T[] = []; for (const t of L) { let k = -1; G.forEach((g, i) => { if (Math.abs(g.c - t.c) < 75 && (k < 0 || Math.abs(g.c - t.c) < Math.abs(G[k].c - t.c))) k = i; }); if (k < 0) rest.push(t); else at[k].push(t); } return { at, rest }; }
/** How much of the neck can be played from the recordings, from the lowest string to the fifth above the highest: the share of its quarter tones that have a stroke near enough, and how far the furthest is moved. */
export function reachOf(L: { c: number }[], lo: number, hi: number): { share: number; far: number } { let n = 0, ok = 0, far = 0; for (let c = lo; c <= hi; c += 50) { n++; const d = Math.min(...L.map((t) => Math.abs(t.c - c)), 1e9); if (d <= REACH) { ok++; far = Math.max(far, d); } } return { share: n ? ok / n : 0, far: Math.round(far) }; }

/** The stroke for a note: the nearest in pitch; among those that are about as near the one struck the same way; and not always the same one. */
export function choose(v: OwnVoice, c: number, up: boolean, seed: number): Take | null {
  const L = v.takes.map((t) => ({ t, d: Math.abs(t.c - c) })).filter((x) => x.d <= REACH); if (!L.length) return null; const near = Math.min(...L.map((x) => x.d)), A = L.filter((x) => x.d < near + 45), same = A.filter((x) => x.t.up === up), B = same.length ? same : A.filter((x) => x.t.up === null).length ? A.filter((x) => x.t.up === null) : A; return B[((seed % B.length) + B.length) % B.length].t;
}
/** Reads a recorded stroke faster or slower, between its samples, without the hiss that a plain straight line between them brings. */
const HALF = 8, FINE = 256; const kernels = new Map<number, Float32Array>();
function kernel(cut: number): Float32Array { const key = Math.round(cut * 2000); let K = kernels.get(key); if (K) return K; if (kernels.size > 24) kernels.clear(); const n = 2 * HALF, q = key / 2000; K = new Float32Array((FINE + 1) * n); for (let p = 0; p <= FINE; p++) { let w = 0; for (let j = 0; j < n; j++) { const d = p / FINE - (j - HALF + 1), u = d * q, h = Math.abs(d) < HALF ? (Math.abs(u) < 1e-7 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u)) * (0.5 + 0.5 * Math.cos((Math.PI * d) / HALF)) : 0; K[p * n + j] = h; w += h; } for (let j = 0; j < n; j++) K[p * n + j] /= w || 1; } kernels.set(key, K); return K; }
function moved(y: Int16Array, rate: number, n: number): Float32Array {
  const out = new Float32Array(n), K = kernel(Math.min(1, 1 / rate) * 0.94), w = 2 * HALF; for (let i = 0; i < n; i++) { const x = i * rate, k = Math.floor(x); if (k - HALF >= y.length) break; const f = (x - k) * FINE, p = f | 0, u = f - p, a = p * w, b = a + w; let s = 0; for (let j = 0; j < w; j++) { const q = k - HALF + 1 + j; if (q >= 0 && q < y.length) s += y[q] * (K[a + j] + (K[b + j] - K[a + j]) * u); } out[i] = s / 32768; } return out;
}
/** One note in the voice of the player's oud. null: it has no stroke near this pitch. */
export function playOwn(v: OwnVoice, freq: number, fs: number, seconds: number, o: PluckOpt = {}): Float32Array | null {
  const c = 6900 + 1200 * Math.log2(freq / 440), up = !!o.up, slur = o.touch === 'slur', t = choose(v, c, up, o.seed || 0); if (!t) return null; const rate = (2 ** ((c - t.c) / 1200) * v.fs) / fs, n = Math.floor(seconds * fs), have = Math.min(n, Math.floor((t.y.length - 1) / rate)), y = moved(t.y, rate, n), L0 = Math.round(LEAD * fs);
  // the plectrum was on the string in the recording; in a slurred note it was not: the stroke itself is left out
  const force = Math.max(0, Math.min(2, o.force ?? 1)); for (let i = 0; i < n; i++) y[i] *= t.g * (slur ? 0.6 : up ? 0.92 : 1);
  if (slur) { const skip = Math.round(0.03 * fs), rise = Math.round(0.012 * fs); y.copyWithin(L0, L0 + skip); y.fill(0, n - skip); for (let i = 0; i < L0 + rise; i++) y[i] *= i < L0 ? 0 : (i - L0) / rise; }
  // a soft stroke is darker, a hard one brighter
  if (force !== 1 || slur) { const q = Math.exp((-2 * Math.PI * 1500) / fs), k = slur ? -0.5 : force ? 0.35 : -0.45; let lp = 0; for (let i = 0; i < n; i++) { lp = q * lp + (1 - q) * y[i]; y[i] += k * (y[i] - lp); } }
  // it rang shorter than this note lasts: the computed oud goes on from there, as loud as the recording was when it ended
  if (have < n - 0.05 * fs && !t.whole) { const tail = renderPluck(freq, fs, seconds, { ...o, kind: 'sharqi' }), join = Math.round(0.09 * fs), a = have - join, e = (z: Float32Array) => { let s = 0; for (let i = a; i < have; i++) s += z[i] * z[i]; return Math.sqrt(s / join); }; if (a > 0) { const g = Math.min(3, e(y) / (e(tail) || 1)); for (let i = a; i < n; i++) { const w = Math.min(1, (i - a) / join); y[i] = (i < have ? y[i] * Math.sqrt(1 - w) : 0) + tail[i] * g * Math.sqrt(w); } } }
  const fo = Math.round(fs * 0.06); let pk = 0; for (let i = 0; i < n; i++) { if (i > n - fo) y[i] *= (n - i) / fo; pk = Math.max(pk, Math.abs(y[i])); } if (pk > 0.97) for (let i = 0; i < n; i++) y[i] *= 0.97 / pk; return y;
}
/** Hands the voice to the oud of the app; null takes it back. */
export function setVoice(v: OwnVoice | null): void { setOwn(v && v.takes.length ? (f, fs, sec, o) => playOwn(v, f, fs, sec, o) : null); }

/** Counts, while a recording runs, which of the asked notes have been struck. It only shows the player where he stands: what is kept is decided afterwards, from the recording itself. */
export class Struck {
  n: number[]; private lev: number[] = []; private at = -1e9; private open = false; private G: { c: number }[]; constructor(G: { c: number }[]) { this.G = G; this.n = G.map(() => 0); }
  /** level in dB and pitch in cents, some twenty times a second. Gives the place of a note in the moment in which it is recognized, else -1. */
  push(level: number, c: number | null, now: number): number {
    const rest = this.lev.length ? Math.min(...this.lev) : level; this.lev.push(level); if (this.lev.length > 5) this.lev.shift(); if (level > rest + 7 && level > -54 && now - this.at > 260) { this.at = now; this.open = true; this.lev = [level]; return -1; }
    const since = now - this.at; if (!this.open || since < 330 || c === null) { if (since > 1400) this.open = false; return -1; } let k = -1; this.G.forEach((g, i) => { if (Math.abs(g.c - c) < 60 && (k < 0 || Math.abs(g.c - c) < Math.abs(this.G[k].c - c))) k = i; }); if (k < 0) return -1; this.open = false; this.n[k]++; return k;
  }
}

/* ---------- how it is kept ---------- */
/** All strokes in one row of numbers with a list of where each begins. */
export function pack(v: OwnVoice): { list: Omit<Take, 'y'>[]; at: number[]; data: Int16Array } { const at: number[] = []; let n = 0; for (const t of v.takes) { at.push(n); n += t.y.length; } const data = new Int16Array(n); v.takes.forEach((t, i) => data.set(t.y, at[i])); return { list: v.takes.map(({ y, ...x }) => x), at: [...at, n], data }; }
export function unpack(p: { list: Omit<Take, 'y'>[]; at: number[]; data: Int16Array }): OwnVoice { return { fs: VOICE_FS, takes: p.list.map((x, i) => ({ ...x, y: p.data.slice(p.at[i], p.at[i + 1]) })) }; }
/** The strokes one after the other as a sound file that any player opens; and back. */
export function wavOf(v: OwnVoice): Uint8Array { const { data } = pack(v), b = new Uint8Array(44 + data.length * 2), h = toWav(new Float32Array(0), v.fs), d = new DataView(b.buffer); b.set(h.subarray(0, 44)); d.setUint32(4, 36 + data.length * 2, true); d.setUint32(40, data.length * 2, true); for (let i = 0; i < data.length; i++) d.setInt16(44 + i * 2, data[i], true); return b; }
export const fromWav = (b: ArrayBuffer): Int16Array => { const d = new DataView(b), n = Math.max(0, (b.byteLength - 44) >> 1), y = new Int16Array(n); for (let i = 0; i < n; i++) y[i] = d.getInt16(44 + i * 2, true); return y; };
