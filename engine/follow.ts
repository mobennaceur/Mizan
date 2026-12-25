/* Following a player live: which written note is being played now. Sound comes in as it is heard; every pluck is located and its pitch weighed
   against the pitches of the piece, then a chain of probabilities over the notes decides where the player is. It knows that a player may stop,
   leave a note out, strike one twice, play a wrong one, or go back to an earlier bar, and it finds the place again from the notes themselves.
   Nothing moves by the clock alone: without a pluck the place stays where it is. */
import { biquad, magnitude, type Biquad } from './dsp.ts';
import { type Hearing, type Pluck, evidence, probe } from './listen.ts';
import { type Performance, TPQ } from './score.ts';

const FS = 8000, W = 512, HOP = 40, LO = 5, HI = 160, KEEP = 3 * FS;
export interface Place { /** note in playing order, -1 before the first one is found */ i: number; /** when it was struck, in seconds of the stream */ t: number; /** 0 to 1 */ sure: number; ok: boolean }
interface Ear { t: number; o: number; done: number; V?: Float64Array; L?: Float64Array }
export interface FollowOpt { bpm: number; fs: number; a4?: number; /** first note to expect, when the player starts from a chosen bar */ from?: number }
export class Follower {
  place: Place = { i: -1, t: 0, sure: 0, ok: false }; /** for each note of the performance: 0 not reached, 1 heard as written, 2 something else was heard, 3 passed over */ marks: Uint8Array; spb: number; now = 0; level = -90; plucks = 0; off = 0;
  private p: Performance; private h: Hearing; private V: Float64Array; private U: Float64Array; private fs: number; private st: number[][]; private bq: Biquad[]; private x = new Float32Array(KEEP * 2); private n = 0; private n0 = 0; private frac = 0; private prev = 0; private last = 0; private frames: Float32Array[] = []; private flux: number[] = []; private f = 0; private ref = 1e-4; private top = 12; private pk: number[] = []; private en: number[] = []; private wait: Ear[] = []; private L: Float64Array; private starts: Uint8Array; private beats: number[]; private work: any = {}; private from: number; private e2 = 0; private prob: number[] = []; private loud = -30; private fit = 0.6; private odd = 0;
  constructor(p: Performance, o: FollowOpt) {
    this.p = p; this.fs = o.fs; this.spb = 60 / o.bpm; const N = p.events.length, C = p.events.map((e) => e.cents), lo = Math.min(...C) - 700, hi = Math.max(...C) + 900, bins = Math.ceil((hi - lo) / 20) + 1, f0 = new Float64Array(bins), a4 = o.a4 ?? 440; for (let b = 0; b < bins; b++) f0[b] = a4 * Math.pow(2, (lo + b * 20 - 6900) / 1200);
    this.h = { plucks: [], loCents: lo, binCents: 20, bins, dur: 0, x8: this.x, energy: new Float32Array(1), slope: new Float32Array(1), noise: 0, peakDb: 0, clip: 0, f0 }; this.V = new Float64Array(N + 1); this.U = new Float64Array(N + 1); this.L = new Float64Array(N + 1).fill(-9); this.marks = new Uint8Array(N); this.starts = new Uint8Array(N); this.beats = p.events.map((e) => e.tick / TPQ); p.events.forEach((e, i) => { if (!i || e.bar !== p.events[i - 1].bar) this.starts[i] = 1; }); this.from = o.from ?? 0;
    /* place N: the piece has not begun yet, and what is heard is the room */ this.V.fill(-40); this.V[N] = 0; this.bq = [biquad('lp', 3300, 0.54, o.fs), biquad('lp', 3300, 1.31, o.fs), biquad('hp', 55, 0.707, o.fs)]; this.st = this.bq.map(() => [0, 0, 0, 0]);
  }
  /** Gives the next piece of sound, without gaps, at the rate given to the constructor. */
  push(y: Float32Array): Place {
    const r = this.fs / FS; let e = 0; for (let k = 0; k < y.length; k++) {
      let v = y[k]; for (let q = 0; q < 3; q++) { const c = this.bq[q], s = this.st[q], w = c.b0 * v + c.b1 * s[0] + c.b2 * s[1] - c.a1 * s[2] - c.a2 * s[3]; s[1] = s[0]; s[0] = v; s[3] = s[2]; s[2] = w; v = w; } e += v * v;
      this.frac += 1; while (this.frac >= r) { this.frac -= r; const a = this.frac / Math.max(1, r); this.add(v * (1 - a) + this.prev * a); } this.prev = v;
    }
    this.level = 0.7 * this.level + 0.3 * 10 * Math.log10(e / Math.max(1, y.length) + 1e-9); this.now = this.n / FS; this.scan(); return this.place;
  }
  private add(v: number) { if (this.n - this.n0 >= this.x.length) { this.x.copyWithin(0, this.x.length - KEEP); this.n0 += this.x.length - KEEP; } this.x[this.n - this.n0] = v; this.n++; this.e2 += v * v; if (this.n % 800 === 0) { const rms = Math.sqrt(this.e2 / 800); this.e2 = 0; this.ref = Math.max(2e-4, this.ref + (rms > this.ref ? 0.22 : 0.05) * (rms - this.ref)); } }
  private scan() {
    while (this.f * HOP + W <= this.n) {
      const m = magnitude(this.x, this.f * HOP - this.n0, W, W, this.work), y = new Float32Array(HI + 2), ref = this.ref * 0.55 * W * 0.02 + 1e-9; for (let k = LO - 1; k <= HI + 1; k++) y[k] = Math.log1p(m[k] / ref);
      let s = 0; if (this.frames.length >= 4) { const q = this.frames[this.frames.length - 4]; for (let k = LO; k <= HI; k++) { const d = y[k] - Math.max(q[k - 1], q[k], q[k + 1]); if (d > 0) s += d; } } this.frames.push(y); if (this.frames.length > 5) this.frames.shift(); this.flux.push(s); if (this.flux.length > 64) this.flux.shift(); this.f++; const F = this.flux, L = F.length; if (L < 6) continue;
      const sm = (k: number) => (F[L - 1 - k] + F[L - 2 - k] + F[L - 3 - k]) / 3, b = F.slice(0, L - 3), base = b.reduce((x, z) => x + z, 0) / Math.max(1, b.length), cur = sm(1) - base, t = ((this.f - 3) * HOP + W * 0.62) / FS; let e = 1e-9; const o0 = (this.f - 1) * HOP + W - this.n0; for (let k = o0 - 160; k < o0; k++) e += this.x[k] * this.x[k]; this.en.push(10 * Math.log10(e / 160)); if (this.en.length > 24) this.en.shift(); const E = this.en, M = E.length, up = (k: number) => (M > 13 + k ? E[M - 1 - k] - Math.max(E[M - 9 - k], (E[M - 7 - k] + E[M - 10 - k]) / 2) : 0);
      const peak = sm(1) > sm(0) && sm(1) >= sm(2), o = cur / this.top; if (peak && cur > 2) { this.pk.push(Math.min(cur, this.top * 3)); if (this.pk.length > 40) this.pk.shift(); if (this.pk.length > 5) this.top = Math.max(6, this.pk.slice().sort((x, z) => x - z)[Math.floor(this.pk.length * 0.85)]); }
      if (((peak && o > 0.2) || (up(1) > 5 && up(1) >= up(0) && up(1) > up(2) && o > 0.05)) && t - this.last > 0.055) { this.last = t; this.wait.push({ t, o: Math.max(0, Math.min(1, o)), done: 0 }); }
    }
    for (let k = 0; k < this.wait.length; k++) { const w = this.wait[k], nx = this.wait[k + 1]?.t ?? Infinity, have = this.now - w.t; if (w.done === 0 && (have >= 0.128 || nx < Infinity)) { if (have < 0.105 && nx === Infinity) break; if (have < 0.09) break; this.hear(w, Math.min(have, nx - w.t), 1); } else if (w.done === 1 && nx === Infinity && have >= 0.235) this.hear(w, have, 2); }
    while (this.wait.length > 1 && (this.wait[0].done === 2 || (this.wait[0].done === 1 && this.wait.length > 1 && this.wait[1].done > 0))) this.wait.shift();
  }
  /** One pluck: what it carries, and what that says about the place. The second look, with more sound, replaces the first. */
  private hear(w: Ear, room: number, stage: 1 | 2) {
    w.done = stage; const q = probe(this.h, w.t - this.n0 / FS, room), P = { ...q, t: w.t, rise: w.o * 12 } as Pluck, lim = (v: number) => Math.max(0, Math.min(1, v)); if (stage === 1 && q.tone > 0.7 && q.conf > 0.25) { this.prob.push(q.fresh); if (this.prob.length > 24) this.prob.shift(); this.loud = this.prob.slice().sort((x, y) => x - y)[this.prob.length >> 1]; }
    // a knock, a drum or a click has no ladder of partials; a string that only rings on is far weaker than a pluck
    const real = Math.min(Math.max(lim((q.tone - 0.25) / 0.35), lim((q.harm - 0.35) / 0.35)), lim((q.harm - 0.4) / 0.2), Math.max(lim((q.conf - 0.06) / 0.2), q.harm > 0.55 && q.fresh > this.loud - 26 ? 0.5 : 0), lim((q.fresh - this.loud + (q.conf < 0.2 ? 29 : 36)) / 8)); if (real <= 0.4) { if (stage === 2 && w.V) { this.V = w.V; this.L = w.L!; w.V = undefined; } return; }
    const N = this.V.length - 1, E = this.p.events, first = !w.V; if (first) { w.V = this.V.slice(); w.L = this.L.slice(); this.plucks++; } const V = w.V!, L = w.L!, U = this.U, NL = new Float64Array(N + 1); let mx = -1e9; for (let i = 0; i <= N; i++) if (V[i] > mx) mx = V[i]; const cur = Math.max(0, this.place.i), memo = new Map<number, number>(), weak = w.o < 0.3 ? 0.75 : 1; let bi = N, noise = true;
    // before the first note: anything that does not fit is the room, a voice, a string being tried
    U[N] = V[N] - 0.55; NL[N] = L[N]; let best = U[N];
    for (let i = 0; i < N; i++) {
      const c = E[i].cents; let g = memo.get(c); if (g === undefined) { const e = evidence(this.h, P, c + this.off); g = e >= 0.82 ? 0 : Math.min(2.2, (0.82 - e) * 4.6); memo.set(c, g); } const long = E[i].dur >= 40 || !!E[i].orn, d0 = w.t - L[i]; let v = V[i] - (d0 < 0.17 && long ? 0.55 : d0 < 0.5 * (E[i].dur / TPQ) * this.spb ? 1.0 : 1.9) * weak;
      for (let a = 1; a <= 4 && a <= i; a++) { if (V[i - a] < -26) continue; const dt = w.t - L[i - a], db = (this.beats[i] - this.beats[i - a]) * this.spb, r = Math.log(Math.max(0.03, dt) / Math.max(0.04, db)), time = Math.min(r > 0 ? 0.9 : 1.9, (r > 0 ? 1.3 : 2.8) * r * r), x = V[i - a] - time - (a > 1 ? 1.45 * (a - 1) + 0.2 : 0); if (x > v) v = x; }
      const s0 = V[N] - (i === this.from ? 0.25 : i > this.from && i < this.from + 3 ? 0.9 + 0.8 * (i - this.from) : this.starts[i] ? 2.4 : 3.6); if (s0 > v) v = s0; const back = i < cur && cur - i < 60, j = mx - (this.starts[i] ? (back ? 4.4 : 5.6) : 6.6) + (this.place.i >= 0 && w.t - this.place.t > 1.2 ? 0.9 : 0); if (j > v) v = j;
      const as = v - g, not = V[i] - 1.7 * weak; if (as >= not) { U[i] = as; NL[i] = w.t; } else { U[i] = not; NL[i] = L[i]; } if (U[i] > best) { best = U[i]; bi = i; noise = as < not; }
    }
    const nv = new Float64Array(N + 1); for (let i = 0; i <= N; i++) nv[i] = Math.max(-40, U[i] - best); this.V = nv; this.L = NL; if (bi === N) return; const was = this.place.i;
    // Songs repeat their phrases, so several places can be equally likely. The place shown is the one that continues from where the player was; it leaves for another only when that one is clearly better.
    if (was >= 0 && (bi < was - 1 || bi > was + 4)) { let lb = -1e9, li = -1; for (let i = Math.max(0, was - 1); i <= Math.min(N - 1, was + 4); i++) if (U[i] > lb) { lb = U[i]; li = i; } if (best - lb < (bi < was ? 2.2 : 2.6)) { bi = li; noise = NL[bi] !== w.t; } } else if (was < 0 && best - U[N] < 0.25) return;
    if (noise && bi === was) { if (first) this.odd++; return; } const e = evidence(this.h, P, E[bi].cents + this.off), good = e >= 0.68; this.fit = this.fit * 0.82 + (good ? 0.18 : 0); const sure = Math.max(0, Math.min(1, this.fit * 1.15));
    if (first || bi !== was) { if (bi > was && was >= 0 && bi - was <= 4) for (let i = was + 1; i < bi; i++) if (!this.marks[i]) { this.marks[i] = this.odd > 0 ? 2 : 3; this.odd--; } }
    if (bi !== was) this.odd = 0; if (bi !== was || !this.marks[bi]) this.marks[bi] = good ? 1 : 2; else if (good) this.marks[bi] = 1; if (good && q.conf > 0.25) { const d = q.top - E[bi].cents - this.off; if (Math.abs(d) < 45) this.off = Math.max(-80, Math.min(80, this.off + 0.12 * d)); }
    if (first && bi > was && bi - was <= 3 && was >= 0 && good) { const r = (w.t - this.place.t) / Math.max(0.01, this.beats[bi] - this.beats[was]); if (r > this.spb * 0.6 && r < this.spb * 1.7) this.spb += 0.16 * (r - this.spb); }
    this.place = { i: bi, t: bi === was && !first ? this.place.t : w.t, sure, ok: good };
  }
  /** How far the note has gone, 0 to 1, at the pace of the player. It stops short of the next note until that one is heard. */
  get along(): number { const i = this.place.i; if (i < 0) return 0; return Math.min(0.92, (this.now - this.place.t) / Math.max(0.05, (this.p.events[i].dur / TPQ) * this.spb)); }
  get score(): { heard: number; other: number; missed: number; of: number } { let heard = 0, other = 0, missed = 0; this.marks.forEach((m) => { if (m === 1) heard++; else if (m === 2) other++; else if (m === 3) missed++; }); return { heard, other, missed, of: heard + other + missed }; }
}
