/* The plan of the week and of today, the goals, and the levels in each maqam: always computed from what the archive holds. */
import { type Shelf, fits } from '../engine/library.ts';
import { computed } from '@preact/signals';
import { counted, curPiece, drills, ear, quiz, goals, pieceById, pieces, plan, scoreOf, sessions, setGoals, setPlan, setWeek, settings, takes, week } from './store.ts';
import { alien, totalOf } from '../engine/progress.ts';
import { ability, factsOf, levelNow } from './look.ts';
import { newId } from './data/db.ts';
import { type Aim, type DayPlan, type PlanInput, type PlanStep, dailyPlan, mondayOf, proofOf, todayOf, weekPlan } from '../engine/plan.ts';
import { type Archive, type Goal, proposals, settle } from '../engine/goals.ts';
import { maqamLevels, recurring } from '../engine/mastery.ts';
import { maqamInfo } from '../engine/maqam.ts';
import { fieldOf, unitById } from '../engine/course.ts';
import { advice, openUnit, profile, ways, writeUnit } from './coach.ts';
import { go } from './nav.ts';

export const day0 = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const levels = computed(() => maqamLevels(counted.value, [])), again = computed(() => recurring(counted.value));
export const weakMaqam = () => { const l = levels.value.filter((x) => x.score < 88).sort((a, b) => a.score - b.score)[0], m = l && maqamInfo(l.id); return m ? { id: m.id, ar: m.ar } : null; };
/** The next unit of every field that can be written here, those that the coach calls for first, each with its reason. */
const units = (): NonNullable<PlanInput['units']> => { const A = advice.value, L = [...A.map((a) => ({ u: a.unit, why: a.why })), ...ways.value.filter((w) => w.next && !A.some((a) => a.field === w.id)).map((w) => ({ u: w.next!, why: fieldOf(w.id).aim + '.' }))]; return L.filter((x) => x.u.quiz || writeUnit(x.u)).map((x) => ({ id: x.u.id, ar: x.u.ar, field: x.u.field, why: x.why })); };
/** Exercises drawn from a take of another piece are not put into the plan. */
const fit = () => { const off = new Set(takes.value.filter((t) => alien(t)).map((t) => t.id)); return off.size ? drills.value.filter((d) => !d.aid || !off.has(d.aid)) : drills.value; };
const planPieces = (): PlanInput['pieces'] => pieces.value.map((x) => { const s = scoreOf(x), f = factsOf(x); return { id: x.id, title: x.title, bpm: s?.bpm || 90, bars: s?.measures.length || 0, maqam: f.maqam?.id || null, maqamAr: f.maqam?.ar || '', look: f.l, start: f.start }; });
export function makeWeek() { const s = settings.value, w = weekPlan({ days: s.days, minutes: s.minutes, takes: counted.value, drills: fit(), pieces: planPieces(), cur: curPiece.value, weakMaqam: weakMaqam() }); setWeek(w); return w; }
/** Today's programme, following the aim that the week gives this day. */
export function makePlan(o: { aim?: Aim; min?: number } = {}): DayPlan {
  let w = week.value; if (!w || w.days[0].ts !== mondayOf(Date.now())) w = makeWeek(); const d = todayOf(w), aim = o.aim || d?.aim || 'repair', rest = aim === 'rest', p = dailyPlan({ minutes: o.min || (rest ? Math.min(15, settings.value.minutes) : d?.min || settings.value.minutes), takes: counted.value, drills: fit(), pieces: planPieces(), level: levelNow.value, aim: rest ? 'light' : aim, cur: w.pid && pieceById(w.pid) ? w.pid : curPiece.value, weakMaqam: weakMaqam(), units: units() }); const q = { ...p, aim }; setPlan(q); return q;
}
const today = () => (plan.value && day0(plan.value.ts) === day0() ? plan.value : null);
/** Called when a screen that shows the plan opens: a new day or a new week gets its plan, and one made before the first piece is made again. */
export function freshPlan(): DayPlan { const p = today(), W = week.value; if (!W || W.days[0].ts !== mondayOf(Date.now()) || (!W.pid && pieces.value.length)) makeWeek(); if (!p || (p.by === 'local' && ((pieces.value.length > 0 && !p.steps.some((s) => 'pid' in s.go && s.go.pid)) || p.steps.some((s) => ('pid' in s.go && s.go.pid && !pieceById(s.go.pid)) || (s.go.to === 'drill' && !fit().some((d) => d.id === (s.go as any).id)))) && !proofs(p).some((x) => x.p > 0))) return makePlan(); return p; }
export const proofs = (p: DayPlan) => p.steps.map((s) => proofOf(s, { sessions: sessions.value, takes: counted.value, drills: drills.value, ears: ear.value, quiz: quiz.value, since: day0(p.ts) }));
export const shareOf = (p: DayPlan) => { const R = proofs(p), all = p.steps.reduce((a, s) => a + s.min, 0) || 1; return p.steps.reduce((a, s, i) => a + s.min * (R[i].done ? 1 : R[i].p), 0) / all; };

