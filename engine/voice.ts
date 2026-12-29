/* How a player of the oud plays what is written. A score says which note and how long; the hands add the rest: the plectrum goes down on the beat and up between
   beats, a phrase grows and comes back, a string that is left alone rings on under the next note, the finger slides into a long note and trembles on it, and a note
   too long for a plucked string is kept alive with quick strokes. Nothing is moved in time: every written note starts exactly where it is written. */
import { LEAD, type PluckOpt, type Touch, renderPluck } from './oud.ts';
import { type PerfEvent, type Performance, TPQ, dotted } from './score.ts';
import type { Phrase } from './phrases.ts';

/** 0 only what is written, 1 with the expression of the oud, 2 with ornaments the sheet does not have. */
export type Manner = 0 | 1 | 2;
export interface Stroke {
  /** seconds after the beat of its note */ t: number; /** seconds until it is ended */ d: number; /** how slowly it goes then (time constant) */ fade: number;
  f: number; v: number; up: boolean; open: boolean; force: number; touch: Touch; seed: number;
  /** the finger slides into the note: from so many cents away, in so many seconds */ from?: number; slide?: number; /** trembling of the finger on a held note, in cents */ shake?: number; /** the finger slides away at the end of the note: how far, in cents, and how long that takes */ glide?: number; last?: number;
  /** a sound the sheet does not have */ extra?: boolean; /** the hand lies on the strings: nothing answers to it and nothing rings on */ damp?: boolean; /** a key of the piano instead of a string of the oud */ key?: boolean;
}
export interface Place { /** the finger alone makes the note sound, without the plectrum: under a bow, on the same course */ leg?: boolean; course: number; open: boolean; x: number; peak: number; last: boolean; weight: number; slide: number; start: number }
const cents = (a: number, b: number) => 1200 * Math.log2(a / b), hash = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
/** The course a note is played on in the first position, and whether its string is open. */
export function courseOf(f: number, open: number[]): { course: number; open: boolean } { let c = 0; for (let i = 0; i < open.length; i++) if (cents(f, open[i]) > -14) c = i; return { course: c, open: !!open.length && Math.abs(cents(f, open[c])) < 14 }; }

