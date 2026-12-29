/* The second look at a staff, for the words and signs that say in which order a piece is played: Fine, D.C., D.S., the sign of return, Coda.
   Loose pieces of ink over and under the staff are put together into lines of letters, and each line is shown to a small network of its own (readnet.ts), which sees it whole. */
import { type Net, WBEF, WD, WHH, WORD, WW, type WordKind, lookWord } from './readnet.ts';

/** One word or sign. Lengths are in spaces: along the staff from the start of the strip, and up from the highest line. */
export interface Hit { k: WordKind; p: number; /** the chances of every word, in the order of WORD */ a: number[]; u0: number; u1: number; v: number; h: number; /** its middle on the page, in dots */ x: number; y: number; /** which staff of the page, counted from the top */ staff: number; /** empty paper between it and what stands towards this staff, and away from it */ near: number; far: number; /** how many other pieces of text stand beside it in one height, each close to the next: a line of a song, or finger numbers in a row */ row: number; /** how long the line of text is that it stands in, in lengths of the word: a heading that begins like it is longer */ long: number }
interface Box { x0: number; y0: number; x1: number; y1: number }
/** A line of letters over or under a staff that is no word of return: its box on the page in dots, its middle along the staff, and how far it stands from the staff, over it more than 0. */
export interface Text extends Box { u: number; v: number }
/** Dots per space of the picture that is searched, and how far it reaches over and under the five lines. */
const SR = 12, UP = 12, DOWN = 10, HH = (UP + 4 + DOWN) * SR;
/** The part of a page around one staff, laid straight. at: the height of the highest line on the page at x; sp: the space there. */
export interface Straight { x0: number; s: number; w: number; at: (x: number) => number; sp: (x: number) => number; /** how far it is to the next staff over it and under it, in spaces from the highest and from the lowest line */ over: number; under: number }

