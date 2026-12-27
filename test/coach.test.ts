/* The coach is tried on players whose faults are known. */
import './bank.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type KindId, adviceOf, change, daysOf, enterAt, kindsOf, maqamsOf, ofEar, profileOf, spanOf, wayOf, wordOf } from '../engine/coach.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { type Piece, parse, performance as perform, toText } from '../engine/score.ts';
import { type SimOpt, simulate } from './simulate.ts';
import { assess } from '../engine/assess.ts';
import { DAY, type TakeRec, compact, partsOf } from '../engine/progress.ts';
import { findings } from '../engine/errors.ts';
import { markOf } from '../engine/levels.ts';
import { recurring } from '../engine/mastery.ts';
import { drillOf, unitById } from '../engine/course.ts';
import { maqamInfo } from '../engine/maqam.ts';
import type { Result } from '../engine/quiz.ts';

const C = coursesOf(TUNINGS[0], 440), OPEN = C.map((c) => 6900 + 1200 * Math.log2(c.freq / 440)), D4 = { step: 'D' as const, acc: 0 as const, oct: 4 }, NOW = Date.UTC(2026, 11, 27, 12);
const PIECE: Piece = parse('title: مشية\nmaqam: نهاوند\nmeter: 4/4\nkey: Bb\ntempo: 84\n| D4:4 E4 F4 G4 | A4:8 G4 F4 E4 D4:4 A4 | Bb4:4 A4 G4 F4 | G4:8 F4 E4 F4 G4:4 D5 | C5:4 Bb4 A4 G4 | A4:8 A4 G4 G4 F4:4 D4 | F4:8 A4 G4 Bb4 A4:4 D4 | E4:4 A4 F4 D5 | A4:8 F4 G4 E4 F4 D4 E4:4 | F4:8 G4 A4 Bb4 A4 G4 F4 E4 | D4:4 D5 A4 F4 | E4:8 F4 G4 E4 D4:2 |').piece;
let k = 0; export async function filmOf(o: Partial<SimOpt>, x: { ts?: number; pid?: string; piece?: Piece; bpm?: number } = {}): Promise<TakeRec> {
  const p = x.piece || PIECE, perf = perform(p), bpm = x.bpm || p.bpm, s = simulate(perf, { bpm, seed: 11 + k, vary: 0.12, jitter: 0.018, detune: 8, click: true, ...o }), r = await assess(s.y, s.fs, perf, { bpm, meter: p.meter, open: OPEN }), c = compact(r), t: any = { id: 't' + ++k, ts: x.ts ?? NOW, pid: x.pid || 'p', title: p.title, text: toText(p), bpm: r.bpm, bpmGiven: bpm, plan: { mode: 'full' }, sm: r.sum, sk: partsOf(r.sum), n: c.n, heard: c.heard, ho: c.ho, ex: r.extras, tp: r.tempo, q: r.quality, fd: findings(r, C), clicksFound: r.clicksFound, tuning: r.tuningOffset, duration: s.y.length / s.fs, drill: null, vid: null, v: 4 }; t.mk = markOf(t, { courses: C }); return t;
}
const FAULT: Record<KindId, Partial<SimOpt>> = { pitch: { places: { 400: 34, 500: 33, 900: -34, 1000: -36 } }, time: { jitter: 0.075 }, move: { late: 0.115 }, stroke: { missP: 0.14, graze: 0.12 } };
const FILMS: Partial<Record<KindId | 'good' | 'cut' | 'poor', TakeRec>> = {}; const get = async (id: keyof typeof FILMS): Promise<TakeRec> => (FILMS[id] ??= await filmOf(id === 'good' ? {} : id === 'cut' ? { hold: 0.6 } : id === 'poor' ? { jitter: 0.06, detune: 26, wrongP: 0.05, missP: 0.05, uneven: 6 } : FAULT[id]));

