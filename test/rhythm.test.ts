import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggest } from '../engine/suits.ts';
import { LIBRARY, REGIONS, cycleTicks, hitsOf, toQuarterBpm, partOf, slotTick, patternFromHits, plain, rhythmById } from '../engine/iqa.ts'; import { renderRhythm } from '../engine/drummer.ts'; import './bank.ts';
import { INSTRUMENTS, renderStroke, CLICK_VOICES, renderClick } from '../engine/percussion.ts';
import { BeatClock, renderMetronome, defaultMetro, defaultAccents, tapTempo, toWav, readWav } from '../engine/metronome.ts';
import { TPQ, barTicksOf, parse } from '../engine/score.ts';
import { magnitude } from '../engine/dsp.ts';

const FS = 44100;
const rms = (y: Float32Array, a = 0, b = y.length) => { let s = 0; a = Math.max(0, a); for (let i = a; i < b; i++) s += (y[i] || 0) ** 2; return Math.sqrt(s / Math.max(1, b - a)); };
function centroid(y: Float32Array) { const m = magnitude(y, 0, Math.min(4096, y.length), 4096); let a = 0, b = 0; for (let k = 1; k < m.length; k++) { a += m[k] * m[k] * k; b += m[k] * m[k]; } return ((a / b) * FS) / 4096; }

