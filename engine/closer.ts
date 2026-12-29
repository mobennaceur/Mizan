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
export interface Near { /** chance of nothing, a head, a small head, a rest */ o: number[]; slashes: number; ps: number; head: '' | 'xh' | 'dh'; ph: number; go: number; gi: number; broken: number; marks: Record<'st' | 'te' | 'ac' | 'ma' | 'sm' | 'hm', number> }
/** How much each look counts where both know the kinds: found on sheets that neither had seen. */
export const TRUST = { nd: [0.5, 1], na: [0.4, 1], nt: [0.5, 1], rd: [1, 0.5], rt: [1, 0.5] } as Record<string, [number, number]>;

/** The first look laid out wide: a kind it does not know gets a small part of the one it would have been taken for. */
export function widen(a: Float32Array): Float32Array {
  const o = new Float32Array(LEN); for (const [n, c] of ATT) { const [p] = A0.get(n)!, [q, k] = A1.get(n)!; o.set(a.subarray(p, p + c), q); if (k === c) continue; if (n === 'na') { o[q + 8] = Math.max(o[q + 2], o[q + 4], o[q + 7]) - 2.5; o[q + 9] = Math.max(o[q + 1], o[q + 5], o[q + 6]) - 2.5; } else { o[q + 6] = o[q + 5] - 1; o[q + 7] = o[q + 5] - 2.5; } } return o;
}
/** Both looks weighed into one. */
function weigh2(a: Float32Array, b: Float32Array, name: string, from: string) { const [q, c] = A1.get(name)!, [p, k] = N0.get(from)!, x = soft(a, q, c), y = soft(b, p, k), [wa, wb] = TRUST[name]; for (let i = 0; i < c; i++) a[q + i] = wa * Math.log(Math.max(1e-6, x[i])) + wb * Math.log(Math.max(1e-6, y[i] ?? 1e-6)); }
/** Looks at a note or a rest from near and puts what it sees into its properties. */
export function closer(N: Net, I: Float32Array, W: number, z: { o: string; p: number; u: number; pos: number; a: Float32Array; near?: Near }): void {
  const b = seeNote(N, I, W, z.u * NS, (TOP + 4 - z.pos / 2) * NS), of = (n: string) => { const [p, k] = N0.get(n)!; return soft(b, p, k); }, o = of('o');
  if (z.o === 'n') { weigh2(z.a, b, 'nd', 'd'); weigh2(z.a, b, 'na', 'a'); weigh2(z.a, b, 'nt', 't'); } else { weigh2(z.a, b, 'rd', 'd'); }
  const s = of('s'), h = of('h'), is = s.indexOf(Math.max(...s)), ih = h.indexOf(Math.max(...h)), yes = (n: string) => of(n)[1]; z.near = { o, slashes: is, ps: s[is], head: (['', 'xh', 'dh'] as const)[ih], ph: h[ih], go: yes('go'), gi: yes('gi'), broken: yes('ap'), marks: { st: yes('st'), te: yes('te'), ac: yes('ac'), ma: yes('ma'), sm: yes('sm'), hm: yes('hm') } };
}

