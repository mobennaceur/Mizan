/* The strokes of what was played: from a recording without a sheet, or from an evaluated take. The film is read only when the player wants it, and only once. */
import { type HearRec, courses, hearById, saveHear, saveTake, settings, takes, videoBlob } from './store.ts';
import type { TakeRec } from '../engine/progress.ts';
import { type Course } from '../engine/tuner.ts';
import { placeOf } from '../engine/errors.ts';
import { parse, performance as perform, writtenCents } from '../engine/score.ts';
import { linesOfTake } from './look.ts';
import { type StrokeNote, fewer, instants, readHands } from '../engine/hands.ts';
import { type Glimpse, type Habit, type Hit, type Passage, type Slur, type Stroke, type Way, decide, habitOf, passages, pulseOf, quiet, slursOf } from '../engine/plectrum.ts';
import { nearest } from '../engine/verdict.ts';
import { sayrOfHear, verdictOf } from './hear.ts';
import { signal } from '@preact/signals';

/** What the player set by hand, by the moment of the stroke in thousandths of a second. */
export type Fix = Record<string, Way | 'n'>;
export interface Played { S: Stroke[]; P: Passage[]; B: Habit; bpm: number | null; film: Glimpse[]; slurs: Slur[]; name: (c: number) => string; /** the passages are the phrases of the melody, each with its number there */ phr?: number[] }
export const keyOf = (t: number) => String(Math.round(t * 1000));
const strings = () => { const C = courses.value, ord = [...C].sort((a, b) => a.freq - b.freq).map((c) => c.i); return { C, rank: (c: number) => ord.indexOf(c), name: (c: number) => 'وتر ' + (C.find((x: Course) => x.i === c)?.ar || '') }; };
/** The nearest written name of a sound, half flats included. */
export const soundName = (c: number | null) => (c == null ? '' : nearest(c));
function put(H: Hit[], film: Glimpse[], fix: Fix, o: { cuts?: number[]; ends?: string[]; slurs?: Slur[] }): Omit<Played, 'bpm'> {
  const { rank, name } = strings(), own: Record<number, Way | 'n'> = {}; H.forEach((h, i) => { const f = fix[keyOf(h.t)]; if (f) own[i] = f; }); const S = decide(H, { film, own, rank }), lift = Object.fromEntries(film.map((g) => [g.i, g.lift])), P = passages(S, { rank, name, lift, slurs: o.slurs, cuts: o.cuts, ends: o.ends, note: soundName }); return { S, P, B: habitOf(S, P), film, slurs: o.slurs || [], name };
}
const kept = new Map<string, { k: string; r: Played }>(), once = (id: string, k: string, f: () => Played): Played => { const c = kept.get(id); if (c?.k === k) return c.r; const r = f(); if (kept.size > 12) kept.clear(); kept.set(id, { k, r }); return r; };
/** The strokes heard in a recording. */
export function strokesOfHear(h: HearRec): Played | null {
  if (!h.H?.length) return null; return once(h.id, [h.H.length, h.G?.length || 0, JSON.stringify([h.fix, h.cuts, h.own]), settings.value.tuning].join('|'), () => {
    let H: Hit[] = h.H!.map(([t, c, lv]) => ({ t, c: c < 0 ? null : c, lv, course: c < 0 ? null : placeOf(c, courses.value, settings.value.a4)?.course ?? null })), film: Glimpse[] = (h.G || []).map(([i, v, lift]) => ({ i: i!, v: v!, lift })); const still = quiet(H, film); if (still.size) { const at = new Map<number, number>(); let k = 0; H.forEach((_, i) => { if (!still.has(i)) at.set(i, k++); }); film = film.filter((g) => at.has(g.i)).map((g) => ({ ...g, i: at.get(g.i)! })); H = H.filter((_, i) => !still.has(i)); }
    const pl = pulseOf(H); if (pl) H.forEach((x, i) => { x.beat = pl.beat[i]; });
    // the passages are the phrases of the melody, where it has any: a stroke is judged in the phrase it belongs to
    const v = verdictOf(h), y = v && sayrOfHear(h, v), cuts: number[] = [], ends: string[] = [], phr: number[] = []; if (y && y.lines.length > 1) { let k = 0; y.lines.forEach((l, i) => { while (k < H.length && H[k].t < l.t0 - 0.09) k++; if (k >= H.length || cuts[cuts.length - 1] === k) return; cuts.push(k); phr.push(i); ends.push((l.close === 'home' ? 'القرار ' : l.close === 'mid' ? 'الغمّاز ' : '') + (l.close === 'high' ? 'الجواب' : l.end.ar)); }); if (cuts.length) cuts[0] = 0; }
    return { ...put(H, film, h.fix || {}, { cuts: cuts.length > 1 ? cuts : undefined, ends, slurs: slursOf(h.T.map(([t, d, c]) => ({ t, d, c })), H) }), bpm: pl?.bpm ?? null, phr: cuts.length > 1 ? phr : undefined }; });
}
/** The strokes of an evaluated take: the notes of the sheet that were heard, and what was struck besides them. */
export function strokesOfTake(t: TakeRec): Played | null {
  if (!t.n?.some((r) => r[9] != null)) return null; return once(t.id, [t.n.length, t.hands?.look?.length ?? t.hands?.strokes?.length ?? 0, JSON.stringify([t.fix || 0, linesOfTake(t).map((x) => x.from)]), settings.value.tuning].join('|'), () => {
    const { piece } = parse(t.text, true), E = perform(piece, t.plan || { mode: 'full' }).events, beat = piece.meter[1] === 8 ? (piece.meter[0] % 3 === 0 && piece.meter[0] > 3 ? 72 : 0) : 192 / piece.meter[1], ends = linesOfTake(t), of = (mi: number) => ends.findIndex((p) => mi >= p.from && mi <= p.to), L: (Hit & { e: number | null })[] = [];
    t.n.forEach((r, i) => { const e = E[i]; if (!e || r[9] == null || r[8] & 17) return; const c = writtenCents(e) + (piece.transpose ?? -12) * 100; L.push({ e: i, t: r[9], c, lv: r[10] ?? 0, course: placeOf(c, courses.value, settings.value.a4)?.course ?? null, beat: beat ? Math.round(((e.tick % beat) / beat) * 100) / 100 : null, at: { mi: e.mi, ni: e.ni }, mark: e.pick }); });
    (t.ex || []).forEach((x) => { if (!L.some((h) => Math.abs(h.t - x.t) < 0.06)) L.push({ e: null, t: x.t, c: x.cents, lv: 0, course: placeOf(x.cents, courses.value, settings.value.a4)?.course ?? null, beat: null }); }); L.sort((a, b) => a.t - b.t);
    const at = new Map<number, number>(); L.forEach((h, k) => { if (h.e != null) at.set(h.e, k); }); const film: Glimpse[] = (t.hands?.look || (t.hands?.strokes || []).map(([i, d]: [number, Way]) => [i, d === 'd' ? 1 : -1, null])).filter((g: any[]) => at.has(g[0])).map(([i, v, lift]: [number, number, number | null]) => ({ i: at.get(i)!, v, lift }));
    const cuts: number[] = []; let was = -2, mi = -1; L.forEach((h, k) => { if (!h.at) return; const p = of(h.at.mi); if (p !== was || h.at.mi < mi) cuts.push(k); was = p; mi = h.at.mi; }); if (cuts.length) cuts[0] = 0; return { ...put(L, film, t.fix || {}, { cuts }), bpm: Math.round(t.bpm) }; });
}

