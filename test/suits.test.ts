/* Which rhythm suits a piece, at what speed and why: the melody decides and not the pulse, melodies made on known cycles, names in the title, a missing tempo, and what is said when nothing decides. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { type Meter, type Piece, barTicksOf, parse } from '../engine/score.ts';
import { LIBRARY, baseId, cycleTicks, rhythmById, slotTick, toQuarterBpm } from '../engine/iqa.ts';
import { type Feel, candidates, layOver, namedIn, suggest, suits } from '../engine/suits.ts';

const made = (head: string, bars: string[], n = 12): Piece => parse(head + '\n| ' + Array.from({ length: n }, (_, i) => bars[i % bars.length]).join(' | ') + ' |.').piece;
const first = (p: Piece, o = {}) => baseId(suits(p, o).fits[0].rhythm.id), names = (p: Piece, o = {}) => suits(p, o).few.map((f) => baseId(f.rhythm.id));
const strokes = (id: string) => { const r = rhythmById(id)!; return [...r.base].map((c, i) => (c === '.' ? '' : String(slotTick({ ...r, swing: 0.5 }, i)))).filter(Boolean).join(); };
const MAQ = made('meter: 4/4\ntempo: 100', ['D4:8 F4:4 E4:8 G4:4 F4:4', 'A4:8 G4:4 F4:8 E4:4 D4:4']), WAH = made('meter: 4/4\ntempo: 70', ['D4:4. F4:4. G4:4', 'A4:4. G4:8 F4:4 E4:4']), EVEN = made('meter: 4/4\ntempo: 80', ['D4:8 E4:8 F4:8 G4:8 A4:8 G4:8 F4:8 E4:8']);

test('the melody decides and not the pulse: the same notes, the same number in a bar and the same tempo, set otherwise, are given another rhythm', () => {
  const bar = (L: [number, string][]) => L.map(([d, n]) => n + ':' + d).join(' '), lean = made('meter: 4/4\ntempo: 86', [bar([[8, 'D4'], [4, 'F4'], [8, 'E4'], [4, 'G4'], [4, 'F4']]), bar([[8, 'A4'], [4, 'G4'], [8, 'F4'], [4, 'E4'], [4, 'D4']])], 16), stand = made('meter: 4/4\ntempo: 86', [bar([[4, 'D4'], [8, 'F4'], [8, 'E4'], [4, 'G4'], [4, 'F4']]), bar([[4, 'A4'], [8, 'G4'], [8, 'F4'], [4, 'E4'], [4, 'D4']])], 16);
  const a = suits(lean), b = suits(stand); assert.equal(strokes(baseId(a.fits[0].rhythm.id)), strokes('maqsum')); assert.equal(baseId(b.fits[0].rhythm.id), 'wahda'); assert.ok(a.speaks, 'the first of them speaks for its rhythm'); assert.match(a.basis, /^يطيل لحنها النغمة بعد النبضة الأولى، حيث تك المقسوم، في كل جملها/); assert.equal(a.agree[0], a.agree[1]);
  // what is heard in the melody is told: how many phrases, where it stands highest, how it goes
  assert.ok(a.read.length >= 2 && a.read.every((x) => x.endsWith('.') && !/undefined|NaN|null/.test(x)), a.read.join(' ')); assert.match(a.read[0], /^لحنها \d+ جمل/);
});
test('what a few bars show is believed less than what a whole piece shows', () => {
  const B = ['D4:8 F4:4 E4:8 G4:4 F4:4', 'A4:8 G4:4 F4:8 E4:4 D4:4'], like = (n: number) => { const s = suits(made('meter: 4/4\ntempo: 100', B, n)); return s.fits.find((f) => f.rhythm.id === 'maqsum')!.like; }; assert.ok(like(2) < like(6) && like(6) < like(24), [2, 6, 24].map(like).join()); assert.equal(suits(made('meter: 4/4\ntempo: 100', B, 2)).speaks, false);
});
test('where the sheet has no tempo one is proposed: usual for the rhythm, slower for a song than for a dance, never faster than a hand can play', () => {
  const at = (f: Feel) => { const s = suits(MAQ, { told: false, feel: f }), r = s.fits[0].rhythm; assert.ok(s.bpm >= toQuarterBpm(r, r.tempo[0]) - 2 && s.bpm <= toQuarterBpm(r, r.tempo[1]) + 2, r.id + ' ' + s.bpm); return s.bpm; }; assert.ok(at('calm') < at('lively')); const quick = made('meter: 4/4\ntempo: 80', ['D4:32 E4:32 F4:32 G4:32 A4:32 G4:32 F4:32 E4:32 '.repeat(4).trim()]); assert.ok(suits(quick, { told: false, feel: 'lively' }).bpm <= 63); assert.equal(suits(MAQ).bpm, 100);
});
test('a melody is given the cycle whose strokes carry its long notes', () => {
  assert.equal(strokes(first(MAQ)), strokes('maqsum')); assert.equal(first(WAH), 'wahda'); assert.match(suits(MAQ).basis, /حيث تك المقسوم.*وسرعتها 100 تناسبه/);
  assert.equal(first(made('meter: 2/4\ntempo: 116', ['D4:8. F4:8. G4:8', 'A4:8. G4:8. F4:8'])), 'malfuf'); assert.equal(first(made('meter: 2/4\ntempo: 104', ['D4:8. E4:16 F4:8 G4:8', 'A4:8. G4:16 F4:8 E4:8'])), 'ayyub');
  assert.equal(first(made('meter: 9/8\ntempo: 120', ['D4:4 E4:4 F4:4 G4:4.', 'A4:4 G4:4 F4:4 E4:4.'])), 'aqsaq'); assert.equal(first(made('meter: 10/8\ntempo: 60', ['D4:4. G4:4 A4:4 Bb4:4.', 'A4:4. G4:4 F4:4 D4:4.'])), 'samai_thaqil');
  const three = suits(made('meter: 9/8\ntempo: 90', ['D4:4. E4:4. F4:4.', 'G4:4. F4:4 E4:8 D4:4.'])), like = (id: string) => three.fits.find((f) => f.rhythm.id === id)!.like; assert.ok(like('plain:9/8') > like('aqsaq'), 'the melody itself goes three times three'); assert.ok(three.few.some((f) => f.rhythm.id === 'plain:9/8'), 'three times three is offered beside the aqsaq');
});
test('for each cycle of 4/4 and 2/4 a melody made on it brings its own strokes among the first three', () => {
  for (const m of [[4, 4], [2, 4]] as Meter[]) for (const r of LIBRARY.filter((x) => (x.region === 'mashriq') && x.beat !== 72 && cycleTicks(x) === barTicksOf(m))) {
    const at = [...r.base].map((c, i) => (c === '.' ? -1 : slotTick({ ...r, swing: 0.5 }, i))).filter((t) => t >= 0), ends = [...at.slice(1), barTicksOf(m)], NAME: Record<number, string> = { 12: '16', 24: '8', 36: '8.', 48: '4', 72: '4.', 96: '2' }; if (!at.every((t, i) => NAME[ends[i] - t])) continue;
    const bar = at.map((t, i) => 'DEFGAB'[i % 6] + '4:' + NAME[ends[i] - t]).join(' '), p = made('meter: ' + m.join('/') + '\ntempo: ' + Math.round(r.tempo[2]), [bar, bar.replace('D4', 'A4')]), top = suits(p).few.slice(0, 3).map((f) => f.rhythm);
    assert.ok(top.some((x) => x.id === r.id || strokes(x.id) === strokes(r.id) || suits(p).fits.find((f) => f.rhythm.id === x.id)!.like >= suits(p).fits.find((f) => f.rhythm.id === r.id)!.like - 0.12), r.id + ' -> ' + top.map((x) => x.id));
  }
});
test('what the title or the sheet names stands above the rest, and is said in its own words', () => {
  const ten = ['D4:4. G4:4 A4:4 Bb4:4.'], t = (title: string, meter = '10/8', bars = ten) => made('title: ' + title + '\nmeter: ' + meter + '\ntempo: 60', bars, 8);
  assert.equal(first(t('سماعي بياتي')), 'samai_thaqil'); assert.match(suits(t('السماعي الثقيل حجاز')).basis, /اسمها يذكر «السماعي الثقيل»/); assert.equal(suits(t('السماعي الثقيل حجاز')).sure, 'said'); assert.notEqual(suits(t('سماعي بياتي')).sure, 'said');
  const w = t('دولاب، إيقاع وحدة', '4/4', ['D4:4 G4:4 A4:4 Bb4:4']); assert.equal(first(w), 'wahda'); assert.match(suits(w).basis, /«إيقاع وحدة»/); assert.equal(namedIn(t('لحن إسماعيل')), null); for (const x of ['وحدة وحنين', 'حلوة يا بلدي', 'موال أيوب', 'من ألحان رياض السنباطي', 'Helwa ya baladi', 'Sidi Ayoub']) assert.equal(namedIn(t(x)), null, x); assert.equal(namedIn(t('رقص بلدي'))?.ids[0], 'baladi'); assert.equal(namedIn(t('إيقاع أيوب'))?.word, 'إيقاع أيوب'); assert.equal(namedIn(t('Longa Riyad'))?.ids[0], 'fox'); assert.equal(namedIn(t('Samâi Bayâtî'))?.word, 'Samâi');
  const s = made('title: قطعة\nmeter: 4/4\ntempo: 90', ['D4:4 G4:4 A4:4 Bb4:4'], 8); s.measures[0].annot = ['مقسوم']; assert.equal(first(s), 'maqsum'); assert.match(suits(s).basis, /^النوتة تذكر «مقسوم»/);
});
test('a tempo that is not on the sheet is not used, and the character that the player gives takes its place', () => {
  const at = (bpm: number, told: boolean) => suits(EVEN, { bpm, told }).fits.map((f) => f.rhythm.id + f.p.toFixed(4)).join(); assert.equal(at(50, false), at(170, false)); assert.notEqual(at(50, true), at(170, true));
  assert.match(suits(EVEN, { told: false }).basis, /والسرعة غير مكتوبة على النوتة/); assert.doesNotMatch(suits(EVEN, { told: false }).basis, /سرعتها/); assert.ok(suits(EVEN, { told: false }).few.every((f) => f.reasons.some((r) => /هادئ|متوسط|راقص/.test(r))));
  const by = (f: Feel) => suits(EVEN, { told: false, feel: f }), q = (f: Feel) => { const r = by(f).fits[0].rhythm; return r.tempo[2] * (r.beat === 24 ? 0.5 : 1); }; assert.ok(first(EVEN, { told: false, feel: 'calm' }) !== first(EVEN, { told: false, feel: 'lively' })); assert.ok(q('calm') < q('lively')); assert.match(by('calm').basis, /الطابع الذي اخترته/);
});
test('where nothing decides it is said so, and different rhythms are offered, each once', () => {
  const s = suits(EVEN); assert.equal(s.sure, 'open'); assert.equal(s.speaks, false); assert.match(s.basis, /نغماتها متساوية فلا ترجّح إيقاعاً بعينه.*يصلح لها أيضاً/); assert.ok(new Set(s.few.map((f) => strokes(f.rhythm.id))).size >= 3);
  const few = parse('meter: 4/4\ntempo: 80\n| D4:4 r:4 F4:2 |.').piece; assert.match(suits(few).basis, /^نغماتها قليلة/); const none = parse('meter: 4/4\ntempo: 80\n| r:1 |.').piece; assert.equal(suggest(none).length, 0); assert.ok(suits(none).fits.length > 0);
  const odd = made('meter: 7/8\ntempo: 100', ['D4:4 E4:4 F4:4.', 'G4:4 F4:4 E4:4.']); assert.match(suits(odd).basis, /لكن لحنها يتكئ بين ضرباته/); assert.match(suits(made('meter: 17/8\ntempo: 90', ['D4:4. G4:4 A4:4 Bb4:4 A4:4 G4:4 F4:4 E4:4'])).basis, /لا إيقاع مسمى في المكتبة على ميزان 17\/8/);
});
test('every meter: shares that add up to one, names that come once, and cycles that meet the bar', () => {
  for (const m of [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [8, 4], [3, 8], [5, 8], [6, 8], [7, 8], [8, 8], [9, 8], [10, 8], [11, 8], [12, 8], [14, 8]] as Meter[]) {
    const p = made('meter: ' + m.join('/') + '\ntempo: 90', [('D4:' + m[1] + ' ').repeat(m[0]).trim()], 6), s = suits(p), n = m.join('/'), bt = barTicksOf(m); assert.ok(Math.abs(s.fits.reduce((a, f) => a + f.p, 0) - 1) < 1e-6, n); assert.ok(s.fits.every((f, i) => !i || f.p <= s.fits[i - 1].p + 1e-12), n);
    const N = s.few.map((f) => f.rhythm.ar + f.rhythm.region); assert.equal(new Set(N).size, N.length, n + ' ' + N); assert.ok(s.few.length >= 1 && s.few[0] === s.fits[0], n); assert.ok(s.basis.endsWith('.') && !/undefined|NaN|null/.test(s.basis + s.few.map((f) => f.reasons.join())), n + s.basis); for (const f of s.fits) { const C = cycleTicks(f.rhythm); assert.ok(C % bt === 0 || bt % C === 0, n + ' ' + f.rhythm.id); }
  }
});
test('the melody is laid over the strokes: long notes high, each stroke in its place', () => {
  const o = layOver(MAQ, rhythmById('maqsum')!)!; assert.deepEqual(o.strokes, ['D', 'T', '', 'T', 'D', '', 'T', '']); assert.deepEqual(o.weight, [0.5, 1, 0, 0.5, 1, 0, 1, 0]); assert.equal(o.per, 2);
  const two = layOver(made('meter: 2/4\ntempo: 90', ['D4:4 F4:4']), rhythmById('maqsum')!)!; assert.equal(two.weight.length, 8, 'a cycle of two bars'); const half = layOver(EVEN, rhythmById('ayyub')!)!; assert.equal(half.strokes.length, 16); assert.equal(half.strokes[8], 'D', 'a cycle of half a bar comes twice');
  assert.equal(layOver(MAQ, rhythmById('samai_thaqil')!), null); assert.equal(layOver(parse('meter: 4/4\n| r:1 |.').piece, rhythmById('maqsum')!), null); assert.ok(candidates([4, 4]).length > 10);
});
