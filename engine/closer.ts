/* The second look of the reader. The first network (readnet.ts) says where the signs of a staff stand; here each note and each rest is looked at from near by a network of its own,
   which knows the signs that are rare on easy sheets: double accidentals, values to a hundred-and-twenty-eighth, strokes through the stem, other heads, slides, two marks on one note.
   A third small network reads what stands loose around the notes: the figures of groups and of meters, the count of bars of rest, the 8 of an octave line, a breath, a cut. */
import { ATT, FIGS, NEAR, NH, NS, type Net, TOP, seeFig, seeNote } from './readnet.ts';
import { pieces } from './words.ts';

/** The properties of a sign as the reader uses them: those of the first network, with room for what only the second one knows. */
export const WIDE: [string, number][] = ATT.map(([n, c]) => [n, n === 'na' ? 10 : n === 'nd' || n === 'rd' ? 8 : c]);
const offs = (G: [string, number][]) => { const m = new Map<string, [number, number]>(); let q = 0; for (const [n, c] of G) { m.set(n, [q, c]); q += c; } return m; }, A0 = offs(ATT), A1 = offs(WIDE), N0 = offs(NEAR), F0 = offs(FIGS), LEN = WIDE.reduce((a, q) => a + q[1], 0);
const soft = (a: Float32Array, at: number, n: number): number[] => { const v = Array.from(a.subarray(at, at + n)), m = Math.max(...v), e = v.map((x) => Math.exp(x - m)), s = e.reduce((x, y) => x + y, 0); return e.map((x) => x / s); };
/** What the second look tells about one note beside its value and its sign. */
export interface Near { /** chance of nothing, a head, a small head, a rest */ o: number[]; slashes: number; ps: number; head: '' | 'xh' | 'dh'; ph: number; go: number; gi: number; broken: number; marks: Record<'st' | 'te' | 'ac' | 'ma' | 'sm' | 'hm', number>; /** it stands under a tempo mark */ under?: boolean }
/** How much the first and the second look count where both know the kinds: found on staves that neither had seen. Weights of their own for every kind gained nothing there. */
export const TRUST = { nd: [0.5, 1], na: [0.4, 1], nt: [0.5, 1], rd: [1, 0.5], rt: [0.5, 1] } as Record<string, [number, number]>;

/** The first look laid out wide: a kind it does not know gets a small part of the one it would have been taken for. */
export function widen(a: Float32Array): Float32Array {
  const o = new Float32Array(LEN); for (const [n, c] of ATT) { const [p] = A0.get(n)!, [q, k] = A1.get(n)!; o.set(a.subarray(p, p + c), q); if (k === c) continue; if (n === 'na') { o[q + 8] = Math.max(o[q + 2], o[q + 4], o[q + 7]) - 2.5; o[q + 9] = Math.max(o[q + 1], o[q + 5], o[q + 6]) - 2.5; } else { o[q + 6] = o[q + 5] - 1; o[q + 7] = o[q + 5] - 2.5; } } return o;
}
/** Both looks weighed into one. */
function weigh2(a: Float32Array, b: Float32Array, name: string, from: string) { const [q, c] = A1.get(name)!, [p, k] = N0.get(from)!, x = soft(a, q, c), y = soft(b, p, k), [wa, wb] = TRUST[name]; for (let i = 0; i < c; i++) a[q + i] = wa * Math.log(Math.max(1e-6, x[i])) + wb * Math.log(Math.max(1e-6, y[i] ?? 1e-6)); }
/** Looks at a note or a rest from near and puts what it sees into its properties. */
export function closer(N: Net, I: Float32Array, W: number, z: { o: string; p: number; u: number; pos: number; a: Float32Array; near?: Near }): void {
  const b = seeNote(N, I, W, z.u * NS, (TOP + 4 - z.pos / 2) * NS), of = (n: string) => { const [p, k] = N0.get(n)!; return soft(b, p, k); }, o = of('o');
  if (z.o === 'n') { weigh2(z.a, b, 'nd', 'd'); weigh2(z.a, b, 'na', 'a'); weigh2(z.a, b, 'nt', 't'); } else { weigh2(z.a, b, 'rd', 'd'); weigh2(z.a, b, 'rt', 't'); }
  const s = of('s'), h = of('h'), is = s.indexOf(Math.max(...s)), ih = h.indexOf(Math.max(...h)), yes = (n: string) => of(n)[1]; z.near = { o, slashes: is, ps: s[is], head: (['', 'xh', 'dh'] as const)[ih], ph: h[ih], go: yes('go'), gi: yes('gi'), broken: yes('ap'), marks: { st: yes('st'), te: yes('te'), ac: yes('ac'), ma: yes('ma'), sm: yes('sm'), hm: yes('hm') } };
}

