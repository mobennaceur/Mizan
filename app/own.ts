/* The player's own oud as the voice of the app: taken from a recording, kept with the rest of his things, and handed to everything that makes sounds. */
import { effect, signal } from '@preact/signals';
import { type OwnVoice, type Refusal, type Take, VOICE_FS, merge, pack, unpack } from '../engine/myoud.ts';
import { db, mine } from './data/db.ts';
import { blobOf } from './data/vault.ts';
import { FileError, decodeFile } from './audio/decode.ts';
import { bus, newVoice, start, unlock } from './audio/core.ts';
import { ready, remote, setSettings, settings } from './store.ts';
import { speakWith, work } from './work.ts';
import { fault } from './faults.ts';

/** The strokes, once they are read from the archive. null: he has given none. */
export const own = signal<OwnVoice | null>(null);
/** The oud that is really heard: his own only where there is one. */
export const oudNow = () => (settings.value.oud === 'mine' && !own.value ? 'sharqi' : settings.value.oud);
export const bytesOf = (v: OwnVoice | null) => (v ? v.takes.reduce((n, t) => n + t.y.byteLength, 0) : 0);
interface Rec { id: 'mine'; v: 1; ts: number; list: Omit<Take, 'y'>[]; at: number[]; data: Blob }
let made = 0; /** when the strokes were last changed */ export const voiceTs = () => made;
const give = (v: OwnVoice | null) => { own.value = v && v.takes.length ? v : null; newVoice(); speakWith(own.value); };
async function save(v: OwnVoice | null) { const ok = mine(); if (!v || !v.takes.length) { await db.del('voice', 'mine'); ok(); give(null); if (settings.value.oud === 'mine') setSettings({ oud: 'sharqi' }); return; } const p = pack(v), r: Rec = { id: 'mine', v: 1, ts: Date.now(), list: p.list, at: p.at, data: new Blob([p.data as any], { type: 'application/octet-stream' }) }; await db.put('voice', r); ok(); made = r.ts; give(v); }
/** What is written beside the sound must fit it, or the record is left alone. */
export function voiceFrom(r: { list: any; at: any }, data: Int16Array): OwnVoice | null { const L = r.list, A = r.at; if (!Array.isArray(L) || !Array.isArray(A) || A.length !== L.length + 1 || A[A.length - 1] > data.length || !A.every((x, i) => Number.isInteger(x) && x >= (i ? A[i - 1] : 0)) || !L.every((t) => isFinite(t?.c) && isFinite(t?.g) && isFinite(t?.sec))) return null; return unpack({ list: L, at: A, data }); }
async function load() { const ok = mine(); try { const r = (await db.get('voice', 'mine')) as Rec | undefined; if (!r) return; const v = voiceFrom(r, new Int16Array(await (await blobOf(r.data)).arrayBuffer())); ok(); if (v && ready.value) { made = r.ts || 0; give(v); } } catch (e: any) { if (e?.message !== 'closed') fault('work', e, 'voice'); } }
effect(() => { if (ready.value) load(); else if (own.peek()) give(null); });
/** The voice came from another device, or was given up there. */
export const voiceCame = async () => { if (await db.get('voice', 'mine')) await load(); else if (own.peek()) give(null); };
remote.came.voice = () => void voiceCame();

export interface Harvest { got: number; heard: number; why: Record<Refusal, number>; seconds: number }
/** Listens to a recording of single notes and adds what can be used to the voice. The recording itself is not kept. */
export async function addRecording(f: Blob & { name?: string }, say: (t: string, p: number) => void): Promise<Harvest> {
  const ok = mine(), s = await decodeFile(f, (t, p) => say(t, 0.15 * p)); ok(); if (s.seconds < 2) throw new FileError('التسجيل أقصر من ثانيتين. اعزف نغمة واحدة على الأقل واتركها ترن.'); const most = Math.round(480 * s.sr), pcm = s.pcm.length > most ? s.pcm.slice(0, most) : s.pcm;
  const r = await work<{ takes: Take[]; heard: number; why: Record<Refusal, number> }>('strokes', { pcm, sr: s.sr }, (_, p) => say('ميزان يستمع إلى نغمات عودك', 0.15 + 0.8 * p)); ok(); if (r.takes.length) { say('تُحفظ على هاتفك', 0.97); await save(merge(own.value, r.takes)); } return { got: r.takes.length, heard: r.heard, why: r.why, seconds: s.seconds };
}
export const dropTakes = (L: Take[]) => save(own.value ? { fs: VOICE_FS, takes: own.value.takes.filter((t) => !L.includes(t)) } : null);
export const dropVoice = () => save(null);
let sounding: { stop: () => void } | null = null;
/** Plays recorded strokes as they are, one after the other. */
export async function hearTakes(L: Take[]): Promise<void> { quietTakes(); const c = await unlock(), S: AudioBufferSourceNode[] = []; let at = c.currentTime + 0.06; for (const t of L) { const b = c.createBuffer(1, t.y.length, VOICE_FS), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = t.y[i] / 32768; const v = start(b, at, t.g, bus.damp); if (v) S.push(v.src); at += Math.min(2.4, t.sec) + 0.12; } sounding = { stop: () => S.forEach((s) => { try { s.stop(); } catch { /* ended */ } }) }; }
export const quietTakes = () => { sounding?.stop(); sounding = null; };
/** A voice that comes back with an archive. */
export const putVoice = (v: OwnVoice) => save(v);
