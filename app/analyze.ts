/* From a recording to a saved report. Algorithms measure first; nothing here asks Claude. */
import { type PieceRec, courses, drills, logSession, saveDrill, saveTake, saveVideo, scoreOf, settings } from './store.ts';
import { newId } from './data/db.ts';
import { decodeFile, filmInfo } from './audio/decode.ts';
import { work } from './work.ts';
import type { PlanOpt } from '../engine/score.ts';
import type { Assessment } from '../engine/assess.ts';
import { findings, placeOf } from '../engine/errors.ts';
import { type TakeRec, compact, partsOf } from '../engine/progress.ts';
import { drillsFor } from '../engine/drills.ts';
import { levelNow } from './look.ts';
import { type HandsReport, type StrokeNote, fewer, instants, readHands } from '../engine/hands.ts';
import { writtenCents } from '../engine/score.ts';
export interface Job { file: Blob & { name?: string }; piece: PieceRec; bpm: number; plan: PlanOpt; click: boolean | null; hands: boolean; drill?: string | null; acc: string; /** a saved take whose recording is measured again: it keeps its place in the history */ again?: TakeRec | null }
export class TakeError extends Error {}
export async function analyse(j: Job, say: (t: string, p: number) => void, stop: { on: boolean }): Promise<{ take: TakeRec; full: Assessment }> {
  const s = settings.value, score = scoreOf(j.piece)!; say('فتح التسجيل', 0.02); const film = /^video\//.test(j.file.type) || /\.(mov|mp4|m4v|webm)$/i.test(j.file.name || ''), info = film ? await filmInfo(j.file) : { duration: 0, poster: '', w: 0, h: 0 }, snd = await decodeFile(j.file, (t, p) => say(t, 0.03 + 0.12 * p)); if (snd.seconds < 2) throw new TakeError('التسجيل أقصر من ثانيتين.');
  const r = await work<Assessment>('assess', { pcm: snd.pcm, sr: snd.sr, text: j.piece.text, plan: j.plan, bpm: j.bpm, click: j.click, a4: s.a4, kor: s.kor }, (t, p) => say(t, 0.16 + (film && j.hands ? 0.42 : 0.76) * p)); if (!r.quality.matched || r.sum.cover < 0.12) throw new TakeError('لم أتعرف في هذا التسجيل على المقطوعة المختارة. تأكد من المقطوعة والمقطع والسرعة، ومن أن صوت العود واضح.');
  const id = j.again?.id || newId('a'); let hands: HandsReport | null = null, F = findings(r, courses.value, s.a4);
  if (film && j.hands && info.w) {
    const notes: StrokeNote[] = r.notes.filter((n) => n.t != null && !n.miss).map((n) => ({ i: n.i, mi: n.mi, ni: n.ni, bar: n.bar, t: n.t! - snd.offset, dur: n.dur * r.spt, pick: n.pick, course: placeOf(writtenCents(n) + (score.transpose ?? -12) * 100, courses.value, s.a4)?.course ?? null })), len = Math.min(info.duration, snd.seconds), { times } = instants(notes, len);
    try { say('فحص حركة اليدين في الفيديو', 0.6); const t = await trackIt(j.file, times, (max) => fewer(notes, len, max), (p) => say('فحص حركة اليدين في الفيديو', 0.6 + 0.32 * p), stop); hands = readHands(t.frames, notes, { aspect: t.aspect, leftHanded: s.left }); F = [...F, ...hands.findings].sort((a, b) => b.sev - a.sev); } catch (e: any) { console.warn('hands: ' + (e?.message || e)); hands = { ...readHands([], [], { aspect: 1 }), unsaid: [e?.message === 'slow' ? 'فحص اليدين بطيء جداً على هذا الجهاز، فتُرك. الحكم هنا من الصوت وحده.' : 'تعذّر فحص اليدين في هذا الفيديو. الحكم هنا من الصوت وحده.'] }; }
  }
  say('حفظ التقييم', 0.95); let vid: string | null = j.again?.vid || null; if (!vid && s.keepVideo === 'all') { try { vid = await saveVideo(j.file as any, { duration: info.duration || snd.seconds, poster: info.poster, name: j.file.name }); } catch { vid = null; } }
  const c = compact(r), take: TakeRec = { id, ts: j.again?.ts || Date.now(), pid: j.piece.id, title: j.piece.title, text: j.piece.text, plan: j.plan, nm: score.measures.length, bpm: r.bpm, bpmGiven: j.bpm, clicksFound: r.clicksFound, tuning: r.tuningOffset, duration: r.duration, file: j.again?.file || j.file.name || 'تسجيل من التطبيق', vid, acc: j.acc, sm: r.sum, sk: partsOf(r.sum), n: c.n, heard: c.heard, ho: c.ho, v: 3, ex: r.extras, tp: r.tempo, fd: F, q: r.quality, shift: r.shift, hands: hands ? { ...hands, strokes: hands.strokes.filter((x) => x.sure).map((x) => [x.i, x.dir]) } : null, drill: j.drill || null, kor: s.kor }; (take as any).off = snd.offset; (take as any).spt = r.spt;
  if (j.again?.coach) take.coach = j.again.coach; await saveTake(take); if (!j.again) logSession('take', Math.max(20, snd.seconds), j.piece.title, { pid: j.piece.id, bpm: Math.round(r.bpm), ref: id }); if (!j.drill) { const open = drills.value.filter((d) => d.pid === j.piece.id && d.status !== 'done'); for (const d of drillsFor(F, score, { pid: j.piece.id, aid: id, bpm: r.bpm, max: levelNow.value === 'new' ? 4 : 5, level: levelNow.value })) { const same = open.find((o) => o.kind === d.kind && o.from === d.from && (o.title === d.title || o.bars.join() === d.bars.join())); if (!same) await saveDrill(d); else await saveDrill({ ...same, aid: id, bars: [...new Set([...same.bars, ...d.bars])].sort((a, b) => a - b) }); } } say('تم', 1); return { take, full: r };
}
async function trackIt(f: Blob, times: number[], less: (max: number) => number[], onP: (p: number) => void, stop: { on: boolean }) { const { trackHands } = await import('./vision/track.ts'); return trackHands(f, times, less, onP, stop); }
