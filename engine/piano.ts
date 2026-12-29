/* The piano. Its sound is a real grand, one recorded stroke for every whole tone (Steinway B, Versilian Community Sample Library, given to the public). A note between two of
   them, a quarter tone as well, is the nearest key played a little faster or slower, never by more than half a tone. The hands are simple on purpose: a key has no plectrum,
   no slide and no finger that trembles, so a score is played as it is written, with the swell of its phrases and the pedal that joins one note to the next. */
import { type Manner, OudPlayer, type Stroke } from './voice.ts';
import type { Performance } from './score.ts';
import type { Phrase } from './phrases.ts';

/** The recorded keys: which key, its file, and how far its real pitch is from the even scale, in cents. Every file begins with its attack, and all are equally loud to the ear. */
export const KEYS: [number, string, number][] = [[28, 'E1', -13.7], [30, 'Fs1', -12.7], [32, 'Gs1', -14.6], [34, 'As1', -7], [36, 'C2', -10.3], [38, 'D2', -6.2], [40, 'E2', -6.5], [42, 'Fs2', -2.3], [44, 'Gs2', -2.4], [46, 'As2', -4.2], [48, 'C3', -3.7], [50, 'D3', -1.8], [52, 'E3', -3.3], [54, 'Fs3', -3.2], [56, 'Gs3', -3], [58, 'As3', -5.8], [60, 'C4', 0.1], [62, 'D4', -3.7], [64, 'E4', -1.7], [66, 'Fs4', -2.6], [68, 'Gs4', -2.9], [70, 'As4', -0.4], [72, 'C5', -5.8], [74, 'D5', -2.7], [76, 'E5', -1.8], [78, 'Fs5', -0.1], [80, 'Gs5', -2.1], [82, 'As5', 1.1], [84, 'C6', -1.8]];
/** A key's sound begins this long before the hammer is heard. */
export const KEY_LEAD = 0.004;
/** What makes the piano as loud as the oud: measured on four melodies in different registers, by the loudness rule of ITU-R BS.1770. */
export const PIANO_GAIN = 1.5;
/** The recorded key for a pitch, and how much faster it runs to sound exactly there. */
export function keyFor(freq: number): { k: number; rate: number } { const m = 69 + 12 * Math.log2(freq / 440); let b = KEYS[0]; for (const q of KEYS) if (Math.abs(q[0] - m) < Math.abs(b[0] - m)) b = q; return { k: b[0], rate: Math.pow(2, (m - b[0] - b[2] / 100) / 12) }; }

export class PianoPlayer extends OudPlayer {
  strokes(i: number, spt: number): Stroke[] {
    const e = this.E[i], n = this.E[i + 1], whole = (e.dur + (e.hold || 0)) * spt, joined = !!n && n.tick === e.tick + e.dur, v0 = this.loud(i) * this.room * (e.leg ? 0.94 : 1), dot = e.mark === 'st' || e.mark === 'sm' || e.mark === 'as' || e.head === 'xh', len = dot ? Math.min(whole * 0.5, e.mark === 'sm' || e.head === 'xh' ? 0.16 : 0.32) : e.mark === 'ts' ? whole * 0.72 : e.mark === 'ma' ? whole * 0.8 : e.breath ? Math.max(whole * 0.6, whole - 0.22) : whole, out: Stroke[] = [], soft = this.manner ? 0.1 : 0.06;
    const add = (t: number, d: number, f: number, v: number, fade = 0.03) => { out.push({ t, d, fade, f, v, up: false, open: false, force: 1, touch: 'pick', seed: 0, key: true }); return out[out.length - 1]; };
    let t = 0; const g = (e.grace || []).slice(0, 4), gd = Math.min(0.09, len / (g.length + 2)); for (const f of g) { add(t, gd, f, v0 * 0.76); t += gd; }
    const left = len - t, U = e.up || e.freq * 1.09, D = e.down || e.freq * 0.92, run = (N: number, f: (j: number) => number) => { for (let j = 0; j < N; j++) add(t + (j * left) / N, left / N, f(j), v0 * (j ? 0.8 : 1)); };
    if (e.rep) run(e.rep, () => e.freq); else if (e.orn === 'tm') run(Math.max(2, Math.round(left / Math.max(0.095, Math.min(0.13, left / 4)))), () => e.freq); else if (e.orn === 'tr') run(Math.max(2, Math.round(left / Math.max(0.075, Math.min(0.11, left / 4)))), (j) => (j % 2 ? U : e.freq));
    else { const turn = left > 0.18 ? (e.orn === 'mo' ? [e.freq, D, e.freq] : e.orn === 'im' ? [e.freq, U, e.freq] : e.orn === 'tu' ? [U, e.freq, D, e.freq] : null) : null, F = turn || [e.freq], s = Math.min(0.085, left / (F.length + 1)); F.forEach((f, j) => add(t + j * s, j === F.length - 1 ? left - j * s : s, f, v0 * (j ? 0.95 : 1))); }
    // the damper: a repeated key has to come up first, the next key takes over from this one, and the last note of the piece rings
    const z = out[out.length - 1], again = joined && Math.abs(1200 * Math.log2(n.freq / z.f)) < 20; if (dot) z.fade = 0.04; else if (again) { z.d = Math.max(0.03, z.d - 0.03); z.fade = 0.02; } else if (joined) { z.d += n.leg ? 0.06 : this.manner ? 0.02 : 0; z.fade = soft; } else z.fade = n ? 0.07 : 0.4; if (e.low?.length) for (const s of out.filter((x) => Math.abs(x.f - e.freq) < 0.01)) e.low.forEach((f) => { out.push({ ...s, f, v: s.v * 0.78 }); }); return out;
  }
}
export const pianistOf = (perf: Performance, phrases: Phrase[], manner: Manner = 1): PianoPlayer => new PianoPlayer(perf, [], phrases, manner);

/** The recorded sounds that are at hand: samples and how many of them make a second. */
export type Bank = Record<number, { y: Float32Array; sr: number }>;
/** Mixes strokes of the piano into one track. */
export function renderKeys(list: { at: number; s: Stroke }[], fs: number, bank: Bank, total: number): Float32Array {
  const y = new Float32Array(Math.ceil(total * fs));
  for (const { at, s } of list) {
    const { k, rate } = keyFor(s.f), b = bank[k]; if (!b) continue; const q = (rate * b.sr) / fs, a = Math.round((at + s.t - KEY_LEAD / rate) * fs), hold = Math.round((s.d + KEY_LEAD / rate) * fs), rel = s.fade * fs, x = b.y;
    for (let i = 0; a + i < y.length; i++) { const w = i < hold ? 1 : Math.exp(-(i - hold) / rel); if (w < 6e-4) break; const r = i * q, j = Math.floor(r), u = r - j; if (j + 2 >= x.length) break; if (a + i < 0) continue; const p0 = x[j ? j - 1 : 0], p1 = x[j], p2 = x[j + 1], p3 = x[j + 2]; y[a + i] += (p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)))) * s.v * w; }
  }
  return y;
}
