/* The examination of an oud: what a picture can tell, what it cannot, and what is made of woods, sizes, hand, ear and price. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { type OudFacts, CHECKS, SIZES, WOODS, examine, kindOf, sizesOf, suits, widthOf, woodOf } from '../engine/luthier.ts';
import { type Marks, type Pic, type Pt, grainOf, outline, shapeOf } from '../engine/outline.ts';
import { heardOf, isTest, ringsOf } from '../engine/ring.ts';
import { listen } from '../engine/listen.ts';
import { placeOf } from '../engine/errors.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { renderPluck } from '../engine/oud.ts';
import { resample } from '../engine/dsp.ts';
import { readWav } from '../engine/metronome.ts';
import { nearest } from '../engine/verdict.ts';
const REAL = process.env.MIZAN_REAL || ''; // private recordings of a real oud, never part of the project
const F = new URL('.', import.meta.url).pathname, dice = (seed: number) => { let s = seed; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); };

/* An oud that is drawn, so that its true shape is known. `fat` widens the right half around a place, `lean` turns the camera, `far` is the ground against the wood. */
const HALF: [number, number][] = [[0, 0.16], [0.1, 0.38], [0.2, 0.57], [0.3, 0.73], [0.4, 0.86], [0.5, 0.95], [0.6, 0.995], [0.7, 0.995], [0.8, 0.93], [0.9, 0.74], [0.96, 0.5], [1, 0.02]];
const half = (x: number) => { if (x < 0 || x > 1) return -1; for (let i = 1; i < HALF.length; i++) if (x <= HALF[i][0]) { const [a, p] = HALF[i - 1], [b, q] = HALF[i]; return p + ((q - p) * (x - a)) / (b - a); } return 0; };
interface Draw { L?: number; turn?: number; fat?: number; at?: number; lean?: number; bridge?: number; hole?: number; ground?: number; lines?: number; slant?: number; width?: number; seed?: number }
function drawn(o: Draw = {}): { p: Pic; m: Marks } {
  const { L = 520, turn = 0, fat = 0, at = 0.62, lean = 0, bridge = 0, hole = 0, ground = 205, lines = 0, slant = 0, width = 0.76, seed = 3 } = o, w = Math.round(L * 1.5), h = Math.round(L * 1.72), d = new Uint8ClampedArray(4 * w * h), r = dice(seed), th = (turn * Math.PI) / 180, cx = w / 2, cy = h / 2, J = 0.42 * L; // the face runs from J to J + L
  // camera: a point (c across, a along) of the flat face, in lengths of the face, lands at q(c, a); `lean` turns it about its long axis
  const cam = (c: number, a: number): Pt => { const z = 1 + lean * c, X = (c / z) * L, Y = ((a - 0.5) / z) * L + 0.21 * L; return [cx + X * Math.cos(th) - Y * Math.sin(th), cy + X * Math.sin(th) + Y * Math.cos(th)]; }, back = (x: number, y: number): Pt => { const X = ((x - cx) * Math.cos(th) + (y - cy) * Math.sin(th)) / L, Y = (-(x - cx) * Math.sin(th) + (y - cy) * Math.cos(th) - 0.21 * L) / L, c = X / (1 - lean * X), z = 1 + lean * c; return [c, Y * z + 0.5]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [c, a] = back(x, y), H = (half(a) * width) / 2, R = H + (fat * width * Math.exp(-(((a - at) / 0.13) ** 2))), inside = c < 0 ? -c <= H : c <= R, neck = a > -0.42 && a < 0.02 && Math.abs(c) < 0.045, e = 4 * (y * w + x); let v = [ground, ground, ground - 6]; if (neck) v = [60, 38, 26]; if (inside) { const g = lines ? 16 * Math.cos((2 * Math.PI * (c * Math.cos((slant * Math.PI) / 180) + (a - 0.5) * Math.sin((slant * Math.PI) / 180))) / lines) : 0; v = [206 + g, 150 + g, 96 + g]; if (Math.hypot(c - hole, a - 0.42) < 0.1) v = [30, 24, 20]; if (Math.abs(a - 0.85 - Math.tan((bridge * Math.PI) / 180) * c) < 0.012 && Math.abs(c) < 0.15) v = [35, 25, 20]; }
    const n = 10 * (r() - 0.5); d[e] = v[0] + n; d[e + 1] = v[1] + n; d[e + 2] = v[2] + n; d[e + 3] = 255;
  } void J;
  const t = Math.tan((bridge * Math.PI) / 180); return { p: { w, h, d }, m: { nut: cam(0, -0.42), joint: cam(0, 0), tail: cam(0, 1), hole: cam(hole, 0.42), bl: cam(-0.15, 0.85 - 0.15 * t), br: cam(0.15, 0.85 + 0.15 * t) } };
}

