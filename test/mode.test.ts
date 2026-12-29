/* Which maqam is it: from notes and from sound, with the reasons, the doubts and the player's own decision. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../engine/score.ts';
import { MAQAMS, SOURCES, maqamInfo, scale, seat, tonicKey } from '../engine/maqam.ts';
import { KINDS, SHARE, RESTS, gap, stray } from '../engine/mode.ts';
import { judge, judgePiece, tonesOfPiece } from '../engine/verdict.ts';
import { exampleOf } from '../engine/example.ts';
import { heldOf, melodyOf } from '../engine/melody.ts';
import { renderPluck } from '../engine/oud.ts';
import { resample } from '../engine/dsp.ts';
const root = (id: string) => maqamInfo(id)!.up[0][0], piece = (s: string) => parse(s).piece, base: Record<string, string> = { shadd: 'hijazkar', shahnaz: 'hijazkar', rahat: 'huzam', kurdc: 'kurd', tarz: 'kurd' };

test('every maqam names its sources, and the tables cover every kind', () => {
  for (const m of MAQAMS) { assert.ok(m.src.length, m.ar); for (const [s, p] of m.src) { assert.ok(SOURCES[s], m.ar + ' ' + s); assert.ok(p, m.ar + ' without a page'); } } assert.ok(MAQAMS.filter((m) => m.src.length > 1).length >= MAQAMS.length - 1);
  for (const m of KINDS) { assert.equal(SHARE[m.id]?.length, 7, m.id); assert.equal(RESTS[m.id]?.length, 7, m.id); }
});
test('an example of every maqam: resting note and first jins always, the maqam itself first or among the first three', () => {
  let first = 0; const off: string[] = []; for (const m of MAQAMS) { const v = judgePiece(piece(exampleOf(m, m.home).text.replace(/^maqam:.*$/m, '')))!; assert.equal(tonicKey(v.tonic), tonicKey(m.home), m.ar + ' rests on ' + v.on); assert.equal(root(v.id), root(m.id), m.ar + ' heard as ' + v.ar); const k = base[m.id] || m.id; if ((base[v.id] || v.id) === k) first++; else { off.push(m.ar + ' → ' + v.ar); assert.ok(v.rivals.some((r) => r.id === k), m.ar + ' is not even among the others'); } }
  assert.ok(first >= MAQAMS.length - 5, first + ' of ' + MAQAMS.length + ': ' + off.join(', '));
});
test('a tune of five notes: the first jins is certain, the maqam is not, and the reason is told', () => {
  const v = judgePiece(piece('meter: 4/4\nkey: Bb Ek\n| D4:4 Ek4:4 F4:4 G4:4 | F4:4 Ek4:4 D4:2 | G4:4 A4:4 G4:4 F4:4 | Ek4:4 F4:4 D4:2 |'))!; assert.equal(v.root, 'bayati'); assert.equal(v.on, 'ري'); assert.equal(v.lRoot, 'sure'); assert.notEqual(v.level, 'sure'); assert.ok(v.seen <= 5); assert.ok(v.rivals.some((r) => r.id === 'husayni' && !r.told && /النغمات نفسها/.test(r.why)), JSON.stringify(v.rivals)); assert.ok(v.con.some((x) => /لم تُعزف/.test(x)));
});
test('too little gives no verdict, or one that says it is not enough', () => {
  assert.equal(judgePiece(piece('meter: 4/4\n| D4:4 E4:4 D4:2 |')), null); const v = judgePiece(piece('meter: 4/4\n| D4:4 E4:4 F4:4 E4:4 | D4:1 |'))!; assert.equal(v.ok, false); assert.equal(v.level, 'open'); assert.ok(v.lack.length >= 2);
});
test('a visit to another jins is found where it is, and named', () => {
  const v = judgePiece(piece('meter: 4/4\nkey: Bb Ek\n| D4:4 Ek4:4 F4:4 G4:4 | A4:4 Bb4:4 A4:4 G4:4 | F4:4 Ek4:4 D4:2 | G4:4 A4:4 Bb4:4 A4:4 | G4:4 F4:4 Ek4:4 D4:4 | G4:4 Ab4:4 B4:4 C5:4 | B4:4 Ab4:4 G4:2 | G4:4 F4:4 Ek4:4 F4:4 | D4:4 Ek4:4 F4:4 G4:4 | F4:4 Ek4:4 D4:2 |'))!;
  assert.equal(v.id, 'bayati'); const g = v.path.find((x) => x.jins === 'hijaz'); assert.ok(g, JSON.stringify(v.path.map((x) => x.ar + x.on))); assert.equal(g!.on, 'صول'); assert.equal(g!.to, 'بياتي شوري'); const T = tonesOfPiece(piece('meter: 4/4\n| D4:4 |')); assert.equal(T.length, 1);
});
test('close maqamat are told apart by the note that differs', () => {
  const A = judgePiece(piece(exampleOf(maqamInfo('suznak')!, seat({ step: 'C', acc: 0, oct: 4 })).text.replace(/^maqam:.*$/m, '')))!, r = A.rivals.find((x) => x.id === 'rast'); assert.equal(A.id, 'suznak'); if (r) assert.match(r.why, /السادسة/);
  const B = judgePiece(piece(exampleOf(maqamInfo('hijaz')!, seat({ step: 'D', acc: 0, oct: 4 })).text.replace(/^maqam:.*$/m, '')))!; assert.equal(B.id, 'hijaz');
});
test('the player decides: a resting note or a maqam set by hand is worked out again', () => {
  const p = piece('meter: 4/4\nkey: Bb Ek\n| D4:4 Ek4:4 F4:4 G4:4 | A4:4 Bb4:4 A4:4 G4:4 | F4:4 Ek4:4 D4:2 | C4:4 D4:4 Ek4:4 F4:4 | G4:4 F4:4 Ek4:4 D4:4 | D4:1 |'), a = judgePiece(p)!, b = judgePiece(p, { tau: 0 })!, c = judgePiece(p, { id: 'husayni' })!; assert.equal(a.on, 'ري'); assert.equal(b.on, 'دو'); assert.equal(b.root, 'rast'); assert.ok(b.set.tau && !b.set.id); assert.equal(c.id, 'husayni'); assert.ok(c.set.id && c.p < a.p); assert.equal(judgePiece(p, { id: 'nothing' }), null);
});
test('from sound: melodies plucked by the oud of the app, an instrument tuned high included, are followed and named', async () => {
  const FS = 16000; for (const [id, off] of [['bayati', 0], ['rast', 28], ['hijaz', 0], ['saba', -20], ['nahawand', 0], ['kurd', 15], ['huzam', 0], ['ajam', 0]] as [string, number][]) {
    const m = maqamInfo(id)!, e = exampleOf(m, m.home, 'mashriq'), N = parse(e.text).piece.measures.flatMap((x) => x.notes), T0 = { C: 0, D: 200, E: 400, F: 500, G: 700, A: 900, B: 1100 }[m.home.step] + m.home.acc * 48 + 4800, y = new Float32Array(FS * 60); let t = 0.3; const truth: number[] = [];
    N.forEach((n, i) => { const c = T0 + e.cents[i] + off, d = (n.ticks / 48) * 0.62, s = renderPluck(440 * 2 ** ((c - 6900) / 1200), 32000, d + 0.35, {}), x = resample(s, 32000, FS), a = Math.round(t * FS); truth.push(c); for (let k = 0; k < x.length && a + k < y.length; k++) y[a + k] += 0.5 * x[k]; t += d; });
    const H = heldOf(await melodyOf(y.slice(0, Math.round((t + 0.8) * FS)))), v = judge(H)!, near = truth.filter((c) => H.some((h) => Math.abs(gap(h.c, c)) < 25)).length; assert.ok(near / truth.length > 0.95, id + ' followed ' + near + '/' + truth.length); assert.equal(root(v.id), root(id), id + ' heard as ' + v.ar + ' on ' + v.on); assert.equal(tonicKey(v.tonic), tonicKey(m.home), id + ' on ' + v.on); assert.ok(Math.abs(v.off - off) < 14, id + ' off ' + v.off); assert.ok(v.id === id || v.rivals.some((r) => r.id === id), id + ' → ' + v.ar);
    const third = v.degs.find((d) => d.i === 3 && d.n)!; assert.ok(Math.abs(third.got! - scale(m, 'up', 'mashriq')[2].cents) < 12, id + ' third ' + third.got);
  }
});
test('from sound: a visit of eight notes is heard at its time, named, and its notes take their letters from it', async () => {
  const FS = 16000, p = piece('meter: 4/4\nkey: Bb Ek\n| D4:4 Ek4:4 F4:4 G4:4 | A4:4 Bb4:4 A4:4 G4:4 | F4:4 Ek4:4 D4:2 | G4:4 A4:4 Bb4:4 A4:4 | G4:4 F4:4 Ek4:4 D4:4 | G4:4 Ab4:4 B4:4 C5:4 | B4:4 Ab4:4 G4:2 | G4:4 F4:4 Ek4:4 F4:4 | D4:4 Ek4:4 F4:4 G4:4 | F4:4 Ek4:4 D4:2 |'), T = tonesOfPiece(p), y = new Float32Array(FS * 30); let t = 0.3, from = 0, to = 0;
  T.forEach((n) => { const d = n.d * 0.55, x = resample(renderPluck(440 * 2 ** ((n.c - 6900) / 1200), 32000, d + 0.3, {}), 32000, FS), a = Math.round(t * FS); if (n.at!.mi === 5 && !from) from = t; if (n.at!.mi === 7 && !to) to = t; for (let k = 0; k < x.length && a + k < y.length; k++) y[a + k] += 0.5 * x[k]; t += d; });
  const v = judge(heldOf(await melodyOf(y.slice(0, Math.round((t + 0.6) * FS)))))!, g = v.path.find((x) => x.role === 'visit' || x.role === 'out'); assert.equal(v.id, 'bayati'); assert.ok(g, v.path.map((x) => x.ar + ' ' + x.on).join()); assert.equal(g!.jins + ' ' + g!.on, 'hijaz صول'); assert.ok(g!.p > 0.6 && Math.abs(g!.t0 - from) < 1.3 && Math.abs(g!.t1 - to) < 1.3, JSON.stringify([g, from, to])); assert.deepEqual(v.out.map((o) => o.ar).sort(), ['سي', 'لا بيمول']); assert.ok(!v.doubts.some((d) => /خارج/.test(d.ar)));
});
test('the path trusts a foreign note more in a clean recording than in a crowded one', () => {
  const one = tonesOfPiece(piece('meter: 4/4\n| D4:4 E4:4 F4:4 G4:4 | A4:4 G4:4 F4:4 E4:4 | D4:1 |')), T = Array.from({ length: 8 }, (_, k) => one.map((x) => ({ ...x, t: x.t + 12 * k }))).flat(); assert.ok(stray(T) < 0.01); const n = [...T, ...Array.from({ length: 60 }, (_, i) => ({ t: 1.6 * i, d: 0.16, c: 6000 + ((i * 397) % 1200), rest: 0 }))]; assert.ok(stray(n) > 0.05, String(stray(n)));
});