/** The accidental before a small note is as small as the note itself, and neither look knows it at that size. The place is enlarged until the note is as large as any other, and looked at again. */
export function smallSign(N: Net, I: Float32Array, W: number, z: { u: number; pos: number; a: Float32Array }): void {
  const w = 100, [p, k] = N0.get('a')!, [q] = A1.get('na')!, s = new Float64Array(k), Q = [0.62, 0.7], ink = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= NH ? 0 : I[y * W + x]);
  for (const f of Q) { const J = new Float32Array(w * NH); for (let y = 0; y < NH; y++) for (let x = 0; x < w; x++) { const fx = z.u * NS + (x - 50) * f, fy = (TOP + 4 - z.pos / 2) * NS + (y - 80) * f, ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy; J[y * w + x] = (ink(ix, iy) * (1 - ax) + ink(ix + 1, iy) * ax) * (1 - ay) + (ink(ix, iy + 1) * (1 - ax) + ink(ix + 1, iy + 1) * ax) * ay; } soft(seeNote(N, J, w, 50, 80), p, k).forEach((x, i) => { s[i] += Math.log(x + 1e-6) / Q.length; }); }
  for (let i = 0; i < k; i++) z.a[q + i] = s[i];
}
/** A sign of the key from near: it is looked at as if it stood before a note, from three places beside it. The first look alone took the flat of some printing programs for a half-flat, and with it E flat for another note through the whole piece. Order: sharp, flat, half-flat, half-sharp. */
export function keySign(N: Net, I: Float32Array, W: number, z: { u: number; pos: number; a: Float32Array }): void {
  const s = [0, 0, 0, 0]; for (const d of [1.1, 1.3, 1.5]) { const b = seeNote(N, I, W, (z.u + d) * NS, (TOP + 4 - z.pos / 2) * NS), [p] = N0.get('a')!, v = [1, 2, 4, 5].map((k) => b[p + k]), m = Math.max(...v), e = v.map((x) => Math.exp(x - m)), q = e.reduce((x, y) => x + y, 0); e.forEach((x, k) => { s[k] += Math.log(x / q + 1e-6) / 3; }); }
  const [q] = A1.get('k')!, f = soft(z.a, q, 4); s.forEach((x, k) => { z.a[q + k] = x + 0.7 * Math.log(f[k] + 1e-3); });
}

const MARK6 = ['st', 'te', 'ac', 'ma', 'sm', 'hm'] as const, OWN4 = ['st', 'te', 'ac', 'ma'] as const;
/** For every mark: what the six answers of the second look count for it, then what the first look put beside the note, and a constant. */
const MARKS: number[][] = [
  [1.03, 0.09, 0.03, 0.24, 0.2, 0.22, 1.91, -0.08, 0.1, -0.39, 3.15],
  [0.1, 1.07, 0.03, 0.13, 0.2, 0.13, -0.07, 2.44, -0.03, 0.26, 2.47],
  [0.05, 0.08, 0.97, 0.2, 0.13, 0.15, -0.36, -0.23, 2.23, -0.09, 1.24],
  [0.2, -0.35, -0.41, 1.06, -0.03, 0.22, -0.92, -0.01, 0, 2.26, -3.73],
  [0.13, 0.03, -0.12, 0.23, 1.02, 0.1, -0.51, -0.1, -0.08, -0.1, 0.51],
  [0.04, 0.05, 0.13, -0.13, -0.01, 1.06, -0.05, -0.21, -0.72, -0.01, -0.73]];
