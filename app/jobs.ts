/* Heavy work, written once: it runs in a worker when the page may start one, else on the page itself. */
import { type Performance, parse, performance as perform, pitchSettings, strokesOf } from '../engine/score.ts';
import { assess } from '../engine/assess.ts';
import { mapSheet } from '../engine/sheetmap.ts';
import { readScore } from '../engine/reader.ts';
import { type Net, openNet } from '../engine/readnet.ts';
import { cycleOf, drumHits, startOf } from '../engine/hits.ts';
import { type Iqa, cycleTicks, patternFromHits, renderRhythm, toQuarterBpm } from '../engine/iqa.ts';
import { renderNotes, renderPluck } from '../engine/oud.ts';
import { toWav } from '../engine/metronome.ts';
import { metroTrack } from './audio/metro.ts';
import { type InstId, renderClick, renderStroke } from '../engine/percussion.ts';
type Say = (label: string, p: number) => void; let net: Net | null = null;
const tune = (d: any) => { if (d.a4) pitchSettings.a4 = d.a4; if (d.kor) pitchSettings.kor = d.kor; };
/** Melody, rhythm and click of a piece mixed to one track. */
export function mixdown(perf: Performance, o: { bpm: number; rhythm?: Iqa | null; kit?: any; fill?: boolean; click?: boolean; oud: number; perc: number; clickVol: number; fs: number }): Float32Array {
  const { fs } = o, spt = 60 / o.bpm / 48, total = perf.totalTicks * spt, y = new Float32Array(Math.round(total * fs)); if (o.oud > 0) { const m = renderNotes(perf.events.flatMap((e) => strokesOf(e, e.dur * spt).map((q) => ({ t: e.tick * spt + q.t, dur: q.d, freq: q.f, up: q.up, v: 0.8 * q.v }))), fs, total); for (let i = 0; i < y.length && i < m.length; i++) y[i] += m[i] * o.oud * 0.8; }
  if (o.rhythm) { const c = cycleTicks(o.rhythm), k = Math.ceil(perf.totalTicks / c), r = renderRhythm(o.rhythm, (o.bpm * (o.rhythm.beat ? 48 / o.rhythm.beat : 1)), k, fs, { kit: o.kit, fill: o.fill, human: true }); for (let i = 0; i < y.length && i < r.length; i++) y[i] += r[i] * o.perc; }
  if (o.click) { let t = 0; perf.barTicks.forEach((b, i) => { const m = perf.meters[i], beat = m[1] === 8 && m[0] % 3 === 0 && m[0] > 3 ? 72 : 192 / m[1]; for (let q = 0; q < b; q += beat) { const c = renderClick('wood', q ? 1 : 2, fs), a = Math.round((t + q) * spt * fs); for (let j = 0; j < c.length && a + j < y.length; j++) y[a + j] += c[j] * o.clickVol * 0.8; } t += b; }); }
  let pk = 0; for (let i = 0; i < y.length; i++) pk = Math.max(pk, Math.abs(y[i])); if (pk > 0.96) for (let i = 0; i < y.length; i++) y[i] *= 0.96 / pk; return y;
}
/** One sound of an instrument: a stroke of a drum in one of its three versions, or one string of the oud struck down or up. */
export type Need = ['p', InstId, string, number] | ['o', number, boolean];
export const sound = (n: Need, fs: number): Float32Array => (n[0] === 'p' ? renderStroke(n[1], n[2], fs, n[3]) : renderPluck(n[1], fs, 3.4, { up: n[2] })) || new Float32Array(0);
export const JOBS: Record<string, (d: any, say: Say) => any> = {
  hello: () => 'ok',
  assess: (d, say) => { tune(d); const { piece } = parse(d.text); return assess(d.pcm, d.sr, perform(piece, d.plan), { bpm: d.bpm, meter: piece.meter, click: d.click ?? null, a4: d.a4, onProgress: say }); },
  read: (d, say) => { net ??= openNet(d.net); return readScore(net, d.pages, { title: d.title, onP: (p) => say('', p) }); },
  sheet: (d) => { tune(d); return mapSheet(d.gray, d.w, d.h, parse(d.text).piece, d.from, d.to); },
  track: (d) => { tune(d); const { piece } = parse(d.text), y = mixdown(perform(piece, d.plan), { ...d, fs: 22050 }); const reps = Math.max(1, Math.min(d.laps || 1, Math.floor((14 * 60 * 22050) / y.length))), z = new Float32Array(y.length * reps); for (let i = 0; i < reps; i++) z.set(y, i * y.length); return toWav(z, 22050); },
  loop: (d) => { const c = (cycleTicks(d.rhythm) / 48) * (60 / toQuarterBpm(d.rhythm, d.bpm)), k = Math.max(4, Math.round(40 / c)), y = renderRhythm(d.rhythm, d.bpm, k, 22050, { kit: d.kit, fill: d.fill, human: true }), n = Math.round(c * k * 22050), one = new Float32Array(n); y.forEach((v: number, i: number) => { one[i % n] += v; }); const r = Math.max(1, Math.round((600 * 22050) / n)), z = new Float32Array(n * r); for (let i = 0; i < r; i++) z.set(one, i * n); return toWav(z, 22050); },
  metro: (d) => metroTrack(d.cfg),
  sounds: (d) => (d.list as Need[]).map((n) => sound(n, d.fs)),
  pattern: (d) => { const h = drumHits(d.pcm, d.sr); if (h.length < 4) return { hits: h.length, base: '', agree: 0, cycles: 0 }; const cyc = cycleOf(h, d.cycleSec), st = startOf(h, cyc, d.slots); return { hits: h.length, cycleSec: cyc, start: st, ...patternFromHits(h, cyc, d.slots, st) }; },
};
