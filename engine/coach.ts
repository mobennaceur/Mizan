/* The coach: how a player stands on both sides, the hands and the music; of which kind his mistakes are; whether he is getting better or worse; and which unit of the curriculum he should work on next.
   Everything is worked out from the films that he gave, from the answers of his ear and from his exercises. Where there is too little to judge by it says so, and nothing is called strong that is not. */
import { type CritId, type Ear, type Grade, RULES, gradeOf } from './criteria.ts';
import { type FieldId, type Unit, FIELDS, START, UNITS, fieldOf, unitById, unitsOf } from './course.ts';
import { mean, median, std } from './dsp.ts';
import type { Drill } from './drills.ts';
import { type Place, placeOf } from './errors.ts';
import { maqamLevels, maqamNow, played } from './mastery.ts';
import { CHANGED, DAY, type Session, type TakeRec, alike, totalOf } from './progress.ts';
import type { Result } from './quiz.ts';
import type { Course } from './tuner.ts';

/* ---------- the skills ---------- */
export type SkillId = 'notes' | 'moves' | 'stroke' | 'speed' | 'time' | 'maqam' | 'voice' | 'ear';
export interface SkillInfo { id: SkillId; ar: string; side: 'tech' | 'music'; /** the criteria of a film that speak of it */ c: CritId[]; w: number; /** where it is trained, the first field first */ fields: FieldId[]; what: string }
export const SKILLS8: SkillInfo[] = [
  { id: 'notes', ar: 'إصابة النغمات', side: 'tech', c: ['notes'], w: 25, fields: ['maqam', 'steps'], what: 'نغمات كما كُتبت، وفي مواضعها' },
  { id: 'moves', ar: 'الانتقال بين النغمات', side: 'tech', c: ['moves', 'shift'], w: 13, fields: ['steps', 'speed'], what: 'الوصول في الوقت وبلا انقطاع' },
  { id: 'stroke', ar: 'الريشة ونظافة الصوت', side: 'tech', c: ['pick', 'alt', 'press'], w: 22, fields: ['pick'], what: 'قوة متساوية، ولا وتر يرنّ بلا قصد' },
  { id: 'speed', ar: 'سرعة الأصابع', side: 'tech', c: ['fingers'], w: 7, fields: ['speed'], what: 'النغمات السريعة صحيحة وفي وقتها' },
  { id: 'time', ar: 'الإيقاع والزمن', side: 'music', c: ['time', 'steady', 'flow'], w: 27, fields: ['exact', 'rhythm'], what: 'كل ضربة في وقتها، والسرعة ثابتة' },
  { id: 'maqam', ar: 'مواضع درجات المقام', side: 'music', c: [], w: 18, fields: ['maqam', 'modulate'], what: 'الدرجات التي تحمل لون المقام' },
  { id: 'voice', ar: 'التعبير والقوة والخفوت', side: 'music', c: ['voice'], w: 5, fields: ['phrase', 'pick'], what: 'نبر أول المازورة، والمدى بين القوي والخافت' },
  { id: 'ear', ar: 'الأذن', side: 'music', c: [], w: 10, fields: ['ear', 'rhythm'], what: 'ما تميّزه بالسمع وحده' },
];
export const skillInfo = (id: SkillId): SkillInfo => SKILLS8.find((s) => s.id === id)!;
/** A number in words. Below seventy nothing is called good. */
/** The same words as in the report of a film. */
export const wordOf = (v: number): string => (v >= 95 ? 'متقن' : v >= 88 ? 'جيد جداً' : v >= 80 ? 'جيد' : v >= 65 ? 'مقبول' : v >= 45 ? 'يحتاج إلى عمل' : 'ضعيف');
/** From here on a side of the playing is called a strength; under this it is something to work on. */
export const STRONG = 88, WEAK = 78;

/* ---------- better or worse? ---------- */
export interface Change { state: 'up' | 'down' | 'flat' | 'few'; /** how much, when it can be said */ d: number | null; was: number | null; now: number | null; /** values it rests on */ n: number; /** the same pieces are compared with themselves */ same: boolean; /** other pieces, of another difficulty: the numbers moved and nothing can be concluded */ other?: boolean }
export const CHANGE_AR: Record<Change['state'], string> = { up: 'يتحسن', down: 'يتراجع', flat: 'ثابت', few: 'لا يكفي للحكم' };
/** Compares the last values with the ones before. Pieces that were played in both spans are compared with themselves, for another piece may simply be harder: with other pieces only, a better result counts when they are no easier, a worse one
    when they are no harder. Only a difference larger than the usual scatter counts. */
