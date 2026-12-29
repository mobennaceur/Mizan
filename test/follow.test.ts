/* The live line: it must be where the player is, stay when the player stops, and find the place again after a skip or a return. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Follower } from '../engine/follow.ts';
import { performance } from '../engine/score.ts';
import { randomPiece, simulate } from './simulate.ts';
/** Plays the sound to the follower in slices of a sixtieth of a second and tells where it was at a given moment. */
function run(y: Float32Array, fs: number, F: Follower) { const hist: { t: number; i: number }[] = []; const n = Math.round(fs / 60); for (let k = 0; k + n <= y.length; k += n) { const p = F.push(y.subarray(k, k + n)); if (!hist.length || hist[hist.length - 1].i !== p.i) hist.push({ t: (k + n) / fs, i: p.i }); } return (t: number) => { let r = -1; for (const h of hist) if (h.t <= t) r = h.i; else break; return r; }; }
const share = (T: { i: number; t: number; miss: boolean; wrong: number }[], at: (t: number) => number, tol = 0) => { const L = T.filter((x) => !x.miss && !x.wrong); let ok = 0; L.forEach((x, k) => { const next = L[k + 1]?.t ?? x.t + 0.6; if (Math.abs(at(Math.min(x.t + 0.2, next + 0.08)) - x.i) <= tol) ok++; }); return ok / L.length; };
for (const [name, o, need] of [['a clean take', {}, 0.93], ['with wrong and missing notes', { missP: 0.06, wrongP: 0.06 }, 0.88], ['with a metronome sounding', { click: true }, 0.9], ['with a darbuka sounding', { drum: true }, 0.8], ['at 78 instead of 90', { bpm: 78 }, 0.92], ['at 112 instead of 90', { bpm: 112 }, 0.88]] as [string, any, number][]) test('the line follows ' + name, () => {
  let a = 0, b = 0; for (const seed of [3, 4, 5]) { const perf = performance(randomPiece(seed * 13, 10)), s = simulate(perf, { bpm: 90, ...o, seed }), at = run(s.y, s.fs, new Follower(perf, { bpm: 90, fs: s.fs })); a += share(s.truth, at) / 3; b += share(s.truth, at, 1) / 3; } assert.ok(a >= need, 'exactly right ' + a.toFixed(3)); assert.ok(b >= 0.93, 'within one note ' + b.toFixed(3));
});
test('it waits when the player stops, and goes on with him', () => {
  const perf = performance(randomPiece(31, 8)), cut = Math.floor(perf.events.length / 2), A = simulate(perf, { bpm: 90, seed: 7, to: cut }), B = simulate(perf, { bpm: 90, seed: 8, from: cut + 1 }), gap = Math.round(A.fs * 5), y = new Float32Array(A.y.length + gap + B.y.length); y.set(A.y); y.set(B.y, A.y.length + gap); for (let i = A.y.length; i < A.y.length + gap; i++) y[i] = (((i * 7919) % 1000) / 1000 - 0.5) * 0.003;
  const F = new Follower(perf, { bpm: 90, fs: A.fs }), at = run(y, A.fs, F), stop = A.y.length / A.fs; assert.equal(at(stop + 1), cut); assert.equal(at(stop + 4.8), cut); assert.ok(share(B.truth.map((x) => ({ ...x, t: x.t + stop + 5 })), at) > 0.88);
});
test('it finds the place again after a return to an earlier bar and after a skip', () => {
  const perf = performance(randomPiece(77, 16)), E = perf.events, bar = (b: number) => E.findIndex((e) => e.bar === b), parts = [[0, bar(9) - 1], [bar(4), bar(8) - 1], [bar(12), E.length - 1]], S = parts.map(([from, to], k) => simulate(perf, { bpm: 90, seed: 20 + k, from, to })), y = new Float32Array(S.reduce((n, s) => n + s.y.length, 0)); let o = 0; const at0: number[] = []; S.forEach((s) => { y.set(s.y, o); at0.push(o / s.fs); o += s.y.length; });
  const at = run(y, S[0].fs, new Follower(perf, { bpm: 90, fs: S[0].fs })); [1, 2].forEach((k) => { const T = S[k].truth.map((x) => ({ ...x, t: x.t + at0[k] })), late = T.slice(6); assert.ok(share(late, at) > 0.85, 'part ' + k + ' ' + share(late, at).toFixed(2)); });
});
test('noise and talk do not start the line', () => { const perf = performance(randomPiece(5, 6)), fs = 22050, y = new Float32Array(fs * 8); let a = 1; for (let i = 0; i < y.length; i++) { a = (a * 48271) % 2147483647; const env = (Math.floor(i / fs / 0.4) % 3 === 0 ? 0.12 : 0.004) * Math.exp(-((i / fs) % 0.4) * 9); y[i] = (a / 2147483647 - 0.5) * env; } const F = new Follower(perf, { bpm: 90, fs }); run(y, fs, F); assert.equal(F.place.i, -1); });
