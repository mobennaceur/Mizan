/* The evaluation as the whole app reads it: what each film was worth by the thirteen criteria, the level that the films have shown, and what leads to the next one.
   Only films that the player uploaded count. What the microphone hears helps while he practises and never enters here. */
import { computed, effect } from '@preact/signals';
import { counted, courses, ready, saveTake, settings, takes } from './store.ts';
import { type Ear, type Grade, gradeOf } from '../engine/criteria.ts';
import { MARK_V, type Mark, type Rank, climb, filmsOf } from '../engine/levels.ts';
import { type TakeRec, totals } from '../engine/progress.ts';
import { work } from './work.ts';

export const myEar = (): Ear => ({ courses: courses.value, a4: settings.value.a4 });
export const markNow = (t: TakeRec): Mark | null => (t.mk?.v === MARK_V ? t.mk : null);
totals.of = (t) => (t.drill ? null : markNow(t)?.total ?? null) ?? t.sm?.score ?? null;
/** The criteria of a take with everything they rest on, by the strings as they were tuned when it was evaluated. */
export const gradeNow = (t: TakeRec): Grade => gradeOf(t, t.mk?.ear || myEar());
/** What the player said of himself is where the ladder begins. The two highest levels cannot be declared, only shown. */
const SAID: Record<string, Rank> = { new: 1, mid: 2, adv: 3 };
export const films = computed(() => filmsOf(counted.value, markNow)), climbNow = computed(() => climb(films.value, SAID[settings.value.level] || 1));
/** Evaluations from before the criteria. They are judged by them too, one after the other, in the background. */
export const waiting = computed(() => takes.value.filter((t) => !t.drill && !t.half && !markNow(t)).length);
let busy = false;
async function catchUp(): Promise<void> {
  if (busy) return; busy = true; try { for (;;) { const t = ready.value && takes.value.find((x) => !x.drill && !x.half && !markNow(x)); if (!t) break; let mk: Mark; try { mk = await work<Mark>('mark', { t, ear: myEar(), a4: settings.value.a4, kor: t.kor || settings.value.kor }); } catch (e) { console.warn('mark', e); mk = { v: MARK_V, total: null, cover: 0, n: 0, enough: false, c: {}, hard: 0, load: 0, ear: { courses: [] } }; } const now = takes.value.find((x) => x.id === t.id); if (now && !markNow(now)) await saveTake({ ...now, mk }); } } finally { busy = false; }
}
effect(() => { if (ready.value && waiting.value) setTimeout(catchUp, 900); });