export function change(P: { ts: number; v: number; pid: string; load?: number }[]): Change {
  const L = P.slice().sort((a, b) => a.ts - b.ts), n = L.length, now0 = n ? Math.round(mean(L.slice(-Math.min(3, n)).map((x) => x.v))) : null; if (n < 4) return { state: 'few', d: null, was: null, now: now0, n, same: false };
  const k = Math.min(4, Math.floor(n / 2)), B = L.slice(-k), A = L.slice(Math.max(0, n - 2 * k - (n % 2 && 2 * k < n ? 1 : 0)), n - k), by = (S: typeof L) => { const m = new Map<string, number[]>(); S.forEach((x) => m.set(x.pid, [...(m.get(x.pid) || []), x.v])); return m; }, a = by(A), b = by(B), pairs = [...b].filter(([p]) => a.has(p)).map(([p, v]) => ({ d: mean(v) - mean(a.get(p)!), w: Math.min(v.length, a.get(p)!.length), n: v.length })), same = pairs.reduce((s, q) => s + q.n, 0) * 2 >= B.length;
  const d = same ? pairs.reduce((s, q) => s + q.d * q.w, 0) / pairs.reduce((s, q) => s + q.w, 0) : mean(B.map((x) => x.v)) - mean(A.map((x) => x.v)), scatter = Math.max(3, Math.sqrt((std(A.map((x) => x.v)) ** 2 + std(B.map((x) => x.v)) ** 2) / 2)), sure = Math.abs(d) >= Math.max(4, 1.25 * scatter * Math.sqrt(1 / A.length + 1 / B.length));
  const la = mean(A.map((x) => x.load ?? 0)), lb = mean(B.map((x) => x.load ?? 0)), other = sure && !same && (d > 0 ? lb < la - 4 : lb > la + 4);
  return { state: !sure || other ? 'flat' : d > 0 ? 'up' : 'down', ...(other ? { other } : {}), d: Math.round(d), was: Math.round(mean(A.map((x) => x.v))), now: Math.round(mean(B.map((x) => x.v))), n, same };
}

