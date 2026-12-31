/* Plays a score, a rhythm cycle and a click on one clock counted in ticks, so tempo, pattern and mix can change while it runs. */
import { signal } from '@preact/signals';
import { type Meter, type Performance, TPQ, barHolding, barTicksOf } from '../../engine/score.ts'; import { speedAt } from '../../engine/pace.ts';
import { type Click, type ClickId, type ShapeId, clicksOf, noteClicks, pickup, shapeOf, unitOf } from '../../engine/pulse.ts';
import { type Iqa, type KitSetting, cycleTicks } from '../../engine/iqa.ts';
import { type Blow, type Dress, LOUD, type Place, blowsOf, fillAt, fixed, placeOf, placesFor, placesWith, soundsOf } from '../../engine/drummer.ts';
import { melosIn } from '../../engine/melos.ts';
import { type Part, type Var, varOf } from '../../engine/takht.ts';
import { type Beside, Company } from './beside.ts';
import { openDrums } from './drums.ts';
import { type ClickVoice, type InstId, instById } from '../../engine/percussion.ts';
import { type Manner, OudPlayer, playerOf } from '../../engine/voice.ts';
import { pianistOf } from '../../engine/piano.ts';
import type { Phrase } from '../../engine/sayr.ts';
import { type Ramp, settings } from '../store.ts';
import { Standstill, ac, bus, calm, clickBuf, hushed, latency, needOf, openStrings, outlet, prepare, start, strike, strokeBuf, struck, unlock } from './core.ts';
import type { Need } from '../jobs.ts';

