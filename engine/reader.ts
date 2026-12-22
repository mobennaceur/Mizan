/* Reads a printed score from its picture, on the phone, without any service.
   1. Finds the staves and lays each one straight. 2. The network (readnet.ts) names the signs. 3. The signs are put together: pitch from the height, length from
   the kind of the note, and every bar has to add up to the meter. Where two readings are possible, the one that makes the bars add up is taken.
   Bars that do not add up, or hold a sign the network was unsure of, are named so that the player can look at them. */
import { type Acc, type Measure, type Meter, SIGNS, type ScoreNote, type Step, barTicksOf, parse, toText } from './score.ts';
import { groupTriplets, newMeasure, playOrder, type Flow } from './import/build.ts';
import { type Staff, findShear } from './sheetmap.ts';
import { type Bent, findStaves, inkOf, topAt } from './stafffind.ts';
import type { SheetMap, SheetNote } from './sheetmap.ts';
import { ATT, NH, NS, type Net, OBJ, type Obj, TOP, look } from './readnet.ts';

export interface Page { gray: Uint8Array; w: number; h: number }
/** One sign on a staff. x in dots of the page, pos in half spaces above the lowest line, u in spaces from the start of the strip. */
export interface Sign { o: Obj; p: number; u: number; x: number; y: number; pos: number; a: Float32Array }
export interface StaffSigns { page: number; k: number; st: Staff; signs: Sign[] }
const AT = new Map<string, [number, number]>(); { let q = 0; for (const [n, c] of ATT) { AT.set(n, [q, c]); q += c; } }
/** Chances of the kinds of one property. */
export function kinds(a: Float32Array, n: string): number[] { const [q, c] = AT.get(n)!, v = Array.from(a.subarray(q, q + c)), m = Math.max(...v), e = v.map((x) => Math.exp(x - m)), s = e.reduce((x, y) => x + y, 0); return e.map((x) => x / s); }
const best = (p: number[]) => p.indexOf(Math.max(...p));

/** The staff laid straight: NH rows, NS dots from line to line, the highest line TOP spaces down. Follows lines that bend, as on a photographed page. */
function strip(pg: Page, bin: Uint8Array, st: Bent): { g: Float32Array; w: number; x0: number; at: (X: number) => number; sp: (X: number) => number } {
  const { gray, w, h } = pg, s = st.s, x0 = st.x0 - 2.5 * s, x1 = st.x1 + 2.5 * s, W = Math.max(64, Math.ceil(((x1 - x0) / s) * NS / 16) * 16), n = Math.max(2, Math.ceil((st.x1 - st.x0) / (2.5 * s)) + 1), R = Math.ceil(0.5 * s), off = new Float32Array(n);
  // how far the five lines stand from where the finder saw them, window by window; the path that changes least wins
  const D = 2 * R + 1, C = Array.from({ length: n }, () => new Float32Array(D)); for (let i = 0; i < n; i++) { const c = st.x0 + (i * (st.x1 - st.x0)) / (n - 1), a = Math.max(0, Math.round(c - 1.6 * s)), b = Math.min(w - 1, Math.round(c + 1.6 * s)); for (let x = a; x <= b; x++) { const [y0, q] = topAt(st, x); for (let l = 0; l < 5; l++) for (let d = 0; d < D; d++) { const y = Math.round(y0 + l * q + d - R); if (y > 0 && y < h - 1 && bin[y * w + x]) C[i][d] += bin[(y - 1) * w + x] && bin[(y + 1) * w + x] && st.t < 3 ? 0.4 : 1; } } for (let d = 0; d < D; d++) C[i][d] = C[i][d] / (5 * (b - a + 1)) - 0.002 * Math.abs(d - R); }
  const B: Int16Array[] = []; let cur = C[0].slice(); for (let i = 1; i < n; i++) { const nx = new Float32Array(D), bk = new Int16Array(D); for (let d = 0; d < D; d++) { let m = -1e9, a = d; for (let e = Math.max(0, d - 3); e <= Math.min(D - 1, d + 3); e++) { const v = cur[e] - 0.06 * Math.abs(e - d); if (v > m) { m = v; a = e; } } nx[d] = m + C[i][d]; bk[d] = a; } B.push(bk); cur = nx; }
  let d = 0; for (let e = 1; e < D; e++) if (cur[e] > cur[d]) d = e; for (let i = n - 1; i >= 0; i--) { off[i] = d - R; if (i) d = B[i - 1][d]; }
  const sm = off.map((_, i) => (off[Math.max(0, i - 1)] + 2 * off[i] + off[Math.min(n - 1, i + 1)]) / 4), bend = (X: number) => { const q = Math.max(0, Math.min(n - 1.001, ((X - st.x0) / Math.max(1, st.x1 - st.x0)) * (n - 1))), i = Math.floor(q); return sm[i] + (sm[i + 1] - sm[i]) * (q - i); };
  const at = (X: number) => topAt(st, X)[0] + bend(X), sp = (X: number) => topAt(st, X)[1], g = new Float32Array(NH * W), f = s / NS, m = Math.max(1, Math.min(4, Math.ceil(f * 1.2)));
  for (let X = 0; X < W; X++) for (let a = 0; a < m; a++) { const px = x0 + (X + (a + 0.5) / m) * f - 0.5, fy1 = sp(px) / NS, y0 = at(px) - TOP * NS * fy1; for (let Y = 0; Y < NH; Y++) for (let b = 0; b < m; b++) { const py = y0 + (Y + (b + 0.5) / m) * fy1 - 0.5, ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy, v = (u: number, r: number) => (u < 0 || r < 0 || u >= w || r >= h ? -1 : gray[r * w + u]); const q = [v(ix, iy), v(ix + 1, iy), v(ix, iy + 1), v(ix + 1, iy + 1)], z = q.every((c) => c < 0) ? 255 : 0; if (z) { g[Y * W + X] += 255; continue; } const k = Math.max(...q), c = q.map((e) => (e < 0 ? k : e)); g[Y * W + X] += (c[0] * (1 - fx) + c[1] * fx) * (1 - fy) + (c[2] * (1 - fx) + c[3] * fx) * fy; } }
  for (let i = 0; i < g.length; i++) g[i] /= m * m; return { g, w: W, x0, at, sp };
}
/** Ink from 0 to 1, whatever the light: the paper is the brightest neighbourhood, the ink the darkest marks. */
export function normal(g: Float32Array, w: number, h: number): Float32Array {
  const T = new Float32Array(w * h), M = new Float32Array(w * h), cl = (v: number, m: number) => (v < 0 ? 0 : v > m ? m : v);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let d = -2; d <= 2; d++) { const X = x + d; if (X >= 0 && X < w) m = Math.max(m, g[y * w + X]); } T[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let d = -2; d <= 2; d++) { const Y = y + d; if (Y >= 0 && Y < h) m = Math.max(m, T[Y * w + x]); } M[y * w + x] = m; }
  for (let z = 0; z < 2; z++) { for (let y = 0; y < h; y++) { let s = 0; for (let d = -20; d <= 20; d++) s += M[y * w + cl(d, w - 1)]; for (let x = 0; x < w; x++) { T[y * w + x] = s / 41; s += M[y * w + cl(x + 21, w - 1)] - M[y * w + cl(x - 20, w - 1)]; } } for (let x = 0; x < w; x++) { let s = 0; for (let d = -20; d <= 20; d++) s += T[cl(d, h - 1) * w + x]; for (let y = 0; y < h; y++) { M[y * w + x] = s / 41; s += T[cl(y + 21, h - 1) * w + x] - T[cl(y - 20, h - 1) * w + x]; } } }
  const D = new Float32Array(w * h), q: number[] = []; for (let i = 0; i < D.length; i++) D[i] = Math.max(0, M[i] - g[i]); for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) q.push(D[y * w + x]); q.sort((a, b) => a - b); const r = 0.985 * (q.length - 1), i = Math.floor(r), c = Math.max(12, q[i] + (q[Math.min(q.length - 1, i + 1)] - q[i]) * (r - i)); for (let k = 0; k < D.length; k++) D[k] = Math.min(1.5, D[k] / c); return D;
}
/** Tablature has six lines: five of them would pass for a staff. Only thin runs of ink count, so that beams and heads beside a faint staff are not taken for a sixth line. */
function isTab(b: Uint8Array, w: number, h: number, st: Bent): boolean {
  const N = new Float64Array(7), M = Math.max(st.t + 2, 0.36 * st.s); let n = 0; for (let x = Math.round(st.x0 + 3 * st.s); x < st.x1; x += 2) { const [y, s] = topAt(st, x); n++; for (let l = -1; l < 6; l++) { for (let d = -1; d <= 1; d++) { let Y = Math.round(y + l * s) + d; if (Y < 0 || Y >= h || !b[Y * w + x]) continue; let a = Y, e = Y; while (a > 0 && b[(a - 1) * w + x]) a--; while (e < h - 1 && b[(e + 1) * w + x]) e++; if (e - a + 1 <= M) N[l + 1]++; break; } } }
  const own = [...N.subarray(1, 6)].map((v) => v / Math.max(1, n)).sort((x, y) => x - y)[2]; return Math.max(N[0], N[6]) / Math.max(1, n) > Math.max(0.4, 0.75 * own);
}