/* ---------- three kinds of mistakes, and the strokes ---------- */
export type KindId = 'pitch' | 'time' | 'move' | 'stroke';
export interface KindOf { id: KindId; ar: string; /** what makes it different from the others */ is: string; n: number; of: number; /** the heaviest of its kind, with its numbers; empty when there is none */ say: string; bars: number[]; field: FieldId }
export interface Kinds { films: number; notes: number; L: KindOf[] }
const KIND_IS: Record<KindId, [string, string, FieldId]> = { pitch: ['في النغمة', 'الإصبع في غير موضعه، وإن جاءت الضربة في وقتها', 'maqam'], time: ['في الزمن', 'النغمة صحيحة، والضربة قبل وقتها أو بعده', 'exact'], move: ['في الانتقال', 'كل نغمة صحيحة وحدها، والخلل في الوصول من واحدة إلى التي بعدها', 'steps'], stroke: ['في الضربة', 'ضربة لم تُسمع، أو وتر رنّ بلا قصد', 'pick'] };
const most = <T,>(L: T[], key: (x: T) => string): T[] => { const m = new Map<string, T[]>(); L.forEach((x) => m.set(key(x), [...(m.get(key(x)) || []), x])); return [...m.values()].sort((a, b) => b.length - a.length)[0] || []; }, times = (n: number) => (n === 1 ? 'مرة' : n === 2 ? 'مرتين' : n <= 10 ? n + ' مرات' : n + ' مرة'), thou = (v: number) => Math.abs(Math.round(v)) + ' جزءاً من الألف';
/** Sorts every mistake of these films. A note that comes late although the one before it was in time, and that had to be reached over a string or a wide distance, is a mistake of the move and not of the pulse; so is one before which the last note fell silent. */
export function kindsOf(takes: TakeRec[], courses: Pick<Course, 'i' | 'ar' | 'freq'>[], a4 = 440): Kinds | null {
  type Hit = { a: string; b: string; v: number; mi: number }; let via = false; const H: Record<KindId, Hit[]> = { pitch: [], time: [], move: [], stroke: [] }, all = new Map<string, number>(); let notes = 0, films = 0;
  for (const t of takes) {
    const { perf, ok } = played(t); if (!ok) continue; films++; const E = perf.events, R = t.n, P: (Place | null)[] = E.map((e) => placeOf(e.cents, courses, a4));
    for (let i = 0; i < E.length; i++) {
      const r = R[i]; if (r[8] & 16) continue; notes++; const e = E[i], was = i ? R[i - 1] : null, hit = (k: KindId, v: number, a = '') => H[k].push({ a, b: e.name, v, mi: e.mi }); all.set(e.name, (all.get(e.name) || 0) + 1);
      if (r[8] & 1) { hit('stroke', 0, 'x'); via = false; continue; } if (r[8] & 2) hit('pitch', 999, t.heard?.[i] || ''); else if (r[6] != null && Math.abs(r[6]) > 25) hit('pitch', r[6]);
      const before = was && !(was[8] & 17), far = i > 0 && !!P[i] && !!P[i - 1] && (P[i]!.course !== P[i - 1]!.course || Math.abs(e.cents - E[i - 1].cents) >= 300);
      if (before && E[i - 1].cents !== e.cents && (was[4] ?? 0) >= 2 && !(r[8] & 2)) hit('move', -(was[7] || 0), E[i - 1].name); else if (r[2] >= 2 && r[5] != null) { /* the note before was in time, or came late over a wide move itself */ if (before && far && r[5] > 0 && (via || Math.abs(was[5] ?? 99) <= 45)) { hit('move', r[5], E[i - 1].name); via = true; continue; } hit('time', r[5]); } via = false;
    }
    (t.ex || []).filter((x) => !x.same).forEach((x) => H.stroke.push({ a: 'r', b: '', v: 0, mi: E[Math.min(E.length - 1, Math.max(0, x.after))]?.mi ?? 0 }));
  }
  if (!films || notes < 8) return null; const say: Record<KindId, () => string> = {
    pitch: () => { const g = most(H.pitch, (x) => x.b + (x.v === 999 ? 'w' : Math.sign(x.v))), x = g[0]; return x.v === 999 ? '«' + x.b + '» سُمعت مكانها ' + (x.a ? '«' + most(g, (y) => y.a)[0].a + '»' : 'نغمة أخرى') + ' ' + times(g.length) + '.' : '«' + x.b + '» ' + (x.v > 0 ? 'أعلى' : 'أخفض') + ' من موضعها بنحو ' + Math.abs(Math.round(median(g.map((y) => y.v)))) + ' سنتاً، ' + g.length + ' من ' + times(all.get(x.b)!) + '.'; },
    time: () => { const a = H.time.filter((x) => x.v < 0), b = H.time.filter((x) => x.v > 0), g = a.length >= b.length ? a : b; return g.length >= 0.7 * H.time.length ? (g === a ? 'تسبق النبضة' : 'تتأخر عن النبضة') + ' بنحو ' + thou(median(g.map((x) => x.v))) + '، ' + times(g.length) + '.' : 'مرة قبل النبضة ومرة بعدها: ' + a.length + ' قبلها و' + b.length + ' بعدها.'; },
    move: () => { const g = most(H.move, (x) => x.a + '>' + x.b), x = g[0], cut = g.filter((y) => y.v < 0).length * 2 >= g.length; return 'من «' + x.a + '» إلى «' + x.b + '»: ' + (cut ? 'تنقطع الأولى قبل الثانية' : 'تصل متأخرة بنحو ' + thou(median(g.filter((y) => y.v > 0).map((y) => y.v)))) + '، ' + times(g.length) + '.'; },
    stroke: () => { const m = H.stroke.filter((x) => x.a === 'x').length, r = H.stroke.length - m; return [m ? 'لم تُسمع ' + (m === 1 ? 'ضربة' : m === 2 ? 'ضربتان' : m <= 10 ? m + ' ضربات' : m + ' ضربة') : '', r ? 'سُمع صوت زائد ' + times(r) : ''].filter(Boolean).join('، و') + '.'; } };
  return { films, notes, L: (Object.keys(H) as KindId[]).map((id) => ({ id, ar: KIND_IS[id][0], is: KIND_IS[id][1], field: KIND_IS[id][2], n: H[id].length, of: notes, say: H[id].length ? say[id]() : '', bars: [...new Set(H[id].map((x) => x.mi))].sort((a, b) => a - b) })) };
}

