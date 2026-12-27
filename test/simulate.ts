/* Test helper: a player who makes known mistakes. Renders the take with the synthetic oud and returns what was really played. */
import { renderNotes as renderNow, type Struck } from '../engine/oud.ts';
import { renderNotes as render410 } from './oud410.ts';
import { rng, renderStroke } from '../engine/percussion.ts';
import { TPQ, type Performance, freqFromCents, performance, parse, type Piece } from '../engine/score.ts';

export interface Truth { i: number; miss: boolean; wrong: number; dt: number; cents: number; t: number }
export interface SimOpt { bpm: number; seed: number; jitter?: number; missP?: number; wrongP?: number; extraP?: number; detune?: number; tuning?: number; drift?: number; click?: boolean; noise?: number; drum?: boolean; from?: number; to?: number; shift?: number; bias?: number; /** spread of the loudness, 0.3 when nothing is said */ vary?: number; /** the written loudness is played */ dyn?: boolean; /** the oud that the app plays today; otherwise the one kept for measuring */ now?: boolean; /** how much of its length each note is held */ hold?: number; /** a neighbouring open string that is touched, as a share of the notes */ graze?: number; /** every other stroke is so much louder than its neighbour, in dB */ uneven?: number; /** notes reached over a wide distance come so much later, in seconds */ late?: number; /** the first note of a bar is so much louder, in dB */ accent?: number; /** some places on the string are wrong by so many cents, always the same way */ places?: Record<number, number> }
export function simulate(perf: Performance, o: SimOpt, fs = 22050) {
  const r = rng(o.seed), g = () => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / 0.707; };
  const spb = 60 / o.bpm, lead = 1.0, truth: Truth[] = [], struck: Struck[] = [], extras: { t: number; cents: number; after: number }[] = [];
  const timeOf = (b: number) => lead + spb * (b + (o.drift || 0) * 0.5 * b * b / Math.max(1, perf.totalTicks / TPQ));
  const evs = perf.events.filter((e) => e.i >= (o.from ?? 0) && e.i <= (o.to ?? 1e9)), b0 = evs[0].tick / TPQ;
  evs.forEach((e, k) => {
    const t = timeOf(e.tick / TPQ - b0), dur = timeOf((e.tick + e.dur) / TPQ - b0) - t, edge = k === 0 || k === evs.length - 1;
    const miss = !edge && r() < (o.missP || 0), w = !miss && !edge && r() < (o.wrongP || 0) ? [-300, -200, -150, 150, 200, 300][Math.floor(r() * 6)] : 0, far = k > 0 && Math.abs(e.cents - evs[k - 1].cents) >= 250, dt = g() * (o.jitter ?? 0.012) + (o.bias || 0) + (far ? o.late || 0 : 0), dc = g() * (o.detune ?? 6) + (o.places?.[((e.cents % 1200) + 1200) % 1200] || 0);
    truth.push({ i: e.i, miss, wrong: w, dt, cents: dc, t: t + dt }); if (miss) return;
    struck.push({ t: t + dt, dur: dur * (o.hold ?? 0.98), freq: freqFromCents(e.cents + w + dc + (o.tuning || 0) + (o.shift || 0), 0), v: (0.62 + 0.15 * (1 - (o.vary ?? 0.3) / 0.3) + r() * (o.vary ?? 0.3)) * (o.dyn ? e.v ?? 1 : 1) * (o.uneven && k % 2 ? 10 ** (-o.uneven / 20) : 1) * (o.accent && e.ni !== 0 ? 10 ** (-o.accent / 20) : 1), up: e.pick ? e.pick === 'u' : k % 2 === 1 });
    if (!edge && o.graze && r() < o.graze) { const q = t + dt + Math.min(0.16, dur * 0.5), c = e.cents + (e.cents > 5200 ? -500 : 500); struck.push({ t: q, dur: dur * 0.8, freq: freqFromCents(c, 0), v: 0.5 }); extras.push({ t: q, cents: c, after: e.i }); }
    if (!edge && e.dur >= 48 && r() < (o.extraP || 0)) { const c = e.cents + (r() < 0.5 ? 500 : -400), q = t + dt + dur * 0.5; extras.push({ t: q, cents: c, after: e.i }); struck[struck.length - 1].dur = dur * 0.5; struck.push({ t: q, dur: dur * 0.45, freq: freqFromCents(c + (o.tuning || 0) + (o.shift || 0), 0), v: 0.7 }); }
  });
  const end = timeOf((evs[evs.length - 1].tick + evs[evs.length - 1].dur) / TPQ - b0) + 1.2, y = (o.now ? renderNow : render410)(struck, fs, end);
  if (o.click) { const c = new Float32Array(Math.round(fs * 0.03)); for (let i = 0; i < c.length; i++) c[i] = (Math.sin((2 * Math.PI * 5200 * i) / fs) * 0.5 + (r() - 0.5) * 0.6) * Math.exp(-i / (fs * 0.004)); for (let t = lead - spb * Math.floor(lead / spb); t < end; t += spb) { const a = Math.round(t * fs); for (let i = 0; i < c.length && a + i < y.length; i++) y[a + i] += c[i] * 0.35; } }
  if (o.drum) { const D = renderStroke('darbuka', 'D', fs)!, T = renderStroke('darbuka', 'T', fs)!; for (let b = 0; lead + b * spb < end; b += 0.5) { const s = 'DT.TD.T.'[(b * 2) % 8]; if (s === '.') continue; const S = s === 'D' ? D : T, a = Math.round((lead + b * spb) * fs); for (let i = 0; i < S.length && a + i < y.length; i++) y[a + i] += S[i] * 0.3; } }
  const nz = o.noise ?? 0.0015; for (let i = 0; i < y.length; i++) y[i] = y[i] * 0.6 + (r() - 0.5) * 2 * nz;
  return { y, fs, truth, extras };
}
/** A random but singable piece in a maqam. */
export function randomPiece(seed: number, bars = 12, meter: [number, number] = [4, 4], scale = ['D4', 'Ek4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5'], bpm = 90): Piece {
  const r = rng(seed); let deg = 0, s = 'title: s\nmeter: ' + meter.join('/') + '\nkey: Bb Ek\ntempo: ' + bpm + '\n| ';
  const cells = [[4], [8, 8], [8, 8], [4], [8, 8]]; const den = meter[1];
  for (let b = 0; b < bars; b++) { let left = meter[0] * (4 / den); while (left > 0) { const c = left === 1 || r() < 0.85 ? cells[Math.floor(r() * cells.length)] : [2]; if (c[0] === 2 && left < 2) continue; for (const d of c) { deg = Math.max(0, Math.min(scale.length - 1, deg + [-2, -1, -1, 0, 1, 1, 2, 3][Math.floor(r() * 8)])); s += scale[deg] + ':' + d + ' '; } left -= c[0] === 2 ? 2 : 1; } s += '| '; }
  return parse(s).piece;
}
export { performance };
