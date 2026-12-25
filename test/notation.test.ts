import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, toText, performance, spell, writtenCents, barTicksOf } from '../engine/score.ts';

test('notation round-trips, with meter and tempo changes, ties, triplets, rests and repeats', () => {
  const src = 'title: x\nmeter: 10/8\nkey: Bb Ek\ntempo: 96\nform: 1-2 1-2 3\n|: D4:4.;d Ek4:8;u F4:4 r:4 G4:4 | A4:2~ A4:8 G4:8 F4:4 r:4 :| [3/4] [t=132] (3 C4:8 D4:8 Ek4:8 F4:4 G4+:4 {Fine} |.';
  const a = parse(src); assert.deepEqual(a.warnings, []);
  assert.deepEqual(a.piece.measures[2].meter, [3, 4]); assert.equal(a.piece.measures[2].bpm, 132);
  const b = parse(toText(a.piece)); assert.deepEqual(b.warnings, []); assert.deepEqual(b.errors, []);
  const strip = (p: any) => JSON.stringify(p.measures.map((m: any) => ({ ...m, notes: m.notes.map((n: any) => ({ ...n, tup: n.tup ? n.tup.pos : null })) })));
  assert.equal(strip(b.piece), strip(a.piece)); assert.deepEqual(b.piece.formSegs, a.piece.formSegs);
  const perf = performance(a.piece); assert.equal(perf.bars, 5);
  assert.equal(perf.totalTicks, 4 * barTicksOf([10, 8]) + barTicksOf([3, 4]));
  assert.equal(perf.events.filter((e) => e.cont.length).length, 2);
});
test('sounding pitches are spelled to the nearest quarter tone', () => {
  const c = writtenCents({ step: 'E', acc: -1, oct: 4 });
  const s = spell(c + 12, { E: -1 }); assert.equal(s.step + s.acc, 'E-1'); assert.ok(Math.abs(s.off - 12) < 1e-9);
});
