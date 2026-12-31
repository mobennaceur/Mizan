/* The cycle set in time. The drummer (engine/drummer.ts) writes down all that a cycle may hold, on the parts of the cycle; a hand, however, lives in seconds. Played twice as fast, a rhythm is not the same row of knocks run
   through in half the time: the strokes that give it its name stay, exactly where they stand in the cycle, and what lies between them becomes less, so that the ear has as much to follow as before. That is what is done here:
   - a stroke stays only where the hand has time for it, the weightier first: the first dum, the dums, the taks, then what falls on a beat, on its half, on its quarter;
   - a skin that is struck again no longer rings from the stroke before, and a deep stroke makes room for the next one of the rhythm;
   - what a hand is early or late is a part of the time between two strokes, never a fixed number, and the section leans together.
   Everything is worked out from the cycle alone, so the live sound, the prepared track and the tests are the same. Pure. */
import type { InstId } from './percussion.ts';

/** What a stroke is there for. main: it belongs to the rhythm. fill: it leads into the next phrase. light: it fills a gap. roll: the second half of a quick pair. grace: it leans on the stroke after it. trem: one of a roll on a long tone. */
export type Role = 'main' | 'fill' | 'light' | 'roll' | 'grace' | 'trem';
/** One stroke. o: ticks from the beginning of the cycle. dt: seconds by which the hand is early or late. way: which recording, a strong one below 16 and a soft one from there on. main: it belongs to the written cycle.
    p: its place on the parts of the cycle, before any lilt. cut: so many ticks later it is stopped, by the next stroke on the same skin or by the hand; rel: how quickly, in seconds. */
export interface Blow { o: number; dt: number; inst: InstId; s: string; v: number; way: number; rate: number; main: boolean; role?: Role; p?: number; cut?: number; rel?: number }

/** The least time in seconds from a stroke to its neighbours on the same instrument. Two hands on a goblet drum follow each other in a twentieth of a second when they have to; light strokes that should be heard as strokes need twice that,
    jingles and big skins more. */
export const ROOM = { main: 0.056, fill: 0.078, roll: 0.05, grace: 0.03, trem: 0.042 };
const LIGHT: Partial<Record<InstId, number>> = { darbuka: 0.09, riqq: 0.112, tar: 0.112, daff: 0.14, bendir: 0.13, dohola: 0.15, tabl: 0.112, sagat: 0.13, krakeb: 0.105, claps: 0.16, shaker: 0.105, naqqarat: 0.115, guellal: 0.1, taarija: 0.115 };
/** Who plays beside the first drum has less to say. When the strokes of the rhythm come closer than this he doubles only the weightier ones, and it is the first drum alone that runs. */
const BESIDE_MAIN = 0.118;
/** Light strokes in a second, by the fullness of the variation: the finest of them go first when there are more. */
const MOST = { lead: [3, 5, 6.5, 8], beside: [2.4, 3.8, 5, 6] };

/** Drums whose deep stroke rattles or jingles: that rattle is what covers a tak, so the hand stops it sooner. */
const WIRES = new Set<InstId>(['bendir', 'tar', 'riqq', 'guellal', 'taarija']);

/** How weighty a place in the cycle is: 4 on a beat, 3 on its half (or on a third), down to nought. */
export function weightOf(p: number, beat: number, slot: number): number { const G = beat === 72 ? [72, 24, 12, 6] : slot % 12 && slot % 8 === 0 ? [48, 16, 8, 4] : beat === 24 ? [48, 24, 12, 6] : [beat, beat / 2, beat / 4, beat / 8]; for (let i = 0; i < G.length; i++) if (Math.abs(p / G[i] - Math.round(p / G[i])) < 1e-6) return 4 - i; return 0; }
const STAND: Record<string, number> = { D: 60, S: 46, T: 45, F: 45, X: 45, o: 45, J: 30, x: 28, K: 20 };
const rank = (b: Blow, beat: number, slot: number): number => { const w = weightOf(b.p ?? b.o, beat, slot); return b.role === 'main' ? 1000 + (b.o < 1e-6 ? 200 : 0) + (STAND[b.s] ?? 15) + w : b.role === 'fill' ? 112 + 20 * w + (STAND[b.s] ? 6 : 0) : b.role === 'light' ? 100 + 20 * w + 8 * b.v : 10 + w; };

