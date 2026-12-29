/* The small network that names the signs on one staff. Its input is the staff itself, laid straight, ten dots from line to line, ink from 0 to 1.
   It answers for every fifth of a space: is there a note head, a rest, a bar line, a clef, a sign of the key, a meter, a repeat sign here, and of which kind.
   It was trained on sheets engraved for the purpose in ten open music fonts (tools/omr), not on anybody's sheets. Weights: eight bits each, a scale per channel. */
export const NS = 10, NH = 160, TOP = 6; // dots per space, height in dots, spaces above the highest line
export const OBJ = ['n', 'r', 'b', 'c', 'k', 'm', 'p', 'w'] as const; export type Obj = (typeof OBJ)[number];
export const ATT: [string, number][] = [['nd', 6], ['ng', 2], ['nt', 3], ['na', 8], ['np', 3], ['n3', 2], ['ni', 2], ['no', 2], ['rd', 6], ['rt', 2], ['b', 5], ['c', 4], ['k', 4], ['mn', 12], ['md', 3], ['p', 2], ['w', 32]];
interface Layer { k: number; i: number; o: number; dw: boolean; w: Float32Array; b: Float32Array }
export type Net = Layer[] & { /** the second, smaller one, for the words of return */ words?: Net; /** the look from near at every note and rest */ near?: Net; /** the look at printed numbers, breaths and cuts */ figs?: Net };
/** The shapes of the layers, in the order of the file: kernel, channels in, channels out, whether every channel is seen alone, and the width of the kernel where it is not square. */
type Shape = [number, number, number, boolean, number?];
const SHAPES: Shape[] = (() => {
  const L: Shape[] = [], pw = (i: number, o: number) => L.push([1, i, o, false]), blk = (i: number, o: number, k = 5) => { L.push([k, i, i, true]); pw(i, o); };
  L.push([3, 1, 16, false]); blk(16, 24, 3); blk(24, 24, 3); blk(24, 48); blk(48, 48); blk(48, 80); blk(80, 80); blk(80, 80); blk(80, 128); blk(128, 128); blk(128, 128); blk(128, 128);
  pw(128, 80); blk(80, 80); pw(80, 48); blk(48, 48); pw(48, 32); pw(24, 32); blk(32, 32); blk(32, 40, 3); pw(40, OBJ.length); pw(40, ATT.reduce((a, q) => a + q[1], 0)); pw(40, 2); return L;
})();
/** One file holds the networks, one after the other. */
export const openNet = (bytes: Uint8Array): Net => { let at = 0; const next = (S: Shape[]) => { const n = sizeOf(S), q = bytes.length >= at + n ? open(bytes.subarray(at, at + n), S) : undefined; at += n; return q; }, N = next(SHAPES)!; N.words = next(WSHAPES); N.near = next(NEAR_SHAPES); N.figs = next(FIG_SHAPES); return N; };
const sizeOf = (S: Shape[]) => S.reduce((a, [k, i, o, dw, kw = k]) => { const n = (dw ? k * kw : k * kw * i) * o; return a + 8 * o + n + ((4 - (n % 4)) % 4); }, 0);
function open(bytes: Uint8Array, shapes: Shape[]): Net {
  const B = bytes.byteOffset % 4 ? bytes.slice() : bytes; let p = 0; const f = (n: number) => { const v = new Float32Array(B.buffer, B.byteOffset + p, n); p += 4 * n; return v; };
  const N = shapes.map(([k, i, o, dw, kw = k]) => { const s = f(o), b = f(o), n = dw ? k * kw : k * kw * i, q = new Int8Array(B.buffer, B.byteOffset + p, n * o); p += n * o; p += (4 - (p % 4)) % 4; const w = new Float32Array(n * o); /* stored by output, used by input */ for (let c = 0; c < o; c++) for (let z = 0; z < n; z++) w[z * o + c] = q[c * n + z] * s[c]; return { k, i, o, dw, w, b: Float32Array.from(b) }; });
  if (p !== B.byteLength) throw new Error('net'); return N;
}
interface T { h: number; w: number; c: number; d: Float32Array }
const pad = (n: number, k: number, s: number, d = 1) => { const o = Math.ceil(n / s), t = Math.max(0, (o - 1) * s + (k - 1) * d + 1 - n); return t >> 1; };
function conv(x: T, L: Layer, s: number, act = true): T { // full convolution, used once at the start
  const { k, i, o, w, b } = L, H = Math.ceil(x.h / s), W = Math.ceil(x.w / s), py = pad(x.h, k, s), px = pad(x.w, k, s), d = new Float32Array(H * W * o), a = new Float32Array(o);
  for (let y = 0; y < H; y++) for (let u = 0; u < W; u++) { a.set(b); for (let v = 0; v < k; v++) { const Y = y * s - py + v; if (Y < 0 || Y >= x.h) continue; for (let z = 0; z < k; z++) { const X = u * s - px + z; if (X < 0 || X >= x.w) continue; for (let e = 0; e < i; e++) { const q = x.d[(Y * x.w + X) * i + e]; if (q) { const r = ((v * k + z) * i + e) * o; for (let c = 0; c < o; c++) a[c] += q * w[r + c]; } } } } const r = (y * W + u) * o; for (let c = 0; c < o; c++) d[r + c] = act ? Math.max(0, a[c]) : a[c]; }
  return { h: H, w: W, c: o, d };
}
function depth(x: T, L: Layer, s = 1, dil = 1): T {
  const { k, o, w, b } = L, H = Math.ceil(x.h / s), W = Math.ceil(x.w / s), py = pad(x.h, k, s, dil), px = pad(x.w, k, s, dil), d = new Float32Array(H * W * o), xd = x.d;
  for (let y = 0; y < H; y++) for (let u = 0; u < W; u++) { const r = (y * W + u) * o; for (let c = 0; c < o; c++) d[r + c] = b[c]; for (let v = 0; v < k; v++) { const Y = y * s - py + v * dil; if (Y < 0 || Y >= x.h) continue; for (let z = 0; z < k; z++) { const X = u * s - px + z * dil; if (X < 0 || X >= x.w) continue; const q = (Y * x.w + X) * o, m = (v * k + z) * o; for (let c = 0; c < o; c++) d[r + c] += xd[q + c] * w[m + c]; } } for (let c = 0; c < o; c++) if (d[r + c] < 0) d[r + c] = 0; }
  return { h: H, w: W, c: o, d };
}
function point(x: T, L: Layer, act = true): T {
  const { i, o, w, b } = L, n = x.h * x.w, d = new Float32Array(n * o), xd = x.d, a = new Float32Array(o);
  for (let p = 0; p < n; p++) { a.set(b); const q = p * i; for (let e = 0; e < i; e++) { const v = xd[q + e]; if (v === 0) continue; const r = e * o; for (let c = 0; c < o; c++) a[c] += v * w[r + c]; } const r = p * o; for (let c = 0; c < o; c++) { const v = a[c]; d[r + c] = act && v < 0 ? 0 : v; } }
  return { h: x.h, w: x.w, c: o, d };
}
const plus = (a: T, b: T): T => { const d = a.d; for (let i = 0; i < d.length; i++) d[i] += b.d[i]; return a; };
function twice(x: T): T { const d = new Float32Array(x.d.length * 4), W = x.w * 2, c = x.c; for (let y = 0; y < x.h; y++) { const r = y * 2 * W * c; for (let u = 0; u < x.w; u++) { const s = (y * x.w + u) * c, a = r + u * 2 * c; for (let z = 0; z < c; z++) d[a + z] = d[a + c + z] = x.d[s + z]; } d.copyWithin(r + W * c, r, r + W * c); } return { h: x.h * 2, w: W, c, d }; }
/* The same loops compiled for the phone's vector unit (tools/omr/kernels.c). Without it the plain ones above do the work, several times slower. */
const CODE = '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';
class Fast {
  mem: WebAssembly.Memory; private ex: any; private top: number; private base: number; private at = new Map<Layer, [number, number]>();
  constructor(N: Net) { this.mem = new WebAssembly.Memory({ initial: N.length > 40 ? 512 : 96 }); const m = new WebAssembly.Module(Uint8Array.from(atob(CODE), (c) => c.charCodeAt(0))); this.ex = new WebAssembly.Instance(m, { env: { memory: this.mem } }).exports; this.top = (this.ex.__heap_base.value + 15) & ~15; for (const l of N) { const w = this.need(l.w.length), b = this.need(l.b.length); this.f.set(l.w, w >> 2); this.f.set(l.b, b >> 2); this.at.set(l, [w, b]); } this.base = this.top; }
  private v: Float32Array | null = null; get f(): Float32Array { return this.v && this.v.buffer === this.mem.buffer ? this.v : (this.v = new Float32Array(this.mem.buffer)); }
  need(n: number): number { const p = this.top; this.top = (p + 4 * n + 15) & ~15; const more = this.top - this.mem.buffer.byteLength; if (more > 0) this.mem.grow(Math.ceil(more / 65536) + 64); return p; }
  clear() { this.top = this.base; } mark() { return this.top; } release(p: number) { this.top = p; }
  point(x: P, l: Layer, act = true): P { const [w, b] = this.at.get(l)!, n = x.h * x.w, p = this.need(n * l.o); this.ex.point(x.p, w, b, p, n, l.i, l.o, act ? 1 : 0); return { h: x.h, w: x.w, c: l.o, p }; }
  depth(x: P, l: Layer, s: number, d: number): P { const [w, b] = this.at.get(l)!, H = Math.ceil(x.h / s), W = Math.ceil(x.w / s), p = this.need(H * W * l.o); this.ex.depth(x.p, x.h, x.w, l.o, w, b, p, H, W, l.k, s, d, pad(x.h, l.k, s, d), pad(x.w, l.k, s, d)); return { h: H, w: W, c: l.o, p }; }
}
interface P { h: number; w: number; c: number; p: number }
const FAST = new WeakMap<Net, Fast | null>(); const fast = (N: Net): Fast | null => { let q = FAST.get(N); if (q === undefined) { try { q = new Fast(N); } catch { q = null; } FAST.set(N, q); } return q; };
function lookFast(F: Fast, N: Net, ink: Float32Array, w: number): Seen {
  let j = 0; const L = () => N[j++]; F.clear(); const put = (t: T): P => { const p = F.need(t.d.length); F.f.set(t.d, p >> 2); return { h: t.h, w: t.w, c: t.c, p }; }, add = (a: P, b: P): P => { const f = F.f, n = a.h * a.w * a.c, x = a.p >> 2, y = b.p >> 2; for (let i = 0; i < n; i++) f[x + i] += f[y + i]; return a; };
  const up = (x: P): P => { const n = x.h * x.w * x.c * 4, p = F.need(n), f = F.f, W = x.w * 2, c = x.c, a = p >> 2, b = x.p >> 2; for (let y = 0; y < x.h; y++) { const r = a + y * 2 * W * c; for (let u = 0; u < x.w; u++) { const s = b + (y * x.w + u) * c, t = r + u * 2 * c; for (let z = 0; z < c; z++) f[t + z] = f[t + c + z] = f[s + z]; } f.copyWithin(r + W * c, r, r + W * c); } return { h: x.h * 2, w: W, c, p }; };
  const blk = (x: P, s = 1, dil = 1): P => { const a = L(), b = L(), y = F.point(F.depth(x, a, s, dil), b); return s === 1 && a.i === b.o ? add(y, x) : y; };
  let x = put(conv({ h: NH, w, c: 1, d: ink }, L(), 2)); const e1 = blk(blk(x)), e2 = blk(blk(e1, 2)), e3 = blk(blk(blk(e2, 2))); x = blk(blk(blk(blk(e3, 2)), 1, 2), 1, 3);
  x = blk(add(up(F.point(x, L())), e3)); x = blk(add(up(F.point(x, L())), e2)); x = up(F.point(x, L())); x = add(F.point(e1, L()), x); x = blk(blk(x));
  const h = F.point(x, L(), false), la = L(), lo = L(), n = h.h * h.w * h.c, obj = new Float32Array(n); for (let i = 0; i < n; i++) obj[i] = 1 / (1 + Math.exp(-F.f[(h.p >> 2) + i])); const feat = F.f.slice(x.p >> 2, (x.p >> 2) + x.h * x.w * x.c), c = x.c, one = (q: number, l: Layer) => point({ h: 1, w: 1, c, d: feat.subarray(q * c, (q + 1) * c) }, l, false).d;
  return { h: h.h, w: h.w, obj, att: (q) => one(q, la), off: (q) => { const o = one(q, lo); return [o[0], o[1]]; } };
}
export interface Seen { h: number; w: number; obj: Float32Array; att: (cell: number) => Float32Array; off: (cell: number) => [number, number] }
/* The second look: one word beside a staff, from three spaces before it to fifteen after its beginning. The first network sees a word through a window too narrow to tell D.S. from D.S. al Fine.
   Trained on the words of return in more than four hundred open letter faces, over engraved music. */