/** Joined ink: the box and the size of every piece. */
export function pieces(b: Uint8Array, w: number, h: number): (Box & { n: number })[] {
  const P: number[] = [], B: (Box & { n: number })[] = [], root = (i: number): number => { while (P[i] !== i) { P[i] = P[P[i]]; i = P[i]; } return i; }; let was: [number, number, number][] = [];
  for (let y = 0; y < h; y++) { const now: [number, number, number][] = []; let k = 0; for (let x = 0; x < w; ) { if (!b[y * w + x]) { x++; continue; } let e = x; while (e + 1 < w && b[y * w + e + 1]) e++; let id = -1; while (k < was.length && was[k][1] < x - 1) k++; for (let j = k; j < was.length && was[j][0] <= e + 1; j++) { const r = root(was[j][2]); if (id < 0) id = r; else if (r !== id) { const [a, c] = r < id ? [r, id] : [id, r], A = B[a], C = B[c]; P[c] = a; A.x0 = Math.min(A.x0, C.x0); A.x1 = Math.max(A.x1, C.x1); A.y0 = Math.min(A.y0, C.y0); A.y1 = Math.max(A.y1, C.y1); A.n += C.n; id = a; } }
      if (id < 0) { id = P.length; P.push(id); B.push({ x0: x, x1: e + 1, y0: y, y1: y + 1, n: 0 }); } const q = B[id]; q.x0 = Math.min(q.x0, x); q.x1 = Math.max(q.x1, e + 1); q.y1 = y + 1; q.n += e - x + 1; now.push([x, e, id]); x = e + 1; } was = now; }
  return B.filter((_, i) => P[i] === i);
}
/** Lines of letters: loose pieces of ink that stand beside each other. A piece taller than letters are is a sign and stands for itself. sp: dots per space. */
export function linesOf(C: (Box & { n: number })[], sp: number): Box[] {
  const G: Box[] = []; for (const c of C.filter((q) => { const h = q.y1 - q.y0; return h >= 0.55 * sp && h <= 4.9 * sp && q.x1 - q.x0 <= 9 * sp && q.n >= 0.02 * sp * sp; }).sort((a, b) => a.x0 - b.x0)) {
    const h = c.y1 - c.y0, tall = h > 2.9 * sp; let b: Box | null = null; if (!tall) for (const g of G) { const H = g.y1 - g.y0; if (H <= 2.9 * sp && c.x0 - g.x1 < 1.15 * sp + 0.12 * H && c.x1 > g.x0 && Math.min(c.y1, g.y1) - Math.max(c.y0, g.y0) > 0.42 * Math.min(h, H) && Math.max(c.y1, g.y1) - Math.min(c.y0, g.y0) < 4.9 * sp && (!b || g.x1 > b.x1)) b = g; }
    if (b) { b.x0 = Math.min(b.x0, c.x0); b.y0 = Math.min(b.y0, c.y0); b.x1 = Math.max(b.x1, c.x1); b.y1 = Math.max(b.y1, c.y1); } else G.push({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }); }
  return G.filter((g) => g.y1 - g.y0 >= 0.75 * sp && g.x1 - g.x0 >= 0.55 * sp);
}
/** How long each word is, in heights of its capitals. */
const LONG: Record<WordKind, number> = { fine: 2.5, dcf: 7.6, dc: 2, dsf: 7.4, ds: 1.9, dcc: 8, dsc: 7.8, tc: 4.6, sg: 0.8, cd: 0.9, no: 0 };
/** Every word of return around one staff. normal: paper and ink told apart, as for the first look. also: places where the first look saw a word, in spaces along the strip and up from the highest line. */
export function wordsOn(N: Net, pg: { gray: Uint8Array; w: number; h: number }, st: Straight, staff: number, normal: (g: Float32Array, w: number, h: number) => Float32Array, also: { u: number; v: number }[] = [], texts?: Text[]): Hit[] {
  const f = st.s / SR, W = Math.ceil(st.w * SR), g = new Float32Array(W * HH), m = Math.max(1, Math.min(3, Math.ceil(f * 1.2))), { gray, w, h } = pg;
  for (let X = 0; X < W; X++) for (let a = 0; a < m; a++) { const px = st.x0 + (X + (a + 0.5) / m) * f - 0.5, fy = st.sp(px) / SR, y0 = st.at(px) - UP * SR * fy, ix = Math.floor(px), fx = px - ix; for (let Y = 0; Y < HH; Y++) for (let b = 0; b < m; b++) { const py = y0 + (Y + (b + 0.5) / m) * fy - 0.5, iy = Math.floor(py), dy = py - iy; if (ix < 0 || iy < 0 || ix + 1 >= w || iy + 1 >= h) { g[Y * W + X] += 255; continue; } const r = iy * w + ix; g[Y * W + X] += (gray[r] * (1 - fx) + gray[r + 1] * fx) * (1 - dy) + (gray[r + w] * (1 - fx) + gray[r + w + 1] * fx) * dy; } }
  if (m > 1) for (let i = 0; i < g.length; i++) g[i] /= m * m; const I = normal(g, W, HH), b = new Uint8Array(I.length); const top = Math.max(0, Math.round((UP - st.over + 0.4) * SR)), low = Math.min(HH, Math.round((UP + 4 + st.under - 0.4) * SR)); for (let i = top * W; i < low * W; i++) b[i] = I[i] > 0.5 ? 1 : 0;
  // what is cut by the edge of the search belongs to the next staff: the head of its clef, a stem, a beam
  const C = pieces(b, W, HH).filter((q) => q.y0 > top && q.y1 < low), L = linesOf(C, SR), out: Hit[] = [], crop = new Float32Array(WHH * WW), k = SR / WD;
  const see = (ax: number, cy: number): number[] => { for (let y = 0; y < WHH; y++) { const sy = cy + (y - WHH / 2) * k, iy = Math.floor(sy), dy = sy - iy; for (let x = 0; x < WW; x++) { const sx = ax + x * k - WBEF * SR, ix = Math.floor(sx), dx = sx - ix, v = (X: number, Y: number) => (X < 0 || Y < 0 || X >= W || Y >= HH ? 0 : I[Y * W + X]); crop[y * WW + x] = Math.min(1.5, (v(ix, iy) * (1 - dx) + v(ix + 1, iy) * dx) * (1 - dy) + (v(ix, iy + 1) * (1 - dx) + v(ix + 1, iy + 1) * dx) * dy); } } return lookWord(N, crop); };
  // text in one height, piece after piece: how many pieces with no more than `room` between them, and how far they reach
  const rowOf = (q: Box, sign: boolean, room: number): { n: number; w: number } => { const c = (q.y0 + q.y1) / 2, H = q.y1 - q.y0, [lo, hi] = sign ? [0.78, 1.28] : [0.5, 1.9], R = L.filter((z) => Math.abs((z.y0 + z.y1) / 2 - c) < 0.45 * Math.max(H, z.y1 - z.y0) && z.y1 - z.y0 < hi * H && z.y1 - z.y0 > lo * H).sort((a, b) => a.x0 - b.x0); let n = 0; const e = [q.x0, q.x1]; for (const d of [1, 0]) for (const z of d ? R : [...R].reverse()) { if (d ? z.x0 < e[1] - 2 : z.x1 > e[0] + 2) continue; if ((d ? z.x0 - e[1] : e[0] - z.x1) > room) break; n++; e[d] = d ? z.x1 : z.x0; } return { n, w: e[1] - e[0] }; };
  // empty paper from a box towards the staff and away from it, in spaces
  const gap = (q: Box, dir: 1 | -1): number => { const need = Math.max(2, 0.04 * (q.x1 - q.x0)); for (let d = Math.round(0.5 * SR); ; d++) { /* the dot of an i may stand over the box */ const y = dir > 0 ? q.y1 - 1 + d : q.y0 - d; if (y < top || y >= low) return d / SR + 0.4; let n = 0; for (let x = Math.max(0, q.x0); x < Math.min(W, q.x1); x++) n += b[y * W + x]; if (n >= need) return d / SR; } };
  const NO = WORD.length - 1, take = (q: Box, a: number[], loose = false) => { const i = a.indexOf(Math.max(...a)), kind = WORD[i], like = WORD[i === NO ? a.indexOf(Math.max(...a.slice(0, NO))) : i]; const H = Math.min(like === 'sg' || like === 'cd' ? 9 * SR : 3.4 * SR, q.y1 - q.y0), cy = (q.y0 + q.y1) / 2, up = cy < (UP + 2) * SR, len = LONG[like] * H, x1 = Math.max(q.x0 + 0.8 * len, Math.min(q.x1, q.x0 + 1.5 * len)), xm = (q.x0 + x1) / 2, X = st.x0 + xm * f, near = Math.abs(up ? UP - q.y1 / SR : q.y0 / SR - UP - 4), far = up ? st.over - UP + q.y0 / SR : st.under + UP + 4 - q.y1 / SR; /* the lines of the staves count, also where they are too faint to be seen as ink */ out.push({ k: kind, p: a[i], a, u0: q.x0 / SR, u1: x1 / SR, v: UP - cy / SR, h: H / SR, x: X, y: st.at(X) + (cy / SR - UP) * st.sp(X), staff, near: loose ? near : Math.min(near, gap(q, up ? 1 : -1)), far: loose ? far : Math.min(far, gap(q, up ? -1 : 1)), row: rowOf(q, like === 'sg' || like === 'cd', 8 * SR).n, long: loose ? Math.max(1, ((r) => (r ? (r.x1 - r.x0) / Math.max(1, len) : 1))(around(q.x0 + SR, cy))) : rowOf(q, false, 1.1 * (q.y1 - q.y0)).w / Math.max(1, len) }); };
  const inside = (cy: number) => cy > (UP - 0.3) * SR && cy < (UP + 4.3) * SR;
  /** the mean of five looks, a hair apart: one look alone is easily wrong about small print */
  const calm = (x: number, cy: number, a: number[]) => { if (a[NO] > 0.9) return a; const m = a.slice(); for (const [dx, dy] of [[-0.25, 0], [0.25, 0], [0, -0.2], [0, 0.2]]) see(x + dx * SR, cy + dy * SR).forEach((v, i) => { m[i] += v; }); return m.map((v) => v / 5); };
  for (const q of L) { const cy = (q.y0 + q.y1) / 2; if (inside(cy)) continue; let a = see(q.x0, cy), x0 = q.x0; /* a stem or a dot may stand right before the word: it is looked at again from a little further on */ if (a[NO] > 0.25 && a[NO] < 0.97) for (const d of [0.7, 1.4, -0.5]) { const z = see(q.x0 + d * SR, cy); if (z[NO] < a[NO] - 0.05) { a = z; x0 = q.x0 + d * SR; } } a = calm(x0, cy, a); if (a[NO] < 0.8) take({ ...q, x0 }, a); }
  const around = (x: number, y: number) => L.find((q) => q.x0 < x - 2 * SR && q.x1 > x + SR && q.y0 < y && q.y1 > y && q.y1 - q.y0 < 2.9 * SR); // the line of text that a place stands in the middle of
  for (const z of also) { const x = z.u * SR, y = (UP - z.v) * SR; if (inside(y) || (z.v < 0 && around(x, y)) /* a line of a song */ || out.some((o) => o.k !== 'no' && Math.abs(o.v - z.v) < 1.6 && z.u > o.u0 - 1 && z.u < o.u1 + 1)) continue; let a: number[] | null = null, at = 0; for (const d of [-1, -0.4, -1.6]) { const q = see(x + d * SR, y); if (!a || q[NO] < a[NO]) { a = q; at = x + d * SR; } } a = calm(at, y, a!); if (a![NO] < 0.8) take({ x0: at, x1: at + 0.8 * SR, y0: y - 0.8 * SR, y1: y + 0.8 * SR }, a!, true); }
  // one place, one word: what stands inside a longer word is a part of it, and so is what was seen from a little beside it and is no word by itself
  out.sort((x, y) => (y.k === 'no' ? 0 : y.p * Math.sqrt(LONG[y.k] + 1)) - (x.k === 'no' ? 0 : x.p * Math.sqrt(LONG[x.k] + 1))); const keep: Hit[] = []; for (const o of out) if (!keep.some((q) => Math.abs(q.v - o.v) < 0.5 * (q.h + o.h) + 0.3 && o.u0 < q.u1 + (o.k === 'no' ? 1.5 : 0.6) && o.u1 > q.u0 - (o.k === 'no' ? 2 : 0.4))) keep.push(o);
  // what else is written there, for the reader of letters: a word or a few of them, not the row of a song
  if (texts) for (const q of L) { const cy = (q.y0 + q.y1) / 2, H = (q.y1 - q.y0) / SR, wd = (q.x1 - q.x0) / SR, v = UP - cy / SR; if (inside(cy) || H < 0.7 || H > 3 || wd < 1.3 * H || wd > 18 || v > 7 || v < -10 || /* a word has several letters, a mark is one or two pieces */ C.filter((z) => z.x0 >= q.x0 && z.x1 <= q.x1 && z.y0 >= q.y0 && z.y1 <= q.y1).length < 3 || rowOf(q, false, 8 * SR).n > 4 || keep.some((z) => z.k !== 'no' && Math.abs(z.v - v) < 1.2 && z.u0 < q.x1 / SR && z.u1 > q.x0 / SR)) continue; const X = (x: number) => st.x0 + x * f, Y = (x: number, y: number) => st.at(X(x)) + (y / SR - UP) * st.sp(X(x)); texts.push({ x0: X(q.x0), x1: X(q.x1), y0: Math.min(Y(q.x0, q.y0), Y(q.x1, q.y0)), y1: Math.max(Y(q.x0, q.y1), Y(q.x1, q.y1)), u: (q.x0 + q.x1) / 2 / SR, v: v > 0 ? v : v + 4 }); }
  return keep;
}
/** A word between two lines of music is seen from both. It belongs to the line it stands clearly closer to; between the two, to the one that nothing but paper parts it from, and over a line rather than under it. The signs always stand over their line. L: the staves of one page from the top, each with what was seen around it. */
export function shareWords(L: { x0: number; s: number; top: number; low: number; hits: Hit[] }[]): void {
  const move: [number, Hit][] = []; L.forEach((q, i) => { q.hits = q.hits.filter((h) => { const up = h.v > 0, j = up ? i - 1 : i + 1, z = L[j]; if (!z) return true; const own = up ? (q.top - h.y) / q.s : (h.y - q.low) / q.s, other = up ? (h.y - z.low) / z.s : (z.top - h.y) / z.s; if (h.k === 'sg' || h.k === 'cd' ? up : own < 0.55 * other || (own < 1.8 * other && (up ? h.near <= 1.3 * h.far + 0.3 : 1.3 * h.near + 0.3 < h.far))) return true; move.push([j, { ...h, u0: (h.x - z.x0) / z.s - (h.u1 - h.u0) / 2, u1: (h.x - z.x0) / z.s + (h.u1 - h.u0) / 2, v: up ? -4 - Math.max(0.5, (h.y - z.low) / z.s) : Math.max(0.5, (z.top - h.y) / z.s), near: h.far, far: h.near }]); return false; }); });
  move.forEach(([j, h]) => { const z = L[j]; if (!z.hits.some((k) => Math.abs(k.x - h.x) < 2.5 * z.s && Math.abs(k.y - h.y) < 1.3 * z.s)) z.hits.push(h); });
}

