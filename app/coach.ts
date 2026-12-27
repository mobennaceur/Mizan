/* What the coach knows, worked out once for every page: how the player stands, of which kind his mistakes are, what he should do next, and the units of the curriculum written for his strings and in the maqam of his exercises. */
import { computed } from '@preact/signals';
import { counted, courses, curPiece, drills, pieceById, pieces, quiz, saveDrill, scoreOf, sessions, settings, takes } from './store.ts';
import { factsOf, lookOf } from './look.ts';
import { gradeNow, markNow } from './level.ts';
import { go } from './nav.ts';
import { toast } from './ui/kit.tsx';
import { type FieldWay, adviceOf, kindsOf, maqamsOf, profileOf, spanOf, wayOf } from '../engine/coach.ts';
import { type FieldId, type Own, type Unit, FIELDS, drillOf, fieldOf } from '../engine/course.ts';
import { type MaqamInfo, type Tonic, degreesOn, maqamInfo, seat, tonicKey, tonicsFor } from '../engine/maqam.ts';
import type { Drill } from '../engine/drills.ts';

/** The films that say something about the player: whole evaluations of pieces, never those of exercises. */
export const real = computed(() => counted.value.filter((t) => !t.drill && markNow(t)));
/** The film of the first test, the last one when it was made more than once. */
export const startFilm = computed(() => takes.value.filter((t) => t.drill === 'start' && markNow(t)).sort((a, b) => b.ts - a.ts)[0] || null);
export const profile = computed(() => profileOf({ takes: real.value, start: startFilm.value, ear: quiz.value }));
/** What the coach speaks about: the last five evaluations, or the first test where there is none. */
export const spoken = computed(() => (real.value.length ? real.value.slice(0, 5) : startFilm.value ? [startFilm.value] : []));
export const kinds = computed(() => (spoken.value.length ? kindsOf(spoken.value, courses.value, settings.value.a4) : null));
export const advice = computed(() => adviceOf(profile.value, kinds.value, drills.value, quiz.value, 4, spoken.value[0] ? gradeNow(spoken.value[0]) : null));
export const ways = computed((): FieldWay[] => FIELDS.map((f) => wayOf(f.id, profile.value, drills.value, quiz.value)));
export const mastered = computed(() => maqamsOf(counted.value, drills.value));
export const span = (from: number, to: number) => spanOf({ sessions: sessions.value, takes: counted.value, drills: drills.value, ear: quiz.value }, from, to);
/** The exercises that come from mistakes, without the units of the curriculum. */
export const remedies = computed(() => drills.value.filter((d) => !d.unit));

/** The maqam of the exercises: the one that was chosen, else that of the piece at hand, else rast. */
export const exAt = computed((): { m: MaqamInfo; t: Tonic; own: boolean; from: string } => {
  const s = settings.value, on = (m: MaqamInfo, k: string) => seat(tonicsFor(m).find((q) => tonicKey(q) === k) || m.home), c = maqamInfo(s.exMaq); if (c) return { m: c, t: on(c, s.exTon), own: true, from: '' };
  const p = pieceById(curPiece.value) || pieces.value[0], f = p && factsOf(p); if (p && f?.maqam) return { m: f.maqam, t: on(f.maqam, lookOf(p)?.maqam?.tonic || ''), own: false, from: p.title }; const r = maqamInfo('rast')!; return { m: r, t: seat(r.home), own: false, from: '' };
});
export const exName = (x = exAt.value) => x.m.ar + ' على ' + degreesOn(x.m, 'up', x.t)[0].ar;
const library = (): Own[] => pieces.value.flatMap((p) => { const piece = scoreOf(p); return piece?.measures.length ? [{ id: p.id, title: p.title, piece, maqam: factsOf(p).maqam?.id || null }] : []; });
/** The unit as it is written now. One that was begun before stays as it was: its tries belong to those notes. */
export function writeUnit(u: Unit, o: { rhythm?: string } = {}): Drill | null {
  const { m, t } = exAt.value, d = drillOf(u, { courses: courses.value, a4: settings.value.a4, maqam: m, tonic: t, ...o }, u.field === 'music' ? library() : []), was = d && drills.value.find((q) => q.id === d.id); return !d ? null : was?.tries.length || was?.status === 'done' ? was : { ...d, ts: was?.ts || d.ts };
}
/** Why a unit cannot be written here, in words that say what to do. */
export const cannot = (u: Unit): string => (u.field === 'music' ? 'هذه الوحدة من جمل مقطوعاتك. أضف مقطوعة إلى المكتبة أولاً.' : u.field === 'modulate' ? 'ليس لمقام ' + exAt.value.m.ar + ' تحويل مكتوب من هذا النوع في الجدول. اختر مقاماً آخر للتمارين.' : 'لا تُكتب هذه الوحدة على ضبط عودك الحالي.');
/** Opens a unit: questions for the ear on their own page, everything else as an exercise. */
export async function openUnit(u: Unit | null | undefined, o: { rhythm?: string } = {}): Promise<void> { if (!u) return; if (u.quiz) { go('quiz/' + u.id); return; } const d = writeUnit(u, o); if (!d) { toast(cannot(u), 5200); return; } if (drills.value.find((q) => q.id === d.id) !== d) await saveDrill(d); go('drill/' + d.id); }
/** What a unit asks for, in a sentence. */
export const fieldAr = (id: FieldId) => fieldOf(id).ar;
