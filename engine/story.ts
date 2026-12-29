/* The cumulative report: what a stretch of time has changed, for the player himself or for his teacher. Every line is worked out from his films, from his practice and from his exercises.
   Better and worse are said only where the difference is larger than the usual scatter between two films (coach.ts); where there is too little to compare, the report says so and draws no conclusion. */
import { type FactId, type BodyReport, FACT_AR, NEED } from './body.ts';
import { CHANGE_AR, type Change, type Profile, change, kindsOf, profileOf, spanOf } from './coach.ts';
import type { Result } from './quiz.ts';
import type { Course } from './tuner.ts';
import type { Drill } from './drills.ts';
import { DAY, SPOT_AR, type Session, type TakeRec, byPiece, faults, totalOf } from './progress.ts';
import { maqamLevels } from './mastery.ts';
import { maqamInfo } from './maqam.ts';

/** One habit of sitting or moving, followed from film to film. */
export interface Habit { id: FactId; ar: string; /** in the last film that showed it */ v: number; is: 'good' | 'fair' | 'work'; value: string; n: number; ch: Change; pts: { ts: number; v: number; pid: string; id: string }[] }
const isOf = (id: FactId, v: number): Habit['is'] => (v >= NEED[id][0] ? 'good' : v < NEED[id][1] ? 'work' : 'fair');
/** The habits that the films have shown, those that need work first. A habit that is only described has no better and no worse. */
export function habitsOf(takes: Pick<TakeRec, 'id' | 'ts' | 'pid' | 'body'>[]): Habit[] {
  const m = new Map<FactId, { ts: number; v: number; pid: string; id: string; value: string }[]>(); for (const t of [...takes].sort((a, b) => a.ts - b.ts)) for (const f of (t.body as BodyReport | null | undefined)?.facts || []) if (f.is !== 'told') m.set(f.id, [...(m.get(f.id) || []), { ts: t.ts, v: f.v, pid: t.pid, id: t.id, value: f.value }]);
  const rank = { work: 0, fair: 1, good: 2 }; return [...m].map(([id, L]): Habit => { const z = L[L.length - 1]; return { id, ar: FACT_AR[id], v: z.v, is: isOf(id, z.v), value: z.value, n: L.length, ch: change(L), pts: L.map(({ value: _, ...p }) => p) }; }).sort((a, b) => rank[a.is] - rank[b.is] || a.v - b.v);
}

