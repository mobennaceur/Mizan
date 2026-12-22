/* The window of the maqamat: true distances, ajnas that agree with the scale, any tonic, several tunings. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, MAQAMS, SYSTEMS, degreesOn, distance, hzOf, jinsById, kinOf, maqamByName, maqamInfo, onOud, partsOf, scale, scaleText, seat, tonicKey, tonicsFor, tradName } from '../engine/maqam.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { parse } from '../engine/score.ts';
const DIRS = ['up', 'down'] as const;
test('every maqam closes on the octave and its ajnas agree with its degrees, up and down', () => {
  assert.ok(MAQAMS.length >= 30); for (const m of MAQAMS) { assert.ok(FAMILIES.includes(m.family), m.ar); for (const d of DIRS) { const s = scale(m, d); assert.equal(s.length, 8); assert.equal(s[7].q - s[0].q, 24, m.ar + ' ' + d); for (const [j, g, n] of partsOf(m, d)) { let q = s[g - 1].q; for (let k = 1; k < n; k++) { q += jinsById(j).q[k - 1]; assert.equal(s[g - 1 + k].q, q, m.ar + ': ' + jinsById(j).ar + ' on ' + g); } } } assert.ok(m.sign && m.sayr && m.ghammaz >= 3 && m.ghammaz <= 6); }
});
test('distances are not flattened to twelve semitones', () => {
  const steps = (id: string) => { const s = scale(maqamInfo(id)!, 'up'); return s.slice(1).map((x, i) => x.q - s[i].q); }; assert.deepEqual(steps('rast'), [4, 3, 3, 4, 4, 3, 3]); assert.deepEqual(steps('bayati').slice(0, 3), [3, 3, 4]); assert.deepEqual(steps('hijaz').slice(0, 3), [2, 6, 2]); assert.deepEqual(steps('saba').slice(0, 4), [3, 3, 2, 6]);
  assert.equal(distance(3).ar, 'ثلاثة أرباع الصوت'); assert.equal(distance(2).ar, 'نصف صوت'); assert.equal(distance(4).ar, 'صوت كامل'); assert.ok(MAQAMS.filter((m) => scale(m, 'up').some((x) => x.q % 2)).length >= 12, 'many have quarter tones');
});
test('each degree is spelled on its own letter, and the tonic can be changed by hand', () => {
  for (const m of MAQAMS) { const T = tonicsFor(m); assert.ok(T.length >= 5, m.ar + ' has only ' + T.length); for (const t of T) { const D = degreesOn(m, 'up', seat(t)); assert.equal(new Set(D.slice(0, 7).map((d) => d.step)).size, 7, m.ar + ' on ' + tonicKey(t)); assert.ok(D.every((d) => d.ok), m.ar + ' on ' + tonicKey(t)); assert.equal(D[7].step, D[0].step); assert.equal(D[7].oct, D[0].oct + 1); } }
  const r = maqamInfo('rast')!, onG = degreesOn(r, 'up', { step: 'G', acc: 0, oct: 3 }); assert.deepEqual(onG.map((d) => d.ar), ['صول', 'لا', 'سي نصف بيمول', 'دو', 'ري', 'مي', 'فا نصف دييز', 'صول']);
});
test('tuning systems move the neutral degrees and nothing else falls out of place', () => {
  const r = maqamInfo('rast')!, third = SYSTEMS.map((s) => scale(r, 'up', s.id)[2].cents); assert.equal(third[0], 350); assert.ok(new Set(third.map(Math.round)).size >= 3, third.join()); for (const s of SYSTEMS) for (const m of MAQAMS) { const c = scale(m, 'up', s.id).map((x) => x.cents); assert.equal(c[0], 0); assert.ok(Math.abs(c[7] - 1200) < 0.01); for (let i = 1; i < 8; i++) assert.ok(c[i] > c[i - 1] + 40, m.ar + ' ' + s.id); }
  assert.equal(Math.round(scale(r, 'up', 'q24', [0, 0, -12])[2].cents), 338); // set by hand
  assert.ok(Math.abs(hzOf({ step: 'D', acc: 0, oct: 4 }, 0) - 146.83) < 0.1); // written an octave above where the oud sounds
});
test('names lead to the right maqam, traditional names are right, relations make sense', () => {
  for (const [n, id] of [['مقام البياتي', 'bayati'], ['بياتي على ري', 'bayati'], ['راست', 'rast'], ['نهاوند', 'nahawand'], ['هزام', 'huzam'], ['صبا', 'saba']]) assert.equal(maqamByName(n)?.id, id, n); assert.equal(maqamByName('أغنية جميلة'), null); assert.equal(tradName(24 * 4), 'راست'); assert.equal(tradName(24 * 4 + 4), 'دوكاه'); assert.equal(tradName(24 * 4 + 7), 'سيكاه'); assert.equal(tradName(24 * 4 + 14), 'نوى'); assert.equal(tradName(24 * 5), 'كردان');
  for (const m of MAQAMS) { const K = kinOf(m); assert.ok(K.length >= 2, m.ar); assert.ok(K.every((k) => k.m.id !== m.id && k.why)); assert.ok(m.moves.every((x) => maqamInfo(x.to)), m.ar); }
});
test('the scale on the staff and the place on the oud follow the tonic', () => {
  const m = maqamInfo('bayati')!, t = seat({ step: 'A', acc: 0, oct: 4 }), p = parse(scaleText(m, 'up', t)).piece, N = p.measures.flatMap((x) => x.notes).filter((n) => n.kind === 'n'); assert.equal(N.length, 8); assert.equal(N[0].step, 'A'); assert.equal(N[1].acc, -1); const D = degreesOn(m, 'up', t), C = coursesOf(TUNINGS[0]); const at = onOud(hzOf(t, D[0].cents), C)!; assert.ok(at && at.cents >= 0 && at.along >= 0 && at.along < 0.6);
});
