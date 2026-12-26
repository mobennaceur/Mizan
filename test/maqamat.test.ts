/* The window of the maqamat: true distances, ajnas that agree with the scale, any tonic, several tunings. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, MAQAMS, SYSTEMS, degreesOn, distance, hzOf, jinsById, kinOf, maqamByName, maqamInfo, onOud, partsOf, scale, scaleText, seat, tonicKey, tonicsFor, tradName } from '../engine/maqam.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { parse, performance } from '../engine/score.ts';
import { exampleOf, wayOf } from '../engine/example.ts';
import { judgePiece } from '../engine/verdict.ts';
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
test('every maqam has an example that rests on its ghammaz, comes down to its tonic, and moves with the tonic and the tuning', () => {
  const root = (id?: string) => jinsById(partsOf(maqamInfo(id || '')!, 'up')[0][0]).id; let known = 0;
  for (const m of MAQAMS) {
    for (const t of tonicsFor(m)) { const T = seat(t), e = exampleOf(m, T), r = parse(e.text), p = r.piece, E = performance(p).events; assert.deepEqual([r.errors, r.warnings], [[], []], m.ar); assert.equal(p.measures.length, 8); assert.ok(p.measures.every((x) => !x.warn)); assert.equal(E.length, e.cents.length); E.forEach((x, i) => assert.ok(Math.abs(1200 * Math.log2(x.freq / hzOf(T, e.cents[i], 'q24'))) < 1.5, m.ar + ' ' + tonicKey(t) + ' ' + i)); assert.equal(e.cents[e.cents.length - 1], 0, 'it ends on the tonic'); }
    const e = exampleOf(m, m.home), g = scale(m, 'up')[m.ghammaz - 1].cents, rests = parse(e.text).piece.measures.map((x) => x.notes).reduce((a, n) => [...a, ...n.map((y) => y.ticks)], [] as number[]).flatMap((k, i) => (k >= 96 ? [e.cents[i]] : [])); assert.ok(rests.filter((c) => c === g).length >= 2, m.ar + ' rests on ' + rests);
    const v = judgePiece(parse(e.text).piece); if (v && root(v.id) === root(m.id) && tonicKey(v.tonic) === tonicKey(m.home)) known++;
  }
  assert.ok(known >= MAQAMS.length - 2, known + ' of ' + MAQAMS.length + ' are heard as their own family'); assert.equal(wayOf(maqamInfo('muhayyar')!), 'high4');
  const rast = maqamInfo('rast')!, third = (s: any, own?: number[]) => exampleOf(rast, rast.home, s, own).cents[3]; assert.equal(third('q24'), 350); assert.notEqual(third('turk'), 350); assert.equal(third('q24', [0, 0, 10, 0, 0, 0, 0]), 360);
});
test('every way from one maqam to another says all the notes that change, or the place to rest on, and leads there', () => {
  const NAMES = ['', '', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة'], Q = (m: any, d: 'up' | 'down') => scale(m, d).map((x) => x.q), said = (how: string) => [2, 3, 4, 5, 6, 7].filter((i) => new RegExp(NAMES[i] + '|' + NAMES[i].slice(2).replace(/ة$/, 'ته')).test(how)); let n = 0;
  for (const m of MAQAMS) for (const v of m.moves) {
    const t = maqamInfo(v.to)!; assert.ok(t, m.id + ' leads to ' + v.to + ', which is not there'); n++; const at = `${m.ar} إلى ${t.ar}: ${v.how}`, S = [Q(m, 'up'), Q(m, 'down')], T = [Q(t, 'up'), Q(t, 'down')];
    if (/^(اقفل|استقر|ابدأ|أطل|انقل الغمّاز|أعد الغمّاز)/.test(v.how) && !/اجعل/.test(v.how)) { // another resting note: the notes of the new maqam are there already, but for those of one jins
      const deg = /تحت القرار بدرجتين/.test(v.how) ? 6 : /الدرجة تحت القرار/.test(v.how) ? 7 : /من القرار|من الجواب|الخامسة$|الرابعة$/.test(v.how) && /^(ابدأ|أطل|انقل|أعد)/.test(v.how) ? 1 : said(v.how)[0]; assert.ok(deg, at);
      const foreign = Math.min(...S.flatMap((A) => T.map((B) => { const P = new Set(A.map((q) => q % 24)); return B.slice(0, 7).filter((q) => !P.has((q + A[deg - 1]) % 24)).length; }))); assert.ok(foreign <= (/^(صبا|بسته)/.test(m.ar) ? 2 : 1), at + ' — نغمات غريبة: ' + foreign); continue; }
    if (/^انقله إلى/.test(v.how) && !/أنزل/.test(v.how)) { assert.ok(S.some((A) => T.some((B) => A.every((q, i) => q === B[i]))), at); continue; }
    const jins = /الجنس على الخامسة|اجعله حجازاً|الجنس على الثالثة|الجنس على الرابعة/.test(v.how) ? [4, 5, 6, 7] : /الأصل/.test(v.how) ? [2, 3, 4, 5, 6, 7] : [], cover = new Set([...said(v.how), ...jins, ...(/رابعة الصبا/.test(v.how) ? [6] : [])]); // the fourth note of a saba that stands on the third degree
    assert.ok(S.some((A) => T.some((B) => A.map((q, i) => (q !== B[i] ? i + 1 : 0)).filter(Boolean).every((i) => cover.has(i)))), at + ' — ' + JSON.stringify(S) + ' ' + JSON.stringify(T));
    // up is up and down is down
const w = v.how.match(/^(ارفع|أنزل) (الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة)/); if (w) { const i = NAMES.indexOf(w[2]) - 1, up = w[1] === 'ارفع'; const c = (x: any, d: 'up' | 'down') => scale(x, d, 'mashriq')[i].cents, D = ['up', 'down'] as const; assert.ok(D.some((a) => D.some((b) => (up ? c(t, b) > c(m, a) + 5 : c(t, b) < c(m, a) - 5))), at); }
  } assert.ok(n > 75, String(n));
});
