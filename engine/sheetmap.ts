/* Finds the written notes on the picture of a score, so that the playing cursor and the marks of a take can be laid on the original sheet.
   Classic image steps: local threshold, levelling, staff lines, note heads, then an order-keeping match with the notes already read.
   When too few heads agree with the reading, it says so and the picture is not used for marks. */
import { CLEFS, type Piece, STEP_IDX } from './score.ts';

export interface SheetNote { mi: number; ni: number; x: number; y: number; sys: number; sure: boolean }
export interface SheetSystem { x0: number; x1: number; top: number; bottom: number; s: number }
export interface SheetMap { w: number; h: number; notes: SheetNote[]; systems: SheetSystem[]; ratio: number; ok: boolean; heads: number; shear: number; bars?: number[][]; /** where the rests stand, when the reading of the picture says so */ rests?: { mi: number; ni: number; x: number; sys: number }[] }
interface Head { x: number; y: number; sys: number; p: number; open: boolean }

export function binarize(g: Uint8Array | Uint8ClampedArray, w: number, h: number): Uint8Array {
  const I = new Float64Array((w + 1) * (h + 1)), r = Math.max(8, Math.round(w / 45)), b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1), m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); b[y * w + x] = g[y * w + x] < m * 0.86 - 4 ? 1 : 0; }
  return b;
}
/** Slope of the staff lines, from the sharpest horizontal projection. */
export function findShear(b: Uint8Array, w: number, h: number): number {
  const xs: number[] = [], ys: number[] = []; for (let y = 0; y < h; y++) { let run = 0; for (let x = 0; x <= w; x++) { if (x < w && b[y * w + x]) run++; else { if (run > w * 0.02) for (let q = x - run; q < x; q += 5) { xs.push(q - w / 2); ys.push(y); } run = 0; } } }
  if (xs.length < 50) return 0; let best = 0, bs = -1, s0 = 0; const H = new Float64Array(h * 2 + 2);
  for (let k = -32; k <= 32; k++) { const t = k * 0.002; H.fill(0); for (let i = 0; i < xs.length; i++) H[Math.round((ys[i] + t * xs[i]) * 1) + (h >> 1)]++; let s = 0; for (const v of H) s += v * v; if (k === 0) s0 = s; if (s > bs) { bs = s; best = t; } }
  return bs > s0 * 1.04 ? best : 0;
}
export function level(b: Uint8Array, w: number, h: number, t: number): Uint8Array { if (!t) return b; const o = new Uint8Array(w * h); for (let x = 0; x < w; x++) { const d = Math.round(t * (x - w / 2)); for (let y = 0; y < h; y++) { const q = y - d; if (q >= 0 && q < h) o[y * w + x] = b[q * w + x]; } } return o; }

