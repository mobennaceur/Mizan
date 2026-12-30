/* The curves of a sheet, ties and slurs, looked for on the paper itself: a thin line that leaves one note, rises over the notes or sinks under them, and comes down at another.
   The first network says of every note whether a curve begins or ends there; which two belong together, and whether anything is drawn at all, is seen here.
   A curve is looked for as a valley of grey with paper on both sides, as deep as the lines of the staff are on the same picture: so it is found on a blurred photo too, where it is too faint to count as ink. */
import { type Bent, topAt } from './stafffind.ts';

/** The middle of a head on the page: dots along the page, and spaces down from the highest line. */
export interface End { x: number; v: number }
export interface Paper { gray: Uint8Array; w: number; h: number }
const RISE = [0.3, 0.5, 0.75, 1.1, 1.6, 2.3], ROUND = [2, 3.4];
/** Where a curve may leave the first head and reach the second: so far along the page from their middles, and so far over or under them. A tie begins beside its head, a slur over it, under it, or at the end of its stem. */
const ENDS: [number, number, number[]][] = [[0.85, 0.85, [0.2, 0.45, 0.8]], [0.6, 0.6, [0.55, 0.85, 1.15, 1.6, 2.2, 3, 3.9]], [0.1, 0.1, [0.7, 1, 1.4, 1.9, 2.6, 3.4, 4.3]], [0.1, 0.6, [0.7, 1, 1.5, 2.2, 3.2, 4.3]], [0.6, 0.1, [0.7, 1, 1.5, 2.2, 3.2, 4.3]]];
/** The valley at a place: how deep it is below the paper on both sides, where its bottom lies, and how wide it is halfway up. s: the space between two lines of the staff. */
function valley({ gray, w, h }: Paper, X: number, y: number, reach: number, s: number): { d: number; at: number; wide: number } {
  if (X < 0 || X >= w || y < 1 || y >= h - 1) return { d: 0, at: y, wide: 0 }; let m = y, lo = 256; for (let q = Math.max(0, y - reach); q <= Math.min(h - 1, y + reach); q++) { const g = gray[q * w + X]; if (g < lo || (g === lo && Math.abs(q - y) < Math.abs(m - y))) { lo = g; m = q; } }
  let up = 0, down = 0; const a = Math.max(1, Math.round(0.18 * s)), b = Math.max(2, Math.round(0.46 * s)); for (let k = a; k <= b; k++) { if (m - k >= 0) up = Math.max(up, gray[(m - k) * w + X]); if (m + k < h) down = Math.max(down, gray[(m + k) * w + X]); } const d = Math.min(up, down) - lo, half = lo + d / 2; let p = m, q = m; while (p > 0 && m - p < s && gray[(p - 1) * w + X] < half) p--; while (q < h - 1 && q - m < s && gray[(q + 1) * w + X] < half) q++; return { d, at: (p + q) >> 1, wide: q - p + 1 };
}
/** How deep the lines of the staff are on this picture: what a thin line can be at most here. */
export function lineOf(P: Paper, st: Bent): number {
  const D: number[] = []; for (let k = 1; k < 80; k++) { const x = Math.round(st.x0 + ((st.x1 - st.x0) * k) / 80); if (x < 0 || x >= P.w) continue; const [y0, s] = topAt(st, x); for (let l = 0; l < 5; l++) { const v = valley(P, x, Math.round(y0 + l * s), 2, s); if (v.d > 8) D.push(v.d); } } D.sort((a, b) => a - b); return D.length ? D[Math.floor(0.6 * D.length)] : 60;
}
interface Way { p: number; n: number; x0: number; x1: number; v0: number; v1: number; rise: number; pw: number; sg: -1 | 1 }
/** How much of a curve between two heads is really there: 0 to 1, for the best of the ways it could run. deep: how deep the lines of the staff are (lineOf). */
export function arc(P: Paper, st: Bent, deep: number, a: End, z: End): { p: number; side: -1 | 1 } {
  const { gray, w, h } = P, s = st.s, L = (z.x - a.x) / s; if (L < 1.2) return { p: 0, side: -1 }; const N = Math.max(9, Math.min(40, Math.round(L * 3.6))), r = Math.max(1, Math.round(0.11 * s)), W: Way[] = [], least = 0.3 * deep;
  const dark = (X: number, y: number) => X >= 0 && X < w && y >= 0 && y < h && gray[Math.round(y) * w + X];
  /** what stands at a place: how wide a line is there, 0 where there is none, -1 what tells nothing: a line of the staff, or a stem that crosses */
  const at = (X: number, y: number, y0: number): number => { const v = (y - y0) / s, k = Math.round(v), near = k >= 0 && k <= 4 && Math.abs(v - k) < 0.3, q = valley(P, X, y, r, s); if (q.d >= least) return near && Math.abs(q.at - y0 - k * s) < 0.09 * s + 1 ? -1 : q.wide; if (near && Math.abs(v - k) * s < 0.12 * s + 1) return -1;
    // a stem that crosses: dark from well over the place to well under it
    const g = gray[q.at * w + X], e = Math.round(0.42 * s), beside = Math.max(X >= e ? gray[q.at * w + X - e] : 0, X + e < w ? gray[q.at * w + X + e] : 0); let stem = beside - g > 0.4 * deep; if (stem) for (const d of [-0.9, -0.5, 0.5, 0.9]) { const c = dark(X, q.at + d * s); if (c === false || c > g + 0.5 * deep) { stem = false; break; } } return stem ? -1 : 0; };
  for (const [da, dz, off] of ENDS) { const x0 = a.x + da * s, x1 = z.x - dz * s; if (x1 - x0 < 0.7 * s) continue; const X = Array.from({ length: N }, (_, i) => Math.round(x0 + ((i + 0.5) / N) * (x1 - x0))), Y0 = X.map((x) => topAt(st, x)[0]), memo = X.map(() => new Map<number, number>());
    for (const sg of [-1, 1] as const) for (const oa of off) for (const oz of off) { if (Math.abs(oa - oz) > (L < 3.6 ? 3.7 : 2)) continue; const v0 = a.v + sg * oa, v1 = z.v + sg * oz; let top: Way | null = null;
      for (const rise of RISE) { if (rise > 0.5 * L + 0.2 || rise < 0.05 * L) continue; for (const pw of ROUND) { let known = 0, on = 0; for (let i = 0; i < N; i++) { const t = (i + 0.5) / N, y = Math.round(Y0[i] + (v0 + t * (v1 - v0) + sg * rise * (1 - Math.abs(2 * t - 1) ** pw)) * s); let q = memo[i].get(y); if (q === undefined) memo[i].set(y, (q = at(X[i], y, Y0[i]))); if (q < 0) continue; known++; if (q) { /* where the curve is steep, a thin line is cut at a slant */ const m = 2 * t - 1, k = ((v1 - v0) - sg * rise * 2 * pw * Math.sign(m) * Math.abs(m) ** (pw - 1)) / ((x1 - x0) / s); if (q <= Math.max(3, 0.8 + 0.3 * s * Math.sqrt(1 + Math.min(1.2, k * k)))) on++; } if (known - on > 0.4 * N) break; }
          if (known < 0.45 * N) continue; const p = on / known; if (!top || p > top.p || (p === top.p && known > top.n)) top = { p, n: known, x0, x1, v0, v1, rise, pw, sg }; } }
      if (top && top.p > 0.5) W.push(top); } }
  // a curve ends at its two notes. One that runs on beyond them belongs to others, and only passes here
  const gap = Math.max(1, Math.round(0.1 * s)), follow = (q: Way, t: number, d: -1 | 1): number => { let x = Math.round(q.x0 + t * (q.x1 - q.x0)), y = Math.round(topAt(st, x)[0] + (q.v0 + t * (q.v1 - q.v0) + q.sg * q.rise * (1 - Math.abs(2 * t - 1) ** q.pw)) * s), lost = 0; const end = d > 0 ? z.x + 1.4 * s : a.x - 1.4 * s; for (; d > 0 ? x < end : x > end; x += d) { const y0 = topAt(st, x)[0], k = at(x, y, y0); if (k > 0 && k <= Math.max(3, 0.46 * s)) { lost = 0; y = valley(P, x, y, r, s).at; } else if (++lost > (k < 0 ? 0.35 * s : gap)) break; } return x - d * lost; };
  let best = 0, side: -1 | 1 = -1; for (const q of W.sort((x, y) => y.p - x.p || y.n - x.n).slice(0, 14)) { if (q.p <= best) break; const p = follow(q, 0.8, 1) > z.x + 1.05 * s || follow(q, 0.2, -1) < a.x - 1.05 * s ? 0.5 * q.p : q.p; if (p > best) { best = p; side = q.sg; } }
  return { p: best, side };
}