/** The chance of every mark at one note. own: the chance that the first look gave to a mark which stands at this note. */
export function marksAt(m: Near['marks'], own: (k: 'st' | 'te' | 'ac' | 'ma') => number): Record<(typeof MARK6)[number], number> {
  const lg = (p: number) => Math.max(-6, Math.min(6, Math.log(Math.max(1e-4, p) / Math.max(1e-4, 1 - p)))), x = [...MARK6.map((k) => lg(m[k])), ...OWN4.map(own), 1]; return Object.fromEntries(MARK6.map((k, i) => [k, 1 / (1 + Math.exp(-MARKS[i].reduce((s, w, j) => s + w * x[j], 0)))])) as Record<(typeof MARK6)[number], number>;
}
/** A head that stands clear of the staff has a short line under it, or through it. The 8 of an octave line and other print have none. u, v: its middle along the staff and down from the highest line, in spaces. */
export function ledger(I: Float32Array, W: number, u: number, v: number): boolean {
  if (v > -0.8 && v < 4.8) return true; const side = (y: number, a: number, b: number) => { let top = 0; for (let d = -2; d <= 2; d++) { let s = 0, n = 0; for (let x = Math.round((u + a) * NS); x <= Math.round((u + b) * NS); x++) { if (x < 0 || x >= W || y + d < 0 || y + d >= NH) continue; s += I[(y + d) * W + x]; n++; } if (n) top = Math.max(top, s / n); } return top; };
  // one for every space it stands away; of three or more a faint one may be missing
  const n = Math.max(1, Math.floor((v < 2 ? -v : v - 4) + 0.3)); let k = 0; for (let l = 1; l <= n; l++) { const y = Math.round((TOP + (v < 2 ? -l : 4 + l)) * NS); if (Math.max(side(y, 0.7, 0.88), side(y, -0.88, -0.7)) > 0.28) k++; } return k >= n - (n > 2 ? 1 : 0);
}

