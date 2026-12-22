/* Shared helpers of the importers: from timed notes to bars of the score model. */
import { TPQ, type Acc, type Measure, type Meter, type Piece, type ScoreNote, type Step, barTicksOf, pitchSettings } from '../score.ts';

export interface RawNote { tick: number; dur: number; step?: Step; acc?: Acc; oct?: number; rest?: boolean; tie?: boolean; pick?: 'd' | 'u' | null }
export interface ImportInfo { kind: 'musicxml' | 'midi' | 'abc' | 'text'; parts: { id: string; name: string; notes: number }[]; part: string; notes: string[] }
export interface ImportResult { piece: Piece; info: ImportInfo }

const VALUES: [number, number, number][] = [ // ticks, den, dots
  [288, 1, 1], [192, 1, 0], [168, 2, 2], [144, 2, 1], [96, 2, 0], [84, 4, 2], [72, 4, 1], [48, 4, 0], [36, 8, 1], [24, 8, 0], [18, 16, 1], [12, 16, 0], [6, 32, 0]];
const TRIP: Record<number, number> = { 64: 2, 32: 4, 16: 8, 8: 16, 4: 32 };
/** Written values that add up to a length. Lengths of the triplet grid come back marked. */
export function values(ticks: number): { ticks: number; den: number; dots: number; trip?: boolean }[] {
  if (TRIP[ticks]) return [{ ticks, den: TRIP[ticks], dots: 0, trip: true }];
  const out: { ticks: number; den: number; dots: number }[] = []; let left = ticks;
  while (left >= 6) { const v = VALUES.find((q) => q[0] <= left)!; out.push({ ticks: v[0], den: v[1], dots: v[2] }); left -= v[0]; }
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

/** Lays notes with absolute ticks into bars, adding rests and ties where a note crosses a bar line. */
export function toMeasures(raw: RawNote[], meters: { tick: number; meter: Meter }[], total: number): Measure[] {
  const ms: Measure[] = []; let t = 0, mi = 0;
  const notes = raw.filter((n) => n.dur >= 4).sort((a, b) => a.tick - b.tick);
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
  return { title: 'مقطوعة', maqam: '', key: {}, bpm: 80, form: [], formSegs: [], clef: 'G', transpose: pitchSettings.transpose, text: '', ...o, meter: o.meter || o.measures[0]?.meter || [4, 4] };
}
/** The oud reads an octave above its sound. Files written at sounding pitch are lifted so that both views agree. */
export function liftIfSounding(ms: Measure[]): boolean {
  const o = ms.flatMap((m) => m.notes).filter((n) => n.kind === 'n').map((n) => n.oct! * 7 + 'CDEFGAB'.indexOf(n.step!)).sort((a, b) => a - b);
  if (!o.length || o[o.length >> 1] >= 4 * 7 - 1) return false;
  ms.forEach((m) => m.notes.forEach((n) => { if (n.kind === 'n') { n.oct!++; n.grace?.forEach((g) => { g.oct++; }); } })); return true;
}

/** Playing order from repeats, first and second endings, D.C., D.S., Fine and Coda. Returns null when the plain repeat signs are enough. */
export interface Flow { ending?: number[]; dc?: boolean; ds?: boolean; segno?: boolean; coda?: boolean; toCoda?: boolean; fine?: boolean }
export function playOrder(ms: Measure[], flow: Flow[]): [number, number][] | null {
  if (!flow.some((f) => f && (f.ending || f.dc || f.ds))) return null;
  const order: number[] = []; let i = 0, start = 0, pass = 1, jumped = false, guard = 0;
  while (i < ms.length && guard++ < 5000) {
    const f = flow[i] || {}, m = ms[i];
    if (m.rs && i !== start) { start = i; pass = 1; }
    if (f.ending && !f.ending.includes(jumped ? Math.max(...ms.map((_, k) => Math.max(0, ...(flow[k]?.ending || [0])))) : pass)) { i++; continue; }
    order.push(i);
    if (jumped && f.fine) break;
    if (jumped && f.toCoda) { const c = flow.findIndex((x) => x && x.coda); if (c >= 0) { i = c; continue; } }
    if (m.re && !jumped) { const more = f.ending ? pass < Math.max(...flow.slice(start).flatMap((x) => (x && x.ending) || [0])) : pass < 2; if (more) { pass++; i = start; continue; } pass = 1; start = i + 1; i++; continue; }
    if ((f.dc || f.ds) && !jumped) { jumped = true; i = f.ds ? Math.max(0, flow.findIndex((x) => x && x.segno)) : 0; continue; }
    i++;
  }
  const segs: [number, number][] = [];
  order.forEach((q, k) => { if (k && q === order[k - 1] + 1) segs[segs.length - 1][1] = q; else segs.push([q, q]); });
  return segs;
}
export { TPQ };
