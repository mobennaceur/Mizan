import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { LEAD, renderNotes, renderPluck } from '../engine/oud.ts';
import { renderPluck as pluck410 } from './oud410.ts';
import { TUNINGS, coursesOf, readCourse, readFree, centsToHz, hzToCents, Steady, stateOf } from '../engine/tuner.ts';
import { magnitude } from '../engine/dsp.ts';
import { readWav } from '../engine/metronome.ts';
const REAL = process.env.MIZAN_REAL || ''; // private recordings of a real oud, never part of the project
const FS = 48000;
test('open strings of every tuning are recognised and measured within 3 cents, in and out of tune', () => {
  let worst = 0;
  for (const t of TUNINGS) { const cs = coursesOf(t); for (const c of cs) for (const off of [-38, -11, 0, 6, 27]) {
    const y = renderPluck(c.freq * Math.pow(2, off / 1200), FS, 1.2), r = readCourse(y.subarray(Math.round(0.12 * FS), Math.round(0.12 * FS) + 16384), FS, cs, null);
    assert.ok(r.ok, t.id + c.id); assert.ok(Math.abs(cs[r.course!].freq / c.freq - 1) < 1e-6 || t.id === 'tn', t.id + ' ' + c.id + ' heard as ' + cs[r.course!].id); worst = Math.max(worst, Math.abs(r.cents! - off));
  } }
  assert.ok(worst < 3, 'worst ' + worst.toFixed(2));
});
test('a string far from its note is reported as far, with its real frequency', () => {
  const cs = coursesOf(TUNINGS[0]), f = cs[3].freq * Math.pow(2, -210 / 1200), r = readCourse(renderPluck(f, FS, 1).subarray(6000, 14192), FS, cs, 3);
  assert.ok(r.ok && r.far); assert.ok(Math.abs(1200 * Math.log2(r.hz! / f)) < 12); assert.ok(r.cents! < -150);
});
test('free mode names quarter tones, all over the neck', () => {
  // the two strings of a course beat against each other, so a single reading of a single note may lie a few cents beside it; most lie within one
  const E: number[] = []; for (let c = 3608; c <= 7208; c += 50) for (const seed of [0, 1]) { const r = readFree(renderPluck(centsToHz(c), FS, 1, { seed }).subarray(6000, 14192), FS); assert.ok(r.ok, c + ' is not read'); assert.equal(Math.round((r.target! ? hzToCents(r.target!) : 0) / 50) * 50, c - 8, c + ' read as ' + r.name); E.push(Math.abs(r.cents! - 8)); }
  E.sort((a, b) => a - b); assert.ok(E[E.length >> 1] < 1 && E[Math.floor(0.95 * E.length)] < 2.5 && E[E.length - 1] < 5, [E[E.length >> 1], E[Math.floor(0.95 * E.length)], E[E.length - 1]].map((x) => x.toFixed(2)).join());
  const r = readFree(renderPluck(centsToHz(6350 + 8), FS, 1).subarray(6000, 14192), FS); assert.equal(r.name, 'مي نصف بيمول'); assert.equal(stateOf(8), 'near'); assert.ok(Math.abs(hzToCents(440) - 6900) < 1e-9);
});
test('silence and noise give no reading, and a dying string is held briefly', () => {
  const cs = coursesOf(TUNINGS[0]); assert.equal(readCourse(new Float32Array(8192), FS, cs, null).ok, false);
  const n = Float32Array.from({ length: 8192 }, () => (Math.random() - 0.5) * 0.2); assert.equal(readCourse(n, FS, cs, null).ok, false);
  const s = new Steady(); s.push({ ok: true, level: -20, course: 1, cents: 3, target: 100 }, 0); assert.equal(s.push({ ok: false, level: -80 }, 500)!.hold, true); assert.equal(s.push({ ok: false, level: -80 }, 2500), null);
});
/* Six open strings of a recorded oud as numbers: decibels in nine bands (from 60 Hz to 8 kHz), against the whole of the stroke, in its first 45 thousandths of a second, between 60 and 140, and between 250 and 400. They were measured from notes that sound alone; no sound is kept. */
const REALOUD: Record<string, [number, number[][]]> = { C2: [65.19, [[-14, -2, -10, -11, -13, -15, -13, -20, -33], [-27, -4, -16, -16, -19, -21, -24, -40, -54], [-42, -13, -22, -23, -28, -33, -48, -60, -60]]], F2: [87.25, [[-24, -1, -12, -17, -14, -19, -21, -26, -36], [-28, -4, -22, -21, -19, -26, -28, -38, -58], [-33, -13, -26, -28, -35, -35, -45, -60, -60]]], A2: [109.81, [[-7, -6, -8, -13, -8, -9, -13, -16, -22], [-6, -13, -12, -20, -13, -14, -21, -27, -44], [-13, -21, -17, -24, -32, -22, -35, -54, -60]]],
  D3: [146.73, [[-27, -12, -3, -11, -10, -12, -10, -13, -19], [-39, -14, -7, -15, -14, -15, -15, -29, -51], [-44, -20, -16, -20, -18, -23, -24, -44, -60]]], G3: [195.75, [[-25, -1, -15, -16, -14, -16, -18, -23, -34], [-44, -6, -18, -20, -18, -19, -22, -28, -46], [-55, -16, -24, -29, -27, -29, -32, -45, -60]]], C4: [261.61, [[-27, -10, -4, -12, -7, -11, -7, -19, -21], [-41, -23, -9, -16, -15, -15, -14, -27, -33], [-56, -41, -16, -21, -22, -25, -24, -43, -60]]] };