export interface Staff { ys: number[]; x0: number; x1: number; s: number; t: number }
/** `not` leaves out what looks like a staff but is not one, such as five of the six lines of a tablature. */
export function staves(b: Uint8Array, w: number, h: number, not: (s: Staff) => boolean = () => false): Staff[] {
  const P = new Float64Array(h), L = new Int32Array(h).fill(w), R = new Int32Array(h), minRun = Math.max(24, Math.round(w * 0.025));
  for (let y = 0; y < h; y++) { let run = 0, gap = 0; for (let x = 0; x <= w; x++) { const on = x < w && b[y * w + x]; if (on) { run += 1 + gap; gap = 0; } else if (run && gap < 2 && x < w) gap++; else { if (run >= minRun) { P[y] += run; if (x - gap - run < L[y]) L[y] = x - gap - run; if (x - gap > R[y]) R[y] = x - gap; } run = 0; gap = 0; } } }
  const top = Math.max(...P); if (top < w * 0.2) return []; const lines: { y: number; t: number; p: number; l: number; r: number }[] = [];
  for (let y = 0; y < h; y++) { if (P[y] < Math.max(w * 0.16, top * 0.28)) continue; let y1 = y, pk = 0; while (y1 < h && P[y1] >= Math.max(w * 0.12, top * 0.2)) pk = Math.max(pk, P[y1++]); // a beam may touch the line: only the fullest rows are the line itself
    let sw = 0, sy = 0, t = 0, l = w, r = 0; for (let q = y; q < y1; q++) if (P[q] >= 0.8 * pk) { sw += P[q]; sy += P[q] * q; t++; l = Math.min(l, L[q]); r = Math.max(r, R[q]); } if (t <= Math.max(6, h * 0.008)) lines.push({ y: sy / sw, t, p: sw, l, r }); y = y1; }
  const out: Staff[] = []; let i = 0;
  while (i + 4 < lines.length) {
    let found: Staff | null = null; const near = (y: number) => { let v = 0; for (let q = Math.max(0, Math.round(y) - 2); q <= Math.min(h - 1, Math.round(y) + 2); q++) v = Math.max(v, P[q]); return v; };
    for (let j = i + 1; j < Math.min(lines.length, i + 4) && !found; j++) { // the first gap sets the spacing, the others must repeat it; one line may be hidden
      const s = lines[j].y - lines[i].y; if (s < 4 || s > h * 0.05) continue; const ys: number[] = [lines[i].y, lines[j].y], got = [lines[i], lines[j]]; let miss = -1;
      for (let k = 2; k < 5; k++) { const g = (ys[k - 1] - ys[0]) / (k - 1), e = ys[k - 1] + g, q = lines.find((l) => l.y > ys[k - 1] + 0.5 * g && Math.abs(l.y - e) <= Math.max(1.7, s * 0.09)); if (q) { ys.push(q.y); got.push(q); } else if (miss < 0) { miss = k; ys.push(e); } else { miss = 9; break; } }
      if (miss === 9) continue; const sp = (ys[4] - ys[0]) / 4; if (miss === 4 && near(ys[0] - sp) > near(ys[4]) * 1.1) { ys.pop(); ys.unshift(ys[0] - sp); }
      const ls = got.map((q) => q.l).sort((a, c) => a - c), rs = got.map((q) => q.r).sort((a, c) => a - c), m = got.length >> 1; if (rs[m] - ls[m] > w * 0.15) found = { ys, x0: ls[m], x1: rs[m], s: sp, t: Math.max(1, Math.round(got.reduce((a, q) => a + q.t, 0) / got.length)) };
    }
    if (found) { if (!not(found)) out.push(found); const lim = found.ys[4] + found.s * 0.5; while (i < lines.length && lines[i].y <= lim) i++; } else i++;
  }
  if (out.length > 1) { const m = out.map((q) => q.s).sort((a, c) => a - c)[out.length >> 1]; return out.filter((q) => Math.abs(q.s / m - 1) < 0.25); }
  return out;
}

