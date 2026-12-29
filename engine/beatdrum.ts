/* A rhythm on the beats of the metronome. The metronome says when each beat is; the drummer puts his strokes between that beat and the next. There is one clock and one number for both, also while the tempo climbs. Pure. */
import { type Iqa, type KitSetting, cycleTicks, fromQuarterBpm, toQuarterBpm } from './iqa.ts';
import { BESIDE, type Blow, type Dress, LOUD, blowsOf, placeOf } from './drummer.ts';
import { lay } from './arrange.ts';
import { type InstId, instById, renderStroke } from './percussion.ts';
import { type MetroConfig, type Tick, clampBpm, defaultAccents } from './metronome.ts';
import { shapeOn } from './pulse.ts';

export interface Band { r: Iqa; kit?: Partial<Record<InstId, KitSetting>>; dress?: Dress }
/** The metronome in the meter of a rhythm: it counts what the rhythm counts, at the tempo of the rhythm. */
export const tuneTo = (c: MetroConfig, r: Iqa, bpm: number): MetroConfig => { const unit = r.meter[1] as MetroConfig['unit'], same = c.beats === r.meter[0] && c.unit === unit; return { ...c, rhythm: r.id, per: r.beat, beats: r.meter[0], unit, bpm: clampBpm(Math.round(bpm)), accents: same && c.accents.length === r.meter[0] ? c.accents : defaultAccents(r.meter[0], unit), shape: shapeOn(r.meter, r.beat), sub: 1 }; };
/** The metronome on its own again. It keeps the meter, and its number counts the unit of the meter, so that nothing jumps. */
export const alone = (c: MetroConfig): MetroConfig => { const { per, rhythm, ...o } = c; void rhythm; return { ...o, rhythm: null, bpm: clampBpm(Math.round(per ? (c.bpm * per) / (192 / c.unit) : c.bpm)) }; };
/** Whether a rhythm can go with the metronome as it is set: one bar is one cycle. */
export const goes = (c: Pick<MetroConfig, 'beats' | 'unit'>, r: Iqa): boolean => (192 / c.unit) * c.beats === cycleTicks(r);
/** The strokes that fall into one beat, each with its moment in seconds from the start of the metronome. Only the beat itself is asked, not the clicks inside it, and nothing is struck in the count. */
export function onBeat(b: Band, c: MetroConfig, k: Tick, cache?: { n: number; L: Blow[]; key: string }): { t: number; b: Blow; spt: number }[] {
  if (k.countIn || k.sub !== 0) return []; const u = 192 / c.unit, spt = k.len / u, key = b.r.id + (b.dress ?? 1) + JSON.stringify(b.kit || 0) + Math.round(Math.log(spt) * 50); let L: Blow[]; if (cache && cache.n === k.bar && cache.key === key) L = cache.L; else { L = blowsOf(b.r, placeOf(b.r, k.bar), { kit: b.kit, dress: b.dress, spt }); if (cache) { cache.n = k.bar; cache.L = L; cache.key = key; } }
  const from = k.beat * u; return L.filter((h) => h.o >= from - 1e-6 && h.o < from + u - 1e-6).map((h) => ({ t: k.t + (h.o - from) * spt + h.dt, b: h, spt }));
}
/** Adds the strokes of the rhythm to a rendered metronome; what rings past the end comes back at the beginning, for the track goes round. */
export function layDrums(y: Float32Array, fs: number, b: Band, c: MetroConfig, ticks: Tick[], vol: number, soft: (v: number) => number): void {
  const z = new Float32Array(y.length), cache = { n: -1, L: [] as Blow[], key: '' }, S = new Map<string, Float32Array | null>(); for (const k of ticks) for (const h of onBeat(b, c, k, cache)) { const id = h.b.inst + h.b.s + h.b.way; if (!S.has(id)) S.set(id, renderStroke(h.b.inst, h.b.s, fs, h.b.way)); const s = S.get(id); if (s) lay(z, s, Math.max(0, Math.round(h.t * fs)), h.b.v * instById(h.b.inst).gain * LOUD, h.b, h.spt, fs, true); }
  for (let i = 0; i < y.length; i++) y[i] = Math.max(-1, Math.min(1, y[i] + soft(z[i]) * vol * BESIDE));
}
/** A rhythm at its own speed beside a rendered metronome that has another: cycle after cycle from the beginning to the end of the track. */
export function layApart(y: Float32Array, fs: number, b: Band, bpm: number, vol: number, soft: (v: number) => number): void {
  const z = new Float32Array(y.length), spt = 60 / toQuarterBpm(b.r, bpm) / 48, C = cycleTicks(b.r), S = new Map<string, Float32Array | null>(); for (let n = 0; n * C * spt * fs < y.length; n++) for (const h of blowsOf(b.r, placeOf(b.r, n), { kit: b.kit, dress: b.dress, spt })) { const id = h.inst + h.s + h.way; if (!S.has(id)) S.set(id, renderStroke(h.inst, h.s, fs, h.way)); const s = S.get(id); if (s) lay(z, s, Math.max(0, Math.round(((n * C + h.o) * spt + h.dt) * fs)), h.v * instById(h.inst).gain * LOUD, h, spt, fs, false); }
  for (let i = 0; i < y.length; i++) y[i] = Math.max(-1, Math.min(1, y[i] + soft(z[i]) * vol * BESIDE));
}
/** The same speed said in quarters, for a rhythm and for the metronome that goes with it. */
export const quarters = (c: MetroConfig): number => c.bpm * ((c.per || 192 / c.unit) / 48);
export const tempoFor = (c: MetroConfig, r: Iqa): number => Math.round(fromQuarterBpm(r, quarters(c))); export const quartersOf = toQuarterBpm;