/* ---------- the profile ---------- */
export interface Skill extends SkillInfo { v: number | null; n: number; ch: Change; /** each film that spoke of it */ pts: { ts: number; v: number; pid: string; id: string; load?: number }[] }
export interface Side { v: number | null; word: string; ch: Change }
export interface Profile { /** what it rests on */ from: 'films' | 'start' | 'none'; n: number; skills: Skill[]; tech: Side; music: Side; strong: Skill[]; weak: Skill[]; /** what no film has shown yet */ unknown: Skill[] }
const W: Record<string, number> = Object.fromEntries(RULES.map((r) => [r.id, r.w]));
/** What one film says of a skill: half of it is the mean of its parts and half the weakest of them, for a clean string does not make up for uneven strokes. Strokes that were not heard, strings that rang along and notes that were hardly touched are the plectrum's affair; a finger that is lifted too early is not, it belongs to the moves. */
export function ofFilm(t: TakeRec, s: SkillInfo): number | null {
  if (s.id === 'maqam') return maqamNow(t)?.score ?? null; if (!t.mk) return null; const L = s.c.flatMap((c) => { const v = t.mk!.c[c]; return v == null ? [] : [{ v, w: W[c] }]; });
  if (s.id === 'stroke' && t.n?.length) { const on = t.n.filter((r) => !(r[8] & 16)), N = Math.max(1, on.length), off = on.filter((r) => r[8] & 1).length / N, rang = (t.ex || []).filter((x) => !x.same).length / N, faint = on.filter((r) => !(r[8] & 1) && r[10] != null && r[10] < -14).length / N; L.push({ v: Math.max(0, 100 - 500 * Math.min(0.05, off) - 235 * Math.max(0, off - 0.05)), w: 8 }); if ((t.q?.snr ?? 99) >= 10) L.push({ v: Math.max(0, 100 - 260 * (rang + faint)), w: 8 }); }
  if (!L.length) return null; return 0.5 * (L.reduce((a, x) => a + x.w * x.v, 0) / L.reduce((a, x) => a + x.w, 0)) + 0.5 * Math.min(...L.map((x) => x.v));
}
/** What a round of questions is worth, 0 to 100: guessing is worth nothing. */
export const ofEar = (r: Result): number => (r.kind === 'tune' ? Math.max(0, Math.min(100, Math.round(100 - 2.5 * Math.max(0, (r.v ?? 60) - 2)))) : Math.max(0, Math.round((100 * (r.right / r.n - CHANCE[r.kind])) / (1 - CHANCE[r.kind]))));
const CHANCE: Record<Result['kind'], number> = { updown: 0.5, gap: 0.25, tune: 0, jins: 0.25, degree: 1 / 7, odd: 1 / 6, iqa: 0.25, maqam: 0.25 };
/** The last values weigh more than the first ones. */
const late = (v: number[]): number => { let w = 0, s = 0; v.forEach((x, i) => { w += i + 1; s += (i + 1) * x; }); return s / w; };
export function profileOf(o: { /** the films that count */ takes: TakeRec[]; /** the film of the first test */ start?: TakeRec | null; ear?: Result[]; now?: number }): Profile {
  const now = o.now ?? Date.now(), real = o.takes.filter((t) => !t.drill && t.mk && (t.mk.n || 0) >= 8).sort((a, b) => a.ts - b.ts), recent = real.filter((t) => t.ts > now - 120 * DAY), F = recent.length ? recent.slice(-30) : real.slice(-3), from: Profile['from'] = F.length ? 'films' : o.start?.mk ? 'start' : 'none', T = F.length ? F : o.start?.mk ? [o.start] : [], last = T[T.length - 1];
  const skills = SKILLS8.map((s): Skill => {
    if (s.id === 'ear') { const L = (o.ear || []).filter((r) => r.ts > now - 120 * DAY).sort((a, b) => a.ts - b.ts), pts = L.map((r) => ({ ts: r.ts, v: ofEar(r), pid: r.unit, id: r.unit + r.ts })), v = pts.length ? Math.round(late(pts.slice(-6).map((p) => p.v))) : null; return { ...s, v, n: pts.length, ch: change(pts), pts }; }
    const old = s.c.some((c) => CHANGED.includes(c)), pts = T.filter((t) => !old || alike(t, last)).flatMap((t) => { const v = ofFilm(t, s); return v == null ? [] : [{ ts: t.ts, v, pid: t.pid, id: t.id, load: t.mk?.load }]; }); return { ...s, v: pts.length ? Math.round(late(pts.slice(-5).map((p) => p.v))) : null, n: pts.length, ch: change(pts), pts };
  });
  const side = (k: 'tech' | 'music'): Side => { const L = skills.filter((s) => s.side === k && s.v != null), w = L.reduce((a, s) => a + s.w, 0), v = w ? Math.round(L.reduce((a, s) => a + s.w * s.v!, 0) / w) : null, S = T.flatMap((t) => { let w2 = 0, x = 0; for (const s of SKILLS8) { if (s.side !== k || s.id === 'ear' || (s.c.some((c) => CHANGED.includes(c)) && !alike(t, last))) continue; const q = ofFilm(t, s); if (q == null) continue; w2 += s.w; x += s.w * q; } return w2 ? [{ ts: t.ts, v: x / w2, pid: t.pid, load: t.mk?.load }] : []; }); return { v, word: v == null ? '' : wordOf(v), ch: change(S) }; };
  const known = skills.filter((s) => s.v != null); return { from, n: T.length, skills, tech: side('tech'), music: side('music'), strong: known.filter((s) => s.v! >= STRONG).sort((a, b) => b.v! - a.v!).slice(0, 3), weak: known.filter((s) => s.v! < WEAK).sort((a, b) => (WEAK - b.v!) * b.w - (WEAK - a.v!) * a.w), unknown: skills.filter((s) => s.v == null) };
}