test('a drawn oud: its halves are equal, and the picture says so whichever way it is turned', () => {
  for (const turn of [0, 90, -90, 7, 180]) { const { p, m } = drawn({ turn }), s = shapeOf(p, m); assert.equal(s.oblique, false, 'turned by ' + turn); assert.ok(s.clear > 0.9, 'clear ' + s.clear); assert.ok(s.worst.v < 0.006, 'greatest ' + s.worst.v + ' turned by ' + turn); assert.ok(Math.abs(s.width - 0.757) < 0.012, 'width ' + s.width); assert.ok(Math.abs(s.bridge!) < 0.3 && s.line! < 0.002, s.bridge + ' ' + s.line); }
});
test('a half that is fuller is found, at its place and by about two thirds of its size', () => {
  for (const [fat, at] of [[0.025, 0.62], [0.04, 0.5], [-0.03, 0.7], [0.03, 0.35]] as const) { const { p, m } = drawn({ fat, at }), s = shapeOf(p, m), F = Math.abs(fat); assert.ok(s.worst.v > 0.48 * F && s.worst.v < 1.05 * F, fat + ' told as ' + s.worst.v); assert.ok(Math.abs(s.worst.x - at) < 0.13, 'at ' + s.worst.x + ' for ' + at); assert.equal(s.worst.side, fat > 0 ? 'r' : 'l'); assert.ok(!examine({ shape: s }).craft.some((l) => l.ar.includes('لا فرق ظاهر')), fat + ' is not passed over'); }
});
test('a camera that leans, and points set by hand, are not counted against the maker; one that leans too far is refused', () => {
  const r = dice(21); for (let k = 0; k < 8; k++) { const { p, m } = drawn({ lean: 0.1 * (r() - 0.5), turn: 14 * (r() - 0.5), L: 430 + 20 * k, seed: k }), n = (q: Pt): Pt => [q[0] + 4 * (r() - 0.5), q[1] + 4 * (r() - 0.5)], s = shapeOf(p, { ...m, joint: n(m.joint), tail: n(m.tail) }); assert.equal(s.oblique, false); assert.ok(s.worst.v < 0.0085, k + ': ' + s.worst.v); }
  const far = drawn({ lean: 0.24 }), z = shapeOf(far.p, far.m); assert.equal(z.oblique, true); const R = examine({ shape: z }); assert.equal(R.groups.find((g) => g.id === 'shape')!.v, null); assert.ok(R.open.pic.some((x) => x.includes('الصورة مائلة'))); assert.ok(!R.craft.some((l) => l.from === 'pic'));
});
test('bridge and hole that stand off are told, and a ground of the same colour gives no outline', () => {
  const a = drawn({ bridge: 2.6 }), s = shapeOf(a.p, a.m); assert.ok(Math.abs(Math.abs(s.bridge!) - 2.6) < 0.4, 'bridge ' + s.bridge); const b = drawn({ hole: 0.04 }), q = shapeOf(b.p, b.m); assert.ok(q.line! > 0.012, 'line ' + q.line); assert.ok(examine({ shape: q }).craft.some((l) => l.tone === 'bad' && l.ar.includes('ليست على خط واحد')));
  const d = drawn({ ground: 153 }); for (let i = 0; i < d.p.d.length; i += 4) { const v = (d.p.d[i] + d.p.d[i + 1] + d.p.d[i + 2]) / 3; d.p.d[i] = d.p.d[i + 1] = d.p.d[i + 2] = 150 + 0.15 * (v - 150); } assert.equal(shapeOf(d.p, d.m).oblique, true);
});
test('the grain of the face: its slant and its lines are read where the picture is large enough, and nowhere else', () => {
  for (const [slant, lines] of [[0, 0.0105], [4, 0.0105], [-3, 0.014]] as const) { const { p, m } = drawn({ L: 900, lines, slant }), g = grainOf(p, m); assert.ok(g, 'read at ' + slant); assert.ok(Math.abs(Math.abs(g!.angle) - Math.abs(slant)) < 0.7, 'angle ' + g!.angle + ' for ' + slant); assert.ok(Math.abs(g!.step - lines) < 0.0012, 'step ' + g!.step + ' for ' + lines); assert.ok(g!.even == null || g!.even < 0.2, 'even ' + g!.even); }
  const small = drawn({ L: 420, lines: 0.0105 }), plain = drawn({ L: 900 }); assert.equal(grainOf(small.p, small.m), null); assert.equal(grainOf(plain.p, plain.m), null, 'wood without lines');
});
test('a real oud in a museum photograph: even, on one line, its grain straight', (t) => {
  const r = spawnSync('python3', ['-c', 'import sys;from PIL import Image;a=Image.open(sys.argv[1]).convert("RGBA");sys.stdout.buffer.write(a.width.to_bytes(4,"little")+a.height.to_bytes(4,"little")+a.tobytes())', F + 'e2e/fixtures/oud-met.jpg'], { maxBuffer: 1 << 28 }); if (r.status !== 0) { t.skip('no picture reader here'); return; } const b = r.stdout, p: Pic = { w: b.readUInt32LE(0), h: b.readUInt32LE(4), d: new Uint8ClampedArray(b.buffer, b.byteOffset + 8, b.length - 8) }, m: Marks = { nut: [629, 376], joint: [631, 745], tail: [633, 1586], bl: [509, 1461], br: [757, 1461], hole: [633, 1084] };
  const s = shapeOf(p, m), g = grainOf(p, m, s); assert.equal(s.oblique, false); assert.ok(s.clear > 0.95 && s.worst.v < 0.009 && s.line! < 0.003 && Math.abs(s.bridge!) < 0.5, JSON.stringify([s.clear, s.worst, s.line, s.bridge])); assert.ok(Math.abs(s.width - 0.785) < 0.01, String(s.width)); assert.ok(g && Math.abs(g.angle) < 0.6 && g.n >= 8, JSON.stringify(g));
  const off = shapeOf(p, { ...m, joint: [612, 745] }); assert.ok(off.line! > 0.012, 'a point set wrongly shows: ' + off.line); assert.equal(shapeOf(p, { ...m, br: [757, 1500] }).oblique, true);
});