test('a mistake of the note, of the time, of the move and of the stroke are told apart', async () => {
  const good = kindsOf([await get('good')], C)!; assert.ok(good.L.every((x) => x.n <= 1), JSON.stringify(good.L.map((x) => [x.id, x.n, x.say])));
  for (const id of ['pitch', 'time', 'move', 'stroke'] as KindId[]) { const K = kindsOf([await get(id)], C)!, all = K.L.reduce((s, x) => s + x.n, 0), x = K.L.find((q) => q.id === id)!; assert.ok(x.n >= 5 && x.n >= 0.6 * all, `${id}: ${JSON.stringify(K.L.map((q) => [q.id, q.n, q.say]))}`); assert.ok(x.say.length > 12 && x.bars.length); }
  const say = async (id: KindId) => kindsOf([await get(id)], C)!.L.find((q) => q.id === id)!.say; assert.match(await say('pitch'), /«(مي|فا)» أعلى من موضعها بنحو (2[6-9]|3\d|4[0-3]) سنتاً|«(لا|سي بيمول)» أخفض من موضعها بنحو (2[6-9]|3\d|4[0-3]) سنتاً/); assert.match(await say('move'), /تصل متأخرة بنحو (7\d|8\d|9\d|1[0-4]\d) جزءاً/); assert.match(await say('stroke'), /لم تُسمع/);
  const cut = kindsOf([await get('cut')], C)!, m = cut.L.find((q) => q.id === 'move')!; assert.ok(m.n >= 10); assert.match(m.say, /تنقطع الأولى قبل الثانية/); assert.ok(cut.L.filter((q) => q.id !== 'move').every((q) => q.n <= 2));
});
test('the profile names the side that is weak, and sends to the field that trains it', async () => {
  const want: [KindId, string, string[]][] = [['pitch', 'maqam', ['maqam']], ['time', 'time', ['exact']], ['move', 'moves', ['steps']], ['stroke', 'stroke', ['pick', 'maqam']]]; for (const [id, skill, fields] of want) { const t = await get(id), p = profileOf({ takes: [t], now: NOW }), s = p.skills.find((x) => x.id === skill)!, best = Math.max(...p.skills.filter((x) => x.v != null).map((x) => x.v!)); assert.ok(s.v! < 80, `${id}: ${p.skills.map((x) => x.id + ' ' + x.v)}`); assert.ok(p.weak.slice(0, 2).some((x) => x.id === skill || (id === 'pitch' && x.id === 'notes') || id === 'stroke'), id + ': ' + p.weak.map((x) => x.id)); assert.ok(best > s.v!); assert.ok(!p.strong.some((x) => x.id === skill)); const A = adviceOf(p, kindsOf([t], C), [], []); assert.ok(fields.includes(A[0].field) || fields.includes(A[1].field), id + ': ' + A.map((a) => a.field + ' ' + a.why)); assert.match(A[0].why, /\d/); }
});
test('nobody is praised for what he has not shown', async () => {
  const p = profileOf({ takes: [await get('poor')], now: NOW }); assert.ok(p.strong.length === 0, p.skills.map((s) => s.id + ' ' + s.v).join() + ' | ' + JSON.stringify((await get('poor')).mk!.c)); assert.ok(p.tech.v! < 78 && p.music.v! < 78, `${p.tech.v} ${p.music.v}`); assert.doesNotMatch(p.tech.word + p.music.word, /جيد|متقن/); assert.ok(p.weak.length >= 3); const g = profileOf({ takes: [await get('good')], now: NOW }); assert.ok(g.strong.length >= 3 && g.tech.v! >= 88 && g.music.v! >= 85, `${g.tech.v} ${g.music.v} ${g.skills.map((s) => s.id + ' ' + s.v)}`); assert.equal(g.weak.filter((s) => s.id !== 'voice').length, 0, g.weak.map((s) => s.id + s.v).join());
  assert.equal(wordOf(79), 'مقبول'); assert.equal(wordOf(64), 'يحتاج إلى عمل'); assert.equal(wordOf(44), 'ضعيف'); const none = profileOf({ takes: [], now: NOW }); assert.equal(none.from, 'none'); assert.equal(none.tech.v, null); assert.equal(none.strong.length + none.weak.length, 0); assert.equal(adviceOf(none, null, [], [])[0].field, 'pick');
});
test('better, worse, the same, or too little to say', () => {
  const S = (v: number[], pid: (i: number) => string = () => 'a', load?: (i: number) => number) => v.map((x, i) => ({ ts: i * DAY, v: x, pid: pid(i), load: load?.(i) })); assert.equal(change(S([60, 70, 80])).state, 'few'); assert.equal(change(S([])).state, 'few'); const up = change(S([60, 62, 61, 70, 73, 72])); assert.equal(up.state, 'up'); assert.ok(up.d! >= 9 && up.d! <= 12 && up.same); assert.equal(change(S([80, 82, 81, 70, 71, 69])).state, 'down'); assert.equal(change(S([70, 74, 69, 73, 70, 74])).state, 'flat'); assert.equal(change(S([50, 90, 45, 88, 60, 92, 48, 95])).state, 'flat', 'scatter is not progress');
  const harder = change(S([88, 90, 89, 70, 72, 71], (i) => (i < 3 ? 'a' : 'b'), (i) => (i < 3 ? 20 : 45))); assert.equal(harder.state, 'flat', 'a harder piece is not a step back'); assert.ok(harder.other); assert.equal(change(S([70, 72, 71, 80, 82, 83], (i) => (i < 3 ? 'a' : 'b'), (i) => (i < 3 ? 20 : 45))).state, 'up'); assert.equal(change(S([88, 90, 89, 70, 72, 71], (i) => (i < 3 ? 'a' : 'b'), (i) => (i < 3 ? 40 : 20))).state, 'down');
  const mixed = change([['a', 60], ['b', 80], ['a', 62], ['b', 79], ['a', 70], ['b', 88], ['a', 72], ['b', 90]].map(([pid, v], i) => ({ ts: i, pid: String(pid), v: +v }))); assert.equal(mixed.state, 'up'); assert.ok(mixed.same && mixed.d! >= 8);
});
test('takes that were measured in another way are not held against the new ones', async () => {
  const a = await get('good'), mk = (id: string, ts: number, v: number, m: number) => ({ ...a, id, ts, v, mk: { ...a.mk!, c: { ...a.mk!.c, moves: m, clean: m } } }), old = [1, 2, 3, 4].map((i) => mk('o' + i, NOW - (20 - i) * DAY, 3, 97)), fresh = [1, 2].map((i) => mk('n' + i, NOW - (4 - i) * DAY, 4, 80)), p = profileOf({ takes: [...old, ...fresh], now: NOW }), s = p.skills.find((x) => x.id === 'moves')!; assert.equal(s.n, 2); assert.equal(s.ch.state, 'few', 'a finer measure looks like a step back'); assert.equal(p.skills.find((x) => x.id === 'notes')!.n, 6);
});
test('one begins where the films show that he stands, and goes on from what is done', async () => {
  assert.deepEqual([null, 60, 75, 85, 95].map(enterAt), [1, 1, 2, 3, 4]); const p = profileOf({ takes: [await get('good')], now: NOW }), w = wayOf('steps', p, [], []); assert.ok(w.enter >= 3); assert.equal(w.units[0].state, 'skip'); assert.ok(w.next!.lvl >= 3); const d = drillOf(unitById('steps3')!, { courses: C, maqam: maqamInfo('nahawand')!, tonic: D4 })!, done = { ...d, status: 'done' as const, tries: [{ ts: NOW, bpm: d.target, value: 90, score: 90, pass: true }] }; assert.equal(wayOf('steps', p, [done], []).next!.id, 'steps4'); assert.equal(wayOf('steps', p, [done], []).done, 1);
  const none = profileOf({ takes: [], now: NOW }), E = (unit: string, pass: boolean, right = 9): Result => ({ ts: NOW, unit, kind: 'jins', n: 10, right, v: null, pass, miss: [] }); assert.equal(wayOf('ear', none, [], []).next!.id, 'ear1'); assert.equal(wayOf('ear', none, [], [E('ear1', true), E('ear2', false, 5)]).next!.id, 'ear2'); assert.equal(ofEar(E('ear4', false, 3)), 7); assert.equal(ofEar({ ...E('ear4', false, 2) }), 0, 'guessing is worth nothing');
});
test('what comes back again and again is found over several films, with its number', async () => {
  const T = [await get('pitch'), { ...(await get('pitch')), id: 'x2', ts: NOW - DAY, pid: 'q' }, { ...(await get('move')), id: 'x3', ts: NOW - 2 * DAY }], R = recurring(T); assert.ok(R.some((r) => r.kind === 'pitch' && r.n === 2 && r.pieces.length === 2), R.map((r) => r.ar + r.n).join()); const K = kindsOf(T, C)!; assert.equal(K.films, 3); assert.equal(K.L.slice().sort((a, b) => b.n - a.n)[0].id, 'pitch');
});
test('days, weeks and maqamat are counted from what was done', async () => {
  const t = await get('good'), S = [0, 0, 1, 3, 9].map((d, i) => ({ id: 's' + i, ts: NOW - d * DAY, sec: 600, kind: 'play' as const, label: 'x' })), D = drillOf(unitById('maqam1')!, { courses: C, maqam: maqamInfo('rast')! })!, o = { sessions: S, takes: [t, { ...t, id: 'z', ts: NOW - 8 * DAY }], drills: [{ ...D, status: 'done' as const, tries: [{ ts: NOW - DAY, bpm: 66, value: 90, score: 90, pass: true }] }], ear: [] }, w = spanOf(o, NOW - 7 * DAY, NOW + 1); assert.deepEqual([w.sec, w.days, w.films, w.exercises], [2400, 3, 1, 1]); assert.ok(w.notes! > 90 && w.time! > 85); const L = daysOf(S, 7, NOW); assert.equal(L.length, 7); assert.equal(L[6].sec, 1200); assert.equal(L[5].sec, 600); assert.equal(L[4].sec, 0);
  const M = maqamsOf([t], o.drills); assert.deepEqual(M.map((m) => m.id).sort(), ['nahawand', 'rast']); assert.equal(M.find((m) => m.id === 'rast')!.units, 1); assert.equal(M.find((m) => m.id === 'rast')!.score, null); assert.ok(M.find((m) => m.id === 'nahawand')!.score! > 88);
});
