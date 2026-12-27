/* The order of playing: repeat signs, endings, and the signs that send back (D.C., D.S. with its sign, Fine, Coda). One set of rules for every sheet, whether it was read from a picture, opened from a file or written by hand. */
import type { Measure } from './score.ts';

/** What stands on a bar for the order of playing. */
export interface Flow { /** the passes this ending belongs to */ ending?: number[]; dc?: boolean; ds?: boolean; /** where the return ends, when it says so */ al?: 'fine' | 'coda'; segno?: boolean; coda?: boolean; toCoda?: boolean; fine?: boolean; /** how often the part that closes here is played, when it is written: ×3 */ times?: number }
type Segs = [number, number][];
/** The words of return as they are written over the bars. */
export const RETURNS = ['Fine', 'D.C.', 'D.C. al Fine', 'D.C. al Coda', 'Segno', 'al Segno', 'D.S.', 'D.S. al Fine', 'D.S. al Coda', 'To Coda', 'Coda'];
/** The passes that the number of an ending names: «1.», «1.2.», «1-3.». Null for any other word. */
export function passesOf(a: string): number[] | null {
  const t = a.trim(); if (!/^\d(?:\s*[.,\-–]\s*\d)*\s*\.$/.test(t)) return null; const r = /^(\d)\s*[-–]\s*(\d)\s*\.$/.exec(t); if (r && +r[1] < +r[2]) return Array.from({ length: +r[2] - +r[1] + 1 }, (_, i) => +r[1] + i); return [...t.matchAll(/\d/g)].map((x) => +x[0]);
}
/** What one word over a bar asks for. */
export function askOf(word: string): Flow {
  const a = word.trim(), back = /^(?:d\.?\s*c\b|da\s+capo)/i.test(a) ? 'dc' : /^(?:d\.?\s*s\b|dal\s+segno)/i.test(a) ? 'ds' : null;
  if (back) return { [back]: true, ...(/\bfine\b/i.test(a) ? { al: 'fine' as const } : /\bcoda\b/i.test(a) ? { al: 'coda' as const } : {}) };
  if (/^(?:al|au|to)\s+(?:segno|signe)\b/i.test(a)) return { ds: true }; if (/^fine?\.?$/i.test(a)) return { fine: true }; if (/^(?:al|to)\s+coda\b/i.test(a)) return { toCoda: true }; if (/^coda\.?$/i.test(a)) return { coda: true }; if (/^segno\.?$/i.test(a)) return { segno: true };
  const x = /^(?:[x×]\s*(\d)|(\d)\s*[x×])$/i.exec(a); return x ? { times: +(x[1] || x[2]) } : {};
}
/** What the words and the numbers of the endings say, bar by bar. An ending that closes with a repeat goes on to it; the last one is known by its first bar. */
function saidOf(ms: Measure[]): Flow[] {
  const F: Flow[] = ms.map((m) => Object.assign({}, ...m.annot.map(askOf))), no = ms.map((m) => m.annot.map(passesOf).find(Boolean) || null);
  let was = 11; no.forEach((n, i) => { if (!n) return; const far = n[0] > 1 ? was + 1 : 12; let j = i; while (!ms[j].re && j + 1 < ms.length && !no[j + 1] && !ms[j + 1].rs && !ms[j].dbl && !ms[j].fin && j - i < far) j++; const to = ms[j].re ? j : i; for (let k = i; k <= to; k++) F[k].ending = n; was = to - i; }); return F;
}
/** The same, with the sign of return as older and Arabic prints use it: it stands twice and no D.S. is written anywhere. The second one sends back to the first.
 *  Over the beginning of a part it closes the bar before; over any other bar it closes that bar. */
