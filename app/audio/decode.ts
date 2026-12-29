/* From a film or a sound file to samples. A film of the iPhone is large, so only its sound track is read. */
import { pcmToMono, soundTrack } from '../../engine/import/mp4audio.ts';
import { ac, unlock } from './core.ts';
import { Film } from '../vision/frames.ts';
import { typed } from '../media.ts';
/** A file that cannot be used, said in words for the player. It is an answer, not a fault. */
export class FileError extends Error {}
export interface Sound { pcm: Float32Array; sr: number; seconds: number; how: 'track' | 'file' | 'live'; offset: number }
const mono = (b: AudioBuffer): Float32Array => { const n = b.length, c = b.numberOfChannels, y = new Float32Array(n); for (let k = 0; k < c; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) y[i] += d[i] / c; } return y; };
async function dec(ab: ArrayBuffer, rate: number): Promise<AudioBuffer> { const O = (globalThis as any).OfflineAudioContext || (globalThis as any).webkitOfflineAudioContext, c = new O(1, 1, rate); return new Promise((res, rej) => { try { const p = c.decodeAudioData(ab, res, (e: any) => rej(e || new Error('decode'))); p?.then?.(res, rej); } catch (e) { rej(e); } }); }
export async function decodeFile(f: Blob & { name?: string }, stage: (t: string, p: number) => void = () => {}): Promise<Sound> {
  const film = /^video\//.test(f.type) || /\.(mov|mp4|m4v)$/i.test(f.name || ''), box = film || /\.(m4a)$/i.test(f.name || '') || /mp4|quicktime|m4a/.test(f.type);
  if (box) { stage('استخراج الصوت من الفيديو', 0.05); try { const t = await soundTrack(async (o, n) => new Uint8Array(await f.slice(o, o + n).arrayBuffer()), f.size); if (t) { if (t.pcm) { const pcm = pcmToMono(t); return { pcm, sr: t.rate, seconds: pcm.length / t.rate, how: 'track', offset: t.offset }; } const b = await dec(t.bytes.buffer.slice(t.bytes.byteOffset, t.bytes.byteOffset + t.bytes.byteLength) as ArrayBuffer, t.seconds > 300 ? 24000 : 48000); return { pcm: mono(b), sr: b.sampleRate, seconds: b.duration, how: 'track', offset: t.offset }; } } catch { /* read the file whole */ } }
  if (f.size < 260e6) { stage('فك الصوت', 0.1); try { const b = await dec(await f.arrayBuffer(), 48000); return { pcm: mono(b), sr: b.sampleRate, seconds: b.duration, how: 'file', offset: 0 }; } catch { /* listen to it instead */ } }
  stage('الاستماع إلى الملف بزمنه الحقيقي، أبقِ الشاشة مفتوحة', 0.1); return live(f, (p) => stage('الاستماع إلى الملف بزمنه الحقيقي، أبقِ الشاشة مفتوحة', p));
}
/** Last resort when the browser cannot open the sound directly: play the file silently and collect it. */
async function live(f: Blob, onP: (p: number) => void): Promise<Sound> {
  const c = await unlock(), v = document.createElement('video'), u = URL.createObjectURL(typed(f)); v.playsInline = true; v.src = u; const chunks: Float32Array[] = [];
  try { await new Promise<void>((res, rej) => { const bad = () => rej(new FileError('تعذّر فتح هذا الملف. جرّب فيديو من ألبوم الآيفون أو ملف صوت بصيغة m4a أو mp3 أو wav.')); v.onerror = bad; const src = c.createMediaElementSource(v), sp = c.createScriptProcessor(4096, 1, 1), z = c.createGain(); z.gain.value = 0; src.connect(sp); sp.connect(z); z.connect(c.destination); sp.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); v.ontimeupdate = () => onP(v.currentTime / (v.duration || 1)); v.onended = () => { sp.disconnect(); src.disconnect(); res(); }; v.play().catch(bad); }); } finally { v.onerror = null; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
  const n = chunks.reduce((a, x) => a + x.length, 0), pcm = new Float32Array(n); let o = 0; chunks.forEach((x) => { pcm.set(x, o); o += x.length; }); if (!n) throw new FileError('لا يوجد صوت في هذا الملف.'); return { pcm, sr: ac().sampleRate, seconds: n / ac().sampleRate, how: 'live', offset: 0 };
}
/** Length and a still of a film, for the lists. */
export async function filmInfo(f: Blob): Promise<{ duration: number; poster: string; w: number; h: number }> {
  const none = { duration: 0, poster: '', w: 0, h: 0 }; if (/^audio\//.test(f.type)) return none; const v = new Film(f);
  try { if (!(await v.open(9000))) return { ...none, duration: v.duration }; const { w, h, duration } = v; if (!(await v.at(Math.min(3, duration / 3), 6000))) return { duration, poster: '', w, h }; const c = document.createElement('canvas'), k = 320 / Math.max(w, h); c.width = Math.round(w * k); c.height = Math.round(h * k); await v.draw(c.getContext('2d', { willReadFrequently: true })!, c.width, c.height); return { duration, poster: c.toDataURL('image/jpeg', 0.62), w, h }; } catch { return none; } finally { v.close(); }
}