/* ---------- the first test ---------- */
export interface PartOf { ar: string; /** notes that were played, and those that came as written, in time and in their place */ n: number; good: number; /** he got that far */ on: boolean; /** it is carried */ ok: boolean }
/** Each part of the first test as it was played. */
export function startParts(t: Pick<TakeRec, 'n'>): PartOf[] { return START.map((s) => { const R = t.n.filter((r) => r[0] >= s.bars[0] && r[0] <= s.bars[1]), P = R.filter((r) => !(r[8] & 16)), good = P.filter((r) => !(r[8] & 3) && r[2] < 2 && (r[3] ?? 0) < 2).length, on = P.length >= 0.75 * R.length; return { ar: s.ar, n: P.length, good, on, ok: on && good >= 0.8 * P.length }; }); }
/** Where to begin, by what was carried without a gap from the first part on. It is a proposal: the player decides. */
export function startLevel(P: PartOf[]): { id: 'new' | 'mid' | 'adv'; ar: string; why: string } { let k = 0; while (k < P.length && P[k].ok) k++; const id = k >= 5 ? 'adv' : k >= 3 ? 'mid' : 'new', miss = P[k]; return { id, ar: { new: 'مبتدئ', mid: 'متوسط', adv: 'متقدم' }[id], why: miss ? (miss.on ? '«' + miss.ar + '»: ' + miss.good + ' من ' + miss.n + ' كما ينبغي. المطلوب أربع من كل خمس.' : 'توقفت قبل «' + miss.ar + '».') : 'عزفت الأجزاء الخمسة كما ينبغي.' }; }

