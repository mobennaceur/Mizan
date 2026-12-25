/* Following the player: the microphone feeds the follower on every frame, and the green line reads its place from it. */
import type { Performance } from '../../engine/score.ts';
import { Follower } from '../../engine/follow.ts';
import type { Cur } from '../ui/views.tsx';
import { tickOf } from './cursor.ts';
import { Mic } from './mic.ts';
export class Live {
  mic: Mic; f: Follower; perf: Performance; own: boolean;
  private constructor(mic: Mic, perf: Performance, bpm: number, own: boolean, a4: number, from: number) { this.mic = mic; this.perf = perf; this.own = own; this.f = new Follower(perf, { bpm, fs: mic.fs, a4, from }); }
  /** Opens the microphone, or listens to one that is already open for a recording. */
  static async open(perf: Performance, o: { bpm: number; a4: number; from?: number; mic?: Mic }): Promise<Live> { const m = o.mic || new Mic(); if (!o.mic) await m.open(16384); m.fresh(); return new Live(m, perf, o.bpm, !o.mic, o.a4, o.from ?? 0); }
  /** Called on every frame. */
  step(): Cur | null { const y = this.mic.fresh(); if (y.length) this.f.push(y); return this.cur(); }
  cur(): Cur | null { const p = this.f.place, E = this.perf.events; if (p.i < 0) return null; const e = E[p.i], n = E[p.i + 1], still = this.f.now - p.t > Math.max(1.6, (e.dur / 48) * this.f.spb * 2.2); return { mi: e.mi, ni: e.ni, to: n ? { mi: n.mi, ni: n.ni } : null, f: this.f.along, k: tickOf(this.perf, p.i, this.f.along), look: still ? 'wait' : p.ok ? '' : 'err' }; }
  /** Bar in playing order where the player is. */
  get bar(): number { return this.f.place.i < 0 ? -1 : this.perf.events[this.f.place.i].bar; }
  restart(from: number) { const bpm = 60 / this.f.spb; this.f = new Follower(this.perf, { bpm, fs: this.mic.fs, from }); }
  close() { if (this.own) this.mic.close(); }
}
