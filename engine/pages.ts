/* Several pictures of one piece: the order they belong in, and the lines that stand on two of them. A long sheet is shown in pieces on a phone,
   and the second picture then begins with lines that the first one has already. Read as they come, those bars would be played twice. */
import { NH, NS, TOP } from './readnet.ts';
import { type Bent, topAt } from './stafffind.ts';
/** A staff as it looks: its ink laid straight, in cells of a fifth of a space; the corner over the clef, where the number of the bar is printed, in finer ones; and how far the paper goes over and under the highest line, in spaces. */
export interface Face { w: number; d: Uint8Array; corner: Uint8Array; up: number; low: number; /** where it begins on its picture, and its space, in dots */ x0: number; s: number }
const C = 2, R = NH / C, V = NS / C, CW = 6 * NS, C0 = NS / 2, CH = (TOP - 1) * NS - C0;
export function faceOf(I: Float32Array, W: number, pg: { gray: Uint8Array; w: number; h: number }, st: Bent): Face {
  const w = Math.floor(W / C), a = new Float32Array(w * R), d = new Uint8Array(w * R), byte = (v: number) => Math.min(255, Math.round(170 * v)); for (let y = 0; y < R; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) s += I[(y * C + j) * W + x * C + i]; a[y * w + x] = s / (C * C); }
  for (let y = 0; y < R; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = Math.max(0, y - 1); j <= Math.min(R - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) s += a[j * w + i]; d[y * w + x] = byte(s / 9); }
  const corner = new Uint8Array(CW * CH); for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) corner[y * CW + x] = byte(I[(C0 + y) * W + x] || 0);
  // the paper ends where the brightest part of the rows suddenly is lighter or darker, and stays so: at a bar of the browser; or at the edge of the picture. One row alone may be dark with beams
  const { gray, h } = pg, xs = Array.from({ length: 48 }, (_, i) => Math.round(st.x0 + ((i + 0.5) * (st.x1 - st.x0)) / 48)), row = (v: number) => { const L: number[] = []; for (const x of xs) { const [y, s] = topAt(st, x), Y = Math.round(y + v * s); if (Y < 0 || Y >= h) return -1; L.push(gray[Y * pg.w + x]); } return L.sort((p, q) => p - q)[43]; }, inside = Math.max(row(0.5), row(1.5), row(2.5), row(3.5));
  const go = (V: number[]) => { const G = V.map(row); let g = inside, v = V[0]; for (let k = 0; k < V.length; k++) { const n = G[k] - g, z = (G[k + 1] ?? G[k]) - g; if (G[k] < 0 || (Math.abs(n) > 5 && (G[k + 1] === -1 || (Math.abs(z) > 5 && z > 0 === n > 0)))) break; if (Math.abs(n) <= 5) g = G[k]; v = V[k]; } return v; }, far = (a: number, b: number) => Array.from({ length: Math.round(4 * Math.abs(b - a)) + 1 }, (_, i) => a + (i / 4) * Math.sign(b - a));
  return { w, d, corner, up: go([1.5, 0.5, ...far(-0.5, -TOP)]), low: go([2.5, 3.5, ...far(4.5, NH / NS - TOP)]), x0: st.x0, s: st.s };
}
/** How much of the ink of two staffs is different, 0 to 1, in the rows that both pictures show. The best of a few small shifts counts. slide: spaces by which the second may lie higher or lower, where an edge of the picture hides some of its lines and others were taken for them. */
export function apart(a: Face, b: Face, slide = 0): number {
  const one = Math.abs(a.s / b.s - 1) < 0.03, d0 = one && slide ? Math.round(((a.x0 - b.x0) / a.s) * V) : 0; if (!d0 && Math.abs(a.w - b.w) > 0.02 * Math.max(a.w, b.w)) return 1; const from = Math.max(2, 2 - d0), w = Math.min(a.w, b.w - d0); if (w - from < 0.6 * Math.max(a.w, b.w)) return 1; let m = 1; // pictures of one size show a line at the same place across the page, also where the edge hid its beginning
  for (let z = -slide; z <= slide; z++) { const y0 = Math.max(1, Math.ceil((TOP + Math.max(a.up, b.up - z)) * V)), y1 = Math.min(R - 1, Math.floor((TOP + Math.min(a.low, b.low - z)) * V)); if (y1 - y0 < 5 * V) continue; for (let dy = z * V - 1; dy <= z * V + 1; dy++) for (let dx = -2; dx <= 2; dx++) { if (y0 + dy < 0 || y1 + dy > R) continue; let s = 0, t = 1; for (let y = y0; y < y1; y++) for (let x = from; x < w - 2; x++) { const p = a.d[y * a.w + x], q = b.d[(y + dy) * b.w + x + d0 + dx]; s += Math.abs(p - q); t += p + q; } m = Math.min(m, s / t); } } return m;
}
/** Ink between two heights. */
const inkIn = (f: Face, a: number, b: number) => { let s = 0; for (let y = Math.max(0, Math.round((TOP + a) * V)); y < Math.min(R, Math.round((TOP + b) * V)); y++) for (let x = 0; x < f.w; x++) s += f.d[y * f.w + x]; return s; };
/** The same for the corner where the number of the bar stands. Null when one of the pictures does not show it. */
export function corners(a: Face, b: Face): number | null {
  if (Math.max(a.up, b.up) > -3.4) return null; const top = Math.max(2, Math.ceil((TOP + Math.max(a.up, b.up)) * NS) - C0); let m = 1;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { let s = 0, t = 0; for (let y = top; y < CH - 2; y++) for (let x = 2; x < CW - 2; x++) { const p = a.corner[y * CW + x], q = b.corner[(y + dy) * CW + x + dx]; s += Math.abs(p - q); t += p + q; } m = Math.min(m, t < 9000 ? 0 : s / t); } return m;
}
/* Measured: the same line on two screenshots differs by 0.17 at most, two lines of one sheet by 0.39 at least; the number of a bar by 0.14 at most, against 0.73 in the middle. */
export const LINE = 0.27, NUMBER = 0.17;
const under = (f: Face) => f.low < 5.2, over = (f: Face) => f.up > -1.2;
/** Whether two staffs are one line of the sheet. Lines with the same notes are told apart by the number of their first bar. 'edge': an edge of a picture hides some of its lines, and one of the two lies wrong. */
export function same(a: Face, b: Face): boolean | 'edge' { return apart(a, b) < LINE ? (corners(a, b) ?? 0) < NUMBER : (under(a) || over(b)) && apart(a, b, 3) < LINE && 'edge'; }
export interface Join { /** the pictures in the order of the music */ order: number[]; /** the same line on two pictures: the one that is read, and the other */ twins: [string, string][]; /** lines that are not read: another picture shows them better, or an edge leaves too little of them. Picture and place */ drop: Set<string> }
/** Puts the pictures in order and names the lines that stand on two of them. first: whether a picture opens with the figures of a meter, as the beginning of a piece does. */
export function joinPages(F: Face[][], first: boolean[]): Join {
  const n = F.length, drop = new Set<string>(), twins: [string, string][] = [], K = F.map(() => new Array<number>(n).fill(0)), how: Record<string, { a: number; b: number; m: (boolean | 'edge')[] }> = {};
  const known = new Map<string, boolean | 'edge'>(), alike = (i: number, x: number, j: number, y: number) => { const k = [i, x, j, y].join(); let v = known.get(k); if (v === undefined) known.set(k, (v = same(F[i][x], F[j][y]))); return v; };
  // lines at an edge that cannot be told from each other: up to two at the end of one picture and at the head of the next
  const tail = (f: Face[]) => { let k = 0; while (k < 2 && k < f.length - 1 && under(f[f.length - 1 - k])) k++; return k; }, head = (f: Face[]) => { let k = 0; while (k < 2 && k < f.length - 1 && over(f[k])) k++; return k; };
  const fit = (i: number, j: number) => { const A = F[i], B = F[j], x = A.length, y = B.length, T = tail(A), H = head(B); for (let c = 0; c <= T + H; c++) for (let a = Math.max(0, c - H); a <= Math.min(T, c); a++) { const b = c - a; for (let k = Math.min(x - a, y - b); k > 0; k--) { const m: (boolean | 'edge')[] = []; for (let q = 0; q < k; q++) { const r = alike(i, x - a - k + q, j, b + q); if (!r) break; m.push(r); } if (m.length === k) { K[i][j] = k; how[i + '>' + j] = { a, b, m }; return; } } } };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && F[i].length && F[j].length) fit(i, j);
  // each picture is followed by the one that shares most with it; where nothing is shared, by the one that was chosen after it
  const next = new Map<number, number>(), taken = new Set<number>(), E = K.flatMap((r, i) => r.flatMap((k, j) => (k && (K[j][i] < k || (K[j][i] === k && i < j)) ? [{ i, j, k }] : []))).sort((a, b) => b.k - a.k || a.i - b.i);
  const ends = (i: number) => { let k = i, g = 0; while (next.has(k) && g++ < n) k = next.get(k)!; return k; }; for (const { i, j } of E) if (!next.has(i) && !taken.has(j) && ends(j) !== i) { next.set(i, j); taken.add(j); }
  let heads = F.map((_, i) => i).filter((i) => !taken.has(i)); const open = heads.filter((i) => first[i]); if (open.length === 1 && heads[0] !== open[0]) heads = [open[0], ...heads.filter((i) => i !== open[0])];
  const order: number[] = []; for (const q of heads) for (let i: number | undefined = q; i !== undefined; i = next.get(i)) {
    order.push(i); const j = next.get(i); if (j === undefined) continue; const k = K[i][j], { a, b, m } = how[i + '>' + j], x = F[i].length, y = F[j].length, out = (p: number, z: number) => drop.add(p + ':' + z); for (let z = 1; z <= a; z++) out(i, x - z); for (let z = 0; z < b; z++) out(j, z);
    // of the two the one is read that shows more: ink that the other one hides
    m.forEach((r, z) => { const A = F[i][x - a - k + z], B = F[j][b + z], mine = inkIn(A, A.up, B.up) + inkIn(A, B.low, A.low), its = inkIn(B, B.up, A.up) + inkIn(B, A.low, B.low); if (!drop.has(i + ':' + (x - a - k + z)) && (r === 'edge' ? under(A) && !(over(B) && A.low - A.up > B.low - B.up) : its > 1.15 * mine + 400)) { out(i, x - a - k + z); if (r === true) twins.push([j + ':' + (b + z), i + ':' + (x - a - k + z)]); } else { out(j, b + z); if (r === true) twins.push([i + ':' + (x - a - k + z), j + ':' + (b + z)]); } });
  }
  // where nothing is shared: an edge that goes through the five lines leaves nothing that can be read. When it does so at the end of one picture and at the head of the next, the two are halves of one line, and the better half is read
  order.forEach((i, q) => { const j = order[q + 1]; if (j === undefined || next.get(i) === j) return; const f = F[i], g = F[j], bad = (v: Face[], k: number) => v.length > 1 && (k ? v[k].low < 4 : v[k].up > 0), a = f.length - 1, A = a > 0 && bad(f, a), B = bad(g, 0); if (A && B) drop.add(inkIn(f[a], f[a].up, f[a].low) >= inkIn(g[0], g[0].up, g[0].low) ? j + ':0' : i + ':' + a); else if (A) drop.add(i + ':' + a); else if (B) drop.add(j + ':0'); });
  return { order, drop, twins };
}
