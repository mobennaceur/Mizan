/* One clock, one number. The metronome and the rhythm stand on the same beats at every speed and in every meter, after two minutes and after an hour, while the tempo climbs and in the track for the locked screen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import './bank.ts';
import { BeatClock, type MetroConfig, type Tick, beatSec, clampBpm, defaultAccents, defaultMetro, readWav } from '../engine/metronome.ts';
import { alone, goes, onBeat, quarters, tempoFor, tuneTo } from '../engine/beatdrum.ts';
import { LIBRARY, cycleTicks, hitsOf, rhythmById, toQuarterBpm } from '../engine/iqa.ts';
import { metroTrack } from '../app/audio/metro.ts';
const R = LIBRARY.filter((r) => !r.audio), run = (c: MetroConfig, sec: number) => { const k = new BeatClock(c), out: Tick[] = []; for (;;) { const t = k.next(); if (t.t >= sec) return out; out.push(t); } };
test('the metronome does not drift: after an hour every beat is where the arithmetic puts it, slow and fast', () => {
  for (const [beats, unit] of [[4, 4], [3, 4], [6, 8], [7, 8], [10, 8], [2, 2]] as [number, 4 | 8 | 2][]) for (const bpm of [20, 47, 60, 97, 133, 208, 320]) { const c = { ...defaultMetro(), beats, unit, bpm, accents: defaultAccents(beats, unit) }; let far = 0, n = 0; for (const k of run(c, 3600)) if (k.sub === 0) far = Math.max(far, Math.abs(k.t - (n++ * 60) / bpm)); assert.ok(far < 1e-6 && Math.abs(n - (3600 * bpm) / 60) <= 1, `${beats}/${unit} at ${bpm}: ${far}`); }
});
test('every rhythm of the library stands on the beats of the metronome, at three speeds, and after ten minutes as at the start', () => {
  let n = 0; for (const r of R) for (const bpm of [r.tempo[0], r.tempo[2], r.tempo[1]]) {
    const c = tuneTo(defaultMetro(), r, bpm), spt = 60 / toQuarterBpm(r, bpm) / 48, C = cycleTicks(r) * spt; assert.ok(goes(c, r), r.id); assert.equal(c.bpm, clampBpm(Math.round(bpm))); assert.ok(Math.abs(beatSec(c, c.bpm) * c.beats - (C * bpm) / c.bpm) < 1e-9, r.id + ' cycle');
    const T = run(c, 600), W = hitsOf(r).filter((h) => h.inst === r.lead && h.s === 'D'), cache = { n: -1, L: [], key: '' }, clicks = T.filter((k) => !k.silent); assert.ok(clicks.length > 20, r.id + ' does not click');
    for (const part of [T.slice(0, 200), T.slice(-400)]) for (const k of part) for (const h of onBeat({ r, dress: 1 }, c, k, cache)) { const at = h.t - h.b.dt, x = at / ((C * bpm) / c.bpm); const o = (x - Math.floor(x + 1e-9)) * cycleTicks(r); assert.ok(Math.abs(o - h.b.o) < 1e-3, `${r.id} at ${bpm}: ${o} is not ${h.b.o}`); n++; }
    const last = T.filter((k) => k.sub === 0 && k.beat === 0).slice(-2)[0], got = T.filter((k) => k.bar === last.bar).flatMap((k) => onBeat({ r, dress: 1 }, c, k)); for (const w of W) assert.ok(got.some((h) => h.b.s === 'D' && Math.abs(h.t - last.t - w.o * spt * (bpm / c.bpm)) < 0.012), `${r.id} at ${bpm}: the dum at ${w.o} is not with its beat after ten minutes`);
  } assert.ok(n > 50000, String(n));
});
test('when the tempo climbs, the rhythm climbs with the click, in steps and without steps', () => {
  for (const mode of ['step', 'smooth'] as const) { const r = rhythmById('maqsum')!, c = { ...tuneTo(defaultMetro(), r, 80), ramp: { on: true, mode, to: 160, step: 10, every: mode === 'step' ? 1 : 8 } }, T = run(c, 40), B = T.filter((k) => k.sub === 0); assert.ok(B[B.length - 1].bpm === 160, mode); for (const k of B) for (const h of onBeat({ r, dress: 0 }, c, k)) { const f = (h.t - h.b.dt - k.t) / k.len; assert.ok(Math.abs(f - (h.b.o - k.beat * 48) / 48) < 1e-6); } for (let i = 1; i < B.length; i++) assert.ok(Math.abs(B[i].t - B[i - 1].t - B[i - 1].len) < 1e-9); }
});
test('the metronome counts what the rhythm counts; left on its own it goes on at the same speed', () => {
  const six = LIBRARY.find((r) => r.meter[1] === 8 && r.beat === 72)!, c = tuneTo(defaultMetro(), six, 100); assert.equal(c.per, 72); assert.ok(Math.abs(quarters(c) - 150) < 1e-9); const a = alone(c); assert.equal(a.per, undefined); assert.equal(a.rhythm, null); assert.equal(a.bpm, 300); assert.ok(Math.abs(beatSec(a, a.bpm) - beatSec(c, c.bpm)) < 1e-9); assert.equal(tempoFor(c, six), 100);
  const own = { ...defaultMetro(), bpm: 77 }; assert.equal(alone(own).bpm, 77);
});
test('the track for the locked screen keeps its beat in every unit, goes round without a hole, and carries the rhythm', () => {
  for (const [beats, unit, bpm] of [[4, 4, 120], [2, 2, 60], [10, 8, 170], [6, 8, 181], [7, 8, 200]] as [number, 4 | 8 | 2, number][]) {
    const { y, fs } = readWav(metroTrack({ ...defaultMetro(), beats, unit, bpm, accents: defaultAccents(beats, unit) })), beat = 60 / bpm; let quiet = 0, peak: number[] = []; const total = Math.floor(y.length / fs / beat); for (let i = 0; i < total; i++) { let p = 0; const a = Math.round(i * beat * fs); for (let j = a; j < a + 0.03 * fs && j < y.length; j++) p = Math.max(p, Math.abs(y[j])); peak.push(p); if (p < 0.02) quiet++; } assert.equal(quiet, 0, `${beats}/${unit} at ${bpm}: ${quiet} beats of ${total} are silent`); assert.ok(Math.abs(y.length / fs - Math.round(y.length / fs / (beat * beats)) * beat * beats) < 0.02, 'it does not end on a whole bar'); const first = peak.filter((_, i) => i % beats === 0), rest = peak.filter((_, i) => i % beats); assert.ok(Math.min(...first) > Math.max(...rest) * 1.02 || unit === 8, `${beats}/${unit}: the first beat is lost among the others`); assert.ok(Math.max(...first) < Math.min(...first) * 1.05, 'the first beats are not alike');
  }
  const r = rhythmById('samai_thaqil')!, c = tuneTo(defaultMetro(), r, 100), a = readWav(metroTrack(c)), b = readWav(metroTrack(c, { r, dress: 1 }, { click: 1, drums: 0.62 })), e = (y: Float32Array) => Math.sqrt(y.reduce((s, v) => s + v * v, 0) / y.length); assert.ok(e(b.y) > 1.5 * e(a.y), 'the rhythm is not in the track');
});
