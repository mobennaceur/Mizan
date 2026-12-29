/* One audio output for the whole app: the context, the instruments' samples (rendered once), and a little room. */
import { type ClickVoice, type InstId, instById, renderClick, soft } from '../../engine/percussion.ts';
import { type Need, sound } from '../jobs.ts';
import { work } from '../work.ts';
import { toWav } from '../../engine/metronome.ts';
import { courses, settings } from '../store.ts';
import { LEAD } from '../../engine/oud.ts';
import { type Stroke, bendAt, courseOf, keyOf as nameOf, soundOf } from '../../engine/voice.ts';
import { roomOf } from '../../engine/room.ts';
import { KEY_LEAD, PIANO_GAIN, keyFor } from '../../engine/piano.ts';
import { BESIDE, type Blow, LOUD } from '../../engine/drummer.ts';
import { fresh, openDrums } from './drums.ts';
import { keyBuf, openKeys } from './piano.ts';

export const native = (): any => { const c = (globalThis as any).Capacitor; return c?.isNativePlatform?.() ? c.Plugins : null; };
let ctx: AudioContext | null = null, out: GainNode, dry: GainNode, wet: GainNode, conv: ConvolverNode, halo: ConvolverNode, ring: GainNode, drums: GainNode, keep: HTMLAudioElement | null = null; const bufs = new Map<string, AudioBuffer>();
export const bus: { oud: GainNode; /** strokes that are stopped at once: the open strings do not answer them */ damp: GainNode; piano: GainNode; perc: GainNode; click: GainNode } = {} as any;
export function ac(): AudioContext {
  if (ctx) return ctx; const C = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext; ctx = new C({ latencyHint: 'interactive' }) as AudioContext; const c = ctx;
  out = c.createGain(); const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 3; lim.ratio.value = 16; lim.attack.value = 0.002; lim.release.value = 0.12; const post = c.createGain(); post.gain.value = 0.94; out.connect(lim); lim.connect(post); post.connect(c.destination);
  dry = c.createGain(); dry.connect(out); wet = c.createGain(); conv = c.createConvolver(); const [l, r] = roomOf(c.sampleRate), ir = c.createBuffer(2, l.length, c.sampleRate); ir.getChannelData(0).set(l); ir.getChannelData(1).set(r); conv.buffer = ir; wet.connect(conv); conv.connect(out);
  for (const k of ['oud', 'damp', 'piano', 'perc', 'click'] as const) { const g = c.createGain(); bus[k] = g; if (k !== 'perc') g.connect(dry); if (k === 'oud' || k === 'damp' || k === 'piano') g.connect(wet); }
  // the open strings of the oud answer to every stroke; they are heard with it, and in the room
  halo = c.createConvolver(); halo.normalize = false; ring = c.createGain(); bus.oud.connect(halo); halo.connect(ring); ring.connect(dry); ring.connect(wet);
  // the drums meet in one curve before their volume. A single stroke passes it as it was played; where several strong ones fall together their peak is rounded, and does not push the oud down in the limiter
  const ws = c.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) cv[i] = soft((i / 1024 - 1) * 4); ws.curve = cv; bus.perc.gain.value = 1 / 4; drums = c.createGain(); bus.perc.connect(ws); ws.connect(drums); drums.connect(dry); drums.connect(wet); levels(); return c;
}
export function levels() { if (!ctx) return; const s = settings.value, t = ctx.currentTime; out.gain.setTargetAtTime(s.volume, t, 0.03); wet.gain.setTargetAtTime(s.room * 1.5, t, 0.05); drums.gain.setTargetAtTime(s.rhythmVol * BESIDE, t, 0.03); bus.click.gain.setTargetAtTime(s.clickVol, t, 0.03); bus.oud.gain.setTargetAtTime(1.45, t, 0.03); bus.damp.gain.setTargetAtTime(1.45, t, 0.03); bus.piano.gain.setTargetAtTime(1.45 * PIANO_GAIN, t, 0.03); answer(); }
/** What the strings of the oud that is tuned and chosen now answer. It is made in the background, and made again when the tuning changes. */
let tuned = '', still = false; function answer() { const open = openStrings(), kind = settings.value.oud, key = open.map((f) => f.toFixed(2)).join() + kind, c = ctx!; if (key === tuned) return; tuned = key; work<Float32Array>('answer', { open, fs: c.sampleRate, kind }).then((y) => { if (key !== tuned || c !== ctx || !y?.length) return; const b = c.createBuffer(1, y.length, c.sampleRate); b.getChannelData(0).set(y); halo.buffer = b; }).catch(() => { if (c === ctx) tuned = ''; }); }
/** The hand is laid on the strings: nothing rings on after a stop. The next stroke lets them go. */
export function calm() { if (!ctx || still) return; still = true; const t = ctx.currentTime; ring.gain.cancelScheduledValues(t); ring.gain.setTargetAtTime(0, t, 0.05); }
settings.subscribe(() => levels());
/** Must run inside a tap. On iPhone it also lets sound through when the silent switch is on. */
export async function unlock(): Promise<AudioContext> {
  const c = ac(); try { const s = (navigator as any).audioSession; if (s && s.type !== 'play-and-record') s.type = 'playback'; else if (!s && !keep && /iP(hone|ad|od)/.test(navigator.userAgent)) { keep = new Audio(URL.createObjectURL(new Blob([toWav(new Float32Array(4410), 22050) as any], { type: 'audio/wav' }))); keep.loop = true; keep.play().catch(() => {}); } } catch { /* older system */ }
  if (c.state !== 'running') c.resume().catch(() => { /* next tap */ }); await (opening ||= open().finally(() => { opening = null; })); return ctx!;
}
/* An output may say that it runs while its clock stands still: after a call, when headphones come or go, on a phone that was very busy. Nothing is heard then, and the line does not move.
   It is waited for, then given up once for a new one. The player is told only when the new one is silent as well. */
