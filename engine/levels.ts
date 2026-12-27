/* The five levels of the player. A level is not the grade of one film: it is reached when several films, on different days, show it, and lost only when several films no longer do.
   The rules are fixed and stand here, in the app, and in docs/EVALUATION.md. The whole path is worked out from the saved evaluations, oldest first, so it is the same whenever it is
   opened. A film shows a level when three things meet: its total, the difficulty of the piece at the tempo really played, and no weighty criterion far behind the others. */
import { type CritId, type Ear, type Grade, RULES, gradeOf } from './criteria.ts';
import { BORDERS, LEVELS as HARD_AR, hardAt, pointsOf } from './look.ts';
import type { Level } from './ability.ts';
import type { TakeRec } from './progress.ts';
import { parse } from './score.ts';

export type Rank = 1 | 2 | 3 | 4 | 5;
export interface Need { r: Rank; ar: string; /** the least total of a film */ total: number; /** the least difficulty of the piece, by the borders of the difficulties of pieces */ hard: number; /** no criterion of ten hundredths or more may lie below this */ floor: number; /** so many films... */ n: number; /** ...among the last so many of pieces that hard */ of: number; /** on so many different days */ days: number; /** in so many different pieces */ pieces: number }
export const NEEDS: Need[] = [
  { r: 1, ar: 'مبتدئ', total: 0, hard: BORDERS[0], floor: 0, n: 0, of: 0, days: 0, pieces: 0 },
  { r: 2, ar: 'متوسط', total: 70, hard: BORDERS[1], floor: 40, n: 3, of: 5, days: 2, pieces: 1 },
  { r: 3, ar: 'متقدم', total: 78, hard: BORDERS[2], floor: 50, n: 3, of: 5, days: 2, pieces: 1 },
  { r: 4, ar: 'محترف', total: 86, hard: BORDERS[3], floor: 65, n: 4, of: 6, days: 3, pieces: 2 },
  { r: 5, ar: 'خبير', total: 92, hard: BORDERS[4], floor: 75, n: 5, of: 7, days: 4, pieces: 3 },
];
export const RANK_AR = ['', ...NEEDS.map((x) => x.ar)];
/** How strict the exercises of a level are, and where they begin. */
export const paceOf = (r: Rank): Level => (r === 1 ? 'new' : r === 2 ? 'mid' : 'adv');
/** A level is lost when so many of the last films in pieces no harder than it stay this far below its total. */
export const LOSS = { n: 4, of: 5, days: 2, under: 8 };
/** A level that the player named himself stands until so many films have been counted; then only what they showed counts. */
export const TRIAL = 5;

/** What is kept of an evaluation beside its measurements, so that the history opens at once and always says the same. */
export interface Mark { /** the rules these numbers were made by */ v: number; total: number | null; cover: number; n: number; enough: boolean; c: Partial<Record<CritId, number | null>>; /** difficulty of the piece, 0 to 100, and of the piece at the tempo really played */ hard: number; load: number; /** the strings of the oud as they were tuned then: the numbers stay what they were when the tuning is changed later */ ear: Ear }
export const MARK_V = 1;
const rate = (t: TakeRec, bpm: number) => Math.min(1.1, t.bpm / Math.max(30, bpm));
/** Half of the difficulty is in the hands and stays, the other half goes with the tempo. */
export const loadOf = (points: number, r: number): number => Math.round(points * (0.45 + 0.55 * r));
export function markOf(t: TakeRec, ear: Ear, g: Grade = gradeOf(t, ear)): Mark {
  let hard = 0, load = 0; try { const { piece } = parse(t.text, true); hard = pointsOf(piece, ear.courses, ear.a4); load = loadOf(hard, rate(t, piece.bpm)); } catch { /* an old text that no longer reads */ }
  return { v: MARK_V, total: g.total, cover: g.cover, n: g.n, enough: g.enough, c: Object.fromEntries(g.items.map((x) => [x.id, x.v])) as Mark['c'], hard, load, ear: { courses: ear.courses.map((c) => ({ i: c.i, ar: c.ar, freq: Math.round(c.freq * 100) / 100 })), a4: ear.a4 ?? 440 } };
}

