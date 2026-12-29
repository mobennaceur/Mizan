/* Where the music breathes. Phrases are found from the score alone, on whole bars: a rest, a long note, a double bar or a repeat closes one,
   the same opening bar again starts one, a tie or a curve over the bar line speaks against it, and most phrases last two or four bars. */
import { type Measure, type Piece, TPQ, barTicksOf } from './score.ts';

export interface Phrase { from: number; to: number }
/** What a phrase of so many bars costs: around four short bars, or around two long ones such as 10/8. */
const SHORT = [9, 1.3, 0.35, 0.45, 0, 0.35, 0.4, 0.8, 0.5], LONG = [9, 0.4, 0, 0.35, 0.15, 0.8, 0.7];

/** How strongly the music closes after bar i. */
function closes(M: Measure[], i: number, med: number, open: boolean, again: number, part: boolean): number {
  const m = M[i], next = M[i + 1]; let s = 0, rest = 0, k = m.notes.length - 1; if (m.re || m.dbl || m.fin || next.rs || part) s += 1.5; while (k >= 0 && m.notes[k].kind === 'r') rest += m.notes[k--].ticks;
  if (rest >= TPQ) s += 0.9; else if (rest >= TPQ / 2) s += 0.45; else if (k >= 0) { const d = m.notes[k].ticks; if (d >= TPQ && d >= 2 * med) s += d >= 3 * med ? 0.7 : 0.5; if (m.notes[k].tie) s -= 1.2; }
  if (next.notes[0]?.kind === 'r' && next.notes[0].ticks >= TPQ / 2 && next.notes[0].ticks < barTicksOf(next.meter)) s += 0.3; if (open) s -= 0.6; return s + (again >= 4 ? 0.4 : again >= 2 ? 0.1 : 0);
}
export function phrases(p: Piece): Phrase[] {
  const M = p.measures, n = M.length; if (!n) return []; const D = M.flatMap((m) => m.notes.filter((x) => x.kind === 'n').map((x) => x.ticks)).sort((a, b) => a - b), med = D[D.length >> 1] || TPQ, cost = barTicksOf(p.meter) >= 240 ? LONG : SHORT;
  const look = M.map((m) => m.notes.map((x) => (x.kind === 'r' ? 'r' : x.step! + x.oct + (x.acc ?? 0)) + ':' + x.ticks).join(' ')), seen = new Map<string, number>(); let open = false; const W: number[] = [], ends = new Set((p.hasForm ? p.formSegs : []).map(([, b]) => b));
  for (let i = 0; i < n - 1; i++) { M[i].notes.forEach((x) => { if (x.slur === 'a' || x.slur === 'az') open = true; else if (x.slur === 'z') open = false; }); if (!seen.has(look[i])) seen.set(look[i], i); const j = seen.get(look[i + 1]); W.push(closes(M, i, med, open, j === undefined ? 0 : i + 1 - j, ends.has(i))); }
  // a short first bar is an upbeat: it belongs to the bars after it and does not count among them
  const up = n > 1 && M[0].ticks < barTicksOf(M[0].meter) - 1 ? 1 : 0, best = [0, ...new Array(n).fill(-Infinity)], from = new Array(n + 1).fill(0);
  for (let e = 1; e <= n; e++) for (let l = 1; l <= Math.min(e, cost.length - 1 + (e - (cost.length - 1) <= up ? up : 0)); l++) { const s = e - l, bars = s === 0 ? l - up : l, v = best[s] - (bars < 1 ? 3 : cost[bars] ?? 9) - 0.3 + (e < n ? Math.min(1.8, W[e - 1]) : 0); if (v > best[e]) { best[e] = v; from[e] = s; } }
  const out: Phrase[] = []; for (let e = n; e > 0; e = from[e]) out.unshift({ from: from[e], to: e - 1 }); return out;
}