function headsOf(src: Uint8Array, w: number, h: number, st: Staff, k: number, lo: number, hi: number): Head[] {
  const { s, t } = st, x0 = Math.max(0, Math.floor(st.x0)), x1 = Math.min(w, Math.ceil(st.x1) + 2), y0 = Math.max(0, Math.floor(lo)), y1 = Math.min(h, Math.ceil(hi)), W = x1 - x0, H = y1 - y0; if (W < 20 || H < 10) return [];
  const a = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = src[(y + y0) * w + x + x0];
  // small holes are filled: open heads become blobs, and are remembered as open. Once with the staff lines, which close the
  // outline of a head that touches them, and once without them
  const lab = new Int32Array(W * H), hole = new Uint8Array(W * H), q: number[] = []; let id = 0;
  const fill = (lines: boolean) => { lab.fill(0); id = 0;
  for (let i = 0; i < W * H; i++) { if (a[i] || lab[i]) continue; id++; q.length = 0; q.push(i); lab[i] = id; let mx = 0, mn = W, my = 0, ny = H, edge = false, c = 0; for (let z = 0; z < q.length; z++) { const p = q[z], x = p % W, y = (p / W) | 0; c++; if (x > mx) mx = x; if (x < mn) mn = x; if (y > my) my = y; if (y < ny) ny = y; if (!x || !y || x === W - 1 || y === H - 1) edge = true; if (x > 0 && !a[p - 1] && !lab[p - 1]) { lab[p - 1] = id; q.push(p - 1); } if (x < W - 1 && !a[p + 1] && !lab[p + 1]) { lab[p + 1] = id; q.push(p + 1); } if (y > 0 && !a[p - W] && !lab[p - W]) { lab[p - W] = id; q.push(p - W); } if (y < H - 1 && !a[p + W] && !lab[p + W]) { lab[p + W] = id; q.push(p + W); } }
    const bw = mx - mn + 1, bh = my - ny + 1; if (!edge && c >= Math.max(2, 0.05 * s * s) && bw <= 1.35 * s && bh <= 1.0 * s && (!lines || (bh <= 0.82 * s && bw >= 0.6 * s && c >= 0.09 * s * s && c <= 0.8 * bw * bh))) for (const p of q) hole[p] = 1; }
  for (let i = 0; i < W * H; i++) if (hole[i]) a[i] = 1; };
  fill(true);
  // staff lines go, whatever crosses them stays
  const maxRun = Math.max(t + 1, Math.round(s * 0.3));
  for (const ly of st.ys) { const c = Math.round(ly) - y0; for (let x = 0; x < W; x++) { let p = -1; for (let d = 0; d <= Math.max(1, t); d++) { if (c + d < H && c + d >= 0 && a[(c + d) * W + x]) { p = c + d; break; } if (c - d >= 0 && c - d < H && a[(c - d) * W + x]) { p = c - d; break; } } if (p < 0) continue; let u = p, v = p; while (u > 0 && a[(u - 1) * W + x]) u--; while (v < H - 1 && a[(v + 1) * W + x]) v++; if (v - u + 1 <= maxRun) for (let y = u; y <= v; y++) a[y * W + x] = 0; } }
  fill(false);
  // a head is as tall as a space and a little wider; stems are thin, beams are flat
  const V = new Int16Array(W * H), Hr = new Int16Array(W * H);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; ) { if (!a[y * W + x]) { y++; continue; } let e = y; while (e < H && a[e * W + x]) e++; for (let z = y; z < e; z++) V[z * W + x] = e - y; y = e; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; ) { if (!a[y * W + x]) { x++; continue; } let e = x; while (e < W && a[y * W + e]) e++; for (let z = x; z < e; z++) Hr[y * W + z] = e - x; x = e; }
  const m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) if (V[i] >= 0.62 * s && V[i] <= 1.65 * s && Hr[i] >= 0.8 * s && Hr[i] <= 2.3 * s) m[i] = 1;
  const seen = new Uint8Array(W * H), out: Head[] = [];
  for (let i = 0; i < W * H; i++) {
    if (!m[i] || seen[i]) continue; q.length = 0; q.push(i); seen[i] = 1; let sx = 0, sy = 0, c = 0, op = 0, mx = 0, mn = W, my = 0, ny = H; for (let z = 0; z < q.length; z++) { const p = q[z], x = p % W, y = (p / W) | 0; sx += x; sy += y; c++; op += hole[p]; mx = Math.max(mx, x); mn = Math.min(mn, x); my = Math.max(my, y); ny = Math.min(ny, y); for (const d of [-1, 1, -W, W]) { const n = p + d; if (n >= 0 && n < W * H && m[n] && !seen[n] && Math.abs((n % W) - x) <= 1) { seen[n] = 1; q.push(n); } } }
    const bw = mx - mn + 1, bh = my - ny + 1; if (c < 0.16 * s * s || bw > 2 * s || bh > 1.7 * s || bw < 0.4 * s) continue; const x = sx / c + x0, y = (ny + my) / 2 * 0.5 + (sy / c) * 0.5 + y0; out.push({ x, y, sys: k, p: (st.ys[4] - y) / (s / 2), open: op > 0.12 * c });
  }
  return out;
}

