import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, UNITS, drillId, drillOf, hardnessOf, lay, musicOf, phrasesFrom, turnsOf, unitsOf, write } from '../engine/course.ts';
import { ROUNDS, askOf, lengthOf, mixedUp, sumUp } from '../engine/quiz.ts';
import { MAQAMS, degreesOn, jinsById, maqamInfo, tonicsFor } from '../engine/maqam.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { parse, performance as perform, writtenCents, pitchSettings } from '../engine/score.ts';
import { placeOf } from '../engine/errors.ts';
import { rhythmById, hitsOf } from '../engine/iqa.ts';
import { needsMore, record } from '../engine/drills.ts';
import { rng } from '../engine/percussion.ts';

const AR = coursesOf(TUNINGS[0], 440), played = UNITS.filter((u) => !u.quiz && u.field !== 'music'), D4 = { step: 'D' as const, acc: 0 as const, oct: 4 };

test('every field has its way from easy to hard, and every unit says what it is for, how it is worked at and when it is passed', () => {
  assert.equal(FIELDS.length, 10); for (const f of FIELDS) { const L = unitsOf(f.id); assert.ok(L.length >= 5, f.id); assert.equal(L[0].lvl, 1); assert.equal(L[L.length - 1].lvl, 5); L.forEach((u, i) => { if (i) assert.ok(u.lvl >= L[i - 1].lvl, u.id); assert.ok(u.aim.length > 10 && u.how.length >= 2 && (u.goal ? (u.goal[0] === 'accent' ? u.goal[1] >= 3 : u.goal[1] >= 78 && u.goal[1] <= 95) : u.quiz), u.id); assert.ok(!u.bpm || u.bpm[1] > u.bpm[0], u.id); }); }
  assert.equal(new Set(UNITS.map((u) => u.id)).size, UNITS.length); assert.equal(new Set(UNITS.map((u) => u.ar)).size, UNITS.length);
});
test('every unit can be written in every maqam: whole bars, notes of that maqam alone, and on the strings of the oud', () => {
  let n = 0; for (const T of TUNINGS) for (const m of MAQAMS) for (const u of played) {
    const C = coursesOf(T, 440), d = drillOf(u, { courses: C, maqam: m }); if (!d) { assert.ok(['modulate1', 'modulate4', 'modulate5'].includes(u.id) || (T.id === 'tn' && u.field === 'modulate'), u.id + ' is missing in ' + m.id + ' ' + T.id); continue; } n++; const p = parse(d.text).piece, f = perform(p, { mode: 'full', strict: true }); assert.ok(p.measures.every((b) => !b.warn), `${T.id} ${m.id} ${u.id}: a bar that is too short or too long`); assert.ok(f.events.length >= 16, u.id);
    if (T.id !== 'tn') for (const e of f.events) { const q = placeOf(e.cents, C); assert.ok(q && q.semis <= 9, `${T.id} ${m.id} ${u.id}: ${e.name} lies too far up`); }
    if (['maqam', 'steps', 'exact', 'speed', 'phrase'].includes(u.field) && u.id !== 'maqam4') { const t = lay(m, m.home, C).tonic, S = new Set([...degreesOn(m, 'up', t), ...degreesOn(m, 'down', t)].map((x) => ((x.q % 24) + 24) % 24)), ST: Record<string, number> = { C: 0, D: 4, E: 8, F: 10, G: 14, A: 18, B: 22 }; for (const e of f.events) assert.ok(S.has((((ST[e.step] + e.acc) % 24) + 24) % 24), `${m.id} ${u.id}: ${e.name} is not in the maqam`); }
  } assert.ok(n > 7000, String(n));
});
test('Nahawand on D, bar by bar: the scale that is written is D E F G A Bb C# D up and D C Bb A G F E D down', () => {
  const d = drillOf(UNITS.find((u) => u.id === 'maqam3')!, { courses: AR, maqam: maqamInfo('nahawand')!, tonic: D4 })!, E = perform(parse(d.text).piece, { mode: 'full', strict: true }).events.map((e) => e.name); assert.deepEqual(E.slice(0, 8), ['ري', 'مي', 'فا', 'صول', 'لا', 'سي بيمول', 'دو دييز', 'ري']); assert.deepEqual(E.slice(9, 17), ['ري', 'دو', 'سي بيمول', 'لا', 'صول', 'فا', 'مي', 'ري']); assert.match(d.title, /نهاوند على ري/); assert.equal(d.drone, 5000);
});
test('the units of a field grow harder at the tempo they aim at', () => {
  for (const [m, t] of [['nahawand', D4], ['rast', undefined], ['bayati', undefined], ['hijaz', undefined]] as const) for (const f of ['exact', 'maqam', 'steps', 'speed', 'phrase', 'modulate'] as const) { const H = unitsOf(f).flatMap((u) => { const d = drillOf(u, { courses: AR, maqam: maqamInfo(m)!, tonic: t }); return d ? [hardnessOf(d, { courses: AR })] : []; }); H.forEach((h, i) => { if (i) assert.ok(h >= Math.max(...H.slice(0, i)) - 5, `${m} ${f}: ${H}`); }); assert.ok(H[H.length - 1] >= H[0] + 4, `${m} ${f}: ${H}`); }
  // for the plectrum: strokes a second at the goal, and more of them on another string
  const rate = (id: string) => { const d = drillOf(UNITS.find((u) => u.id === id)!, { courses: AR, maqam: maqamInfo('rast')! })!, E = perform(parse(d.text).piece, { mode: 'full', strict: true }).events; return (E.filter((e, i) => i && e.tick - E[i - 1].tick <= Math.min(...E.map((x) => x.dur))).length && (d.target / 60) * (48 / Math.min(...E.map((x) => x.dur)))); }; assert.ok(rate('pick1') < rate('pick2') && rate('pick2') <= rate('pick3') + 0.3 && rate('pick3') < rate('pick5'));
});
test('the strokes of a rhythm are where the drum has them: low string for the dum, high string for the tak', () => {
  for (const id of ['maqsum', 'baladi', 'saidi', 'masmudi_kabir', 'malfuf', 'samai_thaqil', 'aqsaq', 'dawr_hindi', 'ayyub', 'jurjina']) { const r = rhythmById(id)!, d = drillOf(UNITS.find((u) => u.id === 'rhythm3')!, { courses: AR, maqam: maqamInfo('rast')!, rhythm: id })!, p = parse(d.text).piece, E = perform(p, { mode: 'full', strict: true }).events, H = hitsOf(r).filter((h) => h.inst === r.lead && 'DTKS'.includes(h.s)).sort((a, b) => a.o - b.o), C = r.base.length * r.slot; assert.equal(E.length, H.length * 4, id); E.forEach((e, i) => { const h = H[i % H.length]; assert.equal(e.tick, Math.floor(i / H.length) * C + h.o, id); assert.equal(e.cents < E.find((_, j) => H[j % H.length].s !== 'D')!.cents, h.s === 'D', id); }); assert.deepEqual(p.meter, r.meter); }
});
test('a turn to another maqam comes back, and its notes are those of the table', () => {
  const m = maqamInfo('nahawand')!, T = turnsOf(m, D4, { courses: AR, maqam: m }); assert.ok(T.length >= 3); const d = drillOf(UNITS.find((u) => u.id === 'modulate3')!, { courses: AR, maqam: m, tonic: D4 })!, E = perform(parse(d.text).piece, { mode: 'full', strict: true }).events, S = degreesOn(T[0].to, 'up', T[0].on).map((x) => writtenCents(x) + pitchSettings.transpose * 100); assert.deepEqual(E.slice(16, 24).map((e) => e.cents), S); assert.equal(E[E.length - 1].cents, 5000); assert.match(d.why, new RegExp('من نهاوند إلى ' + T[0].to.ar));
});
test('the same unit in the same maqam is the same exercise; one good film opens the next unit, the last one asks for two', () => {
  const x = { courses: AR, maqam: maqamInfo('nahawand')!, tonic: D4 }, u = UNITS.find((q) => q.id === 'maqam3')!, a = drillOf(u, x)!, b = drillOf(u, x)!; assert.equal(a.id, b.id); assert.notEqual(a.id, drillId(u, { ...x, tonic: { step: 'G', acc: 0, oct: 4 } })); assert.notEqual(a.id, drillId(u, { ...x, maqam: maqamInfo('rast')! }));
  const good = (d: typeof a, bpm: number) => record(d, { ok: true, pass: bpm >= d.target && needsMore(d) <= 1, value: 95, score: 95, text: '', next: Math.min(d.target, bpm + d.step), left: 0 }, bpm, Date.now()); assert.equal(needsMore(a), 1); assert.equal(good(a, a.target).status, 'done'); const z = drillOf(UNITS.find((q) => q.id === 'maqam5')!, x)!; assert.equal(needsMore(z), 2); assert.equal(needsMore(good(z, z.target)), 1);
});
test('the last field takes its phrases from the library, from the easiest to the hardest', () => {
  const easy = parse('title: س\nmeter: 4/4\ntempo: 80\n| D4:4 E4 F4 G4 | A4:2 A4 | G4:4 F4 E4 D4 | D4:1 |').piece, hard = parse('title: ص\nmeter: 4/4\ntempo: 100\n| D4:16 F4 A4 D5 A4 F4 D4 A3 D4 F4 A4 D5 C5 A4 F4 D4 | G4:16 B4 D5 G5 D5 B4 G4 D4 G4:4 D4 | D4:16 F4 A4 D5 A4 F4 D4 A3 D4:2 | D4:1 |').piece, L = [{ id: 'h', title: 'ص', piece: hard }, { id: 'e', title: 'س', piece: easy }], P = phrasesFrom(L, { courses: AR }); assert.ok(P.length >= 2); assert.ok(P[0].hard < P[P.length - 1].hard); const of = (k: number) => musicOf(unitsOf('music')[k], L, { courses: AR })!; assert.equal(of(0).o.id, 'e'); assert.equal(of(3).o.id, 'h'); const d = drillOf(unitsOf('music')[2], { courses: AR, maqam: maqamInfo('rast')! }, L)!; assert.equal(d.pid, 'e'); assert.equal(d.target, 80); assert.ok(parse(d.text).piece.measures.length >= 2); assert.equal(drillOf(unitsOf('music')[0], { courses: AR, maqam: maqamInfo('rast')! }, []), null, 'without a piece there is nothing to take');
});
test('words become notes: degrees, both directions, under the tonic, rests, dots, accents and strokes', () => {
  const m = maqamInfo('nahawand')!, V = { up: degreesOn(m, 'up', D4), down: degreesOn(m, 'down', D4) }, B = write('0:4. 1:8> r:4 d6n | -1:2 7u', V); assert.deepEqual(B.map((b) => b.ticks), [192, 192]); assert.equal(B[0].notes[0].dots, 1); assert.equal(B[0].notes[1].mark, 'ac'); assert.equal(B[0].notes[2].kind, 'r'); assert.deepEqual([B[0].notes[3].step, B[0].notes[3].acc, B[0].notes[3].pick], ['C', 0, 'd']); assert.deepEqual([B[1].notes[0].step, B[1].notes[0].acc, B[1].notes[0].oct], ['C', 2, 4]); assert.deepEqual([B[1].notes[1].step, B[1].notes[1].oct], ['D', 5]); assert.throws(() => write('9z', V));
});