export interface Score { perf: Performance | null; bpm: number; rhythm: Iqa | null; /** in a piece whose meter changes: the rhythm under each of its meters */ by?: Record<string, Iqa>; kit?: Partial<Record<InstId, KitSetting>>; /** how richly the drummer plays */ dress?: Dress; click: boolean; clickVoice?: ClickVoice; countIn: boolean; loop: boolean; oud: number; beats?: [number, number]; factor?: (bar: number) => number; rest?: number; /** the note shape that says when it clicks, or the notes of the piece themselves */ shape?: ClickId | null; /** only the first beat of every bar clicks; the player carries the others himself */ heads?: boolean; /** bars counted before the start */ countBars?: number; /** where the melody breathes, and how freely it is played */ phr?: Phrase[]; /** the ends of the phrases, where the player set them himself */ ends?: number[] | null; manner?: Manner; /** what plays the melody; the oud when nothing is said */ inst?: 'oud' | 'piano'; /** every second round is left to the player: the accompaniment goes on without the melody */ turns?: boolean; /** the tempo goes up or down by itself */ ramp?: Ramp | null }
export type Cue = Exclude<Part, 'go'>;
interface Mark { t: number; tick: number; spt: number; /** while the start is counted: how far the count has gone, in ticks */ c?: number }
/** The bar that is heard: its meter, how far it has gone in ticks, and its number. While the start is counted, or the metronome runs alone, it is a bar of the count. */
export interface Pulse { m: Meter; at: number; b: number; count: boolean; /** which written bar it is */ mi?: number }
/** Where what leads into the next phrase begins in a cycle that is played to a melody; -1 when nothing does. */
const leadAt = (L: Blow[], R: Iqa): number => { const F = L.filter((b) => b.role === 'fill' && b.inst === R.lead).map((b) => b.o), C = cycleTicks(R); return F.length && Math.max(...F) > C - 30 ? Math.min(...F.filter((o) => o > C * 0.35), C) : -1; };
const STEP = 6, AHEAD = 0.4; // seconds that are handed to the clock of the sound in advance: a page that stands still for a third of a second makes no note late
export class Transport implements Beside {
  /** What sounds beside this music with a speed of its own. */
  company = new Company(this); get on() { return this.playing; }
  async warmUp() { clearTimeout(this.soon); if (this.s.rhythm) await Promise.race([openDrums(), new Promise((r) => setTimeout(r, 1200))]); const [now, then] = this.needs(); await Promise.race([prepare(now), new Promise((r) => setTimeout(r, 1500))]); prepare(then); }
  /** Begins at a moment that another clock gives. */
  begin(at: number) { if (this.playing.value) return; this.turn++; clearTimeout(this.soon); Object.assign(this, { tick: 0, ei: 0, r0: 0, b0: 0, bars: 0, bar: -1, pre: 0, c0: 0, full: false, from: 0, marks: [], drum: null, t: at }); this.lap.value = 0; this.began = ac().currentTime; this.playing.value = true; this.run(); }
  end() { this.stop(); }
  nextBar(): number { const now = ac().currentTime + 0.1, p = this.s.perf, spt = this.spt(this.tick); if (this.pre > 0) return this.t + this.pre * spt; let k = this.tick; if (p) { const b = barHolding(p, k); if (b.from !== k) k = b.to; } else if (this.s.rhythm) { const C = cycleTicks(this.s.rhythm), q = (((k - this.r0) % C) + C) % C; if (q) k += C - q; } const t = this.t + (k - this.tick) * spt; return Number.isFinite(t) ? Math.max(now, t) : now; }
  /** What the player has asked of the drums, to be played once: it waits for the next place where it fits. */
  asked = signal<Cue | null>(null); /** what the drums play at the moment that is heard */ plays = signal<{ v: Var; part: Part } | null>(null); private last = Infinity; private saying: any[] = []; /** what was asked and is not written yet */ private want: Cue | null = null;
  s: Score; playing = signal(false); /** the metronome runs by itself, before the music */ alone = signal(false); lap = signal(0); onEnd: (() => void) | null = null; onLap: ((n: number) => void) | null = null; /** the tempo has moved by itself */ onTempo: ((bpm: number) => void) | null = null;
  private tick = 0; private t = 0; private marks: Mark[] = []; private timer: any = 0; private live: { src: AudioBufferSourceNode; g: GainNode; end: number }[] = []; private ei = 0; private next: Iqa | null | undefined; private nextBy: Score['by']; private r0 = 0; private began = 0; private bars = 0; private bar = -1; seconds = 0;
  private turn = 0; private soon: any = 0; private pre = 0; private c0 = 0; private full = false; private from = 0; private b0 = 0; // pre: what is left of the count, in ticks; full: the count clicks in the chosen shape; from: where the music starts; b0: the bar from which long shapes are counted
  constructor(s: Score) { this.s = s; if (s.perf || s.rhythm) this.warm(); }
  /** The hands that play this melody on the oud that is tuned and chosen now. */
  private who: OudPlayer | null = null; private sig = '';
  private get hands(): OudPlayer | null { const s = this.s; if (!s.perf) return null; const open = openStrings(), m = s.manner ?? settings.value.manner, sig = (s.inst || 'oud') + open.map((f) => f.toFixed(2)).join() + m + '|' + (s.phr || []).length; if (!this.who || this.of !== s.perf || sig !== this.sig) { this.who = s.inst === 'piano' ? pianistOf(s.perf, s.phr || [], m) : playerOf(s.perf, open, s.phr || [], m); this.of = s.perf; this.sig = sig; } return this.who; }
  private of: Performance | null = null;
  /** Every sound that this music needs. Those of its first moments stand apart: a start without a count waits for them. */
  private needs(): [Need[], Need[]] {
    const s = this.s, now = new Map<string, Need>(), then = new Map<string, Need>(), add = (M: Map<string, Need>, n: Need) => { const k = n.join(); if (!now.has(k) && !then.has(k)) M.set(k, n); }, H = [this.next, s.rhythm, ...(s.rhythm ? Object.values(s.by || {}) : [])].flatMap((r) => (r ? this.voices(r) : [])), E = s.perf && s.oud > 0 ? s.perf.events : [], spt = 60 / s.bpm / TPQ, H0 = E.length ? this.hands : null, note = (M: Map<string, Need>, i: number) => H0!.strokes(i, spt).forEach((q) => add(M, needOf(q))), soon = this.tick + 0.8 / spt;
    for (let i = this.ei, n = 0; i < E.length && n < 6 && (!n || E[i].tick < soon); i++, n++) note(now, i); H.forEach((h, i) => add(i < 14 ? now : then, ['p', ...h])); for (let i = this.ei; i < E.length; i++) note(then, i); for (let i = 0; i < Math.min(this.ei, E.length); i++) note(then, i); return [[...now.values()], [...then.values()]];
  }
  /** The strokes a rhythm may ask for, worked out once. */
  private voiced = new Map<string, [InstId, string, number][]>();
  private voices(r: Iqa): [InstId, string, number][] { const s = this.s; if (this.voicedOf !== s.perf) { this.voiced.clear(); this.voicedOf = s.perf; } const key = [r.id, r.base, s.dress, JSON.stringify(s.kit || 0), Math.round(s.bpm / 12), (s.ends || []).join()].join('|'); let L = this.voiced.get(key); if (!L) { if (this.voiced.size > 12) this.voiced.clear(); L = soundsOf(r, { kit: s.kit, dress: s.dress, spt: 60 / s.bpm / TPQ, all: !s.perf, ...(s.perf ? { places: this.places(r, 0), count: Math.min(240, Math.ceil(s.perf.totalTicks / cycleTicks(r))) } : {}) }); this.voiced.set(key, L); } return L; }
  private voicedOf: Performance | null = null;
  /** Where the cycles of a rhythm stand in the melody, and what the melody does in each. */
  private places(R: Iqa, r0: number): (n: number) => Place { const s = this.s, m = s.perf ? melosIn(s.perf, s.ends) : null; return !s.perf ? (n) => placeOf(R, n) : m ? placesWith(R, s.perf, m, { start: r0, closes: !s.loop, dress: s.dress }) : placesFor(R, s.perf, s.phr || [], r0, !s.loop); }
  /** What the drummer plays in the cycle that is being written. It is worked out once for each cycle, from where the cycle stands in the phrases of the melody. */
  private drum: { R: Iqa; n: number; r0: number; kit: Score['kit']; dress?: Dress; perf: Performance | null; loop: boolean; ends?: number[] | null; at: (n: number) => Place; L: Blow[]; part?: Part; v: Var; /** where the cycle stands, and the speed it was set in time for */ w: Place; spt: number } | null = null;
  private blows(R: Iqa, n: number, spt: number, q: number): Blow[] {
    const s = this.s, d = this.drum, lap = this.lap.value, kin = !!d && d.R === R && d.r0 === this.r0 && d.kit === s.kit && d.dress === s.dress && d.perf === s.perf && d.loop === s.loop && d.ends === s.ends, no = lap * 1e4 + n, same = kin && d!.n === no, want = this.want; if (same && (!want || (want !== 'fill' && want !== 'end') || d!.part || q > fillAt(R, d!.v))) { if (Math.abs(spt / d!.spt - 1) > 0.02) { d!.spt = spt; d!.L = blowsOf(R, d!.w, { kit: s.kit, dress: s.dress, spt }); } return d!.L; } // the speed has changed inside the cycle: the rest of it is set in time anew
    const at = kin ? d!.at : this.places(R, this.r0), p = at(n), where: Place = { ...p, n: p.n + lap * 257, ph: p.ph + lap * 5 }; let part: Cue | undefined; if (want && where.end === undefined && !this.dry) { part = want; this.want = null; if (want === 'end' && !s.perf) this.last = this.r0 + (n + 1) * cycleTicks(R); }
    const v = fixed(s.dress) || where.plan?.v || varOf(where.ph, s.dress === 2), w: Place = { ...where, part }, L = blowsOf(R, w, { kit: s.kit, dress: s.dress, spt }); this.drum = { R, n: no, r0: this.r0, kit: s.kit, dress: s.dress, perf: s.perf, loop: s.loop, ends: s.ends, at, L, part, v, w, spt }; if (!this.dry) { const t0 = this.t - q * spt, led = !part && where.plan ? leadAt(L, R) : -1, late = part === 'fill' || part === 'end' || (!part && (where.plan ? led >= 0 : where.len > 1 && where.pos === where.len - 1 && where.end === undefined)) ? part || 'fill' : null; if (same) this.saying.forEach(clearTimeout); this.saying = this.saying.slice(-6); if (s.dress === 0 && !part) this.say(t0, null); else { this.say(t0, { v, part: late ? 'go' : part || 'go' }); if (late) this.say(t0 + (led >= 0 ? led : fillAt(R, v)) * spt, { v, part: late }, part); } if (part && !late) this.say(t0, { v, part }, part); } return L;
  }
  /** Goes through the beginning without a sound: nothing that was asked for is used up. */
  private dry = false;
  /** The page is told what is played when it is heard, not when it is written. */
  private say(t: number, x: { v: Var; part: Part } | null, done?: Cue) { this.saying.push(setTimeout(() => { if (!this.playing.peek()) return; const p = this.plays.peek(); if (p?.v !== x?.v || p?.part !== x?.part) this.plays.value = x; if (done && this.asked.peek() === done && !this.want) this.asked.value = null; }, Math.max(0, (t - ac().currentTime + latency()) * 1000))); }
  /** Asks the drums for a fill, a stop, a beginning or an ending. Asked twice, it is taken back. */
  cue(c: Cue) { if (this.asked.peek() === c) { if (this.want === c) this.want = this.asked.value = null; return; } this.want = this.asked.value = c; }
  /** Makes the first sounds while the player is still looking at the page. */
  private warm() { clearTimeout(this.soon); this.soon = setTimeout(() => { if (!this.playing.value) prepare(this.needs()[0]); }, 350); }
  /** Whether the round that is written now belongs to the player. */
  get mine(): boolean { return !!this.s.turns && this.lap.value % 2 === 1; }
  /** One step of the tempo towards its goal, exactly between two notes. */
  private climb() { const r = this.s.ramp, b = this.s.bpm; if (!r || b === r.to) return; const n = b < r.to ? Math.min(r.to, b + r.step) : Math.max(r.to, b - r.step); this.s = { ...this.s, bpm: n }; this.onTempo?.(n); }
  get total() { return this.s.perf ? this.s.perf.totalTicks : this.last; }
  set(p: Partial<Score>) { const voice = 'inst' in p && (p.inst || 'oud') !== (this.s.inst || 'oud'); if ('rhythm' in p && this.playing.value && p.rhythm?.id !== this.s.rhythm?.id) { this.next = p.rhythm; this.nextBy = 'by' in p ? p.by : this.s.by; p = { ...p }; delete p.rhythm; delete p.by; if (!this.s.rhythm) { this.taken(); this.r0 = this.barStart(this.tick); } } const other = p.perf && p.perf !== this.s.perf ? p.perf : null; this.s = { ...this.s, ...p }; if (other) this.seek(Math.min(this.tick, other.totalTicks - 1)); if (this.playing.value) { if (other || p.rhythm || this.next || voice) prepare(this.needs().flat()); } else if (p.perf || p.rhythm || voice) this.warm(); }
  /** The rhythm that was chosen while another one was playing takes its place. */
  private taken() { this.s.rhythm = this.next!; this.s.by = this.nextBy; this.next = undefined; }
  /** The rhythm that goes with a bar. */
  private beside(b: number): Iqa | null { const { perf: p, rhythm: r, by } = this.s; return p && r && by ? by[p.meters[b].join('/')] || r : r; }
  /** The bar from which long note shapes are counted: where the playing began, or where the meter changed last. */
  private since(b: number): number { const p = this.s.perf; if (!p) return this.b0; if (this.turnsOf !== p) { this.turnsOf = p; this.turns = []; p.meters.forEach((m, i) => this.turns.push(i && m.join() === p.meters[i - 1].join() ? this.turns[i - 1] : i)); } return Math.max(this.b0, this.turns[b] ?? 0); }
  private turns: number[] = []; private turnsOf: Performance | null = null;
  private barStart(k: number) { const p = this.s.perf; return p ? barHolding(p, k).from : k; }
  private barAt(k: number): [number, number] { const p = this.s.perf; if (!p) return [0, 0]; const b = barHolding(p, k); return [b.i, b.from]; }
  private spt(k: number) { const f = (this.s.factor && this.s.perf && k >= 0 ? this.s.factor(this.s.perf.order[this.barAt(k)[0]] ?? 0) : 1) * (k >= 0 ? speedAt(this.s.perf?.pace, k) : 1); return 60 / (this.s.bpm * Math.max(0.2, f)) / TPQ; }
  seek(k: number) { this.tick = Math.max(0, k); this.bar = -1; this.ei = this.s.perf ? this.s.perf.events.findIndex((e) => e.tick >= this.tick) : 0; if (this.ei < 0) this.ei = this.s.perf!.events.length; this.r0 = this.barStart(this.tick); this.b0 = this.barAt(this.tick)[0]; if (this.playing.value) { this.pre = 0; this.hush(); this.rehearse(); this.t = ac().currentTime + 0.06; this.marks = []; } else if (!this.alone.value) this.marks = [{ t: 0, tick: this.tick, spt: 0 }]; }
  /** The meter of the bar where the music starts, and what a short first bar leaves out of it. */
  private head(k = this.tick): { m: Meter; bar: number; gone: number; limp: boolean } { const p = this.s.perf, i = this.barAt(k)[0], m = (p ? p.meters[i] : this.s.beats || this.s.rhythm?.meter || [4, 4]) as Meter; return { m, bar: barTicksOf(m), gone: this.short(i), limp: this.limp(m) }; }
  private short(i: number) { const p = this.s.perf; return p ? pickup(p.order[i], (p.barTicks[i + 1] ?? p.totalTicks) - p.barTicks[i], p.meters[i]) : 0; }
  /** A 9/8 is counted in twos and a three when the rhythm that goes with it is. */
  private limp(m: Meter) { const r = this.s.rhythm; return m[0] === 9 && m[1] === 8 && !!r && r.meter[0] === 9 && r.beat === 24; }
  private shape(m: Meter): ShapeId { return shapeOf(m, this.s.shape, 1, this.limp(m)); }
  /** The clicks of the written notes, kept as long as the piece is the same. */
  private notes: { of: Performance; limp: boolean; list: Click[] } | null = null;
  private noted(): Click[] | null { const p = this.s.perf; if (!p || this.s.shape !== 'mel') return null; const limp = this.limp([9, 8]); if (this.notes?.of !== p || this.notes.limp !== limp) this.notes = { of: p, limp, list: noteClicks(p, (m) => this.limp(m)) }; return this.notes.list; }
  /** When a busy page wakes too late, a beat that is over is left out: played now, it would fall on the next one. */
  private over(t: number) { return t < ac().currentTime - 0.05; }
  private click(lvl: 0 | 1 | 2, t: number) { if (this.over(t)) return; const v = start(clickBuf(this.s.clickVoice || 'wood', lvl), t, 0.95, bus.click); if (v) this.live.push({ ...v, end: t + 0.4 }); }
  /** The sounds of the first notes are made before the first of them is due. */
  private async ready(turn: number): Promise<AudioContext | null> { const c = await unlock(); if (outlet.dead) return null; clearTimeout(this.soon); if (this.s.rhythm) await Promise.race([openDrums(), new Promise((r) => setTimeout(r, 1200))]); const [now, then] = this.needs(), made = prepare(now); if (!this.counted || this.s.inst === 'piano') await Promise.race([made, new Promise((r) => setTimeout(r, 1500))]); if (turn !== this.turn || this.playing.value) return null; prepare(then); return c; }
  /** Whether a bar is counted before the music: its first sounds are then made while the count goes on, and the count answers the touch at once. The keys of the piano may still have to be fetched: they are waited for. */
  private get counted(): boolean { return this.s.countIn && !this.alone.value; }
  /** The beginning is gone through once without a sound before its moment is chosen: what still has to be worked out there does not make the first beat late, however slow the phone is at that moment. */
  private rehearse() {
    const { s, t, tick, ei, marks, bar, bars, r0, b0, next, pre, c0, full } = this, end = Math.min(this.total - 2 * STEP, tick + AHEAD / this.spt(tick)); this.s = { ...s, ramp: undefined }; this.marks = [];
    this.dry = true; hushed(() => { this.full = false; this.c0 = 0; this.pre = 1; this.count(); this.pre = 0; if (!this.counted) for (let n = 0; this.tick < end && n < 200; n++) this.step(); }); this.dry = false; this.drum = null; Object.assign(this, { s, t, tick, ei, marks, bar, bars, r0, b0, next, pre, c0, full });
  }
  async play(from?: number) {
    if (this.playing.value) return; const turn = ++this.turn; if (from != null) this.seek(from); else if (this.tick >= this.total - 1) this.seek(0); const both = Promise.race([this.company.warmUp(), new Promise((r) => setTimeout(r, 1500))]), c = await this.ready(turn); await both; if (!c || turn !== this.turn) return; const { m, bar, gone, limp } = this.head(); this.lap.value = 0; this.bars = 0; this.bar = -1; this.rehearse(); this.began = c.currentTime;
    if (this.alone.value) { this.pre = (((gone - this.c0) % bar) + bar) % bar; this.alone.value = false; } // the metronome is running: the music comes in at the next first beat
    else { const u = unitOf(m, limp), n = Math.round(bar / u); this.t = c.currentTime + 0.12; this.marks = []; this.c0 = 0; this.full = false; this.pre = this.s.countIn ? (n <= 2 ? 2 : 1) * Math.max(1, this.s.countBars || 1) * bar + gone : 0; }
    this.from = this.tick; this.playing.value = true; this.company.begin(this.t + this.pre * this.spt(this.tick)); this.run();
  }
  /** Starts the metronome by itself, in the meter and at the tempo of the place where the music would start. */
  async beat() { if (this.playing.value || this.alone.value) return; const turn = ++this.turn, c = await unlock(); if (turn !== this.turn || this.playing.value || outlet.dead) return; this.t = c.currentTime + 0.08; this.marks = []; this.c0 = 0; this.full = true; this.pre = Infinity; this.began = c.currentTime; this.alone.value = true; this.run(); }
  /** Stops the metronome that runs by itself. The music, if it plays, goes on. */
  still() { if (!this.alone.value) return; this.turn++; clearInterval(this.timer); this.hush(); this.alone.value = false; this.pre = 0; this.marks = [{ t: 0, tick: this.tick, spt: 0 }]; }
  private get busy() { return this.playing.value || this.alone.value; }
  private run() { clearInterval(this.timer); this.lull = new Standstill(); this.pump(); this.timer = setInterval(() => this.pump(), 40); }
  private lull = new Standstill();
  private pump() { const c = ac(); if (this.lull.now) { this.pause(); outlet.lost?.('stopped'); return; } if (c.state !== 'running' && c.currentTime === this.began) return; const lim = c.currentTime + (document.hidden ? 1.4 : AHEAD); let guard = 0; if (this.t < c.currentTime - 0.3) this.t = c.currentTime + 0.05; while (this.busy && this.t < lim && guard++ < 400) this.step(); this.live = this.live.filter((v) => v.end > c.currentTime); if (this.marks.length > 600) this.marks.splice(0, 300); }
  /** Nothing is to be heard at all: the player practises in silence, and the count is only seen. */
  get silent(): boolean { const s = this.s; return !s.click && !s.rhythm && !(s.oud > 0) && !this.company.size; }
  /** One step of the count before the music, or of the metronome alone. The count falls on the beats; the metronome clicks in its shape. */
  private count() {
    const { m, bar, limp } = this.head(), n = Math.min(STEP, this.pre), k = this.c0, spt = this.spt(this.tick), u = unitOf(m, limp), at = (x: number) => this.t + (x - k) * spt; this.marks.push({ t: this.t, tick: this.tick, spt, c: k });
    if (this.full) { const { span, list } = clicksOf(m, this.shape(m), limp), q = k % span; for (const h of list) if (h.at >= q && h.at < q + n) this.click(h.lvl, at(k + h.at - q)); }
    else if (!this.silent) for (let i = Math.ceil(k / u - 1e-6); i * u < k + n - 1e-6; i++) { const top = (i * u) % bar === 0, d = !this.s.click && this.s.rhythm ? instById(this.s.rhythm.lead) : null, t = at(i * u); if (!d) { const v = start(clickBuf(this.s.clickVoice || 'wood', top ? 2 : 1), t, 0.9, bus.click); if (v) this.live.push({ ...v, end: t + 0.3 }); } else { const v = start(strokeBuf(d.id, 'T', i % 2), t, (top ? 1 : 0.72) * d.gain * LOUD, bus.perc); /* a rhythm without the click is counted in on its own drum */ if (v) this.live.push({ ...v, end: t + 0.3 }); } }
    this.t += n * spt; this.c0 += n; this.pre -= n;
  }
  private step() {
    if (this.pre > 0) return this.count(); const r0 = this.s.ramp; if (r0?.unit === 'bars' && this.s.perf) { const b = this.barAt(this.tick)[0]; if (b !== this.bar) { if (this.bar !== -1 && ++this.bars % r0.every === 0) this.climb(); this.bar = b; } }
    const s = this.s, k = this.tick, spt = this.spt(k), B = s.perf ? barHolding(s.perf, k).to : 0, H = s.perf?.holds.find((h) => h.at > k && h.at <= k + STEP), end = Math.min(k + STEP, this.total, B > k ? B : Infinity, H ? H.at : Infinity), at = (x: number) => this.t + (x - k) * spt; this.marks.push({ t: this.t, tick: k, spt });
    if (s.perf) { const E = s.perf.events; while (this.ei < E.length && E[this.ei].tick < end) { const e = E[this.ei++]; if (e.tick < k) continue; const t = at(e.tick); if (s.oud > 0 && !this.mine) this.hands!.strokes(this.ei - 1, spt).forEach((q) => { const v = strike(q, t + q.t, s.oud); if (v) this.live.push(v); }); } }
    if (s.rhythm && k >= 0) { const [b, a] = this.barAt(k); if (s.by && this.since(b) === b && k < a + STEP && this.r0 < a) this.r0 = a; /* with another meter a new cycle begins */ const C = cycleTicks(this.beside(b)!); let q = (((k - this.r0) % C) + C) % C; if (this.next !== undefined && q < STEP && q + (end - k) >= 0 && k - this.r0 >= 0 && (q === 0 || this.next === null)) { this.taken(); this.r0 = k; q = 0; } const R = this.beside(b); if (R) for (const h of this.blows(R, Math.floor((k - this.r0) / cycleTicks(R)), spt, q)) if (h.o >= q - 1e-6 && (h.o < q + (end - k) - 1e-6 || (this.drum!.part === 'end' && end >= this.last && h.o >= cycleTicks(R) - 1e-6))) { const t = at(k + h.o - q) + h.dt, v = this.over(t) ? null : struck(h, Math.max(0, t), spt); if (v) this.live.push(v); } }
    else if (this.next !== undefined && !s.rhythm) { this.taken(); this.r0 = k; }
    const read = s.click ? this.noted() : null; if (read) { let a = 0, b = read.length; while (a < b) { const m = (a + b) >> 1; if (read[m].at < k - 1e-6) a = m + 1; else b = m; } for (; a < read.length && read[a].at < end - 1e-6; a++) this.click(read[a].lvl, at(read[a].at)); }
    else if (s.click) { const p = s.perf, [b, a] = this.barAt(k), m = (p ? p.meters[b] : s.beats || s.rhythm?.meter || [4, 4]) as Meter, limp = this.limp(m), { span, list } = clicksOf(m, this.shape(m), limp), bar = barTicksOf(m), q = ((((p ? (b - this.since(b)) * bar + this.short(b) + k - a : k) % span) + span) % span); for (const h of list) if (h.at >= q - 1e-6 && h.at < q + (end - k) - 1e-6 && (!s.heads || h.at % bar < 1e-6)) this.click(h.lvl, at(k + h.at - q)); }
    this.t += (end - k) * spt; this.tick = end; if (H && end === H.at) { this.marks.push({ t: this.t, tick: Math.max(k, end - 0.5), spt: Infinity }); this.t += H.wait * spt; } // a fermata: the clock of the music stands still, and with it the drum, the click and the line on the score
    if (this.tick >= this.total) { if (s.loop && this.last === Infinity) { this.lap.value++; if (r0 && r0.unit !== 'bars' && this.lap.value % r0.every === 0) this.climb(); this.bar = -2; this.onLap?.(this.lap.value); this.tick = 0; this.ei = 0; this.r0 = 0; this.b0 = 0; this.t += s.rest || 0; } else { const wait = (this.t - ac().currentTime) * 1000; clearInterval(this.timer); setTimeout(() => { if (this.playing.value) { this.finish(); this.tick = 0; this.ei = 0; this.marks = [{ t: 0, tick: 0, spt: 0 }]; this.onEnd?.(); } }, Math.max(0, wait) + (this.last < Infinity ? 1400 : 60)); this.last = Infinity; this.t = Infinity; } }
  }
  private finish() { clearInterval(this.timer); this.company.end(); this.pre = 0; if (this.playing.value) this.seconds += ac().currentTime - this.began; this.playing.value = false; this.plays.value = null; this.saying.forEach(clearTimeout); this.saying = []; this.last = Infinity; }
  private hush() { const c = ac(); calm(); this.live.forEach((v) => { try { v.g.gain.cancelScheduledValues(c.currentTime); v.g.gain.setTargetAtTime(0, c.currentTime, 0.02); v.src.stop(c.currentTime + 0.12); } catch { /* ended */ } }); this.live = []; }
  pause() { this.turn++; this.still(); if (!this.playing.value) return; const k = this.now(); this.hush(); this.finish(); this.want = this.asked.value = null; this.seek(this.s.perf ? this.barStart(k) : 0); }
  stop() { this.turn++; this.still(); if (this.playing.value) { this.hush(); this.finish(); } this.next = undefined; this.want = this.asked.value = null; this.seek(0); }
  private mark(): { m: Mark | null; t: number } { const t = ac().currentTime - latency(); for (let i = this.marks.length - 1; i >= 0; i--) if (this.marks[i].t <= t) return { m: this.marks[i], t }; return { m: null, t }; }
  /** The place in the music that is heard at this moment, in ticks. While the start is counted it is the place where the music will start. */
  now(): number { if (!this.playing.value) return this.tick; const { m, t } = this.mark(); if (!m) return this.marks[0] && this.marks[0].c === undefined ? this.marks[0].tick : this.from; return m.c === undefined ? Math.min(m.tick + (t - m.t) / (m.spt || 1), m.tick + STEP) : this.from; }
  /** Whether the music stands on a fermata at this moment. */
  get holding(): boolean { return this.playing.value && this.mark().m?.spt === Infinity; }
  /** Whether the music has not begun yet: the start is being counted. */
  get waiting(): boolean { if (!this.playing.value) return false; const { m } = this.mark(); return m ? m.c !== undefined : this.pre > 0 || this.marks[0]?.c !== undefined; }
  /** The bar that is heard at this moment, for the metronome that is drawn: read from the same marks as the line on the score. */
  pulse(): Pulse {
    const p = this.s.perf, inBar = (k: number): Pulse => { if (!p) { const m = (this.s.beats || this.s.rhythm?.meter || [4, 4]) as Meter, bar = barTicksOf(m), x = Math.max(0, k); return { m, at: x % bar, b: Math.floor(x / bar), count: false }; } const [b, a] = this.barAt(k); return { m: p.meters[b], at: this.short(b) + k - a, b: b - this.since(b), count: false, mi: p.order[b] }; };
    if (!this.on) return inBar(this.tick); const { m, t } = this.mark(), k = m || this.marks[0]; if (!k) return inBar(this.tick); if (k.c === undefined) return inBar(m ? Math.min(k.tick + (t - k.t) / (k.spt || 1), k.tick + STEP) : k.tick);
    const h = this.head(this.playing.value ? this.from : this.tick), c = Math.max(0, m ? Math.min(k.c + (t - k.t) / k.spt, k.c + STEP) : k.c); return { m: h.m, at: c % h.bar, b: Math.floor(c / h.bar), count: true };
  }
  /** Seconds this transport has been sounding. */
  get used() { return this.seconds + (this.playing.value ? ac().currentTime - this.began : 0); }
}
