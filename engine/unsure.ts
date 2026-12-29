/* The places of a reading that are not sure: one sign or a whole bar, what else it may be, and how the player's answer is written into the piece.
   A reading never decides such a place in silence: it stays marked until the player has looked at it. */
import { type Acc, CLEFS, type Clef, type Meter, type Piece, type ScoreNote, type Step, keysOf, reclef, retick, setKey, ticksOf } from './score.ts';
import { reform } from './form.ts';
import type { SheetMap } from './sheetmap.ts';

/** What to write over a note. gone takes it away; word is a word of return at the bar. */
export interface Fix { kind?: 'n' | 'r'; step?: Step; oct?: number; acc?: Acc; den?: number; dots?: number; trip?: boolean; gone?: boolean; link?: 'tie' | 'slur' | 'none'; /** a note that was left out: it comes in before this one */ add?: boolean; /** only the highest of the heads on one stem */ alone?: boolean; /** another number for a group of notes, or none */ group?: [number, number] | null; word?: string; /** quarter notes in a minute, and the note the mark counts */ bpm?: number; beat?: [number, number]; /** the clef of the whole piece */ clef?: Clef; /** the meter, up to where the sheet changes it */ meter?: Meter; /** the key of the line that begins with this bar, and the last bar of that line */ key?: Record<string, Acc>; to?: number }
export interface Unsure {
  bar: number; why: string; /** which note or rest of the bar. Without it the doubt is about the bar */ ni?: number;
  kind?: 'note' | 'rest' | 'pitch' | 'acc' | 'len' | 'link' | 'word' | 'ink' | 'sum' | 'tempo' | 'clef' | 'meter' | 'key' | 'group'; /** what could be read of the tempo */ mark?: { n: number | null; den: number; dots: number };
  /** other readings, the likelier first */ or?: Fix[];
  /** where the sign stands: the page, and its middle in parts of the width and the height of the picture */ at?: [number, number, number]; /** half its width and its height, in the same parts, when it is wider than a note */ half?: [number, number];
}
/** Writes an answer into the piece. Without an answer the reading stands as it is. */
export function mend(p: Piece, d: Unsure, f: Fix | null): void {
  const M = p.measures[d.bar]; if (!M || !f) return;
  if (f.bpm) { p.bpm = f.bpm; if (f.beat && (f.beat[0] !== 4 || f.beat[1])) p.beat = f.beat; else delete p.beat; return; }
  if (f.clef) { reclef(p, f.clef); return; }
  if (f.meter) { p.meter = f.meter; for (const m of p.measures) { if (m.meterChange) break; m.meter = f.meter; } return; }
  if (f.key) { const after = p.measures[(f.to ?? 1e9) + 1], old = keysOf(p)[Math.max(0, d.bar - (d.bar ? 1 : 0))]; if (after && !after.key) after.key = old; setKey(p, d.bar, f.key); return; }
  if (f.word !== undefined) { M.annot = M.annot.filter((a) => a !== f.word); if (!f.gone) M.annot.push(f.word); reform(p); return; }
  const n = d.ni === undefined ? null : M.notes[d.ni]; if (f.add) { const { add, trip, ...q } = f, den = q.den || 8, dots = q.dots || 0; void add; void trip; M.notes.splice(Math.min(M.notes.length, d.ni ?? M.notes.length), 0, { kind: 'n', step: 'D', oct: 4, acc: 0, tie: false, pick: null, tup: null, ...q, den, dots, ticks: ticksOf(den, dots) } as ScoreNote); return; }
  if (!n) return; if (f.gone) { if (M.notes.length > 1) M.notes.splice(d.ni!, 1); else M.notes[0] = { kind: 'r', den: n.den, dots: n.dots, ticks: n.ticks } as ScoreNote; return; }
  if (f.alone) { delete n.chord; return; }
  if (f.group !== undefined) { const id = n.tup?.id; for (const x of M.notes) if (id !== undefined && x.tup?.id === id) x.tup = f.group ? { id, pos: x.tup.pos, n: f.group[0], m: f.group[1] } : null; retick(M.notes); return; }
  if (f.link) { const nx = M.notes[d.ni! + 1] || p.measures[d.bar + 1]?.notes[0]; n.tie = f.link === 'tie'; if (f.link === 'slur') { n.slur = n.slur === 'z' ? 'az' : 'a'; if (nx && !nx.slur) nx.slur = 'z'; } else { if (n.slur === 'a') delete n.slur; if (nx?.slur === 'z') delete nx.slur; } return; }
  const { kind, step, oct, acc, den, dots } = f; if (d.kind === 'acc' && acc !== undefined && n.kind === 'n') for (const x of M.notes.slice(d.ni! + 1)) { if (x.kind !== 'n' || x.step !== n.step || x.oct !== n.oct) continue; if (x.acc !== n.acc) break; x.acc = acc; } // a sign lasts to the end of the bar
  if (kind) n.kind = kind; if (step) n.step = step; if (oct !== undefined) n.oct = oct; if (acc !== undefined) n.acc = acc; if (den) { n.den = den; n.dots = dots || 0; retick(M.notes); } if (n.kind === 'r') { delete n.step; delete n.oct; delete n.acc; n.tie = false; }
}
/** Notes and bars move when others are added or taken away, and the doubts move with them. A note that the player has written himself is not in doubt any more. */
export function follow(D: Unsure[], what: { bar: number; ni?: number; d: 0 | 1 | -1 }): Unsure[] {
  const { bar, ni, d } = what, out: Unsure[] = [];
  for (const q of D) { if (ni === undefined) { if (!d) { if (q.bar !== bar) out.push(q); } else if (d < 0 && q.bar === bar) continue; else out.push(q.bar >= bar && !(d < 0 && q.bar === bar) ? { ...q, bar: q.bar + d } : q); continue; }
    if (q.bar !== bar || q.ni === undefined) { out.push(q); continue; } if (d <= 0 && q.ni === ni) continue; out.push(d && q.ni >= ni ? { ...q, ni: q.ni + d } : q); }
  return out;
}
/** Under another clef the notes that could stand in a doubtful place have other names. */
export function underClef(D: Unsure[], from: Clef, to: Clef): Unsure[] { const d = CLEFS[to] - CLEFS[from], LET = 'CDEFGAB'; return !d ? D : D.map((q) => (q.or?.some((f) => f.step) ? { ...q, or: q.or.map((f) => { if (!f.step) return f; const i = LET.indexOf(f.step) + 7 * f.oct! + d; return { ...f, step: LET[((i % 7) + 7) % 7] as Step, oct: Math.floor(i / 7) }; }) } : q)); }
/** The same for the places of the notes on the picture: a note that is taken away leaves its place, one that comes in takes the place where it was seen. */
export function movePlaces(map: SheetMap, bar: number, ni: number, d: 1 | -1, at?: [number, number]): SheetMap {
  const f = <T extends { mi: number; ni: number }>(L: T[]): T[] => L.filter((q) => !(d < 0 && q.mi === bar && q.ni === ni)).map((q) => (q.mi === bar && q.ni >= ni ? { ...q, ni: q.ni + d } : q)), notes = f(map.notes); if (d > 0 && at) { const x = at[0] * map.w, y = at[1] * map.h, sys = map.systems.map((_, i) => i).reduce((a, b) => { const far = (k: number) => Math.max(0, map.systems[k].top - y, y - map.systems[k].bottom); return far(b) < far(a) ? b : a; }, 0); notes.push({ mi: bar, ni, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, sys, sure: true }); notes.sort((a, b) => a.mi - b.mi || a.ni - b.ni); }
  return { ...map, notes, ...(map.rests ? { rests: f(map.rests) } : {}) };
}
/** A bar comes in before the bar at, or that bar is taken away: the pages count their bars again. */
export function moveBars<T extends { from: number; to: number; map: SheetMap }>(M: T[], at: number, d: number): T[] {
  const f = <Q extends { mi: number }>(L: Q[]): Q[] => L.filter((q) => !(d < 0 && q.mi === at)).map((q) => (q.mi >= at ? { ...q, mi: q.mi + d } : q)); return M.map((m) => ({ ...m, from: m.from > at || (d > 0 && m.from === at && at > 0 && M[0] !== m) ? m.from + d : m.from, to: m.to >= at || (d > 0 && m.to === at - 1) ? m.to + d : m.to, map: { ...m.map, notes: f(m.map.notes), ...(m.map.rests ? { rests: f(m.map.rests) } : {}) } }));
}