export interface Film { id: string; ts: number; pid: string; title: string; total: number; load: number; hard: number; /** the weakest weighty criterion */ low: number; /** the highest level this film alone shows */ shows: Rank }
/** A day of the ladder begins at four in the morning: one long evening with the oud is one day, also when it goes past midnight. */
export const day = (ts: number) => new Date(ts - 4 * 3600000).toDateString();
const HEAVY = RULES.filter((r) => r.w >= 10).map((r) => r.id), uniq = <T,>(a: T[]) => new Set(a).size;
export function showsOf(total: number, load: number, low: number): Rank { let r: Rank = 1; for (const q of NEEDS) if (total >= q.total && load >= q.hard && low >= q.floor) r = q.r; return r; }
/** Why a film says nothing about the level, or nothing at all. */
export function outOf(t: TakeRec, m: Mark | null): string { if (t.drill) return 'فيديو تمرين، ولا يُحتسب في المستوى.'; if (t.plan?.mode === 'range') return 'فيديو مقطع من المقطوعة. يُحتسب في المستوى فيديو المقطوعة كاملة.'; if (!m || m.total == null) return 'تقييم قديم بلا قياسات كافية.'; if (!m.enough) return m.n < 16 ? 'العزف قصير: ' + m.n + ' نغمة، ويلزم 16 على الأقل.' : 'قيس من المعايير ' + m.cover + '% من وزنها، ويلزم 60% على الأقل.'; return ''; }
/** The same film evaluated twice is one piece of evidence: the times at which the notes were heard give it away. */
const sameFilm = (a: TakeRec, b: TakeRec) => { if (a.vid && a.vid === b.vid) return true; if (!(a.duration > 0) || Math.abs(a.duration - b.duration) > 0.08) return false; const T = (t: TakeRec) => { const L = (t.n || []).map((r) => r[9]).filter((x): x is number => x != null); return [L[0] ?? -1, L[L.length - 1] ?? -1]; }, [p, q] = T(a), [r, s] = T(b); return Math.abs(p - r) < 0.06 && Math.abs(q - s) < 0.06; };
/** The films that count, oldest first. A film that was evaluated again keeps its first day and has its latest numbers. */
export function filmsOf(takes: TakeRec[], mark: (t: TakeRec) => Mark | null): Film[] {
  const S = takes.slice().sort((a, b) => a.ts - b.ts), kept: { first: TakeRec; t: TakeRec }[] = []; for (const t of S) { if (outOf(t, mark(t))) continue; const k = kept.find((x) => sameFilm(x.t, t)); if (k) k.t = t; else kept.push({ first: t, t }); }
  return kept.map(({ first, t }) => { const m = mark(t)!, low = Math.min(100, ...HEAVY.map((id) => m.c[id]).filter((x): x is number => x != null)); return { id: t.id, ts: first.ts, pid: t.pid, title: t.title, total: m.total!, load: m.load, hard: m.hard, low, shows: showsOf(m.total!, m.load, low) }; });
}

