/* A key that changes on the way: where it is seen, which notes follow it, how it is written, drawn and corrected. */
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { type KeyLine, type KeySign, keyOf, planKeys } from '../engine/keys.ts'; import { type Acc, keysOf, parse, performance, reclef, setKey, toText } from '../engine/score.ts'; import { importAbc } from '../engine/import/abc.ts'; import { importMusicXml } from '../engine/import/musicxml.ts'; import { engrave } from '../engine/engrave.ts'; import { mend } from '../engine/unsure.ts'; import { excerpt } from '../engine/drills.ts'; import { rekey } from '../engine/reader.ts';
const K = ['2', '-2', '-1', '1'], s = (l: string, a: Acc, p = 0.95, u = 7): KeySign => ({ l, u, p, k: K.map((x) => (x === String(a) ? 0.97 : 0.01)) }), line = (head: KeySign[], later: KeyLine['later'] = []): KeyLine => ({ says: true, head, later }), none = () => [], keys = (L: KeyLine[], bare: (i: number) => number[] = none) => planKeys(L, bare).parts.map((P) => P.map((q) => Object.entries(q.key).map(([l, a]) => l + a).join(' ')).join(' / '));
const bes = () => [s('B', -2), s('E', -2)], b = () => [s('B', -2)];

test('one sign that is read badly on one line changes nothing, and the line is asked about when it speaks plainly', () => {
  assert.deepEqual(keys([line(bes()), line([s('B', -2)]), line(bes()), line(bes())]), ['B-2 E-2', 'B-2 E-2', 'B-2 E-2', 'B-2 E-2']); const o = planKeys([line(bes()), line([s('B', -2)]), line(bes()), line(bes())], none).odd; assert.deepEqual(o.map((q) => [q.line, q.key]), [[1, { B: -2 }]]);
  assert.deepEqual(planKeys([line(bes()), line([s('B', -2), s('E', -2, 0.4)]), line(bes())], none).odd, []); // a faint sign is no other key
});
test('a new key holds from its own bar line on, and a key that is announced at the end of a line from the next line', () => {
  assert.deepEqual(keys([line(bes()), line(bes(), [{ bar: 40, signs: b(), end: false }]), line(b()), line(b())]), ['B-2 E-2', 'B-2 E-2 / B-2', 'B-2', 'B-2']);
  assert.deepEqual(keys([line(bes()), line(bes(), [{ bar: 90, signs: [s('F', 2), s('C', 2)], end: true }]), line([s('F', 2), s('C', 2)])]), ['B-2 E-2', 'B-2 E-2', 'F2 C2']);
  // on the last line nothing but the signs themselves says what the key is
  assert.deepEqual(keys([line(b()), line(b(), [{ bar: 40, signs: [s('B', -1), s('E', -1)], end: false }])]), ['B-2', 'B-2 / B-1 E-1']);
});
test('signs that are only taken away: at the bar line behind which naturals stand, or else at the next line', () => { assert.deepEqual(keys([line(bes()), line(bes()), line(b()), line(b())], (i) => (i === 1 ? [33] : [])), ['B-2 E-2', 'B-2 E-2 / B-2', 'B-2', 'B-2']); assert.deepEqual(keys([line(bes()), line(bes()), line([]), line([])]), ['B-2 E-2', 'B-2 E-2', '', '']); });
test('a half-flat and a flat are told by all the lines of a stretch together, and lines without a clef say nothing', () => { const half = { ...s('E', -1), k: [0, 0.6, 0.4, 0] }; assert.deepEqual(keys([line([s('B', -2), s('E', -1)]), line([s('B', -2), half]), line([s('B', -2), s('E', -1)])]), Array(3).fill('B-2 E-1')); assert.deepEqual(keys([line(bes()), { says: false, head: [], later: [] }, { says: false, head: [], later: [] }]), Array(3).fill('B-2 E-2')); });
test('a new key that differs only by the stroke of a half-flat, and that nothing announces, is followed and asked about', () => { const o = planKeys([line([s('B', -1), s('E', -1)]), line([s('B', -1), s('E', -1)]), line([s('B', -2), s('E', -1)]), line([s('B', -2), s('E', -1)])], none); assert.deepEqual(o.parts.map((P) => P[0].key.B), [-1, -1, -2, -2]); assert.deepEqual(o.odd.map((q) => [q.line, q.key, q.whole]), [[2, { B: -1, E: -1 }, true]]); });
test('a sign that is hardly seen counts when the plain ones cannot stand without it', () => { assert.deepEqual(keyOf([s('F', 2, 0.3), s('C', 2)]), { F: 2, C: 2 }); assert.deepEqual(keyOf([s('F', 2), s('C', 2, 0.3)]), { F: 2 }); });

