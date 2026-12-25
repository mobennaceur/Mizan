/* The order of playing, worked out again from the repeat signs and the words that stand in the bars. */
import type { Measure, Piece } from './score.ts';
import { type Flow, playOrder } from './import/build.ts';

/** The words of return as they are written over the bars. */
export const RETURNS = ['Fine', 'D.C.', 'D.C. al Fine', 'D.C. al Coda', 'D.S.', 'D.S. al Fine', 'D.S. al Coda', 'Segno', 'To Coda', 'Coda'];
/** What the words and the numbers of the endings ask for, bar by bar. A first ending goes on to its repeat sign, a second one is known by its first bar. */
export function flowOf(ms: Measure[]): Flow[] {
  const F: Flow[] = ms.map((m) => { const f: Flow = {}; for (const a of m.annot) { if (/^D\.?\s*C/i.test(a)) f.dc = true; else if (/^D\.?\s*S/i.test(a)) f.ds = true; else if (/^fine$/i.test(a)) f.fine = true; else if (/^to coda$/i.test(a)) f.toCoda = true; else if (/^coda$/i.test(a)) f.coda = true; else if (/^segno$/i.test(a)) f.segno = true; } return f; });
  const no = (i: number) => +(ms[i]?.annot.map((a) => /^(\d)\.$/.exec(a)?.[1]).find(Boolean) || 0); ms.forEach((_, i) => { const n = no(i); if (!n) return; let j = i; while (n === 1 && j + 1 < ms.length && !ms[j].re && !no(j + 1) && j - i < 8) j++; for (let k = i; k <= (ms[j].re ? j : i); k++) F[k].ending = [n]; }); return F;
}
/** Gives the piece the order its signs ask for. */
export function reform(p: Piece): void { const s = playOrder(p.measures, flowOf(p.measures)); p.hasForm = !!s; if (s) p.formSegs = s; }
