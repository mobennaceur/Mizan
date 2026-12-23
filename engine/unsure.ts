/* The places of a reading that are not sure: one sign or a whole bar, what else it may be, and how the player's answer is written into the piece.
   A reading never decides such a place in silence: it stays marked until the player has looked at it. */
import { type Acc, type Piece, type ScoreNote, type Step, ticksOf } from './score.ts';
import { reform } from './form.ts';

/** What to write over a note. gone takes it away; word is a word of return at the bar. */
export interface Fix { kind?: 'n' | 'r'; step?: Step; oct?: number; acc?: Acc; den?: number; dots?: number; trip?: boolean; gone?: boolean; link?: 'tie' | 'slur' | 'none'; /** a note that was left out: it comes in before this one */ add?: boolean; word?: string }
export interface Unsure {
  bar: number; why: string; /** which note or rest of the bar. Without it the doubt is about the bar */ ni?: number;
  kind?: 'note' | 'rest' | 'pitch' | 'acc' | 'len' | 'link' | 'word' | 'ink' | 'sum';
  /** other readings, the likelier first */ or?: Fix[];
  /** where the sign stands: the page, and its middle in parts of the width and the height of the picture */ at?: [number, number, number];
}
/** Writes an answer into the piece. Without an answer the reading stands as it is. */
export function mend(p: Piece, d: Unsure, f: Fix | null): void {
  const M = p.measures[d.bar]; if (!M || !f) return;
  if (f.word !== undefined) { M.annot = M.annot.filter((a) => a !== f.word); if (!f.gone) M.annot.push(f.word); reform(p); return; }
  const n = d.ni === undefined ? null : M.notes[d.ni]; if (f.add) { const { add, trip, ...q } = f, den = q.den || 8, dots = q.dots || 0; void add; void trip; M.notes.splice(Math.min(M.notes.length, d.ni ?? M.notes.length), 0, { kind: 'n', step: 'D', oct: 4, acc: 0, tie: false, pick: null, tup: null, ...q, den, dots, ticks: ticksOf(den, dots) } as ScoreNote); return; }
  if (!n) return; if (f.gone) { if (M.notes.length > 1) M.notes.splice(d.ni!, 1); else M.notes[0] = { kind: 'r', den: n.den, dots: n.dots, ticks: n.ticks } as ScoreNote; return; }
  if (f.link) { const nx = M.notes[d.ni! + 1] || p.measures[d.bar + 1]?.notes[0]; n.tie = f.link === 'tie'; if (f.link === 'slur') { n.slur = n.slur === 'z' ? 'az' : 'a'; if (nx && !nx.slur) nx.slur = 'z'; } else { if (n.slur === 'a') delete n.slur; if (nx?.slur === 'z') delete nx.slur; } return; }
  const { kind, step, oct, acc, den, dots } = f; if (kind) n.kind = kind; if (step) n.step = step; if (oct !== undefined) n.oct = oct; if (acc !== undefined) n.acc = acc; if (den) { n.den = den; n.dots = dots || 0; n.ticks = ticksOf(den, n.dots) * (n.tup ? 2 / 3 : 1); } if (n.kind === 'r') { delete n.step; delete n.oct; delete n.acc; n.tie = false; }
}
/** Notes and bars move when others are added or taken away, and the doubts move with them. A note that the player has written himself is not in doubt any more. */
export function follow(D: Unsure[], what: { bar: number; ni?: number; d: 0 | 1 | -1 }): Unsure[] {
  const { bar, ni, d } = what, out: Unsure[] = [];
  for (const q of D) { if (ni === undefined) { if (!d) { if (q.bar !== bar) out.push(q); } else if (d < 0 && q.bar === bar) continue; else out.push(q.bar >= bar && !(d < 0 && q.bar === bar) ? { ...q, bar: q.bar + d } : q); continue; }
    if (q.bar !== bar || q.ni === undefined) { out.push(q); continue; } if (d <= 0 && q.ni === ni) continue; out.push(d && q.ni >= ni ? { ...q, ni: q.ni + d } : q); }
  return out;
}