test('woods: each has its places, light wood suits the face, and a wood without a documented figure gets no mark', () => {
  assert.equal(new Set(WOODS.map((w) => w.id)).size, WOODS.length); for (const w of WOODS) { assert.ok(w.for.length && w.ar); if (w.rho) assert.ok(w.rho[0] <= w.rho[1] && w.rho[0] > 300 && w.rho[1] < 1400, w.id); for (const p of w.for) assert.ok(suits(p, w).ar.length > 10, w.id + ' ' + p); }
  const v = (p: any, id: string) => suits(p, woodOf(id)!).v; assert.ok(v('face', 'spruce')! > v('face', 'pine')! && v('face', 'pine')! > v('face', 'ply')!); assert.ok(v('pegs', 'ebony')! > v('pegs', 'plastic')!); assert.equal(v('bowl', 'padauk'), null); assert.equal(v('bowl', 'other'), null);
  const R = examine({ wood: { bowl: 'padauk' } }); assert.equal(R.groups.find((g) => g.id === 'woodRest')!.v, null); assert.ok(R.woods.some((l) => l.ar.includes('لا رقم موثّق')) && R.woods.some((l) => l.ar.includes('الصورة لا تثبته')));
});
test('sizes: the neck is a third of the string, and what lies off is told in cents', () => {
  const row = (m: any, k?: any) => Object.fromEntries(sizesOf(m, k).map((r) => [r.id, r])); assert.equal(row({ scale: 60, neck: 20 }).neck.state, 'in'); const long = row({ scale: 60, neck: 21 }).neck; assert.equal(long.state, 'out'); assert.match(long.ar2, /فوق الخامسة بـ 44 سنتاً/); assert.match(row({ scale: 60, neck: 19.4 }).neck.ar2, /تحت الخامسة/);
  assert.equal(kindOf(undefined, { scale: 58.5 }), 'turk'); assert.equal(kindOf(undefined, { scale: 61 }), 'arab'); assert.equal(kindOf('tunis', { scale: 61 }), null); assert.equal(kindOf(undefined, {}), null);
  assert.equal(row({ depth: 16.5 }, 'iraq').depth.state, 'in'); assert.notEqual(row({ depth: 16.5 }, 'arab').depth.state, 'in'); assert.equal(row({ depth: 18 }, 'tunis').depth.state, 'none'); assert.equal(row({ pick: 11, action: 4 }, 'arab').pick.state, 'none'); for (const s of SIZES) assert.ok(s.min < s.max && s.ar);
});