export function flowOf(ms: Measure[]): Flow[] {
  const F = saidOf(ms), at = F.flatMap((f, i) => (f.segno ? [i] : [])); if (at.length < 2 || F.some((f) => f.ds)) return F;
  at.slice(1).forEach((i) => { delete F[i].segno; const j = i < ms.length - 1 && i > at[0] + 1 && (ms[i - 1].re || ms[i - 1].dbl || ms[i - 1].fin) ? i - 1 : i; F[j].ds = true; }); return F;
}
/** Writes the signs that a file brings without words over their bars, so that they are seen on the page and stay when the piece is changed. */
export function writeFlow(ms: Measure[], flow: Flow[]): void {
  ms.forEach((m, i) => {
    const f = flow[i] || {}, has = Object.assign({}, ...m.annot.map(askOf)) as Flow, put = (w: string) => m.annot.push(w); if (f.ending && String(flow[i - 1]?.ending || '') !== String(f.ending) && !m.annot.some(passesOf)) put(f.ending.join('.') + '.');
    if (f.segno && !has.segno) put('Segno'); if (f.coda && !has.coda) put('Coda'); if (f.toCoda && !has.toCoda) put('To Coda'); if (f.fine && !has.fine) put('Fine'); const al = f.al ? ' al ' + (f.al === 'fine' ? 'Fine' : 'Coda') : ''; if (f.dc && !has.dc) put('D.C.' + al); if (f.ds && !has.ds) put('D.S.' + al); if ((f.times || 0) > 2 && !has.times) put('×' + f.times);
  });
}
/** The coda stands behind the bar that sends back al Coda, on nearly every sheet: there it is looked for when its sign is not to be seen. -1: nothing stands there. */
const codaAt = (flow: Flow[], n: number): number => { const k = flow.findIndex((f) => f && f.al === 'coda'); return k >= 0 && k + 1 < n ? k + 1 : -1; };
export interface Lack { /** the bar of the word that asks */ bar: number; need: 'Fine' | 'Segno' | 'To Coda' | 'Coda' | /** what sends back, where only the place to go to or the end is written */ 'Return' | /** the end of a repeat that was opened */ 'End'; /** the bar that is taken for it until the player says otherwise */ took?: number }
/** What a word of return needs and the page does not show: the bar of the word, and the sign that is missing. */
export function lacks(ms: Measure[]): Lack[] {
  const F = flowOf(ms), has = (k: keyof Flow) => F.some((f) => f[k]), out: Lack[] = [], put = (bar: number, need: Lack['need'], took = -1) => { if (bar >= 0 && !out.some((q) => q.need === need)) out.push({ bar, need, ...(took >= 0 ? { took } : {}) }); };
  if (!has('segno')) put(F.findIndex((f) => f.ds), 'Segno'); if (!has('fine')) put(F.findIndex((f) => f.al === 'fine'), 'Fine'); if (!has('toCoda')) put(F.findIndex((f) => f.al === 'coda'), 'To Coda'); if (!has('coda')) put(F.some((f) => f.al === 'coda') ? F.findIndex((f) => f.al === 'coda') : F.findIndex((f) => f.toCoda), 'Coda', has('toCoda') ? codaAt(F, ms.length) : -1); if (!has('dc') && !has('ds')) { const end = F.findIndex((f) => f.fine); put(F.findIndex((f) => f.segno), 'Return'); if (end < ms.length - 1) put(end, 'Return'); }
  ms.forEach((m, i) => { if (!m.rs) return; let k = i; while (k < ms.length && !ms[k].re && !(k > i && ms[k].rs)) k++; if (k === ms.length || !ms[k].re) put(i, 'End'); }); return out;
}
const segsOf = (order: number[]): Segs => { const S: Segs = []; order.forEach((q, k) => { if (k && q === order[k - 1] + 1) S[S.length - 1][1] = q; else S.push([q, q]); }); return S; };
export const barsOf = (S: Segs): number[] => S.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));

/** Playing order from repeats, endings, D.C., D.S., Fine and Coda. Null when the plain repeat signs are enough.
 *  A part is repeated first; the word of return at its end is followed after its last pass. On the way back repeats are not taken again and the last ending is played.
 *  Fine closes the return. Where no Fine is written and one place is returned to more than once, the return is a refrain: it closes where its part closes.
 *  When bars that were never played stand after the place that sent back, the piece goes on there: so a taslim or a refrain is played after every khana or verse. */