test('the voice of the oud has the balance of real strings, in the stroke and as it dies away; the voice of version 4.10 had not', () => {
  const fs = 32000, B = [60, 120, 220, 400, 700, 1200, 2000, 3200, 5000, 8000], W = [[0, 0.045], [0.06, 0.14], [0.25, 0.4]];
  const table = (y: Float32Array, at: number) => { const T = W.map(([a, b]) => { const n = Math.round((b - a) * fs), m = magnitude(y, Math.max(0, Math.round((at + a) * fs) - 60), n, 16384), E = B.slice(1).map(() => 0); for (let k = 1; k < m.length; k++) { const f = (k * fs) / 16384, i = B.findIndex((x) => f < x) - 1; if (i >= 0) E[i] += (m[k] / n) ** 2; } return E; }), all = T[0].reduce((a, b) => a + b, 0); return T.map((r) => r.map((e) => Math.max(-50, 10 * Math.log10(e / all + 1e-9)))); };
  const far = (R: (f: number, s: number) => Float32Array) => { let d = 0, n = 0; for (const [f, want] of Object.values(REALOUD)) { const L = [1, 2, 3].map((s) => table(R(f, s), LEAD)); want.forEach((r, i) => r.forEach((v, k) => { d += Math.abs(Math.max(-50, v) - (L[0][i][k] + L[1][i][k] + L[2][i][k]) / 3); n++; })); } return d / n; };
  const now = far((f, s) => renderPluck(f, fs, 1, { open: true, seed: s })), then = far((f, s) => pluck410(f, fs, 1, { open: true, seed: s } as any)); assert.ok(now < 5 && now < 0.75 * then, `${now.toFixed(1)} dB from the real strings, ${then.toFixed(1)} before`);
  // the lowest strings are heard by their second and third parts, as on the instrument, and the highs of the upper strings go on after the stroke
  const at = (y: Float32Array, a: number, f: number) => { const m = magnitude(y, a, 8192, 16384), k = Math.round((f * 16384) / fs); let v = 0; for (let i = k - 3; i <= k + 3; i++) v = Math.max(v, m[i]); return 20 * Math.log10(v); }, c = renderPluck(65.19, fs, 1, { open: true }); assert.ok(Math.max(at(c, 800, 130.4), at(c, 800, 195.6)) > at(c, 800, 65.2) + 12);
  const seq = renderNotes([{ t: 0, dur: 0.3, freq: 200 }, { t: 0.3, dur: 0.3, freq: 250 }], FS); assert.ok(seq.every(Number.isFinite));
});
// a real recording, when it is present on this machine: open notes of the player's own oud
test('real oud: notes of a filmed exercise are read at their pitch', { skip: !existsSync(REAL + '/orig48.wav') }, () => {
  const { y, fs } = readWav(readFileSync(REAL + '/orig48.wav')), notes = JSON.parse(readFileSync(REAL + '/eval.json', 'utf8')), C: any = { D: 5000, E: 5145, F: 5300, G: 5500, A: 5700, Bb: 5800 };
  let ok = 0, n = 0; const devs: number[] = [];
  notes.forEach((o: any, i: number) => { const nx = notes[i + 1]?.t ?? o.t + 0.6; if (o.miss || nx - o.t < 0.24 || o.exp !== o.obs) return; n++;
    const a = Math.round((o.t + 0.05) * fs), r = readFree(y.subarray(a, a + 8192), fs); if (!r.ok) return; const d = hzToCents(r.hz!) - C[o.n]; if (Math.abs(d) < 45) { ok++; devs.push(d); } });
  console.log('real notes read:', ok, '/', n, 'spread', Math.sqrt(devs.reduce((s, d) => s + d * d, 0) / devs.length).toFixed(1), 'cents');
  assert.ok(ok / n > 0.85);
});