/** Bar lines of a staff: thin strokes that go from the top line to the bottom line and stop there. */
function barLines(b: Uint8Array, w: number, h: number, st: Staff, heads: Head[]): number[] {
  const out: number[] = [], top = st.ys[0], bot = st.ys[4], s = st.s; let run: number[] = [];
  const flush = () => { if (run.length && run.length <= Math.max(3, 0.75 * s)) { const x = (run[0] + run[run.length - 1]) / 2; if (!heads.some((q) => Math.abs(q.x - x) < 0.95 * s && q.y > top - s && q.y < bot + s)) { if (!out.length || x - out[out.length - 1] > 1.6 * s) out.push(x); } } run = []; };
  for (let x = Math.floor(st.x0); x <= Math.min(w - 1, st.x1 + 3); x++) {
    let u = Math.round((top + bot) / 2), v = u; if (!b[u * w + x]) { flush(); continue; } while (u > 0 && b[(u - 1) * w + x]) u--; while (v < h - 1 && b[(v + 1) * w + x]) v++;
    if (Math.abs(u - top) <= 0.3 * s + 1 && Math.abs(v - bot) <= 0.3 * s + 1) run.push(x); else flush();
  }
  flush(); return out;
}

/** gray: one byte per pixel. The piece must be the reading of this very picture (all pages before it given by firstMeasure). */
export function mapSheet(gray: Uint8Array | Uint8ClampedArray, w: number, h: number, piece: Piece, from = 0, to = piece.measures.length - 1): SheetMap {
  const raw = binarize(gray, w, h), shear = findShear(raw, w, h), b = level(raw, w, h, shear), st = staves(b, w, h), none: SheetMap = { w, h, notes: [], systems: [], ratio: 0, ok: false, heads: 0, shear }; if (!st.length) return none;
  const heads: Head[] = []; st.forEach((q, k) => { const up = k ? (st[k - 1].ys[4] + q.ys[0]) / 2 : q.ys[0] - 6 * q.s, dn = st[k + 1] ? (q.ys[4] + st[k + 1].ys[0]) / 2 : q.ys[4] + 6 * q.s; heads.push(...headsOf(b, w, h, q, k, Math.max(up, q.ys[0] - 5 * q.s), Math.min(dn, q.ys[4] + 5 * q.s))); });
  // clef, key signature and meter are not notes, nor is the text above the staff
  const ps = piece.measures.slice(from, to + 1).flatMap((m) => m.notes).filter((n) => n.kind === 'n').map((n) => STEP_IDX[n.step!] + 7 * n.oct! - CLEFS[piece.clef]), pLo = Math.min(...ps) - 1.3, pHi = Math.max(...ps) + 1.3;
  const keyN = Object.keys(piece.key || {}).length, head = (k: number) => st[k].x0 + (3.1 + 0.95 * keyN + (k === 0 ? 1.8 : 0)) * st[k].s;
  for (let k = heads.length - 1; k >= 0; k--) if (heads[k].x < head(heads[k].sys) || heads[k].p < pLo || heads[k].p > pHi) heads.splice(k, 1);
  heads.sort((x, y) => x.sys - y.sys || x.x - y.x);
  const E: { mi: number; ni: number; p: number; open: boolean; tick: number }[] = []; let tick = 0; for (let mi = from; mi <= to; mi++) { let t = tick; piece.measures[mi].notes.forEach((n, ni) => { if (n.kind === 'n') E.push({ mi, ni, p: STEP_IDX[n.step!] + 7 * n.oct! - CLEFS[piece.clef], open: n.den <= 2, tick: t }); t += n.ticks; }); tick = t; }
  const N = E.length, M = heads.length; if (!N || !M) return { ...none, heads: M };
  const bars = st.map((q, k) => barLines(b, w, h, q, heads.filter((x) => x.sys === k))), inBar = heads.map((q) => bars[q.sys].filter((x) => x < q.x).length);
  // three states: head found, written note without a head, head without a written note. Bar lines must fall where the reading has them,
  // and notes go missing by whole bars (repeat signs), not from the middle of one.
  const Z = M + 1, S = [0, 1, 2].map(() => new Float32Array((N + 1) * Z).fill(-1e6)), P = [0, 1, 2].map(() => new Uint8Array((N + 1) * Z)), G1 = -0.42, OPEN = 0.75, G2 = -0.12; S[0][0] = 0;
  const pair = (i: number, j: number) => { if (i < 1 || j < 1) return 0; const de = E[i].mi - E[i - 1].mi; if (heads[j].sys !== heads[j - 1].sys) return de >= 1 ? 0.25 : -0.6; const d = Math.abs(inBar[j] - inBar[j - 1] - de); return d === 0 ? 0.3 : -0.7 * Math.min(2, d); };
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const c = i * Z + j, mid = i > 1 && E[i - 1].mi === E[i - 2].mi ? 0.45 : 0;
    if (i && j) { const e = E[i - 1], q = heads[j - 1], d = Math.abs(q.p - e.p), m = (d < 0.6 ? 1.25 - d * 0.5 : d < 1.4 ? -0.35 : -2) + (q.open === e.open ? 0.15 : -0.35), o = c - Z - 1, v = [S[0][o] + (o ? pair(i - 1, j - 1) : 0), S[1][o] - mid + (mid || j < 2 ? 0 : 0.28), S[2][o]], k = v[0] >= v[1] && v[0] >= v[2] ? 0 : v[1] >= v[2] ? 1 : 2; S[0][c] = v[k] + m; P[0][c] = k; }
    if (i) { const o = c - Z, v = [S[0][o] - mid - OPEN, S[1][o], S[2][o] - mid - OPEN], k = v[0] >= v[1] && v[0] >= v[2] ? 0 : v[1] >= v[2] ? 1 : 2; S[1][c] = v[k] + G1 - 0.2 * (1 - i / N) - (E[i - 1].mi === from ? 0.35 : 0); P[1][c] = k; } // between equal passages the first one is the printed one
    if (j) { const o = c - 1, v = [S[0][o], S[1][o], S[2][o]], k = v[0] >= v[1] && v[0] >= v[2] ? 0 : v[1] >= v[2] ? 1 : 2; S[2][c] = v[k] + G2; P[2][c] = k; }
  }
  const pick = new Int32Array(N).fill(-1); let good = 0, i = N, j = M, z = [0, 1, 2].sort((x, y) => S[y][N * Z + M] - S[x][N * Z + M])[0];
  while (i > 0 || j > 0) { const p = P[z][i * Z + j]; if (z === 0) { if (i < 1 || j < 1) break; const d = Math.abs(heads[j - 1].p - E[i - 1].p); if (d < 1.4) { pick[i - 1] = j - 1; if (d < 0.6) good++; } i--; j--; } else if (z === 1) i--; else j--; z = p; }
  // one lone match inside a bar that is otherwise absent, next to an absent bar, is a mark of the repeat sign and not a note
  const inMi = new Map<number, number[]>(); E.forEach((e, n) => { const a = inMi.get(e.mi); if (a) a.push(n); else inMi.set(e.mi, [n]); }); const hit = (mi: number) => (inMi.get(mi) || []).filter((n) => pick[n] >= 0).length;
  for (const [mi, a] of inMi) if (a.length > 1 && hit(mi) && hit(mi) <= a.length / 2 && ((inMi.has(mi - 1) && !hit(mi - 1)) || (inMi.has(mi + 1) && !hit(mi + 1)))) a.forEach((n) => { if (pick[n] >= 0 && Math.abs(heads[pick[n]].p - E[n].p) < 0.6) good--; pick[n] = -1; });
  const back = (x: number, y: number) => y - shear * (x - w / 2), notes: SheetNote[] = E.map((e, n) => (pick[n] >= 0 ? { mi: e.mi, ni: e.ni, x: heads[pick[n]].x, y: heads[pick[n]].y, sys: heads[pick[n]].sys, sure: true } : { mi: e.mi, ni: e.ni, x: -1, y: -1, sys: -1, sure: false }));
  // notes without a head of their own (repeat signs, worn print) are spread between their neighbours
  for (let n = 0; n < N; n++) {
    if (notes[n].sure) continue; let a = n - 1, c = n + 1; while (a >= 0 && !notes[a].sure) a--; while (c < N && !notes[c].sure) c++; const A = a >= 0 ? notes[a] : null, C = c < N ? notes[c] : null;
    const k = A ? A.sys : C ? C.sys : 0, q = st[k], near = C && C.sys === k, xa = A ? A.x : head(k), xc = near ? C!.x : q.x1, ta = A ? E[a].tick : E[0].tick - 24, tc = C ? E[c].tick : tick, f = tc > ta ? (E[n].tick - ta) / (tc - ta) : 0.5;
    notes[n].x = xa + (xc - xa) * Math.max(0.03, Math.min(0.97, f)); notes[n].y = q.ys[4] - (E[n].p * q.s) / 2; notes[n].sys = k;
  }
  notes.forEach((n) => { n.y = Math.round(back(n.x, n.y) * 10) / 10; n.x = Math.round(n.x * 10) / 10; }); const ratio = good / N;
  return { w, h, notes, systems: st.map((q) => ({ x0: q.x0, x1: q.x1, top: q.ys[0], bottom: q.ys[4], s: q.s })), ratio, ok: ratio >= 0.6, heads: M, shear, bars };
}

