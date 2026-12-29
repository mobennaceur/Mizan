/* The recorded keys of the piano: opened when a piece first needs them, then kept. They come with the app, so they are there without a connection as well. */
import { signal } from '@preact/signals';
import { type Bank, KEYS, KEY_LEAD } from '../../engine/piano.ts';

const SR = 44100, have = new Map<number, AudioBuffer>(), asked = new Map<number, Promise<void>>();
/** What the page says about the piano: its sounds are being opened, or could not be. */
export const pianoState = signal<'' | 'open' | 'bad'>('');
export const keyBuf = (k: number): AudioBuffer | null => have.get(k) || null;
const decode = (b: ArrayBuffer): Promise<AudioBuffer> => { const C = (globalThis as any).OfflineAudioContext || (globalThis as any).webkitOfflineAudioContext, c = new C(2, 128, SR); return new Promise((ok, no) => { const p = c.decodeAudioData(b, ok, no); p?.then?.(ok, no); }); };
/** Some browsers leave the encoder's silence before the sound: the attack is looked for and put where the clock expects it. */
function trim(b: AudioBuffer): AudioBuffer {
  const c = [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i)), head = Math.min(b.length, Math.round(b.sampleRate * 0.4)); let pk = 0; for (const x of c) for (let i = 0; i < head; i++) pk = Math.max(pk, Math.abs(x[i])); let on = 0; for (let i = 0; i < head; i++) if (c.some((x) => Math.abs(x[i]) > pk * 0.05)) { on = i; break; }
  const lead = Math.round(KEY_LEAD * b.sampleRate), cut = on - lead, n = b.length - cut, C = (globalThis as any).OfflineAudioContext || (globalThis as any).webkitOfflineAudioContext, o = new C(c.length, 1, b.sampleRate).createBuffer(c.length, n, b.sampleRate) as AudioBuffer; c.forEach((x, j) => { const y = o.getChannelData(j); for (let i = Math.max(0, -cut); i < n; i++) y[i] = x[i + cut]; }); return o;
}
async function open(k: number) { const f = KEYS.find((q) => q[0] === k)![1]; for (let go = 0; ; go++) try { const r = await fetch('piano/' + f + '.mp3'); /* inside the iPhone app a sound file comes without a status: then its size speaks for it */ if (!r.ok && r.status) throw new Error('http ' + r.status); const d = await r.arrayBuffer(); if (d.byteLength < 4000) throw new Error('empty'); have.set(k, trim(await decode(d))); return; } catch (e) { if (go === 2) throw e; await new Promise((ok) => setTimeout(ok, 250 * (go + 1))); } }
/** Opens these keys, the first ones first. Fails when one of them cannot be had. */
export async function openKeys(ks: number[]): Promise<void> {
  const L = [...new Set(ks)], todo = L.filter((k) => !have.has(k) && !asked.has(k)); if (L.every((k) => have.has(k))) { if (pianoState.value) pianoState.value = ''; return; } pianoState.value = 'open';
  for (const k of todo) asked.set(k, open(k).finally(() => asked.delete(k))); try { await Promise.all(L.map((k) => asked.get(k))); pianoState.value = ''; } catch (e) { pianoState.value = 'bad'; throw e; }
}
/** The same sounds as plain samples, for a track that is mixed in the background. */
export async function bankOf(ks: number[]): Promise<Bank> { await openKeys(ks); const out: Bank = {}; for (const k of new Set(ks)) { const b = have.get(k)!, n = b.numberOfChannels, y = new Float32Array(b.length); for (let c = 0; c < n; c++) { const x = b.getChannelData(c); for (let i = 0; i < y.length; i++) y[i] += x[i] / n; } out[k] = { y, sr: b.sampleRate }; } return out; }
