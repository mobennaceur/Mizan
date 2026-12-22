/* One audio output for the whole app: the context, the instruments' samples (rendered once), and a little room. */
import { type ClickVoice, type InstId, instById, renderClick, rng } from '../../engine/percussion.ts';
import { type Need, sound } from '../jobs.ts';
import { work } from '../work.ts';
import { toWav } from '../../engine/metronome.ts';
import { settings } from '../store.ts';

export const native = (): any => { const c = (globalThis as any).Capacitor; return c?.isNativePlatform?.() ? c.Plugins : null; };
let ctx: AudioContext | null = null, out: GainNode, dry: GainNode, wet: GainNode, conv: ConvolverNode, keep: HTMLAudioElement | null = null; const bufs = new Map<string, AudioBuffer>();
export const bus: { oud: GainNode; perc: GainNode; click: GainNode } = {} as any;
export function ac(): AudioContext {
  if (ctx) return ctx; const C = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext; ctx = new C({ latencyHint: 'interactive' }) as AudioContext; const c = ctx;
  out = c.createGain(); const lim = c.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12; out.connect(lim); lim.connect(c.destination);
  dry = c.createGain(); dry.connect(out); wet = c.createGain(); conv = c.createConvolver(); const n = Math.round(c.sampleRate * 1.15), ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k), r = rng(91 + k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, a = 0.12 + 0.75 * Math.min(1, t / 0.5); lp += (1 - a) * ((r() * 2 - 1) - lp); d[i] = lp * Math.exp(-t * 5.2) * (t < 0.008 ? 0 : 1); } } conv.buffer = ir; wet.connect(conv); conv.connect(out);
  for (const k of ['oud', 'perc', 'click'] as const) { const g = c.createGain(); bus[k] = g; g.connect(dry); if (k !== 'click') g.connect(wet); } levels(); return c;
}
export function levels() { if (!ctx) return; const s = settings.value, t = ctx.currentTime; out.gain.setTargetAtTime(s.volume, t, 0.03); wet.gain.setTargetAtTime(s.room * 1.5, t, 0.05); bus.perc.gain.setTargetAtTime(s.rhythmVol, t, 0.03); bus.click.gain.setTargetAtTime(s.clickVol, t, 0.03); bus.oud.gain.setTargetAtTime(1, t, 0.03); }
settings.subscribe(() => levels());
/** Must run inside a tap. On iPhone it also lets sound through when the silent switch is on. */
export async function unlock(): Promise<AudioContext> {
  const c = ac(); try { const s = (navigator as any).audioSession; if (s && s.type !== 'play-and-record') s.type = 'playback'; else if (!s && !keep && /iP(hone|ad|od)/.test(navigator.userAgent)) { keep = new Audio(URL.createObjectURL(new Blob([toWav(new Float32Array(4410), 22050) as any], { type: 'audio/wav' }))); keep.loop = true; keep.play().catch(() => {}); } } catch { /* older system */ }
  if (c.state !== 'running') { try { await c.resume(); } catch { /* next tap */ } } return c;
}
/** The native shell sets the phone's audio session; elsewhere the browser's own setting is used when it exists. */
export function audioSession(type: 'playback' | 'play-and-record') { try { native()?.AudioMode?.set({ mode: type === 'playback' ? 'play' : 'measure' }).catch(() => {}); } catch { /* not in the shell */ } try { const s = (navigator as any).audioSession; if (s) s.type = type; } catch { /* older system */ } }
if (typeof document !== 'undefined') { const wake = () => { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }; document.addEventListener('pointerdown', wake, { passive: true }); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }); }

const store = (key: string, y: Float32Array, fs: number): AudioBuffer => { const b = ac().createBuffer(1, y.length, fs); b.getChannelData(0).set(y); if (bufs.size > 240) bufs.delete(bufs.keys().next().value!); bufs.set(key, b); return b; };
/* Sounds made in the background thread before the first touch, when there is no audio output yet, wait here. */
const made = new Map<string, { y: Float32Array; fs: number }>(), asked = new Map<string, Promise<void>>(), keyOf = (n: Need) => (n[0] === 'p' ? 'p' + n[1] + n[2] + n[3] : 'o' + n[1].toFixed(1) + (n[2] ? 'u' : 'd'));
/** Makes these sounds in the background, so that nothing has to be computed while the music runs. Done when the last one is there. */
export async function prepare(N: Need[]): Promise<void> {
  const fs = ctx?.sampleRate || 48000, todo = N.filter((n) => { const k = keyOf(n); return !bufs.has(k) && !made.has(k) && !asked.has(k); }); for (let i = 0; i < todo.length; i += 3) { const part = todo.slice(i, i + 3), p = work<Float32Array[]>('sounds', { fs, list: part }).then((L) => part.forEach((n, j) => { if (!L[j]?.length) return; if (ctx) store(keyOf(n), L[j], fs); else made.set(keyOf(n), { y: L[j], fs }); })).catch(() => { /* made when they are played */ }).then(() => { part.forEach((n) => asked.delete(keyOf(n))); while (made.size > 60) made.delete(made.keys().next().value!); }); part.forEach((n) => asked.set(keyOf(n), p)); } await Promise.all(N.map((n) => asked.get(keyOf(n))));
}
function buf(key: string, make: (fs: number) => Float32Array | null): AudioBuffer | null { const h = bufs.get(key); if (h) return h; const m = made.get(key), fs = m ? m.fs : ac().sampleRate, y = m ? m.y : make(fs); made.delete(key); return y?.length ? store(key, y, fs) : null; }
const make = (n: Need) => buf(keyOf(n), (fs) => sound(n, fs));
export const strokeBuf = (i: InstId, s: string, v = 0) => make(['p', i, s, v]);
export const clickBuf = (v: ClickVoice, l: 0 | 1 | 2) => buf('c' + v + l, (fs) => renderClick(v, l, fs));
export const pluckBuf = (f: number, up = false) => make(['o', f, up]);
export function start(b: AudioBuffer | null, t: number, gain: number, to: AudioNode, pan = 0): { src: AudioBufferSourceNode; g: GainNode } | null {
  if (!b) return null; const c = ac(), src = c.createBufferSource(), g = c.createGain(); src.buffer = b; g.gain.value = gain; src.connect(g); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); } else g.connect(to); src.start(Math.max(t, c.currentTime)); return { src, g };
}
/** Plucks one string of the oud now (or at t). Returns a way to damp it. */
export function pluck(freq: number, o: { t?: number; gain?: number; dur?: number; up?: boolean } = {}) { const c = ac(), t = Math.max(o.t ?? c.currentTime, c.currentTime), v = start(pluckBuf(freq, o.up), t, o.gain ?? 0.8, bus.oud); if (!v) return () => {}; const end = (x: number, r: number) => { try { v.g.gain.setTargetAtTime(0, x, r); v.src.stop(x + r * 7); } catch { /* ended */ } }; if (o.dur) end(t + o.dur, 0.035); return () => end(ac().currentTime, 0.03); }
export function stroke(inst: InstId, s: string, t?: number, v = 1, variant = 0) { const I = instById(inst); start(strokeBuf(inst, s, variant), t ?? ac().currentTime, v * I.gain, bus.perc, I.pan * 0.6); }
export const latency = () => (ctx ? (ctx as any).outputLatency || ctx.baseLatency || 0.02 : 0);