const T = 'meter: 2/4\nkey: Bb Eb\n| D4:4 Eb4:4 | [k=Bb] E4:4 Bb4:4 || [k=] B4:4 E4:4 | F#4:4 E4:4 |.';
test('the text keeps every key, and each bar knows its own', () => {
  const p = parse(T).piece; assert.deepEqual(keysOf(p), [{ B: -2, E: -2 }, { B: -2 }, {}, {}]); assert.equal(toText(parse(toText(p)).piece), toText(p)); assert.match(toText(p), /\[k=Bb\] E4/); assert.match(toText(p), /\[k=\] B4/); assert.deepEqual(performance(p).events.map((e) => e.acc), [0, -2, 0, -2, 0, 0, 2, 0]);
  reclef(p, 'F'); assert.deepEqual(keysOf(p).map((k) => Object.keys(k).length), [2, 1, 0, 0]);
});
test('the ornament of a note takes its neighbours from the key of its bar', () => { const p = parse('meter: 2/4\nkey: Bb Eb\n| D5:4!tr D5:4 || [k=] D5:4!tr D5:4 |.').piece, [a, , c] = performance(p).events; assert.ok(Math.abs(1200 * Math.log2(a.up! / a.freq) - 100) < 1 && Math.abs(1200 * Math.log2(c.up! / c.freq) - 200) < 1, a.up + ' ' + c.up); });
test('it is drawn where it begins: naturals for what goes, and the whole key at the head of the next line', () => {
  const p = parse(T).piece, one = engrave(p, { sp: 9, width: 1000 }).svg; assert.equal(one.match(/class="turn"/g)?.length, 2); const narrow = engrave(p, { sp: 9, width: 240 }); assert.ok(narrow.systems.length > 1);
  const flats = (t: string) => { const e = engrave(parse(t).piece, { sp: 9, width: 1000 }).svg; return e.length; }; assert.ok(flats(T) !== flats(T.replace('[k=Bb] ', '')));
});
test('a key is changed by hand from any bar on, up to the next change, and the notes follow', () => {
  const p = parse('meter: 2/4\nkey: Bb\n| Bb4:4 E4:4 | Bb4:4 E4:4 | Bb4:4 E4:4 |.').piece; setKey(p, 1, { B: -2, E: -1 }); assert.deepEqual(p.measures.map((m) => m.notes.map((n) => n.acc)), [[-2, 0], [-2, -1], [-2, -1]]); setKey(p, 2, {}); assert.deepEqual(p.measures.map((m) => m.notes.map((n) => n.acc)), [[-2, 0], [-2, -1], [0, 0]]); setKey(p, 1, { B: -1 }); assert.deepEqual(p.measures.map((m) => m.notes.map((n) => n.acc)), [[-2, 0], [-1, 0], [0, 0]]); setKey(p, 1, null); assert.deepEqual([p.measures[1].key, p.measures[1].notes.map((n) => n.acc)], [undefined, [-2, 0]]);
  assert.deepEqual(parse(rekey(T, { E: -1 })).piece.measures.map((m) => m.notes.map((n) => n.acc)), [[0, -1], [0, -2], [0, 0], [2, 0]]); // the key of the first stretch, not of the others
  const q = parse('meter: 2/4\nkey: Bb Eb\n| Bb4:4 Eb4:4 | Bb4:4 Eb4:4 | Bb4:4 Eb4:4 |.').piece; mend(q, { bar: 1, why: '', kind: 'key' }, { key: { B: -2 }, to: 1 }); assert.deepEqual(q.measures.map((m) => m.notes.map((n) => n.acc)), [[-2, -2], [-2, 0], [-2, -2]]); assert.deepEqual(keysOf(q), [{ B: -2, E: -2 }, { B: -2 }, { B: -2, E: -2 }]);
});
test('an exercise cut out of a later stretch has the key of that stretch', () => { const p = parse(excerpt(parse(T).piece, 2, 3)).piece; assert.deepEqual([p.key, p.measures.map((m) => m.key)], [{}, [undefined, undefined]]); assert.deepEqual(parse(excerpt(parse(T).piece, 1, 1)).piece.key, { B: -2 }); });
test('files: MusicXML and ABC', () => {
  const abc = importAbc('X:1\nM:2/4\nL:1/4\nK:Gm\nB e|B e||\nK:Dm\nB e|[K:C]B e|]\n').piece; assert.deepEqual(keysOf(abc), [{ B: -2, E: -2 }, { B: -2, E: -2 }, { B: -2 }, {}]); assert.deepEqual(abc.measures.map((m) => m.notes.map((n) => n.acc)), [[-2, -2], [-2, -2], [-2, 0], [0, 0]]);
  const m = (n: number, k: string) => `<measure number="${n}">${k === '' ? '' : `<attributes>${n === 1 ? '<divisions>1</divisions>' : ''}<key><fifths>${k}</fifths></key>${n === 1 ? '<time><beats>1</beats><beat-type>4</beat-type></time>' : ''}</attributes>`}<note><pitch><step>B</step>${n < 3 ? '<alter>-1</alter>' : ''}<octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure>`; const x = importMusicXml(`<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>x</part-name></score-part></part-list><part id="P1">${m(1, '-2')}${m(2, '')}${m(3, '0')}</part></score-partwise>`).piece; assert.deepEqual(keysOf(x), [{ B: -2, E: -2 }, { B: -2, E: -2 }, {}]);
});