/** Opens what a step points at. */
export function follow(g: PlanStep['go']) {
  if (g.to === 'unit') void openUnit(unitById(g.id)); else if (g.to === 'tuner') go('tuner'); else if (g.to === 'metro') go('metro?bpm=' + g.bpm); else if (g.to === 'rhythm') go('rhythm/' + g.id + (g.bpm ? '?bpm=' + g.bpm : '')); else if (g.to === 'drill') go('drill/' + g.id); else if (g.to === 'play') go('piece/' + g.pid + '?a=' + (g.from || '') + '&b=' + (g.until || '') + '&bpm=' + (g.bpm || '')); else if (g.to === 'trainer') go('trainer/' + g.pid + '?a=' + g.from + '&b=' + g.until + '&bpm=' + g.bpm); else if (g.to === 'maqam') go('maqam/' + g.id + '?test=1'); else if (g.to === 'studio') go('studio' + (g.pid ? '?pid=' + g.pid : '')); else go('pieces?add=1');
}
/* ---------- goals ---------- */
export const archive = (): Archive => ({ takes: counted.value, drills: drills.value, sessions: sessions.value, maqam: (id) => levels.value.find((x) => x.id === id)?.score || 0, skill: (id) => profile.value.skills.find((s) => s.id === id)?.v ?? null, quiz: quiz.value });
export const ideas = () => proposals({ takes: counted.value, drills: fit(), sessions: sessions.value, goals: goals.value, pieces: pieces.value.map((p) => ({ id: p.id, title: p.title, bpm: scoreOf(p)?.bpm || 90 })), minutes: settings.value.minutes, days: settings.value.days, maqams: levels.value.map((l) => ({ id: l.id, ar: maqamInfo(l.id)?.ar || '', score: l.score })), skills: profile.value.skills.filter((s) => s.v != null).sort((a, b) => a.v! - b.v!).map((s) => ({ id: s.id, ar: s.ar, v: s.v! })), units: ways.value.reduce((n, w) => n + w.units.filter((u) => u.state === 'new' || u.state === 'open').length, 0) });
export const addGoal = (g: Omit<Goal, 'id'>) => setGoals([{ ...g, id: newId('g') }, ...goals.value]);
/** Marks the goals that have been reached and returns those that are new. */
export function checkGoals(): Goal[] { const r = settle(goals.value, archive()); if (r.fresh.length) setGoals(r.goals); return r.fresh; }
/* ---------- what to learn next ---------- */
/** What the player masters now, on the scale of difficulty of a piece. */
export const canPlay = (): number => Math.max(12, ability.value?.points || 0, ability.value?.n ? ability.value.top.points * 0.9 : 0);
/** Sheets of the library that comes with the app, for this player and at this time. */
export const suggestSheets = (b: Shelf) => fits(b, { can: canPlay(), maq: weakMaqam()?.id, have: new Set(pieces.value.flatMap((p) => (p.lib ? [p.lib] : []))) });
/** Pieces of the library that stand just above what the player has mastered, or that serve the maqam he is working on. */
export function suggestPieces(): { p: (typeof pieces.value)[number]; level: number; why: string }[] {
  const best = (id: string) => Math.max(0, ...counted.value.filter((t) => t.pid === id && !t.drill).map((t) => totalOf(t))), L = pieces.value.map((p) => ({ p, f: factsOf(p), b: best(p.id) })).filter((x) => x.f.l), can = canPlay(), wm = weakMaqam()?.id;
  return L.filter((x) => x.b < 85 && x.p.id !== curPiece.value && x.f.l!.points <= can + 22).map((x) => ({ p: x.p, level: x.f.level, same: x.f.maqam?.id === wm, d: Math.abs(x.f.l!.points - (can + 6)), b: x.b })).sort((a, b) => Number(b.same) - Number(a.same) || a.d - b.d).slice(0, 3).map((x) => ({ p: x.p, level: x.level, why: x.same ? 'من المقام الذي يحتاج إلى عمل أكثر عندك.' : x.b ? 'أفضل نتيجة فيها ' + x.b + '، وهي في حدود ما تتقنه.' : 'أصعب قليلاً مما أتقنته، ولم تُقيّمها بعد.' }));
}
