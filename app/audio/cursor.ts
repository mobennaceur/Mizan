import { type Performance, barHolding } from '../../engine/score.ts';
import type { Cur } from '../ui/views.tsx';
/** Finds the note sounding at a tick. */
export function noteAt(p: Performance, k: number): { mi: number; ni: number; i: number } | null { const E = p.events; if (!E.length || k < 0) return null; let a = 0, b = E.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (E[m].tick <= k + 0.5) a = m; else b = m - 1; } const e = E[a]; if (e.tick > k + 0.5) return null; let q = { mi: e.mi, ni: e.ni, i: a }; return q; }
/** Bar (in playing order) that holds a tick. */
export const barAt = (p: Performance, k: number): number => barHolding(p, k).i;
/** The green line at a tick. Before the first note sounds it stands where the music begins. */
export function curAt(p: Performance, k: number, hush = false): Cur | null { if (!p.events.length) return null; const n = noteAt(p, k), mi = p.order[barAt(p, Math.max(0, k))] ?? 0, look = '' as const; if (!n) return { mi, ni: 0, k, hush, look }; const e = p.events[n.i], x = p.events[n.i + 1], end = x ? x.tick : p.totalTicks; return { mi: n.mi, ni: n.ni, to: x ? { mi: x.mi, ni: x.ni } : null, f: Math.max(0, Math.min(1, (k - e.tick) / Math.max(1, end - e.tick))), k, hush, look }; }
/** The moment of the music between a note and the next one. */
export const tickOf = (p: Performance, i: number, f: number): number => { const e = p.events[i], x = p.events[i + 1]; return e ? e.tick + ((x ? x.tick : p.totalTicks) - e.tick) * Math.max(0, Math.min(1, f)) : 0; };
