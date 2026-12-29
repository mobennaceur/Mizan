/* The metronome: live on the audio clock, and as a prepared track when the phone is locked. */
import { signal } from '@preact/signals';
import { BeatClock, type MetroConfig, type Tick, beatSec, metroShape, renderMetronome, toWav } from '../../engine/metronome.ts';
import { clicksOf } from '../../engine/pulse.ts';
import { type Band, layApart, layDrums, onBeat } from '../../engine/beatdrum.ts';
import { type Blow, soundsOf } from '../../engine/drummer.ts';
import { soft } from '../../engine/percussion.ts';
import { type Beside, Company } from './beside.ts';
import { openDrums } from './drums.ts';
import { Standstill, ac, bus, clickBuf, latency, outlet, prepare, start, strokeBuf, struck, unlock } from './core.ts';
interface Sent { src: AudioBufferSourceNode; g: GainNode; t: number; end: number }
export class Metro implements Beside {
  /** What sounds beside it with a speed of its own. */ company = new Company(this); on = signal(false); bpm = signal(0); clock: BeatClock | null = null; private t0 = 0; private timer: any = 0; private q: Tick[] = []; private pend: Tick | null = null; private live: Sent[] = []; private began = 0; used = 0; private turn = 0;
  /** The rhythm that is tied to the beats of this clock, if the player wants one speed for both. */
  private band: Band | null = null; private cycle = { n: -1, L: [] as Blow[], key: '' };
  private plan: { cfg: MetroConfig; band: Band | null } | null = null;
  /** What it will play when it is told to begin; what it plays from now on when it is already running. */
  put(cfg: MetroConfig, band: Band | null = null) { this.plan = { cfg, band }; if (this.on.value) this.update(cfg, band); }
  async warmUp() { const p = this.plan; if (!p) return; for (const l of [0, 1, 2] as const) clickBuf(p.cfg.voice, l); if (p.band) { await Promise.race([this.make(p.cfg, p.band), new Promise((r) => setTimeout(r, 1500))]); onBeat(p.band, p.cfg, new BeatClock({ ...p.cfg, countIn: 0 }).next()).forEach((h) => strokeBuf(h.b.inst, h.b.s, h.b.way)); } }
  begin(at: number) { const p = this.plan; if (!p || this.on.value) return; this.turn++; this.lull = new Standstill(); this.band = p.band; this.cycle.n = -1; this.clock = new BeatClock({ ...p.cfg }); this.t0 = at; this.q = []; this.pend = null; this.on.value = true; this.began = ac().currentTime; this.pump(); this.timer = setInterval(() => this.pump(), 30); }
  end() { this.stop(); }
  async play(cfg: MetroConfig, band: Band | null = null) {
    if (this.on.value) return; const turn = ++this.turn, c = await unlock(); if (turn !== this.turn || this.on.value || outlet.dead) return; this.plan = { cfg, band }; await Promise.race([Promise.all([this.warmUp(), this.company.warmUp()]), new Promise((r) => setTimeout(r, 1700))]); if (turn !== this.turn || this.on.value) return;
    const at = c.currentTime + 0.1; this.begin(at); this.company.begin(at + cfg.countIn * cfg.beats * beatSec(cfg, cfg.bpm)); // whoever goes beside it comes in after the count
  }
  nextBar(): number { const now = ac().currentTime + 0.12, c = this.clock, k = this.pend || this.q[this.q.length - 1]; if (!c || !k) return now; let t = this.t0 + k.t; if (k.beat || k.sub) t += (c.cfg.beats - k.beat) * k.len; while (t < now) t += c.cfg.beats * k.len; return t; }
  /** The sounds of the rhythm are made before they are due. */
  private async make(cfg: MetroConfig, b: Band) { await Promise.race([openDrums(), new Promise((r) => setTimeout(r, 1000))]); const L = soundsOf(b.r, { kit: b.kit, dress: b.dress, spt: beatSec(cfg, cfg.bpm) / (192 / cfg.unit) }).map((n) => ['p', ...n] as any); await prepare(L.slice(0, 14)); prepare(L.slice(14)); }
  private lull = new Standstill();
  private pump() {
    if (!this.clock) return; if (this.lull.now) { this.stop(); outlet.lost?.('stopped'); return; } const c = ac(), lim = c.currentTime + (document.hidden ? 1.4 : 0.35), late = c.currentTime - 0.05;
    for (let i = 0; i < 200; i++) {
      const k = this.pend || this.clock.next(); if (this.t0 + k.t > lim) { this.pend = k; break; } this.pend = null; this.q.push(k); const cfg = this.clock.cfg;
      if (!k.silent && this.t0 + k.t > late) { const v = start(clickBuf(cfg.voice, k.level), this.t0 + k.t, 0.95, bus.click); if (v) this.live.push({ ...v, t: this.t0 + k.t, end: this.t0 + k.t + 0.4 }); }
      if (this.band) for (const h of onBeat(this.band, cfg, k, this.cycle)) { const t = this.t0 + h.t; if (t < late) continue; const v = struck(h.b, Math.max(0, t), h.spt); if (v) this.live.push({ ...v, t }); }
    }
    if (this.q.length > 200) this.q.splice(0, 100); if (this.live.length > 60) this.live = this.live.filter((v) => v.end > c.currentTime);
  }
  /** Changes while it runs. The speed changes at the next beat, for the clicks and the rhythm alike. Another meter or another rhythm begins on the next beat, as a new first beat. */
  update(cfg: MetroConfig, band: Band | null = this.band) {
    if (!this.clock) return; const was = this.clock.cfg, other = (band?.r.id || '') !== (this.band?.r.id || '') || (!!band && (cfg.beats !== was.beats || cfg.unit !== was.unit)); if (band && other) this.make(cfg, band); this.band = band;
    if (other) { const now = ac().currentTime + 0.08, k = [...this.q, ...(this.pend ? [this.pend] : [])].find((x) => x.sub === 0 && this.t0 + x.t > now), at = k ? this.t0 + k.t : now + 0.1; this.live.forEach((v) => { if (v.t > at - 0.02) try { v.src.stop(); } catch { /* it has not begun */ } }); this.live = this.live.filter((v) => v.t <= at - 0.02); this.q = this.q.filter((x) => this.t0 + x.t < at - 1e-6).map((x) => ({ ...x, t: this.t0 + x.t - at })); this.pend = null; this.t0 = at; this.cycle.n = -1; this.clock = new BeatClock({ ...cfg, countIn: 0 }); return; }
    const b = cfg.bpm !== was.bpm || cfg.per !== was.per, live = this.clock.bpm; this.clock.cfg = { ...cfg }; if (b) this.clock.setBpm(cfg.bpm); else this.clock.bpm = live;
  }
  stop() { this.turn++; this.company.end(); if (!this.on.value) return; clearInterval(this.timer); const c = ac(); this.used += c.currentTime - this.began; this.live.forEach((v) => { try { v.g.gain.setTargetAtTime(0, c.currentTime, 0.02); v.src.stop(c.currentTime + 0.12); } catch { /* ended */ } }); this.live = []; this.on.value = false; this.clock = null; this.pend = null; }
  /** The click being heard now. */
  now(): Tick | null { if (!this.on.value) return null; const t = ac().currentTime - latency() - this.t0; let k: Tick | null = null; for (const q of this.q) { if (q.t <= t) k = q; else break; } return k; }
}
export const metro = new Metro();