/** The part of the picture that holds one bar, with a little of what stands around it. at is a place that must be seen as well, in parts of the width and the height. */
export function barBox(map: SheetMap, mi: number, at?: [number, number] | null, half: [number, number] = [0, 0]): { x0: number; y0: number; x1: number; y1: number; s: number } | null {
  const all: { mi: number; x: number; y?: number; sys: number }[] = [...map.notes, ...(map.rests || [])], own = all.filter((q) => q.mi === mi), a = at ? [at[0] * map.w, at[1] * map.h] : null, near = all.slice().sort((p, q) => Math.abs(p.mi - mi) - Math.abs(q.mi - mi))[0], far = (k: number) => { const S = map.systems[k]; return a ? Math.max(0, S.top - a[1], a[1] - S.bottom) : 0; };
  const k = own[0]?.sys ?? (a && map.systems.length ? map.systems.map((_, i) => i).reduce((x, y) => (far(y) < far(x) ? y : x)) : near?.sys), S = k == null ? null : map.systems[k]; if (!S) return null; const s = S.s, row = all.filter((q) => q.sys === k), before = Math.max(-1, ...row.filter((q) => q.mi < mi).map((q) => q.x)), after = Math.min(Infinity, ...row.filter((q) => q.mi > mi).map((q) => q.x)), xs = [...own.map((q) => q.x), ...(a ? [a[0]] : [])], lo = xs.length ? Math.min(...xs) : before >= 0 ? before + 3 * s : S.x0 + 6 * s, hi = xs.length ? Math.max(...xs) : isFinite(after) ? after - 3 * s : S.x1 - 2 * s;
  let x0 = before >= 0 ? Math.max((before + lo) / 2 - 1.4 * s, lo - 9 * s) : lo - S.x0 < 15 * s ? S.x0 - 0.6 * s : lo - 6 * s, x1 = isFinite(after) ? Math.min((hi + after) / 2 + 1.4 * s, hi + 9 * s) : Math.min(S.x1 + 0.8 * s, hi + 9 * s); const thin = 13 * s - (x1 - x0); if (thin > 0) { x0 -= thin / 2; x1 += thin / 2; }
  const lean = -(map.shear || 0) * ((x0 + x1) / 2 - map.w / 2), ys = [...own.flatMap((q) => (q.y == null ? [] : [q.y])), ...(a ? [a[1] - half[1] * map.h, a[1] + half[1] * map.h] : [])]; if (a && half[0]) { x0 = Math.min(x0, a[0] - half[0] * map.w - 1.5 * s); x1 = Math.max(x1, a[0] + half[0] * map.w + 1.5 * s); } return { x0: Math.max(0, x0), x1: Math.min(map.w, x1), y0: Math.max(0, Math.min(S.top + lean - 3 * s, ...ys.map((y) => y - 2 * s))), y1: Math.min(map.h, Math.max(S.bottom + lean + 3 * s, ...ys.map((y) => y + 2 * s))), s };
}
