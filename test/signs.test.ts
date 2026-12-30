/* Signs of professional notation: written, read back, counted, sounded and drawn. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { type ScoreNote, barTicksOf, lengthOf, noteFreq, parse, performance, retick, strokesOf, toText, writtenCents } from '../engine/score.ts';
import { engrave } from '../engine/engrave.ts'; import { groupsOf } from '../engine/pulse.ts'; import { bendAt, playerOf } from '../engine/voice.ts'; import { pianistOf } from '../engine/piano.ts';
const H = 'title: t\nmeter: 4/4\ntempo: 60\n', P = (s: string, h = H) => parse(h + s), notes = (s: string) => P(s).piece.measures.flatMap((m) => m.notes);

test('every accidental from a double flat to a double sharp is written, read back and tuned in quarter tones', () => {
  const W: [string, number][] = [['bb', -200], ['bk', -150], ['b', -100], ['k', -50], ['', 0], ['+', 50], ['#', 100], ['#+', 150], ['##', 200]], base = writtenCents({ step: 'A', acc: 0, oct: 4 });
  for (const [w, c] of W) { const q = P('| A' + w + '4:1 |'), n = q.piece.measures[0].notes[0]; assert.deepEqual(q.warnings, [], w); assert.equal(writtenCents(n) - base, c, 'A' + w); assert.equal(toText(q.piece).includes('A' + w + '4:1'), true, w); }
  assert.deepEqual(Object.values(P('| B4:1 |', 'key: Bbb Ebk F## C#+\n' + H).piece.key), [-4, -3, 4, 3]);
});
test('groups of any number fill exactly the time they stand in, with whole ticks', () => {
  for (const [g, n, den, want] of [['(5', 5, 16, 48], ['(6', 6, 16, 48], ['(7', 7, 16, 48], ['(9', 9, 16, 96], ['(10', 10, 32, 48], ['(11', 11, 16, 96], ['(2', 2, 8, 72], ['(4', 4, 8, 72], ['(5/6', 5, 8, 144], ['(3', 3, 8, 48], ['(7', 7, 32, 24], ['(13', 13, 32, 48]] as const) {
    const L = notes('| ' + g + Array(n).fill('D5:' + den).join(' ') + ' |'); assert.equal(L.reduce((a, x) => a + x.ticks, 0), want, g + ' of 1/' + den); const t = L.map((x) => x.ticks); assert.ok(Math.max(...t) - Math.min(...t) <= 1, g + ': even'); }
  const q = P('| (5D5:16 E5 F5 G5 A5 (3D5:8 E5 F5 (3:2D5:4 E5:8 (7/6:7D5:16 E5 F5 G5 A5 B5 C6 |').piece, a = toText(q); assert.equal(toText(parse(a).piece), a); assert.match(a, /\(5 D5/); assert.match(a, /\(3:2 D5/); assert.match(a, /\(7\/6 D5/);
});
test('sixty-fourths and shorter: a bar of them still adds up', () => {
  assert.equal(notes('| ' + Array(64).fill('D5:64').join(' ') + ' |').reduce((a, n) => a + n.ticks, 0), 192); assert.equal(P('| ' + Array(128).fill('D5:128').join(' ') + ' |').warnings.length, 0); assert.equal(P('| D5:128 E5:64 F5:128 D5:32 D5:16 D5:8 D5:2. |').warnings.length, 0);
  const L = notes('| (5D5:16 E5 F5 G5 A5 D5:4 |'); L.forEach((n) => { n.ticks = 0; }); retick(L as ScoreNote[]); assert.equal(L.reduce((a, n) => a + n.ticks, 0), 96); assert.equal(Math.round(lengthOf(L[0]) * 10) / 10, 9.6);
});
test('chords, octave lines, slides, breaths and strokes through the stem reach the sound', () => {
  const perf = performance(P('| D5^A4^F4:4 E5:4@8= A5:4, G5:4!ra,, | D5:2!rb E5:2!tm | F5:4!xh G5:4!sm A5:2!ts |').piece), E = perf.events; assert.equal(E[0].low!.length, 2); assert.ok(Math.abs(E[0].low![0] / E[0].freq - 2 ** (-5 / 12)) < 1e-9);
  assert.ok(Math.abs(E[1].freq / noteFreq({ step: 'E', oct: 5, acc: 0 }) - 2) < 1e-9, 'an octave higher than written'); assert.equal(E[1].to, E[2].freq, 'slides to the next tone'); assert.equal(E[2].breath, ','); assert.equal(E[3].rep, 2); assert.equal(perf.holds.length, 1); assert.equal(E[4].rep, 8, 'two strokes on a half note: eight sixteenths');
  const s = strokesOf(E[4], 2); assert.equal(s.length, 8); assert.ok(s.every((x, i) => Math.abs(x.t - i * 0.25) < 1e-9)); assert.ok(strokesOf(E[2], 1)[0].d < 1 && strokesOf(E[2], 1)[0].d > 0.7); const cut = strokesOf(E[6], 1)[0], sharp = strokesOf(E[7], 1)[0], por = strokesOf(E[8], 1)[0]; assert.ok(cut.d < sharp.d && sharp.d < por.d);
});
test('many bars of rest are one sign on the page and as many bars in time', () => {
  const p = P('| [r8] ' + Array(8).fill('r:1').join(' | ') + ' | D5:1 |').piece; assert.equal(p.measures.length, 9); assert.equal(p.measures[0].multi, 8); assert.equal(performance(p).totalTicks, 9 * 192); const e = engrave(p, { width: 600 }); assert.equal((e.svg.match(/class="multi"/g) || []).length, 1); assert.equal(e.systems[0].bars.length, 9); assert.match(toText(p), /\[r8\]/);
});
test('a meter with its grouping is kept, and counted as it is grouped', () => {
  const p = P('| D5:8 E5 F5 G5 A5 G5 F5 E5 |', 'meter: 3+2+3/8\n').piece; assert.deepEqual([...p.meter], [8, 8]); assert.deepEqual(p.meter.g, [3, 2, 3]); assert.deepEqual(groupsOf(p.meter), [72, 48, 72]); assert.equal(barTicksOf(p.meter), 192); assert.match(toText(p), /meter: 3\+2\+3\/8/); assert.deepEqual(P('| [17/8] D5:1 D5:8 | [19/16] D5:4 |').piece.measures.map((m) => m.meter.join('/')), ['17/8', '19/16']);
});
test('every new sign is drawn', () => {
  const e = engrave(P('| D5^E5^A4:4 E5:4@8= A5:4, G5:4!ra | D5:64 E5 F5 G5 r:16 F##4:8 (5D5:16 E5 F5 G5 A5 Bbb4:2 | F5:4!xh G5:4!dh A5:4!at Abk4:4!hm |').piece, { width: 700 }), n = (r: RegExp) => (e.svg.match(r) || []).length;
  assert.equal(n(/class="ott"/g), 1); assert.equal(n(/class="gl"/g), 1); assert.equal(n(/class="br"/g), 1); assert.equal(n(/class="sl"/g), 1); assert.ok(!/NaN|undefined/.test(e.svg)); assert.equal(e.boxes.length, 4 + 5 + 1 + 5 + 1 + 4);
});
test('the accidental of a small note is printed small before it, and holds for the rest of the bar', () => {
  // how many naturals and half-flats are printed, full and small: the scale of a small one is .62 of a full one
  const signs = (s: string) => { const svg = engrave(P(s, H + 'key: Ek\n').piece, { width: 900, tempo: false, time: false }).svg, k = [...svg.matchAll(/scale\(([\d.]+) -/g)].map((m) => +m[1]), full = Math.max(...k); return { small: k.filter((x) => Math.abs(x / full - 0.62) < 0.01).length, all: k.length }; };
  const bare = signs("| 'F5 D5:4 F5:4 F5:4 F5:4 |"), own = signs("| 'E5 D5:4 E5:4 E5:4 E5:4 |"), back = signs("| 'E5 D5:4 Ek5:4 Ek5:4 Ek5:4 |"), key = signs("| 'Ek5 D5:4 Ek5:4 Ek5:4 Ek5:4 |");
  assert.equal(bare.small, 1); assert.deepEqual(own, { small: 2, all: bare.all + 1 }, 'the small natural, and none before the notes after it'); assert.deepEqual(back, { small: 2, all: bare.all + 2 }, 'the small natural, and the half-flat that takes it back'); assert.deepEqual(key, bare);
});
test('an oud plays them: strokes on the stem, struck chords, a slide that ends on the next tone', () => {
  const perf = performance(P('| D5^A4:4 G4:4= A4:4 G5:4!ra | D5:2!rb E5:4, F5:4!xh |').piece), o = playerOf(perf, [], []), spt = 60 / 60 / 48, S = perf.events.map((_, i) => o.strokes(i, spt));
  assert.equal(S[0].filter((s) => Math.abs(s.f - perf.events[0].low![0]) < 0.01).length >= 1, true, 'the second tone of the chord'); const g = S[1].find((s) => s.glide)!; assert.ok(Math.abs(g.glide! - 200) < 0.01); assert.ok(Math.abs(bendAt(g, g.d) - 2 ** (200 / 1200)) < 1e-9 && Math.abs(bendAt(g, g.d - g.last! - 0.01) - 1) < 1e-9, 'it stays on its tone and then slides'); assert.equal(S[2][0].touch, 'slur');
  assert.equal(S[3].length, 2); assert.equal(S[4].length, 8); assert.ok(S[5][0].d < 0.9); assert.ok(S[6][0].d <= 0.09 && S[6][0].damp);
  const k = pianistOf(perf, []).strokes(0, spt); assert.equal(k.length, 2);
});