export class OudPlayer {
  protected P: Place[] = []; protected E: PerfEvent[]; manner: Manner; /** a piece with loud signs is played softer as a whole: otherwise its strong notes would meet the ceiling of the loudspeaker, and nobody would hear that they are strong */ protected room = 1;
  constructor(perf: Performance, open: number[], phrases: Phrase[], manner: Manner = 1) {
    const E = (this.E = perf.events), bar0 = perf.barTicks; this.manner = manner; const top = E.reduce((a, e) => Math.max(a, e.v ?? 1), 1); if (top > 1.05) this.room = Math.pow(top, -1.3); const L = [...open].sort((a, b) => a - b);
    let a = 0; const key = (e: PerfEvent) => { const p = phrases.findIndex((q) => e.mi >= q.from && e.mi <= q.to); return p + '/' + e.pass; };
    while (a < E.length) {
      let b = a; while (b + 1 < E.length && key(E[b + 1]) === key(E[a])) b++; const S = E.slice(a, b + 1), t0 = S[0].tick, t1 = S[S.length - 1].tick, mean = S.reduce((q, e) => q + e.cents, 0) / S.length; let best = -1;
      S.forEach((e, j) => {
        const o = courseOf(e.freq, L), in_ = e.tick - bar0[e.bar], m = perf.meters[e.bar], beat = m[1] === 8 && m[0] % 3 === 0 && m[0] > 3 ? 72 : (TPQ * 4) / m[1]; let slide = 0; const p = E[a + j - 1], here = this.P[a + j - 1];
        if (p && here && !here.open && !o.open && here.course === o.course && p.tick + p.dur === e.tick && !e.orn && !e.grace) { const c = e.cents - p.cents; if (Math.abs(c) >= 40 && Math.abs(c) <= 260 && e.dur >= 1.5 * p.dur) slide = -c; }
        this.P.push({ ...o, x: t1 > t0 ? (e.tick - t0) / (t1 - t0) : 1, peak: Math.max(-1, Math.min(1, (e.cents - mean) / 500)), last: j === S.length - 1, weight: in_ === 0 ? 2 : in_ % beat === 0 ? 1 : 0, slide, start: in_ % beat });
        if (slide && (best < 0 || e.dur > E[best].dur)) best = a + j;
      });
      if (manner < 2) for (let j = a; j <= b; j++) if (j !== best) this.P[j].slide = 0; a = b + 1;
    }
    // under a bow the plectrum strikes the first note and the finger the next ones: two in a row at most, for then the string has little left to give
    for (let i = 1, run = 0; i < E.length; i++) { const e = E[i], q = E[i - 1], c = e.cents - q.cents, p = this.P[i]; p.leg = !!e.leg && run < 2 && q.tick + q.dur === e.tick && !q.hold && p.course === this.P[i - 1].course && Math.abs(c) > 20 && Math.abs(c) <= 320 && !e.pick && !e.orn && !e.grace && !e.mark && e.dur <= TPQ * 1.5; /* the end of a written slide: the finger is there already */ if (q.to && q.tick + q.dur === e.tick && !e.pick && !e.orn && !e.grace && Math.abs(c) <= 700) p.leg = true; run = p.leg ? run + 1 : 0; if (p.leg) p.slide = 0; }
  }
  /** Down on the beat; between beats the other way than the stroke just before, unless there was time to come back. */
  private dir(i: number, spt: number): boolean { let up = false; const from = Math.max(0, i - 12); for (let j = from; j <= i; j++) { const e = this.E[j], q = this.E[j - 1]; if (this.P[j].leg) continue; if (e.pick) up = e.pick === 'u'; else if (this.P[j].start === 0 || !q || j === from) up = false; else up = (e.tick - q.tick) * spt < 0.36 ? !up : false; } return up; }
  /** How loud note i is: the phrase grows and comes back, the bar leans on its first beat. */
  protected loud(i: number): number { const e = this.E[i], p = this.P[i]; return 0.8 * (this.manner ? (0.9 + 0.17 * Math.sin((Math.PI * Math.min(1, p.x * 1.12)) / 1.35) - (p.last ? 0.07 : 0)) * (1 + 0.05 * p.peak) * (1 + [-0.05, 0.02, 0.08][p.weight]) * (1 + (hash(i) - 0.5) * 0.05) : 1 + [0, 0, 0.09][p.weight]) * (e.v ?? 1); }
  /** The strokes of note i when a tick lasts spt seconds. */
  strokes(i: number, spt: number): Stroke[] {
    const e = this.E[i], p = this.P[i], n = this.E[i + 1], np = this.P[i + 1], M = this.manner, whole = (e.dur + (e.hold || 0)) * spt, up = this.dir(i, spt), out: Stroke[] = [], joined = !!n && n.tick === e.tick + e.dur;
    const v0 = this.loud(i), dot = e.mark === 'st' || e.mark === 'sm' || e.mark === 'as' || e.head === 'xh', len = e.head === 'xh' ? Math.min(0.09, whole) : dot ? dotted(whole) * (e.mark === 'sm' ? 0.7 : 1) : e.mark === 'ts' ? whole * 0.72 : e.mark === 'ma' ? whole * 0.8 : e.breath ? Math.max(whole * 0.6, whole - 0.22) : whole, held = e.mark === 'te' || e.mark === 'at' || !!e.to;
    const add = (t: number, d: number, f: number, v: number, o: Partial<Stroke> = {}) => { const c = courseOf(f, this.open); out.push({ t, d, fade: 0.03, f, v: v * this.room, ...(dot ? { damp: true } : {}), up: out.length % 2 === 1 ? !up : up, open: c.open, force: v > 0.97 || e.mark === 'ac' || e.mark === 'ma' || e.mark === 'as' || e.mark === 'at' ? 2 : v < 0.5 ? 0 : 1, touch: 'pick', seed: (i + out.length) % 2, ...o }); return out[out.length - 1]; };
    let t = 0; const g = (e.grace || []).slice(0, 4), gd = Math.min(0.085, len / (g.length + 2)); g.forEach((f, j) => { add(t, gd, f, v0 * 0.72, { touch: j ? 'slur' : 'pick' }); t += gd; });
    const left = len - t, U = e.up || e.freq * 1.09, D = e.down || e.freq * 0.92; let main: Stroke | null = null;
    if (e.rep) { for (let j = 0; j < e.rep; j++) main = add(t + (j * left) / e.rep, left / e.rep, e.freq, v0 * (j % 2 ? 0.86 : j ? 0.95 : 1)); }
    else if (e.orn === 'tm') { const N = Math.max(2, Math.round(left / Math.max(0.062, Math.min(0.095, left / 4)))); for (let j = 0; j < N; j++) main = add(t + (j * left) / N, left / N, e.freq, v0 * (j ? 0.62 + 0.14 * Math.sin((Math.PI * j) / N) : 1)); }
    else if (e.orn === 'tr') { const N = Math.max(2, Math.round(left / Math.max(0.068, Math.min(0.1, left / 4)))); for (let j = 0; j < N; j++) main = add(t + (j * left) / N, left / N, j % 2 ? U : e.freq, v0 * (j ? 0.86 : 1), j % 4 ? { touch: 'slur' } : {}); }
    else {
      const turn = left > 0.16 ? (e.orn === 'mo' ? [e.freq, D, e.freq] : e.orn === 'im' ? [e.freq, U, e.freq] : e.orn === 'tu' ? [U, e.freq, D, e.freq] : null) : null;
      if (turn) { const s = Math.min(0.075, left / (turn.length + 1)); turn.forEach((f, j) => { const last = j === turn.length - 1; main = add(t + j * s, last ? left - j * s : s, f, v0 * (j ? 0.95 : 1), j ? { touch: 'slur' } : {}); }); }
      else {
        // an ornament of the player's own: the finger above touches the string just before a strong note that was reached from above or repeated
        const q = this.E[i - 1], step = q ? q.cents - e.cents : 0; if (M === 2 && !g.length && p.weight === 2 && !p.open && left > 0.42 && q && step >= 0 && step <= 320 && hash(i + 3) > 0.35) { const s = 0.062; add(t, s, U, v0 * 0.7); t += s; main = add(t, left - s, e.freq, v0, { up }); }
        else if (p.leg && (left < 1 || q?.to)) main = add(t, left, e.freq, v0 * 0.9, { touch: 'slur', up }); else { main = add(t, left, e.freq, e.leg ? v0 * 0.94 : v0, { up }); if (M && p.slide && left > 0.38) { main.from = Math.max(-220, Math.min(220, p.slide)); main.slide = Math.min(0.085, 0.045 + Math.abs(p.slide) / 5000); } }
        const long = M === 2 ? 0.95 : 1.45, stay = main.d; if (M && !held && stay > long) { // quick strokes keep a long note alive: they start softly, grow and go
          const from = Math.max(0.5, Math.min(0.95, stay * 0.42)), N = Math.max(4, Math.round((stay - from - 0.02) / 0.082)), w = (stay - from) / N, m0 = main.t; main.d = from; main.fade = 0.02; for (let j = 0; j < N; j++) { const s = add(m0 + from + j * w, w, e.freq, v0 * (0.34 + 0.26 * Math.sin((Math.PI * (j + 0.6)) / N)), { up: j % 2 === 1, extra: true }); s.seed = (j >> 1) % 2; s.fade = 0.02; main = s; } }
        else if (M && !p.open && stay > 0.72) main.shake = M === 2 ? 11 : 8;
        if (M === 2 && p.last && stay > 0.9) { let low = e.freq / 2; while (low > 0 && this.open.length && low < this.open[0] * 0.99) low *= 2; if (low < e.freq * 0.99) add(Math.min(stay * 0.5, TPQ * spt), stay * 0.5, low, v0 * 0.5, { up: false, extra: true, fade: 0.4 }); }
      }
    }
    if (main && e.to && !e.rep) { const z = main as Stroke; z.glide = Math.max(-1200, Math.min(1200, cents(e.to, e.freq))); z.last = Math.min(z.d * 0.7, Math.max(0.07, Math.min(0.32, z.d * 0.4))); z.shake = undefined; }
    // the other tones of a chord are struck with every stroke of its first tone, one string after the other
    if (e.low?.length) for (const z of out.filter((s) => s.touch === 'pick' && Math.abs(s.f - e.freq) < 0.01)) e.low.forEach((f, j) => { const c = courseOf(f, this.open); out.push({ ...z, t: z.t + 0.011 * (j + 1), d: Math.max(0.03, z.d - 0.011 * (j + 1)), f, v: z.v * 0.74, open: c.open, from: undefined, slide: undefined, glide: undefined, shake: undefined, extra: true }); });
    // how the last stroke ends: a new note on the same course stops the string a moment before; on another course a finger is lifted, and an open string rings on
    const z = main as Stroke | null; if (z) { if (joined && np && np.course === p.course) { z.d = Math.max(0.03, z.d - 0.009); z.fade = 0.007; } else if (p.open && M) { z.fade = joined ? 0.42 : 0.16; } else z.fade = joined ? (n!.leg ? 0.1 : 0.05) : 0.045; } if (z && dot) z.fade = 0.018; return out;
  }
  private get open(): number[] { return this.L; } private L: number[] = [];
  /** The open strings, low to high. */
  tune(open: number[]): this { this.L = [...open].sort((a, b) => a - b); return this; }
}
export const playerOf = (perf: Performance, open: number[], phrases: Phrase[], manner: Manner = 1): OudPlayer => new OudPlayer(perf, open, phrases, manner).tune(open);