/* ---------- sound that goes on with the screen locked ---------- */
export const bg = signal<{ title: string; sub: string; playing: boolean } | null>(null); let el: HTMLAudioElement | null = null, url = '';
/** The browser stops live sound when the phone is locked. A prepared track in an audio element goes on, with the controls of the lock screen. */
export async function playTrack(wav: Uint8Array, title: string, sub: string, loop = true) {
  stopTrack(); url = URL.createObjectURL(new Blob([wav as any], { type: 'audio/wav' })); el = new Audio(url); el.loop = loop; el.setAttribute('playsinline', ''); const e = el; e.onpause = () => { if (bg.value) bg.value = { ...bg.value, playing: false }; }; e.onplay = () => { if (bg.value) bg.value = { ...bg.value, playing: true }; }; e.onended = () => stopTrack(); bg.value = { title, sub, playing: true };
  try { const m = navigator.mediaSession; if (m) { m.metadata = new MediaMetadata({ title, artist: 'ميزان', album: sub, artwork: [{ src: 'icons/oud-512.png', sizes: '512x512', type: 'image/png' }] }); m.setActionHandler('play', () => e.play()); m.setActionHandler('pause', () => e.pause()); m.setActionHandler('stop', () => stopTrack()); } } catch { /* no lock screen controls */ }
  await e.play();
}
export const toggleTrack = () => { if (!el) return; if (el.paused) el.play().catch(() => {}); else el.pause(); };
export function stopTrack() { if (el) { el.onpause = null; el.pause(); el.removeAttribute('src'); el.load(); el = null; } if (url) { URL.revokeObjectURL(url); url = ''; } bg.value = null; }
/** About ten minutes of the metronome as one track, ending on a whole bar so that it can loop. The rhythm that goes with it is on the same beats. */
export function metroTrack(cfg: MetroConfig, band: Band | null = null, vol = { click: 1, drums: 0.62 }, side: (Band & { bpm: number }) | null = null): Uint8Array {
  const fs = band || side ? 32000 : 22050, bar = beatSec(cfg, cfg.bpm) * cfg.beats, ramp = cfg.ramp.on, whole = Math.max(1, Math.round(clicksOf([cfg.beats, cfg.unit], metroShape(cfg)).span / ((192 / cfg.unit) * cfg.beats))), total = band || side ? 300 : 600, unitBars = whole * Math.ceil((ramp ? Math.min(400, Math.ceil(total / bar)) : side ? Math.ceil(total / bar) : Math.max(1, Math.min(64, Math.ceil(30 / bar)))) / whole), { y, ticks } = renderMetronome({ ...cfg, countIn: 0 }, unitBars, fs);
  if (band || side) { if (vol.click !== 1) for (let i = 0; i < y.length; i++) y[i] *= vol.click; if (band) layDrums(y, fs, band, cfg, ticks, vol.drums, soft); else layApart(y, fs, side!, side!.bpm, vol.drums, soft); } if (ramp) return toWav(y, fs);
  const reps = Math.max(1, Math.ceil((total * fs) / y.length)), z = new Float32Array(y.length * reps); for (let i = 0; i < reps; i++) z.set(y, i * y.length); return toWav(z, fs);
}
