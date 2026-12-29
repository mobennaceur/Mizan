/* Shared helpers of the importers: from timed notes to bars of the score model. */
import { TPQ, type Acc, type Mark, type Measure, type Meter, type Piece, type ScoreNote, type Step, barTicksOf, lengthOf, soundsAt } from '../score.ts';

export interface RawNote { tick: number; dur: number; step?: Step; acc?: Acc; oct?: number; rest?: boolean; tie?: boolean; pick?: 'd' | 'u' | null }
export interface ImportInfo { kind: 'musicxml' | 'midi' | 'abc' | 'text'; parts: { id: string; name: string; notes: number }[]; part: string; notes: string[] }
export interface ImportResult { piece: Piece; info: ImportInfo }

const VALUES: [number, number, number][] = [ // ticks, den, dots
  [288, 1, 1], [192, 1, 0], [168, 2, 2], [144, 2, 1], [96, 2, 0], [84, 4, 2], [72, 4, 1], [48, 4, 0], [36, 8, 1], [24, 8, 0], [18, 16, 1], [12, 16, 0], [9, 32, 1], [6, 32, 0], [3, 64, 0]];
const TRIP: Record<number, number> = { 64: 2, 32: 4, 16: 8, 8: 16, 4: 32 };
/** Written values that add up to a length. Lengths of the triplet grid come back marked. */
export function values(ticks: number): { ticks: number; den: number; dots: number; trip?: boolean }[] {
  if (TRIP[ticks]) return [{ ticks, den: TRIP[ticks], dots: 0, trip: true }];
  const out: { ticks: number; den: number; dots: number }[] = []; let left = ticks;
  const least = ticks % 3 === 0 && ticks % 2 ? 3 : 6; while (left >= least) { const v = VALUES.find((q) => q[0] <= left)!; out.push({ ticks: v[0], den: v[1], dots: v[2] }); left -= v[0]; }
  return out;
}
export const newMeasure = (meter: Meter): Measure => ({ notes: [], ticks: 0, rs: false, re: false, fin: false, dbl: false, annot: [], warn: null, meter });

let tupId = 1000;
/** Marks runs of triplet-length notes as groups that fill a plain length. */
export function groupTriplets(notes: (ScoreNote & { trip?: boolean })[]): void {
  let i = 0;
  while (i < notes.length) {
    if (!notes[i].trip) { i++; continue; }
    let sum = 0, j = i; const id = ++tupId;
    while (j < notes.length && notes[j].trip) { sum += notes[j].ticks; j++; if ([16, 24, 48, 96, 192].includes(sum) && (sum !== 16 || notes[i].ticks < 16)) break; }
    for (let k = i; k < j; k++) { notes[k].tup = { id, pos: k - i }; delete notes[k].trip; }
    i = j;
  }
}

/** Marks on one note that are drawn together: a line and a dot, an accent and a dot, an accent and a line. */
export const withMark = (a: Mark | undefined, b: Mark | undefined): Mark | undefined => { if (!a || !b || a === b) return b || a; const s = [a, b].sort().join(); return ({ 'st,te': 'ts', 'ac,st': 'as', 'ac,te': 'at' } as Record<string, Mark>)[s] || (a === 'fe' ? a : b); };
/** Groups of any number: notes that carry their ratio (tr: so many in the time of so many) are put together until the group is full; end closes one that the file closes itself. */
export function groupTuplets(notes: (ScoreNote & { tr?: [number, number]; end?: boolean })[]): void {
  const val = (n: ScoreNote) => (4 * TPQ) / n.den; let i = 0;
  while (i < notes.length) {
    const r = notes[i].tr; if (!r) { delete notes[i].end; i++; continue; } let j = i, sum = 0, least = Infinity, dots = false; const id = ++tupId;
    while (j < notes.length && notes[j].tr && notes[j].tr![0] === r[0] && notes[j].tr![1] === r[1]) { const n = notes[j++]; sum += lengthOf({ den: n.den, dots: n.dots }); least = Math.min(least, val(n)); dots ||= n.dots > 0; if (n.end || Math.abs(sum - r[0] * val(notes[i])) < 0.01 || (!dots && Math.abs(sum - r[0] * least) < 0.01)) break; }
    for (let k = i; k < j; k++) { notes[k].tup = { id, pos: k - i, ...(r[0] === 3 && r[1] === 2 ? {} : { n: r[0], m: r[1] }) }; delete notes[k].tr; delete notes[k].end; } i = j;
  }
}