/* ---------- the way through the curriculum ---------- */
export type UnitState = 'done' | 'open' | 'skip' | 'new';
/** How far each unit has come. Those far below what the films show may be passed over: they are not asked for, and stay open to whoever wants them. */
export interface FieldWay { id: FieldId; units: { u: Unit; state: UnitState; /** 0 to 1 */ p: number }[]; done: number; next: Unit | null; /** the level at which one begins here */ enter: 1 | 2 | 3 | 4 }
export const enterAt = (v: number | null): 1 | 2 | 3 | 4 => (v == null || v < 70 ? 1 : v < 82 ? 2 : v < 91 ? 3 : 4);
/** The state of a unit: a round of questions that was passed, or an exercise that a film has closed, in whatever maqam. */
export function unitState(u: Unit, drills: Drill[], ear: Result[]): { state: 'done' | 'open' | 'new'; p: number } {
  if (u.quiz) { const L = ear.filter((r) => r.unit === u.id); return L.some((r) => r.pass) ? { state: 'done', p: 1 } : L.length ? { state: 'open', p: Math.min(0.9, Math.max(...L.map(ofEar)) / 100) } : { state: 'new', p: 0 }; }
  const D = drills.filter((d) => d.unit === u.id); if (D.some((d) => d.status === 'done')) return { state: 'done', p: 1 }; const p = Math.max(0, ...D.map((d) => (d.tries.length || d.bpm > d.start ? Math.max(0.1, Math.min(0.9, (d.bpm - d.start) / Math.max(1, d.target - d.start))) : 0))); return { state: D.some((d) => d.tries.length || d.status === 'open') ? 'open' : 'new', p };
}
export function wayOf(f: FieldId, p: Profile, drills: Drill[], ear: Result[]): FieldWay {
  const S = SKILLS8.filter((s) => s.fields[0] === f || (f === 'rhythm' && s.id === 'time') || (f === 'modulate' && s.id === 'maqam')).map((s) => p.skills.find((x) => x.id === s.id)!.v).filter((v): v is number => v != null), low = S.length && !['ear', 'music', 'modulate', 'rhythm'].includes(f) ? Math.min(...S) : null, enter = p.from === 'none' ? 1 : enterAt(low), units = unitsOf(f).map((u) => { const q = unitState(u, drills, ear); return { u, p: q.p, state: (q.state === 'new' && u.lvl < enter ? 'skip' : q.state) as UnitState }; }), top = Math.max(-1, ...units.map((x, i) => (x.state === 'done' ? i : -1)));
  return { id: f, units, done: units.filter((x) => x.state === 'done').length, next: units.find((x, i) => i > top && x.state === 'open')?.u || units.find((x, i) => i > top && x.state === 'new')?.u || units.find((x) => x.state === 'open' || x.state === 'new')?.u || null, enter };
}
export interface Advice { field: FieldId; unit: Unit; why: string; v: number | null }
/** What to work on, the most needed first: what the films show to be weakest, then what a beginner learns first. Each with the number that calls for it. */
export function adviceOf(p: Profile, kinds: Kinds | null, drills: Drill[], ear: Result[], n = 4, /** the last film, whose measurements stand behind the numbers */ last: Grade | null = null): Advice[] {
  const out: Advice[] = [], put = (f: FieldId, why: string, v: number | null) => { if (out.length >= n || out.some((a) => a.field === f)) return; const w = wayOf(f, p, drills, ear); if (w.next) out.push({ field: f, unit: w.next, why, v }); };
  // the reason names what weighs on this side, with its measurement: the kind of mistake that belongs to it, or the weakest of the things that were measured
  const kindOf: Partial<Record<SkillId, KindId>> = { notes: 'pitch', maqam: 'pitch', time: 'time', moves: 'move', stroke: 'stroke' }, because = (s: Skill): string => { const k = kinds?.L.find((x) => x.id === kindOf[s.id] && x.n > 0), low = s.c.flatMap((c) => { const x = last?.items.find((q) => q.id === c); return x?.v != null && x.ev.length ? [x] : []; }).sort((a, b) => a.v! - b.v!)[0]; if (s.id === 'stroke' && k && kinds && k.n > 0.05 * kinds.notes) return k.say; if (low && (s.id === 'stroke' || s.id === 'voice' || s.id === 'speed') && low.v! < 88) return low.ev.slice(0, s.id === 'voice' ? 2 : 1).join(' '); return k?.say || (low && low.v! < 88 ? low.ev[0] : s.what + '.'); };
  if (p.from !== 'none') for (const s of p.weak) { const gone = s.id === 'notes' && kinds ? kinds.L.find((x) => x.id === 'stroke')! : null, lost = !!gone && gone.n > (kinds!.L.find((x) => x.id === 'pitch')?.n || 0); /* notes that are missing are not looked for on the neck */ put(lost ? 'pick' : s.fields[0], s.ar + ' ' + s.v + ' من 100. ' + (lost ? gone!.say : because(s)), s.v); }
  const down = p.skills.filter((s) => s.ch.state === 'down').sort((a, b) => a.ch.d! - b.ch.d!); down.forEach((s) => put(s.fields[0], s.ar + ' تراجع من ' + s.ch.was + ' إلى ' + s.ch.now + '.', s.v));
  if (p.from !== 'none') p.skills.filter((s) => s.v != null && s.v < 90).sort((a, b) => a.v! - b.v!).forEach((s) => put(s.fields[0], s.ar + ' ' + s.v + ' من 100، وهو أدنى ما بقي.', s.v));
  for (const f of ['pick', 'ear', 'exact', 'maqam', 'steps', 'rhythm', 'phrase', 'speed', 'modulate', 'music'] as FieldId[]) put(f, p.from === 'none' ? fieldOf(f).aim + '.' : 'لم يظهر في فيديوهاتك بعد. ' + fieldOf(f).aim + '.', null); return out;
}

