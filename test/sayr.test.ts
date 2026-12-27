/* The path of a melody: its phrases, where they close, what they take up again; the notes of a lone oud; and a take that is not of the piece. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { parse, performance as perform } from '../engine/score.ts';
import { judge, judgePiece, tonesOfPiece } from '../engine/verdict.ts';
import { barLines, divide, halve, sayrOf, sayrOfPiece, stepsOf } from '../engine/sayr.ts';
import { fold, mend, plucked, struck } from '../engine/melody.ts';
import { MAQAMS, opensOf } from '../engine/maqam.ts';
import { assess, foreign } from '../engine/assess.ts';
import { alien, compact } from '../engine/progress.ts';
import { renderPluck } from '../engine/oud.ts';
import { JOBS } from '../app/jobs.ts';
const REAL = process.env.MIZAN_REAL || '', REFS = process.env.MIZAN_REFS || ''; // private recordings of a real oud and the piece they play, never part of the project
const piece = (s: string) => parse(s).piece, FS = 16000, tones = (T: number[][]) => T.map(([t, d, c, rest]) => ({ t, d, c, rest }));
/** An oud that plays a piece: every note is a pluck that rings until the next one. */
const played = (s: string, bpm: number, lead = 0.4): Float32Array => { const p = piece(s), E = perform(p, { mode: 'full' }).events, spt = 60 / bpm / 48, y = new Float32Array(Math.round((lead + (E[E.length - 1].tick + E[E.length - 1].dur) * spt + 1.2) * FS)); E.forEach((e) => { const n = renderPluck(e.freq, FS, Math.min(1.6, e.dur * spt + 0.1), { seed: e.i + 1 } as any), a = Math.round((lead + e.tick * spt) * FS); for (let i = 0; i < n.length && a + i < y.length; i++) y[a + i] += 0.6 * n[i]; }); return y; };

// question on the fourth, answer on the resting note, a climb to the octave, the answer again
const TUNE = 'meter: 2/4\nkey: Bb Ek\nform: 1-8 1-8 9-16\n| D4:8 F4:8 G4:8 A4:8 | Bb4:8 A4:8 G4:4 | A4:8 G4:8 F4:8 A4:8 | G4:2 | D4:8 F4:8 G4:8 A4:8 | Bb4:8 A4:8 G4:4 | F4:8 G4:8 F4:8 Ek4:8 | D4:2 | A4:8 A4:8 Bb4:8 C5:8 | D5:8 C5:8 Bb4:4 | A4:8 Bb4:8 C5:8 Bb4:8 | D5:2 | D4:8 F4:8 G4:8 A4:8 | Bb4:8 A4:8 G4:4 | F4:8 G4:8 F4:8 Ek4:8 | D4:2 |';