export function playOrder(ms: Measure[], flow: Flow[]): Segs | null { return flow.some((f) => f && (f.ending || f.dc || f.ds || (f.times || 0) > 2)) ? segsOf(tour(ms, flow).order) : null; }
/** Why the music goes on at a bar that does not follow the one before: a repeat, a return to the beginning or to the sign, the coda, another ending, or what comes after a return. */
export type Why = 'start' | 'rep' | 'dc' | 'ds' | 'coda' | 'end' | 'on';
function tour(ms: Measure[], flow: Flow[]): { order: number[]; why: Map<number, Why> } {
  const why = new Map<number, Why>([[0, 'start']]), leap = (w: Why) => { if (!why.has(order.length) || w !== 'end') why.set(order.length, w); }, n = ms.length, order: number[] = [], sent = new Set<number>(), heard = new Set<number>(), F = (i: number): Flow => flow[i] || {};
  /** the highest pass that the endings around a bar name */
  const last = (i: number) => { let a = i, b = i; while (a > 0 && F(a - 1).ending) a--; while (b + 1 < n && F(b + 1).ending) b++; let m = 1; for (let k = a; k <= b; k++) m = Math.max(m, ...(F(k).ending || [1])); return m; };
  const sign = (i: number) => { for (let k = i; k >= 0; k--) if (F(k).segno) return k; return Math.max(0, flow.findIndex((f) => f && f.segno)); }, coda = (i: number) => { for (let k = i + 1; k < n; k++) if (F(k).coda) return k; const k = codaAt(flow, n); return k > i ? k : -1; }, to = (i: number) => (F(i).ds ? sign(i) : 0);
  /** where a refrain that begins here ends: at the first double bar or repeat sign, before anything sends back to it. -1: it is no refrain */
  const refrain = (t: number) => { const by = flow.flatMap((f, k) => (f && (f.dc || f.ds) && k >= t && to(k) === t ? [k] : [])); if (by.length < 2 || flow.some((f, k) => f && f.fine && k >= t)) return -1; let e = t; while (e < by[0] && !(ms[e].re || ms[e].dbl || ms[e].fin)) e++; if (e >= by[0]) return -1; if (F(e).ending) { while (e + 1 < by[0] && F(e + 1).ending) e++; for (let k = e; k < Math.min(by[0], e + 4); k++) if (ms[k].dbl || ms[k].fin) { e = k; break; } } return e; };
  let i = 0, start = 0, pass = 1, back: { from: number; al?: 'fine' | 'coda'; stop: number } | null = null; const on = (k: number) => { back = null; i = k; start = k; pass = 1; };
  for (let guard = 0; i < n && guard < 9000; guard++) {
    const f = F(i), m = ms[i], b = back as { from: number; al?: 'fine' | 'coda'; stop: number } | null; if (!b && m.rs && i !== start) { start = i; pass = 1; }
    if (f.ending && !f.ending.includes(b ? last(i) : pass)) { leap('end'); i++; continue; }
    order.push(i); heard.add(i);
    if (b) {
      if ((f.fine && b.al !== 'coda') || i === b.stop) { const k = b.from + 1; if (k < n && !F(k).coda && !heard.has(k)) { leap('on'); on(k); continue; } break; }
      if (f.toCoda && b.al !== 'fine' && coda(i) >= 0) { leap('coda'); on(coda(i)); continue; }
      if (i === b.from) on(i + 1); else i++; continue;
    }
    if (m.re && pass < (f.ending ? last(i) : f.times || 2)) { pass++; leap('rep'); i = start; continue; }
    if ((f.dc || f.ds) && !sent.has(i)) { leap(f.ds ? 'ds' : 'dc'); sent.add(i); back = { from: i, stop: f.al ? -1 : refrain(to(i)), ...(f.al ? { al: f.al } : {}) }; i = to(i); continue; }
    if (m.re || (f.ending && !F(i + 1).ending)) { pass = 1; start = i + 1; } i++; // behind the last ending a new part begins, also for a repeat that nothing opens
  }
  return { order, why };
}
/** One stretch of bars played one after another: why it begins there, for which time its first bar is heard, and whether a Fine closes it. */
export interface Leg { from: number; to: number; why: Why; time: number; fine: boolean }
/** The order of playing told step by step. segs: the order in use; where it is not what the signs ask for, somebody wrote it, and only what is repeated can be told. */
export function legsOf(ms: Measure[], segs: Segs): Leg[] {
  const F = flowOf(ms), t = tour(ms, F), same = t.order.join() === barsOf(segs).join(), out: Leg[] = [], times = new Map<number, number>(); let k = 0;
  for (const [a, b] of segs) { for (let i = a; i <= b; i++, k++) { const w: Why | undefined = same ? t.why.get(k) : i === a ? (!k ? 'start' : times.has(i) ? 'rep' : 'on') : undefined; const z = (times.get(i) || 0) + 1, l = out[out.length - 1]; times.set(i, z); if (w || i === a || (l.time > 1 && z === 1)) out.push({ from: i, to: i, why: w || (z > 1 ? 'rep' : 'on'), time: z, fine: false }); else l.to = i; } }
  out.forEach((q) => { q.fine = (q.why === 'dc' || q.why === 'ds') && !!F[q.to].fine; }); return out;
}
/** The order as versions before 5.1 worked it out and wrote it into the text of a piece: a return on the bar of a repeat sign was left out, and a second one never followed. Only to know such a text again. */
export function orderBefore(ms: Measure[], flow: Flow[]): Segs | null {
  if (!flow.some((f) => f && (f.ending || f.dc || f.ds))) return null; const order: number[] = []; let i = 0, start = 0, pass = 1, jumped = false, guard = 0, top = Math.max(0, ...flow.flatMap((x) => x?.ending || [0]));
  while (i < ms.length && guard++ < 5000) {
    const f = flow[i] || {}, m = ms[i]; if (m.rs && i !== start) { start = i; pass = 1; } if (f.ending && !f.ending.includes(jumped ? top : pass)) { i++; continue; } order.push(i); if (jumped && f.fine) break;
    if (jumped && f.toCoda) { const c = flow.findIndex((x) => x && x.coda); if (c >= 0) { i = c; continue; } }
    if (m.re && !jumped) { const more = f.ending ? pass < Math.max(...flow.slice(start).flatMap((x) => (x && x.ending) || [0])) : pass < 2; if (more) { pass++; i = start; continue; } pass = 1; start = i + 1; i++; continue; }
    if ((f.dc || f.ds) && !jumped) { jumped = true; i = f.ds ? Math.max(0, flow.findIndex((x) => x && x.segno)) : 0; continue; } i++;
  }
  return segsOf(order);
}
/** The order a piece is played in: what its signs ask for. A written order (form:) stands when the signs do not explain it, for then somebody chose it. */
export function orderFrom(ms: Measure[], written: Segs | null): Segs | null {
  const asked = playOrder(ms, flowOf(ms)); if (!written || !asked) return written || asked; const w = barsOf(written).join(), was = orderBefore(ms, saidOf(ms)); return was && barsOf(was).join() === w ? asked : written;
}
