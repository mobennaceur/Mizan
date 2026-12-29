/* The loudness of a sheet: what a sign means for the notes after it, where a hairpin leads, and what is left of both when the music goes back. */
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { hairpins, loudness } from '../engine/loud.ts'; import { TPQ, parse, performance, toText } from '../engine/score.ts'; import { importAbc } from '../engine/import/abc.ts'; import { importMusicXml } from '../engine/import/musicxml.ts'; import { engrave } from '../engine/engrave.ts'; import { addHairs } from '../engine/form.ts'; import { mixdown } from '../app/jobs.ts';
const T = (s: string) => parse('meter: 4/4\n' + s).piece, L = (s: string) => loudness(T(s).measures).map((m) => m.map((v) => +v.toFixed(2)));

test('a hairpin leads to the sign at its end, note by note', () => {
  const [a, b] = L('| D4:4!p!cr E4:4 F4:4 G4:4 | A4:4!f G4:4 F4:4 E4:4 |.'); assert.equal(a[0], 0.6); assert.equal(b[0], 1.2); assert.ok(a[1] > a[0] && a[2] > a[1] && a[3] > a[2] && a[3] < 1.2, String(a)); assert.deepEqual(b.slice(1), [1.2, 1.2, 1.2]);
  const steps = [a[1] / a[0], a[2] / a[1], a[3] / a[2], b[0] / a[3]]; assert.ok(Math.max(...steps) - Math.min(...steps) < 0.03, 'uneven: ' + steps);
  const [c, d] = L('| D4:4!f!de E4:4 F4:4 G4:4 | A4:4!p G4:4 F4:4 E4:4 |.'); assert.ok(c[1] < c[0] && c[3] < c[1] && c[3] > 0.6 && d[0] === 0.6, c + ' ' + d);
});
test('without a sign it is one step, and no more, however long the piece goes on', () => {
  const up = L('| D4:4!cr E4:4 F4:4 G4:4!eh | A4:4 G4:4 F4:4 E4:4 | D4:4 D4:4 D4:4 D4:4 | D4:1 |.').flat(); assert.equal(Math.max(...up), 1.35); assert.equal(up[3], 1.35); assert.equal(up.at(-1), 1.35);
  const down = L('| D4:4!de E4:4 F4:4 G4:4!eh | A4:4 G4:4 F4:4 E4:4 |' + ' D4:1 |'.repeat(30) + '.').flat(); assert.equal(Math.min(...down), 0.74); assert.equal(down.at(-1), 0.74);
  // read before the ends were: it ends with its bar
  const old = L('| D4:4 E4:4!de F4:4 G4:4 | A4:4 G4:4 F4:4 E4:4 | D4:1 |.').flat(); assert.equal(old[0], 1); assert.equal(old[3], 0.74); assert.equal(old.at(-1), 0.74);
});
test('growing and fading again comes back to where it was', () => { const v = L('| D4:4!cr E4:4 F4:4!de G4:4!eh | A4:1 |.').flat(); assert.deepEqual([v[0], v[2], v[3], v[4]], [1, 1.35, 1, 1]); });
test('hairpins of one kind, one after the other, are waves and do not add up', () => {
  const v = L('| D4:4 E4:4!de F4:4 G4:4!eh | A4:4 G4:4 F4:4 E4:4 | D4:4 E4:4!de F4:4 G4:4!eh | A4:4 G4:4 F4:4 E4:4 | D4:4 E4:4!de F4:4 G4:4!eh |.'); assert.deepEqual(v[1], [0.74, 0.74, 0.74, 0.74]); assert.equal(v[2][0], 1); assert.equal(v[2][3], 0.74); assert.equal(v[4][0], 1); assert.equal(v[4][3], 0.74);
});
test('a part that begins anew begins as loud as the sheet says', () => { const v = L('| D4:4!p E4:4!cr F4:4 G4:4!eh | A4:1 || D4:1 | D4:1 |.'); assert.equal(v[1][0], 0.81); assert.equal(v[2][0], 0.6); const w = L('|: D4:4!de E4:4 F4:4 G4:4!eh :| A4:1 | D4:4 E4:4!p F4:2 |.'); assert.deepEqual([w[0][3], w[1][0], w[2][0], w[2][1]], [0.74, 1, 1, 0.6]); });
test('whoever comes back plays what is printed there', () => {
  const p = T('| D4:4 E4:4 F4:4 G4:4 | A4:4!ff G4:4 F4:4 E4:4 | D4:1 {D.C. al Fine} |.\n').measures; assert.equal(loudness(p)[0][0], 1);
  const f = performance(T('|: D4:4 E4:4!p F4:4 G4:4 | A4:4!ff G4:4 F4:4 E4:4 :|')), at = (bar: number, ni: number) => f.events.find((e) => e.bar === bar && e.ni === ni)!.v ?? 1; assert.deepEqual([at(0, 0), at(0, 1), at(1, 0), at(2, 0), at(2, 1), at(3, 0)], [1, 0.6, 1.45, 1, 0.6, 1.45]);
});
test('a second ending goes on from where the first one did', () => { const v = L('|: D4:4!p E4:4 F4:4 G4:4 | {1.} A4:4!ff G4:4 F4:4 E4:4 :| {2.} D4:1 |.'); assert.equal(v[1][0], 1.45); assert.equal(v[2][0], 0.6); });
test('sf stands for its own note, fp is soft from the next one on', () => { const f = performance(T('| D4:4 E4:4!sf F4:4 G4:4!fp | A4:1 |.')).events.map((e) => +(e.v ?? 1).toFixed(2)); assert.deepEqual(f, [1, 1.5, 1, 1.3, 0.6]); });
test('both ends come through the text, a music file and ABC, and are drawn', () => {
  const p = T('| D4:4!p!cr E4:4 F4:4 G4:4 | A4:4!f G4:4!de F4:4 E4:4!eh | D4:1 |.'), H = [{ k: 'cr', from: [0, 0], to: [1, 0], short: true }, { k: 'de', from: [1, 1], to: [1, 3], short: false }]; assert.deepEqual(hairpins(p.measures), H); assert.deepEqual(hairpins(parse(toText(p)).piece.measures), H);
  const abc = importAbc('X:1\nM:4/4\nL:1/4\nK:C\n!p!!<(!D E F !<)!G|!f!A !>(!G F !>)!E|D4|]\n').piece; assert.deepEqual(hairpins(abc.measures).map((h) => [h.k, h.from, h.to]), H.map((h) => [h.k, h.from, h.to]));
  const nt = (s: string) => `<note><pitch><step>${s}</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>`, dir = (x: string) => `<direction><direction-type>${x}</direction-type></direction>`, w = (t: string) => dir(`<wedge type="${t}"/>`), dy = (t: string) => dir(`<dynamics><${t}/></dynamics>`);
  const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>x</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${dy('p')}${w('crescendo')}${['D', 'E', 'F', 'G'].map(nt).join('')}${w('stop')}</measure><measure number="2">${dy('f')}${nt('A')}${w('diminuendo')}${['G', 'F', 'E'].map(nt).join('')}</measure><measure number="3">${w('stop')}${['D', 'D', 'D', 'D'].map(nt).join('')}</measure></part></score-partwise>`;
  const m = importMusicXml(xml).piece; assert.deepEqual(hairpins(m.measures).map((h) => [h.k, h.from, h.to]), H.map((h) => [h.k, h.from, h.to])); assert.equal(m.measures[0].notes[0].dyn, 'p');
  const s = engrave(p, { sp: 10, width: 900 }).svg.match(/class="hp" d="[^"]+"/g)!; assert.equal(s.length, 2); const X = s.map((q) => [...q.matchAll(/[ML]([\d.]+)/g)].map((z) => +z[1])); assert.ok(X[0][1] - X[0][0] > 60 && X[1][1] - X[1][0] > 60, 'too short: ' + JSON.stringify(X));
});
test('an older piece learns where its hairpins end, and keeps what the player wrote', () => {
  const seen = T('| D4:4!p!cr E4:4 F4:4 G4:4 | A4:4 G4:4!eh F4:4!de E4:4!eh | D4:1 |.'), was = T('| D4:4!p E4:4 F4:4 G4:4 | A4:4 G4:4 F4:4!de E4:4 | D4:1 |.'); assert.equal(addHairs(was, seen), 1); assert.deepEqual(hairpins(was.measures).map((h) => [h.k, h.from, h.to]), hairpins(seen.measures).map((h) => [h.k, h.from, h.to]));
  const mine = T('| D4:4!f E4:4 F4:4 G4:4 | A4:4 G4:4 F4:4 E4:4 | D4:1 |.'), before = toText(mine); assert.equal(addHairs(mine, seen), 0); assert.equal(toText(mine), before);
  const other = T('| D4:4!p E4:4 F4:4 G4:4 | A4:4 B4:4 F4:4 E4:4 | D4:1 |.'); assert.equal(addHairs(other, seen), 0);
});
test('it is heard: each note of a hairpin is louder than the one before it, and the piece does not stay loud after a wave', () => {
  const fs = 16000, bpm = 60, spt = 60 / bpm / TPQ, open = [65.4, 87.3, 98, 130.8, 174.6], loud = (s: string) => { const f = performance(T(s)), y = mixdown(f, { bpm, oud: 0.4, perc: 0, clickVol: 0, fs, open, manner: 0, room: 0 } as any), at = f.events.map((e) => e.tick * spt); return at.map((t) => { let q = 0, n = 0; for (let i = Math.round((t + 0.01) * fs); i < Math.round((t + 0.8) * fs) && i < y.length; i++) { q += y[i] * y[i]; n++; } return 10 * Math.log10(q / Math.max(1, n) + 1e-12); }); };
  const plain = loud('| D4:4 D4:4 D4:4 D4:4 | D4:4 D4:4 D4:4 D4:4 |.'), up = loud('| D4:4!p!cr D4:4 D4:4 D4:4 | D4:4!f D4:4 D4:4 D4:4 |.').map((v, i) => v - plain[i]); for (let i = 1; i <= 4; i++) assert.ok(up[i] - up[i - 1] > 0.9, 'note ' + (i + 1) + ': ' + up.map((v) => v.toFixed(1))); assert.ok(up[4] - up[0] > 5, String(up)); assert.ok(Math.abs(up[7] - up[4]) < 0.9, String(up)); // no two strokes are quite alike
  const wave = loud('| D4:4!cr D4:4 D4:4!de D4:4!eh | D4:4 D4:4 D4:4 D4:4 |.').map((v, i) => v - plain[i]); assert.ok(wave[2] - wave[0] > 1.8, String(wave)); assert.ok(Math.abs(wave[7] - wave[0]) < 0.6, String(wave));
});