const PATIENCE = 2500, nap = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)); let opening: Promise<void> | null = null;
/** Told when the output had to be made anew, when that did not help, and when it stopped while something was playing. */
export const outlet: { lost: ((how: 'anew' | 'silent' | 'stopped') => void) | null; /** nothing comes out, although a new one was tried */ dead: boolean } = { lost: null, dead: false };
async function alive(c: AudioContext): Promise<boolean> {
  if (c.state !== 'running') { await Promise.race([c.resume().catch(() => { /* next tap */ }), nap(PATIENCE)]); if ((c.state as string) !== 'running') return false; }
  const a = c.currentTime, t = performance.now(); while (c.currentTime === a) { if (performance.now() - t > PATIENCE) return false; await nap(8); } return true;
}
async function open(): Promise<void> {
  // before the first touch a browser holds every sound back: it comes with that touch, and there is nothing to repair. The iPhone app needs no touch
  while (!native() && ctx!.state === 'suspended' && (navigator as any).userActivation?.hasBeenActive === false) await nap(60);
  if (await alive(ctx!)) { outlet.dead = false; return; } const old = ctx!; ctx = null; tuned = ''; still = false; ac(); old.close().catch(() => { /* it is gone */ }); outlet.dead = !(await alive(ctx!)); outlet.lost?.(outlet.dead ? 'silent' : 'anew');
}
/** For whoever plays: counts how long the clock has stood still although the output says that it runs. Time in which nobody asked, or in which the app was not on show, does not count. */
export class Standstill { private was = -1; private last = 0; private sum = 0; get now(): boolean { const c = ac(), w = performance.now(), d = Math.min(w - this.last, 250); this.last = w; if (c.currentTime !== this.was || c.state !== 'running' || document.hidden) { this.was = c.currentTime; this.sum = 0; return false; } return (this.sum += d) > 3000; } }
/** The native shell sets the phone's audio session; elsewhere the browser's own setting is used when it exists. */
export function audioSession(type: 'playback' | 'play-and-record') { try { native()?.AudioMode?.set({ mode: type === 'playback' ? 'play' : 'measure' }).catch(() => {}); } catch { /* not in the shell */ } try { const s = (navigator as any).audioSession; if (s) s.type = type; } catch { /* older system */ } }
if (typeof document !== 'undefined') { const wake = () => { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }; document.addEventListener('pointerdown', wake, { passive: true }); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }); }

