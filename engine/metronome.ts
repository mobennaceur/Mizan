/* Metronome timing: an endless sequence of clicks with accents, subdivisions, count-in and tempo ramps. Pure, no audio API. */
import { renderClick, type ClickVoice } from './percussion.ts';
import { type ShapeId, clicksOf, fits } from './pulse.ts';

/** 0 silent, 1 light, 2 normal, 3 strong. */
export type Accent = 0 | 1 | 2 | 3;
export interface Ramp { on: boolean; mode: 'step' | 'smooth'; to: number; step: number; every: number }
export interface MetroConfig {
  bpm: number; beats: number; unit: 4 | 8 | 2; accents: Accent[]; sub: 1 | 2 | 3 | 4; /** the note shape that says when it clicks; without it the older number of parts holds */ shape?: string | null; shuffle: boolean;
  voice: ClickVoice; countIn: number; ramp: Ramp;
  /** the rhythm that is played on the same beats; without one the metronome is on its own */ rhythm?: string | null; /** what the number counts, in ticks, when it is not the unit of the meter: a dotted quarter in 6/8 */ per?: number;
}
/** How long one beat of the meter lasts, in seconds, when the number says bpm. */
export const beatSec = (c: Pick<MetroConfig, 'unit' | 'per'>, bpm: number): number => (60 / bpm) * (c.per ? 192 / c.unit / c.per : 1);
export const BPM_MIN = 20, BPM_MAX = 320;
export const clampBpm = (b: number) => Math.max(BPM_MIN, Math.min(BPM_MAX, b));
export const defaultAccents = (beats: number, unit = 4): Accent[] => {
  const a = Array.from({ length: beats }, (_, i) => (i === 0 ? 3 : 2) as Accent);
  if (unit === 8 && beats % 3 === 0 && beats > 3) return a.map((_, i) => (i === 0 ? 3 : i % 3 === 0 ? 2 : 1) as Accent);
  if (unit === 8 && beats === 10) return a.map((_, i) => (i === 0 ? 3 : i === 5 || i === 3 || i === 7 ? 2 : 1) as Accent); // samai grouping 3+2+2+3
  if (beats === 4) a[2] = 2;
  return a;
};
export const defaultMetro = (): MetroConfig => ({ bpm: 80, beats: 4, unit: 4, accents: defaultAccents(4), sub: 1, shuffle: false, voice: 'wood', countIn: 0, ramp: { on: false, mode: 'step', to: 120, step: 5, every: 4 } });

/** The shape in use: the one chosen when it goes into this bar, else what the older number of parts meant for this unit. */
export function metroShape(c: Pick<MetroConfig, 'beats' | 'unit' | 'sub' | 'shape'>): ShapeId { if (c.shape && fits([c.beats, c.unit], c.shape as ShapeId)) return c.shape as ShapeId; return (({ 2: ['h', 'q', 'e3', 'e'], 4: ['q', 'e', 'e3', 's'], 8: ['e', 's', 's', 't'] } as Record<number, ShapeId[]>)[c.unit] || ['q', 'e', 'e3', 's'])[(c.sub || 1) - 1]; }
/** What happens inside one beat of the bar: where, whether it clicks, and whether it is a beat of its own. The beat itself is always there, silent when the shape passes over it. */
export function cellsOf(c: MetroConfig, bar: number, beat: number): { f: number; hit: boolean; lvl: 0 | 1 | 2; held?: boolean }[] {
  const u = 192 / c.unit, { span, list } = clicksOf([c.beats, c.unit], metroShape(c)), q = ((((bar * c.beats + beat) * u) % span) + span) % span, own = list.filter((h) => h.at >= q - 1e-6 && h.at < q + u - 1e-6).map((h) => ({ f: (h.at - q) / u, hit: true, lvl: h.lvl, held: h.held })); if (c.shuffle && own.length === 2 && Math.abs(own[1].f - 0.5) < 1e-6) own[1].f = 2 / 3;
  return own.length && own[0].f < 1e-6 ? own : [{ f: 0, hit: false, lvl: 0 }, ...own];
}
export interface Tick { t: number; dur: number; /** the whole beat this click belongs to, in seconds */ len: number; bar: number; beat: number; sub: number; level: 0 | 1 | 2; silent: boolean; countIn: boolean; bpm: number }