/** What has to be computed for a stroke: strokes that need the same are the same sound. */
export const soundOf = (s: Stroke, kind: string): { f: number; sec: number; o: PluckOpt } => ({ f: s.f, sec: s.touch === 'slur' ? 1.1 : s.open ? 3 : s.f > 340 ? 1.5 : 2.1, o: { up: s.up, open: s.open, force: s.force, touch: s.touch, seed: s.seed, kind } });
export const keyOf = (s: Stroke, kind: string): string => 'o' + kind[0] + s.f.toFixed(1) + (s.up ? 'u' : 'd') + (s.open ? 'o' : '') + s.force + (s.touch === 'slur' ? 's' : '') + s.seed;
/** The bend of a stroke at a moment, as a factor of its speed. */
export const bendAt = (s: Stroke, t: number): number => { let c = 0; if (s.from && s.slide && t < s.slide) { const x = t / s.slide; c += s.from * (1 - x * x * (3 - 2 * x)); } if (s.shake && t > 0.34) c += s.shake * Math.min(1, (t - 0.34) / 0.35) * Math.sin(2 * Math.PI * 5.1 * (t - 0.34)); if (s.glide && s.last && t > s.d - s.last) { const x = Math.min(1, (t - s.d + s.last) / s.last); c += s.glide * x * x * (3 - 2 * x); } return Math.pow(2, c / 1200); };

/** Mixes strokes into one track, as the app plays them live. */
export function renderVoice(list: { at: number; s: Stroke }[], fs: number, kind: string, total: number): Float32Array {
  const y = new Float32Array(Math.ceil(total * fs)), have = new Map<string, Float32Array>();
  for (const { at, s } of list) {
    const key = keyOf(s, kind); let b = have.get(key); if (!b) { const q = soundOf(s, kind); have.set(key, (b = renderPluck(q.f, fs, q.sec, q.o))); } const a = Math.round((at + s.t - LEAD) * fs), hold = Math.round((s.d + LEAD) * fs), rel = s.fade * fs, bent = !!s.from || !!s.shake || !!s.glide; let r = 0;
    for (let i = 0; a + i < y.length; i++) { const w = i < hold ? 1 : Math.exp(-(i - hold) / rel); if (w < 6e-4) break; let v: number; if (bent) { const j = Math.floor(r), q = r - j; if (j + 1 >= b.length) break; v = b[j] * (1 - q) + b[j + 1] * q; r += bendAt(s, i / fs - LEAD); } else { if (i >= b.length) break; v = b[i]; } if (a + i >= 0) y[a + i] += v * s.v * w; }
  }
  return y;
}
