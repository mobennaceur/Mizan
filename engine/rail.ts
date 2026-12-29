/* The way of the green line over a page. Every written note and every rest is a stop, in the order in which it is played, at the tick at which it begins; the drawing or
   the picture says where each one stands. Between two stops of one line the green line glides; at the end of a line, or where the music goes back, it runs to the bar line
   and then stands on the next stop. Its place depends on nothing but the tick that is heard. */
import type { Performance, Piece } from './score.ts';
import type { SheetMap } from './sheetmap.ts';

export interface Stop { k: number; mi: number; ni: number }
/** Every written note and rest in playing order, with the tick at which it begins. */
export function stopsOf(piece: Pick<Piece, 'measures'>, p: Performance): Stop[] { const out: Stop[] = []; p.order.forEach((mi, b) => { let k = p.barTicks[b]; (piece.measures[mi]?.notes || []).forEach((n, ni) => { out.push({ k, mi, ni }); k += n.ticks; }); }); return out; }
/** What a page knows of its music. */
export interface Ground {
  /** the place of a note, or null when the page does not say (a rest on a picture) */ at: (mi: number, ni: number) => { x: number; sys: number } | null;
  /** the right end of a bar */ edge: (mi: number, sys: number) => number | null; /** where the music of a line begins */ left?: (sys: number) => number; /** whether a bar stands on this page */ has?: (mi: number) => boolean;
}
export interface Rail { n: number; k: Float64Array; x: Float64Array; /** where the line is when the next stop begins */ to: Float64Array; /** the line of the page, or -1 for a bar of another page */ sys: Int32Array; stops: Stop[]; end: number }
export function railOf(S: Stop[], end: number, g: Ground): Rail | null {
  const n = S.length, k = new Float64Array(n), x = new Float64Array(n), to = new Float64Array(n), sys = new Int32Array(n).fill(-1), away = S.map((s) => !!g.has && !g.has(s.mi)), know = S.map((s, i) => (away[i] ? null : g.at(s.mi, s.ni))), left = g.left || (() => 0); if (!n || !know.some(Boolean)) return null;
  // how wide a tick is on each line, for the rests that a picture does not place
  const pace = new Map<number, [number, number]>(); for (let i = 0; i + 1 < n; i++) { const a = know[i], b = know[i + 1]; if (a && b && a.sys === b.sys && b.x > a.x) { const q = pace.get(a.sys) || [0, 0]; q[0] += b.x - a.x; q[1] += S[i + 1].k - S[i].k; pace.set(a.sys, q); } } const per = (s: number) => { const q = pace.get(s); return q && q[1] ? q[0] / q[1] : 0; };
  S.forEach((s, i) => { k[i] = s.k; const a = know[i]; if (a) { x[i] = a.x; sys[i] = a.sys; } });
  for (let i = 0; i < n; i++) {
    if (know[i] || away[i]) continue; let j = i; while (j < n && !know[j] && !away[j]) j++; const a = i && !away[i - 1] ? i - 1 : -1, b = j < n && !away[j] ? j : -1, A = a >= 0, B = b >= 0, flat = A && B && sys[a] === sys[b] && x[b] > x[a];
    for (let q = i; q < j; q++) {
      if (flat) { sys[q] = sys[a]; x[q] = x[a] + ((x[b] - x[a]) * (S[q].k - S[a].k)) / Math.max(1, S[b].k - S[a].k); continue; } // between two notes of the line, by its length
      if (!A && !B) continue; const mine = B && (!A || S[q].mi === S[b].mi || S[q].mi !== S[a].mi); // else with the bar it is written in: before the next note, or after the last one
      if (mine) { sys[q] = sys[b]; x[q] = Math.max(left(sys[b]), x[b] - (S[b].k - S[q].k) * per(sys[b])); } else { sys[q] = sys[a]; const e = g.edge(S[q].mi, sys[a]); x[q] = Math.min(e == null ? Infinity : x[a] + (e - x[a]) * 0.92, x[a] + (S[q].k - S[a].k) * per(sys[a])); }
    } i = j - 1;
  }
  for (let i = 0; i < n; i++) { if (sys[i] < 0) continue; const j = i + 1; if (j < n && sys[j] === sys[i] && x[j] > x[i]) to[i] = x[j]; else { const e = g.edge(S[i].mi, sys[i]), len = (j < n ? k[j] : end) - k[i]; to[i] = Math.max(x[i], e == null ? x[i] + len * per(sys[i]) : e); } }
  return { n, k, x, to, sys, stops: S, end };
}
/** The stop that holds a tick. */
export function stopAt(r: { k: ArrayLike<number>; n: number }, k: number): number { let a = 0, b = r.n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (r.k[m] <= k + 1e-6) a = m; else b = m - 1; } return a; }
/** Where the line stands at a tick. Before the first note it waits on it. */
export function railAt(r: Rail, k: number): { x: number; sys: number; i: number } { const i = stopAt(r, k), next = i + 1 < r.n ? r.k[i + 1] : r.end, f = Math.max(0, Math.min(1, (k - r.k[i]) / Math.max(1, next - r.k[i]))); return { x: r.x[i] + (r.to[i] - r.x[i]) * f, sys: r.sys[i], i }; }
/** What a picture knows: the heads that were found on it, the rests of a newer reading, and the ends of its lines. A bar ends half way to the first note of the next one. */
export function groundOf(map: SheetMap): Ground {
  const at = new Map<string, { x: number; sys: number }>(), ext = new Map<number, { sys: number; a: number; b: number }>(); for (const n of [...map.notes, ...(map.rests || [])]) { at.set(n.mi + ':' + n.ni, { x: n.x, sys: n.sys }); const e = ext.get(n.mi); if (!e) ext.set(n.mi, { sys: n.sys, a: n.x, b: n.x }); else if (e.sys === n.sys) { e.a = Math.min(e.a, n.x); e.b = Math.max(e.b, n.x); } }
  const bars = [...ext.keys()], lo = Math.min(...bars), hi = Math.max(...bars); return { at: (mi, ni) => at.get(mi + ':' + ni) || null, has: (mi) => mi >= lo && mi <= hi, left: (s) => { const q = map.systems[s]; return q ? q.x0 + 6 * q.s : 0; },
    edge: (mi, s) => { const q = map.systems[s], me = ext.get(mi); for (let d = 1; d <= 3; d++) { const nx = ext.get(mi + d); if (!nx) continue; if (nx.sys === s && me && nx.a > me.b) return d === 1 ? (me.b + nx.a) / 2 : me.b + (nx.a - me.b) / (d + 1); break; } return q ? q.x1 : null; } };
}
