/* What is proposed for a piece from its score alone, and what is said of a take beyond its notes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { groupsOf, look, lookKey, newer, paceOf, signsIn, startTempo } from '../engine/look.ts';
import { barLines as phrases } from '../engine/sayr.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { parse, performance, toText } from '../engine/score.ts';
import { randomPiece, simulate } from './simulate.ts';
import { assess } from '../engine/assess.ts';
import { compact, partsOf, type TakeRec } from '../engine/progress.ts';
import { findings } from '../engine/errors.ts';
import { earScore, maqamLevels, maqamOfTake, phrasesOf, recurring, review } from '../engine/mastery.ts';
import { readFileSync } from 'node:fs';
const C = coursesOf(TUNINGS[0]), L = (t: string) => look(parse(t).piece, { courses: C, key: 'k' });
test('an easy scale is easy, a dense run with leaps is hard, and the hard bars are named', () => {
  const easy = L('meter: 4/4\nkey: Bb Ek\ntempo: 70\n| D4:4 Ek4:4 F4:4 G4:4 | A4:4 Bb4:4 A4:4 G4:4 | F4:4 Ek4:4 D4:2 |.'), hard = L('meter: 4/4\nkey: F#\ntempo: 150\n| G4:16 A4:16 B4:16 C5:16 D5:16 E5:16 F#5:16 G5:16 A5:16 G5:16 F#5:16 E5:16 D5:16 C5:16 B4:16 A4:16 | G3:8 G5:8 A3:8 A5:8 B3:8 B5:8 G3:16 G5:16 D5:16 B3:16 | G4:16 B4:16 D5:16 G5:16 B5:16 A5:16 F#5:16 D5:16 C5:16 A4:16 F#4:16 D4:16 G4:4 |.'); assert.ok(easy.level <= 2, String(easy.level)); assert.ok(hard.level >= 4, String(hard.level) + ' ' + hard.points); assert.ok(hard.points > easy.points + 30);
  const mixed = L('meter: 4/4\ntempo: 100\n| D4:4 E4:4 F4:4 G4:4 | A4:4 G4:4 F4:4 E4:4 | D4:16 E4:16 F4:16 G4:16 A4:16 Bb4:16 C5:16 D5:16 E5:16 D5:16 C5:16 Bb4:16 A4:16 G4:16 F4:16 E4:16 | D4:4 F4:4 A4:4 D5:4 | D4:2 D4:2 | E4:4 F4:4 G4:4 A4:4 |.'); assert.ok(mixed.hard.length >= 1); assert.equal(mixed.hard[0].from, 2); assert.match(mixed.hard[0].why, /نغمات|دبل|الثانية/);
});
test('maqam, division of the beat, grouping and tempo are proposed from the notes', () => {
  const b = L('meter: 4/4\nkey: Bb Ek\ntempo: 80\n| D4:4 Ek4:8 F4:8 G4:4 A4:4 | Bb4:4 A4:4 G4:4 F4:4 | G4:4 F4:4 Ek4:4 D4:4 | D4:4 F4:4 Ek4:4 D4:4 |.'); assert.equal(b.maqam?.id, 'bayati'); assert.equal(b.maqam?.tonicAr, 'ري'); assert.equal(L('meter: 6/8\ntempo: 90\n| D4:8 E4:8 F4:8 G4:8 F4:8 E4:8 |.').sub, 3); assert.equal(L('meter: 2/4\ntempo: 90\n| D4:16 E4:16 F4:16 G4:16 A4:16 G4:16 F4:16 E4:16 | D4:4 D4:4 |.').sub, 4);
  assert.deepEqual(groupsOf(parse('meter: 7/8\ntempo: 100\n| D4:4. E4:4 F4:4 | G4:4. F4:4 E4:4 |.').piece), [3, 2, 2]); assert.deepEqual(groupsOf(parse('meter: 7/8\ntempo: 100\n| D4:4 E4:4 F4:4. | G4:4 F4:4 E4:4. |.').piece), [2, 2, 3]);
  assert.ok(startTempo({ bpm: 120, dense: 8 }, 'new') < startTempo({ bpm: 120, dense: 8 }, 'mid')); assert.ok(startTempo({ bpm: 120, dense: 8 }, 'adv') <= 120); assert.equal(paceOf(60, 1.5), 'slow'); assert.equal(paceOf(130, 4), 'fast'); assert.notEqual(lookKey('a', 'x'), lookKey('b', 'x'));
});
test('signs of expression and ornaments survive a round trip through the text', () => {
  const t = 'meter: 4/4\ntempo: 80\n| D4:4!tr!p E4:4!mo F4:4!im!ac G4:4!tu | A4:8!st B4:8!te C5:4!ma!ff D5:2!fe | \'C4 D4:4!cr E4:4< F4:4 G4:4>!de |.', a = parse(t).piece, b = parse(toText(a)).piece, pick = (p: any) => p.measures.flatMap((m: any) => m.notes.map((n: any) => [n.orn, n.mark, n.dyn, n.slur, n.grace?.[0]?.step].join())); assert.deepEqual(pick(b), pick(a)); assert.ok(pick(a).join().includes('tr')); const n = a.measures[0].notes; assert.equal(n[0].orn, 'tr'); assert.equal(n[0].dyn, 'p'); assert.equal(a.measures[2].notes[0].grace?.[0].step, 'C');
});
const takeOf = async (p: any, o: any, id: string, ts: number, pid = 'p'): Promise<TakeRec> => { const perf = performance(p), s = simulate(perf, { bpm: 80, ...o }), r = await assess(s.y, s.fs, perf, { bpm: 80, meter: p.meter }), c = compact(r); return { id, ts, pid, title: 'x', text: toText(p), bpm: r.bpm, bpmGiven: 80, plan: { mode: 'full' }, sm: r.sum, sk: partsOf(r.sum), n: c.n, heard: c.heard, ho: c.ho, fd: findings(r, C), tp: r.tempo, tuning: r.tuningOffset, clicksFound: r.clicksFound, q: r.quality, vid: null, acc: 'auto', drill: null } as any; };
test('a review names strong and weak points from the numbers, and lists what was not measured', async () => {
  const p = randomPiece(17, 10); p.maqam = 'بياتي'; const good = await takeOf(p, { seed: 3, jitter: 0.006, detune: 4 }, 'a', 1), bad = await takeOf(p, { seed: 4, missP: 0.1, wrongP: 0.1, jitter: 0.05, detune: 30 }, 'b', 2), G = review(good, [good], []), B = review(bad, [good, bad], []);
  assert.ok(G.strong.length >= 3, G.strong.join()); assert.ok(G.maqam && G.maqam.id === 'bayati' && G.maqam.score > 88, JSON.stringify(G.maqam)); assert.equal(G.flow?.stops.length, 0); assert.ok(G.dyn && G.dyn.range > 0); assert.ok(B.weak.length >= 2); assert.ok(B.again.length >= 1 && B.again[0].bpm < 80); assert.ok(B.maqam!.score < G.maqam!.score); assert.ok(B.todo.some((x) => x.go?.to === 'loop') && B.todo[B.todo.length - 1].go?.to === 'studio'); assert.ok(B.unseen.some((x) => /ضغط الأصابع/.test(x)) && B.unseen.some((x) => /اليدين/.test(x)));
});
test('mastery of a maqam rests on takes and tests only, and recurring faults need more than one take', async () => {
  const p = randomPiece(23, 8); p.maqam = 'بياتي'; const t1 = await takeOf(p, { seed: 5, detune: 26, missP: 0.08 }, 'a', 1), t2 = await takeOf(p, { seed: 6, detune: 24, missP: 0.08 }, 'b', 2, 'q'); assert.deepEqual(maqamLevels([], []), []); const L1 = maqamLevels([t1], []), L2 = maqamLevels([t1], [{ ts: 9, maqam: 'bayati', tonic: 'D', dev: [2, 3, -4, 1, 0, 5, -2, 1] }]); assert.equal(L1[0].id, 'bayati'); assert.ok(L2[0].score > L1[0].score); assert.equal(L2[0].n, 2); assert.equal(maqamOfTake(t1)!.id, 'bayati'); assert.equal(earScore([0, 0, null, null]), 50);
  assert.deepEqual(recurring([t1]), []); const R = recurring([t1, t2]); assert.ok(R.length >= 1 && R[0].n === 2, JSON.stringify(R.map((r) => r.ar)));
});
test('a second reading of a sheet is compared bar by bar and sign by sign', () => {
  const H = 'title: x\nmeter: 4/4\nkey: Bb Ek\ntempo: 80\n| ', was = H + 'D4:4 E4:4 F4:4 G4:4 | A4:4 G4:4 F4:4 E4:4 | D4:2 D4:2 |', of = (t: string) => parse(t).piece, n = (t: string, u = was) => newer(of(u), of(t));
  assert.equal(n(was), null);
  assert.deepEqual(n(H + 'D4:4!tr E4:4 F4:4!st G4:4 | A4:4 G4:4 F4:4 E4:4 | D4:2 D4:2 |'), { bars: [], gone: 0, more: signsIn(of('| D4:4!tr F4:4!st D4:2 |')), less: [] }); // signs alone: the notes stay
  const t = n(H + 'D4:4 E4:4 F4:4 G4:4 | (3 A4:8 G4:8 F4:8 F4:4 E4:4 E4:4 | D4:2 D4:2 |')!; assert.deepEqual(t.bars, [1]); assert.ok(t.more.includes('ثلاثية')); assert.equal(t.gone, 0);
  const more = n(H + 'D4:4 E4:4 F4:4 G4:4 | C4:1 | A4:4 G4:4 F4:4 E4:4 | D4:2 D4:2 |')!; assert.deepEqual([more.bars, more.gone], [[1], 0]); // a bar that the old one had missed does not make the bars after it differ
  const less = n(was, H + 'D4:4 E4:4 F4:4 G4:4 | C4:1 | A4:4 G4:4 F4:4 E4:4 | D4:2!fe D4:2 |')!; assert.deepEqual([less.bars, less.gone, less.more.length, less.less.length], [[], 1, 0, 1]);
});
test('what a new reading has more or less of is counted as the difference, not as all there is', () => {
  const of = (t: string) => parse('title: x\nmeter: 4/4\ntempo: 80\n| ' + t + ' |').piece, L = newer(of('r:4 D4:4 r:4 D4:4 | r:2 D4:2 | r:4 D4:4 D4:2'), of('r:4 D4:4 D4:4 D4:4 | C4:2 D4:2 | r:4 D4:4 D4:2'))!; assert.deepEqual([L.bars, L.less, L.more], [[0, 1], ['سكتتان'], []]);
});
/* A sheet that one version misreads is put right by the next only when the app knows that its reader has changed: READER in app/intake.ts goes up, and every picture read before is looked at again.
   It was forgotten once: what 7.0.0 had misread would have stayed wrong on the phone after the reader was mended. Any change of the reader changes this line: raise READER, then write the line that the test names. */