export const WORD = ['fine', 'dcf', 'dc', 'dsf', 'ds', 'dcc', 'dsc', 'tc', 'sg', 'cd', 'no'] as const; export type WordKind = (typeof WORD)[number];
/** The picture of a word: dots per space, height and width in dots, and the spaces it holds before the word. */
export const WD = 8, WHH = 40, WW = 144, WBEF = 3;
const WSHAPES: Shape[] = [[5, 1, 24, false], ...([[24, 48], [48, 64], [64, 64], [64, 96], [96, 96], [96, 96]] as const).flatMap(([i, o]): Shape[] => [[5, i, i, true], [1, i, o, false]]), [1, 18 * 96, 80, false], [1, 80, WORD.length, false]], WSTEP = [1, 2, 1, 2, 1, 1];
/** The chances of each word. ink: WHH rows of WW dots. */
export function lookWord(N: Net, ink: Float32Array, plain = false): number[] {
  const F = plain ? null : fast(N); let x = conv({ h: WHH, w: WW, c: 1, d: ink }, N[0], 2);
  if (F) { F.clear(); let p = F.need(x.d.length); F.f.set(x.d, p >> 2); let q: P = { h: x.h, w: x.w, c: x.c, p }; WSTEP.forEach((s, k) => { q = F.point(F.depth(q, N[1 + 2 * k], s, 1), N[2 + 2 * k]); }); x = { h: q.h, w: q.w, c: q.c, d: F.f.slice(q.p >> 2, (q.p >> 2) + q.h * q.w * q.c) }; }
  else WSTEP.forEach((s, k) => { x = point(depth(x, N[1 + 2 * k], s), N[2 + 2 * k]); });
  const n = x.w * x.c, m = new Float32Array(n); for (let i = 0; i < x.d.length; i++) m[i % n] += x.d[i] / x.h; const z = point(point({ h: 1, w: 1, c: n, d: m }, N[13]), N[14], false).d, t = Math.max(...z), e = Array.from(z, (v) => Math.exp(v - t)), s = e.reduce((a, b) => a + b, 0); return e.map((v) => v / s);
}
/** ink: NH rows of `w` dots; w is a multiple of 16. */
export function look(N: Net, ink: Float32Array, w: number, plain = false): Seen {
  const F = plain ? null : fast(N); if (F) return lookFast(F, N, ink, w);
  let j = 0; const L = () => N[j++], blk = (x: T, s = 1, dil = 1): T => { const a = L(), b = L(), y = point(depth(x, a, s, dil), b); return s === 1 && a.i === b.o ? plus(y, x) : y; };
  let x = conv({ h: NH, w, c: 1, d: ink }, L(), 2); const e1 = blk(blk(x)), e2 = blk(blk(e1, 2)), e3 = blk(blk(blk(e2, 2))); x = blk(blk(blk(blk(e3, 2)), 1, 2), 1, 3);
  x = blk(plus(twice(point(x, L())), e3)); x = blk(plus(twice(point(x, L())), e2)); x = twice(point(x, L())); x = plus(point(e1, L()), x); x = blk(blk(x));
  const h = point(x, L(), false), la = L(), lo = L(), one = (c: number, l: Layer) => point({ h: 1, w: 1, c: x.c, d: x.d.subarray(c * x.c, (c + 1) * x.c) }, l, false).d; for (let i = 0; i < h.d.length; i++) h.d[i] = 1 / (1 + Math.exp(-h.d[i]));
  return { h: h.h, w: h.w, obj: h.d, att: (c) => one(c, la), off: (c) => { const o = one(c, lo); return [o[0], o[1]]; } };
}

