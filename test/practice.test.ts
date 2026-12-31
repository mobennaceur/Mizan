/* What practising a piece rests on: bars that are counted right, a click and a rhythm that fall where they are written, an oud that plays the written notes at their moment. */
import { type Bank, KEYS, keyFor, pianistOf, renderKeys } from '../engine/piano.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barHolding, parse, performance } from '../engine/score.ts';
import { LIBRARY, baseId, cycleTicks, findRhythms, fromQuarterBpm, hitsOf, meets, meterAt, rhythmById, stretch, toQuarterBpm, widthsOf } from '../engine/iqa.ts';
import { LEAD, OUDS, renderPluck } from '../engine/oud.ts';
import { type Manner, bendAt, courseOf, playerOf, renderVoice } from '../engine/voice.ts';
import { barLines as phrases } from '../engine/sayr.ts';
import { renderClick } from '../engine/percussion.ts';
import { JOBS, mixdown } from '../app/jobs.ts';
import { readWav } from '../engine/metronome.ts';
import { barTicksOf } from '../engine/score.ts';
import { biquad, filtfilt, magnitude } from '../engine/dsp.ts';

const OPEN = [65.41, 87.31, 110, 146.83, 196, 261.63];
const walk = 'title: w\nmeter: 4/4\ntempo: 100\n| G4:8 A4:8 Bb4:4 A4:4 G4:4 | F4:4 G4:4 A4:2 | Bb4:4 C5:4 D5:4 C5:4 | A4:1 | G4:4 A4:4 G4:4 F4:4 | D4:2 D4:2 | G4:1 |';

