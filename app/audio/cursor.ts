import type { Performance } from '../../engine/score.ts';
/** Finds the note sounding at a tick. */
export function noteAt(p: Performance, k: number): { mi: number; ni: number; i: number } | null { const E = p.events; if (!E.length || k < 0) return null; let a = 0, b = E.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (E[m].tick <= k + 0.5) a = m; else b = m - 1; } const e = E[a]; if (e.tick > k + 0.5) return null; let q = { mi: e.mi, ni: e.ni, i: a }; return q; }
/** Bar (in playing order) that holds a tick. */
export function barAt(p: Performance, k: number): number { let a = 0; for (let i = 0; i < p.barTicks.length; i++) { a += p.barTicks[i]; if (k < a) return i; } return p.barTicks.length - 1; }
export const tickOfBar = (p: Performance, bar: number) => p.barTicks.slice(0, bar).reduce((x, y) => x + y, 0);