test('every instrument sounds each of its strokes, clean at both ends', () => {
  for (const i of INSTRUMENTS) for (const s of i.strokes) {
    const y = renderStroke(i.id, s, FS)!; const n = i.id + '.' + s;
    assert.ok(y && y.length > 1000, n); assert.ok(y.every(Number.isFinite), n + ' finite');
    const pk = y.reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert.ok(pk > 0.1 && pk <= 1, n + ' peak ' + pk);
    assert.ok(Math.abs(y[0]) < 0.02 && Math.abs(y[y.length - 1]) < 0.01, n + ' ends');
  }
});
test('dum is lower than tak on every drum', () => {
  for (const i of INSTRUMENTS.filter((x) => x.strokes.includes('D') && x.strokes.includes('T'))) {
    const d = centroid(renderStroke(i.id, 'D', FS)!), t = centroid(renderStroke(i.id, 'T', FS)!);
    assert.ok(t > d * 1.4, i.id + ' ' + Math.round(d) + ' / ' + Math.round(t));
  }
});
test('every cycle fills its meter, and every written part fits the cycle', () => {
  const ids = new Set<string>();
  for (const r of LIBRARY) {
    assert.ok(!ids.has(r.id), 'duplicate ' + r.id); ids.add(r.id);
    const C = cycleTicks(r), bt = barTicksOf(r.meter); assert.ok(Math.abs(C / bt - Math.round(C / bt)) < 1e-9 || Math.abs(bt / C - Math.round(bt / C)) < 1e-9, r.id + ' ' + C + '/' + bt);
    assert.equal(C, bt, r.id + ' one cycle = one bar of its own meter');
    assert.ok(/^[DTKtk.]+$/.test(r.base), r.id); assert.ok(r.base.includes('D'), r.id); assert.ok(r.base.includes('T') || Object.values(r.parts || {}).some((q) => /[TX]/.test(q!)), r.id);
    for (const i of INSTRUMENTS) { const p = partOf(r, i.id); assert.equal(r.base.length % p.length, 0, r.id + ' ' + i.id); for (const c of p) if (c !== '.') assert.ok(renderStroke(i.id, c, 8000), r.id + ' ' + i.id + ' ' + c); }
    const [lo, hi, def] = r.tempo; assert.ok(lo < def && def < hi, r.id + ' tempo');
  }
  for (const g of REGIONS) if (g.id !== 'mine') assert.ok(LIBRARY.filter((r) => r.region === g.id).length >= 8, g.id);
});
test('no two entries are the same cycle under two names without a difference of tempo or players', () => {
  const m = new Map<string, string>();
  for (const r of LIBRARY) { const k = [r.meter.join('/'), r.base, r.slot, r.lead, r.kit.join(), r.tempo[2]].join('|'); assert.ok(!m.has(k), r.id + ' = ' + m.get(k)); m.set(k, r.id); }
});
test('each rhythm is audible exactly where its strokes are written', () => {
  for (const r of LIBRARY) {
    const bpm = r.tempo[2], y = renderRhythm(r, bpm, 2, FS, { exact: true, kit: Object.fromEntries(INSTRUMENTS.map((i) => [i.id, { on: i.id === r.lead }])) as any });
    const spt = 60 / toQuarterBpm(r, bpm) / TPQ, C = cycleTicks(r);
    const edge = y.map((v, i) => (i ? v - y[i - 1] : 0)); // a drum rings on: a new stroke shows in how fast the wave moves, not in how large it is
    assert.ok(Math.abs(y.length / FS - 2 * C * spt) < 0.001, r.id + ' length');
    const hits = hitsOf(r, { kit: Object.fromEntries(INSTRUMENTS.map((i) => [i.id, { on: i.id === r.lead }])) as any });
    for (const h of hits) {
      const at = Math.round((C + h.o) * spt * FS), before = rms(edge, at - 260, at - 20), after = rms(edge, at - 20, at + 500);
      assert.ok(after > 0.004 && after > before * 1.2, r.id + ' stroke at ' + h.o + ' ' + before.toFixed(3) + '>' + after.toFixed(3));
    }
    const full = renderRhythm(r, bpm, 1, FS, {}); assert.ok(rms(full) > 0.012, r.id + ' level ' + rms(full)); assert.ok(full.every((v) => Math.abs(v) <= 0.98), r.id);
  }
});
test('the metronome keeps time to a tenth of a millisecond, with subdivisions and accents', () => {
  for (const bpm of [40, 77, 120, 208]) for (const sub of [1, 2, 3, 4] as const) {
    const cfg = { ...defaultMetro(), bpm, sub, beats: 5, accents: defaultAccents(5) }, { ticks } = renderMetronome(cfg, 40, 8000);
    ticks.forEach((k, i) => assert.ok(Math.abs(k.t - (i * 60) / bpm / sub) < 1e-4, bpm + '/' + sub));
    assert.equal(ticks.filter((k) => k.level === 2).length, 40);
  }
});
test('clicks in the rendered audio start where they should', () => {
  for (const v of CLICK_VOICES) {
    const { y, ticks } = renderMetronome({ ...defaultMetro(), bpm: 97, voice: v.id }, 4, FS);
    for (const k of ticks) { const at = Math.round(k.t * FS); let j = at; while (j < at + 400 && Math.abs(y[j]) < 0.03) j++; assert.ok(j - at < 0.0035 * FS, v.id + ' ' + (j - at)); }
    assert.ok(renderClick(v.id, 2, FS).length > 0);
  }
});
test('count-in, stepwise and smooth tempo ramps', () => {
  const step = new BeatClock({ ...defaultMetro(), bpm: 60, beats: 2, accents: [3, 2], countIn: 1, ramp: { on: true, mode: 'step', to: 75, step: 5, every: 2 } });
  const s = Array.from({ length: 2 + 2 * 12 }, () => step.next());
  assert.equal(s.filter((k) => k.countIn).length, 2);
  const byBar = new Map<number, number>(); s.forEach((k) => byBar.set(k.bar, k.bpm));
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => byBar.get(b)), [60, 60, 65, 65, 70, 70, 75, 75, 75]);
  const sm = new BeatClock({ ...defaultMetro(), bpm: 60, beats: 4, ramp: { on: true, mode: 'smooth', to: 100, step: 0, every: 4 } });
  const q = Array.from({ length: 24 }, () => sm.next().bpm); assert.equal(q[0], 60); assert.equal(q[8], 80); assert.equal(q[16], 100); assert.equal(q[23], 100);
  const down = new BeatClock({ ...defaultMetro(), bpm: 90, beats: 1, accents: [3], ramp: { on: true, mode: 'step', to: 70, step: 10, every: 1 } });
  assert.deepEqual(Array.from({ length: 5 }, () => down.next().bpm), [90, 80, 70, 70, 70]);
  assert.equal(tapTempo([0, 0.5, 1.0, 1.5]), 120); assert.equal(tapTempo([1]), null);
});
test('wav files written here are read back unchanged', () => {
  const y = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 9) * 0.7), r = readWav(toWav(y, 22050));
  assert.equal(r.fs, 22050); assert.ok(r.y.every((v, i) => Math.abs(v - y[i]) < 1e-4));
});
test('suggested rhythms fit the meter and favour the cycle the melody was written on', () => {
  const samai = parse('meter: 10/8\ntempo: 60\n| D4:4. G4:8 A4:8 | '.replace('A4:8 |', 'A4:8 Bb4:8 A4:8 G4:8 F4:4 |')).piece;
  assert.equal(suggest(samai)[0].rhythm.id, 'samai_thaqil');
  const w = parse('meter: 3/4\ntempo: 140\n| C4:4 E4:4 G4:4 | C5:2 G4:4 | E4:4 F4:4 G4:4 | C4:2. |').piece;
  assert.deepEqual(suggest(w)[0].rhythm.meter, [3, 4]);
  for (const m of [[2, 4], [4, 4], [6, 8], [5, 8], [7, 8], [9, 8], [6, 4], [11, 8], [12, 8]] as [number, number][]) {
    const p = parse('meter: ' + m.join('/') + '\n| ' + 'C4:' + (m[1] === 8 ? '8 ' : '4 ') + ('D4:' + (m[1] === 8 ? '8 ' : '4 ')).repeat(m[0] - 1) + '|').piece, s = suggest(p);
    assert.ok(s.length >= 1); const C = cycleTicks(s[0].rhythm), bt = barTicksOf(m); assert.ok(C % bt === 0 || bt % C === 0, m.join('/'));
  }
  assert.equal(cycleTicks(plain([11, 8])), 11 * 24); assert.equal(rhythmById('plain:11/8')!.base.length, 11);
});
test('swing delays the second slot of each pair', () => { const f = LIBRARY.find((r) => r.id === 'tn_fazzani')!; assert.ok(slotTick(f, 1) > f.slot && slotTick(f, 1) < f.slot * 1.4); assert.equal(slotTick(f, 2), 2 * f.slot); });
test('a cycle is recovered from strokes with human timing', () => {
  const r = LIBRARY.find((x) => x.id === 'baladi')!, sec = 2.4, h: any[] = [];
  for (let c = 0; c < 6; c++) r.base.split('').forEach((s, i) => { if (s !== '.') h.push({ t: 0.3 + c * sec + (i * sec) / 8 + (Math.sin(c * 9 + i) * 0.018), low: s === 'D', level: s === 'D' ? 1 : 0.8 }); });
  const p = patternFromHits(h, sec, 8, 0.3); assert.equal(p.base, r.base); assert.equal(p.cycles, 6); assert.ok(p.agree > 0.9);
});