export interface Line { ar: string; /** the word at its end */ tag?: string; tone?: 'ok' | 'mid' | 'bad' | '' }
export interface Chapter { id: 'sum' | 'skills' | 'faults' | 'body' | 'maqams' | 'pieces' | 'work' | 'next' | 'limits'; ar: string; lines: Line[] }
export interface Story { from: number; to: number; films: number; /** enough films to speak of a change */ enough: boolean; chapters: Chapter[] }
export interface Archive0 { takes: TakeRec[]; sessions: Session[]; drills: Drill[]; ear: Result[]; courses: Pick<Course, 'i' | 'ar' | 'freq'>[]; a4?: number; /** what the coach would do next, in his own words */ next?: { ar: string; why: string }[] }
const q = (s: string) => (/[«»]/.test(s) ? s : '«' + s + '»'), /** a sentence with its end */ dot = (s: string) => (/[.؟!…]$/.test(s.trim()) ? s.trim() : s.trim() + '.'), many = (n: number, one: string, two: string, few: string, lots: string) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + lots);
const tone = (c: Change): Line['tone'] => (c.state === 'up' ? 'ok' : c.state === 'down' ? 'bad' : ''), moved = (c: Change) => (c.state === 'few' ? '' : c.state === 'flat' ? (c.other ? ' على مقطوعات أخرى، فلا مقارنة' : ' كما كان') : ' كان ' + c.was);
/** The report from one day to another. */
export function storyOf(a: Archive0, from: number, to: number): Story {
  const inn = (ts: number) => ts >= from && ts < to, T = a.takes.filter((t) => !t.drill && t.mk && inn(t.ts)).sort((x, y) => x.ts - y.ts), out: Chapter[] = [], put = (id: Chapter['id'], ar: string, lines: Line[]) => { if (lines.length) out.push({ id, ar, lines }); }, S = spanOf({ sessions: a.sessions, takes: a.takes, drills: a.drills, ear: a.ear }, from, to), P: Profile = profileOf({ takes: T, ear: a.ear.filter((r) => inn(r.ts)), now: to }), enough = T.length >= 4;
  const days = Math.max(1, Math.round((to - from) / DAY)), first = T[0], last = T[T.length - 1];
  put('sum', 'في هذه المدة', [
    { ar: S.days ? 'تدربت ' + many(S.days, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً') + ' من ' + days + '، ومجموعها ' + many(Math.round(S.sec / 60), 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة') + '.' : 'لا تدريب مسجلاً في هذه المدة.' },
    ...(T.length ? [{ ar: many(T.length, 'فيديو واحد قُيّم', 'فيديوان قُيّما', 'فيديوهات قُيّمت', 'فيديو قُيّم') + ' على ' + many(new Set(T.map((t) => t.pid)).size, 'مقطوعة واحدة', 'مقطوعتين', 'مقطوعات', 'مقطوعة') + '، من ' + totalOf(first) + ' في أولها إلى ' + totalOf(last) + ' في آخرها.' }] : [{ ar: 'لا فيديو مقيّماً في هذه المدة، فلا حكم على العزف.' }]),
    ...(S.exercises ? [{ ar: many(S.exercises, 'تمرين واحد أُتقن', 'تمرينان أُتقنا', 'تمارين أُتقنت', 'تمريناً أُتقن') + '.' }] : []),
    ...(P.from === 'films' ? [{ s: P.tech, ar: 'المهارة التقنية' }, { s: P.music, ar: 'المهارة الموسيقية' }].flatMap(({ s, ar }): Line[] => (s.v == null ? [] : [{ ar: ar + ' ' + s.v + ' من 100، ' + s.word + '.' + (s.ch.state === 'up' || s.ch.state === 'down' ? moved(s.ch) + '.' : ''), tag: CHANGE_AR[s.ch.state], tone: tone(s.ch) }])) : [])]);
  put('skills', 'المهارات', P.skills.filter((s) => s.v != null && (P.from === 'films' || s.id === 'ear')).map((s): Line => ({ ar: s.ar + ': ' + s.v + (s.ch.state === 'up' || s.ch.state === 'down' ? '،' + moved(s.ch) : ''), tag: CHANGE_AR[s.ch.state], tone: tone(s.ch) })));
  if (T.length) {
    const h = Math.floor(T.length / 2), B = kindsOf(T.slice(-Math.max(1, h)), a.courses, a.a4), A = h ? kindsOf(T.slice(0, h), a.courses, a.a4) : null, rate = (K: NonNullable<typeof B>, id: string) => Math.round((1000 * K.L.find((x) => x.id === id)!.n) / Math.max(1, K.notes)) / 10, F = faults(a.takes.filter((t) => !t.drill && t.ts < to), null).filter((f) => inn(f.lastTs)), rep = F.filter((f) => f.state === 'rep'), fix = F.filter((f) => f.state === 'fix');
    put('faults', 'الأخطاء', [...(B ? B.L.map((x): Line => { const v = rate(B, x.id), was = A ? rate(A, x.id) : null, d = was == null ? 0 : v - was; return { ar: x.ar + ': ' + v + ' في كل 100 نغمة' + (was != null && Math.abs(d) >= 1.5 ? '، كانت ' + was : ''), ...(was == null ? {} : Math.abs(d) >= 1.5 ? { tag: d < 0 ? 'أقل' : 'أكثر', tone: d < 0 ? 'ok' as const : 'bad' as const } : { tag: 'كما كانت', tone: '' as const }) }; }) : []),
      ...rep.slice(0, 4).map((f): Line => ({ ar: f.title + '، في ' + f.bad + ' من ' + many(f.seen, 'تقييم', 'تقييمين', 'تقييمات', 'تقييماً') + '.', tag: SPOT_AR.rep, tone: 'bad' })), ...fix.slice(0, 4).map((f): Line => ({ ar: f.title + '.', tag: SPOT_AR.fix, tone: 'ok' }))]);
  }
  const H = habitsOf(T); put('body', 'الجلسة واليدان', H.map((x): Line => ({ ar: x.ar + ': ' + x.v + '% في آخر فيديو أظهره' + (x.ch.state === 'up' || x.ch.state === 'down' ? '،' + moved(x.ch) + '%' : '') + '.', tag: x.ch.state === 'few' ? { good: 'سليم', fair: 'انتبه إليه', work: 'يحتاج إلى تمرين' }[x.is] : CHANGE_AR[x.ch.state], tone: x.ch.state === 'few' ? ({ good: 'ok', fair: 'mid', work: 'bad' } as const)[x.is] : tone(x.ch) })));
  put('maqams', 'المقامات', maqamLevels(T, []).slice(0, 6).map((m): Line => { const c = change(m.trail.map((p) => ({ ...p, pid: m.id }))); return { ar: 'مقام ' + (maqamInfo(m.id)?.ar || m.id) + ': ' + m.score + (m.weak ? '، أضعف درجة فيه ' + m.weak : '') + '.', tag: CHANGE_AR[c.state], tone: tone(c) }; }));
  put('pieces', 'المقطوعات', byPiece(T).slice(0, 8).map((b): Line => ({ ar: q(b.title) + ': ' + (b.n > 1 ? 'من ' + b.first + ' إلى ' + b.last + '، والأفضل ' + b.best : b.last + ' في تقييم واحد') + (b.top ? '، متقنة حتى سرعة ' + b.top : '') + '.', ...(b.n > 1 ? { tag: b.last - b.first > 3 ? 'صعدت' : b.last - b.first < -3 ? 'نزلت' : 'كما كانت', tone: b.last - b.first > 3 ? 'ok' as const : b.last - b.first < -3 ? 'mid' as const : '' as const } : {}) })));
  put('work', 'نقاط الضعف الآن', [...P.weak.slice(0, 3).map((s): Line => ({ ar: s.ar + ': ' + s.v + ' من 100. ' + dot(s.what) })), ...H.filter((x) => x.is === 'work').slice(0, 3).map((x): Line => ({ ar: x.ar + ': ' + x.value + '.' }))]);
  put('next', 'ما تعمل عليه بعد هذا', (a.next || []).slice(0, 4).map((n): Line => ({ ar: dot(n.ar) + ' ' + dot(n.why) })));
  put('limits', 'حدود هذا التقرير', [...(!T.length ? [] : enough ? [] : [{ ar: 'أقل من أربعة فيديوهات: تُذكر الأرقام، ولا يُحكم على تحسن أو تراجع.' }]), ...(T.length && !T.some((t) => t.body) ? [{ ar: 'لم تُفحص الجلسة في فيديوهات هذه المدة.' }] : []), { ar: 'كل رقم هنا من فيديو أو من تمرين أو من سجل التدريب، ولا شيء مقدَّر. «يتحسن» و«يتراجع» لا يُكتبان إلا إذا كان الفرق أكبر من تفاوتك المعتاد.' }]); return { from, to, films: T.length, enough, chapters: out };
}
/** The report as plain text, for a message or a file. */
export const storyText = (s: Story, name: string, day: (t: number) => string): string => ['التقرير التراكمي' + (name ? ': ' + name : ''), 'من ' + day(s.from) + ' إلى ' + day(s.to - 1), '', ...s.chapters.flatMap((c) => [c.ar, ...c.lines.map((l) => '• ' + l.ar + (l.tag ? ' (' + l.tag + ')' : '')), ''])].join('\n');
