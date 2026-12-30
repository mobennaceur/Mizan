import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { openScore, writeMidi, kindOf } from '../engine/import/index.ts';
import { importAbc } from '../engine/import/abc.ts';
import { importMusicXml } from '../engine/import/musicxml.ts';
import { type Piece, TPQ, noteFreq, parse, performance, STEP_SEMI, toText } from '../engine/score.ts';

const DIR = (process.env.MIZAN_REFS || '') + '/', has = existsSync(DIR + 'ref.json'); // a set of public scores with an independent reading, kept outside the project
/** Notes of the printed score in quarter lengths, ties merged, compared with an independent reader (music21). */
function compare(name: string, ref: any, o: { pitch: boolean; lift?: boolean }) {
  const r = openScore(new Uint8Array(readFileSync(DIR + 'files/' + name)), name), ours = performance(r.piece, { mode: 'once' }).events;
  const want = ref.seq.filter((q: any) => !q[4]);
  const mine = ours.map((e) => ({ t: e.tick / TPQ, p: 12 * (e.oct + 1) + STEP_SEMI[e.step] + e.acc / 2 }));
  const lift = mine.length && want.length ? Math.round((mine[0].p - want[0][1]) / 12) * 12 : 0, t0 = mine.length ? mine[0].t - want[0][0] : 0; let ok = 0, j = 0;
  for (const w of want) { while (j < mine.length && mine[j].t - t0 < w[0] - 0.13) j++; for (let k = j; k < mine.length && mine[k].t - t0 <= w[0] + 0.13; k++) if (Math.abs(mine[k].p - lift - w[1]) < 0.01) { ok++; break; } }
  return { ok, n: want.length, mine: mine.length, warn: r.warnings.length, bars: r.piece.measures.length };
}
for (const [kind, min] of [['x', 0.985], ['a', 0.985], ['m', 0.95]] as [string, number][]) test('real files, ' + ({ x: 'MusicXML', a: 'ABC', m: 'MIDI' } as any)[kind] + ': notes and positions match an independent reader', { skip: !has }, () => {
  const ref = JSON.parse(readFileSync(DIR + 'ref.json', 'utf8')); let ok = 0, n = 0; const bad: string[] = [];
  for (const name of Object.keys(ref).filter((k) => k[0] === kind)) {
    try { const c = compare(name, ref[name], { pitch: true }); ok += c.ok; n += c.n; if (c.ok / c.n < 0.97) bad.push(name + ' ' + c.ok + '/' + c.n + ' mine ' + c.mine); } catch (e) { bad.push(name + ' ' + (e as Error).message); n += ref[name].seq.length; }
  }
  console.log(kind, 'matched', ok, '/', n, (100 * ok / n).toFixed(2) + '%', 'weak files:', bad.length, bad.slice(0, 12).join(' | '));
  assert.ok(ok / n > min);
});
const XML = `<?xml version="1.0"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "x"><score-partwise version="3.1"><work><work-title>سماعي &amp; بياتي</work-title></work><part-list><score-part id="P1"><part-name>عود</part-name></score-part></part-list><part id="P1">
<measure number="1"><attributes><divisions>4</divisions><key><key-step>B</key-step><key-alter>-1</key-alter><key-step>E</key-step><key-alter>-0.5</key-alter><key-accidental>slash-flat</key-accidental></key><time><beats>10</beats><beat-type>8</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><direction-type><metronome><beat-unit>eighth</beat-unit><per-minute>120</per-minute></metronome></direction-type></direction><barline location="left"><repeat direction="forward"/></barline>
<note><pitch><step>D</step><octave>4</octave></pitch><duration>6</duration><type>quarter</type><dot/><notations><technical><down-bow/></technical></notations></note><note><pitch><step>E</step><alter>-0.5</alter><octave>4</octave></pitch><duration>2</duration><type>eighth</type><notations><technical><up-bow/></technical></notations></note><note><rest/><duration>4</duration><type>quarter</type></note><note><pitch><step>F</step><octave>4</octave></pitch><duration>8</duration><type>half</type><tie type="start"/></note></measure>
<measure number="2"><note><pitch><step>F</step><octave>4</octave></pitch><duration>4</duration><type>quarter</type><tie type="stop"/></note><note><pitch><step>B</step><alter>-1</alter><octave>4</octave></pitch><duration>16</duration><type>whole</type></note><barline location="left"><ending number="1" type="start"/></barline><barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline></measure>
<measure number="3"><attributes><time><beats>6</beats><beat-type>8</beat-type></time></attributes><barline location="left"><ending number="2" type="start"/></barline><note><pitch><step>A</step><octave>4</octave></pitch><duration>12</duration><type>half</type><dot/></note><barline location="right"><bar-style>light-heavy</bar-style><ending number="2" type="stop"/></barline></measure></part></score-partwise>`;
test('MusicXML with half-flats, picking signs, ties, endings and a change of meter', () => {
  const r = openScore(strToU8(XML), 'x.musicxml'), p = r.piece; assert.equal(p.title, 'سماعي & بياتي'); assert.deepEqual(p.key, { B: -2, E: -1 }); assert.deepEqual(p.meter, [10, 8]); assert.equal(p.bpm, 60);
  assert.deepEqual(r.warnings, []); assert.equal(p.measures[0].notes[1].acc, -1); assert.equal(p.measures[0].notes[0].pick, 'd'); assert.equal(p.measures[0].notes[1].pick, 'u'); assert.deepEqual(p.measures[2].meter, [6, 8]);
  assert.deepEqual(p.formSegs, [[0, 1], [0, 0], [2, 2]]); assert.equal(performance(p).events.filter((e) => e.cont.length).length, 1);
  const z = zipSync({ 'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="s.xml"/></rootfiles></container>'), 's.xml': strToU8(XML) });
  assert.equal(openScore(z, 'a.mxl').text, r.text);
});
test('a piece survives the way to MIDI and back, quarter tones and triplets included', () => {
  const src = parse('title: t\nmeter: 4/4\nkey: Bb Ek\ntempo: 92\n| D4:4 Ek4:8 F4:8 G4:4. A4:8 | (3 Bb4:8 A4:8 G4:8 F4:4 Ek4:2 | D4:8 r:8 D4:4 C4:16 D4:16 Ek4:8 F4:4 | D4:1 |').piece;
  { const w = writeMidi(performance(src), 92, [4, 4]), at = w.findIndex((v, k) => v === 0xc0 && w[k + 1] === 24 && w[k - 1] === 0); assert.ok(at > 0 && at < w.findIndex((v, k) => v === 0x90 && k > 30), 'the file would be played on a piano'); }
  const perf = performance(src), r = openScore(writeMidi(perf, 92, [4, 4], 'سماعي'), 'b.mid'), back = performance(r.piece);
  assert.equal(r.piece.title, 'سماعي'); assert.equal(r.piece.bpm, 92);
  assert.deepEqual(back.events.map((e) => [e.tick, e.step, e.acc, e.oct]), perf.events.map((e) => [e.tick, e.step, e.acc, e.oct]));
  assert.equal(r.piece.maqam.includes('بياتي'), true); assert.deepEqual(r.piece.key, { B: -2, E: -1 });
});
test('ABC with quarter tones, endings, triplets and broken rhythm', () => {
  const r = openScore(strToU8('X:1\nT:Test\nM:6/8\nL:1/8\nQ:3/8=100\nK:Dmin _/e\n|: d3 e2f | (3efg a>b c\' |1 d6 :|2 [df]6 |]\n'), 't.abc'), p = r.piece;
  assert.equal(p.bpm, 150); assert.deepEqual(p.key, { B: -2, E: -1 }); assert.equal(p.measures.length, 4); assert.deepEqual(p.formSegs, [[0, 2], [0, 1], [3, 3]]);
  assert.equal(p.measures[1].notes[3].den, 8); assert.equal(p.measures[1].notes[3].dots, 1); assert.equal(p.measures[1].notes[4].acc, -2); assert.equal(p.measures[3].notes[0].step, 'F');
});
test('file kinds are told from their first bytes, and unknown files are refused with a reason', () => {
  assert.equal(kindOf('a.pdf', '', strToU8('%PDF-1.4')), 'pdf'); assert.equal(kindOf('IMG_1.mov', 'video/quicktime', Uint8Array.from([0, 0, 0, 20, 102, 116, 121, 112, 113, 116, 32, 32])), 'video');
  assert.equal(kindOf('IMG.HEIC', '', Uint8Array.from([0, 0, 0, 24, 102, 116, 121, 112, 104, 101, 105, 99])), 'image'); assert.equal(kindOf('v.m4a', 'audio/x-m4a', Uint8Array.from([0, 0, 0, 24, 102, 116, 121, 112, 77, 52, 65, 32])), 'audio');
  assert.throws(() => openScore(strToU8('hello world'), 'a.txt'), /صيغة غير مدعومة/); assert.throws(() => openScore(strToU8('<score-partwise></score-partwise>'), 'a.xml'));
});
test('ornaments, marks, loudness, slurs and small notes of a file are kept, on their notes', () => {
  const S = (p: Piece) => p.measures.flatMap((m, mi) => m.notes.flatMap((n) => { const o = [n.dyn, n.hair, n.orn, n.mark, n.slur, n.pick, ...(n.grace || []).map((g) => "'" + g.step + g.oct)].filter(Boolean); return o.length ? [mi + 1 + ' ' + (n.step || 'r') + (n.oct ?? '') + ' ' + o.join(' ')] : []; }));
  const abc = importAbc('X:1\nT:try\nM:4/4\nL:1/8\nK:Dm\n!p!(DE FG) !trill!A2 .G.F | {de}f2 !fermata!e2 Tu"4"d3 H|]\n').piece; assert.deepEqual(S(abc), ['1 D4 p a', '1 G4 z', '1 A4 tr', '1 G4 st', '1 F4 st', "2 F5 'D5 'E5", '2 E5 fe', '2 D5 tr fe u']);
  const n = (s: string, x = '', grace = false) => `<note>${grace ? '<grace/>' : ''}<pitch><step>${s}</step><octave>5</octave></pitch>${grace ? '' : '<duration>1</duration>'}<voice>1</voice><type>quarter</type>${x ? '<notations>' + x + '</notations>' : ''}</note>`, dir = (x: string) => `<direction><direction-type>${x}</direction-type></direction>`;
  const xml = importMusicXml(`<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>oud</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${dir('<dynamics><mf/></dynamics>')}${n('G', '<slur type="start" number="1"/><ornaments><trill-mark/></ornaments>')}${n('A', '', true)}${n('B', '<slur type="stop" number="1"/><articulations><staccato/></articulations>')}${dir('<wedge type="crescendo"/>')}${n('C', '<fermata/>')}${n('D', '<articulations><accent/></articulations>')}${dir('<dynamics><f/></dynamics>')}</measure><measure number="2">${n('E')}</measure></part></score-partwise>`).piece;
  assert.deepEqual(S(xml), ['1 G5 mf tr a', "1 B5 st z 'A5", '1 C5 cr fe', '1 D5 ac', '2 E5 f']); for (const p of [abc, xml]) assert.deepEqual(S(parse(toText(p)).piece), S(p), 'lost on the way through the text');
});
test('a small note under an octave line is written and sounds with the note it leads to', () => {
  const n = (s: string, o: number, grace = false) => `<note>${grace ? '<grace/>' : ''}<pitch><step>${s}</step><octave>${o}</octave></pitch>${grace ? '' : '<duration>2</duration>'}<voice>1</voice><type>half</type></note>`, os = (type: string) => `<direction><direction-type><octave-shift type="${type}" size="8"/></direction-type></direction>`;
  const p = importMusicXml(`<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>oud</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${os('down')}${n('D', 6, true)}${n('E', 6)}${os('stop')}${n('D', 5, true)}${n('E', 5)}</measure></part></score-partwise>`).piece;
  for (const q of [p, parse(toText(p)).piece]) { const [a, b] = q.measures[0].notes; assert.deepEqual([a.oct, a.ott, a.grace![0].oct, b.oct, b.ott, b.grace![0].oct], [5, 1, 5, 5, undefined, 5]); const [e, f] = performance(q).events; assert.ok(Math.abs(e.freq / f.freq - 2) < 1e-6); assert.ok(Math.abs(e.grace![0] / f.grace![0] - 2) < 1e-6); assert.ok(e.grace![0] < e.freq && e.grace![0] > e.freq * 0.85); }
});
test('the clef of a MusicXML file is kept, and with it how high the notes sound', () => {
  const xml = (clef: string, step: string, oct: number) => `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>x</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>${clef}</attributes><note><pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>`;
  const of = (clef: string, step: string, oct: number) => { const p = parse(toText(importMusicXml(xml(clef, step, oct)).piece)).piece, n = p.measures[0].notes[0]; return [p.clef, n.step! + n.oct, Math.round(noteFreq(n, p.transpose))].join(' '); };
  assert.equal(of('<clef><sign>F</sign><line>4</line></clef>', 'A', 2), 'F A2 110'); assert.equal(of('<clef><sign>C</sign><line>3</line></clef>', 'A', 3), 'C A3 220'); assert.equal(of('<clef><sign>G</sign><line>2</line></clef>', 'A', 4), 'G A4 220'); assert.equal(of('<clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>', 'A', 3), 'G8 A4 220');
});
test('the note that a tempo counts is kept from the file', () => { const m = parse(toText(importMusicXml(XML).piece)).piece; assert.deepEqual([m.bpm, m.beat], [60, [8, 0]]); const a = parse(toText(importAbc('X:1\nT:t\nM:6/8\nL:1/8\nQ:3/8=60\nK:D\nDEF GAB |]').piece)).piece; assert.deepEqual([a.bpm, a.beat], [90, [4, 1]]); const b = parse(toText(importAbc('X:1\nT:t\nM:4/4\nL:1/4\nQ:1/4=72\nK:D\nDEFG |]').piece)).piece; assert.deepEqual([b.bpm, b.beat], [72, undefined]); });
