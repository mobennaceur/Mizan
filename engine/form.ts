/* The order of playing, worked out again after a change of the repeat signs or of the words that stand in the bars. */
import { type Piece, parse } from './score.ts';
import { askOf, flowOf, lacks, passesOf, playOrder } from './order.ts';
export { RETURNS, flowOf } from './order.ts';

/** Gives the piece the order its signs ask for. */
export function reform(p: Piece): void { const s = playOrder(p.measures, flowOf(p.measures)); p.hasForm = !!s; if (s) p.formSegs = s; }
/** Signs of repeat and return that a newer look at the sheet found and the piece lacks. They are written into it at once, for without them it is played in another order than the sheet asks for. Null when there is nothing to add, when the piece itself says something else, and when what was found asks for a sign that is nowhere: then the player decides. */
export function addSigns(now: Piece, seen: Piece): string[] | null {
  if (now.measures.length !== seen.measures.length) return null; const own = (x: string) => !!passesOf(x) || Object.keys(askOf(x)).length > 0, back = (x: string) => { const f = askOf(x); return f.dc ? 'dc' : f.ds ? 'ds' : ''; }, dal = now.measures.some((m) => m.annot.some((x) => back(x) === 'ds')); let first = true;
  // an older reader knew the sign of return only as a place to arrive at: its second one is no word of the player
  const old = now.measures.map((m) => m.annot.filter((x) => { if (!own(x)) return false; if (!askOf(x).segno || dal) return true; const f = first; first = false; return f; })), add: string[] = [], M = structuredClone(now.measures);
  for (let i = 0; i < M.length; i++) { const a = old[i], b = seen.measures[i], B = b.annot.filter(own); if (a.some((x) => !B.includes(x) && !(back(x) && B.some((y) => back(y) === back(x)))) || (M[i].rs && !b.rs) || (M[i].re && !b.re)) return null; for (const x of B) if (!a.includes(x)) add.push(x); if (b.rs && !M[i].rs) add.push('|:'); if (b.re && !M[i].re) add.push(':|'); M[i].annot = [...M[i].annot.filter((x) => !own(x)), ...B]; M[i].rs = b.rs; M[i].re = b.re; }
  const asks = (ms: Piece['measures']) => lacks(ms).filter((l) => l.need !== 'Return' && l.need !== 'End').length; if (!add.length || asks(M) > asks(now.measures)) return null; now.measures = M; reform(now); return add;
}
/** The text of a piece as it is kept with an evaluation. Its order of playing is written out: a later version may read the signs otherwise, and still has to find every judged note where it was. */
export function withOrder(text: string): string { const p = parse(text).piece, line = 'form: ' + p.formSegs.map(([a, b]) => (a === b ? String(a + 1) : a + 1 + '-' + (b + 1))).join(' '), has = /^form:.*$/m.test(text); return !p.hasForm && !has ? text : has ? text.replace(/^form:.*$/m, line) : line + '\n' + text; }