export interface Found { staffs: StaffSigns[]; shear: number; all: Staff[]; ink: Uint8Array }
/** Steps 1 and 2 for one page. */
export function findSigns(net: Net, pg: Page, page = 0, onStaff?: (i: number, n: number) => void): Found {
  const { w, h } = pg, raw = inkOf(pg.gray, w, h), shear = findShear(raw, w, h), all = findStaves(raw, w, h, shear, (q) => isTab(raw, w, h, q)), out: StaffSigns[] = [];
  all.forEach((st, k) => { onStaff?.(k, all.length); const S = strip(pg, raw, st), r = look(net, normal(S.g, S.w, NH), S.w), signs: Sign[] = [], n = OBJ.length, f = st.s / NS;
    for (let c = 0; c < n; c++) { const thr = c === 2 ? 0.1 : c === 0 ? 0.22 : c === 7 ? 0.15 : 0.3; for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const i = y * r.w + x, v = r.obj[i * n + c]; if (v < thr) continue; let top = true; const e = c === 0 ? 1 : 2; for (let dy = -e; dy <= e && top; dy++) for (let dx = -e; dx <= e; dx++) { if (!dy && !dx) continue; const Y = y + dy, X = x + dx; if (Y < 0 || X < 0 || Y >= r.h || X >= r.w) continue; const q = r.obj[(Y * r.w + X) * n + c]; if (q > v || (q === v && (dy < 0 || (!dy && dx < 0)))) { top = false; break; } } if (!top) continue; const [ox, oy] = c === 0 ? r.off(i) : [0, 0], cx = (x + 0.5 + Math.max(-1, Math.min(1, ox))) * 2, cy = (y + 0.5 + Math.max(-1, Math.min(1, oy))) * 2, px = S.x0 + cx * f; signs.push({ o: OBJ[c], p: v, u: cx / NS, x: px, y: S.at(px) + (cy / NS - TOP) * S.sp(px), pos: (TOP + 4 - cy / NS) * 2, a: r.att(i) }); } }
    out.push({ page, k, st, signs: signs.sort((q, z) => q.u - z.u) }); });
  return { staffs: out, shear, all, ink: raw };
}

