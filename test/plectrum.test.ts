/* The plectrum: what the film proves, what the sound only suggests, and what stays unknown. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { type Glimpse, type Hit, type Stroke, type Way, SEEN, decide, habitOf, hitsOf, passages, planOf, pulseOf, quiet, slursOf, stamp } from '../engine/plectrum.ts';
import { listen } from '../engine/listen.ts';
import { readHands } from '../engine/hands.ts';
import { placeOf } from '../engine/errors.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { renderPluck } from '../engine/oud.ts';
import { resample } from '../engine/dsp.ts';
import { readWav } from '../engine/metronome.ts';
const REAL = process.env.MIZAN_REAL || ''; // private recordings of a real oud, never part of the project
const dice = (seed: number) => { let s = seed; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); }, bell = (r: () => number) => (r() + r() + r() + r() - 2) * 1.7;
const row = (t: number[], o: { c?: number[]; lv?: number[]; course?: number[]; beat?: number[]; mark?: (Way | null)[] } = {}): Hit[] => t.map((x, i) => ({ t: x, c: o.c ? o.c[i % o.c.length] : 5000, lv: o.lv ? o.lv[i % o.lv.length] : -15, course: o.course ? o.course[i % o.course.length] : 3, beat: o.beat ? o.beat[i % o.beat.length] : null, mark: o.mark?.[i] ?? null }));
const seen = (W: (Way | null)[], lift: Record<number, number> = {}): Glimpse[] => W.map((w, i): Glimpse => ({ i, v: w === 'd' ? 1.4 : w === 'u' ? -1.4 : 0.05, lift: lift[i] ?? 0.25 })), steps = (from: number, n: number, d: number) => Array.from({ length: n }, (_, i) => Math.round((from + i * d) * 1000) / 1000), ways = (S: Stroke[]) => S.map((s) => s.way || '-').join('');

test('the film proves a direction, at the exact moment of the stroke', () => {
  const H = row([3, 3.5, 4, 4.5, 5.6, 5.8, 6, 6.2, 6.4, 6.6]), S = decide(H, { film: seen(['d', 'd', 'd', 'd', 'd', 'u', 'd', 'u', 'd', 'u']) }); assert.equal(ways(S), 'dddddududu'); assert.ok(S.every((s) => s.trust === 'sure' && s.by === 'film'));
  const P = passages(S), a = P.flatMap((p) => p.runs); assert.deepEqual([a[0].kind, a[0].way, stamp(a[0].t0), a[0].b - a[0].a + 1, a[0].trust], ['same', 'd', '0:03.0', 4, 'sure']); const alt = a.find((r) => r.kind === 'alt')!; assert.equal(stamp(alt.t0), '0:05.6'); assert.equal(alt.b - alt.a + 1, 6); assert.equal(stamp(75.06), '1:15.0');
});
test('a hand that hardly moves proves nothing, and the film never overrules itself', () => {
  const H = row(steps(1, 12, 0.7)), S = decide(H, { film: H.map((_, i) => ({ i, v: i % 2 ? 0.12 : -0.1, lift: 0 })) }); assert.ok(S.every((s) => s.trust !== 'sure')); assert.ok(SEEN >= 0.3);
});
test('from sound alone no direction is ever certain, what is named is right, and the rest is left open', () => {
  let n = 0, named = 0, right = 0; for (let k = 1; k <= 12; k++) { // a player with a beat: down on it, up between, sometimes two downstrokes in a row; the downstroke is stronger by 4 dB, unevenly
    const r = dice(k * 77), T: { t: number; w: Way; lv: number; b: number }[] = []; let t = 0.6; for (let q = 0; q < 40; q++) { const beat = 0.6, one = r() < 0.35; T.push({ t: t + 0.008 * bell(r), w: 'd', lv: -14 + 2 * bell(r), b: 0 }); if (!one) T.push({ t: t + beat / 2 + 0.008 * bell(r), w: r() < 0.12 ? 'd' : 'u', lv: -18 + 2 * bell(r), b: 0.5 }); t += beat; }
    const S = decide(row(T.map((x) => x.t), { lv: T.map((x) => x.lv), beat: T.map((x) => x.b) })); S.forEach((s, i) => { assert.notEqual(s.trust, 'sure'); n++; if (s.way) { named++; if (s.way === T[i].w) right++; } else assert.equal(s.trust, 'none'); });
  } assert.ok(right / named > 0.93, right + ' of ' + named); assert.ok(named / n > 0.5, named + ' of ' + n);
  const r = dice(5), H: Hit[] = []; let t = 0; for (let i = 0; i < 120; i++) { t += 0.35 + r() * 0.9; H.push({ t, c: 4600 + 100 * Math.floor(r() * 14), lv: -16 + 1.2 * bell(r), course: 2 + Math.floor(r() * 3), beat: null }); } const S = decide(H); assert.ok(S.filter((s) => !s.way).length > 0.6 * S.length, 'a free taqsim: ' + S.filter((s) => !s.way).length); assert.equal(pulseOf(H), null);
});
test('a word of the player counts as certain and is carried to the quick strokes around it', () => {
  const H = row(steps(1, 9, 0.13)), S = decide(H, { own: { 4: 'u' } }); assert.equal(S[4].trust, 'sure'); assert.equal(S[4].by, 'own'); assert.equal(ways(S).slice(2, 7), 'ududu'); assert.ok([2, 3, 5, 6].every((i) => S[i].trust === 'likely')); const T = decide(H, { own: { 4: 'n' }, film: seen(['d', 'u', 'd', 'u', 'd', 'u', 'd', 'u', 'd']) }); assert.equal(T[4].way, null); assert.equal(T[4].trust, 'none'); assert.equal(T[3].trust, 'sure');
});
test('a roll, an alternation and a stroke over two courses are told apart', () => {
  const roll = passages(decide(row([...steps(1, 14, 0.095), 3.2, 3.7])))[0].runs[0]; assert.equal(roll.kind, 'roll'); assert.equal(roll.b - roll.a + 1, 14); assert.equal(roll.trust, 'likely');
  const t = [1, 1.3, 1.6, 1.8, 2.1, 2.4], c = [2, 3, 3, 4, 4, 4], H = row(t, { course: c }), W: Way[] = ['d', 'u', 'd', 'd', 'u', 'd']; const G = passages(decide(H, { film: seen(W, { 3: 0.01 }) }), { lift: { 3: 0.01 }, name: (x) => 'وتر ' + x })[0]; assert.deepEqual(G.glides.map((g) => [g.i, g.way, g.trust]), [[3, 'd', 'sure']]); assert.match(G.why.join(' '), /منزلقة عند 0:01\.8: من وتر 3 إلى وتر 4/); assert.deepEqual(G.runs.filter((q) => q.kind === 'glide').map((q) => [stamp(q.t0), stamp(q.t1), q.way, q.trust]), [['0:01.6', '0:02.1', 'd', 'sure']]);
  const N = passages(decide(H, { film: seen(W, { 3: 0.3 }) }), { lift: { 3: 0.3 } })[0]; assert.equal(N.glides.length, 0); assert.deepEqual(N.breaks, [3]);
});
test('faults: each is found where it was put, and none of those that rest on the direction is claimed without the film', () => {
  const kinds = (H: Hit[], W: (Way | null)[], o: any = {}) => passages(decide(H, { film: seen(W) }), o)[0].faults.map((f) => f.kind + f.at), silent = (H: Hit[]) => passages(decide(H))[0].faults.filter((f) => f.trust !== 'none').map((f) => f.kind), alt = (n: number): Way[] => Array.from({ length: n }, (_, i) => (i % 2 ? 'u' : 'd'));
  assert.deepEqual(kinds(row([1, 1.18, 1.36, 1.54, 1.72, 2.1]), ['d', 'u', 'u', 'd', 'u', 'd']), ['again2']); assert.deepEqual(kinds(row(steps(1, 10, 0.2)), alt(10)), []);
  const x = row(steps(1, 6, 0.16), { course: [3, 3, 4, 4, 4, 4] }); assert.deepEqual(kinds(x, ['d', 'u', 'd', 'u', 'd', 'u']), ['cross2']); assert.deepEqual(kinds(x, ['u', 'd', 'u', 'd', 'u', 'd']), []); // the way out over the outer side is free
  assert.deepEqual(kinds(row([1, 1.4, 1.8, 2.2], { mark: ['d', 'd', 'u', 'd'] }), ['d', 'u', 'u', 'd']), ['mark1']); const limp: number[] = [1]; for (let i = 1; i < 14; i++) limp.push(limp[i - 1] + (i % 2 ? 0.17 : 0.27)); assert.deepEqual(kinds(row(limp), alt(14)), ['uneven1']); assert.match(passages(decide(row(limp), { film: seen(alt(14)) }))[0].faults[0].ar, /الهابطة تتأخر/);
  const weak = row(steps(1, 14, 0.2), { lv: [-12, -22] }); assert.deepEqual(kinds(weak, alt(14)), ['weak1']); assert.match(passages(decide(weak, { film: seen(alt(14)) }))[0].faults[0].ar, /الصاعدة أضعف بنحو 10/); assert.match(passages(decide(weak))[0].faults[0].ar, /كل ضربة ثانية أضعف/); // the sound tells that, without naming the direction
  assert.deepEqual(silent(row([1, 1.18, 1.36, 1.54, 1.72, 2.1])), []); assert.deepEqual(silent(x), []);
  const brush = row([1, 1.4, 1.67, 1.8, 2.2, 2.6], { lv: [-14, -14, -27, -13, -14, -15] }); assert.deepEqual(kinds(brush, ['d', 'd', 'u', 'd', 'd', 'd']).filter((k) => /touch/.test(k)), ['touch2']); const q = passages(decide(brush))[0].faults.find((f) => f.kind === 'touch')!; assert.equal(q.trust, 'none'); assert.match(q.ar, /لا يفرّق/);
});
test('the easier way: down on the beat and after a wait, alternating in between, and it is only proposed where the played way is known', () => {
  const t = [1, 1.3, 1.6, 1.9, 2.2, 2.5, 2.8, 3.1], b = [0, 0.5], S = decide(row(t, { beat: b }), { film: seen(['u', 'd', 'u', 'd', 'u', 'd', 'u', 'd']) }); assert.equal(planOf(S, 0, 7).join(''), 'dudududu'); const slow = decide(row(steps(1, 6, 0.8)), { film: seen(['d', 'd', 'u', 'd', 'd', 'd']) }), P = passages(slow)[0]; assert.equal(P.plan.join(''), 'dddddd'); assert.deepEqual(P.better.map((q) => [q.i, q.to]), [[2, 'd']]); assert.match(P.better[0].ar, /وقفة/); assert.equal(passages(decide(row(steps(1, 6, 0.8))))[0].better.length, 0);
});
test('a note that changes without a stroke is a slur; a stroke whose pitch comes late is none', () => {
  const T = [{ t: 1, d: 0.3, c: 5000 }, { t: 1.31, d: 0.3, c: 5200 }, { t: 1.7, d: 0.3, c: 5000 }], H = row([1, 1.68], { c: [5000, 5000] }); assert.deepEqual(slursOf(T, H).map((s) => s.t), [1.31]); assert.deepEqual(passages(decide(H), { slurs: slursOf(T, H) })[0].runs.filter((r) => r.kind === 'slur').map((r) => [stamp(r.t0), stamp(r.t1), r.trust]), [['0:01.0', '0:01.6', 'likely']]); assert.equal(slursOf(T, row([1, 1.29, 1.68], { c: [5000, 5200, 5000] })).length, 0); assert.equal(slursOf(T, row([1, 1.42, 1.68], { c: [5000, 5200, 5000] })).length, 0);
});
test('the beat is found where there is one, with the place of every stroke in it', () => {
  const r = dice(9), H: Hit[] = []; for (let k = 0; k < 44; k++) { const t = 2 + k * 0.6; H.push({ t: t + 0.007 * bell(r), c: 5000, lv: -13 + bell(r) }); if (r() < 0.6) H.push({ t: t + 0.3 + 0.007 * bell(r), c: 5000, lv: -18 + bell(r) }); } const p = pulseOf(H)!; assert.ok(p, 'none found'); assert.ok(Math.abs(p.bpm - 100) <= 1, String(p.bpm)); let ok = 0; H.forEach((h, i) => { const q = ((h.t - 2) / 0.6) % 1, off = q > 0.25 && q < 0.75, b = p.beat[i]!; if (off === (b > 0.25 && b < 0.75)) ok++; }); assert.ok(ok >= 0.95 * H.length, ok + ' of ' + H.length);
});
test('strokes are counted, faint returns of the plectrum are not: the oud of the app, with a metronome', async () => {
  const FS = 16000, y = new Float32Array(FS * 34), r = dice(3), truth: number[] = [], brush: number[] = [], put = (s: Float32Array, t: number, g: number) => { const a = Math.round(t * FS); for (let i = 0; i < s.length && a + i < y.length; i++) y[a + i] += s[i] * g; }, tone = (c: number) => resample(renderPluck(440 * 2 ** ((c - 6900) / 1200), 32000, 1.1, {}), 32000, FS); let t = 0.7, k = 0;
  while (t < 32) { const c = 4800 + [0, 200, 350, 500, 700, 850, 1000, 1200][Math.floor(r() * 8)], s = tone(c); put(s, t, k % 2 ? 0.75 : 1); truth.push(t); if (k % 3 === 0) { brush.push(t + 0.16); put(s.subarray(0, 900), t + 0.16, 0.05); } if (k % 2 === 0) for (let i = 0; i < 400; i++) y[Math.round((t - 0.012) * FS) + i] += 0.18 * Math.sin(i * 0.9) * Math.exp(-i / 60); t += k % 5 === 4 ? 0.6 : 0.3; k++; }
  const { hits } = hitsOf((await listen(y, 3500, 8400, 440)).plucks), near = (a: number, B: number[]) => B.some((b) => Math.abs(a - b) < 0.05), T = hits.map((h) => h.t); assert.ok(truth.filter((x) => near(x, T)).length >= 0.96 * truth.length, 'heard ' + truth.filter((x) => near(x, T)).length + ' of ' + truth.length); assert.ok(brush.filter((x) => near(x, T)).length <= 0.2 * brush.length, 'returns counted ' + brush.filter((x) => near(x, T)).length + ' of ' + brush.length); assert.ok(T.filter((x) => !near(x, truth) && !near(x, brush)).length <= 2);
});
test('nothing is said of a recording without strokes', () => { assert.deepEqual(decide([]), []); assert.deepEqual(passages([]), []); assert.equal(habitOf([], []).n, 0); assert.deepEqual(hitsOf([]), { hits: [], faint: [] }); });

/* ---------- a real player ---------- */
const FILMS = [1873, 1861].filter((k) => existsSync(REAL + '/hands' + k + '.json') && existsSync(REAL + '/film' + k + '.wav'));
test('real films: the hand gives the direction, and the sound alone agrees with it wherever it says something', { skip: !FILMS.length }, async () => {
  const C = coursesOf(TUNINGS[0]), rank = (c: number) => [...C].sort((a, b) => a.freq - b.freq).findIndex((x) => x.i === c); let named = 0, right = 0, total = 0;
  for (const k of FILMS) {
    const { y, fs } = readWav(readFileSync(REAL + '/film' + k + '.wav')), F = JSON.parse(readFileSync(REAL + '/hands' + k + '.json', 'utf8')), H = hitsOf((await listen(resample(y, fs, 16000), 3500, 8400, 440)).plucks).hits.map((h): Hit => ({ ...h, course: h.c == null ? null : placeOf(h.c, C, 440)?.course ?? null })), notes = H.map((h, i) => ({ i, mi: 0, ni: i, bar: 0, t: h.t, dur: 24, pick: null, course: h.course })), R = readHands(F.frames, notes, { aspect: F.aspect }); assert.ok(R.ok.pick); assert.ok(R.strokes.length > 0.95 * H.length);
    const film = R.strokes.map((s): Glimpse => ({ i: s.i, v: s.v, lift: s.lift })), still = quiet(H, film), P = pulseOf(H)!; assert.ok(Math.abs(P.bpm - 100) <= 1, k + ': ' + P?.bpm); H.forEach((h, i) => { h.beat = P.beat[i]; }); const S = decide(H, { film, rank }), Q = decide(H, { rank }), on = S.filter((s) => s.trust === 'sure' && s.beat != null && (s.beat < 0.12 || s.beat > 0.88)); assert.ok(S.filter((s) => s.trust === 'sure').length > 0.75 * S.length, 'certain ' + S.filter((s) => s.trust === 'sure').length + ' of ' + S.length); assert.ok(on.filter((s) => s.way === 'd').length > 0.85 * on.length);
    S.forEach((s, i) => { if (s.trust !== 'sure' || still.has(i)) return; total++; if (Q[i].way) { named++; if (Q[i].way === s.way) right++; } }); assert.ok(Q.every((s) => s.trust !== 'sure'));
    for (const late of [-0.066, 0.066]) { const X = readHands(F.frames.map((f: any) => ({ ...f, t: f.t + late })), notes, { aspect: F.aspect }), by = new Map(X.strokes.map((s) => [s.i, s])); assert.equal(X.late, Math.sign(late), k + ' ' + late); const both = R.strokes.filter((s) => s.sure && by.get(s.i)?.sure); assert.ok(both.length > 0.95 * R.strokes.filter((s) => s.sure).length); assert.ok(both.filter((s) => by.get(s.i)!.dir === s.dir).length >= 0.98 * both.length, 'a film ' + late + ' late'); }
  } assert.ok(right >= 0.95 * named, 'right ' + right + ' of ' + named); assert.ok(named >= 0.6 * total, 'named ' + named + ' of ' + total); console.log('      real strokes with a certain direction ' + total + ', named from sound alone ' + named + ', right ' + right);
});
