/* From a recording to a saved report. Algorithms measure first; nothing here asks Claude. */
import { withOrder } from '../engine/form.ts';
import { type PieceRec, courses, drills, logSession, removeVideo, saveDrill, saveTake, saveVideo, scoreOf, setSettings, settings, takes, openCents } from './store.ts';
import { db, mine, newId } from './data/db.ts';
import { decodeFile, filmInfo } from './audio/decode.ts';
import { Stopped, work } from './work.ts';
import type { PlanOpt } from '../engine/score.ts';
import { type Assessment, foreign } from '../engine/assess.ts';
import { findings, placeOf } from '../engine/errors.ts';
import { type TakeRec, compact, partsOf } from '../engine/progress.ts';
import { markOf } from '../engine/levels.ts';
import { bodySets, setsFor } from '../engine/sets.ts';
import { gradeNow, myEar } from './level.ts';
import { levelNow } from './look.ts';
import { type HandFrame, type HandsReport, type StrokeNote, fewer, instants, readHands } from '../engine/hands.ts';
import { type BodyReport, type Fault, type Lost, around, factOf, readBody } from '../engine/body.ts';
import { writtenCents } from '../engine/score.ts';
export interface Job { file: Blob & { name?: string }; piece: PieceRec; bpm: number; plan: PlanOpt; click: boolean | null; hands: boolean; drill?: string | null; acc: string; /** a saved take whose recording is measured again: it keeps its place in the history */ again?: TakeRec | null; /** the player says that this is the piece, whatever was heard */ sure?: boolean }
/** `other`: what was played agrees with the score so little that it is probably another piece. */
export class TakeError extends Error { other = false }
export const strokesAr = (n: number) => (n === 0 ? 'لا شيء' : n === 1 ? 'ضربة واحدة' : n === 2 ? 'ضربتان' : n <= 10 ? n + ' ضربات' : n + ' ضربة');
/** The same refusal wherever a take is measured. */
export function refuse(r: Assessment): TakeError | null { const x = foreign(r); if (!x) return null; const e = new TakeError('هذا العزف لا يوافق النوتة المختارة: سُمعت ' + strokesAr(x.heard) + '، ووافقها منها ' + strokesAr(x.agree) + '. تأكد من المقطوعة ومن المقطع.'); e.other = true; return e; }
/** Written while an evaluation runs. When it is still there at the next start, the app was stopped in the middle. */
interface Mark { id: 'evaluating'; title: string; pid: string; again: string | null }
const LOCK = 'mizan.evaluation', STOPPED = 'توقف التطبيق أثناء فحص اليدين، فالحكم هنا من الصوت وحده.';
/** Another window of the app must be able to see that an evaluation is running here, and not take it for one that was cut off. */
const inUse = (): (() => void) => { let done = false, free = () => {}; try { (navigator as any).locks?.request(LOCK, () => new Promise<void>((ok) => { if (done) ok(); else free = ok; }))?.catch(() => {}); } catch { /* an older browser */ } return () => { done = true; free(); }; };
/** on: enough of the hands, what was seen so far is judged. off: the whole evaluation is called off, and nothing of it is kept. */
export interface Stop { on: boolean; off?: AbortSignal }
export async function analyse(j: Job, say: (t: string, p: number) => void, stop: Stop): Promise<{ take: TakeRec; full: Assessment }> {
  const free = inUse(); if (!j.drill) await db.put('kv', { id: 'evaluating', title: j.piece.title, pid: j.piece.id, again: j.again?.id || null } as Mark, true).catch(() => {});
  try { return await measure(j, say, stop); } finally { free(); if (!j.drill) await db.del('kv', 'evaluating', true).catch(() => {}); }
}
async function measure(j: Job, say: (t: string, p: number) => void, stop: Stop): Promise<{ take: TakeRec; full: Assessment }> {
  const here = mine(), still = () => { here(); if (stop.off?.aborted) throw new Stopped(); }, s = settings.value, score = scoreOf(j.piece)!; say('فتح التسجيل', 0.02); const film = /^video\//.test(j.file.type) || /\.(mov|mp4|m4v|webm)$/i.test(j.file.name || ''), info = film ? await filmInfo(j.file) : { duration: 0, poster: '', w: 0, h: 0 }, snd = await decodeFile(j.file, (t, p) => say(t, 0.03 + 0.12 * p)); if (snd.seconds < 2) throw new TakeError('التسجيل أقصر من ثانيتين.'); let loud = 0; for (let i = 0; i < snd.pcm.length; i += 3) loud = Math.max(loud, Math.abs(snd.pcm[i])); if (loud < 1e-3) throw new TakeError('هذا الفيديو بلا صوت. النغمات والزمن يُعرفان من صوته، فلا يمكن تقييم العزف من الصورة وحدها. صوّره من جديد مع الصوت.');
  still(); const r = await work<Assessment>('assess', { pcm: snd.pcm, sr: snd.sr, text: j.piece.text, plan: j.plan, bpm: j.bpm, click: j.click, a4: s.a4, kor: s.kor, open: openCents() }, (t, p) => say(t, 0.16 + (film && j.hands ? 0.42 : 0.76) * p), stop.off); const no = refuse(r); if (no && !(j.sure && r.quality.matched > 2)) throw no; if (no) r.quality.warn.unshift('وافق هذا العزف النوتة في ' + strokesAr(r.quality.matched) + ' من ' + r.quality.plucks + '. النتيجة تخص ما وافقها وحده.');
  snd.pcm = new Float32Array(0); // the sound of a long film is large, and the hands need the room
  let body: BodyReport | null = null; const id = j.again?.id || newId('a'), c = compact(r), lay = (hands: HandsReport | null, fd: TakeRec['fd'], vid: string | null): TakeRec => ({ id, ts: j.again?.ts || Date.now(), pid: j.piece.id, title: j.piece.title, text: withOrder(j.piece.text), plan: j.plan, nm: score.measures.length, bpm: r.bpm, bpmGiven: j.bpm, clicksFound: r.clicksFound, tuning: r.tuningOffset, duration: r.duration, file: j.again?.file || j.file.name || 'تسجيل من التطبيق', vid, acc: j.acc, sm: r.sum, sk: partsOf(r.sum), n: c.n, heard: c.heard, ho: c.ho, v: 4, ex: r.extras, tp: r.tempo, fd, q: r.quality, shift: r.shift, hands: hands ? { ...hands, strokes: hands.strokes.filter((x) => x.sure).map((x) => [x.i, x.dir]), look: hands.strokes.map((x) => [x.i, Math.round(x.v * 100) / 100, x.lift ?? null]) } : null, body, drill: j.drill || null, kor: s.kor, off: snd.offset, spt: r.spt, ...(j.again?.coach ? { coach: j.again.coach } : {}), ...(j.again?.fix ? { fix: j.again.fix } : {}), ...(no ? { sure: 1 } : {}) });
  const keepFilm = async (): Promise<string | null> => { if (j.again?.vid) return j.again.vid; if (s.keepVideo !== 'all') return null; try { return await saveVideo(j.file as any, { duration: info.duration || snd.seconds, poster: info.poster, name: j.file.name }); } catch { return null; } };
  let hands: HandsReport | null = null, F = findings(r, courses.value, s.a4), vid: string | null | undefined;
  if (film && j.hands && info.w) {
    // Looking at the hands is the one part in which a phone short of memory may stop the whole app. What the sound has said, and the film, are kept before it begins
    still(); if (!j.again) { say('حفظ نتيجة الصوت', 0.59); vid = await keepFilm(); await db.put('analyses', { ...lay(null, F, vid), half: 1 }, true).catch(() => {}); }
    const notes: StrokeNote[] = r.notes.filter((n) => n.t != null && !n.miss).map((n) => ({ i: n.i, mi: n.mi, ni: n.ni, bar: n.bar, t: n.t! - snd.offset, dur: n.dur * r.spt, pick: n.pick, course: placeOf(writtenCents(n) + (score.transpose ?? -12) * 100, courses.value, s.a4)?.course ?? null })), len = Math.min(info.duration, snd.seconds);
    // where the sound found a fault, the film is looked at in any case; around a note that was not heard, picture by picture
    const faults: Fault[] = r.notes.filter((n) => !n.unplayed).flatMap((n): Fault[] => (n.miss ? [{ i: n.i, kind: 'miss' }] : n.wrong ? [{ i: n.i, kind: 'wrong' }] : n.lt >= 2 && (n.dev ?? 0) > 0 ? [{ i: n.i, kind: 'late' }] : [])), lost = missing(r, snd.offset), must = notes.flatMap((n, k) => (faults.some((f) => f.i === n.i) ? [k] : [])).slice(0, 40), more = around(lost), { times } = instants(notes, len, 170, 1, must, more); let seen: HandFrame[] = [];
    try { /* the first picture also starts the tracker, and holds the page for a moment */ say('تجهيز فحص اليدين. قد تقف الشاشة لحظات', 0.6); const t = await trackIt(j.file, times, (max) => fewer(notes, len, max, must, more), (p) => say('فحص حركة اليدين في الفيديو', 0.6 + 0.24 * p), stop); seen = t.frames; hands = readHands(t.frames, notes, { aspect: t.aspect, leftHanded: s.left }); F = [...F, ...hands.findings].sort((a, b) => b.sev - a.sev); db.put('kv', { id: 'handstops', v: 0 }, true).catch(() => {}); } catch (e: any) { console.warn('hands: ' + (e?.message || e)); hands = { ...readHands([], [], { aspect: 1 }), unsaid: [e?.message === 'slow' ? 'فحص اليدين بطيء جداً على هذا الجهاز، فتُرك. الحكم هنا من الصوت وحده.' : 'تعذّر فحص اليدين في هذا الفيديو. الحكم هنا من الصوت وحده.'] }; }
    // the way the player sits, and what the hands did where the sound found a fault
    if (!stop.on && !stop.off?.aborted) try { const word = 'فحص الجلسة وميل الزند'; say(word, 0.85); const { trackBody } = await import('./vision/body.ts'), b = await trackBody(j.file, len, seen, (p) => say(word, 0.85 + 0.09 * p), stop); body = readBody(b.frames, seen, notes, hands, faults, { aspect: b.aspect, leftHanded: s.left, lost }); if (b.blind) body.unsaid.unshift('تعذّر تشغيل متتبّع الجسم على هذا الجهاز، فلا حكم على الرأس والكتفين.'); } catch (e: any) { console.warn('body: ' + (e?.message || e)); }
  }
  if (stop.off?.aborted && !j.again) { await db.del('analyses', id, true).catch(() => {}); if (vid) await removeVideo(vid).catch(() => {}); } // called off while the hands were looked at: what had been laid aside goes as well
  still(); say('حفظ التقييم', 0.95); if (vid === undefined) vid = await keepFilm(); const take = lay(hands, F, vid); await settle(take, snd.seconds, !j.again); say('تم', 1); return { take, full: r };
}
/** When the notes that were not heard should have come: between the notes around them that were. */
function missing(r: Assessment, offset: number): Lost[] { const N = r.notes, out: Lost[] = []; N.forEach((n, i) => { if (!n.miss || n.unplayed || out.length >= 12) return; let a = i - 1, b = i + 1; while (a >= 0 && N[a].t == null) a--; while (b < N.length && N[b].t == null) b++; if (a < 0 || b >= N.length || b - a > 6 || N[b].tick <= N[a].tick) return; out.push({ i: n.i, t: N[a].t! + ((n.tick - N[a].tick) / (N[b].tick - N[a].tick)) * (N[b].t! - N[a].t!) - offset }); }); return out; }
/** Gives a result its place: in the history, in the practice time, and in the exercises. */
async function settle(t: TakeRec, seconds: number, first: boolean): Promise<void> {
  const g = gradeNow(t); if (!t.drill || t.drill === 'start') t.mk = markOf(t, myEar(), g); await saveTake(t); if (first) logSession('take', Math.max(20, seconds), t.title, { pid: t.pid, bpm: Math.round(t.bpm), ref: t.id }); if (t.drill) return;
  // one open exercise for each criterion of a piece: a film that meets the criterion closes it, one that still misses it renews its reason, and nothing that was begun is lost
  const open = drills.value.filter((d) => d.pid === t.pid && d.status !== 'done' && d.crit), level = levelNow.value, shut = new Set<string>();
  for (const d of open) { const v = g.items.find((c) => c.id === d.crit)?.v; if (v != null && v >= MET && v > (d.was ?? 100)) { shut.add(d.id); await saveDrill({ ...d, status: 'done', met: v, aid: t.id }); } }
  for (const d of setsFor(t, g, myEar(), { max: level === 'new' ? 3 : 4, level })) { const same = open.find((o) => o.crit === d.crit && !shut.has(o.id)); if (!same) await saveDrill(d); else if (!same.tries.length && (same.lvl || 1) === 1) await saveDrill({ ...d, id: same.id }); else await saveDrill({ ...same, aid: t.id, why: d.why }); }
  // the same for the habits that the picture showed: one open exercise for each, closed by a film in which the habit is gone
  const habits = drills.value.filter((d) => d.pid === t.pid && d.status !== 'done' && d.fact), gone = new Set<string>(); for (const d of habits) { const f = factOf(t.body, d.fact!); if (f && f.is === 'good') { gone.add(d.id); await saveDrill({ ...d, status: 'done', met: f.v, aid: t.id }); } }
  for (const d of bodySets(t, g, myEar(), { level })) { const same = habits.find((o) => o.fact === d.fact && !gone.has(o.id)); if (!same) await saveDrill(d); else if (!same.tries.length && (same.lvl || 1) === 1) await saveDrill({ ...d, id: same.id }); else await saveDrill({ ...same, aid: t.id, why: d.why }); }
}
/** A criterion at this value is met: its exercise is over. */
const MET = 92;
/** After a stop in the middle of an evaluation: what the sound had said is completed and stands in the history. A phone that stops twice in a row while the hands are looked at is spared that part from then on. */
export async function mend(): Promise<{ title: string; take: TakeRec | null; again: string | null; off: boolean } | null> {
  const mark = (await db.get('kv', 'evaluating')) as Mark | null, half = takes.value.filter((t) => t.half); if (!mark && !half.length) return null;
  try { const L = await (navigator as any).locks?.query?.(); if (L?.held?.some((l: any) => l.name === LOCK)) return null; } catch { /* an older browser: there is only this window */ }
  let last: TakeRec | null = null, off = false; for (const h of half) { const { half: _, ...t } = h; last = { ...t, hands: { ...readHands([], [], { aspect: 1 }), strokes: [], findings: [], unsaid: [STOPPED], stopped: 1 } }; await settle(last, t.duration, true); }
  if (last || mark?.again) { const n = ((await db.get('kv', 'handstops'))?.v || 0) + 1; await db.put('kv', { id: 'handstops', v: n }, true); if (n > 1 && settings.value.handCheck) { setSettings({ handCheck: false }); off = true; } }
  await db.del('kv', 'evaluating', true); return { title: last?.title || mark!.title, take: last, again: mark?.again || null, off };
}
async function trackIt(f: Blob, times: number[], less: (max: number) => number[], onP: (p: number) => void, stop: Stop) { const { trackHands } = await import('./vision/track.ts'); return trackHands(f, times, less, onP, stop); }
