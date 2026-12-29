import { test } from 'node:test'; import assert from 'node:assert/strict';
import { type Mark, LOSS, MARK_V, NEEDS, TRIAL, climb, day, filmsOf, loadOf, outOf, showsOf } from '../engine/levels.ts';
import { BORDERS } from '../engine/look.ts';
import { rng } from '../engine/percussion.ts';

const DAY = 86400000, T0 = Date.parse('2026-12-01T10:00:00Z'); let id = 0;
/** A film of the third day, total 80, in a piece of difficulty 40... with the times at which its notes were heard. */
const film = (day: number, total: number, load = 40, o: any = {}) => { id++; return { t: { id: 'f' + id, ts: T0 + day * DAY + id * 1000, pid: o.pid || 'a', title: 'a', duration: o.sec ?? 60 + id * 1.7, vid: o.vid || null, plan: { mode: o.mode || 'full' }, drill: o.drill || null, n: [[0, 0, 0, 0, 0, 0, 0, 0, 0, 1 + id * 0.31, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 50 + id * 0.77, 0]] } as any, m: { v: MARK_V, total, cover: o.cover ?? 97, n: 60, enough: o.enough ?? true, c: { notes: total, time: total, moves: o.low ?? total, clean: total }, hard: load, load, ear: { courses: [] } } as Mark }; };
const run = (L: ReturnType<typeof film>[], from: any = 1) => climb(filmsOf(L.map((x) => x.t), (t) => L.find((x) => x.t === t)!.m), from);

