/* Every unit of the curriculum is filmed twice: by a player who does it well, and by one who has just the fault that the unit is made for. The first must pass, the second must not, and what he is told must be about that fault. */
import './bank.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNITS, drillOf, unitById } from '../engine/course.ts';
import { maqamInfo } from '../engine/maqam.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { parse, performance as perform } from '../engine/score.ts';
import { type SimOpt, simulate } from './simulate.ts';
import { type Assessment, assess } from '../engine/assess.ts';
import { type TakeRec, compact, partsOf } from '../engine/progress.ts';
import { findings } from '../engine/errors.ts';
import { gradeOf } from '../engine/criteria.ts';
import { type Drill, judge } from '../engine/drills.ts';

const C = coursesOf(TUNINGS[0], 440), OPEN = C.map((c) => 6900 + 1200 * Math.log2(c.freq / 440)), D4 = { step: 'D' as const, acc: 0 as const, oct: 4 };
export const unitOf = (id: string, maqam = 'nahawand', tonic: any = D4): Drill => drillOf(unitById(id)!, { courses: C, maqam: maqamInfo(maqam)!, tonic })!;
let k = 0;
export async function film(d: Drill, o: Partial<SimOpt>, seed = 7): Promise<{ r: Assessment; t: TakeRec; v: ReturnType<typeof judge> }> {
  const p = parse(d.text).piece, perf = perform(p, { mode: 'full', strict: true }), s = simulate(perf, { bpm: d.target, seed, click: d.beside === 'beat', ...o }), r = await assess(s.y, s.fs, perf, { bpm: d.target, meter: p.meter, open: OPEN }), c = compact(r), t: any = { id: 'u' + ++k, ts: 1, pid: 'x', title: 'x', text: d.text, bpm: r.bpm, bpmGiven: d.target, plan: { mode: 'full', strict: true }, sm: r.sum, sk: partsOf(r.sum), n: c.n, heard: c.heard, ho: c.ho, ex: r.extras, tp: r.tempo, q: r.quality, fd: findings(r, C), clicksFound: r.clicksFound, tuning: r.tuningOffset, duration: s.y.length / s.fs, drill: d.id, v: 4 }; return { r, t, v: judge(d, r, d.target, gradeOf(t, { courses: C })) };
}
/** Fingers that are always beside their place; the open strings D, G and C cannot be. */
const PLACES = { 400: 34, 500: 32, 900: -33, 1000: -35, 100: -34, 600: 33, 800: 34, 1100: 32, 200: 0 }, GOOD: Partial<SimOpt> = { vary: 0.12, jitter: 0.02, detune: 9 };
const FAULT: Record<string, Partial<SimOpt>> = { near: { jitter: 0.045 }, place: { places: PLACES }, hold: { hold: 0.55 }, steady: { drift: 0.14 }, moves: { late: 0.1 }, clean: { graze: 0.22 }, pick: { uneven: 9 }, fingers: { jitter: 0.055 }, accent: { vary: 0.05 }, score: { jitter: 0.06, wrongP: 0.08 } };
const L = UNITS.filter((u) => u.goal && u.field !== 'music' && u.goal[0] !== 'alt'); // the direction of a stroke is seen in the picture, not heard

for (const f of [...new Set(L.map((u) => u.field))]) test('units that are played, ' + f + ': the good player passes, the one with the fault does not', async () => {
  for (const u of L.filter((x) => x.field === f)) { const d = unitOf(u.id), g = u.goal![0], good = await film(d, g === 'accent' ? { ...GOOD, accent: 6 } : GOOD), bad = await film(d, { ...GOOD, ...FAULT[g], ...(u.id === 'steps1' ? { hold: 0.6 } : {}) }); assert.ok(good.v.ok, `${u.id}: a good player is refused: ${good.v.value} of ${d.goal.min}. ${good.v.text}`); assert.ok(!bad.v.ok, `${u.id}: the fault passes: ${bad.v.value} of ${d.goal.min}`); assert.ok(bad.v.next <= d.target, u.id); assert.doesNotMatch(bad.v.text, /أتقنت|نجح|نظيف/, u.id); }
});
test('where every finger stands is judged from the open strings: a whole oud that is tuned high is no fault, fingers that stand high are', async () => {
  const d = unitOf('maqam3'), whole = await film(d, { ...GOOD, tuning: 22 }); assert.ok(whole.v.ok, 'a high oud is blamed: ' + whole.v.value); assert.ok(Math.abs(whole.r.tuningOffset - 22) < 8, String(whole.r.tuningOffset));
  const high = { 400: 32, 500: 32, 900: 32, 1000: 32, 100: 32 }, fingers = await film(d, { ...GOOD, places: high }); assert.ok(Math.abs(fingers.r.tuningOffset) < 8, 'the fingers are taken for the tuning: ' + fingers.r.tuningOffset); assert.ok(!fingers.v.ok); assert.ok(fingers.t.fd!.filter((x) => x.kind === 'high').length >= 3, fingers.t.fd!.map((x) => x.title).join(' | '));
  const string = await film(unitOf('steps3'), { ...GOOD, places: { 700: -30 } }); assert.ok(string.t.fd!.some((x) => x.kind === 'string' && /صول/.test(x.title)), string.t.fd!.map((x) => x.title).join(' | ')); assert.ok(!string.t.fd!.some((x) => ['high', 'low'].includes(x.kind)), 'one loose string is laid on the fingers');
});
test('a note that falls silent before its time is told from one that is held, and from a finger that lets the next note ring', async () => {
  const d = unitOf('steps2'), kept = await film(d, GOOD), cut = await film(d, { ...GOOD, hold: 0.6 }); assert.equal(kept.r.notes.filter((n) => n.cut).length, 0); const L2 = cut.r.notes.filter((n) => n.cut); assert.ok(L2.length >= 14, String(L2.length)); for (const n of L2) assert.ok(Math.abs(n.lead! / ((n.dur * 60000) / d.target / 48) - 0.4) < 0.09, `${n.name}: ${n.lead}`); assert.ok(cut.t.fd!.some((x) => x.kind === 'lift' && /^انقطعت/.test(x.title))); assert.ok(cut.t.n.some((x) => x[8] & 8));
});