test('a reader that has changed looks again at the pictures that the one before has read', () => {
  const at = (f: string) => readFileSync(new URL('../' + f, import.meta.url)), h = createHash('sha256'); for (const f of ['reader', 'figures', 'readnet', 'stafffind', 'sheetmap', 'keys', 'words', 'tempo', 'pages', 'hairpin', 'closer', 'curve', 'digits']) h.update(at('engine/' + f + '.ts')); h.update(at('static/reader/net.wasm'));
  assert.equal(at('app/intake.ts').toString().match(/^const READER = (\d+);/m)![1] + ' ' + h.digest('hex').slice(0, 16), '8 266df5c563b1bfe5');
});
test('phrases are found from rests, long notes, repeats and the form, and each one is judged by itself', async () => {
  const of = (t: string) => phrases(parse(t).piece).map((x) => (x.from + 1) + '-' + (x.to + 1)).join(' '), txt = (f: string) => readFileSync(new URL('./e2e/fixtures/' + f, import.meta.url), 'utf8');
  assert.equal(of(txt('bayati.txt')), '1-2 3-4 5-6 7-8'); assert.equal(of(txt('walk.txt')), '1-2 3-4 5-6 7-8 9-10 11-12'); // two bars of four: where the line first comes to rest
  const run = 'D4:8 E4:8 F4:8 G4:8', end = 'A4:2'; // eight notes that run on, then a long one
  assert.equal(of('meter: 2/4\n| ' + [run, run, run, end, run, run, run, end, run, end, run, end].join(' | ') + ' |'), '1-4 5-8 9-10 11-12');
  assert.equal(of('meter: 2/4\n| G4:8 | ' + [run, run, run, end, run, run, run, end].join(' | ') + ' |'), '1-5 6-9', 'an upbeat belongs to the first phrase');
  const s = 'D4:8 E4:8 F4:8 G4:8 A4:4 G4:8 F4:8 E4:4', c = 'D4:8 E4:8 F4:8 E4:8 D4:4. r:8 r:4'; assert.equal(of('meter: 10/8\n| ' + [s, c, s, c, s, c].join(' | ') + ' |'), '1-2 3-4 5-6', 'long bars make short phrases');
  assert.equal(of('meter: 4/4\n| D4:1 | E4:1 |'), '1-2'); assert.equal(of(''), '');
  const p = parse(txt('walk.txt')).piece, clean = await takeOf(p, { seed: 9, jitter: 0.006, detune: 3 }, 'c', 1), E = performance(p).events, hit = E.filter((e) => e.mi >= 4 && e.mi <= 7).slice(0, 3).map((e) => e.i), n = clean.n.map((r, i) => (hit.includes(i) ? ([r[0], 4, 4, null, null, null, null, null, 1, null] as any) : r)), P = phrasesOf({ ...clean, n }, p, [{ from: 0, to: 3 }, { from: 4, to: 7 }, { from: 8, to: 11 }]);
  assert.equal(P.length, 3); assert.ok(P[0].score >= 95 && P[2].score >= 95, JSON.stringify(P)); assert.ok(P[1].score < 90); assert.equal(P[1].miss, 3); assert.match(P[1].why, /3 نغمات لم تُسمع/); assert.equal(P[0].why, '');
});