test('a level needs a total, a piece hard enough, and no weighty criterion far behind', () => {
  assert.equal(showsOf(100, 0, 100), 1); assert.equal(showsOf(100, BORDERS[1], 100), 2); assert.equal(showsOf(78, BORDERS[2], 78), 3); assert.equal(showsOf(77, BORDERS[2], 77), 2); assert.equal(showsOf(95, BORDERS[4], 95), 5); assert.equal(showsOf(95, BORDERS[4], 70), 4, 'an expert has no weak foundation'); assert.equal(showsOf(60, 90, 60), 1);
  for (let i = 1; i < NEEDS.length; i++) assert.ok(NEEDS[i].total > NEEDS[i - 1].total && NEEDS[i].hard > NEEDS[i - 1].hard && NEEDS[i].floor > NEEDS[i - 1].floor && NEEDS[i].n >= 3 && NEEDS[i].days >= 2); assert.equal(loadOf(40, 1), 40); assert.ok(loadOf(40, 0.5) < 31, 'at half the tempo a middling piece is an easy one');
});
test('one good film, or the same film evaluated again and again, raises nothing', () => {
  const one = run([film(0, 99, 80)]); assert.equal(one.rank, 1); assert.equal(one.path[0].shows, 5); assert.equal(one.path[0].moved, 0); assert.ok(one.next!.miss.join().includes('فيديوان آخران'));
  const a = film(0, 99, 80, { sec: 60 }), again = [1, 2, 3, 4].map((d) => { const x = film(d, 99, 80, { sec: 60.02 }); x.t.n = a.t.n; return x; }), c = run([a, ...again]); assert.equal(c.n, 1, 'one film, one piece of evidence'); assert.equal(c.rank, 1);
  const v = [0, 1, 2, 3].map((d) => film(d, 99, 80, { vid: 'same' })); assert.equal(run(v).n, 1); assert.equal(run(v).path[0].ts, v[0].t.ts, 'it keeps its first day');
});
test('several films on one day are not enough, on two days they are, and one film never moves more than one step', () => {
  const day = [film(0, 90), film(0, 91), film(0, 92), film(0, 90)]; assert.equal(run(day).rank, 1); const c = run([...day, film(1, 88)]); assert.equal(c.rank, 2); assert.equal(c.path[4].moved, 1); assert.ok(c.proven); assert.equal(run([...day, film(1, 88), film(1, 88)]).rank, 3); assert.ok(c.by.length >= 3, 'the films it rests on are named');
  const hard = Array.from({ length: 12 }, (_, i) => film(i, 97, 80, { pid: 'abc'[i % 3] })), h = run(hard); assert.equal(h.rank, 5); h.path.reduce((a, b) => { assert.ok(Math.abs(b.rank - a.rank) <= 1); return b; }); assert.equal(run(Array.from({ length: 12 }, (_, i) => film(i, 97, 80))).rank, 3, 'the two highest need more than one piece');
});
test('an evening that goes past midnight is one day', () => {
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime(); assert.equal(day(at(1, 22, 30)), day(at(2, 1, 10))); assert.equal(day(at(2, 4, 1)), day(at(2, 23, 59))); assert.notEqual(day(at(1, 22, 30)), day(at(2, 9)));
  const L = [film(0, 90), film(0, 91), film(0, 92)], put = (...T: number[]) => { T.forEach((t, i) => { L[i].t.ts = t; }); return run(L).rank; }; assert.equal(put(at(1, 22, 30), at(1, 23, 50), at(2, 0, 40)), 1, 'one evening raised the level'); assert.equal(put(at(1, 22, 30), at(1, 23, 50), at(2, 10)), 2);
});
test('one bad film takes nothing away, and neither does a piece that is too hard', () => {
  const up = [film(0, 85), film(1, 86), film(2, 84), film(3, 85)]; assert.equal(run(up).rank, 3); assert.equal(run([...up, film(4, 40)]).rank, 3); assert.equal(run([...up, film(4, 40), film(5, 45), film(6, 50)]).rank, 3); assert.equal(run([...up, film(4, 40), film(5, 45), film(6, 50), film(7, 48)]).rank, 2, 'four on several days do'); assert.equal(run([...up, ...[4, 5, 6, 7, 8].map((d) => film(d, 35, 70))]).rank, 3); assert.equal(run([...up, film(4, 40), film(4, 45), film(4, 50), film(4, 48)]).rank, 3, 'a single bad day does not');
  assert.equal(run([...up, film(4, 40), film(5, 45)]).risk, 2); assert.ok(LOSS.n > LOSS.of / 2);
});
test('what the player said of himself stands at first, and then only what the films showed', () => {
  const d = (n: number, load = 20) => run(Array.from({ length: n }, (_, i) => film(i, 88, load)), 3); assert.equal(d(0).rank, 3); assert.equal(d(0).proven, false); assert.equal(d(TRIAL - 1).rank, 3); assert.equal(d(TRIAL - 1).proven, false); const c = d(TRIAL); assert.equal(c.rank, 2); assert.equal(c.proven, true); assert.equal(d(12).rank, 2, 'and there it stays'); assert.equal(d(3, 40).proven, true); assert.equal(d(3, 40).rank, 3); assert.ok(c.next!.miss[0].includes('متوسطة'));
});
test('drills, passages, short films and films in which too little was measured do not count, and each says why', () => {
  const L = [film(0, 95, 40, { drill: 'd' }), film(1, 95, 40, { mode: 'range' }), film(2, 95, 40, { enough: false, cover: 41 }), film(3, 95)]; assert.equal(run(L).n, 1); assert.deepEqual(L.map((x) => !!outOf(x.t, x.m)), [true, true, true, false]); assert.ok(outOf(L[2].t, L[2].m).includes('41%')); assert.ok(outOf(L[3].t, null));
});
test('the level does not flicker: a player on the border of a level moves seldom, and the order in which films are given changes nothing', () => {
  const r = rng(77); let most = 0, total = 0; for (let k = 0; k < 200; k++) { const L = Array.from({ length: 60 }, (_, i) => film(i, Math.round(78 + (r() + r() + r() - 1.5) * 10), 40)), c = run(L), moves = c.path.map((s, i) => (s.moved ? i : -1)).filter((i) => i >= 0); most = Math.max(most, moves.length); total += moves.length; for (let i = 1; i < moves.length; i++) assert.ok(moves[i] - moves[i - 1] >= 1); if (k < 5) { const mixed = L.map((x) => ({ x, q: r() })).sort((a, b) => a.q - b.q).map((q) => q.x); assert.deepEqual(run(mixed).path.map((s) => s.rank), c.path.map((s) => s.rank)); } } assert.ok(most <= 4, 'at most ' + most + ' moves in sixty films'); assert.ok(total / 200 < 2.6, 'on average ' + total / 200);
});