/* ---------- loose figures ---------- */
export interface Figure { k: 'num' | 'breath' | 'cut'; /** the number */ n: number; p: number; /** its middle: along the staff, and down from the highest line, in spaces */ u: number; v: number; w: number; h: number; /** the empty space between it and the ink of the staff it was found from, in spaces */ gap?: number; /** its place on the page, in dots */ x?: number; y?: number; /** it stands where a page prints its fingers */ finger?: boolean }
/** What the third network sees at a place: the chances of nothing, a number, a breath, a cut, and the number with its chance. */
export function figureAt(N: Net, I: Float32Array, W: number, u: number, v: number): { kind: number[]; n: number; pn: number; tens: number[]; ones: number[] } { const r = seeFig(N, I, W, u * NS, (v + TOP) * NS), g = (n: string) => { const [p, k] = F0.get(n)!; return soft(r, p, k); }, tens = g('tens'), ones = g('ones'), t = tens.indexOf(Math.max(...tens)), o = ones.indexOf(Math.max(...ones)); return { kind: g('kind'), n: 10 * t + o, pn: tens[t] * ones[o], tens, ones }; }
const INKED = 0.42;
/** The staff without its lines: a thin run of ink on the place of a line goes, what is thicker or crosses it stays. */
export function bare(I: Float32Array, W: number, /** how many spaces lower than usual the strip begins */ lift = 0): Uint8Array {
  const b = new Uint8Array(W * NH); for (let i = 0; i < b.length; i++) b[i] = I[i] > INKED ? 1 : 0; const thin = Math.round(0.36 * NS);
  for (let l = 0; l < 5; l++) { const c = Math.round((TOP + l - lift) * NS); if (c < 3 || c > NH - 4) continue; for (let x = 0; x < W; x++) { let y = -1; for (const d of [0, -1, 1, -2, 2]) if (b[(c + d) * W + x]) { y = c + d; break; } if (y < 0) continue; let a = y, e = y; while (a > 0 && b[(a - 1) * W + x]) a--; while (e < NH - 1 && b[(e + 1) * W + x]) e++; if (e - a + 1 <= thin) for (let q = a; q <= e; q++) b[q * W + x] = 0; } }
  return b;
}
interface Loose { x0: number; y0: number; x1: number; y1: number; n: number }
/** The same ink without what runs straight for longer than three spaces, level or slanting: beams, and the flat part of a slur. On small print a figure can touch them, and is one piece with them until they are taken away. */
function unbeamed(b: Uint8Array, W: number): Uint8Array {
  const out = b.slice(), need = Math.round(3 * NS); for (let k = -9; k <= 9; k++) { const m = k * 0.05, at = (x: number, y: number) => { const Y = y + Math.round(m * x); return Y >= 0 && Y < NH && b[Y * W + x] === 1; }, d = Math.ceil(Math.abs(m) * W); for (let y = m > 0 ? -d : 0; y < NH + (m < 0 ? d : 0); y++) { let from = -1; for (let x = 0; x <= W; x++) { if (x < W && at(x, y)) { if (from < 0) from = x; continue; } if (from >= 0 && x - from >= need) for (let q = from; q < x; q++) out[(y + Math.round(m * q)) * W + q] = 0; from = -1; } } }
  return out;
}
/** Numbers, breaths and cuts that stand loose on a staff. */
export function figures(N: Net, I: Float32Array, W: number, b: Uint8Array, taken: (u: number, v: number) => boolean): Figure[] {
  const small = (q: Loose) => { const h = (q.y1 - q.y0) / NS, w = (q.x1 - q.x0) / NS; return h >= 0.6 && h <= 3 && w >= 0.15 && w <= 3.2 && q.n >= 0.05 * NS * NS && q.y0 > 0 && q.y1 < NH; }, first = pieces(b, W, NH).filter(small), stuck = new Set(pieces(unbeamed(b, W), W, NH).filter((q) => small(q) && q.y1 - q.y0 > 0.75 * NS && q.y1 - q.y0 < 2 * NS && q.x1 - q.x0 > 0.35 * NS && !first.some((z) => z.x0 < q.x1 && z.x1 > q.x0 && z.y0 < q.y1 && z.y1 > q.y0)));
  const L = [...first, ...stuck].sort((a, z) => a.x0 - z.x0), C: Loose[] = [...L], out: Figure[] = [];
  // two digits of one number, or the two strokes of a cut, are looked at together
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].x0 - L[i].x1 < 0.6 * NS; j++) { const a = L[i], z = L[j], h = a.y1 - a.y0; if (z.x0 <= a.x0 || Math.abs(z.y0 - a.y0) > 0.3 * h || Math.abs(z.y1 - a.y1) > 0.3 * h) continue; const q = { x0: a.x0, y0: Math.min(a.y0, z.y0), x1: z.x1, y1: Math.max(a.y1, z.y1), n: a.n + z.n }; C.push(q); if (stuck.has(a) || stuck.has(z)) stuck.add(q); }
  const S = C.flatMap((q) => { const u = (q.x0 + q.x1) / 2 / NS, v = (q.y0 + q.y1) / 2 / NS - TOP, w = (q.x1 - q.x0) / NS, h = (q.y1 - q.y0) / NS; if (w > 3.2 || taken(u, v) || downBow(I, W, q)) return []; const f = figureAt(N, I, W, u, v), k = f.kind.indexOf(Math.max(...f.kind)); if (!k) return []; const p = f.kind[k] * (k === 1 ? f.pn : 1); return p > (stuck.has(q) ? 0.75 : 0.35) && (k === 1 || !stuck.has(q)) ? [{ k: (['num', 'num', 'breath', 'cut'] as const)[k], n: k === 1 ? f.n : 0, p, u, v, w, h }] : []; });
  // a figure that touches the lowest or the highest line of the staff lost most of its ink with that line: what is left of it says where to look
  for (const q of pieces(b, W, NH)) { const u = (q.x0 + q.x1) / 2 / NS, v = (q.y0 + q.y1) / 2 / NS - TOP, h = (q.y1 - q.y0) / NS, low = v > 4.2 && v < 5.7; if (small(q) || h < 0.2 || h > 1.2 || q.x1 - q.x0 > 1.2 * NS || !(low || (v > -1.7 && v < -0.2)) || taken(u, v)) continue; if (S.some((s) => Math.abs(s.u - u) < 1.3 && Math.abs(s.v - (low ? 4.85 : -0.85)) < 1.3)) continue; const F = [-0.3, 0, 0.3].flatMap((du) => (low ? [4.7, 5] : [-0.7, -1]).map((y) => { const f = figureAt(N, I, W, u + du, y); return { k: 'num' as const, n: f.n, p: f.kind[1] * f.pn, u: u + du, v: y, w: 0.9, h: 1.3 }; })), top = F.reduce((x, y) => (y.p > x.p ? y : x)); /* it says the same from every side */ if (F.filter((f) => f.n === top.n).reduce((m, f) => m + f.p, 0) / F.length > 0.8 && !taken(top.u, top.v)) S.push(top); }
  // of several boxes over one figure the surest stays; a number of two digits beats its own halves
  S.sort((a, z) => (z.n > 9 ? 0.25 : 0) + z.p - (a.n > 9 ? 0.25 : 0) - a.p); for (const s of S) if (!out.some((q) => Math.abs(q.u - s.u) < Math.max(0.8, (q.w + s.w) / 2) && Math.abs(q.v - s.v) < 1)) out.push(s); for (const f of out) f.gap = gapOf(b, W, f); return out.sort((a, z) => a.u - z.u);
}
/** The sign for a stroke down of the plectrum: a thick bar on two thin legs, with nothing between them. The look at the figures takes it for a 5 or a 10. */
export function downBow(I: Float32Array, W: number, q: { x0: number; x1: number; y0: number; y1: number }): boolean {
  const w = q.x1 - q.x0, h = q.y1 - q.y0, at = (x: number, y: number) => { const X = Math.round(q.x0 + x * w), Y = Math.round(q.y0 + y * h); return X >= 0 && X < W && Y >= 0 && Y < NH ? I[Y * W + X] : 0; }; if (w < 0.7 * NS || w > 2.2 * NS || h < 0.7 * NS || h > 2.2 * NS) return false;
  let bar = 0, gap = 0, legs = 0; for (let i = 0; i <= 10; i++) { bar += Math.max(at(i / 10, 0.12), at(i / 10, 0.2)) > 0.5 ? 1 : 0; if (i > 2 && i < 8) for (const y of [0.62, 0.75, 0.88]) gap = Math.max(gap, at(i / 10, y)); } for (const y of [0.62, 0.75, 0.88]) legs += Math.min(Math.max(at(0.02, y), at(0.08, y), at(0.14, y)), Math.max(at(0.98, y), at(0.92, y), at(0.86, y))) > 0.35 ? 1 : 0; return bar >= 10 && legs === 3 && gap < 0.3;
}
/** How far a loose sign over or under a staff stands from the next ink of that staff. */
function gapOf(b: Uint8Array, W: number, f: Figure): number {
  const d = f.v < 2 ? 1 : -1, y0 = Math.round((f.v + TOP + (d * f.h) / 2) * NS) + 2 * d; let g = 99; for (let x = Math.max(0, Math.round((f.u - 1.2) * NS)); x <= Math.min(W - 1, Math.round((f.u + 1.2) * NS)); x += 2) for (let y = y0; y >= 0 && y < NH && Math.abs(y - y0) < g; y += d) if (b[y * W + x]) { g = Math.abs(y - y0); break; } return g / NS;
}
/** Places where a head may stand that has the shape of a cross, which the first look does not know: two strokes of the size of a head that cross each other, with empty paper between their arms. In spaces; the surest first. */
export function crosses(I: Float32Array, W: number): { u: number; v: number; q: number }[] {
  const ink = (x: number, y: number) => { const X = Math.round(x), Y = Math.round(y); return X < 0 || Y < 0 || X >= W || Y >= NH ? 0 : Math.min(1, I[Y * W + X]); }, out: { u: number; v: number; q: number }[] = [], side = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  for (let h = -10; h <= 18; h++) { const y = (h / 2 + TOP) * NS; for (let x = NS; x < W - NS; x++) { if (ink(x, y) < 0.4) continue; let arms = 1; for (const [a, b] of side) { let m = 0; for (const t of [0.35, 0.65, 0.88]) m += Math.max(ink(x + a * t * 5, y + b * t * 4.4), ink(x + a * t * 5.6, y + b * t * 4)); arms = Math.min(arms, m / 3); if (arms < 0.4) break; } if (arms < 0.4) continue;
    const gaps = side.flatMap(([a, b]) => [ink(x + a * 5, y + b * 1.6), ink(x + a * 1.4, y + b * 4)]).sort((p, q) => p - q), gap = (gaps[0] + gaps[1] + gaps[2] + gaps[3] + gaps[4] + gaps[5]) / 6; if (arms - gap > 0.25) out.push({ u: x / NS, v: h / 2, q: arms - gap }); } }
  out.sort((a, b) => b.q - a.q); const top: typeof out = []; for (const c of out) if (!top.some((t) => Math.abs(t.u - c.u) < 0.7 && Math.abs(t.v - c.v) < 0.8)) top.push(c); return top;
}
/** Places where a whole note may stand: a hole with a thick wall on both sides, closed above and below, and no stem beside it. Only places: the second look says whether it is one. */
export function rings(I: Float32Array, W: number): { u: number; v: number; q: number }[] {
  const ink = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= NH ? 0 : Math.min(1, I[y * W + x])), out: { u: number; v: number; q: number }[] = [];
  for (let h = -9; h <= 17; h++) { const y = Math.round((h / 2 + TOP) * NS); for (let x = 12; x < W - 12; x++) { const L = Math.max(ink(x - 6, y), ink(x - 7, y), ink(x - 8, y)), R = Math.max(ink(x + 6, y), ink(x + 7, y), ink(x + 8, y)); if (Math.min(L, R) < 0.5) continue; const hole = (ink(x, y - 2) + ink(x, y + 2) + Math.min(ink(x - 1, y - 2), ink(x + 1, y - 2)) + Math.min(ink(x - 1, y + 2), ink(x + 1, y + 2))) / 4; if (hole > 0.4) continue;
    const lid = Math.max(ink(x, y - 4), ink(x, y - 5), ink(x, y - 6)), floor = Math.max(ink(x, y + 4), ink(x, y + 5), ink(x, y + 6)), q = Math.min(L, R, lid, floor) - hole; if (q < 0.3) continue; let stem = false; for (const d of [-1, 1]) for (let k = 5; k <= 9 && !stem; k++) for (const s of [-1, 1]) if (Math.min(ink(x + d * k, y + s * 9), ink(x + d * k, y + s * 12), ink(x + d * k, y + s * 16)) > 0.4) stem = true; if (!stem) out.push({ u: x / NS, v: h / 2, q }); } }
  out.sort((a, b) => b.q - a.q); const top: typeof out = []; for (const c of out) /* two of them never stand nearer than this; the paper between a head and its dot looks like a hole as well, only a poorer one */ if (!top.some((t) => Math.abs(t.u - c.u) < 1.9 && Math.abs(t.v - c.v) < 0.8)) top.push(c); return top;
}
/** The thick bar in the middle of the staff that stands for many bars of rest: from where to where, in spaces.
    The beam of low notes lies in the same place, for their stems reach the middle line. What tells them apart are the stems: nothing hangs from a rest but the two short strokes at its ends, which stop a space above and below it. */