/* ---------- step 3: from signs to bars ---------- */
interface Opt { t: number; den: number; dots: number; trip: boolean; lp: number }
interface Ev { u: number; kind: 'n' | 'r'; pos: number; p: number; opts: Opt[]; s: Sign; low?: Sign[] }
interface Got { ev: Ev; opt: Opt }
interface Bar { from: number; to: number; got: Got[]; score: number; rs: boolean; re: boolean; dbl: boolean; fin: boolean; meter: Meter; key: Record<string, Acc>; clef: string; staff: number; copy?: number; words: { w: number; p: number }[]; /** signs of single notes, and small notes before a note */ marks: Mk[]; small: { u: number; pos: number; s: Sign }[]; volta?: 1 | 2; ending?: number[]; /** something plainly printed found no place in it */ lost?: boolean; meterChange?: boolean }
export interface PageReading { text: string; key: Record<string, Acc>; /** how sure, by letter: 0 to 1 */ keyP: Record<string, number>; maps: { from: number; to: number; map: SheetMap }[]; doubts: { bar: number; why: string }[]; notes: number; staves: number }
const LN = (p: number) => Math.log(Math.max(1e-4, p)), DENS = [1, 2, 4, 8, 16, 32], ACC_OF: Acc[] = [0, 2, -2, 0, -1, 1, 2, -2], LET = 'CDEFGAB', CLEF0: Record<string, number> = { G: 30, G8: 30, F: 18, C: 24 };
/** Words and signs of the order of playing: how they are written into the text, how far their end is from the point the network marks, and whether they belong to the end of a bar. */
const WORDS: { k: string; ar: string; end: number; flow: Flow }[] = [{ k: 'fine', ar: 'Fine', end: 3.2, flow: { fine: true } }, { k: 'dcf', ar: 'D.C. al Fine', end: 10, flow: { dc: true } }, { k: 'dc', ar: 'D.C.', end: 2.6, flow: { dc: true } }, { k: 'dsf', ar: 'D.S. al Fine', end: 10, flow: { ds: true } }, { k: 'ds', ar: 'D.S.', end: 2.6, flow: { ds: true } }, { k: 'v1', ar: '1.', end: 0, flow: {} }, { k: 'v2', ar: '2.', end: 0, flow: {} }, { k: 'sg', ar: 'Segno', end: 0, flow: { segno: true } }, { k: 'cd', ar: 'Coda', end: 0, flow: { coda: true } }, { k: 'dcc', ar: 'D.C. al Coda', end: 10, flow: { dc: true } }, { k: 'dsc', ar: 'D.S. al Coda', end: 10, flow: { ds: true } }, { k: 'tc', ar: 'To Coda', end: 6, flow: { toCoda: true } }];
/** Signs that belong to one note, in the order the network names them after the words: marks, ornaments, loudness, and the opening of a hairpin. */
const MARKS = ['st', 'ac', 'te', 'ma', 'tr', 'mo', 'im', 'tu', 'fe', 'tm', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'sf', 'fp', 'cr', 'de'];
interface Mk { k: string; u: number; p: number }
/** The note a sign stands with: marks and ornaments over its head, a loudness under it, a hairpin from its left end on. */
function owner<T extends { u: number }>(q: Mk, L: T[]): T | null { const hair = q.k === 'cr' || q.k === 'de', d = SIGNS[q.k] === 'dyn', x = hair ? q.u - 0.6 : q.u, lo = hair ? -1.3 : d ? -1.9 : -1.15, hi = hair ? 7 : d ? 1.9 : 1.15; let b: T | null = null, bd = 1e9; for (const e of L) { const v = e.u - x; if (v < lo || v > hi) continue; const c = Math.abs(v); if (c < bd) { bd = c; b = e; } } return b; }
const NUMS: (number | 'common' | 'cut')[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 'common', 'cut'], DENO = [2, 4, 8];

