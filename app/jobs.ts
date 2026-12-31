/* Heavy work, written once: it runs in a worker when the page may start one, else on the page itself. */
import { markOf } from '../engine/levels.ts';
import { type Performance, barTicksOf, parse, performance as perform, pitchSettings, waited } from '../engine/score.ts';
import { assess } from '../engine/assess.ts';
import { mapSheet } from '../engine/sheetmap.ts';
import { readScore } from '../engine/reader.ts';
import { type Net, openNet } from '../engine/readnet.ts';
import { cycleOf, drumHits, startOf } from '../engine/hits.ts';
import { type Iqa, cycleTicks, patternFromHits, toQuarterBpm } from '../engine/iqa.ts';
import { BESIDE, type Dress, type Place, placesFor, placesWith, renderRhythm } from '../engine/drummer.ts';
import { melosIn } from '../engine/melos.ts';
import { openDrums } from './audio/drums.ts';
import { type PluckOpt, answerOf, renderPluck } from '../engine/oud.ts';
import { type Manner, playerOf, renderVoice } from '../engine/voice.ts';
import { type Bank, PIANO_GAIN, pianistOf, renderKeys } from '../engine/piano.ts';
import { type Phrase, barLines } from '../engine/sayr.ts';
import { behind, inRoom } from '../engine/room.ts';
import { beatSec, defaultMetro, renderMetronome, toWav } from '../engine/metronome.ts';
import { clicksOf, noteClicks, pickup, shapeOf as noteShape } from '../engine/pulse.ts';
import { metroTrack } from './audio/metro.ts';
import { layApart, tuneTo } from '../engine/beatdrum.ts';
import { type InstId, renderClick, renderStroke, soft } from '../engine/percussion.ts';
import { heldOf, melodyOf } from '../engine/melody.ts';
import { listen } from '../engine/listen.ts';
import { hitsOf } from '../engine/plectrum.ts';
import { resample } from '../engine/dsp.ts';
import { grainOf, shapeOf } from '../engine/outline.ts';
import { ringsOf } from '../engine/ring.ts';
import { harvest, setVoice } from '../engine/myoud.ts';
type Say = (label: string, p: number) => void; let net: Net | null = null;
const tune = (d: any) => { if (d.a4) pitchSettings.a4 = d.a4; if (d.kor) pitchSettings.kor = d.kor; };
/** Melody, rhythm and click of a piece mixed to one track. */
export function mixdown(perf: Performance, o: { bpm: number; rhythm?: Iqa | null; /** the rhythm under each meter, where the meter changes */ by?: Record<string, Iqa>; kit?: any; dress?: Dress; click?: boolean; shape?: string | null; oud: number; perc: number; clickVol: number; fs: number; kind?: string; manner?: Manner; open?: number[]; phr?: Phrase[]; /** the ends of the phrases, where the player set them */ ends?: number[] | null; /** it is played round and round: nothing closes it */ round?: boolean; room?: number; /** the piano plays the melody, with these sounds */ bank?: Bank | null }): Float32Array {
  const { fs } = o, spt = 60 / o.bpm / 48, when = (k: number) => (k + waited(perf, k)) * spt, total = when(perf.totalTicks), y = new Float32Array(Math.round(total * fs)); if (o.oud > 0) { const P = o.bank ? pianistOf(perf, o.phr || [], o.manner ?? 1) : playerOf(perf, o.open || [], o.phr || [], o.manner ?? 1), L = perf.events.flatMap((e, i) => P.strokes(i, spt).map((s) => ({ at: when(e.tick), s }))), m = o.bank ? renderKeys(L, fs, o.bank, total) : renderVoice(L.filter((q) => !q.s.damp), fs, o.kind || 'sharqi', total), g = o.oud * 1.2 * (o.bank ? PIANO_GAIN : 1); if (!o.bank && o.open?.length) behind(m, answerOf(o.open, fs, o.kind)); if (!o.bank && L.some((q) => q.s.damp)) { const d = renderVoice(L.filter((q) => q.s.damp), fs, o.kind || 'sharqi', total); for (let i = 0; i < m.length && i < d.length; i++) m[i] += d[i]; } for (let i = 0; i < y.length && i < m.length; i++) y[i] += m[i] * g; }
  const mel = o.rhythm ? melosIn(perf, o.ends) : null, placesIn = (R: Iqa, from: number): ((n: number) => Place) => (mel ? placesWith(R, perf, mel, { start: from, closes: !o.round, dress: o.dress }) : placesFor(R, perf, o.phr || [], from, !o.round));
  if (o.rhythm && perf.pace) { const M = perf.meters; for (let i = 0; i < M.length; ) { let j = i + 1; if (o.by) while (j < M.length && M[j].join() === M[i].join()) j++; else j = M.length; const R = o.by?.[M[i].join('/')] || o.rhythm, from = perf.barTicks[i], to = perf.barTicks[j] ?? perf.totalTicks, t0 = when(from), sec = when(to) - t0, x = renderRhythm(R, o.bpm * (R.beat ? 48 / R.beat : 1), Math.ceil((to - from) / cycleTicks(R)), fs, { kit: o.kit, dress: o.dress, places: placesIn(R, from), vol: 1, sec, when: (k) => when(Math.min(perf.totalTicks, from + k)) - t0 }), at = Math.round(t0 * fs); for (let z = 0; z < x.length && at + z < y.length; z++) y[at + z] += x[z] * o.perc * BESIDE; i = j; } }
  else if (o.rhythm) { const r = new Float32Array(Math.round(perf.totalTicks * spt * fs) + 1), M = perf.meters; for (let i = 0; i < M.length; ) { let j = i + 1; if (o.by) while (j < M.length && M[j].join() === M[i].join()) j++; else j = M.length; const R = o.by?.[M[i].join('/')] || o.rhythm, from = perf.barTicks[i], to = perf.barTicks[j] ?? perf.totalTicks, x = renderRhythm(R, o.bpm * (R.beat ? 48 / R.beat : 1), Math.ceil((to - from) / cycleTicks(R)), fs, { kit: o.kit, dress: o.dress, places: placesIn(R, from), vol: 1 }), at = Math.round(from * spt * fs), n = Math.min(x.length, Math.round(to * spt * fs) - at, r.length - at); r.set(x.subarray(0, Math.max(0, n)), at); i = j; } let a = 0, gap = 0; for (const h of [...perf.holds, { at: Infinity, wait: 0 }]) { const b = Math.min(r.length, Math.round(h.at * spt * fs)); for (let i = a; i < b && i + gap < y.length; i++) y[i + gap] += r[i] * o.perc * BESIDE * (h.wait ? Math.min(1, (b - i) / (0.03 * fs)) : 1); a = b; gap += Math.round(h.wait * spt * fs); } }
  if (o.click) { const V = [0, 1, 2].map((l) => renderClick('wood', l as 0 | 1 | 2, fs)), limpOf = (m: number[]) => m[0] === 9 && m[1] === 8 && o.rhythm?.meter[0] === 9 && o.rhythm.beat === 24, put = (k: number, lvl: number) => { const c = V[lvl], a = Math.round(when(k) * fs), g = o.clickVol * 0.8; for (let j = 0; j < c.length && a + j < y.length; j++) y[a + j] += c[j] * g; }; if (o.shape === 'mel') noteClicks(perf, limpOf).forEach((h) => put(h.at, h.lvl)); else { let i0 = 0; perf.barTicks.forEach((t, i) => { if (i && perf.meters[i].join() !== perf.meters[i - 1].join()) i0 = i; const len = (perf.barTicks[i + 1] ?? perf.totalTicks) - t, m = perf.meters[i], limp = limpOf(m), { span, list } = clicksOf(m, noteShape(m, o.shape, 1, limp), limp), bar = barTicksOf(m), q0 = ((i - i0) * bar) % span + pickup(perf.order[i], len, m); list.forEach((h) => { if (h.at >= q0 - 1e-6 && h.at < q0 + len - 1e-6) put(t + h.at - q0, h.lvl); }); }); } }
  if (o.room) inRoom(y, fs, o.room); let pk = 0; for (let i = 0; i < y.length; i++) pk = Math.max(pk, Math.abs(y[i])); if (pk > 0.96) for (let i = 0; i < y.length; i++) y[i] *= 0.96 / pk; return y;
}
/** One sound of an instrument: a stroke of a drum in one of its three versions, or a stroke of the oud: its name, its pitch, how long it is, and how it is struck. */
export type Need = ['p', InstId, string, number] | ['o', string, number, number, PluckOpt] | ['k', number];
export const sound = (n: Need, fs: number): Float32Array => (n[0] === 'p' ? renderStroke(n[1], n[2], fs, n[3]) : n[0] === 'o' ? renderPluck(n[2], fs, n[3], n[4]) : null) || new Float32Array(0);
export const JOBS: Record<string, (d: any, say: Say) => any> = {
  hello: () => 'ok',
  assess: (d, say) => { tune(d); const { piece } = parse(d.text); return assess(d.pcm, d.sr, perform(piece, d.plan), { bpm: d.bpm, meter: piece.meter, click: d.click ?? null, a4: d.a4, open: d.open, onProgress: say }); },
  /** The held notes of a recording and its strokes. A long one is followed in parts, cut where nothing is heard. */
  mark: (d) => { tune(d); return markOf(d.t, d.ear); },
  hear: async (d, say) => {
    const x = resample(d.pcm, d.sr, 16000), F = 16000, part = 200 * F, T: number[][] = [], H: number[][] = []; for (let a = 0; a < x.length; ) {
      let b = Math.min(x.length, a + part); if (b < x.length) { let q = b, m = 1e9; for (let k = b - 20 * F; k < b; k += 800) { let e = 0; for (let j = 0; j < 1600; j += 4) e += x[k + j] ** 2; if (e < m) { m = e; q = k + 800; } } b = q; }
      const y = x.slice(a, b), L = await melodyOf(y, d.a4 || 440, (p) => say('الاستماع إلى اللحن', (a + 0.5 * p * (b - a)) / x.length)); const { hits } = hitsOf((await listen(y, 3500, 8400, d.a4 || 440, (p) => say('عدّ ضربات الريشة', (a + (0.5 + 0.5 * p) * (b - a)) / x.length))).plucks); for (const h of hits) H.push([+(h.t + a / F).toFixed(3), h.c ?? -1, h.lv]); for (const h of heldOf(L)) T.push([+(h.t + a / F).toFixed(3), +h.d.toFixed(3), Math.round(h.c * 10) / 10, +h.rest.toFixed(3)]); a = b;
    } return { T, H, dur: x.length / F };
  },
  /** The face of an oud in a picture: its outline, how straight it stands, and its grain. */
  face: (d) => { const shape = shapeOf(d.pic, d.marks); return { shape, grain: shape.oblique ? null : grainOf(d.pic, d.marks, shape) }; },
  /** How the plucked notes of an oud die away. */
  ring: async (d, say) => { const x = resample(d.pcm, d.sr, 16000), P = (await listen(x, 3500, 8400, d.a4 || 440, (p) => say('الاستماع إلى النغمات', p))).plucks; return ringsOf(x, P, d.a4 || 440); },
  read: (d, say) => { net ??= openNet(d.net); return readScore(net, d.pages, { title: d.title, onP: (p) => say('', p) }); },
  sheet: (d) => { tune(d); return mapSheet(d.gray, d.w, d.h, parse(d.text).piece, d.from, d.to); },
  track: async (d) => { tune(d); if (d.rhythm || d.side) await openDrums(); const { piece } = parse(d.text), y = mixdown(perform(piece, d.plan), { ...d, phr: barLines(piece, d.ends), round: (d.laps || 1) > 1, fs: 32000 }); const reps = Math.max(1, Math.min(d.laps || 1, Math.floor((14 * 60 * 32000) / y.length))), z = new Float32Array(y.length * reps); for (let i = 0; i < reps; i++) z.set(y, i * y.length); if (d.side) layApart(z, 32000, d.side, d.side.bpm, d.perc ?? 0.62, soft); if (d.clicks) { const k = renderMetronome(d.clicks, Math.ceil(z.length / 32000 / (beatSec(d.clicks, d.clicks.bpm) * d.clicks.beats)), 32000).y; for (let i = 0; i < z.length; i++) z[i] = Math.max(-1, Math.min(1, z[i] + (k[i] || 0) * (d.clickVol ?? 0.75))); } return toWav(z, 32000); },
  loop: async (d) => { await openDrums(); if (d.click) return metroTrack(tuneTo({ ...defaultMetro(), voice: d.clickVoice || 'wood' }, d.rhythm, d.bpm), { r: d.rhythm, kit: d.kit, dress: d.dress }, d.vol); /* with the metronome: both on the beats of one clock */ const c = (cycleTicks(d.rhythm) / 48) * (60 / toQuarterBpm(d.rhythm, d.bpm)), k = Math.max(4, Math.round(40 / c)), y = renderRhythm(d.rhythm, d.bpm, k, 22050, { kit: d.kit, dress: d.dress, vol: 1 }), n = Math.round(c * k * 22050), one = new Float32Array(n); y.forEach((v: number, i: number) => { one[i % n] += v; }); const r = Math.max(1, Math.round((600 * 22050) / n)), z = new Float32Array(n * r); for (let i = 0; i < r; i++) z.set(one, i * n); return toWav(z, 22050); },
  metro: async (d) => { if (d.band || d.side || /riqq|darbuka/.test(d.cfg.voice)) await openDrums(); return metroTrack(d.cfg, d.band || null, d.vol, d.side || null); },
  sounds: async (d) => { if ((d.list as Need[]).some((n) => n[0] === 'p')) await openDrums(); return (d.list as Need[]).map((n) => sound(n, d.fs)); },
  answer: (d) => answerOf(d.open, d.fs, d.kind),
  /** The strokes of the player's own oud, for whoever makes sounds. null takes them away. */
  voice: (d) => { setVoice(d); return 0; },
  /** Takes the single strokes out of a recording of his oud. */
  strokes: (d, say) => harvest(d.pcm, d.sr, { twice: true }, (p) => say('', p)),
  pattern: (d) => { const h = drumHits(d.pcm, d.sr); if (h.length < 4) return { hits: h.length, base: '', agree: 0, cycles: 0 }; const cyc = cycleOf(h, d.cycleSec), st = startOf(h, cyc, d.slots); return { hits: h.length, cycleSec: cyc, start: st, ...patternFromHits(h, cyc, d.slots, st) }; },
};