export interface Setting { /** ticks of the cycle */ C: number; /** seconds of a tick */ spt: number; beat: number; slot: number; lead: InstId; /** how full the variation is, from 1 to 4 */ v: number; /** the next cycle follows at once */ round: boolean }
/** Whether a stroke has the time it needs beside another one of the same instrument. */
function clear(a: Blow, k: Blow, d: number, lead: boolean): boolean {
  const light = LIGHT[a.inst] ?? 0.11, role = a.role!, other = k.role!;
  if (role === 'grace') return d >= (k.o > a.o && k.o - a.o < 12 && other !== 'light' ? ROOM.grace * 0.8 : 0.09);
  if (role === 'trem' || other === 'trem') return d >= ROOM.trem; if (role === 'roll' || other === 'roll') return d >= ROOM.roll; if (role === 'main') return d >= (lead ? ROOM.main : BESIDE_MAIN); if (role === 'fill') return d >= ROOM.fill; return d >= light;
}
/** The strokes that stay at this speed, each with its end and with the small unevenness of a hand. */
export function inTime(all: Blow[], at: Setting): Blow[] {
  const { C, spt, beat, slot, lead, v, round } = at, by = new Map<InstId, Blow[]>(); for (const b of all) { b.role ??= b.main ? 'main' : 'light'; if (!by.has(b.inst)) by.set(b.inst, []); by.get(b.inst)!.push(b); } const out: Blow[] = [];
  const far = (a: Blow, b: Blow) => { const x = Math.abs((a.p ?? a.o) - (b.p ?? b.o)); return (round ? Math.min(x, C - x) : x) * spt + (a.role === 'grace' || b.role === 'grace' ? Math.abs(a.o - (a.p ?? a.o)) * spt : 0); };
  for (const [inst, L] of by) {
    // a stroke that only fills waits for all that is weightier around it, played or not: so a faster cycle is always a part of the slower one
    const first = inst === lead, kept: Blow[] = [], before: Blow[] = []; for (const b of L.map((x) => ({ x, r: rank(x, beat, slot) })).sort((p, q) => q.r - p.r || p.x.o - q.x.o).map((q) => q.x)) { if ((b.role === 'main' ? kept : before).every((k) => clear(b, k, far(b, k), first))) kept.push(b); if (b.role !== 'roll' && b.role !== 'grace' && b.role !== 'trem') before.push(b); }
    // too many for the ear: the finest places are emptied, all of one kind at once, so that what stays is even
    const most = Math.max(2, (first ? MOST.lead : MOST.beside)[Math.max(0, Math.min(3, v - 1))] * C * spt), loose = (b: Blow) => b.role === 'light' || b.role === 'roll'; let n = 0, w = 4; for (; w >= 0; w--) { n += L.filter((b) => loose(b) && weightOf(b.p ?? b.o, beat, slot) === w).length; if (n > most) break; }
    if (w >= 0) for (let i = kept.length - 1; i >= 0; i--) if (loose(kept[i]) && weightOf(kept[i].p ?? kept[i].o, beat, slot) <= w) kept.splice(i, 1);
    out.push(...kept);
  }
  // two instruments that strike a few hundredths apart are heard as one that stumbles: the lighter one gives way
  const T = all.slice().sort((x, y) => (x.p ?? x.o) - (y.p ?? y.o)), gone = new Set<Blow>(), W = new Map(all.map((b) => [b, rank(b, beat, slot) + (b.inst === lead ? 40 : 0)])); for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const x = T[i], y = T[j], d = (y.p ?? y.o) - (x.p ?? x.o); if (d * spt >= 0.055) break; if (x.inst === y.inst || d < 0.5 || x.role === 'grace' || y.role === 'grace' || x.role === 'trem' || y.role === 'trem') continue; const w = W.get(x)! < W.get(y)! ? x : y; if (w.role !== 'main') gone.add(w); }
  const L = out.filter((b) => !gone.has(b)).sort((a, b) => a.o - b.o || (a.s === 'D' ? -1 : 1)); ends(L, at); return L;
}
/** When each stroke is over. The next one on the same instrument stops it; a deep one also gives way to the next stroke of the rhythm, for its ring would cover it. */
function ends(L: Blow[], { C, spt, lead, round }: Setting): void {
  const heads = L.filter((b) => b.inst === lead && b.main).map((b) => b.o);
  L.forEach((b, i) => {
    let next = Infinity, hard = false; for (let k = 1; k <= L.length; k++) { const j = i + k, n = L[j % L.length]; if (j >= L.length && !round) break; const d = n.o - b.o + (j >= L.length ? C : 0); if (n.inst !== b.inst || d <= 0.5 || n.role === 'grace') continue; if (b.s === 'D' && n.role !== 'main' && n.s !== 'D') continue; next = d; hard = n.s === 'D' || b.s !== 'D'; break; }
    if (b.s === 'D') { let h = Infinity; for (const o of heads) { const d = o - b.o + (o <= b.o + 0.5 ? (round ? C : Infinity) : 0); if (d > 0.5 && d < h) h = d; } if (h < next && h * spt < 0.34) { const wires = WIRES.has(b.inst); b.cut = h * (h * spt < 0.2 ? (wires ? 0.5 : 0.72) : 0.86); b.rel = wires ? 0.024 : 0.036; return; } }
    if (next < Infinity) { b.cut = next; b.rel = b.s === 'D' ? (hard ? 0.012 : 0.03) : 'JjoX'.includes(b.s) ? 0.03 : 0.015; }
  });
}
/** How far from the clock a hand may be, by the time around it: a part of a slow stroke's room, and never more than a few thousandths. */
export const lean = (gap: number): number => Math.max(0.12, Math.min(1, (gap - 0.05) / 0.15));
/** What is left of a stroke t seconds after it began: one, until it is stopped. */
export const left = (b: Pick<Blow, 'cut' | 'rel'>, t: number, spt: number): number => (b.cut === undefined || t <= b.cut * spt ? 1 : Math.exp(-(t - b.cut * spt) / (b.rel ?? 0.02)));
/** Adds a stroke to a sound that is worked out, number by number: at its place, as fast as it was recorded, and stopped where it ends. round: what rings past the end comes back at the beginning. */
export function lay(y: Float32Array, s: Float32Array, at: number, g: number, b: Pick<Blow, 'cut' | 'rel' | 'rate'>, spt: number, fs: number, round: boolean): void {
  const rate = b.rate || 1, n = Math.floor((s.length - 1) / rate), stop = b.cut === undefined ? Infinity : Math.round(b.cut * spt * fs), f = Math.exp(-1 / ((b.rel ?? 0.02) * fs)); let e = 1;
  for (let i = 0; i < n; i++) { if (i > stop) { e *= f; if (e < 1e-4) return; } let q = at + i; if (q < 0) continue; if (q >= y.length) { if (!round) return; q %= y.length; } const x = i * rate, j = Math.floor(x); y[q] += (rate === 1 ? s[i] : s[j] + (x - j) * (s[j + 1] - s[j])) * g * e; }
}
/** Whether a rhythm is played outside the speeds it is known at: below and above them it keeps its strokes, but it is no longer the dance it was. */
export const pace = (tempo: [number, number, number], bpm: number): -1 | 0 | 1 => (bpm < tempo[0] * 0.8 ? -1 : bpm > tempo[1] * 1.12 ? 1 : 0);
/** How much sound a stroke of full strength carries, a dum and a lighter one (measured from the recordings). */
const CARRY: Record<InstId, [number, number]> = { darbuka: [4.4, 2.8], dohola: [6.4, 2.4], riqq: [2.6, 2], daff: [4.4, 2.3], tabl: [6.2, 2.7], sagat: [0.8, 0.7], bendir: [6.2, 2.6], tar: [2.6, 1.6], naqqarat: [2.6, 1.9], guellal: [4, 2.5], krakeb: [1, 0.9], taarija: [1.9, 1.5], claps: [1.3, 1.3], shaker: [1.2, 1.2] };
export const carried = (L: Blow[]): number => L.reduce((s, b) => s + (b.v * CARRY[b.inst][b.s === 'D' ? 0 : 1]) ** 2, 0);
/** More strokes in a second are more sound: a hand that runs strikes lighter, so that the rhythm is as loud as at its own speed. */
export const ease = (now: number, usual: number): number => (now <= usual || !(usual > 0) ? 1 : Math.max(0.55, Math.sqrt(usual / now)));