function events(S: StaffSigns): Ev[] {
  const E: Ev[] = [];
  for (const s of S.signs) {
    if (s.o === 'n') { if (kinds(s.a, 'ng')[1] > 0.55) continue; const d = kinds(s.a, 'nd'), k = kinds(s.a, 'nt'), t = kinds(s.a, 'n3'), o: Opt[] = []; d.forEach((pd, i) => { if (pd < 0.004) return; k.forEach((pk, j) => { if (pk < 0.004) return; for (const z of [0, 1]) { if (z && (DENS[i] < 4 || j)) continue; const b = 192 / DENS[i], tk = j === 2 ? b * 1.75 : j ? b * 1.5 : z ? (b * 2) / 3 : b; if (tk < 3 || (j === 2 && DENS[i] > 8)) continue; o.push({ t: tk, den: DENS[i], dots: j, trip: !!z, lp: LN(pd) + LN(pk) + LN(t[z]) }); } }); }); E.push({ u: s.u, kind: 'n', pos: s.pos, p: s.p, opts: o.sort((a, b) => b.lp - a.lp).slice(0, 9), s }); }
    else if (s.o === 'r') { const d = kinds(s.a, 'rd'), k = kinds(s.a, 'rt'), o: Opt[] = []; d.forEach((pd, i) => { if (pd < 0.004) return; k.forEach((pk, j) => { if (pk < 0.004) return; for (const z of [0, 1]) { if (z && (DENS[i] < 4 || j)) continue; const b = 192 / DENS[i]; o.push({ t: j ? b * 1.5 : z ? (b * 2) / 3 : b, den: DENS[i], dots: j, trip: !!z, lp: LN(pd) + LN(pk) - (z ? 2.2 : 0) }); } }); }); E.push({ u: s.u, kind: 'r', pos: s.pos, p: s.p, opts: o.sort((a, b) => b.lp - a.lp).slice(0, 9), s }); }
  }
  E.sort((a, b) => a.u - b.u); const out: Ev[] = [];
  for (const e of E) { const q = out[out.length - 1]; // heads on one stem: the highest is the melody
    if (q && e.u - q.u < 0.62) { if (q.kind === 'n' && e.kind === 'n') { const hi = e.pos > q.pos ? e : q, lo = hi === e ? q : e; if (Math.abs(e.pos - q.pos) < 0.7) { out[out.length - 1] = e.p > q.p ? e : q; continue; } if (lo.p < 0.4 && hi.p > lo.p) { out[out.length - 1] = hi; continue; } if (hi.p < 0.4 && lo.p > hi.p) { out[out.length - 1] = lo; continue; } out[out.length - 1] = { ...hi, u: (e.u + q.u) / 2, opts: hi.p >= lo.p ? hi.opts : lo.opts, low: [...(hi.low || []), ...(lo.low || []), lo.s] }; continue; } if (q.kind !== e.kind) { if (e.p > q.p) out[out.length - 1] = e; continue; } }
    out.push(e); }
  return out;
}
/** The brackets of first and second endings: a thin straight line over the staff with a hook at its left end. They may stand higher than the network looks. */
function brackets(b: Uint8Array, w: number, h: number, st: Bent, room: number): { a: number; e: number; d: number }[] {
  const s = st.s, out: { a: number; e: number; d: number }[] = [], x0 = Math.max(0, Math.round(st.x0)), x1 = Math.min(w - 1, Math.round(st.x1)), Y = new Float32Array(x1 - x0 + 1); for (let x = x0; x <= x1; x++) Y[x - x0] = topAt(st, x)[0]; const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && b[y * w + x] === 1, T = Math.max(1, Math.round(0.12 * s));
  for (let d = Math.round(2 * s); d < Math.min(15 * s, room); d++) { let from = -1, last = -9, n = 0; for (let x = x0; x <= x1 + 1; x++) { const y = x <= x1 ? Math.round(Y[x - x0] - d) : -1, on = x <= x1 && (at(x, y) || at(x, y - 1)); if (on) { if (from < 0) { from = x; n = 0; } n++; last = x; continue; } if (from < 0 || x - last < Math.max(3, 0.35 * s)) continue;
      const a = from, e = last; from = -1; if (e - a < 5 * s || n < 0.88 * (e - a)) continue; let clear = 0, m = 0; for (let q = a + Math.round(s); q < e - s; q += 3) { m++; const yy = Math.round(Y[q - x0] - d); let free = true; for (let k = T + 1; k <= Math.round(0.55 * s) && free; k++) if (at(q, yy - k - 1) || at(q, yy + k + 1)) free = false; if (free) clear++; } if (!m || clear < 0.7 * m) continue; // a beam, a slur or a line of text is not alone like this
      let hook = 0; for (let k = Math.round(0.3 * s); k <= Math.round(1.1 * s); k++) { const yy = Math.round(Y[a - x0] - d) + k; let o = false; for (let q = -Math.round(0.3 * s); q <= Math.round(0.35 * s) && !o; q++) o = at(a + q, yy); if (o) hook++; } if (hook < 0.8 * (Math.round(1.1 * s) - Math.round(0.3 * s) + 1)) continue;
      const p = out.find((o) => Math.abs(o.d - d) < 0.5 * s && Math.min(o.e, e) - Math.max(o.a, a) > 0.5 * (e - a)); if (p) { p.a = Math.min(p.a, a); p.e = Math.max(p.e, e); } else out.push({ a, e, d }); } }
  return out;
}
/** What a bar costs that does not add up. */
const OFF = -9;
/** The most probable way to fill a bar of T ticks. An event can also be a false one: leaving it out has its price. */
function fill(E: Ev[], T: number): { score: number; got: Got[] } {
  if (E.length === 1 && E[0].kind === 'r' && kinds(E[0].s.a, 'rd')[0] > 0.3) return { score: 0, got: [{ ev: E[0], opt: { t: T, den: 1, dots: 0, trip: false, lp: 0 } }] };
  let any = 0; for (const e of E) any += Math.max(LN(1 - e.p), LN(e.p) + (e.opts[0]?.lp ?? -9)); const N = E.length, W = 3, M = Math.round(T * W), A = new Float64Array((N + 1) * (M + 1)).fill(-1e9), B = new Int8Array((N + 1) * (M + 1)); A[0] = 0;
  for (let i = 0; i < N; i++) { const e = E[i], r = i * (M + 1), z = r + M + 1, no = LN(1 - e.p) * (e.p > 0.5 ? 2 : 1), yes = LN(e.p); for (let t = 0; t <= M; t++) { const v = A[r + t]; if (v < -1e8) continue; if (v + no > A[z + t]) { A[z + t] = v + no; B[z + t] = -1; } e.opts.forEach((o, k) => { const q = t + Math.round(o.t * W); if (q <= M && v + yes + o.lp > A[z + q]) { A[z + q] = v + yes + o.lp; B[z + q] = k; } }); } }
  const walk = (m: number) => { const got: Got[] = []; let t = m; for (let i = N; i > 0; i--) { const k = B[i * (M + 1) + t], e = E[i - 1]; if (k >= 0) { got.unshift({ ev: e, opt: e.opts[k] }); t -= Math.round(e.opts[k].t * W); } } return got; }, whole = A[N * (M + 1) + M];
  const free = (): Got[] => E.filter((e) => e.p > 0.5 && e.opts.length).map((e) => ({ ev: e, opt: e.opts[0] })); return whole > -1e8 && whole - any > OFF ? { score: whole - any, got: walk(M) } : { score: OFF, got: free() };
}
const near = (a: Sign[], u: number, d: number) => a.some((q) => Math.abs(q.u - u) < d);
interface Line { bars: Bar[]; score: number }
/** Cuts one staff into bars: bar lines the network is not sure of are taken or left so that the bars add up. */
function cut(S: StaffSigns, E: Ev[], T: number, first: boolean): { score: number; cuts: { u: number; s: Sign | null }[]; got: Got[][] } {
  const start = E.length ? E[0].u - 0.01 : 0, firm = E.find((e) => e.p > 0.5)?.u ?? 0, reps = S.signs.filter((q) => q.o === 'p' && q.p > 0.45), L = S.signs.filter((q) => q.o === 'b' && q.u > 3 && !(q.p < 0.5 && near(reps, q.u, 1.4))), end = Math.max(...S.signs.map((q) => q.u), 0) + 0.5, C: { u: number; s: Sign | null }[] = [{ u: Math.min(start, L[0]?.u ?? start) - 0.02, s: null }, ...L.filter((q) => q.u > start || kinds(q.a, 'b')[3] > 0.4).map((s) => ({ u: s.u, s }))]; const last = C[C.length - 1]; if (!last.s || E.some((e) => e.u > last.u && e.p > 0.5) || reps.some((q) => q.u > last.u + 1)) C.push({ u: end + 0.5, s: null });
  const n = C.length, V = new Float64Array(n).fill(-1e9), P = new Int16Array(n).fill(-1), G: Got[][] = C.map(() => []), odds = (c: { s: Sign | null }) => (c.s ? Math.max(-4, Math.min(4, Math.log(c.s.p / (1 - Math.min(0.999, c.s.p))))) : 0); V[0] = 0;
  for (let j = 1; j < n; j++) for (let i = j - 1, skip = 0; i >= 0; skip -= odds(C[i]), i--) {
    if (V[i] < -1e8) continue; if (j - i > 9) break; const inE = E.filter((e) => e.u > C[i].u && e.u < C[j].u), wide = C[j].u - C[i].u, rep = reps.some((q) => q.u > C[i].u - 0.8 && q.u < C[j].u + 0.8); let f: { score: number; got: Got[] };
    if (!inE.some((e) => e.p > 0.4)) f = { score: wide < 3.2 || rep || (i === 0 && C[j].u < firm) ? 0 : -3.5, got: [] }; else { f = fill(inE, T); if (f.score <= OFF) { const sum = f.got.reduce((a, g) => a + g.opt.t, 0); if ((first && i === 0 && sum < T) || (sum < T && (kindOf(C[j].s) === 're' || kindOf(C[j].s) === 'fn'))) f = { score: -5, got: f.got }; } }
    const v = V[i] + f.score + odds(C[j]) + skip; if (v > V[j]) { V[j] = v; P[j] = i; G[j] = f.got; }
  }
  const cuts: { u: number; s: Sign | null }[] = [], got: Got[][] = []; let j = n - 1; while (j > 0) { cuts.unshift(C[j]); got.unshift(G[j]); j = P[j]; } cuts.unshift(C[0]); return { score: V[n - 1], cuts, got };
}
const kindOf = (s: Sign | null): string => (s ? ['sg', 'db', 'fn', 'rs', 're'][best(kinds(s.a, 'b'))] : '');