test('questions of the ear: one right answer among the choices, the sound is the one the table gives, and the distances grow finer', () => {
  for (const k of Object.keys(ROUNDS) as (keyof typeof ROUNDS)[]) for (let s = 1; s <= 12; s++) { const r = rng(s * 71), A = Array.from({ length: ROUNDS[k].n }, (_, i) => askOf(k, i, r, { maqam: maqamInfo('bayati')! })); for (const a of A) { assert.ok(a.say.length > 5); if (a.tune) { const d = Math.abs(a.tune.from - a.tune.want); assert.ok(d >= 25 && d <= 70); continue; } assert.equal(a.opts.filter((o) => o.id === a.right).length, 1, k); assert.equal(new Set(a.opts.map((o) => o.ar)).size, a.opts.length, k + ' ' + a.opts.map((o) => o.ar)); assert.ok(a.beat || (lengthOf(a) > 1 && lengthOf(a) < 9), k + ' ' + lengthOf(a)); assert.ok(a.tell.length > 5); if (a.like) assert.ok(a.opts.every((o) => a.like![o.id]?.length)); } if (A[0].size && k !== 'gap') assert.ok(A[A.length - 1].size! < A[0].size! / 2); assert.ok(new Set(A.map((a) => a.right)).size > 1 || k === 'tune', 'the same answer all the time'); }
  const j = askOf('jins', 5, rng(3)), J = jinsById(j.right).c.q24, c0 = j.tones[0].c; assert.deepEqual(j.tones.slice(0, Math.min(5, J.length)).map((t) => t.c - c0), J.slice(0, 5));
});
test('a round is summed up without flattery: what was right, how fine, what was mixed up', () => {
  const A = Array.from({ length: 12 }, (_, i) => askOf('updown', i, rng(9 + i))), all = sumUp('ear1', A, A.map((a) => ({ pick: a.right }))); assert.deepEqual([all.right, all.v, all.pass], [12, 20, true]); const half = sumUp('ear1', A, A.map((a, i) => ({ pick: i < 5 ? a.right : a.right === 'up' ? 'down' : 'up' }))); assert.deepEqual([half.right, half.v, half.pass], [5, 60, false]); const one = sumUp('ear1', A, A.map((a, i) => ({ pick: i === 2 ? (a.right === 'up' ? 'down' : 'up') : a.right }))); assert.equal(one.v, 20); assert.ok(one.pass);
  const r = rng(4); let wins = 0; for (let k = 0; k < 400; k++) { const B = Array.from({ length: 10 }, (_, i) => askOf('jins', i, r)); if (sumUp('ear4', B, B.map((b) => ({ pick: b.opts[Math.floor(r() * 4)].id }))).pass) wins++; } assert.equal(wins, 0, 'guessing does not pass');
  const T = Array.from({ length: 6 }, (_, i) => askOf('tune', i, rng(i + 1))); assert.equal(sumUp('ear3', T, [4, 6, 9, 12, 3, 8].map((off) => ({ pick: '', off }))).pass, true); assert.equal(sumUp('ear3', T, [14, 26, 9, 32, 13, 8].map((off) => ({ pick: '', off }))).pass, false);
  const mk = (miss: [string, string][]) => ({ ts: 1, unit: 'ear4', kind: 'jins' as const, n: 10, right: 8, v: null, pass: true, miss }); assert.deepEqual(mixedUp([mk([['rast', 'ajam'], ['saba', 'bayati']]), mk([['ajam', 'rast']])]).map((x) => [x.a, x.b, x.n]), [['ajam', 'rast', 2]]);
});
void tonicsFor;
