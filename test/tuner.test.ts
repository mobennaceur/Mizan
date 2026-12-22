import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { renderPluck, renderNotes } from '../engine/oud.ts';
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
test('free mode names quarter tones', () => {
  const y = renderPluck(centsToHz(6350 + 8), FS, 1), r = readFree(y.subarray(6000, 14192), FS);
  assert.equal(r.name, 'مي نصف بيمول'); assert.ok(Math.abs(r.cents! - 8) < 1.5, String(r.cents)); assert.equal(stateOf(r.cents!), 'near'); assert.ok(Math.abs(hzToCents(440) - 6900) < 1e-9);
});
test('silence and noise give no reading, and a dying string is held briefly', () => {
  const cs = coursesOf(TUNINGS[0]); assert.equal(readCourse(new Float32Array(8192), FS, cs, null).ok, false);
  const n = Float32Array.from({ length: 8192 }, () => (Math.random() - 0.5) * 0.2); assert.equal(readCourse(n, FS, cs, null).ok, false);
  const s = new Steady(); s.push({ ok: true, level: -20, course: 1, cents: 3, target: 100 }, 0); assert.equal(s.push({ ok: false, level: -80 }, 500)!.hold, true); assert.equal(s.push({ ok: false, level: -80 }, 2500), null);
});
test('the synthetic oud keeps the measured balance: body strong, highs well below', () => {
  const y = renderPluck(146.83, FS, 1), m = magnitude(y, 2400, 8192, 16384), at = (h: number) => { const k = Math.round((h * 146.83 * 16384) / FS); let v = 0; for (let i = k - 3; i <= k + 3; i++) v = Math.max(v, m[i]); return 20 * Math.log10(v); };
  assert.ok(at(2) > at(5) + 8 && at(2) > at(12) + 18);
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
