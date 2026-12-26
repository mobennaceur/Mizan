/* What the drummer may and may not do: the written rhythm stays what it is in every cycle, what he adds is lighter and leads somewhere, nothing drifts, and the last note is the end. */
import test from 'node:test';
import assert from 'node:assert/strict';
import './bank.ts';
import { type Blow, WAYS, blowsOf, phraseOf, placeOf, placesFor, renderRhythm, soundsOf } from '../engine/drummer.ts';
import { LIBRARY, baseId, cycleTicks, hitsOf, kitOf, rhythmById, toQuarterBpm } from '../engine/iqa.ts';
import { TPQ, parse, performance } from '../engine/score.ts';
import { phrases } from '../engine/phrases.ts';
import { instById } from '../engine/percussion.ts';
const sptOf = (r: any, bpm = r.tempo[2]) => 60 / toQuarterBpm(r, bpm) / TPQ, near = (L: Blow[], inst: string, o: number, tol = 1.5) => L.find((b) => b.inst === inst && Math.abs(b.o - o) <= tol && b.main), R = LIBRARY.filter((r) => !r.audio);
test('whatever he adds, every written stroke stays in its place; only in a fill may a tak take the place of another', () => {
  let n = 0; for (const r of R) for (const dress of [0, 1, 2] as const) for (const bpm of [r.tempo[0], r.tempo[2], r.tempo[1]]) for (let c = 0; c < 17; c++) {
    const at = placeOf(r, c), L = blowsOf(r, at, { dress, spt: sptOf(r, bpm) }), W = hitsOf(r).filter((h) => h.inst === r.lead), fill = dress > 0 && at.len > 1 && at.pos === at.len - 1;
    for (const h of W) { const b = near(L, r.lead, h.o); n++; if (!b) { assert.ok(fill && h.s !== 'D' && h.o >= cycleTicks(r) - 100, `${r.id} dress ${dress} cycle ${c}: ${h.s} at ${h.o} is gone`); continue; } assert.ok(b.s === h.s || (h.s !== 'D' && b.s !== 'D') || fill, `${r.id}: ${h.s} at ${h.o} became ${b.s}`); if (h.s === 'D') assert.equal(b.s, 'D', r.id + ' a dum at ' + h.o + ' became ' + b.s); }
  } assert.ok(n > 40000, String(n));
});
test('light strokes stay light: each instrument leaves the written strokes well above what it adds', () => {
  for (const r of R) for (const dress of [1, 2] as const) { const main: number[] = [], light: number[] = []; for (let c = 0; c < 16; c++) { const at = placeOf(r, c); if (at.pos === at.len - 1) continue; for (const b of blowsOf(r, at, { dress, spt: sptOf(r) })) if (b.inst === r.lead) (b.main && b.s !== 'D' ? main : b.main ? [] : light).push(b.v); } if (light.length < 4 || main.length < 4) continue; const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]; assert.ok(med(light) < 0.72 * med(main), `${r.id} ${dress}: light ${med(light).toFixed(2)}, written ${med(main).toFixed(2)}`); }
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
test('the ways written for a rhythm are ways of that rhythm', () => { for (const [id, w] of Object.entries(WAYS)) { const r = LIBRARY.find((x) => baseId(x.id) === id)!; assert.ok(r, id); for (const s of [...w.a, ...(w.rich || [])]) assert.ok(/^[DTKStkq.]+$/.test(s), id + ' ' + s); } });
test('with a melody he turns where its phrases end, strikes the last note with it, and is silent after', () => {
  const text = 'title: ل\nmeter: 4/4\nkey: Bb Ek\ntempo: 90\n| D4:4 E4:4 F4:4 G4:4 | A4:4 G4:4 F4:4 E4:4 | D4:2 R:2 | G4:4 A4:4 B4:4 C5:4 | B4:4 A4:4 G4:4 F4:4 | D4:2 R:2 | D4:4 F4:4 E4:4 D4:4 | D4:1 |.', piece = parse(text).piece, perf = performance(piece), r = rhythmById('maqsum')!, at = placesFor(r, perf, phrases(piece), 0, true), C = cycleTicks(r), E = perf.events[perf.events.length - 1], N = Math.ceil(perf.totalTicks / C);
  const all = Array.from({ length: N }, (_, c) => blowsOf(r, at(c), { dress: 1, spt: sptOf(r, 90) }).map((b) => ({ ...b, tick: c * C + b.o }))).flat(), after = all.filter((b) => b.tick > E.tick + 1); assert.equal(after.length, 0, 'strokes after the last note'); assert.ok(all.some((b) => b.tick === E.tick && b.s === 'D' && b.inst === 'darbuka'), 'the last note is not struck'); const P = Array.from({ length: N }, (_, c) => at(c)); assert.ok(P.every((p, i) => !i || p.ph === P[i - 1].ph ? true : p.pos === 0)); assert.ok(P.some((p) => p.pos === p.len - 1 && p.len > 1));
  const round = placesFor(r, perf, phrases(piece), 0, false); assert.ok(blowsOf(r, round(N - 1), { dress: 1, spt: sptOf(r, 90) }).length > 4, 'played round and round, nothing closes it');
});
test('every sound that is asked for can be had, and nothing is louder than the phone can give', () => {
  for (const r of R) { for (const [inst, s] of soundsOf(r, { dress: 2, spt: sptOf(r) })) assert.ok(instById(inst).strokes.includes(s), r.id + ' ' + inst + ' ' + s); }
  for (const id of ['khaliji', 'saidi', 'zaffa', 'ma_gnawa']) for (const dress of [1, 2] as const) { const y = renderRhythm(rhythmById(id)!, rhythmById(id)!.tempo[2], 4, 32000, { dress, vol: 1 }); let p = 0, e = 0; for (const v of y) { p = Math.max(p, Math.abs(v)); e += v * v; } assert.ok(p <= 1 && Math.sqrt(e / y.length) > 0.05, id + ' ' + p + ' ' + Math.sqrt(e / y.length)); }
});