test('bars are found by the tick where they start, also after an upbeat and a change of meter', () => {
  const p = performance(parse('meter: 4/4\n| C4:4 | C4:4 D4:4 E4:4 F4:4 | meter:3/4 G4:4 A4:4 B4:4 | C5:2. | C5:4 B4:4 A4:4 |').piece); let from = 0;
  p.barTicks.forEach((b, i) => { assert.equal(b, from); const to = p.barTicks[i + 1] ?? p.totalTicks; for (const k of [b, b + 0.4, (b + to) / 2, to - 0.5]) assert.deepEqual(barHolding(p, k), { i, from: b, to }); from = to; });
  assert.equal(barHolding(p, p.totalTicks + 50).i, p.barTicks.length - 1); assert.equal(barHolding(p, -5).i, 0);
});
test('in the finished track the strong click stands at the head of every bar', () => {
  const fs = 8000, perf = performance(parse(walk).piece), y = mixdown(perf, { bpm: 120, rhythm: null, click: true, oud: 0, perc: 0, clickVol: 1, fs }), strong = renderClick('wood', 2, fs), weak = renderClick('wood', 1, fs); assert.equal(perf.barTicks.length, 7);
  const like = (at: number, c: Float32Array) => { let s = 0, a = 0, b = 0; for (let i = 0; i < 160; i++) { s += y[at + i] * c[i]; a += y[at + i] ** 2; b += c[i] ** 2; } return s / Math.sqrt(a * b + 1e-12); };
  for (let q = 0; q < 28; q++) { const at = Math.round(q * 0.5 * fs), s = like(at, strong), w = like(at, weak); assert.ok(Math.max(s, w) > 0.97, 'no click on beat ' + q); assert.equal(s > w, q % 4 === 0, 'beat ' + q + ' has the wrong weight'); }
});
test('every cycle of the library fills its time signature, in every width that is offered', () => {
  assert.ok(LIBRARY.length >= 80); assert.equal(new Set(LIBRARY.map((r) => r.id)).size, LIBRARY.length); assert.equal(new Set(LIBRARY.map((r) => r.ar)).size, LIBRARY.length);
  for (const r of LIBRARY) for (const k of widthsOf(r)) {
    const s = stretch(r, k); assert.ok(Math.abs(cycleTicks(s) - barTicksOf(s.meter)) < 1e-6, s.id); assert.ok(Math.abs(cycleTicks(s) - k * cycleTicks(r)) < 1e-6); assert.deepEqual(s.meter, meterAt(r.meter, k)); assert.equal(baseId(s.id), r.id); if (k !== 1) assert.deepEqual(rhythmById(s.id), s);
    const a = hitsOf(r), b = hitsOf(s); assert.equal(a.length, b.length, s.id); a.forEach((h, i) => assert.ok(Math.abs(b[i].o - k * h.o) < 1e-6 && b[i].s === h.s, s.id)); assert.ok(s.tempo[0] <= s.tempo[2] && s.tempo[2] <= s.tempo[1], s.id);
  }
  const m = rhythmById('maqsum')!, wide = rhythmById('maqsum@2')!; assert.deepEqual([rhythmById('maqsum@0.5')!.meter, m.meter, wide.meter], [[2, 4], [4, 4], [8, 4]]); assert.ok(toQuarterBpm(wide, wide.tempo[2]) / 2 < toQuarterBpm(m, m.tempo[2])); assert.ok(Math.abs(fromQuarterBpm(rhythmById('jurjina@2')!, 100) - 100) < 1e-9);
});
test('the rhythms are found under the names players use', () => {
  const names = { 'المقسوم': 'maqsum', 'البلدي': 'baladi', 'الوحدة الكبيرة': 'wahda_kabira', 'الملفوف': 'malfuf', 'السماعي الثقيل': 'samai_thaqil', 'السماعي دارج': 'samai_darij', 'الجورجينا': 'jurjina', 'الفالس الشرقي': 'waltz', 'المصمودي الكبير': 'masmudi_kabir', 'المصمودي الصغير': 'masmudi_saghir', 'النواخت': 'nawakht', 'الدبكة': 'nawari', 'الشفتتلي': 'chiftetelli', 'الزفة': 'zaffa', 'اللف': 'laff' };
  for (const [q, id] of Object.entries(names)) assert.ok(findRhythms(LIBRARY, q).some((r) => r.id === id), q); assert.ok(findRhythms(LIBRARY, 'إيقاعات الموشحات').length >= 28 && findRhythms(LIBRARY, 'إيقاعات الموشحات').every((r) => r.region === 'muwashshah')); assert.equal(findRhythms(LIBRARY, 'اللف')[0].id, 'laff'); assert.deepEqual(findRhythms(LIBRARY, 'إيقاع المقسوم').map((r) => r.id), ['maqsum']); assert.ok(findRhythms(LIBRARY, '10/8').length >= 3); assert.equal(findRhythms(LIBRARY, 'لا يوجد هذا').length, 0);
});
test('a rhythm and a piece that do not share their bars are told apart', () => {
  assert.deepEqual(meets(rhythmById('samai_thaqil')!, [4, 4]), { ok: false, every: 5 }); assert.deepEqual(meets(rhythmById('maqsum@2')!, [4, 4]), { ok: true, every: 2 }); assert.equal(meets(rhythmById('malfuf')!, [4, 4]).ok, true); assert.equal(meets(rhythmById('muhajjar')!, [4, 4]).every, 7);
});
test('the oud speaks at the moment of each written note and never moves one, in all three manners', () => {
  const piece = parse(walk).piece, perf = performance(piece), P = phrases(piece), spt = 60 / 100 / 48;
  for (const m of [0, 1, 2] as Manner[]) {
    const who = playerOf(perf, OPEN, P, m); let extra = 0;
    perf.events.forEach((e, i) => { const S = who.strokes(i, spt), first = S[0], len = e.dur * spt; assert.ok(first.t === 0, 'the note starts late'); S.forEach((s) => { assert.ok(s.t >= 0 && s.t < len && s.d > 0 && s.v > 0.05 && s.v < 1.3, m + ' ' + e.name); if (s.extra) extra++; }); if (m === 0) { assert.equal(S.length, 1); assert.equal(first.f, e.freq); assert.ok(!first.from && !first.shake); } assert.ok(S.some((s) => s.f === e.freq && !s.extra), 'the written pitch is missing'); });
    assert.ok(m === 0 ? extra === 0 : extra > 4, 'manner ' + m + ': ' + extra);
  }
  const s0 = playerOf(perf, OPEN, P, 1); assert.equal(s0.strokes(0, spt)[0].up, false, 'the first stroke goes down'); assert.equal(s0.strokes(1, spt)[0].up, true, 'the second half of the beat goes up');
  assert.deepEqual(courseOf(146.83, OPEN), { course: 3, open: true }); assert.deepEqual(courseOf(164.8, OPEN), { course: 3, open: false }); const d = playerOf(perf, OPEN, P, 0); assert.ok(Math.abs(bendAt(d.strokes(3, spt)[0], 0.5) - 1) < 1e-12);
});
test('every oud is in tune over its whole range, rings and dies away', () => {
  const fs = 16000; for (const k of OUDS) for (const [f, open] of [[65.41, true], [87.31, true], [110, true], [123.5, false], [174.6, false], [220, false], [293.7, false], [392, false]] as [number, boolean][]) {
    const y = renderPluck(f, fs, 2, { kind: k.id, open }), N = 1 << 17, a = Math.round(0.12 * fs), M = magnitude(y, a, Math.round(0.8 * fs), N), top = (q: number) => { let b = 0; for (let i = Math.round((q * f * 0.97 * N) / fs); i <= (q * f * 1.03 * N) / fs; i++) if (M[i] > M[b]) b = i; return [(1200 * Math.log2((b * fs) / N / (q * f))), M[b]]; }, H = [1, 2, 3, 4].map(top), best = H.reduce((x, z) => (z[1] > x[1] ? z : x));
    assert.ok(Math.abs(best[0]) < 6, k.id + ' ' + f + ': ' + best[0].toFixed(1) + ' cents'); const rms = (t: number) => { let s = 0; for (let i = 0; i < 800; i++) s += y[Math.round(t * fs) + i] ** 2; return Math.sqrt(s / 800); };
    const peak = (a: number, b: number) => y.slice(Math.round(a * fs), Math.round(b * fs)).reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert.ok(peak(0, LEAD * 0.6) < 0.35 * peak(LEAD, LEAD + 0.02), k.id + ' ' + f + ' speaks before its moment'); assert.ok(rms(1.6) < 0.85 * rms(0.1) && rms(0.1) > 0.05 && rms(0.3) > 0.01, k.id + ' ' + f); assert.ok(y.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.98));
  }
});
test('the three ouds do not sound the same, and a stopped note is shorter than an open string', () => {
  const fs = 16000, bright = (y: Float32Array) => { const M = magnitude(y, 800, 8192, 16384); let a = 0, b = 0; for (let i = 100; i < 6000; i++) { const f = (i * fs) / 16384; if (f > 1500) a += M[i] ** 2; else b += M[i] ** 2; } return 10 * Math.log10(a / b); }, B = OUDS.map((k) => [174.6, 220, 293.7].reduce((s, f) => s + bright(renderPluck(f, fs, 1.2, { kind: k.id })) / 3, 0));
  assert.ok(B[1] > B[0] + 1.5, 'the Turkish oud is not brighter: ' + B); const late = (open: boolean) => { const y = renderPluck(146.83, fs, 2.4, { open }); let s = 0; for (let i = 0; i < 4000; i++) s += y[24000 + i] ** 2; return s; }; assert.ok(late(true) > 4 * late(false));
});
test('a melody in the voice of the oud keeps its loudness and its end', () => {
  const piece = parse(walk).piece, perf = performance(piece), spt = 60 / 100 / 48, who = playerOf(perf, OPEN, phrases(piece), 1), y = renderVoice(perf.events.flatMap((e, i) => who.strokes(i, spt).map((s) => ({ at: 0.1 + e.tick * spt, s }))), 16000, 'sharqi', perf.totalTicks * spt + 0.4); let pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v)); assert.ok(pk > 0.15 && pk < 1.4, 'peak ' + pk);
  perf.events.forEach((e) => { const a = Math.round((0.1 + e.tick * spt) * 16000); let s = 0; for (let i = 300; i < 1500; i++) s += y[a + i] ** 2; assert.ok(Math.sqrt(s / 1200) > 0.02, e.name + ' is silent'); });
});
test('the track for a locked screen holds the oud, the rhythm and the click, round after round', async () => {
  const d = { text: walk, plan: { mode: 'full' }, bpm: 120, rhythm: rhythmById('maqsum@2'), dress: 1, click: true, oud: 1, kind: 'turki', manner: 2, open: OPEN, room: 0.24, perc: 0.62, clickVol: 0.75, laps: 2 }, say = () => {}, level = (y: Float32Array) => Math.sqrt(y.reduce((s, v) => s + v * v, 0) / y.length);
  const all = readWav(await JOBS.track(d, say)), only = async (o: any) => level(readWav(await JOBS.track({ ...d, laps: 1, ...o }, say)).y); assert.equal(all.fs, 32000); assert.ok(Math.abs(all.y.length / all.fs - 28) < 0.01, 'length ' + all.y.length / all.fs); const n = all.y.length / 2; for (let i = 0; i < n; i += 997) assert.ok(Math.abs(all.y[i] - all.y[n + i]) < 1e-3);
  const oud = await only({ rhythm: null, click: false }), drums = await only({ oud: 0, click: false }), click = await only({ oud: 0, rhythm: null }); assert.ok(oud > 0.03 && drums > 0.02 && click > 0.003, [oud, drums, click].join()); /* a drum moves much air that the ear hardly counts: both are compared above 150 Hz */ const ear = async (o: any) => { const y = readWav(await JOBS.track({ ...d, laps: 1, click: false, ...o }, say)).y; return level(filtfilt(y, [biquad('hp', 150, 0.707, 32000)])); }; const a1 = await ear({ rhythm: null }), a2 = await ear({ oud: 0 }); assert.ok(a1 > 1.12 * a2, 'the rhythm covers the oud: ' + a1.toFixed(3) + ' ' + a2.toFixed(3)); assert.ok((await only({ oud: 0, rhythm: null, click: false })) < 1e-4);
});
test('the piano plays quarter tones exactly, never leaves a written moment, and repeats a key only after it has come up', () => {
  // recorded keys are replaced by plain tones at the very pitch that each file is said to have
  const fs = 32000, bank: Bank = {}; for (const [k, , c] of KEYS) { const f = 440 * 2 ** ((k - 69 + c / 100) / 12), y = new Float32Array(fs * 3); for (let i = 0; i < y.length; i++) { const t = i / fs; y[i] = (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t); } bank[k] = { y, sr: fs }; }
  const p = parse('title: ب\nmeter: 4/4\nkey: Bb Ek\ntempo: 60\n| D4:4 Ek4:4 F4:4 Bk4:4 | A3:4 A3:4 C#5:4 E+4:4 |.').piece, q = performance(p), H = pianistOf(q, [], 0), spt = 60 / 60 / 48, L = q.events.flatMap((e, i) => H.strokes(i, spt).map((s) => ({ at: e.tick * spt, s }))), y = renderKeys(L, fs, bank, 9); assert.equal(L.length, 8); L.forEach((x, i) => assert.ok(Math.abs(x.at + x.s.t - q.events[i].tick * spt) < 1e-9 && x.s.key));
  q.events.forEach((e) => { const a = Math.round((e.tick * spt + 0.25) * fs), n = Math.round(0.4 * fs); let best = 0, bf = 0; for (let c = -60; c <= 60; c += 0.5) { const f = e.freq * 2 ** (c / 1200), w = (2 * Math.PI * f) / fs; let re = 0, im = 0; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), v = y[a + i] * h; re += v * Math.cos(w * i); im += v * Math.sin(w * i); } const m = re * re + im * im; if (m > best) { best = m; bf = c; } } assert.ok(Math.abs(bf) <= 1, e.name + ' ' + bf + ' cents off'); });
  const [a, b] = [L[4], L[5]]; assert.ok(a.at + a.s.t + a.s.d < b.at + b.s.t, 'the damper falls before the same key is struck again'); for (let m = 28; m <= 84; m += 0.5) { const { rate } = keyFor(440 * 2 ** ((m - 69) / 12)); assert.ok(Math.abs(12 * Math.log2(rate)) <= 1.2, 'key ' + m); }
});