/* ---------- loose figures ---------- */
export interface Figure { k: 'num' | 'breath' | 'cut'; /** the number */ n: number; p: number; /** its middle: along the staff, and down from the highest line, in spaces */ u: number; v: number; w: number; h: number }
/** What the third network sees at a place: the chances of nothing, a number, a breath, a cut, and the number with its chance. */
export function figureAt(N: Net, I: Float32Array, W: number, u: number, v: number): { kind: number[]; n: number; pn: number; tens: number[]; ones: number[] } { const r = seeFig(N, I, W, u * NS, (v + TOP) * NS), g = (n: string) => { const [p, k] = F0.get(n)!; return soft(r, p, k); }, tens = g('tens'), ones = g('ones'), t = tens.indexOf(Math.max(...tens)), o = ones.indexOf(Math.max(...ones)); return { kind: g('kind'), n: 10 * t + o, pn: tens[t] * ones[o], tens, ones }; }
const INKED = 0.42;
/** The staff without its lines: a thin run of ink on the place of a line goes, what is thicker or crosses it stays. */
export function bare(I: Float32Array, W: number): Uint8Array {
  const b = new Uint8Array(W * NH); for (let i = 0; i < b.length; i++) b[i] = I[i] > INKED ? 1 : 0; const thin = Math.round(0.36 * NS);
  for (let l = 0; l < 5; l++) { const c = Math.round((TOP + l) * NS); for (let x = 0; x < W; x++) { let y = -1; for (const d of [0, -1, 1, -2, 2]) if (b[(c + d) * W + x]) { y = c + d; break; } if (y < 0) continue; let a = y, e = y; while (a > 0 && b[(a - 1) * W + x]) a--; while (e < NH - 1 && b[(e + 1) * W + x]) e++; if (e - a + 1 <= thin) for (let q = a; q <= e; q++) b[q * W + x] = 0; } }
  return b;
}
interface Loose { x0: number; y0: number; x1: number; y1: number; n: number }
/** Numbers, breaths and cuts that stand loose on a staff. */
export function figures(N: Net, I: Float32Array, W: number, b: Uint8Array, taken: (u: number, v: number) => boolean): Figure[] {
  const L = pieces(b, W, NH).filter((q) => { const h = (q.y1 - q.y0) / NS, w = (q.x1 - q.x0) / NS; return h >= 0.6 && h <= 3 && w >= 0.15 && w <= 3.2 && q.n >= 0.05 * NS * NS && q.y0 > 0 && q.y1 < NH; }).sort((a, z) => a.x0 - z.x0), C: Loose[] = [...L], out: Figure[] = [];
  // two digits of one number, or the two strokes of a cut, are looked at together
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].x0 - L[i].x1 < 0.6 * NS; j++) { const a = L[i], z = L[j], h = a.y1 - a.y0; if (z.x0 <= a.x0 || Math.abs(z.y0 - a.y0) > 0.3 * h || Math.abs(z.y1 - a.y1) > 0.3 * h) continue; C.push({ x0: a.x0, y0: Math.min(a.y0, z.y0), x1: z.x1, y1: Math.max(a.y1, z.y1), n: a.n + z.n }); }
  const S = C.flatMap((q) => { const u = (q.x0 + q.x1) / 2 / NS, v = (q.y0 + q.y1) / 2 / NS - TOP, w = (q.x1 - q.x0) / NS, h = (q.y1 - q.y0) / NS; if (w > 3.2 || taken(u, v)) return []; const f = figureAt(N, I, W, u, v), k = f.kind.indexOf(Math.max(...f.kind)); if (!k) return []; const p = f.kind[k] * (k === 1 ? f.pn : 1); return p > 0.35 ? [{ k: (['num', 'num', 'breath', 'cut'] as const)[k], n: k === 1 ? f.n : 0, p, u, v, w, h }] : []; });
  // of several boxes over one figure the surest stays; a number of two digits beats its own halves
  S.sort((a, z) => (z.n > 9 ? 0.25 : 0) + z.p - (a.n > 9 ? 0.25 : 0) - a.p); for (const s of S) if (!out.some((q) => Math.abs(q.u - s.u) < Math.max(0.8, (q.w + s.w) / 2) && Math.abs(q.v - s.v) < 1)) out.push(s); return out.sort((a, z) => a.u - z.u);
}
/** The thick bar in the middle of the staff that stands for many bars of rest: from where to where, in spaces. */
export function restBars(I: Float32Array, W: number): { a: number; e: number }[] {
  const row = (v: number) => Math.round((TOP + v) * NS), on = (x: number, a: number, e: number) => { let s = 0; for (let y = a; y < e; y++) s += I[y * W + x] > INKED ? 1 : 0; return s / (e - a); }, out: { a: number; e: number }[] = []; let from = -1, miss = 0;
  for (let x = 0; x <= W; x++) { const ok = x < W && on(x, row(1.72), row(2.28)) > 0.9 && on(x, row(1.18), row(1.42)) < 0.35 && on(x, row(2.6), row(2.84)) < 0.35; if (ok) { if (from < 0) from = x; miss = 0; continue; } if (from >= 0 && ++miss > 2) { const e = x - miss; if (e - from > 2.6 * NS) out.push({ a: from / NS, e: e / NS }); from = -1; miss = 0; } } return out;
}
/** A row of dashes, or a thin line, that begins behind a figure: where it ends, in spaces, and how many pieces it has. */
export function dashes(b: Uint8Array, W: number, u: number, v: number): { end: number; n: number } | null {
  const P = pieces(b, W, NH).filter((q) => q.y1 - q.y0 <= 0.45 * NS && q.x1 - q.x0 >= 0.25 * NS || (q.x1 - q.x0 >= 0.4 * NS && q.y1 - q.y0 <= 1.8 * NS && q.n < 0.45 * (q.x1 - q.x0) * (q.y1 - q.y0) + 4)).filter((q) => q.x0 / NS > u).sort((a, z) => a.x0 - z.x0); let end = u, n = 0, y = v;
  for (const q of P) { const a = q.x0 / NS, h = Math.min(Math.abs(q.y0 / NS - TOP - y), Math.abs(q.y1 / NS - TOP - y)); if (h > (n ? 0.35 : 0.75)) continue; if (a - end > (n ? 1.9 : 3.4)) break; if (!n || q.y1 - q.y0 <= 0.45 * NS) y = (q.y0 + Math.min(q.y1, q.y0 + 4)) / 2 / NS - TOP; end = q.x1 / NS; n++; } return n >= 2 || (n === 1 && end - u > 3) ? { end, n } : null;
}
export interface Octave { a: number; e: number; oct: number; p: number }
/** Octave lines: an 8 or a 15 over or under the staff with its row of dashes. */
export function octaves(b: Uint8Array, W: number, F: Figure[], used: Set<Figure>): Octave[] { const out: Octave[] = []; for (const f of F) { if (f.k !== 'num' || (f.n !== 8 && f.n !== 15) || f.p < 0.4 || (f.v > -0.8 && f.v < 4.8)) continue; const d = dashes(b, W, f.u + f.w / 2 - 0.1, f.v); if (!d) continue; used.add(f); out.push({ a: f.u - f.w / 2, e: d.end, oct: (f.n === 8 ? 1 : 2) * (f.v < 0 ? 1 : -1), p: f.p }); } return out; }
/** Whether a straight line runs from one place to another, clear of ink beside it: a slide between two heads. In spaces. */
export function lineBetween(I: Float32Array, W: number, u0: number, v0: number, u1: number, v1: number): number {
  const n = Math.max(6, Math.round(Math.hypot(u1 - u0, v1 - v0) * 8)), at = (u: number, v: number) => { const x = Math.round(u * NS), y = Math.round((v + TOP) * NS); return x >= 0 && y >= 0 && x < W && y < NH ? I[y * W + x] : 0; }; let on = 0, m = 0; const L = Math.hypot(u1 - u0, v1 - v0) || 1, nx = -(v1 - v0) / L, ny = (u1 - u0) / L; for (let i = 0; i <= n; i++) { const t = i / n, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t; m++; let hit = 0; for (let d = -0.28; d <= 0.281; d += 0.07) hit = Math.max(hit, at(u + nx * d, v + ny * d)); const side = Math.min(at(u + nx * 0.6, v + ny * 0.6), at(u - nx * 0.6, v - ny * 0.6)); if (hit > 0.35 && side < 0.35) on++; } return on / m;
}
