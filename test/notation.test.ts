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

test('groups are put together and taken apart by hand', async () => {
  const { gather, parse, toText } = await import('../engine/score.ts'); const read = (t: string) => parse('title: t\nmeter: 4/4\nkey:\ntempo: 80\n| ' + t + ' |').piece, back = (p: ReturnType<typeof read>) => toText(p).split('\n').find((l) => l.startsWith('|'))!;
  const p = read('C4:16 D4:16 E4:16 F4:16 G4:16 A4:4 B4:4 C5:4'), N = p.measures[0].notes; assert.equal(gather(N, 0, 5, 1), true); assert.deepEqual(N.slice(0, 5).map((n) => [n.tup?.n, n.tup?.m, n.tup?.pos]), [0, 1, 2, 3, 4].map((i) => [5, 4, i])); assert.equal(N.slice(0, 5).reduce((s, n) => s + n.ticks, 0), 48); assert.match(back(p), /\(5 C4:16/); assert.equal(parse(toText(p)).piece.measures[0].warn, null);
  assert.equal(gather(N, 2, 0, 2), true); assert.ok(N.every((n) => !n.tup)); assert.equal(N[0].ticks, 12);
  // a triplet of a quarter and an eighth; too few notes; a group in the way
  const q = read('C4:4 D4:8 E4:4 F4:4 G4:4').measures[0].notes; assert.equal(gather(q, 0, 3, 1), true); assert.deepEqual(q.map((n) => !!n.tup), [true, true, false, false, false]); assert.equal(q[0].ticks + q[1].ticks, 48);
  const few = read('C4:2 D4:8 E4:8 F4:4').measures[0].notes; assert.equal(gather(few, 1, 5, 1), false); assert.ok(few.every((n) => !n.tup)); const two = read('(3 C4:8 D4:8 E4:8 F4:8 G4:8 A4:2').measures[0].notes; assert.equal(gather(two, 3, 5, 9), false); assert.equal(two[0].tup?.pos, 0);
});