const FINE: Record<string, string> = { grain: 'even', crack: 'no', belly: 'flat', inside: 'clean', bridge: 'yes', ribs: 'tight', heel: 'tight', finish: 'thin', rose: 'cut', edge: 'even', neck: 'yes', board: 'smooth', press: 'easy', pegs: 'good', buzz: 'no' }, GOOD: OudFacts = { m: { scale: 61, neck: 20.3, body: 50, width: 37, depth: 19 }, wood: { face: 'spruce', bowl: 'walnut', neck: 'mahogany', board: 'ebony', pegs: 'rosewood' }, see: FINE };
test('with too little there is no mark, and what is missing is asked for', () => {
  const R = examine({}); assert.equal(R.score, null); assert.equal(R.known, 0); assert.match(R.word, /لا تكفي/); assert.equal(R.pros.length + R.cons.length, 0); assert.ok(R.open.pic.length > 3 && R.open.hand.length > 5 && R.open.ear.length >= 2 && R.open.said.includes('السعر')); assert.equal(examine({ wood: { face: 'spruce' } }).score, null);
  const n = CHECKS.length; assert.equal(new Set(CHECKS.map((c) => c.id)).size, n); assert.deepEqual(Object.keys(FINE).sort(), CHECKS.map((c) => c.id).sort()); for (const c of CHECKS) assert.ok(FINE[c.id] === c.opts[0].id && c.opts[0].v >= 9 && c.opts.length >= 3);
});
test('nothing about sound is ever told from pictures, woods and sizes', () => {
  const { p, m } = drawn(), R = examine({ ...GOOD, shape: shapeOf(p, m) }), s = R.groups.find((g) => g.id === 'sound')!; assert.equal(s.v, null); assert.equal(s.known, 0); assert.ok(R.effect.length > 1 && R.effect.every((l) => l.likely && l.from !== 'mic')); assert.ok(R.tech.some((x) => x.includes('لم يُسمع بعد'))); assert.ok(R.open.ear.some((x) => x.includes('الرنين'))); assert.ok(!R.pros.some((l) => l.likely) && !R.cons.some((l) => l.likely), 'a likely effect is neither a strength nor a weakness'); assert.ok(R.score!.hi > R.score!.v - 1e-9 && R.score!.lo < R.score!.v);
});
test('the mark: more knowledge narrows it, and a fault that forbids buying holds it down', () => {
  const few = examine({ ...GOOD, see: { crack: 'no', heel: 'tight', bridge: 'yes' } }), all = examine(GOOD); assert.ok(few.score && all.score); assert.ok(all.score!.hi - all.score!.lo < few.score!.hi - few.score!.lo); assert.ok(all.score!.v >= 8.5, 'a sound oud: ' + all.score!.v); assert.ok(all.known > 0.75 && few.known < all.known);
  for (const c of CHECKS) for (const o of c.opts.filter((x) => x.stop)) { const R = examine({ ...GOOD, see: { ...FINE, [c.id]: o.id } }); assert.ok(R.score!.v <= 4.5 && R.score!.hi <= 5, c.id); assert.match(R.word, /لا يُشترى/); assert.ok(R.capped && R.cons.some((l) => l.ar === o.say)); }
  const worn = examine({ ...GOOD, see: { ...FINE, pegs: 'slip', board: 'worn' } }); assert.ok(worn.score!.v < all.score!.v); assert.ok(worn.cons.length >= 2 && !worn.capped);
});
test('the grain counts in the mark of the face: by eye first, by the picture where the eye was not asked', () => {
  const v = (F: OudFacts) => examine(F).groups.find((g) => g.id === 'woodFace')!; const eye = v({ wood: { face: 'spruce' }, see: { grain: 'knot' } }), pic = v({ wood: { face: 'spruce' }, grain: { angle: 6, even: 0.1, perCm: null } }), none = v({ wood: { face: 'spruce' } }); assert.ok(eye.v! < pic.v! && pic.v! < none.v!); assert.ok(none.known < 0.7 && eye.known === 1); assert.ok(!examine({ grain: { angle: 0, even: 0.1, perCm: 5 } }).open.pic.includes('عروق الوجه')); assert.ok(examine({}).open.pic.includes('عروق الوجه'));
});
test('tape and picture that disagree are told, and the picture only hints at a width', () => {
  const S = shapeOf(...(Object.values(drawn()) as [Pic, Marks])); assert.equal(examine({ shape: S, m: { body: 50, width: 38 } }).clash, null); assert.match(examine({ shape: S, m: { body: 50, width: 33 } }).clash!, /المتر والصورة لا يتفقان/); assert.ok(Math.abs(widthOf({ body: 50 }, S)! - 38) < 0.7); assert.equal(widthOf({}, S), null); assert.equal(widthOf({ body: 50 }, { ...S, oblique: true }), null);
});
test('the price is weighed against what is known, in any money, and an old oud is left to those who know old ouds', () => {
  const p = (F: OudFacts, v: number, rate = 1) => examine({ ...F, price: { v, rate, cur: 'x' } }).price!; assert.equal(p(GOOD, 900).tier, 'mid'); assert.equal(p(GOOD, 900).verdict, 'fair'); assert.equal(p(GOOD, 2790, 3.1).usd, 900); assert.equal(p({ ...GOOD, made: { by: 'maker' } }, 3000).tier, 'pro'); const cheap: OudFacts = { ...GOOD, wood: { face: 'ply', bowl: 'beech' }, made: { by: 'factory' } }; assert.equal(p(cheap, 900).verdict, 'high'); assert.equal(p(cheap, 150).verdict, 'low'); assert.ok(p({}, 900).ar.some((x) => x.includes('قد تتغير الفئة')));
  const old = p({ ...GOOD, made: { year: '١٩٣٠', by: 'maker' } }, 4000); assert.equal(old.verdict, 'old'); assert.equal(old.tier, null); assert.equal(examine(GOOD).price, null);
});

