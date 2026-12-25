/* The metronome: live on the audio clock, and as a prepared track when the phone is locked. */
import { signal } from '@preact/signals';
import { BeatClock, type MetroConfig, type Tick, metroShape, renderMetronome, toWav } from '../../engine/metronome.ts';
import { clicksOf } from '../../engine/pulse.ts';
import { Standstill, ac, bus, clickBuf, latency, outlet, start, unlock } from './core.ts';
class Metro {
  on = signal(false); bpm = signal(0); clock: BeatClock | null = null; private t0 = 0; private timer: any = 0; private q: Tick[] = []; private pend: Tick | null = null; private live: { src: AudioBufferSourceNode; g: GainNode }[] = []; private began = 0; used = 0;
  async play(cfg: MetroConfig) { if (this.on.value) return; const c = await unlock(); if (this.on.value || outlet.dead) return; this.lull = new Standstill(); this.clock = new BeatClock({ ...cfg }); this.t0 = c.currentTime + 0.1; this.q = []; this.pend = null; this.on.value = true; this.began = c.currentTime; this.pump(); this.timer = setInterval(() => this.pump(), 30); }
  private lull = new Standstill();
  private pump() { if (!this.clock) return; if (this.lull.now) { this.stop(); outlet.lost?.('stopped'); return; } const c = ac(), lim = c.currentTime + (document.hidden ? 1.4 : 0.35); for (let i = 0; i < 200; i++) { const k = this.pend || this.clock.next(); if (this.t0 + k.t > lim) { this.pend = k; break; } this.pend = null; this.q.push(k); if (!k.silent && this.t0 + k.t > c.currentTime - 0.05) { const v = start(clickBuf(this.clock.cfg.voice, k.level), this.t0 + k.t, 0.95, bus.click); if (v) this.live.push(v); } } if (this.q.length > 200) this.q.splice(0, 100); if (this.live.length > 40) this.live.splice(0, 20); }
  update(cfg: MetroConfig) { if (!this.clock) return; const b = cfg.bpm !== this.clock.cfg.bpm; const live = this.clock.bpm; this.clock.cfg = { ...cfg }; if (b) this.clock.setBpm(cfg.bpm); else this.clock.bpm = live; }
  stop() { if (!this.on.value) return; clearInterval(this.timer); this.used += ac().currentTime - this.began; const c = ac(); this.live.forEach((v) => { try { v.src.stop(c.currentTime + 0.01); } catch { /* ended */ } }); this.live = []; this.on.value = false; this.clock = null; this.pend = null; }
  /** The click being heard now. */
  now(): Tick | null { if (!this.on.value) return null; const t = ac().currentTime - latency() - this.t0; let k: Tick | null = null; for (const q of this.q) { if (q.t <= t) k = q; else break; } return k; }
}
export const metro = new Metro();

/* ---------- sound that goes on with the screen locked ---------- */
export const bg = signal<{ title: string; sub: string; playing: boolean } | null>(null); let el: HTMLAudioElement | null = null, url = '';
/** The browser stops live sound when the phone is locked. A prepared track in an audio element goes on, with the controls of the lock screen. */
export async function playTrack(wav: Uint8Array, title: string, sub: string, loop = true) {
  stopTrack(); url = URL.createObjectURL(new Blob([wav as any], { type: 'audio/wav' })); el = new Audio(url); el.loop = loop; el.setAttribute('playsinline', ''); const e = el; e.onpause = () => { if (bg.value) bg.value = { ...bg.value, playing: false }; }; e.onplay = () => { if (bg.value) bg.value = { ...bg.value, playing: true }; }; e.onended = () => stopTrack(); bg.value = { title, sub, playing: true };
  try { const m = navigator.mediaSession; if (m) { m.metadata = new MediaMetadata({ title, artist: 'ميزان', album: sub, artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] }); m.setActionHandler('play', () => e.play()); m.setActionHandler('pause', () => e.pause()); m.setActionHandler('stop', () => stopTrack()); } } catch { /* no lock screen controls */ }
  await e.play();
}
export const toggleTrack = () => { if (!el) return; if (el.paused) el.play().catch(() => {}); else el.pause(); };
export function stopTrack() { if (el) { el.onpause = null; el.pause(); el.removeAttribute('src'); el.load(); el = null; } if (url) { URL.revokeObjectURL(url); url = ''; } bg.value = null; }
/** About ten minutes of the metronome as one track, ending on a whole bar so that it can loop. */
export function metroTrack(cfg: MetroConfig): Uint8Array { const fs = 22050, bar = (60 / cfg.bpm) * cfg.beats * (4 / cfg.unit), ramp = cfg.ramp.on, whole = Math.max(1, Math.round(clicksOf([cfg.beats, cfg.unit], metroShape(cfg)).span / ((192 / cfg.unit) * cfg.beats))), unitBars = whole * Math.ceil((ramp ? Math.min(400, Math.ceil(600 / bar)) : Math.max(1, Math.min(64, Math.ceil(30 / bar)))) / whole); const { y } = renderMetronome({ ...cfg, countIn: 0 }, unitBars, fs); if (ramp) return toWav(y, fs); const n = Math.round(bar * unitBars * fs), reps = Math.max(1, Math.ceil((600 * fs) / n)), z = new Float32Array(n * reps); const one = y.subarray(0, n), tail = y.subarray(n); const base = new Float32Array(n); base.set(one); tail.forEach((v, i) => { if (i < n) base[i] += v; }); for (let i = 0; i < reps; i++) z.set(base, i * n); return toWav(z, fs); }