/** Produces clicks one after the other. Changes of cfg.bpm take effect at the next beat, changes of beats at the next bar. */
export class BeatClock {
  cfg: MetroConfig; t = 0; bar: number; beat = 0; sub = 0; bpm: number;
  private beatStart = 0; private barsDone = 0; private beats: number;
  constructor(cfg: MetroConfig) { this.cfg = cfg; this.bpm = clampBpm(cfg.bpm); this.bar = cfg.countIn > 0 ? -cfg.countIn : 0; this.beats = cfg.beats; }
  /** Sets the tempo from outside: the ramp, if any, goes on from here. */
  setBpm(b: number) { this.cfg.bpm = clampBpm(b); this.bpm = this.cfg.bpm; }
  next(): Tick {
    const c = this.cfg, beatDur = beatSec(c, this.bpm), count = this.bar < 0, L = count ? [{ f: 0, hit: true, lvl: 1 as const, held: false }] : cellsOf(c, this.bar, this.beat), k = Math.min(this.sub, L.length - 1), x = L[k], end = L[k + 1]?.f ?? 1, acc = count ? (this.beat === 0 ? 3 : 2) : c.accents[this.beat] ?? 2; // the count-in falls on the beats only
    const tick: Tick = {
      t: this.beatStart + x.f * beatDur, dur: (end - x.f) * beatDur, len: beatDur, bar: this.bar, beat: this.beat, sub: k,
      level: x.f > 0 ? (x.lvl ? 1 : 0) : acc === 3 ? (x.held && this.beat === 0 ? 1 : 2) : acc === 1 || x.held ? 0 : 1, /* a beat inside a long note is softer than its beginning, unless the player has made it a strong one */ silent: !x.hit || (x.f === 0 && acc === 0), countIn: count, bpm: this.bpm,
    };
    this.sub = k + 1;
    if (this.sub >= L.length) {
      this.sub = 0; this.beatStart += beatDur; this.beat++;
      if (this.beat >= this.beats) { this.beat = 0; this.bar++; this.beats = c.beats; if (this.bar > 0) { this.barsDone++; this.rampBar(); } }
      else if (this.bar >= 0) this.rampBeat();
    }
    return tick;
  }
  private get goingUp() { return this.cfg.ramp.to >= this.bpm; }
  private rampBar() {
    const r = this.cfg.ramp; if (!r.on) return;
    if (r.mode === 'step') {
      if (this.barsDone % Math.max(1, r.every) !== 0 || this.bpm === r.to) return;
      const s = Math.abs(r.step) * (this.goingUp ? 1 : -1), b = this.bpm + s;
      this.bpm = clampBpm(s > 0 ? Math.min(r.to, b) : Math.max(r.to, b));
    } else this.rampBeat();
  }
  private rampBeat() {
    const r = this.cfg.ramp; if (!r.on || r.mode !== 'smooth') return;
    const total = Math.max(1, r.every) * this.cfg.beats, done = this.barsDone * this.cfg.beats + this.beat;
    this.bpm = done >= total ? r.to : clampBpm(this.cfg.bpm + ((r.to - this.cfg.bpm) * done) / total);
  }
}

/** Renders the first `bars` bars (after the count-in) to audio. Returns the samples and the click times. */
export function renderMetronome(cfg: MetroConfig, bars: number, fs: number): { y: Float32Array; ticks: Tick[] } {
  const clock = new BeatClock({ ...cfg, accents: cfg.accents.slice(), ramp: { ...cfg.ramp } }), ticks: Tick[] = [];
  for (;;) { const k = clock.next(); if (k.bar >= bars) break; ticks.push(k); }
  const last = ticks[ticks.length - 1], y = new Float32Array(Math.round((last.t + last.dur) * fs));
  const voices = [0, 1, 2].map((l) => renderClick(cfg.voice, l as 0 | 1 | 2, fs));
  ticks.forEach((k) => { if (k.silent) return; const s = voices[k.level], at = Math.round(k.t * fs); for (let i = 0; i < s.length; i++) y[(at + i) % y.length] += s[i] * 0.9; });
  for (let i = 0; i < y.length; i++) y[i] = Math.max(-1, Math.min(1, y[i]));
  return { y, ticks };
}

/** Tempo from taps: the median gap of the last taps, or null with fewer than two. */
export function tapTempo(times: number[]): number | null {
  const t = times.slice(-8), gaps: number[] = [];
  for (let i = 1; i < t.length; i++) gaps.push(t[i] - t[i - 1]);
  if (!gaps.length) return null;
  gaps.sort((a, b) => a - b);
  return clampBpm(Math.round(60 / gaps[gaps.length >> 1]));
}
export function tempoName(b: number): string {
  return b < 50 ? 'ثقيل جدًا' : b < 70 ? 'بطيء' : b < 92 ? 'متمهّل' : b < 116 ? 'معتدل' : b < 146 ? 'نشيط' : b < 184 ? 'سريع' : 'سريع جدًا';
}

/* ---------- WAV ---------- */
export function toWav(y: Float32Array, fs: number): Uint8Array {
  const b = new ArrayBuffer(44 + y.length * 2), v = new DataView(b), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + y.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, fs, true); v.setUint32(28, fs * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, y.length * 2, true);
  for (let i = 0; i < y.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, y[i])) * 32767, true);
  return new Uint8Array(b);
}
export function readWav(u: Uint8Array): { y: Float32Array; fs: number } {
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength); let o = 12, fs = 44100, ch = 1, bits = 16, y = new Float32Array(0), fmt = 1;
  while (o + 8 <= v.byteLength) {
    const id = String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]), n = v.getUint32(o + 4, true);
    if (id === 'fmt ') { fmt = v.getUint16(o + 8, true); ch = v.getUint16(o + 10, true); fs = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true); }
    else if (id === 'data') {
      const N = Math.floor(Math.min(n, v.byteLength - o - 8) / (bits / 8) / ch); y = new Float32Array(N);
      for (let i = 0; i < N; i++) { let s = 0; for (let c = 0; c < ch; c++) { const p = o + 8 + (i * ch + c) * (bits / 8); s += fmt === 3 ? v.getFloat32(p, true) : bits === 16 ? v.getInt16(p, true) / 32768 : v.getInt32(p, true) / 2147483648; } y[i] = s / ch; }
      break;
    }
    o += 8 + n + (n & 1);
  }
  return { y, fs };
}