/* ---------- which of them are words of return: a sheet is weighed as a whole ---------- */
/** Words of return as they are written into the text of a piece. as: the sign of return where it stands a second time and sends back. */
export const TEXT = { fine: 'Fine', dcf: 'D.C. al Fine', dc: 'D.C.', dsf: 'D.S. al Fine', ds: 'D.S.', dcc: 'D.C. al Coda', dsc: 'D.S. al Coda', tc: 'To Coda', sg: 'Segno', cd: 'Coda', as: 'al Segno' } as const; export type Word = keyof typeof TEXT;
/** A word of the sheet, and what else it may be, the likelier first. */
export interface Said { k: Word; p: number; h: Hit; or: Word[] }
/** From here on a word is written into the piece. A fainter one is asked about first: a word that is not there would send the player to the wrong bar. */
export const FIRM = 0.5;
/** Where something stands. line: with which line of music, from the top; top: that line is the first of its page; shut: a bar ends there. */
export interface Place { h: Hit; line: number; top: boolean; shut: boolean }
/** To the beginning, to the sign, the coda, the sign itself, the end: the words of each differ in little. */
const START: Word[] = ['dc', 'dcf', 'dcc'], SIGN: Word[] = ['ds', 'dsf', 'dsc'], CODA: Word[] = ['cd', 'tc'], FAMILY: Word[][] = [START, SIGN, CODA, ['sg'], ['fine']];
export const sends = (k: Word) => START.includes(k) || SIGN.includes(k);
/** Weighs everything that looks like a word of return on one sheet. One word asks for another: al Fine for a Fine, D.S. for the sign it goes back to, al Coda for both signs of the coda. What stands alone, or where no such word stands, is believed less, and what is needed is believed sooner. */
export function weigh(P: Place[]): (Said & Place)[] {
  interface Q extends Said, Place { /** the chance of its whole family */ fam: number; /** what the sheet made of the first chance */ w: number }
  const of = (h: Hit, k: Word) => (k === 'as' ? 0 : h.a[WORD.indexOf(k)]), best = <T>(L: T[], f: (x: T) => number) => L.reduce((m, z) => (f(z) > f(m) ? z : m)), sum = (h: Hit, f: Word[]) => f.reduce((x, k) => x + of(h, k), 0);
  const all = P.map((z): Q => { const f = best(FAMILY, (q) => sum(z.h, q)), k = best(f, (q) => of(z.h, q)); return { ...z, k, p: of(z.h, k), fam: sum(z.h, f), w: 1, or: (Object.keys(TEXT) as Word[]).filter((q) => of(z.h, q) > 0.12).sort((x, y) => of(z.h, y) - of(z.h, x)) }; });
  const scale = (q: Q, by: number) => { q.p *= by; q.fam *= by; q.w *= by; }, sign = (q: Q) => q.k === 'sg' || q.k === 'cd';
  for (const q of all) {
    if (q.h.row > 2) scale(q, q.h.v < 0 ? (q.fam < 0.93 ? 0.2 : 0.7) : q.k.length === 3 ? 1 : 0.7); // a line of a song under the notes, the names of chords and finger numbers stand in rows
    if (q.h.long > (sign(q) ? 5 : q.k.length === 3 ? 1.7 : 1.9)) scale(q, 0.5); // a heading or a name begins with the same letters and goes on
    if (sign(q) && q.h.v < -7) scale(q, 0.3); // signs stand over a line: this one belongs to a line that the picture cuts off
    if (q.h.h < (sign(q) ? 1.3 : 0.95)) scale(q, 0.5); // too small for a sign, or for letters
    if (!sign(q) && q.top && q.h.v > 3.4) scale(q, q.h.v > 7 ? 0.5 : 0.7); // where the title stands
  }
  // on a sheet with little text, what looks like a word is one. On a sheet full of chords and syllables something always looks like one. A single sign gains nothing by it: it is too much like a number
  { const dim = all.filter((q) => q.fam < 0.6).length, by = dim < 3 ? 2.5 : dim < 8 ? 1 : 0.6; for (const q of all) { const k = sign(q) ? Math.min(1, by) : by, f = k / (1 + (k - 1) * q.fam); scale(q, f); } }
  let L = all.filter((q) => q.fam > 0.4); const has = (...k: Word[]) => L.some((q) => k.includes(q.k)), firm = (...k: Word[]) => L.some((q) => k.includes(q.k) && q.p >= FIRM);
  // a sign that stands alone is small, and a finger number or a chord can pass for it: it counts where it is plain, or where a word on the sheet asks for it
  const only = (f: Word[], asked: boolean) => { const M = Math.max(0, ...L.filter((q) => f.includes(q.k)).map((q) => q.fam)), need = M >= 0.8 ? 0.65 : asked ? 0.6 * M : 2; L = L.filter((q) => !f.includes(q.k) || q.fam >= need); }; only(['sg'], L.some((q) => SIGN.includes(q.k) && q.fam > 0.5)); only(CODA, L.some((q) => of(q.h, 'dcc') + of(q.h, 'dsc') > 0.4));
  // D.S. where no sign stands anywhere is likely something else, all the more beside another word that sends back
  if (!has('sg')) { const dc = L.some((q) => START.includes(q.k) && q.p >= 0.8); L = L.filter((q) => { if (!SIGN.includes(q.k)) return true; if (dc && q.p < 0.8) return false; scale(q, 0.6); return true; }); }
  // which word of a family it is, the other signs of the sheet tell when its letters do not
  for (const q of L) { const f = [START, SIGN].find((z) => z.includes(q.k)); if (!f || q.p >= 0.8 * q.fam) continue; const k = has('fine') ? f[1] : has('cd', 'tc') ? f[2] : null; if (k && of(q.h, k) > 0.15 * q.fam) { q.k = k; q.p = q.fam; } }
  // what a word asks for and nobody saw plainly: the likeliest place is put before the player
  const want = (...K: Word[]) => { const R = all.filter((z) => !L.includes(z)).flatMap((z) => K.map((k) => ({ z, k, p: of(z.h, k) * z.w }))).filter((r) => r.p > 0.12); if (R.length) { const { z, k, p } = best(R, (r) => r.p); L.push({ ...z, k, p, or: K.length > 1 ? R.filter((r) => r.z === z).sort((x, y) => y.p - x.p).map((r) => r.k) : [k] }); } }; if (has('dcf', 'dsf') && !has('fine')) want('fine'); if (has(...SIGN) && !has('sg')) want('sg'); if (has('dcc', 'dsc') && L.filter((q) => CODA.includes(q.k)).length < 2) want(has('cd') ? 'tc' : 'cd'); if (L.some((q) => q.k === 'fine' && q.p >= 0.6) && !L.some((q) => sends(q.k)) && L.filter((q) => q.k === 'sg').length < 2) want('dcf', 'dsf', 'dc', 'ds');
  for (const q of L) if ((q.k === 'dcc' || q.k === 'dsc') && !L.some((z) => CODA.includes(z.k) && z.p > 0.4)) scale(q, 0.6);
  // where only one place on the sheet can be what a plain word asks for, that place is it. And the other way round: a plain Fine is there because something sends back to it
  const sure = (q: Q) => { q.p = Math.max(q.p, FIRM + 0.15); }, sole = (k: Word) => { const c = L.filter((q) => q.k === k).sort((x, y) => y.p - x.p); if (c.length && c[0].p > 0.25 && !(c[1] && c[1].p > 0.4 * c[0].p)) sure(c[0]); };
  if (firm('dcf', 'dsf')) sole('fine'); else for (const q of L) if (q.k === 'fine') scale(q, 0.85); if (firm(...SIGN)) sole('sg'); if (firm('dcc', 'dsc')) { sole('cd'); sole('tc'); }
  { const B = L.filter((q) => sends(q.k)).sort((x, y) => y.fam - x.fam); if (B.length && B[0].p < FIRM && B[0].fam > 0.35 && firm('fine') && L.filter((q) => q.k === 'sg').length < 2 && !(B[1] && B[1].fam > 0.6 * B[0].fam)) sure(B[0]); }
  // a piece has one Fine: where two words look like it, the plainer one is, and the other is asked about
  { const f = L.filter((q) => q.k === 'fine').sort((x, y) => y.p - x.p); f.slice(1).forEach((q) => { if (q.p < 0.9 || f[0].p - q.p > 0.05) q.p = Math.min(q.p, FIRM - 0.01); }); }
  L.sort((x, y) => x.line - y.line || x.h.u0 - y.h.u0); const into = (q: Q, k: Word) => { q.or = q.or.map((z) => (z === q.k ? k : z)); q.k = k; };
  // the sign of return stands twice: where one arrives, and where one leaves. Without a D.S. the later one sends back. Beside a D.S. it belongs to the word, and one more where a bar ends sends back as well
  { const [first, ...more] = L.filter((q) => q.k === 'sg'), ds = L.filter((q) => SIGN.includes(q.k)); void first; more.forEach((q) => { if (!ds.length) into(q, 'as'); else if (ds.some((z) => z.line === q.line && q.h.u0 > z.h.u0 - 9 && q.h.u0 < z.h.u1 + 5)) L.splice(L.indexOf(q), 1); else if (q.shut) into(q, 'as'); }); }
  // the sign of the coda stands twice as well. One alone, with no word that sends back, says nothing
  { const c = L.filter((q) => CODA.includes(q.k)), back = L.some((q) => sends(q.k)); if (c.length > 1 && !c.some((q) => q.k === 'tc')) c.slice(0, -1).forEach((q) => into(q, 'tc')); else if (!back) L = L.filter((q) => !c.includes(q)); if (back && !has('dcc', 'dsc', 'dc', 'ds')) L = L.filter((q) => !c.includes(q) || q.p > 0.9); }
  // a Fine is there because something sends back to it: alone and faint it is another word
  if (!L.some((q) => sends(q.k) || q.k === 'as')) L = L.filter((q) => q.k !== 'fine' || q.p > 0.75);
  // the player is asked about what may well be a word, and about the likeliest place of one that the sheet needs. About nothing else
  const needed = (q: Q) => (q.k === 'fine' ? has('dcf', 'dsf') && !firm('fine') : q.k === 'sg' ? has(...SIGN) && !firm('sg') : CODA.includes(q.k) ? has('dcc', 'dsc') && !firm(q.k) : firm('fine') && !L.some((z) => sends(z.k) && z.p >= FIRM)); return L.filter((q) => q.p > (q.k.length === 3 ? 0.3 : 0.4) || needed(q));
}
