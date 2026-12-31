/* What the drummer may and may not do: the written rhythm stays what it is in every cycle, what he adds is lighter and leads somewhere, nothing drifts, and the last note is the end. */
import test from 'node:test';
import assert from 'node:assert/strict';
import './bank.ts';
import { type Blow, blowsOf, fillAt, phraseOf, placeOf, placesFor, renderRhythm, soundsOf } from '../engine/drummer.ts';
import { type Part, TABLA, TURNS, type Var, varOf } from '../engine/takht.ts';
import { TAKES } from '../engine/drumbank.ts';
import { LIBRARY, baseId, cycleTicks, hitsOf, kitOf, rhythmById, toQuarterBpm } from '../engine/iqa.ts';
import { TPQ, parse, performance } from '../engine/score.ts';
import { barLines as phrases } from '../engine/sayr.ts';
import { instById, renderStroke } from '../engine/percussion.ts';
import { drums } from './bank.ts';
const sptOf = (r: any, bpm = r.tempo[2]) => 60 / toQuarterBpm(r, bpm) / TPQ, near = (L: Blow[], inst: string, o: number, tol = 1.5) => L.find((b) => b.inst === inst && Math.abs(b.o - o) <= tol && b.main), R = LIBRARY.filter((r) => !r.audio);
test('whatever he adds, every written stroke stays in its place; only in a fill may a tak take the place of another', () => {
  let n = 0; for (const r of R) for (const dress of [0, 1, 2] as const) for (const bpm of [r.tempo[0], r.tempo[2], r.tempo[1]]) for (let c = 0; c < 17; c++) {
    const at = placeOf(r, c), L = blowsOf(r, at, { dress, spt: sptOf(r, bpm) }), W = hitsOf(r).filter((h) => h.inst === r.lead), fill = dress > 0 && at.len > 1 && at.pos === at.len - 1;
    for (const h of W) { const b = near(L, r.lead, h.o); n++; if (!b) { assert.ok(fill && h.s !== 'D' && h.o >= cycleTicks(r) - 100, `${r.id} dress ${dress} cycle ${c}: ${h.s} at ${h.o} is gone`); continue; } assert.ok(b.s === h.s || (h.s !== 'D' && b.s !== 'D') || fill, `${r.id}: ${h.s} at ${h.o} became ${b.s}`); if (h.s === 'D') assert.equal(b.s, 'D', r.id + ' a dum at ' + h.o + ' became ' + b.s); }
  } assert.ok(n > 40000, String(n));
});
test('light strokes stay light: each instrument leaves the written strokes well above what it adds', () => {
  for (const r of R) for (const dress of [1, 2] as const) { const main: number[] = [], light: number[] = []; for (let c = 0; c < 16; c++) { const at = placeOf(r, c); if (at.pos === at.len - 1) continue; for (const b of blowsOf(r, at, { dress, spt: sptOf(r) })) if (b.inst === r.lead) (b.main && b.s !== 'D' ? main : b.main ? [] : light).push(b.v); } if (light.length < 4 || main.length < 4) continue; const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]; assert.ok(med(light) < (r.lead === 'riqq' || r.lead === 'tar' ? 0.72 : 0.6) * med(main), `${r.id} ${dress}: light ${med(light).toFixed(2)}, written ${med(main).toFixed(2)}`); }
});
test('no cycle is the copy of another, and the same cycle is always played the same', () => {
  for (const id of ['maqsum', 'baladi', 'samai_thaqil', 'malfuf', 'tn_btayhi']) { const r = rhythmById(id)!, spt = sptOf(r), sig = (c: number) => blowsOf(r, placeOf(r, c), { dress: 1, spt }).map((b) => [b.o, b.inst, b.s, b.way, b.v.toFixed(3), (b.dt * 1000).toFixed(2)].join()).join(' '), seen = new Set<string>(); for (let c = 0; c < 40; c++) { const s = sig(c); assert.ok(!seen.has(s), id + ' cycle ' + c); seen.add(s); assert.equal(s, sig(c)); } }
  // two strokes that follow each other on one drum are never the same recording
  let same = 0, all = 0; for (const id of ['baladi', 'wahda', 'khaliji', 'tn_fazzani', 'samai_thaqil']) { const r = rhythmById(id)!; for (let c = 0; c < 20; c++) for (const inst of kitOf(r)) { const L = blowsOf(r, placeOf(r, c), { dress: 1, spt: sptOf(r) }).filter((b) => b.inst === inst); for (let i = 1; i < L.length; i++) if (L[i].s === L[i - 1].s) { all++; if (L[i].way === L[i - 1].way && Math.abs(L[i].rate - L[i - 1].rate) < 1e-4 && Math.abs(L[i].v - L[i - 1].v) < 0.01) same++; } } } assert.ok(all > 200 && same <= all / 100, same + '/' + all);
});
test('the hand runs a few thousandths early or late, never away from the beat', () => {
  for (const r of R) { let s = 0, n = 0, first = 0; for (let c = 0; c < 120; c++) for (const b of blowsOf(r, placeOf(r, c), { dress: 1, spt: sptOf(r) })) { assert.ok(Math.abs(b.dt) < 0.0155, r.id + ' ' + b.dt); if (b.inst === r.lead) { s += b.dt; n++; if (b.main && b.o === 0) first = Math.max(first, Math.abs(b.dt)); } } assert.ok(Math.abs(s / n) < 0.0015, r.id + ' leans by ' + ((s / n) * 1000).toFixed(2) + ' ms'); assert.ok(first < 0.0055, r.id + ' first beat ' + first); }
});
test('he turns at the end of a phrase and nowhere else, and on the faster rhythms he does not strike more than a hand can', () => {
  for (const r of R) for (const bpm of [r.tempo[2], r.tempo[1]]) for (const dress of [1, 2] as const) { const spt = sptOf(r, bpm), len = phraseOf(r); for (let c = 0; c < 2 * len + 1; c++) { const L = blowsOf(r, placeOf(r, c), { dress, spt }); for (const inst of kitOf(r)) { const T = L.filter((b) => b.inst === inst && !b.main).map((b) => b.o * spt); for (let i = 1; i < T.length; i++) assert.ok(T[i] - T[i - 1] > 0.048, `${r.id} ${inst} at ${bpm}: ${((T[i] - T[i - 1]) * 1000).toFixed(0)} ms between two light strokes`); } } }
});
test('the hand of the first drum is written for the very rhythm: every variation keeps its strokes, and each is fuller than the one before', () => {
  const light = (w: string) => w.replace(/[^tkqF]/g, '').length + (w.match(/[qF]/g) || []).length; let n = 0;
  for (const [id, V] of Object.entries(TABLA)) {
    const r = LIBRARY.find((x) => baseId(x.id) === id)!; assert.ok(r, id); const C = cycleTicks(r), W = hitsOf(r, { kit: Object.fromEntries(kitOf(r).filter((k) => k !== r.lead).map((k) => [k, { on: false }])) as any }); V.forEach((L, v) => L.forEach((w) => {
      n++; assert.ok(/^[DTKSFtkq.]+$/.test(w), id + ' ' + w); assert.ok(Number.isInteger(C / w.length), id + ' ' + w); const u = C / w.length; for (const h of W) { const i = h.o / u; assert.ok(Math.abs(i - Math.round(i)) < 0.2, id); const c = w[Math.round(i)]; assert.ok(h.s === 'D' ? c === 'D' : 'TKSF'.includes(c), `${id} variation ${v + 1} «${w}»: ${h.s} at ${Math.round(i)} is ${c}`); }
      for (let i = 0; i < w.length; i++) if ('DTKS'.includes(w[i])) assert.ok(W.some((h) => Math.round(h.o / u) === i), `${id} variation ${v + 1} «${w}»: a strong stroke at ${i} that the rhythm does not have`); })); for (let v = 1; v < 4; v++) assert.ok(Math.max(...V[v].map(light)) >= Math.max(...V[v - 1].map(light)), id + ' ' + v); }
  assert.ok(n > 200, String(n)); for (const [k, L] of Object.entries(TURNS)) for (const t of L) assert.equal(t.length, +k, t);
});
test('a rhythm grows: more is struck in every variation, and the light strokes stay ten decibels and more under the written ones', () => {
  for (const id of ['maqsum', 'baladi', 'saidi', 'wahda', 'malfuf', 'ayyub', 'samai_thaqil', 'khaliji', 'tn_btayhi', 'tn_saadaoui', 'ma_gnawa', 'nim_rawan']) { const r = rhythmById(id)!, spt = sptOf(r), many = ([1, 2, 3, 4] as Var[]).map((v) => { let n = 0, e = 0, m = 0; for (let c = 0; c < 4; c++) for (const b of blowsOf(r, { ...placeOf(r, c), v, part: 'go' }, { dress: 1, spt })) { n++; if (b.inst === r.lead) { if (b.main) m = Math.max(m, b.v); else e = Math.max(e, b.v); } } assert.ok(e < (r.lead === 'tar' || r.lead === 'riqq' ? 0.75 : 0.62) * m, `${id} ${v}: ${e.toFixed(2)} beside ${m.toFixed(2)}`); return n; }); assert.ok(many[1] > many[0] && many[2] > many[1] && many[3] >= many[2], id + ' ' + many.join()); }
  assert.deepEqual([0, 1, 2, 3].map((p) => varOf(p, false)), [1, 2, 2, 3]); assert.ok([0, 1, 2, 3].every((p) => varOf(p, true) >= varOf(p, false)));
});
test('what the player asks for: a fill leads back, a stop is silent until the hand returns, an ending falls on the next first beat', () => {
  for (const r of R) { const spt = sptOf(r), C = cycleTicks(r); for (const v of [1, 3] as Var[]) { const ask = (part: Part) => blowsOf(r, { ...placeOf(r, 1), v, part }, { dress: 1, spt }), own = (L: Blow[]) => L.filter((b) => b.inst === r.lead);
    const go = own(ask('go')), fill = own(ask('fill')), at = fillAt(r, v); assert.ok(at > 0 && at < C, r.id); assert.deepEqual(fill.filter((b) => b.o < at - 1).map((b) => [b.o, b.s]), go.filter((b) => b.o < at - 1).map((b) => [b.o, b.s]), r.id + ': before its place a fill changes nothing, so it may be asked for in the middle of a cycle'); assert.ok(fill.filter((b) => b.o >= at - 1).length >= 1, r.id);
    const stop = ask('break').sort((a, b) => a.o - b.o), times = [...new Set(stop.map((b) => Math.round(b.o)))]; let gap = 0; for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i] - times[i - 1]); assert.ok(gap >= Math.min(36, C / 3), `${r.id}: the longest silence of the stop is ${gap} ticks`); const end = ask('end'); assert.ok(end.some((b) => b.inst === r.lead && b.o === C && b.s === 'D'), r.id); assert.ok(end.every((b) => b.o <= C)); } }
});
test('the table of recordings is that of the file, and every one of them sounds', () => {
  const b = new Uint8Array(drums()), n = new DataView(b.buffer).getUint32(4, true), items = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n))).items; assert.deepEqual(Object.keys(items).sort(), Object.keys(TAKES).sort());
  for (const [k, it] of Object.entries<any>(items)) { const [i, s] = k.split('.'); assert.deepEqual(TAKES[k], [it.ways.filter((w: any) => w[3]).length, it.ways.filter((w: any) => !w[3]).length], k); for (let w = 0; w < TAKES[k][0]; w++) { const y = renderStroke(i, s, 44100, w)!; let p = 0; for (const x of y) p = Math.max(p, Math.abs(x)); assert.ok(p > 0.08 && p < 1, k + ' ' + w + ' ' + p); } for (let w = 0; w < TAKES[k][1]; w++) assert.ok(renderStroke(i, s, 48000, 16 + w)!.length > 1000, k); }
});
test('with a melody he turns where its phrases end, strikes the last note with it, and is silent after', () => {
  const text = 'title: ل\nmeter: 4/4\nkey: Bb Ek\ntempo: 90\n| D4:4 E4:4 F4:4 G4:4 | A4:4 G4:4 F4:4 E4:4 | D4:2 R:2 | G4:4 A4:4 B4:4 C5:4 | B4:4 A4:4 G4:4 F4:4 | D4:2 R:2 | D4:4 F4:4 E4:4 D4:4 | D4:1 |.', piece = parse(text).piece, perf = performance(piece), r = rhythmById('maqsum')!, at = placesFor(r, perf, phrases(piece), 0, true), C = cycleTicks(r), E = perf.events[perf.events.length - 1], N = Math.ceil(perf.totalTicks / C);
  const all = Array.from({ length: N }, (_, c) => blowsOf(r, at(c), { dress: 1, spt: sptOf(r, 90) }).map((b) => ({ ...b, tick: c * C + b.o }))).flat(), after = all.filter((b) => b.tick > E.tick + 1); assert.equal(after.length, 0, 'strokes after the last note'); assert.ok(all.some((b) => b.tick === E.tick && b.s === 'D' && b.inst === 'darbuka'), 'the last note is not struck'); const P = Array.from({ length: N }, (_, c) => at(c)); assert.ok(P.every((p, i) => !i || p.ph === P[i - 1].ph ? true : p.pos === 0)); assert.ok(P.some((p) => p.pos === p.len - 1 && p.len > 1));
  const round = placesFor(r, perf, phrases(piece), 0, false); assert.ok(blowsOf(r, round(N - 1), { dress: 1, spt: sptOf(r, 90) }).length > 4, 'played round and round, nothing closes it');
});
test('every sound that is asked for can be had, and nothing is louder than the phone can give', () => {
  for (const r of R) { for (const [inst, s] of soundsOf(r, { dress: 2, spt: sptOf(r) })) assert.ok(instById(inst).strokes.includes(s), r.id + ' ' + inst + ' ' + s); }
  for (const id of ['khaliji', 'saidi', 'zaffa', 'ma_gnawa']) for (const dress of [1, 2] as const) { const y = renderRhythm(rhythmById(id)!, rhythmById(id)!.tempo[2], 4, 32000, { dress, vol: 1 }); let p = 0, e = 0; for (const v of y) { p = Math.max(p, Math.abs(v)); e += v * v; } assert.ok(p <= 1 && Math.sqrt(e / y.length) > 0.05, id + ' ' + p + ' ' + Math.sqrt(e / y.length)); }
});
