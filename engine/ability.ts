/* What the playing itself shows about the player's level. A piece proves something only when it was played whole and well, and at its tempo:
   measured is the difficulty that was carried, never how long somebody has been playing. */
import type { Look } from './look.ts';
import { DAY, type TakeRec, totalOf } from './progress.ts';

export type Level = 'new' | 'mid' | 'adv';
export const LEVEL_NAME: Record<Level, string> = { new: 'مبتدئ', mid: 'متوسط', adv: 'متقدم' };
const RANK: Level[] = ['new', 'mid', 'adv'], levelAt = (points: number): Level => (points < 31 ? 'new' : points < 47 ? 'mid' : 'adv'); // the same borders as the difficulty of pieces
export interface Proof { id: string; pid: string; title: string; ts: number; score: number; bpm: number; hard: number; /** difficulty that was carried, 0 to 100 */ points: number }
export interface Ability { points: number; level: Level; n: number; top: Proof; /** lately everything of the declared level went badly */ strain: boolean }

/** The difficulty that a take shows: that of the piece at the tempo really played. Below 75 of 100 it shows none. */
export function carried(l: Pick<Look, 'points' | 'bpm'>, bpm: number, score: number): number { const r = Math.min(1.1, bpm / Math.max(30, l.bpm)), well = score >= 85 ? 1 : score >= 75 ? 0.7 + (0.3 * (score - 75)) / 10 : 0; return Math.round(l.points * (0.45 + 0.55 * r) * well); }
export function abilityOf(takes: TakeRec[], lookOf: (pid: string) => Pick<Look, 'points' | 'bpm'> | null, declared: Level = 'new', now = Date.now()): Ability | null {
  const T = takes.filter((t) => !t.drill && t.plan?.mode !== 'range' && t.ts > now - 180 * DAY).sort((a, b) => b.ts - a.ts), P = T.flatMap((t): Proof[] => { const l = lookOf(t.pid); return l ? [{ id: t.id, pid: t.pid, title: t.title, ts: t.ts, score: totalOf(t), bpm: Math.round(t.bpm), hard: l.points, points: carried(l, t.bpm, totalOf(t)) }] : []; }); if (!P.length) return null;
  // one good take may be luck: the second best counts, the best only names what it was
  const S = P.filter((x) => x.points > 0).sort((a, b) => b.points - a.points), last = P.slice(0, 5), points = S.length > 1 ? S[1].points : 0, mid = last.map((x) => x.score).sort((a, b) => a - b)[last.length >> 1];
  return { points, level: levelAt(points), n: S.length, top: S[0] || P[0], strain: last.length >= 4 && mid < 62 && last.every((x) => RANK.indexOf(levelAt(x.hard)) <= RANK.indexOf(declared)) };
}
/** The level to work with: the declared one, raised as soon as two takes show more, and one lower while everything of that level goes badly. */
export function levelFrom(declared: Level, a: Ability | null): Level { const d = RANK.indexOf(declared); if (!a) return declared; if (a.n > 1 && RANK.indexOf(a.level) > d) return a.level; return a.strain && d > 0 ? RANK[d - 1] : declared; }
