/* Plays a score, a rhythm cycle and a click on one clock counted in ticks, so tempo, pattern and mix can change while it runs. */
import { signal } from '@preact/signals';
import { type Performance, TPQ, barTicksOf } from '../../engine/score.ts';
import { type Iqa, type KitSetting, cycleTicks, hitsOf, humanize } from '../../engine/iqa.ts';
import { type ClickVoice, type InstId, instById } from '../../engine/percussion.ts';
import { ac, bus, clickBuf, latency, pluckBuf, start, strokeBuf, unlock } from './core.ts';

export interface Score { perf: Performance | null; bpm: number; rhythm: Iqa | null; kit?: Partial<Record<InstId, KitSetting>>; fill?: boolean; click: boolean; clickVoice?: ClickVoice; countIn: boolean; loop: boolean; oud: number; beats?: [number, number]; factor?: (bar: number) => number; rest?: number }
export interface Beat { t: number; tick: number; spt: number }
const STEP = 6, AHEAD = 0.18;
export class Transport {
  s: Score; playing = signal(false); lap = signal(0); onEnd: (() => void) | null = null; onLap: ((n: number) => void) | null = null;
  private tick = 0; private t = 0; private marks: Beat[] = []; private timer: any = 0; private live: { src: AudioBufferSourceNode; g: GainNode; end: number }[] = []; private last: { g: GainNode; src: AudioBufferSourceNode } | null = null; private ei = 0; private next: Iqa | null | undefined; private r0 = 0; private wait = 0; private began = 0; seconds = 0;
  constructor(s: Score) { this.s = s; }
  get total() { return this.s.perf ? this.s.perf.totalTicks : Infinity; }
  set(p: Partial<Score>) { if ('rhythm' in p && this.playing.value && p.rhythm?.id !== this.s.rhythm?.id) { this.next = p.rhythm; p = { ...p }; delete p.rhythm; if (!this.s.rhythm) { this.s.rhythm = this.next!; this.next = undefined; this.r0 = this.barStart(this.tick); } } this.s = { ...this.s, ...p }; if (p.perf) this.seek(Math.min(this.tick, p.perf.totalTicks - 1)); }
  private barStart(k: number) { const p = this.s.perf; if (!p) return k; let a = 0; for (const b of p.barTicks) { if (k < a + b) return a; a += b; } return 0; }
  private barAt(k: number): [number, number] { const p = this.s.perf; if (!p) return [0, 0]; let a = 0; for (let i = 0; i < p.barTicks.length; i++) { if (k < a + p.barTicks[i]) return [i, a]; a += p.barTicks[i]; } return [p.barTicks.length - 1, a]; }
  private spt(k: number) { const f = this.s.factor && this.s.perf && k >= 0 ? this.s.factor(this.s.perf.order[this.barAt(k)[0]] ?? 0) : 1; return 60 / (this.s.bpm * Math.max(0.2, f)) / TPQ; }
  seek(k: number) { this.tick = Math.max(0, k); this.ei = this.s.perf ? this.s.perf.events.findIndex((e) => e.tick >= this.tick) : 0; if (this.ei < 0) this.ei = this.s.perf!.events.length; this.r0 = this.barStart(this.tick); if (this.playing.value) { this.hush(); this.t = ac().currentTime + 0.06; this.marks = []; } else this.marks = [{ t: 0, tick: this.tick, spt: 0 }]; }
  async play(from?: number) {
    if (this.playing.value) return; const c = await unlock(); if (from != null) this.seek(from); else if (this.tick >= this.total - 1) this.seek(0); this.lap.value = 0; this.t = c.currentTime + 0.12; this.marks = []; this.began = c.currentTime;
    if (this.s.countIn) { const m = this.s.perf ? this.s.perf.meters[this.barAt(this.tick)[0]] : this.s.beats || this.s.rhythm?.meter || [4, 4], beat = m[1] === 8 && m[0] % 3 === 0 && m[0] > 3 ? 72 : (TPQ * 4) / m[1], n = Math.max(1, Math.round(barTicksOf(m as any) / beat)), times = n <= 2 ? 2 : 1; for (let i = 0; i < n * times; i++) { const v = start(clickBuf(this.s.clickVoice || 'wood', i % n ? 1 : 2), this.t, 0.9, bus.click); if (v) this.live.push({ ...v, end: this.t + 0.3 }); this.marks.push({ t: this.t, tick: -1000 + i, spt: 0 }); this.t += beat * this.spt(this.tick); } }
    this.playing.value = true; this.pump(); this.timer = setInterval(() => this.pump(), 40);
  }
  private pump() { const c = ac(); if (c.state !== 'running' && c.currentTime === this.began) return; const lim = c.currentTime + (document.hidden ? 1.4 : AHEAD); let guard = 0; if (this.t < c.currentTime - 0.3) this.t = c.currentTime + 0.05; while (this.playing.value && this.t < lim && guard++ < 400) this.step(); this.live = this.live.filter((v) => v.end > c.currentTime); if (this.marks.length > 600) this.marks.splice(0, 300); }
  private step() {
    const s = this.s, k = this.tick, spt = this.spt(k), end = Math.min(k + STEP, this.total), at = (x: number) => this.t + (x - k) * spt; this.marks.push({ t: this.t, tick: k, spt });
    if (s.perf) { const E = s.perf.events; while (this.ei < E.length && E[this.ei].tick < end) { const e = E[this.ei++]; if (e.tick < k) continue; const t = at(e.tick); if (this.last) { try { this.last.g.gain.setTargetAtTime(0, t, 0.018); this.last.src.stop(t + 0.16); } catch { /* ended */ } } const d = e.dur * spt; if (s.oud > 0) { const v = start(pluckBuf(e.freq, e.pick === 'u' || (!e.pick && d < 0.22 && this.ei % 2 === 0)), t, s.oud * (e.tick === this.barAt(e.tick)[1] ? 0.88 : 0.76), bus.oud); if (v) { this.live.push({ ...v, end: t + 3.5 }); const nx = E[this.ei], gap = nx ? nx.tick - (e.tick + e.dur) : 1; if (gap > 0) { v.g.gain.setTargetAtTime(0, t + d, 0.03); try { v.src.stop(t + d + 0.25); } catch { /* ended */ } } this.last = v; } } } }
    if (s.rhythm && k >= 0) { const C = cycleTicks(s.rhythm); let q = (((k - this.r0) % C) + C) % C; const cyc = Math.floor((k - this.r0) / C); if (this.next !== undefined && q < STEP && q + (end - k) >= 0 && k - this.r0 >= 0 && (q === 0 || this.next === null)) { this.s.rhythm = this.next; this.next = undefined; this.r0 = k; q = 0; } const R = this.s.rhythm; if (R) hitsOf(R, { kit: s.kit, fill: s.fill }).forEach((h, i) => { if (h.o >= q && h.o < q + (end - k)) { const z = humanize(cyc, i), I = instById(h.inst), t = Math.max(0, at(k + h.o - q) + z.dt); const v = start(strokeBuf(h.inst, h.s, (cyc + i) % 3), t, h.v * (1 + z.dv) * I.gain, bus.perc, I.pan * 0.6); if (v) this.live.push({ ...v, end: t + 1.6 }); } }); }
    else if (this.next !== undefined && !s.rhythm) { this.s.rhythm = this.next; this.next = undefined; this.r0 = k; }
    if (s.click) { const p = s.perf, [b, a] = this.barAt(k), m = p ? p.meters[b] : s.beats || s.rhythm?.meter || [4, 4], beat = m[1] === 8 && m[0] % 3 === 0 && m[0] > 3 ? 72 : (TPQ * 4) / m[1], bar = p ? p.barTicks[b] : barTicksOf(m as any), q = p ? k - a : k % bar, i = Math.ceil(q / beat - 1e-6); if (i * beat < q + (end - k) && i * beat < bar) { const v = start(clickBuf(s.clickVoice || 'wood', i === 0 ? 2 : 1), at(k + i * beat - q), i === 0 ? 0.95 : 0.7, bus.click); if (v) this.live.push({ ...v, end: this.t + 0.4 }); } }
    this.t += (end - k) * spt; this.tick = end;
    if (this.tick >= this.total) { if (s.loop) { this.lap.value++; this.onLap?.(this.lap.value); this.tick = 0; this.ei = 0; this.r0 = 0; this.t += s.rest || 0; } else { const wait = (this.t - ac().currentTime) * 1000; clearInterval(this.timer); setTimeout(() => { if (this.playing.value) { this.finish(); this.tick = 0; this.ei = 0; this.marks = [{ t: 0, tick: 0, spt: 0 }]; this.onEnd?.(); } }, Math.max(0, wait) + 60); this.t = Infinity; } }
  }
  private finish() { clearInterval(this.timer); if (this.playing.value) this.seconds += ac().currentTime - this.began; this.playing.value = false; this.last = null; }
  private hush() { const c = ac(); this.live.forEach((v) => { try { v.g.gain.cancelScheduledValues(c.currentTime); v.g.gain.setTargetAtTime(0, c.currentTime, 0.02); v.src.stop(c.currentTime + 0.12); } catch { /* ended */ } }); this.live = []; this.last = null; }
  pause() { if (!this.playing.value) return; const k = this.now(); this.hush(); this.finish(); this.seek(this.s.perf ? this.barStart(Math.max(0, k)) : 0); }
  stop() { if (this.playing.value) { this.hush(); this.finish(); } this.next = undefined; this.seek(0); }
  /** Position heard at this moment, in ticks. Below zero during the count-in: -1000 + beat. */
  now(): number { if (!this.playing.value) return this.tick; const t = ac().currentTime - latency(); let m: Beat | null = null; for (let i = this.marks.length - 1; i >= 0; i--) if (this.marks[i].t <= t) { m = this.marks[i]; break; } if (!m) return this.marks[0]?.tick ?? this.tick; return m.spt ? Math.min(m.tick + (t - m.t) / m.spt, m.tick + STEP) : m.tick; }
  /** Seconds this transport has been sounding. */
  get used() { return this.seconds + (this.playing.value ? ac().currentTime - this.began : 0); }
}
