/* The click, told by the shapes of notes. One table says how each shape is written, and the same table says when it clicks:
   what is drawn under the score is what is heard. Pure: no sound and no drawing here. */
import { type Meter, TPQ, barTicksOf } from './score.ts';

/** One note or rest of a figure: when it begins and how long it lasts, in ticks, and how it is written. */
export interface Fig { at: number; len: number; den: number; dots?: number; rest?: boolean; tup?: boolean }
export type ShapeId = 'w' | 'hd' | 'h' | 'qd' | 'q' | 'e' | 's' | 't' | 'e3' | 're' | 'ess' | 'sse' | 'ses' | 'ds' | 'sd' | 'x1' | 'x2' | 'x3' | 'qe' | 'eq' | 'sic';
interface Shape { ar: string; /** the notes of one beat, or the one long note */ fig: string; /** long: one note over a beat or more; even: fills any beat; mix: made for one length of beat */ kind: 'long' | 'even' | 'mix' }
/** r is a rest, a full stop makes the note half as long again, brackets make three in the time of two. */
export const SHAPES: Record<ShapeId, Shape> = {
  w: { ar: 'روند', fig: '1', kind: 'long' }, hd: { ar: 'بلانش منقوطة', fig: '2.', kind: 'long' }, h: { ar: 'بلانش', fig: '2', kind: 'long' }, qd: { ar: 'نوار منقوطة', fig: '4.', kind: 'long' }, q: { ar: 'نوار', fig: '4', kind: 'long' },
  e: { ar: 'كروش', fig: '8', kind: 'even' }, s: { ar: 'دوبل كروش', fig: '16', kind: 'even' }, t: { ar: 'تريبل كروش', fig: '32', kind: 'even' },
  e3: { ar: 'ثلاثية', fig: '(8 8 8)', kind: 'mix' }, re: { ar: 'عكس النبضة', fig: 'r8 8', kind: 'mix' }, ess: { ar: 'كروش ثم دوبلان', fig: '8 16 16', kind: 'mix' }, sse: { ar: 'دوبلان ثم كروش', fig: '16 16 8', kind: 'mix' }, ses: { ar: 'كروش بين دوبلين', fig: '16 8 16', kind: 'mix' },
  ds: { ar: 'كروش منقوطة ثم دوبل', fig: '8. 16', kind: 'mix' }, sd: { ar: 'دوبل ثم كروش منقوطة', fig: '16 8.', kind: 'mix' }, x1: { ar: 'ثلاثية بلا الأولى', fig: '(r8 8 8)', kind: 'mix' }, x2: { ar: 'ثلاثية بلا الثانية', fig: '(8 r8 8)', kind: 'mix' }, x3: { ar: 'ثلاثية بلا الثالثة', fig: '(8 8 r8)', kind: 'mix' },
  qe: { ar: 'نوار ثم كروش', fig: '4 8', kind: 'mix' }, eq: { ar: 'كروش ثم نوار', fig: '8 4', kind: 'mix' }, sic: { ar: 'منقوطة، دوبل، كروش', fig: '8. 16 8', kind: 'mix' },
};
/** The notes of a written figure, one after the other. */
export function figsOf(fig: string): Fig[] {
  const out: Fig[] = []; let at = 0, tup = false;
  for (const w of fig.split(' ')) { const m = /^(\(?)(r?)(\d+)(\.?)(\)?)$/.exec(w); if (!m) continue; if (m[1]) tup = true; const den = +m[3], len = ((TPQ * 4) / den) * (m[4] ? 1.5 : 1) * (tup ? 2 / 3 : 1); out.push({ at, len, den, ...(m[4] ? { dots: 1 } : {}), ...(m[2] ? { rest: true } : {}), ...(tup ? { tup: true } : {}) }); at += len; if (m[5]) tup = false; } return out;
}
const FIGS = Object.fromEntries(Object.entries(SHAPES).map(([k, s]) => [k, figsOf(s.fig)])) as Record<ShapeId, Fig[]>, LEN = Object.fromEntries(Object.entries(FIGS).map(([k, f]) => [k, f.reduce((s, n) => s + n.len, 0)])) as Record<ShapeId, number>;