/** Lays notes with absolute ticks into bars, adding rests and ties where a note crosses a bar line. */
export function toMeasures(raw: RawNote[], meters: { tick: number; meter: Meter }[], total: number): Measure[] {
  const ms: Measure[] = []; let t = 0, mi = 0;
  const notes = raw.filter((n) => n.dur >= 3).sort((a, b) => a.tick - b.tick);
  let k = 0; let carry: RawNote | null = null;
  while (t < total || carry || k < notes.length) {
    while (mi + 1 < meters.length && meters[mi + 1].tick <= t) mi++;
    const m = newMeasure(meters[mi].meter), bt = barTicksOf(m.meter), end = t + bt; let pos = t;
    if (ms.length && (ms[ms.length - 1].meter[0] !== m.meter[0] || ms[ms.length - 1].meter[1] !== m.meter[1])) m.meterChange = true;
    const put = (n: RawNote, ticks: number, tieOn: boolean) => {
      const v = values(ticks);
      v.forEach((q, i) => m.notes.push({ kind: n.rest ? 'r' : 'n', step: n.step, oct: n.oct, acc: n.acc ?? 0, ticks: q.ticks, den: q.den, dots: q.dots, tie: !n.rest && (i < v.length - 1 || tieOn), pick: i === 0 ? n.pick || null : null, tup: null, ...(q.trip ? { trip: true } : {}) } as any));
    };
    while (pos < end) {
      const n: RawNote | null = carry || (k < notes.length && notes[k].tick < end ? notes[k++] : null); carry = null;
      if (!n) { put({ tick: pos, dur: end - pos, rest: true }, end - pos, false); pos = end; break; }
      if (n.tick > pos) { put({ tick: pos, dur: 0, rest: true }, n.tick - pos, false); pos = n.tick; }
      const lim = Math.min(end, pos + n.dur), ticks = lim - pos, over = pos + n.dur - lim;
      put(n, ticks, over > 0 || !!n.tie); pos = lim;
      if (over > 0) carry = { ...n, tick: end, dur: over, pick: null };
    }
    groupTriplets(m.notes as any); m.ticks = m.notes.reduce((s, n) => s + n.ticks, 0); ms.push(m); t = end;
    if (ms.length > 2000) break;
  }
  while (ms.length > 1 && ms[ms.length - 1].notes.every((n) => n.kind === 'r')) ms.pop();
  if (ms.length) ms[ms.length - 1].fin = true;
  return ms;
}

export function makePiece(o: Partial<Piece> & { measures: Measure[] }): Piece {
  return { title: 'مقطوعة', maqam: '', key: {}, bpm: 80, form: [], formSegs: [], clef: 'G', transpose: soundsAt(o.clef), text: '', ...o, meter: o.meter || o.measures[0]?.meter || [4, 4] };
}
/** The oud reads an octave above its sound. Files written at sounding pitch are lifted so that both views agree. */
export function liftIfSounding(ms: Measure[]): boolean {
  const o = ms.flatMap((m) => m.notes).filter((n) => n.kind === 'n').map((n) => n.oct! * 7 + 'CDEFGAB'.indexOf(n.step!)).sort((a, b) => a - b);
  if (!o.length || o[o.length >> 1] >= 4 * 7 - 1) return false;
  ms.forEach((m) => m.notes.forEach((n) => { if (n.kind === 'n') { n.oct!++; n.grace?.forEach((g) => { g.oct++; }); } })); return true;
}

export { type Flow, playOrder, writeFlow } from '../order.ts';
export { TPQ };