export interface Step { id: string; ts: number; total: number; shows: Rank; rank: Rank; /** the films have shown this level, and it is not only what the player said of himself */ proven: boolean; /** the level changed with this film */ moved: -1 | 0 | 1 }
export interface Next { need: Need; /** films that already speak for it */ have: Film[]; days: number; pieces: number; /** what is still missing, in words */ miss: string[] }
export interface Climb { rank: Rank; proven: boolean; declared: Rank; n: number; path: Step[]; /** the films the present level rests on */ by: Film[]; next: Next | null; /** films below the level, when it is in danger */ risk: number }
/** The films that speak for a level: those that reach it among the last ones in pieces hard enough for it. */
const forLevel = (F: Film[], q: Need) => F.filter((f) => f.load >= q.hard).slice(-q.of).filter((f) => f.shows >= q.r);
const holds = (F: Film[], q: Need) => { if (q.r === 1) return true; const S = forLevel(F, q); return S.length >= q.n && uniq(S.map((f) => day(f.ts))) >= q.days && uniq(S.map((f) => f.pid)) >= q.pieces; };
/** The films that speak against it: far below its total in pieces that are not harder than it. A piece that is too hard says nothing. */
const against = (F: Film[], q: Need) => F.filter((f) => f.load < (NEEDS[q.r]?.hard ?? 999)).slice(-LOSS.of).filter((f) => f.total < q.total - LOSS.under);
export function climb(F: Film[], declared: Rank = 1): Climb {
  let rank = declared, proven = declared === 1, since = 0; const path: Step[] = [], N = (r: number) => NEEDS[r - 1];
  F.forEach((f, i) => {
    const all = F.slice(0, i + 1), was = rank; // never more than one step with one film
    if (rank < 5 && holds(all, N(rank + 1))) { rank++; proven = true; since = i + 1; }
    else if (!proven) { if (holds(all, N(rank))) proven = true; else if (i + 1 - since >= TRIAL) { rank--; since = i + 1; proven = holds(all, N(rank)); } }
    else if (rank > 1) { const A = against(F.slice(since, i + 1), N(rank)); if (A.length >= LOSS.n && uniq(A.map((x) => day(x.ts))) >= LOSS.days) { rank--; since = i + 1; } }
    path.push({ id: f.id, ts: f.ts, total: f.total, shows: f.shows, rank: rank as Rank, proven, moved: Math.sign(rank - was) as Step['moved'] });
  });
  return { rank: rank as Rank, proven, declared, n: F.length, path, by: proven && rank > 1 ? forLevel(F, N(rank)) : [], next: rank < 5 ? nextOf(F, N(rank + 1)) : null, risk: proven && rank > 1 ? against(F.slice(since), N(rank)).length : 0 };
}
const cnt = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n + ' ' + (n <= 10 ? few : many));
export const filmsAr = (n: number) => cnt(n, 'فيديو واحد', 'فيديوان', 'فيديوهات', 'فيديو'), daysAr = (n: number) => cnt(n, 'يوم واحد', 'يومين مختلفين', 'أيام مختلفة', 'يوماً مختلفاً'), hardAr = (points: number) => HARD_AR[hardAt(points)];
function nextOf(F: Film[], q: Need): Next {
  const have = forLevel(F, q), days = uniq(have.map((f) => day(f.ts))), pieces = uniq(have.map((f) => f.pid)), miss: string[] = [], left = q.n - have.length, tried = F.filter((f) => f.load >= q.hard), last = tried[tried.length - 1];
  if (!tried.length && F.length) miss.push('لم يُقيَّم بعد عزف مقطوعة صعوبتها «' + hardAr(q.hard) + '» أو أصعب.'); if (left > 0) miss.push((left === 1 ? 'يلزم فيديو آخر' : left === 2 ? 'يلزم فيديوان آخران' : 'يلزم ' + filmsAr(left)) + ' بدرجة ' + q.total + ' أو أكثر.');
  if (days < q.days && have.length) miss.push('يلزم أن تكون في ' + daysAr(q.days) + ' على الأقل.'); if (pieces < q.pieces && have.length) miss.push('يلزم أن تكون في ' + (q.pieces === 2 ? 'مقطوعتين مختلفتين' : q.pieces + ' مقطوعات مختلفة') + '.');
  if (last && last.total >= q.total && last.low < q.floor) miss.push('ولا ينزل أي معيار أساسي عن ' + q.floor + '.'); return { need: q, have, days, pieces, miss };
}
/** The rule of a level in words, as it stands on the page of the level. */
export const ruleAr = (q: Need): string => (q.r === 1 ? 'بداية السلم.' : q.n + ' من آخر ' + q.of + ' فيديوهات تبلغ ' + q.total + ' أو أكثر، في مقطوعات صعوبتها «' + hardAr(q.hard) + '» أو أصعب، خلال ' + daysAr(q.days) + ' على الأقل' + (q.pieces > 1 ? ' و' + (q.pieces === 2 ? 'مقطوعتين مختلفتين' : q.pieces + ' مقطوعات مختلفة') : '') + '، ولا ينزل فيها معيار أساسي عن ' + q.floor + '.');
export const lossAr = 'لا ينزل المستوى إلا إذا جاءت ' + LOSS.n + ' من آخر ' + LOSS.of + ' فيديوهات أقل من درجته بأكثر من ' + LOSS.under + ' درجات، في مقطوعات ليست أصعب منه، وخلال ' + daysAr(LOSS.days) + ' على الأقل.';