test('a written piece: four phrases on their bars, where each one closes, the question and its answer, the return, and the order of playing', () => {
  const p = piece(TUNE), v = judgePiece(p)!, r = sayrOfPiece(p, v)!, L = r.s.lines; assert.equal(v.id, 'bayati'); assert.equal(v.on, 'ري');
  assert.deepEqual(L.map((l) => [r.T[l.a].at!.mi + 1, r.T[l.b].at!.mi + 1]), [[1, 4], [5, 8], [9, 12], [13, 16]]); assert.deepEqual(L.map((l) => l.close), ['mid', 'home', 'high', 'home']); assert.deepEqual(r.s.n, { home: 2, mid: 1, high: 1, other: 0 });
  assert.equal(L[1].like?.kind, 'start'); assert.equal(L[1].answers, true); assert.match(L[1].also, /جواب للجملة 1/); assert.deepEqual([L[3].like?.kind, L[3].like?.k], ['same', 1]); assert.equal(r.s.peak.k, 2); assert.equal(L[2].top.ar, 'جواب ري'); assert.deepEqual(r.order, [0, 1, 0, 1, 2, 3]); assert.ok(L.every((l) => l.firm)); assert.match(r.s.said[0], /^4 جمل\. تقفل اثنتان على القرار ري، وواحدة على الغمّاز صول، وواحدة على الجواب\.$/);
});
test('a phrase that comes back a degree higher is told as moved; the steps of the scale are read from the score', () => {
  const p = piece('meter: 4/4\n| C4:8 D4:8 E4:8 F4:8 G4:2 | D4:8 E4:8 F4:8 G4:8 A4:2 | G4:8 F4:8 E4:8 D4:8 C4:2 | E4:8 D4:8 E4:8 D4:8 C4:2 |'), v = judgePiece(p, { tau: 0, id: 'ajam' })!, r = sayrOfPiece(p, v)!; assert.equal(r.s.lines.length, 4); assert.deepEqual([r.s.lines[1].like?.kind, r.s.lines[1].like?.by, r.s.lines[1].like?.k], ['moved', 1, 0]); assert.match(r.s.lines[1].also, /درجة واحدة إلى الأعلى/); assert.deepEqual(stepsOf(v).map((x) => x.want), [200, 200, 100, 200, 200, 200, 100]);
});
test('the speed at which a piece is practised does not move its phrases, and the player may join and divide them', () => {
  const p = piece(TUNE), T = tonesOfPiece(p, 'once'), a = divide(T, true); assert.deepEqual(divide(T.map((x) => ({ ...x, t: 3 * x.t, d: 3 * x.d })), true), a); const v = judgePiece(p)!, end = (i: number) => T[i].t + T[i].d, one = sayrOfPiece(p, v, a.slice(1, -1).map(([, b]) => end(b)))!; assert.deepEqual(one.s.lines.map((l) => [l.a, l.b]), [[a[0][0], a[1][1]], a[2], a[3]]); assert.equal(one.s.mine, true);
  const k = halve(T, true, a[0][0], a[0][1]); assert.ok(k > a[0][0] && k < a[0][1]); assert.equal(sayrOfPiece(p, v, [...a.slice(0, -1).map(([, b]) => end(b)), end(k)])!.s.lines.length, 5); const all = sayrOfPiece(p, v, [])!; assert.equal(all.s.lines.length, 1); assert.equal(all.s.mine, true);
});
test('from the sound: the same phrases at their moments, the same closings, the same highest note', async () => {
  const bpm = 100, h = await JOBS.hear({ pcm: played(TUNE, bpm), sr: FS, a4: 440 }, () => {}), T = tones(struck(mend(h.T, h.H), h.H)), v = judge(T)!, s = sayrOf(T, v)!; assert.ok(plucked(h.T, h.H)); assert.equal(v.on, 'ري'); const bar = (2 * 60) / bpm, starts = [0, 4, 8, 12, 16, 20].map((b) => 0.4 + b * bar);
  for (const t of starts) assert.ok(s.lines.some((l) => Math.abs(l.t0 - t) < 0.25), 'no phrase begins at ' + t.toFixed(1) + ': ' + s.lines.map((l) => l.t0.toFixed(1)).join(' ')); assert.ok(s.lines.length <= 12, s.lines.length + ' phrases'); assert.equal(s.lines[s.peak.k].top.ar, 'جواب ري'); assert.ok(s.n.home >= 3 && s.n.high >= 1 && s.n.mid >= 2, JSON.stringify(s.n)); assert.ok(s.lines.some((l) => l.like?.kind === 'same' || l.like?.kind === 'near'));
});
test('the notes of a lone oud: harmonics go back to their note, two strokes are two notes, a note the line passed over returns; a band is left alone', () => {
  const N = [0, 300, 500, 300, 0, 300, 500, 700, 500, 300, 0, 0].map((c) => c + 5000), H = N.map((c, i) => [i * 0.4 + 0.01, c, -15]), T = N.map((c, i) => [i * 0.4, 0.4, c, 0]);
  assert.ok(plucked(T, H)); assert.deepEqual(mend(T, H).map((x) => x[2]), N); const oct = T.map((x, i) => [x[0], x[1], x[2] + (i === 4 ? 1902 : i === 7 ? 1200 : 0), 0]); assert.deepEqual(mend(oct, H).map((x) => x[2]), N);
  const click = [[-0.9, 0.3, 7450, 0], ...T.map((x) => [x[0], ...x.slice(1)])].map(([t, ...r]) => [t + 1, ...r]), late = H.map(([t, ...r]) => [t + 1, ...r]); assert.equal(mend(click, late)[0][2], 5000);
  const merged = [...T.slice(0, 10), [4, 0.8, 5000, 0]]; assert.equal(struck(merged, H).length, 12); const lost = [[0, 0.8, 5000, 0], ...T.slice(2)]; assert.deepEqual(struck(lost, H).map((x) => x[2]), N);
  const roll = [[0, 1.2, 5000, 0], ...T.slice(3)], fast = [...Array.from({ length: 10 }, (_, i) => [0.01 + i * 0.12, 5000, -15]), ...H.slice(3)]; assert.equal(struck(roll, fast).length, roll.length); assert.equal(plucked(T, H.map(([t, c, l], i) => [t, i % 2 ? c + 430 : c, l])), false); assert.equal(plucked(T, H.slice(0, 4)), false);
});
test('a take of another piece is told apart from a take of this one, whole, in part or begun again', async () => {
  const other = 'meter: 2/4\nkey: Bb Ek\n' + '| G4:4 F4:8 G4:8 | A4:4 F4:4 | Ek4:8 F4:8 D4:4 | C4:4 D4:8 Ek4:8 | F4:4 G4:4 | Bb4:8 G4:8 A4:4 '.repeat(4) + '|', y = played(TUNE, 100), run = (s: string, x: Float32Array) => assess(x, FS, perform(piece(s), { mode: 'full' }), { bpm: 100, meter: [2, 4] }).then(foreign, (e: Error) => ({ heard: 0, agree: -1, e: e.message }));
  assert.equal(await run(TUNE, y), null); assert.equal(await run(TUNE, y.slice(0, 12 * FS)), null); const again = new Float32Array(28 * FS); again.set(y.slice(0, 10 * FS)); again.set(y.slice(0, 16 * FS), 11 * FS); assert.equal(await run(TUNE, again), null); const no = await run(other, y); assert.ok(no && no.agree < 0.5 * no.heard, JSON.stringify(no));
  // the same is read from the numbers of a saved report, so that one made before takes were checked is told apart as well
  const saved = (s: string) => assess(y, FS, perform(piece(s), { mode: 'full' }), { bpm: 100, meter: [2, 4] }).then((r) => ({ n: compact(r).n, q: r.quality, sm: r.sum }) as any), good = await saved(TUNE), bad = { ...good, q: { ...good.q, plucks: 171, matched: 9 }, n: Array.from({ length: 236 }, (_, i) => [1, 0, 0, 0, 0, 0, 0, null, i < 9 ? (i < 5 ? 0 : i < 8 ? 1 : 2) : 17, i, null]) };
  assert.equal(alien(good), null); assert.deepEqual(alien(bad), { heard: 171, agree: 9 }); for (const x of [{ sure: 1 }, { drill: 'd1' }, { q: undefined }, { q: { snr: 11 } }]) assert.equal(alien({ ...bad, ...x } as any), null, JSON.stringify(x));
});
test('real films of an oud against the piece they play: nearly every note, no harmonic, and phrases that begin on its two-bar lines', { skip: !existsSync(REAL + '/film1861.wav') || !existsSync(REFS + '/take_piece.txt') }, async () => {
  const p = piece(readFileSync(REFS + '/take_piece.txt', 'utf8')), W = tonesOfPiece(p); for (const f of ['film1861', 'film1873']) {
    const b = readFileSync(REAL + '/' + f + '.wav'), x = Float32Array.from({ length: (b.length - 44) >> 1 }, (_, i) => b.readInt16LE(44 + 2 * i) / 32768), h = await JOBS.hear({ pcm: x, sr: b.readUInt32LE(24), a4: 440 }, () => {}); assert.ok(plucked(h.T, h.H), f); const R = struck(mend(h.T, h.H), h.H), n = R.length, m = W.length, C = Array.from({ length: n + 1 }, (_, i) => Float64Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j))), B = C.map((r) => new Uint8Array(r.length));
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) { const s = C[i - 1][j - 1] + (Math.abs(R[i - 1][2] - W[j - 1].c) < 60 ? 0 : 1.7), u = C[i - 1][j] + 0.8, l = C[i][j - 1] + 0.8; C[i][j] = Math.min(s, u, l); B[i][j] = C[i][j] === s ? 0 : C[i][j] === u ? 1 : 2; } let i = n, j = m, ok = 0; const at = new Map<number, number>(); while (i && j) { if (B[i][j] === 0) { if (Math.abs(R[i - 1][2] - W[j - 1].c) < 60) { ok++; at.set(i - 1, j - 1); } i--; j--; } else if (B[i][j] === 1) i--; else j--; }
    assert.ok(ok >= 0.93 * m, f + ': ' + ok + ' of ' + m); assert.ok(n <= 1.12 * m, f + ': ' + n + ' notes'); assert.ok(Math.max(...R.map((x) => x[2])) < 5900, f + ': a harmonic is left'); const T = tones(R), v = judge(T)!, s = sayrOf(T, v)!; assert.equal(v.id, 'bayati'); assert.equal(v.on, 'ري');
    const near = s.lines.slice(1).filter((l) => [0, 1, -1].some((d) => { const w = at.get(l.a + d); return w != null && W[w].at!.mi % 2 === 0 && W[w].at!.ni <= 1; })).length; assert.ok(near >= 0.8 * (s.lines.length - 1), f + ': ' + near + ' of ' + (s.lines.length - 1) + ' phrases begin on a two-bar line'); assert.ok(s.n.home >= 0.45 * s.lines.length, JSON.stringify(s.n));
  }
});
test('what is said about the opening is what the references say, and nothing where they are silent', () => {
  const zone: Record<string, string> = { القرار: 'low', الثالثة: 'mid', الرابعة: 'mid', الخامسة: 'mid', الجواب: 'high' }; let read = 0;
  for (const m of MAQAMS) { const O = [...opensOf(m)].sort(), first = m.sayr.split('،')[0]; if (/يبدأ|يدخل/.test(first)) { read++; const named = [...new Set(first.split(' أو ').map((x) => zone[x.match(/القرار|الثالثة|الرابعة|الخامسة|الجواب/)?.[0] || '']).filter(Boolean))].sort(); assert.deepEqual(O, named, m.ar + ': ' + m.sayr); } else if (!/أولاً|^كال|يصعد من/.test(first)) assert.deepEqual(O, [], m.ar + ': ' + m.sayr); }
  assert.ok(read >= 24, String(read));
  const p = piece(TUNE), v = judgePiece(p)!, T = tonesOfPiece(p), of = (id: string, opens: 'low' | 'mid' | 'high') => sayrOf(T, { ...v, id, opens })!.said.find((x) => x.startsWith('المعتاد')) || '';
  // one region away is what four in ten of the books' own examples do: only the opposite end is told, and not where the first third of the melody is where it should be
  assert.equal(of('bayati', 'low'), ''); assert.equal(of('bayati', 'high'), ''); assert.equal(of('nahawand', 'low'), ''); assert.match(of('hijazkar', 'low'), /أن يبدأ من الجواب، وهنا بدأ قرب القرار/); assert.equal(of('hijazkar', 'mid'), ''); assert.equal(of('zanjaran', 'high'), ''); assert.equal(of('lami', 'high'), ''); assert.match(of('rast', 'high'), /أن يبدأ قرب القرار، وهنا بدأ قرب الجواب/);
  assert.ok(!sayrOf(T, v)!.said.some((x) => /طول الوقت/.test(x)));
});
test('the page and the phrases go by the same notes: a single high note on the paper is told, a slip of the ear is not', () => {
  const high = piece(TUNE), v = judgePiece(high)!, s = sayrOf(tonesOfPiece(high), v)!; assert.ok(v.oct.n > 0 && v.high >= 1150); assert.match(s.said.join(' '), /أعلى نغمة جواب/); assert.equal(tonesOfPiece(high)[v.oct.i].c - v.base >= 1150, true);
  const low = piece(TUNE.replace(/D5/g, 'A4').replace(/C5/g, 'G4')), w = judgePiece(low)!; if (w.on === 'ري') { assert.equal(w.oct.n, 0, JSON.stringify(w.oct)); assert.doesNotMatch(sayrOf(tonesOfPiece(low), w)!.said.join(' '), /أعلى نغمة جواب/); }
  const T = tonesOfPiece(low).map((x) => ({ t: x.t * 0.6, d: x.d * 0.55, c: x.c, rest: 0 })), k = 9, slip = [...T.slice(0, k), { t: T[k].t, d: 0.05, c: T[k].c + 1200, rest: 0 }, { ...T[k], t: T[k].t + 0.05, d: T[k].d - 0.05 }, ...T.slice(k + 1)], a = judge(T)!, b = judge(slip)!; assert.equal(b.oct.n, a.oct.n); assert.equal(b.high, a.high); assert.equal(sayrOf(slip, b)!.lines[sayrOf(slip, b)!.peak.k].top.c, sayrOf(T, a)!.lines[sayrOf(T, a)!.peak.k].top.c);
  // a voice whose pitch jumps an octave for one note and comes back; a real climb and a long high note stay
  const N = [[0, 0.3, 5000, 0], [0.3, 0.2, 6200, 0], [0.5, 0.3, 5200, 0], [0.8, 0.3, 4000, 0], [1.1, 0.3, 5300, 0], [1.4, 0.3, 6300, 0], [1.7, 0.3, 6200, 0], [2, 0.7, 5000, 0], [2.7, 0.8, 6200, 0], [3.5, 0.4, 5000, 0]]; assert.deepEqual(fold(N).map((x) => x[2]), [5000, 5000, 5200, 5200, 5300, 6300, 6200, 5000, 6200, 5000]); const calm = N.slice(4, 7); assert.equal(fold(calm), calm);
});
test('one division for the whole app: the bars that the report and the trainer go by are those of the page of the maqam, with the ends set by hand as well', () => {
  for (const f of ['walk.txt', 'modal.txt', ''].map((x) => (x && existsSync(new URL('./e2e/fixtures/' + x, import.meta.url)) ? readFileSync(new URL('./e2e/fixtures/' + x, import.meta.url), 'utf8') : TUNE))) {
    const p = piece(f), v = judgePiece(p)!, of = (e?: number[] | null) => { const s = sayrOfPiece(p, v, e)!; return s.s.lines.map((l) => ({ from: s.T[l.a].at!.mi, to: s.T[l.b].at!.mi })); }; assert.deepEqual(barLines(p), of()); assert.ok(barLines(p).length > 1); const T = tonesOfPiece(p, 'once'), e = [T[7].t + T[7].d]; assert.equal(barLines(p, e).length, 2); assert.deepEqual(barLines(p, e), of(e)); assert.equal(barLines(p, []).length, 1);
  }
});