/* every course open twice, then four notes going up, as the app asks for it */
async function played(o: { dead?: number; faint?: string; drop?: number }) {
  const FS = 32000, C = coursesOf(TUNINGS[0], 440), up = [...C].sort((a, b) => a.freq - b.freq), y = new Float32Array(FS * 76); let t = 0.6, n = 0; const r = dice(11); for (const c of up) for (const s of [0, 0, 200, 300, 350, 400]) { const k = 6900 + 1200 * Math.log2(c.freq / 440) + s, x = renderPluck(440 * 2 ** ((k - 6900) / 1200), FS, 1.9, { open: s === 0, seed: n++ }), g = c.id === o.faint ? 10 ** (-(o.drop || 0) / 20) : 1, dead = o.dead != null && Math.abs(k - o.dead) < 20, a = Math.round(t * FS); for (let i = 0; i < x.length; i++) y[a + i] += x[i] * g * (dead ? Math.exp((-i / FS) * 14) : 1); t += 2; }
  for (let i = 0; i < y.length; i++) y[i] = y[i] * 0.7 + 0.0012 * (r() - 0.5); return told(resample(y, FS, 16000));
}
async function told(x: Float32Array) {
  const C = coursesOf(TUNINGS[0], 440), R = ringsOf(x, (await listen(x, 3500, 8400, 440)).plucks); return { R, H: heardOf(R, (c) => { const p = placeOf(c, C, 440), k = p && C.find((q) => q.i === p.course); return p && k ? { i: k.i, ar: k.id, open: p.open, low: k.freq < 95 } : null; }, (c) => nearest(c)) };
}
test('the sound test: a dead note and a faint course are found, and an even oud has neither', async () => {
  const bad = await played({ dead: 5300, faint: 'G3', drop: 12 }); assert.ok(bad.R.length >= 34, bad.R.length + ' notes'); assert.equal(isTest(bad.H), true); assert.equal(bad.H.dead.length, 1); assert.equal(bad.H.dead[0].ar, 'فا'); assert.equal(bad.H.dead[0].on, 'D3'); assert.equal(bad.H.faint, 'G3'); assert.ok(Math.abs(bad.H.spread - 12) < 1.5, 'spread ' + bad.H.spread);
  const R = examine({ heard: bad.H }); assert.ok(R.effect.some((l) => l.from === 'mic' && l.ar.includes('فا'))); assert.ok(R.groups.find((g) => g.id === 'sound')!.v! < 7);
  const good = await played({}); assert.equal(good.H.dead.length, 0); assert.ok(good.H.spread < 3, 'spread ' + good.H.spread); assert.ok(examine({ heard: good.H }).groups.find((g) => g.id === 'sound')!.v! > 9); for (let c = 0; c < 6; c++) { const mean = (L: typeof good.R) => L.reduce((v, r) => v + r.ring!, 0) / L.length, own = good.R.map((r) => ({ r, k: Math.round((r.t - 0.6) / 2) })).filter((x) => Math.floor(x.k / 6) === c && x.r.ring != null), open = own.filter((x) => x.k % 6 < 2).map((x) => x.r), stopped = own.filter((x) => x.k % 6 > 1).map((x) => x.r); assert.ok(open.length === 2 && stopped.length >= 3, 'string ' + c); assert.ok(mean(open) > 1.25 * mean(stopped), 'the open string ' + c + ' rings longer than its stopped notes: ' + mean(open).toFixed(2) + ' against ' + mean(stopped).toFixed(2)); }
});
test('the report does not contradict itself: no opinion only where there is no mark, a small bowl of usual sizes is below the middle and not below the usual', () => {
  for (const F of [GOOD, { ...GOOD, see: { crack: 'no', heel: 'tight' } }, { m: { scale: 58.5, width: 34 }, wood: { face: 'cedar', bowl: 'mahogany' }, see: { crack: 'no', pegs: 'good', finish: 'thin', board: 'smooth' } }] as OudFacts[]) {
    const R = examine(F), said = (k: string) => R.tech.find((x) => x.startsWith(k)) || '', none = said('لا رأي بعد في'), few = said('فُحص القليل من'); for (const g of R.groups) if (g.id !== 'sound') { assert.equal(none.includes(g.ar), g.v == null, g.ar + ': ' + none); assert.equal(few.includes(g.ar), g.v != null && g.known < 0.4, g.ar + ': ' + few); }
  }
  const small = examine({ ...GOOD, m: { scale: 61, neck: 20.3, body: 48, width: 36, depth: 18 } }); assert.ok(small.sizes.every((x) => x.state === 'in')); const v = small.effect.find((l) => l.ar.includes('حجم القصعة'))!.ar; assert.match(v, /أصغر من متوسط نوعها/); assert.ok(!v.includes('المعتاد')); assert.ok(!small.pros.some((l) => /^[^.]*\. [^.]*(فيُخدش|يتآكل)/.test(l.ar) && !/خفيف كما يحتاج/.test(l.ar)));
});
test('ordinary playing is not taken for the sound test: two real recordings', { skip: !REAL || !existsSync(REAL + '/film1873.wav') }, async () => {
  for (const f of ['film1873', 'film1861']) { const { y, fs } = readWav(readFileSync(REAL + '/' + f + '.wav')), { H } = await told(resample(y, fs, 16000)); assert.equal(isTest(H), false, f + ': ' + JSON.stringify(H)); assert.equal(H.dead.length, 0); assert.equal(examine({ heard: H }).groups.find((g) => g.id === 'sound')!.v, null); }
});
void outline;
