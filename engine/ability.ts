/* The difficulty that the playing itself has carried: it chooses which piece is offered next. A piece proves something only when it was played whole and well, and at its tempo.
   The level of the player is another matter and has one place, engine/levels.ts. */
import type { Look } from './look.ts';
import { DAY, type TakeRec, totalOf } from './progress.ts';

/** How strict exercises are and where they begin. */
export type Level = 'new' | 'mid' | 'adv';
export interface Proof { id: string; pid: string; title: string; ts: number; score: number; bpm: number; hard: number; /** difficulty that was carried, 0 to 100 */ points: number }
export interface Ability { points: number; n: number; top: Proof }

/** The difficulty that a take shows: that of the piece at the tempo really played. Below 75 of 100 it shows none. */
export function carried(l: Pick<Look, 'points' | 'bpm'>, bpm: number, score: number): number { const r = Math.min(1.1, bpm / Math.max(30, l.bpm)), well = score >= 85 ? 1 : score >= 75 ? 0.7 + (0.3 * (score - 75)) / 10 : 0; return Math.round(l.points * (0.45 + 0.55 * r) * well); }
export function abilityOf(takes: TakeRec[], lookOf: (pid: string) => Pick<Look, 'points' | 'bpm'> | null, now = Date.now()): Ability | null {
  const T = takes.filter((t) => !t.drill && t.plan?.mode !== 'range' && t.ts > now - 180 * DAY).sort((a, b) => b.ts - a.ts), P = T.flatMap((t): Proof[] => { const l = lookOf(t.pid); return l ? [{ id: t.id, pid: t.pid, title: t.title, ts: t.ts, score: totalOf(t), bpm: Math.round(t.bpm), hard: l.points, points: carried(l, t.bpm, totalOf(t)) }] : []; }); if (!P.length) return null;
  // one good take may be luck: the second best counts, the best only names what it was
  const S = P.filter((x) => x.points > 0).sort((a, b) => b.points - a.points); return { points: S.length > 1 ? S[1].points : 0, n: S.length, top: S[0] || P[0] };
}
