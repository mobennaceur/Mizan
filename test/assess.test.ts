import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { simulate, randomPiece } from './simulate.ts';
import { assess, type Assessment } from '../engine/assess.ts';
import { findings, keyOf, placeOf } from '../engine/errors.ts';
import { type Drill, judge, levelUp, needsMore, record, excerpt } from '../engine/drills.ts';
import { wanted } from '../engine/sets.ts';
import { fromQuarterBpm, rhythmById } from '../engine/iqa.ts'; import { renderRhythm } from '../engine/drummer.ts'; import './bank.ts';
import { compact, compare, faults, partsOf, spots, standing, practice, ladder, series, trend, byPiece, type TakeRec } from '../engine/progress.ts';
import { dailyPlan } from '../engine/plan.ts';
import { parse, performance, freqFromCents, pitchSettings } from '../engine/score.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { renderNotes } from '../engine/oud.ts';
import { readWav } from '../engine/metronome.ts';
import { rekey } from '../engine/reader.ts';
const REAL = process.env.MIZAN_REAL || ''; // private recordings of a real oud, never part of the project
const courses = coursesOf(TUNINGS[0]);
async function score(o: any, seeds = [1, 2], bars = 10) {
  const c = { missOk: 0, missNo: 0, missFalse: 0, wrongOk: 0, wrongNo: 0, wrongFalse: 0, exOk: 0, exNo: 0, exFalse: 0, n: 0, te: [] as number[], ce: [] as number[], r: null as unknown as Assessment, clicks: 0 };
  for (const seed of seeds) {
    const p = randomPiece(seed * 17, bars), perf = performance(p), s = simulate(perf, { bpm: 90, ...o, seed }), r = await assess(s.y, s.fs, perf, { bpm: o.ask || o.bpm || 90, meter: p.meter }); c.r = r; if (r.clicksFound) c.clicks++;
    s.truth.forEach((t) => { const g = r.notes[t.i]; c.n++; if (t.miss) { if (g.miss) c.missOk++; else c.missNo++; return; } if (g.miss) { c.missFalse++; return; } if (t.wrong) { if (g.wrong) c.wrongOk++; else c.wrongNo++; } else if (g.wrong) c.wrongFalse++; c.te.push(Math.abs(g.t! - t.t) * 1000); if (!t.wrong && g.rel != null) c.ce.push(Math.abs(g.rel - t.cents)); });
    s.extras.forEach((x) => { if (r.extras.some((e) => Math.abs(e.t - x.t) < 0.07)) c.exOk++; else c.exNo++; }); r.extras.filter((e) => !e.same).forEach((e) => { if (!s.extras.some((x) => Math.abs(e.t - x.t) < 0.07)) c.exFalse++; });
  }
  const q = (a: number[], p: number) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * p)]; return { ...c, t95: q(c.te, 0.95), c90: q(c.ce, 0.9) };
}
for (const [name, o] of [['with a metronome', { click: true }], ['without any reference', {}], ['over a darbuka', { drum: true }], ['fast, 130', { bpm: 130 }]] as [string, any][]) test('mistakes are found and none is invented: ' + name, async () => {
  const s = await score({ missP: 0.06, wrongP: 0.06, extraP: 0.1, ...o });
  assert.ok(s.missOk >= s.missNo * 4, 'missing ' + s.missOk + '/' + (s.missOk + s.missNo)); assert.ok(s.wrongOk >= 5 && s.wrongNo === 0, 'wrong ' + s.wrongOk); assert.equal(s.wrongFalse, 0); assert.ok(s.missFalse <= 1, 'false missing ' + s.missFalse); assert.ok(s.exFalse <= 1); assert.equal(s.exNo, 0);
  assert.ok(s.t95 < (o.drum ? 18 : 14), 'onset p95 ' + s.t95); // a drum struck a few thousandths before the note hides part of its attack
  assert.ok(s.c90 < 4, 'cents p90 ' + s.c90);
});
// strokes that come up as slowly as those of a real oud: every fault is still found, and only the moment of a soft upward stroke over a string that rings is read later
for (const [name, o] of [['with a metronome', { click: true }], ['without any reference', {}], ['over a darbuka', { drum: true }], ['fast, 130', { bpm: 130 }]] as [string, any][]) test('the same with the oud that the app plays today: ' + name, async () => {
  const s = await score({ missP: 0.06, wrongP: 0.06, extraP: 0.1, now: true, ...o }, [1, 2, 3]); assert.ok(s.missOk >= s.missNo * 4, 'missing ' + s.missOk + '/' + (s.missOk + s.missNo)); assert.ok(s.wrongOk >= 5 && s.wrongNo === 0, 'wrong ' + s.wrongOk + ', ' + s.wrongNo + ' not found'); assert.equal(s.wrongFalse, 0); assert.ok(s.missFalse <= 2, 'false missing ' + s.missFalse); assert.ok(s.exFalse <= 2, 'false extra ' + s.exFalse); assert.ok(s.exNo <= 1, 'extras not found ' + s.exNo); assert.ok(s.t95 < 22, 'onset p95 ' + s.t95); assert.ok(s.c90 < 5, 'cents p90 ' + s.c90);
});
test('over a rhythm whose strokes reach as high as those of the oud: strokes under a dum are still heard, and no drum is taken for a mistake', async () => {
  let notes = 0, missT = 0, missOk = 0, wrT = 0, wrOk = 0; for (const [k, id] of ['baladi', 'saidi', 'tn_fazzani', 'samai_thaqil'].entries()) {
    const q = rhythmById(id)!, p = randomPiece(41 + k, 10), perf = performance(p), s = simulate(perf, { bpm: 90, seed: 71 + k, missP: 0.05, wrongP: 0.05, extraP: 0.06, jitter: 0.01 }), y = Float32Array.from(s.y), r = renderRhythm(q, fromQuarterBpm(q, 90), 40, s.fs, {  }), high = (a: Float32Array) => { const b = Float32Array.from(a, Math.abs).sort(); return b[Math.floor(b.length * 0.999)]; }, g = high(y) / high(r);
    for (let i = 0; i < r.length && s.fs + i < y.length; i++) y[s.fs + i] += r[i] * g; const a = await assess(y, s.fs, perf, { bpm: 90, meter: p.meter });
    s.truth.forEach((t) => { const n = a.notes[t.i]; notes++; if (t.miss) { missT++; if (n.miss) missOk++; } else assert.ok(!n.miss, id + ': note ' + t.i + ' was played but not heard'); if (t.wrong) { wrT++; if (n.wrong) wrOk++; } else if (!t.miss) assert.ok(!n.wrong, id + ': note ' + t.i + ' was right'); });
    a.extras.forEach((x) => assert.ok(s.extras.some((e) => Math.abs(x.t - e.t) < 0.06), id + ': a drum taken for a stroke at ' + x.t));
  }
  assert.ok(notes > 200 && missOk >= missT - 1 && wrOk === wrT, `missing ${missOk}/${missT}, wrong ${wrOk}/${wrT} of ${notes}`);
});
test('a clean take gets a high mark, a rushed one is measured and named', async () => {
  const a = await score({ jitter: 0.006 }, [3]); assert.ok(a.r.sum.score >= 95, 'score ' + a.r.sum.score); assert.equal(findings(a.r, courses).filter((f) => f.sev >= 3).length, 0);
  const b = await score({ drift: -0.2 }, [3], 14); assert.ok(b.r.sum.drift > 8, 'drift ' + b.r.sum.drift); assert.ok(findings(b.r, courses).some((f) => f.kind === 'tempo' && /تزيد/.test(f.title)));
  const c = await score({ bias: 0.055, click: true, jitter: 0.006 }, [3]); assert.equal(c.clicks, 1); assert.ok(Math.abs(c.r.sum.meanDev - 55) < 8, 'lag ' + c.r.sum.meanDev); assert.ok(findings(c.r, courses).some((f) => /خلف المترونوم/.test(f.title)));
});
test('an oud tuned lower, or the whole piece a tone down, is not taken for mistakes', async () => {
  const a = await score({ tuning: -35 }, [2]); assert.ok(Math.abs(a.r.tuningOffset + 35) < 4, String(a.r.tuningOffset)); assert.ok(a.r.sum.score > 92);
  const b = await score({ shift: -200 }, [2]); assert.equal(b.r.shift, -2); assert.ok(b.r.sum.score > 92);
});
test('a wrong tempo setting and a partial take are understood', async () => {
  const a = await score({ bpm: 66, ask: 96 }, [1]); assert.ok(Math.abs(a.r.bpm - 66) < 1.5, String(a.r.bpm)); assert.ok(a.r.sum.score > 92);
  const b = await score({ from: 8, to: 26 }, [1]); assert.ok(b.r.notes.filter((n) => n.unplayed).length >= b.r.notes.length - 20); assert.ok(b.r.sum.score > 92 && b.r.sum.missing === 0);
});
test('noise alone, or the wrong piece, is refused or flagged instead of being graded', async () => {
  const p = randomPiece(5, 8), perf = performance(p), n = Float32Array.from({ length: 22050 * 12 }, () => (Math.random() - 0.5) * 0.1); await assert.rejects(assess(n, 22050, perf, { bpm: 90 }), /لم تُسمع|لم يتطابق/);
  const s = simulate(performance(randomPiece(99, 8, [4, 4], ['C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'B4', 'D5'])), { bpm: 90, seed: 4 }); let bad = false; try { const r = await assess(s.y, s.fs, perf, { bpm: 90 }); bad = r.sum.score < 60 || r.quality.warn.length > 0; } catch { bad = true; } assert.ok(bad);
});
test('findings name the note, the place and a cause; an exercise kept from 4.10 is still judged as it was', async () => {
  // re is played as an open string instead of mi half-flat in bars 2 and 4, and every fa -> sol move arrives late
  const p = parse('meter: 4/4\nkey: Bb Ek\ntempo: 80\n| D4:4 Ek4:4 F4:4 G4:4 | F4:4 Ek4:4 D4:2 | D4:4 F4:4 G4:4 A4:4 | G4:4 Ek4:4 F4:4 G4:4 | A4:4 G4:4 F4:4 Ek4:4 | D4:1 |').piece, perf = performance(p), spb = 0.75;
  const st = perf.events.map((e, i) => { const wrong = e.step === 'E' && (e.mi === 1 || e.mi === 3), late = i > 0 && perf.events[i - 1].step === 'F' && e.step === 'G'; return { t: 1 + (e.tick / 48) * spb + (late ? 0.1 : 0), dur: (e.dur / 48) * spb * 0.97, freq: freqFromCents(wrong ? 5000 : e.cents, 0), v: 0.8 }; });
  const y = renderNotes(st, 22050), r = await assess(y, 22050, perf, { bpm: 80, meter: [4, 4] }), f = findings(r, courses);
  const w = f.find((x) => x.kind === 'wrong')!; assert.ok(w, 'wrong finding'); assert.match(w.title, /«ري» بدل «مي نصف بيمول»/); assert.deepEqual(w.bars, [1, 3]); assert.match(w.cause, /مطلق/);
  const m = f.find((x) => x.kind === 'move')!; assert.ok(m, 'move finding: ' + f.map((x) => x.title).join(' | ')); assert.match(m.title, /«فا» إلى «صول»/); assert.ok(Math.abs(m.data.value! - 100) < 25, String(m.data.value)); assert.match(m.cause, /من ري إلى صول/);
  // an exercise as 4.10 wrote it for this finding and kept it in the archive: it has no stages and is judged as before
  const dm = { id: 'd1m1', ts: 1, kind: 'move', from: 'move', title: 'من «فا» إلى «صول»', why: m.title, how: ['ضع إصبع «صول» فوق موضعه قبل النقر، لا معه.'], text: 'title: فا ← صول\nmeter: 4/4\nkey: Bb Ek\ntempo: 50\n| F4:4 G4:4 F4:4 G4:4 | F4:8 G4:8 F4:8 G4:8 F4:4 G4:4 | F4:8 F4:8 G4:8 G4:8 F4:8 G4:8 F4:4 | D4:4 Ek4:4 F4:4 G4:4 |.', pid: null, aid: null, bars: [0], start: 50, target: 80, step: 5, bpm: 50, reps: 5, status: 'new', tries: [], goal: { metric: 'timing', min: 90, ar: 'توقيت 90 من 100' } } as Drill;
  // the drill is recorded cleanly and passes; recorded with the same delay it does not
  const dp = parse(dm.text).piece, pf = performance(dp), clean = simulate(pf, { bpm: dm.target, seed: 2, jitter: 0.005 }), good = judge(dm, await assess(clean.y, clean.fs, pf, { bpm: dm.target, meter: dp.meter }), dm.target); assert.equal(good.ok, true, JSON.stringify(good)); assert.equal(good.pass, false); const once = record(dm, good, dm.target, 5); assert.equal(once.status, 'open'); assert.equal(needsMore(once), 1); const twice = judge(once, await assess(clean.y, clean.fs, pf, { bpm: dm.target, meter: dp.meter }), dm.target); assert.equal(twice.pass, true); const over = record(once, twice, dm.target, 6); assert.equal(over.status, 'done'); assert.equal(needsMore(over), 0); const up = levelUp(over, { piece: p }); if (up) { assert.ok(up.lvl! > (dm.lvl || 1)); assert.equal(up.status !== 'done', true); }
  const low = simulate(pf, { bpm: dm.start, seed: 2, jitter: 0.005 }), step = judge(dm, await assess(low.y, low.fs, pf, { bpm: dm.start, meter: dp.meter }), dm.start); assert.equal(step.pass, false); assert.equal(step.next, dm.start + dm.step);
  const bad = simulate(pf, { bpm: dm.start, seed: 2, jitter: 0.09, click: true }), v = judge(dm, await assess(bad.y, bad.fs, pf, { bpm: dm.start, meter: dp.meter }), dm.start); assert.equal(v.pass, false); assert.ok(v.next <= dm.start);
  assert.equal(parse(excerpt(p, 1, 2)).piece.measures.length, 2);
});
test('a half-flat that was read as a flat: the reading is questioned, not the finger', async () => {
  const t = 'meter: 4/4\nkey: Bb Eb\ntempo: 80\n| D4:4 Eb4:4 F4:4 G4:4 | F4:4 Eb4:4 D4:2 | D4:4 Eb4:4 G4:4 A4:4 | G4:4 F4:4 Eb4:4 F4:4 | A4:4 G4:4 F4:4 Eb4:4 | D4:1 |', p = parse(t).piece, played = performance(parse(t.replaceAll('Eb', 'Ek')).piece), s = simulate(played, { bpm: 80, seed: 4, jitter: 0.008, click: true }), r = await assess(s.y, s.fs, performance(p), { bpm: 80, meter: [4, 4] }), f = findings(r, courses), k = f.find((x) => x.data.key)!;
  assert.ok(k, f.map((x) => x.title).join(' | ')); assert.match(k.title, /مي بيمول» تُسمع نصف بيمول/); assert.equal(k.sure, 'likely'); assert.deepEqual(wanted({ items: [{ id: 'notes', ar: '', v: 95, from: 'sound', ev: [], why: '', bars: [] }] } as any, [{ ...k, sev: 3 }]), [], 'no exercise for a sign that was read wrongly');
  const same = await assess(s.y, s.fs, performance(parse(rekey(t, { E: -1 })).piece), { bpm: 80, meter: [4, 4] }); assert.ok(!findings(same, courses).some((x) => x.kind === 'high' || x.kind === 'low')); assert.ok(same.sum.score > r.sum.score);
});
test('places on the neck follow the tuning', () => {
  assert.equal(placeOf(5000, courses)!.open, true); assert.equal(placeOf(5000, courses)!.name, 'ري'); assert.equal(placeOf(5150, courses)!.finger, 'السبابة'); assert.equal(placeOf(5300, courses)!.finger, 'البنصر'); assert.equal(placeOf(5500, courses)!.name, 'صول');
});
const take = (id: string, ts: number, r: Assessment, o: any = {}): TakeRec => { const c = compact(r); return { id, ts, pid: 'p1', title: 't', text: '', plan: {}, nm: 10, bpm: Math.round(r.bpm), bpmGiven: r.bpmGiven, clicksFound: false, tuning: 0, duration: r.duration, file: '', vid: null, acc: '', sm: r.sum, sk: partsOf(r.sum), n: c.n, heard: c.heard, fd: findings(r, courses), ...o }; };
test('takes are compared from their saved data: what was fixed, what stays, what is new', async () => {
  const p = randomPiece(21, 8), perf = performance(p), run = async (o: any) => { const s = simulate(perf, { bpm: 80, seed: 9, jitter: 0.006, ...o }); return assess(s.y, s.fs, perf, { bpm: 80, meter: p.meter }); }, D = 86400000;
  const bad = await run({ wrongP: 0.12 }), good = await run({}); const recs = JSON.parse(JSON.stringify([take('a', 1 * D, bad), take('b', 2 * D, bad), take('c', 3 * D, good), take('d', 4 * D, good)])) as TakeRec[];
  const c = compare(recs[3], recs[0]); assert.equal(c.a.id, 'a'); assert.ok(c.score > 10); assert.ok(c.better.length >= 1 && c.worse.length === 0); assert.ok(c.fixed.length >= 1);
  const sp = spots(recs, 'p1'); assert.ok(sp.length >= 1 && sp.every((s) => s.state === 'fix')); assert.ok(spots(recs.slice(0, 2), 'p1').every((s) => s.state === 'rep')); assert.ok(faults(recs, 'p1').some((f) => f.state === 'fix')); assert.ok(faults(recs.slice(0, 2)).every((f) => f.state === 'rep'));
  const st = standing(recs, 'd')!; assert.equal(st.n, 4); assert.ok(st.vsFirst! > 10); assert.equal(trend(series(recs, { pid: 'p1', now: 5 * D })).n, 4); assert.equal(ladder(recs, 'p1').top, 80); assert.equal(byPiece(recs)[0].n, 4); assert.ok(new Set(recs[0].fd!.map(keyOf)).size === recs[0].fd!.length);
  const plan = dailyPlan({ minutes: 30, takes: recs, drills: [], pieces: [{ id: 'p1', title: 'x', bpm: 90, bars: 8 }], now: 5 * D }); assert.equal(plan.steps.reduce((s, x) => s + x.min, 0), 30); assert.equal(plan.steps[0].go.to, 'tuner'); assert.ok(plan.steps.some((x) => x.go.to === 'play' && x.go.pid === 'p1')); const late = dailyPlan({ minutes: 30, takes: recs, drills: [], pieces: [{ id: 'p1', title: 'x', bpm: 90, bars: 8 }], aim: 'take', now: 5 * D }); assert.equal(late.steps[late.steps.length - 1].go.to, 'studio');
  for (const m of [10, 15, 20, 25, 30, 45, 60, 90]) { const q = dailyPlan({ minutes: m, takes: [], drills: [], pieces: [] }); assert.equal(q.steps.reduce((s, x) => s + x.min, 0), m); assert.equal(q.steps[q.steps.length - 1].go.to, 'pieces', m + ' minutes without the step that brings a piece'); assert.ok(q.steps.every((x) => x.min >= 2)); }
  const now = new Date(2026, 11, 21, 20).getTime(), pr = practice([{ id: '1', ts: now, sec: 600, kind: 'metro', label: '' }, { id: '2', ts: now - D, sec: 900, kind: 'play', label: '' }, { id: '3', ts: now - 3 * D, sec: 300, kind: 'play', label: '' }], now); assert.equal(pr.today, 600); assert.equal(pr.streak, 2); assert.equal(pr.weekSec, 1800);
});
// a filmed exercise with a note-by-note evaluation made by hand earlier
test('real take: agrees with the note-by-note evaluation made by hand', { skip: !existsSync(REAL + '/orig48.wav') }, async () => {
  const kor = pitchSettings.kor; pitchSettings.kor = 55; const p = parse(readFileSync(REAL + '/piece.txt', 'utf8')).piece, perf = performance(p), { y, fs } = readWav(readFileSync(REAL + '/orig48.wav')), ref = JSON.parse(readFileSync(REAL + '/eval.json', 'utf8')), r = await assess(y, fs, perf, { bpm: 100, meter: p.meter }); pitchSettings.kor = kor;
  let both = 0, lvl = 0, miss = 0; const dt: number[] = []; ref.forEach((o: any, i: number) => { const n = r.notes[i]; if (o.miss !== n.miss) { miss++; return; } if (o.miss) return; both++; dt.push(Math.abs(o.t - n.t!) * 1000); if (o.lt === n.lt) lvl++; }); dt.sort((a, b) => a - b);
  console.log('real take:', both, 'notes, median onset difference', dt[dt.length >> 1].toFixed(1), 'ms, same timing level', lvl + '/' + both, 'missing disagreements', miss); assert.equal(r.clicksFound, true); assert.ok(Math.abs(r.bpm - 100) < 0.2); assert.ok(miss <= 3 && dt[dt.length >> 1] < 6 && lvl / both > 0.88);
});
test('proven and likely: a clear wrong pitch is proven, time is proven only against a click, a cause is never stated as a fact', async () => {
  const p = randomPiece(7, 10), perf = performance(p); for (const click of [false, true]) { const s = simulate(perf, { bpm: 90, seed: 3, wrongP: 0.06, click, bias: 0 }), r = await assess(s.y, s.fs, perf, { bpm: 90, meter: p.meter }), F = findings(r, coursesOf(TUNINGS[0]), 440); assert.equal(r.clicksFound, click); const w = F.filter((f) => f.kind === 'wrong'); assert.ok(w.length); assert.ok(w.some((f) => f.sure === 'proven')); F.filter((f) => f.kind === 'late' || f.kind === 'early' || f.kind === 'move').forEach((f) => assert.equal(f.sure, click ? 'proven' : 'likely')); F.forEach((f) => assert.ok(f.by === 'audio' && f.cause)); }
});