/* ---------- the looks from near ---------- */
/** What is told of one note or rest seen from near: what stands there (nothing, a head, a small head, a rest), its value, dots, sign, strokes through the stem, shape of the head, a slide that leaves it or reaches it, a broken chord, and the marks beside it. */
export const NEAR: [string, number][] = [['o', 4], ['d', 8], ['t', 3], ['a', 10], ['s', 4], ['h', 3], ['go', 2], ['gi', 2], ['ap', 2], ['st', 2], ['te', 2], ['ac', 2], ['ma', 2], ['sm', 2], ['hm', 2]];
/** The window it looks at, in dots, and where the head stands in it. */
export const NEAR_H = 160, NEAR_W = 80, NEAR_X = 44, NEAR_Y = 80;
/** What is told of a loose figure: nothing, a number, a breath, a cut; its tens and its ones. */
export const FIGS: [string, number][] = [['kind', 4], ['tens', 10], ['ones', 10]]; export const FIG_H = 36, FIG_W = 48;
const chain = (L: [number, number, number][], last: [number, number], wide: number, out: number): Shape[] => [[3, 1, L[0][0], false], ...L.flatMap(([i, o]): Shape[] => [[5, i, i, true], [1, i, o, false]]), [last[0], L[L.length - 1][1], L[L.length - 1][1], true, last[1]], [1, L[L.length - 1][1], wide, false], [1, wide, out, false]], outs = (G: [string, number][]) => G.reduce((a, q) => a + q[1], 0);
const NEAR_L: [number, number, number][] = [[16, 32, 2], [32, 32, 1], [32, 64, 2], [64, 64, 1], [64, 64, 1], [64, 112, 2], [112, 112, 1]], FIG_L: [number, number, number][] = [[16, 32, 1], [32, 48, 2], [48, 48, 1], [48, 80, 2], [80, 80, 1]];
const NEAR_SHAPES = chain(NEAR_L, [10, 5], 160, outs(NEAR)), FIG_SHAPES = chain(FIG_L, [5, 6], 128, outs(FIGS));
/** One window through one of the two small networks. */
function lookNear(N: Net, L: [number, number, number][], h: number, w: number, ink: Float32Array, plain: boolean): Float32Array {
  const F = plain ? null : fast(N); let x = conv({ h, w, c: 1, d: ink }, N[0], 2), j = 1;
  if (F) { F.clear(); let q: P = { h: x.h, w: x.w, c: x.c, p: F.need(x.d.length) }; F.f.set(x.d, q.p >> 2); for (const [i, o, s] of L) { const y = F.point(F.depth(q, N[j++], s, 1), N[j++]); if (s === 1 && i === o) { const f = F.f, n = y.h * y.w * y.c, a = y.p >> 2, b = q.p >> 2; for (let k = 0; k < n; k++) f[a + k] += f[b + k]; } q = y; } x = { h: q.h, w: q.w, c: q.c, d: F.f.slice(q.p >> 2, (q.p >> 2) + q.h * q.w * q.c) }; }
  else for (const [i, o, s] of L) { const y = point(depth(x, N[j++], s), N[j++]); x = s === 1 && i === o ? plus(y, x) : y; }
  // the last layer sees the whole window at once
  const g = N[j++], c = x.c, d = Float32Array.from(g.b), n = x.h * x.w; for (let p = 0; p < n; p++) for (let k = 0; k < c; k++) d[k] += x.d[p * c + k] * g.w[p * c + k]; for (let k = 0; k < c; k++) if (d[k] < 0) d[k] = 0; const m = point({ h: 1, w: 1, c, d }, N[j++]); return point(m, N[j], false).d;
}
/** Cuts a window out of a staff that is laid straight: its middle at x, y; what lies outside is paper. */
export function windowAt(I: Float32Array, W: number, x: number, y: number, w: number, h: number, cx: number, cy: number): Float32Array { const o = new Float32Array(w * h), x0 = x - cx, y0 = y - cy; for (let r = 0; r < h; r++) { const fy = y0 + r, iy = Math.floor(fy), ay = fy - iy; if (iy < -1 || iy >= NH) continue; for (let c = 0; c < w; c++) { const fx = x0 + c, ix = Math.floor(fx), ax = fx - ix, v = (a: number, b: number) => (a < 0 || b < 0 || a >= W || b >= NH ? 0 : I[b * W + a]); o[r * w + c] = (v(ix, iy) * (1 - ax) + v(ix + 1, iy) * ax) * (1 - ay) + (v(ix, iy + 1) * (1 - ax) + v(ix + 1, iy + 1) * ax) * ay; } } return o; }
/** A note or a rest seen from near. x and y in dots of the straight staff. */
export const seeNote = (N: Net, I: Float32Array, W: number, x: number, y: number, plain = false): Float32Array => lookNear(N, NEAR_L, NEAR_H, NEAR_W, windowAt(I, W, x, y, NEAR_W, NEAR_H, NEAR_X, NEAR_Y), plain);
/** A loose figure seen from near. */
export const seeFig = (N: Net, I: Float32Array, W: number, x: number, y: number, plain = false): Float32Array => lookNear(N, FIG_L, FIG_H, FIG_W, windowAt(I, W, x, y, FIG_W, FIG_H, FIG_W / 2, FIG_H / 2), plain);
