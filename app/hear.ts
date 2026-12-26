/* From a recording without a score to a saved examination. Everything happens on the device. */
import { told } from './faults.ts';
import { type HearRec, hearById, hears, removeHear, saveHear, saveVideo, settings, videoBlob } from './store.ts';
import { mine, newId } from './data/db.ts';
import { FileError, decodeFile, filmInfo } from './audio/decode.ts';
import { signal } from '@preact/signals';
import { work } from './work.ts';
import { type Verdict, judge } from '../engine/verdict.ts';
import { type Sayr, sayrOf } from '../engine/sayr.ts';
import { fold, mend, plucked, struck } from '../engine/melody.ts';
import type { Tone } from '../engine/mode.ts';

export class HearError extends Error {}
export const isFilm = (f: Blob & { name?: string }) => /^video\//.test(f.type) || (!/^audio\//.test(f.type) && /\.(mov|mp4|m4v|webm)$/i.test(f.name || ''));
const lists = new WeakMap<number[][], { H: any; R: number[][]; T: Tone[] }>();
/** The notes of a recording. Where one plucked instrument plays alone, its strokes mend the held notes and divide them; otherwise the held notes stand as they were heard, but for single slips of an octave. */
export function notesOf(h: Pick<HearRec, 'T' | 'H'>): { R: number[][]; T: Tone[] } { const c = lists.get(h.T); if (c && c.H === h.H) return c; const R = h.H && plucked(h.T, h.H) ? struck(mend(h.T, h.H), h.H) : fold(h.T), x = { H: h.H, R, T: R.map(([t, d, c, rest]) => ({ t, d, c, rest })) }; lists.set(h.T, x); return x; }
export const tonesOf = (h: Pick<HearRec, 'T' | 'H'>): Tone[] => notesOf(h).T;
const seen = new Map<string, { T: any; k: string; v: Verdict | null }>(), said = new Map<string, { T: any; v: Verdict; e: any; s: Sayr | null }>();
/** The verdict of a recording, worked out once for what the player has set. */
export function verdictOf(h: HearRec, own: HearRec['own'] = h.own): Verdict | null { const k = JSON.stringify(own || null), T = tonesOf(h), c = seen.get(h.id + k); if (c && c.T === T) return c.v; const v = judge(T, own || {}); if (seen.size > 40) seen.clear(); seen.set(h.id + k, { T, k, v }); return v; }
/** The path of its melody, worked out once for a verdict and a division into phrases. */
export function sayrOfHear(h: HearRec, v: Verdict): Sayr | null { const T = tonesOf(h), c = said.get(h.id); if (c && c.T === T && c.v === v && c.e === h.cuts) return c.s; const s = sayrOf(T, v, { ends: h.cuts }); if (said.size > 12) said.clear(); said.set(h.id, { T, v, e: h.cuts, s }); return s; }
/** The examination goes on while other screens are open. */
export const hearing = signal<{ stage: string; p: number; err: string; title: string } | null>(null);
export async function hearIt(f: Blob & { name?: string }, o: { title?: string; pid?: string | null; vid?: string | null } = {}): Promise<HearRec | null> {
  const still = mine(), title = (o.title || (f.name || '').replace(/\.[^.]+$/, '') || 'تسجيل').slice(0, 80), say = (stage: string, p: number) => { hearing.value = { stage, p, err: '', title }; }; say('فتح التسجيل', 0.02); let lock: any = null; try { lock = await (navigator as any).wakeLock?.request?.('screen'); } catch { /* the screen may sleep */ }
  try {
    const film = isFilm(f), info = film ? await filmInfo(f) : { duration: 0, poster: '', w: 0, h: 0 }, snd = await decodeFile(f, (t, p) => say(t, 0.03 + 0.17 * p)); if (snd.seconds < 3) throw new HearError('التسجيل أقصر من ثلاث ثوانٍ.'); if (snd.seconds > 1500) throw new HearError('التسجيل أطول من 25 دقيقة. اقطع منه الجزء الذي تريد فحصه.');
    still(); const r = await work<{ T: number[][]; H: number[][]; dur: number }>('hear', { pcm: snd.pcm, sr: snd.sr, a4: settings.value.a4 }, (t, p) => say(t, 0.2 + 0.7 * p)); snd.pcm = new Float32Array(0); const off = snd.offset || 0, T = off ? r.T.map((x) => [Math.max(0, +(x[0] - off).toFixed(3)), x[1], x[2], x[3]]) : r.T, H = off ? r.H.map((x) => [Math.max(0, +(x[0] - off).toFixed(3)), x[1], x[2]]) : r.H;
    say('وزن المقامات', 0.93); const id = newId('h'), rec: HearRec = { id, ts: Date.now(), title, vid: null, film: film && info.w > 0, dur: Math.round(r.dur * 10) / 10, pid: o.pid || null, T, H, own: null, sm: { ar: '', on: '', p: 0, level: 'open' } }, v = verdictOf(rec); if (!v && H.length < 8) throw new HearError('لم يُسمع في هذا التسجيل لحن واضح. قرّب الهاتف من العود وسجّل في مكان هادئ.'); if (v) rec.sm = { ar: v.ar, on: v.on, p: Math.round(100 * v.p) / 100, level: v.ok ? v.level : 'open' };
    still(); say('حفظ النتيجة', 0.96); rec.vid = o.vid || null; if (!rec.vid && settings.value.keepVideo === 'all') try { rec.vid = await saveVideo(f as any, { duration: info.duration || snd.seconds, poster: info.poster, name: f.name || title }); } catch { /* the result stands without its sound */ }
    still(); await saveHear(rec); hearing.value = null; return rec;
  } catch (e: any) { if (!(e instanceof HearError || e instanceof FileError)) console.error(e); hearing.value = { stage: '', p: 0, title, err: told(e, 'تعذّر فحص هذا التسجيل. أعد المحاولة.') }; return null; } finally { try { lock?.release(); } catch { /* released */ } }
}
/** Counts the strokes of a recording that was examined before the app could count them. The verdict on its maqam stays as it is. */
export async function recount(h: HearRec): Promise<boolean> {
  const f = await videoBlob(h.vid); if (!f || (hearing.value && !hearing.value.err)) return false; const say = (stage: string, p: number) => { hearing.value = { stage, p, err: '', title: h.title }; };
  try { const snd = await decodeFile(f, (t, p) => say(t, 0.2 * p)), off = snd.offset || 0, r = await work<{ H: number[][] }>('hear', { pcm: snd.pcm, sr: snd.sr, a4: settings.value.a4 }, (t, p) => say(t, 0.2 + 0.8 * p)), n = hearById(h.id); if (n) await saveHear({ ...n, H: r.H.map((x) => [Math.max(0, +(x[0] - off).toFixed(3)), x[1], x[2]]) }); hearing.value = null; return true; } catch (e) { console.error(e); hearing.value = null; return false; }
}
export { hears, removeHear };