const ternary = (m: Meter) => m[1] >= 8 && m[0] % 3 === 0 && m[0] > 3;
/** The beats of a bar, in ticks. Eighths are gathered in threes and twos: 10/8 is 3+2+2+3, as the samai is counted. limp: a 9/8 that goes 2+2+2+3, as the aqsaq does. */
export function groupsOf(m: Meter, limp = false): number[] {
  const u = (TPQ * 4) / m[1], n = m[0]; if (m[1] < 8) return Array(n).fill(u); if (limp && n === 9) return [2, 2, 2, 3].map((x) => x * u); if (ternary(m)) return Array(n / 3).fill(3 * u);
  const own: Record<number, number[]> = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [2, 3], 7: [3, 2, 2], 8: [3, 3, 2], 10: [3, 2, 2, 3] }, g = own[n] || (() => { const three = n % 3 === 0 ? n / 3 : n % 3 === 1 ? (n - 4) / 3 : (n - 2) / 3; return [...Array(three).fill(3), ...Array((n - 3 * three) / 2).fill(2)]; })(); return g.map((x) => x * u);
}
/** What is counted aloud: the beat, or every eighth when the beats are of two lengths. */
export const unitOf = (m: Meter, limp = false): number => (ternary(m) && !(limp && m[0] === 9) ? 3 : 1) * ((TPQ * 4) / m[1]);
/** Whether a shape goes into this meter without a remainder. A long note may also last several whole bars. */
export function fits(m: Meter, id: ShapeId, limp = false): boolean {
  const s = SHAPES[id], bar = barTicksOf(m), G = groupsOf(m, limp), L = LEN[id]; if (s.kind !== 'long') return G.every((g) => g % L === 0); const three = ternary(m) && !(limp && m[0] === 9);
  if (id === 'qd') return three || bar === L; if (id === 'hd') return bar % L === 0 && (three || m[0] % 3 === 0); if (three && L > TPQ) return false; return bar % L === 0 || (L % bar === 0 && L / bar <= 4);
}
/** The shapes offered for a meter: the plain notes from the longest to the shortest, then the mixed ones. */
export function shapesFor(m: Meter, limp = false): { main: ShapeId[]; more: ShapeId[] } { const L = (Object.keys(SHAPES) as ShapeId[]).filter((id) => fits(m, id, limp)); return { main: L.filter((id) => SHAPES[id].kind !== 'mix'), more: L.filter((id) => SHAPES[id].kind === 'mix') }; }
/** The note that is one count of this meter. */
export const plainShape = (m: Meter, limp = false): ShapeId => { const u = unitOf(m, limp), id = (['w', 'hd', 'h', 'qd', 'q', 'e', 's', 't'] as ShapeId[]).find((k) => LEN[k] === u); return id || 'q'; };
/** The shape in use: the one that was chosen when it goes with this meter, else a number of parts as older versions kept it, else the plain count. */
export function shapeOf(m: Meter, id?: string | null, parts?: number | null, limp = false): ShapeId {
  if (id && id in SHAPES && fits(m, id as ShapeId, limp)) return id as ShapeId; const base = plainShape(m, limp), n = Math.round(parts || 1); if (n <= 1) return base; const u = unitOf(m, limp), by = (k: ShapeId) => (fits(m, k, limp) ? k : base);
  if (u % 72 === 0) return by(n === 4 ? 's' : 'e'); if (n === 3) return by('e3'); const want = u / n, k = (['h', 'q', 'e', 's', 't'] as ShapeId[]).find((x) => LEN[x] === want); return k ? by(k) : base;
}
/** The notes of one beat of a given length. */
export function beatFigs(id: ShapeId, beat: number): Fig[] { const F = FIGS[id], L = LEN[id], n = Math.max(1, Math.round(beat / L)); return SHAPES[id].kind === 'long' ? F : Array.from({ length: n }, (_, i) => F.map((f) => ({ ...f, at: f.at + i * L }))).flat(); }
/** The figures of a bar, beat by beat. A note longer than the bar makes the pattern last several bars: span says how long it is. */
export function barFigs(m: Meter, id: ShapeId, limp = false): { span: number; groups: Fig[][] } {
  const bar = barTicksOf(m), G = groupsOf(m, limp), L = LEN[id]; if (SHAPES[id].kind === 'long') { const span = Math.max(bar, L); return { span, groups: Array.from({ length: Math.max(1, Math.floor(span / L + 1e-6)) }, (_, i) => [{ ...FIGS[id][0], at: i * L }]) }; }
  let at = 0; return { span: bar, groups: G.map((g) => { const o = at; at += g; return beatFigs(id, g).map((f) => ({ ...f, at: f.at + o })); }) };
}
export interface Click { at: number; /** 2 the first of the bar, 1 a beat, 0 between the beats */ lvl: 0 | 1 | 2 }
export interface Clicks { span: number; list: Click[] }
const memo = new Map<string, Clicks>();
/** When a shape clicks inside its bar, and how strongly. */
export function clicksOf(m: Meter, id: ShapeId, limp = false): Clicks {
  const key = m.join('/') + id + limp, had = memo.get(key); if (had) return had; const { span, groups } = barFigs(m, id, limp), G = groupsOf(m, limp), starts = new Set<number>(); let t = 0; for (const g of G) { starts.add(t); t += g; } const long = SHAPES[id].kind === 'long', bar = t;
  const list = groups.flatMap((g) => { const first = g.find((f) => !f.rest); return g.filter((f) => !f.rest).map((f) => ({ at: f.at, lvl: (f.at === 0 ? 2 : long || starts.has(f.at % bar) || (g[0].rest && f === first) ? 1 : 0) as 0 | 1 | 2 })); });
  const out = { span, list }; memo.set(key, out); return out;
}
/** How many clicks, in words: counted in quarter notes, as the shapes are taught. */
export function sayShape(m: Meter, id: ShapeId, limp = false): string {
  const L = LEN[id], G = groupsOf(m, limp), n = (k: number) => (k === 1 ? 'نقرة' : k === 2 ? 'نقرتان' : k + ' نقرات'); if (SHAPES[id].kind === 'long') return 'نقرة كل ' + (id === 'qd' ? 'نوار منقوطة' : L === TPQ ? 'نوار' : L === 2 * TPQ ? 'نوارين' : L / TPQ + ' نوار');
  if (G.some((g) => g !== G[0])) return id === 'e' ? 'نقرة كل كروش' : n(24 / L) + ' في كل كروش'; return n(beatFigs(id, G[0]).filter((f) => !f.rest).length) + ' في كل ' + (G[0] === 72 ? 'نوار منقوطة' : G[0] === 96 ? 'بلانش' : 'نوار');
}
/** The part of a full bar that a short first bar leaves out: a melody that begins before the bar falls on the last beats of the count. */
export const pickup = (mi: number, len: number, m: Meter): number => (mi === 0 && len > 0 && len < barTicksOf(m) - 1 ? barTicksOf(m) - len : 0);
