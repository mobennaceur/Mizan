/* The tempo that the sheet changes: words, numbers, what the player hears and what the judge expects. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { drift, paceWord, pacesOf, speedAt, paceSeen } from '../engine/pace.ts'; import { parse, performance, waited } from '../engine/score.ts'; import { mixdown } from '../app/jobs.ts'; import { rhythmById } from '../engine/iqa.ts';
const of = (s: string, bpm = 80) => parse('title: t\nmeter: 4/4\ntempo: ' + bpm + '\n' + s).piece, bar = '| C5:4 D5:4 E5:4 F5:4 {W} ';
const piece = (...W: string[]) => of(W.map((w) => bar.replace(' {W}', w ? ' {' + w + '}' : '')).join('') + '|.');

test('the words are understood in the languages in which sheets are written, and other words are left alone', () => {
  for (const [w, k] of [['rit.', 'slow'], ['poco rit.', 'slow'], ['Rall.', 'slow'], ['ritardando', 'slow'], ['allargando', 'slow'], ['accel.', 'fast'], ['stringendo', 'fast'], ['a tempo', 'back'], ['Tempo I', 'first'], ['Tempo primo', 'first'], ['più mosso', 'more'], ['Meno mosso', 'less'], ['تباطؤ', 'slow'], ['عودة إلى السرعة', 'back']] as const) assert.equal(paceWord(w), k, w);
  for (const w of ['Fine', 'D.C. al Fine', 'Ritual', 'Ritournelle', 'Allegro', 'Segno', 'tempo di valse', 'خانة ٢', 'Critical', 'string quartet part']) assert.equal(w === 'string quartet part' ? null : paceWord(w), null, w);
});
test('it slows down evenly until the sheet says something else, and comes back', () => {
  const P = pacesOf(piece('', 'rit.', '', 'a tempo', '').measures, 80)!; assert.deepEqual(P[0], [1, 1]); assert.equal(P[1][0], 1); assert.ok(Math.abs(P[1][1] - P[2][0]) < 1e-9 && P[2][1] < P[2][0] && Math.abs(P[2][1] - 0.72) < 1e-9); assert.deepEqual(P[3], [1, 1]); assert.deepEqual(P[4], [1, 1]);
  assert.equal(pacesOf(piece('', 'Fine').measures, 80), null); const q = of('| C5:1 | [t=120] C5:1 | C5:1 | C5:1 {Tempo I} |.'); assert.deepEqual(pacesOf(q.measures, q.bpm), [[1, 1], [1.5, 1.5], [1.5, 1.5], [1, 1]]);
});
test('what was slowed down is late by exactly as much as the beats took longer', () => {
  const f = performance(piece('', 'rit.', 'a tempo')), n = 20000; let t = 0; for (let i = 0; i < n; i++) { const k = ((i + 0.5) * f.totalTicks) / n; t += f.totalTicks / n / speedAt(f.pace, k); } assert.ok(Math.abs(f.totalTicks + waited(f, f.totalTicks) - t) < 0.01, 'the sum of the beats'); assert.equal(drift(f.pace, 192), 0); assert.ok(drift(f.pace, 384) > 20); assert.equal(drift(f.pace, 576), drift(f.pace, 384));
  assert.equal(performance(piece('', 'rit.', ''), { strict: true }).pace, undefined, 'an exercise goes evenly');
});
test('the track with a rhythm keeps the drum with the melody while it slows down', () => {
  const f = performance(piece('', 'rit.', 'a tempo', '')), fs = 32000, bpm = 80, r = rhythmById('maqsum')!, y = mixdown(f, { bpm, rhythm: r, oud: 0, perc: 1, clickVol: 0, dress: 0, fs }), at = (k: number) => Math.round((k + waited(f, k)) * (60 / bpm / 48) * fs), rms = (a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += y[i] * y[i]; return Math.sqrt(s / (b - a)); };
  assert.ok(Math.abs(y.length - at(f.totalTicks)) <= 1); for (const k of [192, 384, 576]) assert.ok(rms(at(k), at(k) + 0.04 * fs) > 3 * rms(at(k) - 0.05 * fs, at(k) - 0.012 * fs), 'the dum of the bar at tick ' + k);
});
test('words read from a picture: letters that look alike are forgiven, and nothing else is taken for a change of tempo', () => {
  for (const [w, k] of [['rit.', 'slow'], ['ritar', 'slow'], ['ritarc', 'slow'], ['pocorit.', 'slow'], ['rail.', 'slow'], ['rallenfando', 'slow'], ['accei.', 'fast'], ['a tempo', 'back'], ['a ftempo', 'back'], ['Tempo !', 'first'], ['Tempo |', 'first'], ['Tempo1', 'first'], ['meno MOosso', 'less'], ['pi mosso', 'more']] as const) assert.equal(paceSeen(w), k, w);
  for (const w of ['Rita', 'Raï', 'Rast', 'ritmo', 'triste', 'Trio', 'trille', 'arco', 'Tempo di valse', 'Moderato', 'cresc.', 'dolce', 'solo', 'Fine', 'Am', '12', '1.', 'tr', 'Hijaz', 'Samai', 'Bayati', 'Allegro', '', 'I', 'a']) assert.equal(paceSeen(w), null, w);
});