/** The whole score: pages in reading order. */
export function readScore(net: Net, pages: Page[], o: { title?: string; onP?: (p: number, bars: number) => void } = {}): PageReading | null {
  const F = pages.map((pg, i) => findSigns(net, pg, i, (k, n) => o.onP?.((i + k / Math.max(1, n)) / pages.length, 0))), all = F.flatMap((f) => f.staffs); if (!all.length) return null;
  // a sign belongs to the staff it is nearest to
  for (const f of F) for (const q of f.staffs) q.signs = q.signs.filter((s) => { const far = (z: StaffSigns) => { const y = q.st.ys[4] - (s.pos * q.st.s) / 2; return y < z.st.ys[0] ? z.st.ys[0] - y : y > z.st.ys[4] ? y - z.st.ys[4] : 0; }, d = far(q); return !d || f.staffs.every((z) => z === q || far(z) >= d); });
  // a letter of a word can pass for a head: where the network sees a word more clearly, the head goes
  for (const q of all) { const W = q.signs.filter((s) => s.o === 'w' && best(kinds(s.a, 'w')) < WORDS.length); if (W.length) q.signs = q.signs.filter((s) => s.o !== 'n' || !W.some((w) => w.p > s.p && Math.abs(w.u - s.u) < 1.4 && Math.abs(w.pos - s.pos) < 2.6)); }
  const S = melody(all, F, pages), info = S.map((q) => { const E = events(q), firm = E.filter((e) => e.p > 0.5), u0 = firm[0]?.u ?? 1e9, c = q.signs.filter((s) => s.o === 'c' && s.u < Math.min(u0, 12)).sort((a, b) => b.p - a.p)[0], ks = q.signs.filter((s) => s.o === 'k' && s.u < Math.min(u0, 16) && s.p > 0.4), ms = q.signs.filter((s) => s.o === 'm' && s.p > 0.4); return { E, c, ks, ms, u0 }; }).map((q) => q);
  const keep = S.map((_, i) => info[i].E.some((e) => e.p > 0.5) || S[i].signs.some((s) => s.o === 'p' && s.p > 0.45)); const idx = S.map((_, i) => i).filter((i) => keep[i]); if (!idx.length) return null;
  const clefs = idx.map((i) => (info[i].c && info[i].c!.p > 0.4 ? ['G', 'G8', 'F', 'C'][best(kinds(info[i].c!.a, 'c'))] : '')), usual = ['G', 'G8', 'F', 'C'].map((c) => [c, clefs.filter((x) => x === c).length] as const).sort((a, b) => b[1] - a[1]), main = usual[0][1] ? usual[0][0] : 'G', clefAt = (n: number) => clefs[n] || main;
  // the key: the same signs stand on every line, so every line has a say
  const say = new Map<string, number[]>(); let looks = 0; idx.forEach((i, n) => { if (info[i].c || info[i].ks.length) looks++; const once = new Set<string>(); info[i].ks.forEach((s) => { const l = LET[(((CLEF0[clefAt(n)] + Math.round(s.pos)) % 7) + 7) % 7]; if (once.has(l)) return; once.add(l); const v = say.get(l) || [0, 0, 0, 0, 0]; kinds(s.a, 'k').forEach((p, z) => { v[z] += p * s.p; }); v[4] += s.p; say.set(l, v); }); });
  const key: Record<string, Acc> = {}, keyP: Record<string, number> = {}, KA: Acc[] = [2, -2, -1, 1]; for (const l of 'BEADGCF') { const v = say.get(l); if (v && v[4] >= 0.45 * looks) { const q = v.slice(0, 4), k = best(q); key[l] = KA[k]; keyP[l] = q[k] / Math.max(1e-6, q.reduce((x, y) => x + y, 0)); } }
  // the meter: what is printed, weighed against what the bars add up to
  const m0 = info[idx[0]].ms.filter((s) => s.u < Math.min(info[idx[0]].u0, 22))[0], cand: { m: Meter; lp: number }[] = []; const add = (m: Meter, lp: number) => { const q = cand.find((c) => c.m[0] === m[0] && c.m[1] === m[1]); if (q) q.lp = Math.max(q.lp, lp); else cand.push({ m, lp }); };
  if (m0) { const a = kinds(m0.a, 'mn'), b = kinds(m0.a, 'md'); a.forEach((p, i) => { const n = NUMS[i]; if (n === 'common') { add([4, 4], LN(p)); return; } if (n === 'cut') { add([2, 2], LN(p)); return; } b.forEach((q, j) => add([n, DENO[j]], LN(p) + LN(q))); }); } for (const [m, lp] of [[[4, 4], -0.6], [[2, 4], -0.8], [[3, 4], -1], [[6, 8], -1.4], [[5, 4], -4], [[3, 8], -4], [[9, 8], -4], [[10, 8], -4], [[7, 8], -4], [[5, 8], -4.5], [[12, 8], -4.5], [[6, 4], -5]] as [Meter, number][]) add(m, lp - (m0 ? 9 : 0));
  const sums = new Map<number, number>(), total = (m: Meter) => { const T = barTicksOf(m); let v = sums.get(T); if (v === undefined) { v = idx.reduce((a, i, n) => a + cut(S[i], info[i].E, T, n === 0).score, 0); sums.set(T, v); } return v; }; cand.sort((a, b) => b.lp - a.lp); const top = cand.slice(0, m0 ? 8 : 12); let meter: Meter = top[0].m, bs = -1e9; for (const c of top) { const v = total(c.m) + 2 * c.lp; if (v > bs) { bs = v; meter = c.m; } }
  // bars, line by line
  const bars: Bar[] = []; let cur: Meter = meter; o.onP?.(1, 0);
  idx.forEach((i, n) => {
    const q = S[i], z = info[i], late = z.ms.filter((s) => s !== m0 && s.p > 0.6 && (n > 0 || s.u > z.u0)); let changed = false; const at = late.filter((s) => s.u < z.u0)[0]; const read = (s: Sign): Meter => { const a = NUMS[best(kinds(s.a, 'mn'))], b = DENO[best(kinds(s.a, 'md'))]; return a === 'common' ? [4, 4] : a === 'cut' ? [2, 2] : [a, b]; }; if (at && n) { const m = read(at); if (m[0] !== cur[0] || m[1] !== cur[1]) { const A = cut(q, z.E, barTicksOf(m), false).score, B = cut(q, z.E, barTicksOf(cur), false).score; if (A > B - 2) { cur = m; changed = true; } } }
    const c = cut(q, z.E, barTicksOf(cur), n === 0), line: Bar[] = [], reps = q.signs.filter((s) => s.o === 'p' && s.p > 0.45);
    for (let k = 0; k + 1 < c.cuts.length; k++) { const a = c.cuts[k], b = c.cuts[k + 1], g = c.got[k], ka = kindOf(a.s), kb = kindOf(b.s), rep = reps.filter((s) => s.u > a.u - 0.8 && s.u < b.u + 0.8), base = { from: a.u, to: b.u, got: g, score: 0, rs: ka === 'rs', re: kb === 're', dbl: kb === 'db', fin: kb === 'fn', meter: cur, key, clef: clefAt(n), staff: i, words: [] as Bar['words'], marks: [] as Mk[], small: [] as Bar['small'] };
      if (!g.length) { if (!rep.length) { const p = line[line.length - 1]; if (p) { p.re ||= base.re; p.dbl ||= base.dbl; p.fin ||= base.fin; } if (k + 2 < c.cuts.length && base.rs) { const nx = c.cuts[k + 1]; void nx; } continue; }
        const two = rep.find((s) => best(kinds(s.a, 'p')) === 1); if (two) { const mid = two.u, whole = mid > a.u + 1.2 && mid < b.u - 1.2; if (whole) { line.push({ ...base, to: mid, re: false, dbl: false, fin: false, copy: 2 }, { ...base, from: mid, rs: false, copy: 2 }); } else line.push({ ...base, copy: 2 }); } else line.push({ ...base, copy: 1 }); continue; }
      const want = barTicksOf(cur), sum = g.reduce((x, y) => x + y.opt.t, 0), lost = z.E.some((e) => e.u > a.u && e.u < b.u && e.p > 0.5 && !g.some((x) => x.ev === e)) || q.signs.some((s) => s.o === 'b' && s.p > 0.5 && s.u > Math.max(a.u, z.u0) + 0.6 && s.u < b.u - 0.6); line.push({ ...base, lost, score: Math.abs(sum - want) < 1 ? 0 : -1 }); }
    // a repeat sign that opens right after a bar line belongs to the bar that follows
    c.cuts.forEach((x, k) => { if (kindOf(x.s) === 'rs') { const f = line.find((b) => b.to > x.u + 0.5 && b.from >= x.u - 0.01) || line.find((b) => b.to > x.u + 0.5); if (f) f.rs = true; void k; } }); if (changed && line[0]) line[0].meterChange = true;
    // a word at the end of a bar belongs to the bar that ends nearest to it, a sign at the start to the one that starts there
    if (line.length) q.signs.forEach((s) => { const own = () => line.find((b) => s.u >= b.from - 0.3 && s.u < b.to - 0.1); if (s.o === 'w' && s.p > 0.4) { const a = kinds(s.a, 'w'), w = best(a); if (w >= WORDS.length && s.p * a[w] > 0.42) own()?.marks.push({ k: MARKS[w - WORDS.length], u: s.u, p: s.p * a[w] }); } else if (s.o === 'n' && s.p > 0.5 && kinds(s.a, 'ng')[1] > 0.7) own()?.small.push({ u: s.u, pos: s.pos, s }); });
    if (line.length) q.signs.filter((s) => s.o === 'w' && s.p > 0.33 && best(kinds(s.a, 'w')) < WORDS.length).forEach((s) => { const w = best(kinds(s.a, 'w')), W = WORDS[w], by = (f: (b: Bar) => number) => line.reduce((x, y) => (f(y) < f(x) ? y : x)); if (W.end) by((b) => Math.abs(b.to - s.u - W.end)).words.push({ w, p: s.p }); else { const b = by((z) => Math.abs(z.from - s.u + 0.4)); if (W.k === 'v1') b.volta = 1; else if (W.k === 'v2') b.volta = 2; else b.words.push({ w, p: s.p }); } }); bars.push(...line);
  });
  // brackets of endings that carry no number the network has seen: the one that closes with a repeat is the first, the one that follows a repeat the second
  idx.forEach((i) => { const q = S[i], pg = pages[q.page], line = bars.filter((b) => b.staff === i); if (!line.length) return; const st = q.st as Bent, up = F[q.page].all.filter((z) => z.ys[4] < st.ys[0] && z.x1 > st.x0 && z.x0 < st.x1).map((z) => z.ys[4]), room = st.ys[0] - Math.max(0, ...up) - st.s, U = (x: number) => (x - st.x0) / st.s + 2.5;
    brackets(F[q.page].ink, pg.w, pg.h, st, room).forEach((k) => { const a = U(k.a), e = U(k.e), first = line.reduce((x, y) => (Math.abs(y.from - a) < Math.abs(x.from - a) ? y : x)), n = bars.indexOf(first); if (first.volta || Math.abs(first.from - a) > 3.5 && n !== bars.indexOf(line[0])) return; let z = n; while (bars[z + 1]?.staff === i && bars[z].to < e - 2.5) z++; const rep = bars.slice(n, z + 1).some((b) => b.re) || (bars[z] === line[line.length - 1] && !!bars[z].re); if (rep) first.volta = 1; else if (bars[n - 1]?.re) first.volta = 2; }); });
  // first and second endings: from the sign to the repeat, then what follows it
  bars.forEach((b, i) => { if (b.volta !== 1) return; const e = bars.findIndex((x, k) => k >= i && k < i + 9 && x.re); if (e < 0 || !bars[e + 1]) return; for (let k = i; k <= e; k++) bars[k].ending = [1]; bars[e + 1].ending = [2]; });
  bars.forEach((b, i) => { if (b.volta === 2 && !b.ending && bars[i - 1]?.re) { bars[i - 1].ending = [1]; b.ending = [2]; } });
  // "al Fine" says that a Fine stands somewhere: the likeliest place is taken, even a faint one
  const has = (k: string) => bars.some((b) => b.words.some((q) => WORDS[q.w].k === k)); if ((has('dcf') || has('dsf')) && !has('fine')) { let top: { s: Sign; i: number } | null = null; idx.forEach((i) => S[i].signs.forEach((s) => { if (s.o === 'w' && s.p <= 0.33 && WORDS[best(kinds(s.a, 'w'))]?.k === 'fine' && (!top || s.p > top.s.p)) top = { s, i }; })); const t = top as { s: Sign; i: number } | null, L = t ? bars.filter((b) => b.staff === t.i) : []; if (t && L.length) L.reduce((x, y) => (Math.abs(y.to - t.s.u - 3.2) < Math.abs(x.to - t.s.u - 3.2) ? y : x)).words.push({ w: 0, p: t.s.p }); }
  // the sign of the coda stands twice: where one leaves, and where one arrives
  const cd = bars.flatMap((b) => b.words.filter((q) => WORDS[q.w].k === 'cd')); if (cd.length > 1) cd.slice(0, -1).forEach((q) => { q.w = 11; }); else if (cd.length && !bars.some((b) => b.words.some((q) => WORDS[q.w].k === 'tc'))) bars.forEach((b) => { b.words = b.words.filter((q) => !cd.includes(q)); });
  return compose(bars, S, F, pages, { key, keyP, meter, title: o.title || '' });
}
/** Two staves joined by their bar lines are one instrument: the melody is on the upper one. */
function melody(all: StaffSigns[], F: Found[], pages: Page[]): StaffSigns[] {
  const out: StaffSigns[] = []; let skip = -1; for (let i = 0; i < all.length; i++) { if (i === skip) continue; const a = all[i], b = all[i + 1]; out.push(a); if (!b || b.page !== a.page) continue; const pg = pages[a.page], sh = F[a.page].shear, L = a.signs.filter((s) => s.o === 'b' && s.p > 0.5 && s.u > 4); if (L.length < 1) continue; let on = 0; for (const s of L) { const y0 = a.st.ys[4] + 0.6 * a.st.s, y1 = b.st.ys[0] - 0.6 * a.st.s; let c = 0, n = 0; for (let y = y0; y < y1; y += 2) { n++; let m = 255, M = 0; for (let d = -3; d <= 3; d++) { const X = Math.round(s.x) + d, Y = Math.round(y - sh * (X - pg.w / 2)); if (X < 0 || Y < 0 || X >= pg.w || Y >= pg.h) continue; const v = pg.gray[Y * pg.w + X]; m = Math.min(m, v); M = Math.max(M, v); } if (M - m > 50) c++; } if (n && c / n > 0.85) on++; } if (on >= Math.max(1, 0.6 * L.length)) skip = i + 1; }
  return out;
}
/** Slurs: curves that join different notes; between two equal notes that follow each other a curve is a tie. A start or an end the network is sure of looks for its other half among the notes near it, where a faint one is enough. */
function slurs(L: { n: ScoreNote; i: number; o: number; q: number }[]) {
  const FAINT = 0.02, FAR = 14, join = (a: number, z: number) => { const x = L[a].n, y = L[z].n; if (L[z].q === L[a].q + 1 && x.step === y.step && x.oct === y.oct && x.acc === y.acc) { x.tie = true; return; } L[a].n.slur = L[a].n.slur === 'z' ? 'az' : 'a'; L[z].n.slur = 'z'; }, best = (a: number, z: number, f: (q: { i: number; o: number }) => number) => { let b = -1; for (let k = a; k <= z; k++) if (f(L[k]) >= FAINT && (b < 0 || f(L[k]) > f(L[b]))) b = k; return b; };
  let a = -1, last = -1; const settle = (upTo: number) => { if (a < 0) return; const z = best(a + 1, Math.min(upTo, a + FAR), (q) => q.i); if (z > a) { join(a, z); last = z; } a = -1; };
  for (let k = 0; k < L.length; k++) {
    const q = L[k], nx = L[k + 1], wait = nx && q.o <= 0.5 && nx.i > Math.max(0.5, q.i + 0.05); // two notes in a row that may be the end: the surer one is
    if (q.i > 0.5 && !wait) { if (a >= 0 && k - a <= 40) { join(a, k); last = k; a = -1; } else { const s = best(Math.max(last + (last >= 0 ? 0 : 1), k - FAR, 0), k - 1, (x) => x.o); if (s >= 0 && s < k) { join(s, k); last = k; } a = -1; } }
    if (q.o > 0.5) { settle(k); a = k; } }
  settle(L.length - 1);
}
function compose(bars: Bar[], S: StaffSigns[], F: Found[], pages: Page[], o: { key: Record<string, Acc>; keyP: Record<string, number>; meter: Meter; title: string }): PageReading | null {
  const ms: Measure[] = [], flow: Flow[] = [], doubts: { bar: number; why: string }[] = [], spots: { mi: number; ni: number; s: Sign | null; bar: Bar; f: number; pos: number }[] = [], doubt = (bar: number, why: string) => { if (!doubts.some((d) => d.bar === bar)) doubts.push({ bar, why }); }; let open: { step: Step; oct: number; acc: Acc; n: ScoreNote; p: number } | null = null, notes = 0; const ends: { n: ScoreNote; i: number; o: number; q: number }[] = []; let order = 0;
  bars.forEach((b) => { const mi = ms.length, m = newMeasure(b.meter), T = barTicksOf(b.meter); m.rs = b.rs; m.re = b.re; m.fin = b.fin; m.dbl = b.dbl; if (b.meterChange) m.meterChange = true; const fl: Flow = b.ending ? { ending: b.ending } : {}; if (b.ending && (!ms.length || bars[bars.indexOf(b) - 1]?.ending?.[0] !== b.ending[0])) m.annot.push(b.ending[0] + '.'); b.words.forEach((q) => { m.annot.push(WORDS[q.w].ar); Object.assign(fl, WORDS[q.w].flow); if (q.p < 0.6) doubt(mi, 'كلمة أو علامة رجوع غير واضحة'); });
    if (b.copy) { const src = ms[mi - b.copy]; if (!src) return; m.notes = src.notes.map((n) => ({ ...n, tie: false, tup: n.tup ? { ...n.tup, id: n.tup.id + 5000 + mi * 7 } : null })); let t = 0; m.notes.forEach((n, ni) => { if (n.kind === 'n') { const q = spots.find((x) => x.mi === mi - b.copy! && x.ni === ni); spots.push({ mi, ni, s: null, bar: b, f: t / T, pos: q?.pos ?? 4 }); notes++; } t += n.ticks; }); open = null; }
    else { const said = new Map<number, Acc>(), at: { u: number; n: ScoreNote }[] = []; b.got.forEach(({ ev, opt }) => {
        if (ev.kind === 'r') { if (opt.den === 1 && opt.t !== 192) { let left = T; for (const [tk, den, dots] of [[288, 1, 1], [192, 1, 0], [144, 2, 1], [96, 2, 0], [72, 4, 1], [48, 4, 0], [36, 8, 1], [24, 8, 0], [12, 16, 0]] as const) while (left >= tk) { m.notes.push({ kind: 'r', ticks: tk, den, dots, tie: false, pick: null, tup: null }); left -= tk; } } else m.notes.push({ kind: 'r', ticks: opt.t, den: opt.den, dots: opt.dots, tie: false, pick: null, tup: null, ...(opt.trip ? { trip: true } : {}) } as any); at.push({ u: ev.u, n: m.notes[m.notes.length - 1] }); if (ev.p < 0.6) doubt(mi, 'سكتة غير واضحة'); open = null; order++; return; }
        const pos = Math.round(ev.pos), k = CLEF0[b.clef] + pos, step = LET[((k % 7) + 7) % 7] as Step, oct = Math.floor(k / 7), pa = kinds(ev.s.a, 'na'), ai = best(pa), written = ai > 0 && pa[ai] > 0.5; let acc: Acc = said.has(pos) ? said.get(pos)! : b.key[step] ?? 0; if (written) { acc = ACC_OF[ai]; said.set(pos, acc); } const tie = open && open.step === step && open.oct === oct && (open.p + kinds(ev.s.a, 'ni')[1]) / 2 > 0.5 && Math.min(open.p, kinds(ev.s.a, 'ni')[1]) > 0.3; if (tie && !written) { acc = open!.acc; } if (tie) open!.n.tie = true;
        const pk = kinds(ev.s.a, 'np'), pi = best(pk), n = { kind: 'n', step, oct, acc, ticks: opt.t, den: opt.den, dots: opt.dots, tie: false, pick: pi && pk[pi] > 0.5 ? (pi === 1 ? 'd' : 'u') : null, tup: null, ...(opt.trip ? { trip: true } : {}) } as any as ScoreNote; spots.push({ mi, ni: m.notes.length, s: ev.s, bar: b, f: 0, pos }); m.notes.push(n); notes++; const po = kinds(ev.s.a, 'no')[1], pi0 = kinds(ev.s.a, 'ni')[1]; at.push({ u: ev.u, n });
        if (tie && ends.length) ends[ends.length - 1].o = 0; ends.push({ n, i: tie ? 0 : pi0, o: po, q: order++ }); open = { step, oct, acc, n, p: po };
        if (ev.p < 0.6) doubt(mi, 'نوتة غير واضحة'); else if (Math.abs(ev.pos - pos) > 0.36) doubt(mi, 'ارتفاع نوتة بين خط وفراغ'); else if (pa[ai] < 0.65) doubt(mi, 'علامة تحويل غير واضحة'); else if (opt !== ev.opts[0] && ev.opts[0].lp - opt.lp > 1.2) doubt(mi, 'مدة نوتة صُحّحت لتوافق الميزان'); });
      b.marks.sort((x, y) => y.p - x.p).forEach((q) => { const e = owner(q, q.k === 'fe' ? at : at.filter((x) => x.n.kind === 'n')), w = SIGNS[q.k]; if (e && !(e.n as any)[w] && (e.n.kind === 'n' || q.k === 'fe')) (e.n as any)[w] = q.k; });
      b.small.forEach((q) => { const e = at.filter((x) => x.n.kind === 'n' && x.u > q.u + 0.2 && x.u < q.u + 4.5)[0]; if (!e) return; const k = CLEF0[b.clef] + Math.round(q.pos), step = LET[((k % 7) + 7) % 7] as Step, pa = kinds(q.s.a, 'na'), ai = best(pa); (e.n.grace ||= []).length < 4 && e.n.grace!.push({ step, oct: Math.floor(k / 7), acc: ai > 0 && pa[ai] > 0.5 ? ACC_OF[ai] : b.key[step] ?? 0 }); });
      if (b.lost) doubt(mi, 'في الصورة نوتة أو خط لم يدخل في هذه المازورة');
      groupTriplets(m.notes as any); m.notes.forEach((n: any) => { delete n.trip; }); m.ticks = m.notes.reduce((a, n) => a + n.ticks, 0); if (Math.abs(m.ticks - T) > 1) doubt(mi, m.ticks < T ? 'المازورة ناقصة عن الميزان' : 'المازورة زائدة عن الميزان'); }
    if (!m.notes.length) return; ms.push(m); flow.push(fl); });
  if (!notes) return null; slurs(ends); if (!ms.some((m) => m.fin || m.re)) ms[ms.length - 1].fin = true; const segs = playOrder(ms, flow), text = toText({ title: o.title || 'مقطوعة', meter: o.meter, key: o.key, bpm: 80, measures: ms, ...(segs ? { hasForm: true, formSegs: segs } : {}) });
  const maps = pages.map((pg, p) => { const own = spots.filter((q) => S[q.bar.staff].page === p), mis = own.map((q) => q.mi), sh = F[p].shear, sys = F[p].all, list: SheetNote[] = own.map((q) => { const st = S[q.bar.staff].st, k = sys.indexOf(st); if (q.s) return { mi: q.mi, ni: q.ni, x: Math.round(q.s.x * 10) / 10, y: Math.round(q.s.y * 10) / 10, sys: k, sure: true }; const x = st.x0 + (q.bar.from - 2.5 + 1 + q.f * Math.max(1, q.bar.to - q.bar.from - 2)) * st.s; return { mi: q.mi, ni: q.ni, x: Math.round(x * 10) / 10, y: Math.round((st.ys[4] - (q.pos * st.s) / 2 - sh * (x - pg.w / 2)) * 10) / 10, sys: k, sure: false }; }); return { from: Math.min(...mis), to: Math.max(...mis), map: { w: pg.w, h: pg.h, notes: list, systems: sys.map((q) => ({ x0: q.x0, x1: q.x1, top: q.ys[0], bottom: q.ys[4], s: q.s })), ratio: 1, ok: true, heads: own.length, shear: sh } as SheetMap }; }).filter((q) => q.map.notes.length);
  return { text, key: o.key, keyP: o.keyP, maps, doubts: doubts.sort((a, b) => a.bar - b.bar), notes, staves: S.length };
}
/** Writes another key into a piece: notes that followed the old sign of a letter follow the new one. */
export function rekey(text: string, change: Record<string, Acc>): string {
  const p = parse(text).piece, was = p.key; for (const m of p.measures) for (const n of m.notes) if (n.kind === 'n' && n.step! in change && (n.acc ?? 0) === (was[n.step!] ?? 0)) n.acc = change[n.step!];
  const key = { ...was }; for (const [l, a] of Object.entries(change)) if (a) key[l] = a; else delete key[l]; return toText({ ...p, key });
}