/* ---------- the board: days, weeks and months ---------- */
export interface Span { sec: number; days: number; films: number; exercises: number; ear: number; /** means of the films in it */ notes: number | null; time: number | null; total: number | null }
const dayOf = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export function spanOf(o: { sessions: Session[]; takes: TakeRec[]; drills: Drill[]; ear: Result[] }, from: number, to: number): Span {
  const inn = (t: number) => t >= from && t < to, S = o.sessions.filter((s) => inn(s.ts)), T = o.takes.filter((t) => !t.drill && inn(t.ts)), av = (v: (number | null | undefined)[]) => { const q = v.filter((x): x is number => x != null); return q.length ? Math.round(mean(q)) : null; }, by = new Map<number, number>(); S.forEach((s) => by.set(dayOf(s.ts), (by.get(dayOf(s.ts)) || 0) + s.sec));
  return { sec: S.reduce((a, s) => a + s.sec, 0), days: [...by.values()].filter((x) => x >= 60).length, films: T.length, exercises: o.drills.filter((d) => d.status === 'done' && inn(d.tries[d.tries.length - 1]?.ts || 0)).length, ear: o.ear.filter((r) => inn(r.ts)).length, notes: av(T.map((t) => ofFilm(t, skillInfo('notes')))), time: av(T.map((t) => ofFilm(t, skillInfo('time')))), total: av(T.map((t) => totalOf(t))) };
}
/** The last days, each with what was practised in it. */
export function daysOf(ss: Session[], n: number, now = Date.now()): { ts: number; sec: number }[] { const by = new Map<number, number>(); ss.forEach((s) => by.set(dayOf(s.ts), (by.get(dayOf(s.ts)) || 0) + s.sec)); return Array.from({ length: n }, (_, i) => { const d = new Date(dayOf(now)); d.setDate(d.getDate() - (n - 1 - i)); return { ts: d.getTime(), sec: by.get(d.getTime()) || 0 }; }); }
/** How far each maqam is mastered: what the films say of its degrees, and the units that were passed in it. */
export interface MaqamWay { id: string; score: number | null; n: number; ch: Change; weak: string; units: number; last: number }
export function maqamsOf(takes: TakeRec[], drills: Drill[]): MaqamWay[] {
  const L = maqamLevels(takes, []), ids = [...new Set([...L.map((x) => x.id), ...drills.filter((d) => d.unit && d.maqam && (d.tries.length || d.status === 'done')).map((d) => d.maqam!)])]; return ids.map((id) => { const x = L.find((q) => q.id === id), D = drills.filter((d) => d.unit && d.maqam === id); return { id, score: x?.score ?? null, n: x?.n || 0, ch: change((x?.trail || []).map((p) => ({ ...p, pid: '' }))), weak: x?.weak || '', units: new Set(D.filter((d) => d.status === 'done').map((d) => d.unit)).size, last: Math.max(x?.last || 0, ...D.map((d) => d.tries[d.tries.length - 1]?.ts || 0)) }; }).sort((a, b) => b.last - a.last);
}
/** The units of the curriculum that are written in a maqam. */
export const UNITS_IN_MAQAM = UNITS.filter((u) => fieldOf(u.field).inMaqam && u.goal).length;
export { FIELDS, unitById };