export function restBars(I: Float32Array, W: number): { a: number; e: number }[] {
  const row = (v: number) => Math.round((TOP + v) * NS), on = (x: number, a: number, e: number) => { let s = 0; for (let y = a; y < e; y++) s += I[y * W + x] > INKED ? 1 : 0; return s / (e - a); }, out: { a: number; e: number }[] = []; let from = -1, miss = 0;
  /** ink that runs on from the bar, without a break, further than such a stroke goes */
  const hangs = (x: number) => { const run = (y: number, d: 1 | -1, to: number) => { let gap = 0; for (; d > 0 ? y <= to : y >= to; y += d) { if (I[y * W + x] > PALE) gap = 0; else if (++gap > 1) return false; } return true; }; return run(row(2.2), 1, row(3.45)) || run(row(1.8), -1, row(0.55)); };
  const stems = (a: number, e: number) => { let n = 0; for (let x = Math.max(0, Math.round(a - 0.4 * NS)); x <= Math.min(W - 1, Math.round(e + 0.4 * NS)); x++) if (hangs(x)) n++; return n; };
  for (let x = 0; x <= W; x++) { const ok = x < W && on(x, row(1.72), row(2.28)) > 0.9 && on(x, row(1.18), row(1.42)) < 0.35 && on(x, row(2.6), row(2.84)) < 0.35; if (ok) { if (from < 0) from = x; miss = 0; continue; } if (from >= 0 && ++miss > 2) { const e = x - miss; if (e - from > 2.6 * NS && !stems(from, e)) out.push({ a: from / NS, e: e / NS }); from = -1; miss = 0; } } return out;
}
/** How many upright strokes the sign before a note has, over and under its two beams: a sharp has two, a sharp and a half three. Some printing programs draw their sharp so that the look from near takes it for the other one, and surely. u, v: the head it belongs to. */
export function uprightsBefore(I: Float32Array, W: number, u: number, v: number): number {
  const seen: number[] = []; for (const d of [-1.25, -1.05, -0.85, 0.85, 1.05, 1.25]) { const y = Math.round((v + d + TOP) * NS), line = (v + d) % 1; if (y < 1 || y >= NH - 1 || (Math.min(Math.abs(line), 1 - Math.abs(line)) < 0.17 && v + d > -0.2 && v + d < 4.2)) continue; let n = 0, on = false; for (let x = Math.max(0, Math.round((u - 3) * NS)); x < Math.min(W, Math.round((u - 0.72) * NS)); x++) { const k = Math.max(I[y * W + x], 0.5 * (I[(y - 1) * W + x] + I[(y + 1) * W + x])) > PALE; if (k && !on) n++; on = k; } seen.push(n); }
  seen.sort((a, b) => a - b); return seen.length ? seen[seen.length >> 1] : 0;
}
/** Ink enough for a thin line: on a small picture the dashes of an octave line are paler than half black. */
const PALE = 0.24;
/** A row of dashes, or a thin line, that begins behind a figure: where it ends, in spaces, how many pieces it has, and at which height it ends. */
export function dashes(I: Float32Array, W: number, u: number, v: number): { end: number; n: number; y: number; /** so few that only a hook at their end makes them a line */ few?: boolean } | null {
  const on = (x: number, y: number) => y >= 0 && y < NH && I[y * W + x] > PALE, thin = Math.round(0.45 * NS), D: [number, number][] = []; let row = Math.round((v + TOP) * NS), a = -1, last = -1, from = Math.round(u * NS), y = row; { /* what is left of the figure itself is no dash */ const own = (x: number) => { for (let d = -Math.round(0.7 * NS); d <= 0.7 * NS; d++) if (on(x, row + d)) return true; return false; }, x0 = from; while (from < W && from - x0 < 0.5 * NS && own(from)) from++; if (from - x0 >= 0.5 * NS) from = x0; }
  /** the thin ink of one column near the row: its middle; -1 where there is none, -2 where something else stands in the way */
  const at = (x: number, near: number) => { for (let d = 0; d <= near; d++) for (const s of d ? [d, -d] : [0]) { if (!on(x, row + s)) continue; let p = row + s, e = p; while (on(x, p - 1) && e - p <= thin) p--; while (on(x, e + 1) && e - p <= thin) e++; return e - p + 1 > thin ? -2 : (p + e) / 2; } return -1; };
  for (let x = from; x < W; x++) { const c = at(x, Math.round((D.length > 1 ? 0.25 : 0.75) * NS)), gap = x - (last < 0 ? from : last); if (c >= 0) { if (a < 0) a = x; last = x; y = c; if (D.length > 1) row = Math.round(c); continue; } if (a >= 0 && (x - last > 1 || c === -2)) { D.push([a, last + 1]); if (D.length === 1) row = Math.round(y); a = -1; } if (a < 0 && gap > (D.length > 1 ? 1.9 : 3.4) * NS) break; }
  if (a >= 0) D.push([a, last + 1]); while (D.length > 1 && D[0][0] - from < 1.2 * NS && D[1][0] - D[0][1] > 1.2 * NS) D.shift(); const n = D.length; if (!n) return null; const end = D[n - 1][1] / NS;
  if (n < 5) return { end, n, y: y / NS - TOP, few: !D.some((q) => q[1] - q[0] > 3 * NS) };
  // the dashes are alike, and so are the steps from one to the next
  const wd = D.slice(0, -1).map((q) => q[1] - q[0]).sort((p, q) => p - q), w0 = wd[wd.length >> 1]; if (w0 > 1.4 * NS || wd.filter((q) => q <= 2 * w0 + 1 && q >= w0 / 2 - 1).length < 0.7 * wd.length) return null;
  const st = D.slice(1).map((q, i) => (q[0] + q[1] - D[i][0] - D[i][1]) / 2).sort((p, q) => p - q), mid = st[st.length >> 1]; return st.filter((q) => Math.abs(q - mid) < 0.35 * mid + 1).length >= 0.6 * st.length ? { end, n, y: y / NS - TOP } : null;
}
export interface Octave { a: number; e: number; oct: number; p: number; f: Figure; /** where the hook at its end points: down (1), up (-1), or none is seen (0) */ hook: number; /** it reaches the end of its line of the page */ open?: boolean }
/** The little hook at the end of such a line points to the staff the line belongs to. */
function hookAt(I: Float32Array, W: number, u: number, v: number): number {
  const y0 = Math.round((v + TOP) * NS); let up = 0, down = 0; for (let x = Math.max(0, Math.round((u - 0.35) * NS)); x <= Math.min(W - 1, Math.round((u + 0.6) * NS)); x++) for (const d of [1, -1]) { let n = 0, miss = 0; for (let k = 0; k < 1.6 * NS; k++) { const y = y0 + d * k; if (y < 0 || y >= NH) break; if (I[y * W + x] > PALE) { n = k; miss = 0; } else if (++miss > 2) break; } if (d > 0) down = Math.max(down, n); else up = Math.max(up, n); }
  const D = (down - up) / NS; return Math.max(up, down) < 0.45 * NS || Math.abs(D) < 0.25 ? 0 : D > 0 ? 1 : -1;
}
/** Is the head that the first look sees here the figure of an octave line? Its dashes follow it at the same height, and pass for the short line of a head. */
export function eight(N: Net, I: Float32Array, W: number, u: number, v: number): boolean { return [-0.3, 0, 0.3].some((du) => { const f = figureAt(N, I, W, u + du, v); if (f.kind[1] * f.pn < 0.9 || (f.n !== 8 && f.n !== 15)) return false; const d = dashes(I, W, u + 0.7, v); return !!d && (!d.few || hookAt(I, W, d.end, d.y) !== 0); }); }
/** A figure stands by itself, or in its bracket; a letter of a title has others beside it. */
export const alone = (I: Float32Array, W: number, f: Figure) => [-1, 1].every((d) => { for (let q = 0.25; q < 1.1; q += 0.1) { const x = Math.round((f.u + d * (f.w / 2 + q)) * NS); if (x < 0 || x >= W) continue; let run = 0; for (let y = Math.max(0, Math.round((f.v + TOP - 0.8) * NS)); y < Math.min(NH, (f.v + TOP + 0.8) * NS); y++) { run = I[y * W + x] > 0.4 ? run + 1 : 0; if (run > 0.45 * NS) return false; } } return true; });
/** Octave lines: an 8 or a 15 over or under the staff with its row of dashes. */
export function octaves(I: Float32Array, W: number, F: Figure[], used: Set<Figure>, lift = 0): Octave[] { const out: Octave[] = []; for (const f of F) { const v = f.v + lift; if (f.k !== 'num' || (f.n !== 8 && f.n !== 15) || f.p < 0.4 || (v > -0.8 && v < 4.8)) continue; const d = dashes(I, W, f.u + f.w / 2 + 0.05, f.v); if (!d) continue; const hook = hookAt(I, W, d.end, d.y); /* a line without a hook goes on in the next line of the page; elsewhere it is the feet of some letters, unless the figure is plain and stands by itself */ const by = alone(I, W, f); if ((d.few && (!hook || f.u < 3.2 || /* strokes of the plectrum side by side look like a short line with its hook */ f.p < 0.8)) || (f.p < 0.95 && !by) || (!hook && d.end < W / NS - 4 && (f.p < 0.8 || !by))) continue; used.add(f); out.push({ a: f.u - f.w / 2, e: d.end, oct: (f.n === 8 ? 1 : 2) * (v < 0 ? 1 : -1), p: f.p, f, hook, open: d.end >= W / NS - 4 }); } return out; }
/** How plainly a thin straight line runs from one place to another, clear of ink beside it: a slide between two heads. Where it crosses a line of the staff nothing can be told, and nothing is counted. In spaces. */
export function lineBetween(I: Float32Array, W: number, u0: number, v0: number, u1: number, v1: number): number {
  const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(6, Math.round(L * 8)), nx = -(v1 - v0) / (L || 1), ny = (u1 - u0) / (L || 1), staff = (v: number) => v > -0.2 && v < 4.2 && Math.abs(v - Math.round(v)) < 0.17, ink = (u: number, v: number) => { const x = Math.round(u * NS), y = Math.round((v + TOP) * NS); return x >= 0 && y >= 0 && x < W && y < NH ? I[y * W + x] : 0; }; let on = 0, m = 0;
  for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n, v = v0 + ((v1 - v0) * i) / n; if (staff(v)) continue; m++; let hit = 0, thick = 0; for (let d = -0.6; d <= 0.601; d += 0.1) { const y = v + ny * d; if (staff(y)) continue; const q = ink(u + nx * d, y); if (Math.abs(d) < 0.25) hit = Math.max(hit, q); if (q > PALE) thick++; } if (hit > PALE && thick <= 4) on++; }
  return m > 3 ? on / m : 0;
}