/** Sounds are kept up to about 80 MB; the ones not heard for the longest time go first. */
let held = 0; const drop = () => { const k = bufs.keys().next().value!; held -= bufs.get(k)!.length; bufs.delete(k); };
const store = (key: string, y: Float32Array, fs: number): AudioBuffer => { const b = ac().createBuffer(1, y.length, fs); b.getChannelData(0).set(y); held += y.length; while (held > 2e7 && bufs.size) drop(); bufs.set(key, b); return b; };
/* Sounds made in the background thread before the first touch, when there is no audio output yet, wait here. */
const made = new Map<string, { y: Float32Array; fs: number }>(), asked = new Map<string, Promise<void>>(), keyOf = (n: Need) => (n[0] === 'p' ? 'p' + n[1] + n[2] + n[3] : n[0] === 'k' ? 'k' + n[1] : n[1]);
/** Makes these sounds in the background, so that nothing has to be computed while the music runs. Done when the last one is there. */
export async function prepare(all: Need[]): Promise<void> {
  const N = all.filter((n) => n[0] !== 'k'), keys = all.flatMap((n) => (n[0] === 'k' ? [n[1]] : [])), opened = keys.length ? openKeys(keys).catch(() => { /* the page says so */ }) : null;
  const fs = ctx?.sampleRate || 48000, todo = N.filter((n) => { const k = keyOf(n); return !bufs.has(k) && !made.has(k) && !asked.has(k); }); for (let i = 0; i < todo.length; i += 3) { const part = todo.slice(i, i + 3), p = work<Float32Array[]>('sounds', { fs, list: part }).then((L) => part.forEach((n, j) => { if (!L[j]?.length) return; if (ctx) store(keyOf(n), L[j], fs); else made.set(keyOf(n), { y: L[j], fs }); })).catch(() => { /* made when they are played */ }).then(() => { part.forEach((n) => asked.delete(keyOf(n))); while (made.size > 90) made.delete(made.keys().next().value!); }); part.forEach((n) => asked.set(keyOf(n), p)); } await Promise.all([opened, ...N.map((n) => asked.get(keyOf(n)))]);
}
function buf(key: string, make: (fs: number) => Float32Array | null): AudioBuffer | null { const h = bufs.get(key); if (h) { bufs.delete(key); bufs.set(key, h); return h; } const m = made.get(key), fs = m ? m.fs : ac().sampleRate, y = m ? m.y : make(fs); made.delete(key); return y?.length ? store(key, y, fs) : null; }
const make = (n: Need) => buf(keyOf(n), (fs) => sound(n, fs));
export const strokeBuf = (i: InstId, s: string, v = 0) => make(['p', i, s, v]);
// strokes that were worked out before the recordings came are not kept beside them
fresh.come = () => { for (const k of [...bufs.keys()]) if (/^p|^c(riqq|darbuka)/.test(k)) { held -= bufs.get(k)!.length; bufs.delete(k); } for (const k of [...made.keys()]) if (k[0] === 'p') made.delete(k); };
if (typeof document !== 'undefined') setTimeout(() => openDrums(), 1500);
export const clickBuf = (v: ClickVoice, l: 0 | 1 | 2) => buf('c' + v + l, (fs) => renderClick(v, l, fs));
/** What a stroke of the oud needs, in the voice of the oud that is chosen. Sounds of the player's own oud carry the number of its recording: when that changes they are made anew. */
export const needOf = (s: Stroke): Need => { if (s.key) return ['k', keyFor(s.f).k]; const k = settings.value.oud, q = soundOf(s, k); return ['o', nameOf(s, k) + (k === 'mine' ? '#' + given : ''), q.f, q.sec, q.o]; };
let given = 0; export const newVoice = () => { given++; for (const k of [...bufs.keys()]) if (/^om/.test(k)) { held -= bufs.get(k)!.length; bufs.delete(k); } for (const k of [...made.keys()]) if (/^om/.test(k)) made.delete(k); };
export const openStrings = (): number[] => courses.value.map((c) => c.freq).sort((a, b) => a - b);
/** Starts a stroke so that it speaks exactly at t, bends it as the finger does, and ends it the way it should end. */
export function strike(s: Stroke, t: number, gain: number): { src: AudioBufferSourceNode; g: GainNode; end: number } | null {
  if (s.key) { const { k, rate } = keyFor(s.f), b = keyBuf(k), v = start(b, t - KEY_LEAD / rate, gain * s.v, bus.piano), end = t + s.d; if (!v) return null; try { v.src.playbackRate.value = rate; v.g.gain.setTargetAtTime(0, end, s.fade); v.src.stop(end + s.fade * 7.5 + 0.02); } catch { /* ended */ } return { ...v, end: end + s.fade * 7.5 }; }
  const v = start(make(needOf(s)), t - LEAD, gain * s.v, s.damp ? bus.damp : bus.oud); if (!v) return null; if (still) { still = false; const x = ac().currentTime; ring.gain.cancelScheduledValues(x); ring.gain.setTargetAtTime(1, Math.max(x, t - LEAD), 0.004); } const r = v.src.playbackRate, line = (a: number, b: number, n: number) => { const q = new Float32Array(n); for (let i = 0; i < n; i++) q[i] = bendAt(s, a + ((b - a) * i) / (n - 1)); try { r.setValueCurveAtTime(q, Math.max(ac().currentTime, t + a), b - a); } catch { /* an older phone plays the note straight */ } };
  if (s.from && s.slide) line(0, s.slide, 14); if (s.glide && s.last) line(s.d - s.last, s.d, 16); if (s.shake && s.d > 0.55) line(0.34, s.d, Math.max(8, Math.round((s.d - 0.34) * 44))); const end = t + s.d; try { v.g.gain.setTargetAtTime(0, end, s.fade); v.src.stop(end + s.fade * 7.5 + 0.02); } catch { /* ended */ } return { ...v, end: end + s.fade * 7.5 };
}
let mute = false;
/** Goes through something that starts sounds without starting any: what they need is made, and nothing is heard. */
export const hushed = (f: () => void) => { mute = true; try { f(); } finally { mute = false; } };
export function start(b: AudioBuffer | null, t: number, gain: number, to: AudioNode, pan = 0): { src: AudioBufferSourceNode; g: GainNode } | null {
  if (!b || mute) return null; const c = ac(), src = c.createBufferSource(), g = c.createGain(); src.buffer = b; g.gain.value = gain; src.connect(g); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); } else g.connect(to); src.start(Math.max(t, c.currentTime)); return { src, g };
}
interface Plucked { t?: number; gain?: number; dur?: number; up?: boolean }
const single = (freq: number, o: Plucked): Stroke => { const g = o.gain ?? 0.8; return { t: 0, d: o.dur ?? 3.2, fade: 0.05, f: freq, v: 1, up: !!o.up, open: courseOf(freq, openStrings()).open, force: g > 0.95 ? 2 : g < 0.45 ? 0 : 1, touch: 'pick', seed: 0 }; };
/** Plucks one string of the oud now (or at t). Returns a way to damp it. */
export function pluck(freq: number, o: Plucked = {}) {
  const c = ac(), t = Math.max(o.t ?? c.currentTime, c.currentTime) + LEAD, v = strike(single(freq, o), t, o.gain ?? 0.8);
  return () => { if (!v) return; const x = ac().currentTime; try { v.g.gain.cancelScheduledValues(x); v.g.gain.setTargetAtTime(0, x, 0.03); v.src.stop(x + 0.25); } catch { /* ended */ } };
}
/** Notes one after the other, on the clock of the sound: they are made first and then handed over together, so a busy page makes none of them late. Gives their moments and a way to stop them. */
export async function inTurn(freqs: number[], gap: number, o: Plucked = {}): Promise<{ at: number[]; stop: () => void }> { const c = await unlock(), q = { dur: gap + 0.12, ...o }; await Promise.race([prepare(freqs.map((f) => needOf(single(f, q)))), new Promise((r) => setTimeout(r, 1200))]); const t0 = c.currentTime + 0.08, cut = freqs.map((f, i) => pluck(f, { ...q, t: t0 + i * gap })); return { at: freqs.map((_, i) => t0 + i * gap), stop: () => cut.forEach((x) => x()) }; }
/** The same for notes that each have a moment and a length of their own, in seconds from the first. */
export async function atTimes(L: { f: number; at: number; d: number }[], gain = 0.8): Promise<{ at: number; stop: () => void }> { const c = await unlock(); await Promise.race([prepare(L.map((x) => needOf(single(x.f, { dur: x.d, gain })))), new Promise((r) => setTimeout(r, 1500))]); const t0 = c.currentTime + 0.08, cut = L.map((x) => pluck(x.f, { t: t0 + x.at, dur: x.d, gain })); return { at: t0, stop: () => cut.forEach((x) => x()) }; }
/** A stroke of a drum as the drummer has set it: at its moment, as strong as it is meant, and stopped when the same skin is struck again. spt: seconds of a tick. */
export function struck(b: Blow, t: number, spt: number): { src: AudioBufferSourceNode; g: GainNode; end: number } | null {
  const I = instById(b.inst), v = start(strokeBuf(b.inst, b.s, b.way), t, b.v * I.gain * LOUD, bus.perc, I.pan * 0.6); if (!v) return null; v.src.playbackRate.value = b.rate; if (b.cut === undefined || b.cut * spt > 1.5) return { ...v, end: t + 1.6 };
  const at = t + b.cut * spt, rel = b.rel ?? 0.02, end = at + rel * 7; try { v.g.gain.setTargetAtTime(0, at, rel); v.src.stop(end + 0.01); } catch { /* ended */ } return { ...v, end };
}
export function stroke(inst: InstId, s: string, t?: number, v = 1, variant = 0) { const I = instById(inst); start(strokeBuf(inst, s, variant), t ?? ac().currentTime, v * I.gain * LOUD, bus.perc, I.pan * 0.6); }
/** How long after it is sent a sound is heard: what the phone says, and what the player has added for headphones that do not say it. */
export const latency = () => (ctx ? ((ctx as any).outputLatency || ctx.baseLatency || 0.02) + settings.value.lag / 1000 : 0);