/* ---------- the film ---------- */
/** The hands are looked at while other screens are open. */
export const looking = signal<{ id: string; p: number } | null>(null); const stop = { on: false };
export const enough = () => { stop.on = true; };
/** What the film shows at one stroke: its number, the speed of the hand, how far it came back up. */
type Look = [number, number, number | null];
/** Time for one look, in ms. It runs beside everything else and can be stopped, so it may take longer than the look inside an evaluation, for which the player waits. */
const PATIENCE = 240000;
/** Looks at the plectrum hand at the strokes that were not looked at before. A slow phone does a part of them, and the rest when it is asked again. */
async function see(id: string, f: Blob, notes: StrokeNote[], dur: number, had: Look[]): Promise<{ G: Look[]; hs: string }> {
  const done = new Set(had.map((g) => g[0])), rest = notes.filter((n) => !done.has(n.i)), todo = had.length && rest.length > 7 ? rest : notes; let G = had, hs = ''; looking.value = { id, p: 0 }; stop.on = false;
  try {
    const { trackHands } = await import('./vision/track.ts'), { times } = instants(todo, dur, 400, 2), r = await trackHands(f, times, (max) => fewer(todo, dur, max), (p) => { looking.value = { id, p }; }, stop, PATIENCE), R = readHands(r.frames, todo, { aspect: r.aspect, leftHanded: settings.value.left }), fresh: Look[] = R.strokes.map((s) => [s.i, Math.round(s.v * 100) / 100, s.lift ?? null]), now = new Set(fresh.map((g) => g[0]));
    G = [...had.filter((g) => !now.has(g[0])), ...fresh].sort((a, b) => a[0] - b[0]); if (!R.ok.pick && !stop.on) hs = R.unsaid[0] || 'يد الريشة لا تظهر بوضوح في هذا الفيديو.';
  } catch (e: any) { console.warn('hands: ' + (e?.message || e)); hs = e?.message === 'slow' ? 'فحص اليد بطيء جداً على هذا الجهاز، فتُرك. الحكم هنا من الصوت وحده.' : 'تعذّر فحص اليد في هذا الفيديو. الحكم هنا من الصوت وحده.'; } finally { looking.value = null; }
  return { G, hs };
}
export async function lookAt(h: HearRec, film?: Blob | null): Promise<void> {
  const f = film || (await videoBlob(h.vid)); if (!f || !h.H?.length || looking.value) return; const notes = h.H.map(([t, c], i): StrokeNote => ({ i, mi: 0, ni: i, bar: 0, t, dur: 24, pick: null, course: c < 0 ? null : placeOf(c, courses.value, settings.value.a4)?.course ?? null })), { G, hs } = await see(h.id, f, notes, h.dur, (h.G || []) as Look[]), n = hearById(h.id); if (n) await saveHear({ ...n, G, hs });
}
export async function lookTake(t: TakeRec): Promise<void> {
  const f = await videoBlob(t.vid), D = strokesOfTake(t); if (!f || !D || looking.value) return; const E = perform(parse(t.text, true).piece, t.plan || { mode: 'full' }).events, off = t.off || 0, notes = t.n.map((r, i): StrokeNote | null => { const e = E[i]; return !e || r[9] == null || r[8] & 17 ? null : { i, mi: e.mi, ni: e.ni, bar: e.bar, t: r[9] - off, dur: 24, pick: e.pick, course: null }; }).filter((x): x is StrokeNote => !!x), { G, hs } = await see(t.id, f, notes, t.duration - off, (t.hands?.look || []) as Look[]), n = takes.value.find((x) => x.id === t.id); if (n) await saveTake({ ...n, hands: { ...(n.hands || { strokes: [], said: [], unsaid: [], ok: { pick: false, fret: false } }), look: G, looked: hs } });
}
