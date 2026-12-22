import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, toText, performance, spell, writtenCents, barTicksOf } from '../engine/score.ts';
import { MAQAMAT, degrees, detectMaqam, maqamConfidence, type Maqam } from '../engine/theory.ts';

test('every maqam table spans one octave', () => {
  for (const m of MAQAMAT) assert.equal(m.steps.reduce((a, b) => a + b, 0), 24, m.id);
});
const OUT: Record<string, string> = { '-2': 'b', '-1': 'k', '0': '', '1': '+', '2': '#' };
function scalePiece(m: Maqam, tonic = m.home) {
  const d = degrees(m, tonic); let oct = 4, prev = -1;
  const up = d.map((x) => { const i = 'CDEFGAB'.indexOf(x.step); if (i <= prev) oct++; prev = i; return x.step + OUT[String(x.acc)] + oct; });
  const top = d[0].step + OUT[String(d[0].acc)] + ('CDEFGAB'.indexOf(d[0].step) <= prev ? oct + 1 : oct);
  const all = [...up, top, ...up.slice().reverse()];
  let s = 'meter: 4/4\n| '; all.forEach((n, i) => { s += n + ':' + (i === all.length - 1 ? 2 : 4) + ((i + 1) % 4 === 0 ? ' | ' : ' '); });
  return parse(s).piece;
}
test('the maqam of a full scale is found, on its usual tonic and transposed', () => {
  let ok = 0, n = 0; const bad: string[] = [];
  for (const m of MAQAMAT) for (const t of [m.home, ['G', 0] as any]) {
    if (t[0] === 'G' && ['sikah', 'huzam', 'iraq'].includes(m.id)) continue;
    const d = degrees(m, t); if (d.some((x) => Math.abs(x.acc) > 2)) continue;
    const g = detectMaqam(scalePiece(m, t)); n++;
    if (g[0].maqam.id === m.id && g[0].tonic.step === t[0]) ok++; else bad.push(m.id + '@' + t[0] + '->' + g[0].maqam.id + '@' + g[0].tonic.step);
  }
  assert.ok(ok / n >= 0.95, ok + '/' + n + ' ' + bad.join(' '));
});
test('a five-note tune in D with E half-flat and a B flat key reads as bayati on D', () => {
  const p = parse('meter: 2/4\nkey: Bb Ek\n| D4:8 G4:8 F4:4 | Ek4:4 D4:4 | F4:8 G4:8 A4:4 | G4:8 F4:8 Ek4:4 | D4:2 |').piece;
  const g = detectMaqam(p);
  assert.equal(g[0].maqam.id, 'bayati'); assert.equal(g[0].tonic.step, 'D'); assert.ok(maqamConfidence(g) > 0.3);
});
test('notation round-trips, with meter and tempo changes, ties, triplets, rests and repeats', () => {
  const src = 'title: x\nmeter: 10/8\nkey: Bb Ek\ntempo: 96\nform: 1-2 1-2 3\n|: D4:4.;d Ek4:8;u F4:4 r:4 G4:4 | A4:2~ A4:8 G4:8 F4:4 r:4 :| [3/4] [t=132] (3 C4:8 D4:8 Ek4:8 F4:4 G4+:4 {Fine} |.';
  const a = parse(src); assert.deepEqual(a.warnings, []);
  assert.deepEqual(a.piece.measures[2].meter, [3, 4]); assert.equal(a.piece.measures[2].bpm, 132);
  const b = parse(toText(a.piece)); assert.deepEqual(b.warnings, []); assert.deepEqual(b.errors, []);
  const strip = (p: any) => JSON.stringify(p.measures.map((m: any) => ({ ...m, notes: m.notes.map((n: any) => ({ ...n, tup: n.tup ? n.tup.pos : null })) })));
  assert.equal(strip(b.piece), strip(a.piece)); assert.deepEqual(b.piece.formSegs, a.piece.formSegs);
  const perf = performance(a.piece); assert.equal(perf.bars, 5);
  assert.equal(perf.totalTicks, 4 * barTicksOf([10, 8]) + barTicksOf([3, 4]));
  assert.equal(perf.events.filter((e) => e.cont.length).length, 2);
});
test('sounding pitches are spelled to the nearest quarter tone', () => {
  const c = writtenCents({ step: 'E', acc: -1, oct: 4 });
  const s = spell(c + 12, { E: -1 }); assert.equal(s.step + s.acc, 'E-1'); assert.ok(Math.abs(s.off - 12) < 1e-9);
});
