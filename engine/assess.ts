/* Assessment of a take against the written piece: which written note each pluck answers, then timing, pitch, length, extra notes and tempo.
   Two rules hold everywhere: a judgement needs evidence in the sound, and a doubtful detection never becomes a heavy fault. */
import { mean, median, resample, std, medfilt } from './dsp.ts';
import { TPQ, type Acc, type Meter, type Performance, type PerfEvent, type Step, noteName, pitchSettings, spell, waited } from './score.ts';
import { clickGrid, combSeries, evidence, exactOnset, fineCents, bandEnergy, ownOnset, slopeOf, type Grid, type Hearing, listen, pause, type Pluck, probe, ownNoise } from './listen.ts';

export type Conf = 'high' | 'mid' | 'low';
export interface NoteGrade {
  i: number; bar: number; pass: number; mi: number; ni: number; name: string; step: Step; oct: number; acc: Acc; tick: number; dur: number; cents: number; cont: { mi: number; ni: number }[]; pick: 'd' | 'u' | null;
  te: number; t: number | null; dev: number | null; miss: boolean; wrong: boolean; unplayed: boolean; heard: string; heardOff: number;
  rise: number; ev: number; conf: Conf; rel: number | null; lead: number | null; hold: number | null; level: number | null; /** how fast the note dies while it is held, in dB a second: a string that is not pressed down dies much faster than its neighbours */ fall?: number | null; /** it fell silent before its time; without this, `lead` is the next note heard before its stroke */ cut?: boolean;
  lt: number; lp: number | null; lh: number | null; lc: number; cap: boolean;
}
export interface Extra { t: number; name: string; cents: number; after: number; same: boolean; rise: number }
export interface TempoPoint { bar: number; t: number; bpm: number }
export interface Assessment {
  bpmGiven: number; bpm: number; clicksFound: boolean; grid: Grid | null; tuningOffset: number; shift: number; duration: number; spt: number; bars: number;
  notes: NoteGrade[]; extras: Extra[]; tempo: TempoPoint[]; slips: { bar: number; beats: number }[];
  quality: { snr: number; clip: number; peakDb: number; plucks: number; matched: number; warn: string[] };
  sum: Summary;
}
export interface Summary {
  N: number; counts: number[]; score: number; acc: number; timing: number | null; pitch: number | null; hold: number | null; done: number; steady: number | null;
  within40: number; pitchOk: number; missing: number; wrong: number; extra: number; leads: number; meanDev: number; sdDev: number; cv: number; drift: number; cover: number;
}

export const lvTime = (d: number) => { const a = Math.abs(d); return a <= 40 ? 0 : a <= 70 ? 1 : a <= 110 ? 2 : a <= 160 ? 3 : 4; };
export const lvPitch = (r: number) => { const a = Math.abs(r); return a <= 25 ? 0 : a <= 40 ? 1 : a <= 60 ? 2 : a <= 90 ? 3 : 4; };
export const lvHold = (lead: number | null, nom: number) => { if (lead == null) return null; if (lead <= 45) return 0; const r = lead / nom; return r <= 0.15 ? 1 : r <= 0.25 ? 2 : r <= 0.38 ? 3 : 4; };

/* ---------- matching ---------- */
interface Match { pick: Int32Array; total: number; good: number }
/** Order-keeping match between written notes and plucks. te, when given, is the expected time of each note from an earlier pass. */
function matchUp(ev: PerfEvent[], beat: number[], pl: Pluck[], E: Float32Array[], pk: number[], spb: number, te?: Float64Array): Match {
  const N = ev.length, M = pl.length, NEG = -1e9, V = new Float64Array(N * M).fill(NEG), B = new Int32Array(N * M).fill(-1), AMAX = 10, BMAX = 8;
  const skipO = pl.map((p) => 0.1 + 0.3 * Math.min(1, p.rise / 14) * Math.min(1, 0.3 + p.conf)), cum = new Float64Array(M + 1); for (let j = 0; j < M; j++) cum[j + 1] = cum[j] + skipO[j];
  const gain = (i: number, j: number) => { const e = E[pk[i]][j], g = e >= 0.55 ? (e - 0.55) / 0.35 : Math.max(-0.35, (e - 0.55) * 0.9); let s = Math.min(1, g) * (g > 0 ? 0.55 + 0.45 * Math.min(1, pl[j].rise / 10) : 1); if (te) { const d = (pl[j].t - te[i]) / 0.15; s -= Math.min(1.3, 0.55 * d * d); } return s; };
  let bi = -1, bj = -1, best = NEG;
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    if (te && Math.abs(pl[j].t - te[i]) > 0.75) continue;
    const g = gain(i, j); let v = g - Math.min(6, 0.2 * i) - Math.min(1.5, 0.03 * j), from = -1;
    for (let a = 1; a <= AMAX && a <= i; a++) {
      const db = (beat[i] - beat[i - a]) * spb, miss = 0.55 * (a - 1);
      for (let b = 1; b <= BMAX && b <= j; b++) {
        const q = (i - a) * M + (j - b), u = V[q]; if (u <= NEG / 2) continue;
        const dt = pl[j].t - pl[j - b].t; if (dt < 0.05) continue; if (dt > db * 3.2 + 1.2) break;
        const r = Math.log(dt / db), c = te ? Math.min(0.6, 1.5 * r * r) : Math.min(1.25, 4 * r * r);
        const w = u + g - miss - (cum[j] - cum[j - b + 1]) - c; if (w > v) { v = w; from = q; }
      }
    }
    V[i * M + j] = v; B[i * M + j] = from;
    const end = v - Math.min(6, 0.2 * (N - 1 - i)) - Math.min(1.5, 0.03 * (M - 1 - j)); if (end > best) { best = end; bi = i; bj = j; }
  }
  const pick = new Int32Array(N).fill(-1); let good = 0, q = bi < 0 ? -1 : bi * M + bj;
  while (q >= 0) { const i = Math.floor(q / M), j = q % M; pick[i] = j; if (E[pk[i]][j] >= 0.7) good++; q = B[q]; }
  return { pick, total: best, good };
}

/** Local straight-line fit with fading weights and little regard for outliers: the player's own tempo curve. */
function curve(xs: number[], ys: number[], at: number[], width: number): { y: Float64Array; slope: Float64Array } {
  const n = xs.length, rob = new Float64Array(n).fill(1), Y = new Float64Array(at.length), S = new Float64Array(at.length);
  const fit = (x: number): [number, number] => {
    let w = width; for (let g = 0; g < 6; g++) { let c = 0; for (let k = 0; k < n; k++) if (Math.abs(xs[k] - x) < w) c++; if (c >= Math.min(8, n)) break; w *= 1.5; }
    let sw = 0, sx = 0, sy = 0; const W: number[] = []; for (let k = 0; k < n; k++) { const d = Math.abs(xs[k] - x) / w, q = d < 1 ? Math.pow(1 - d * d * d, 3) * rob[k] : 0; W.push(q); sw += q; sx += q * xs[k]; sy += q * ys[k]; }
    const mx = sx / sw, my = sy / sw; let sxx = 0, sxy = 0; for (let k = 0; k < n; k++) if (W[k]) { sxx += W[k] * (xs[k] - mx) ** 2; sxy += W[k] * (xs[k] - mx) * (ys[k] - my); }
    const b = sxx > 1e-9 ? sxy / sxx : 0; return [my + b * (x - mx), b];
  };
  for (let it = 0; it < 3; it++) { const r = xs.map((x, k) => ys[k] - fit(x)[0]), s = Math.max(0.012, 6 * median(r.map(Math.abs))); r.forEach((v, k) => { const u = v / s; rob[k] = Math.abs(u) < 1 ? (1 - u * u) ** 2 : 0.02; }); }
  at.forEach((x, k) => { const [y, b] = fit(x); Y[k] = y; S[k] = b; }); return { y: Y, slope: S };
}
const slopeOfPairs = (b: number[], t: number[], lag = 7): number => { const s: number[] = []; for (let i = 0; i + 1 < b.length; i++) for (const g of [lag, 3]) if (i + g < b.length && b[i + g] - b[i] > 0) s.push((t[i + g] - t[i]) / (b[i + g] - b[i])); return s.length ? median(s) : NaN; };

export interface AssessOpt { bpm: number; meter?: Meter; onProgress?: (label: string, p: number) => void; click?: boolean | null; a4?: number; /** the open strings as the player tunes them, in cents: they say how high the whole oud stands */ open?: number[] }

/** Full assessment of a recording. perf = the bars that were meant to be played, in order. */
export async function assess(pcm: Float32Array, sr: number, perf: Performance, o: AssessOpt): Promise<Assessment> {
  const say = o.onProgress || (() => {}), ev = perf.events, N = ev.length, a4 = o.a4 || pitchSettings.a4, meter = o.meter || perf.meters[0] || [4, 4];
  if (N < 3) throw new Error('المقطع قصير جدًا للتحليل. اختر ثلاث نغمات على الأقل.');
  say('تهيئة الصوت', 0.02); await pause();
  const x16 = resample(pcm, sr, 16000), duration = x16.length / 16000; if (duration < 1.5) throw new Error('التسجيل قصير جدًا.');
  const cs = ev.map((e) => e.cents), lo = Math.min(...cs) - 700, hi = Math.max(...cs) + 900;
  const h: Hearing = await listen(x16, lo, hi, a4, (p) => say('الاستماع إلى النقرات', 0.04 + 0.44 * p));
  // clicks, drum strokes and knocks add energy that sits on no harmonic series: they are not candidates for a written note
  const strong = h.plucks.filter((p) => p.tone > 0.7 && p.conf > 0.25).map((p) => p.fresh), frRef = strong.length ? median(strong) : -30, lim = (v: number) => Math.max(0, Math.min(1, v));
  // a string shows a ladder of partials, also when a drum covers it; a drum alone shows one or two peaks, however tonal it is
  /** A skin: many pitches would do for it, or it is one deep tone and nothing above. */
  const skin = (p: Pick<Pluck, 'broad' | 'deep' | 'top' | 'harm'>) => p.broad > 0.3 || (p.top < 4300 && p.deep > 0.45) || (p.top < 5150 && p.deep > 0.88 && p.harm < 0.9);
  const plaus = (p: Pick<Pluck, 'tone' | 'conf' | 'fresh' | 'harm'>, soft = false) => Math.min(Math.max(lim((p.tone - 0.25) / 0.35), lim((p.harm - 0.35) / 0.35)), lim((p.harm - (soft ? 0.2 : 0.4)) / 0.2), Math.max(lim((p.conf - 0.06) / 0.2), p.harm > 0.55 && p.fresh > frRef - 26 ? 0.5 : 0), lim((p.fresh - frRef + (p.conf < 0.2 ? 29 : 36)) / 8)), pl = h.plucks.filter((p) => plaus(p) > 0.4);
  if (pl.length < Math.min(4, N)) throw new Error('لم تُسمع نغمات واضحة في التسجيل. قرّب الهاتف من العود وارفع الصوت.');
  // ---- pitch frame: small offset of the tuning, and a whole shift when the oud is tuned higher or lower
  const uniq = [...new Set(cs)].sort((a, b) => a - b), tuneFor = (shift: number) => { let b = 0, bs = -1; for (let d = -80; d <= 80; d += 4) { let s = 0; for (const p of pl) { if (p.conf < 0.12) continue; let m = 1e9; for (const c of uniq) { const q = Math.abs(p.top - c - shift - d); if (q < m) m = q; } s += p.conf * Math.exp(-((m / 26) ** 2)); } s *= 1 - Math.abs(d) / 900; if (s > bs) { bs = s; b = d; } } return b; };
  // where every note stands in time, in quarters: written, with what the fermatas before it add. How long the player really holds a fermata is his own affair: it is measured, and the notes after it are counted from there
  const held = perf.holds.map(() => 0), beatAt = (k: number) => (k + waited(perf, k)) / TPQ + perf.holds.reduce((a, h, z) => a + (h.at <= k ? held[z] : 0), 0), set = ev.map((e) => beatAt(e.tick));
  const pk = cs.map((c) => uniq.indexOf(c)), evid = (off: number) => uniq.map((c) => Float32Array.from(pl, (p) => evidence(h, p, c + off)));
  say('مطابقة النغمات مع النوطة', 0.52); await pause();
  const run = (shift: number, spb: number): { m: Match; spb: number; off: number; E: Float32Array[] } => {
    const off = shift + tuneFor(shift), E = evid(off); let m = matchUp(ev, set, pl, E, pk, spb), s = spb;
    for (let it = 0; it < 2; it++) { const I = [...m.pick.keys()].filter((i) => m.pick[i] >= 0), q = slopeOfPairs(I.map((i) => set[i]), I.map((i) => pl[m.pick[i]].t)); if (!Number.isFinite(q) || Math.abs(q / s - 1) < 0.04 || q < 0.12 || q > 3) break; const m2 = matchUp(ev, set, pl, E, pk, q); if (m2.total <= m.total) break; m = m2; s = q; }
    return { m, spb: s, off, E };
  };
  const spb0 = 60 / o.bpm; let best = run(0, spb0), shift = 0; const fine = (b: typeof best) => b.m.good >= 0.8 * Math.min(N, pl.length);
  if (!fine(best)) for (const f of [0.8, 1.25, 0.66, 1.5, 0.5, 2]) { await pause(); const r = run(0, spb0 * f); if (r.m.total > best.m.total + 0.5) best = r; if (fine(best)) break; }
  if (best.m.good < 0.6 * Math.min(N, pl.length)) for (const s of [-1200, 1200, 200, -200, 100, -100, 500, -500, 700, -700]) { if (Math.abs(s) > 900 && s > 0 && hi - lo > 4000) continue; await pause(); const r = run(s, best.spb); if (r.m.total > best.m.total + Math.max(2, 0.08 * N)) { best = r; shift = s; } }
  let { m, off, E } = best; let beats = set.slice();
  // ---- second pass on the player's own tempo curve
  const pairs = (mm: Match) => { const I: number[] = []; for (let i = 0; i < N; i++) if (mm.pick[i] >= 0 && E[pk[i]][mm.pick[i]] >= 0.45) I.push(i); return I; };
  let I = pairs(m); if (I.length < 3) throw new Error('لم يتطابق التسجيل مع هذه النوطة. تأكد من اختيار المقطوعة والمقطع الصحيحين.');
  if (perf.holds.length) { const s = slopeOfPairs(I.map((i) => beats[i]), I.map((i) => pl[m.pick[i]].t)) || best.spb; perf.holds.forEach((h, z) => { const off = (L: number[]) => median(L.map((i) => pl[m.pick[i]].t / s - beatAt(ev[i].tick))), a = I.filter((i) => ev[i].tick < h.at).slice(-4), b = I.filter((i) => ev[i].tick >= h.at).slice(0, 4); if (a.length > 1 && b.length > 1) held[z] = Math.max(-waited({ holds: [h] }, h.at) / TPQ, Math.min(12, off(b) - off(a))); }); beats = ev.map((e) => beatAt(e.tick)); }
  let line = curve(I.map((i) => beats[i]), I.map((i) => pl[m.pick[i]].t), beats, 9);
  // now that the time of every note is known, soft strokes that carry the written pitch at the written moment are let in as well
  { const lo = median(I.map((i) => pl[m.pick[i]].fresh)) - 24, soft = h.plucks.filter((p) => !pl.includes(p) && p.harm > 0.3 && p.fresh > lo && ev.some((e, i) => Math.abs(p.t - line.y[i]) < 0.06 && evidence(h, p, e.cents + off) >= 0.8)); if (soft.length) { const was = m.pick.map((j) => j), old = pl.slice(); pl.push(...soft); pl.sort((x, y) => x.t - y.t); m.pick.forEach((_, i) => { m.pick[i] = was[i] < 0 ? -1 : pl.indexOf(old[was[i]]); }); E = evid(off); } }
  const m2 = matchUp(ev, beats, pl, E, pk, best.spb, line.y);
  if (pairs(m2).length >= I.length - 2) { m = m2; I = pairs(m); line = curve(I.map((i) => beats[i]), I.map((i) => pl[m.pick[i]].t), beats, 9); }
  const spbP = slopeOfPairs(I.map((i) => beats[i]), I.map((i) => pl[m.pick[i]].t)) || best.spb;
  // ---- metronome in the recording
  say('البحث عن المترونوم', 0.62); await pause();
  const bpb = (meter[0] * 4) / meter[1]; let grid: Grid | null = null; const slips: { bar: number; beats: number }[] = [];
  if (o.click !== false) for (const b of [60 / spbP, o.bpm]) { grid = clickGrid(x16, b, bpb); if (grid && o.click !== true && ownNoise(grid, h.plucks.filter((p) => plaus(p) > 0.25).map((p) => p.t), x16.length / 16000)) grid = null; if (grid) { delete grid.heard; break; } }
  const te = Float64Array.from(line.y);
  if (grid) {
    const spb = 60 / grid.bpm, res = I.map((i) => pl[m.pick[i]].t - set[i] * spb), snap = (r: number) => { const q = Math.min(grid!.period, spb); return grid!.phi + Math.round((r - grid!.phi) / q) * q; };
    const loc = res.map((_, k) => median(res.slice(Math.max(0, k - 5), k + 6))), snapped = loc.map(snap); let cur = snapped[Math.min(3, snapped.length - 1)], bad = 0; const offs: number[] = [];
    for (let k = 0; k < I.length; k++) { // a new offset is accepted only when it lasts
      if (Math.abs(snapped[k] - cur) > 0.3 * spb && snapped.slice(k, k + 6).filter((v) => Math.abs(v - snapped[k]) < 0.02).length >= Math.min(5, I.length - k)) { if (!perf.holds.some((h) => h.at <= ev[I[k]].tick && h.at > ev[I[Math.max(0, k - 4)]].tick)) slips.push({ bar: ev[I[k]].bar, beats: Math.round((snapped[k] - cur) / spb * 2) / 2 }); cur = snapped[k]; }
      offs.push(cur); if (Math.abs(res[k] - cur) > 0.35 * spb) bad++;
    }
    if (bad > 0.3 * I.length) { grid = null; slips.length = 0; } // clicks heard, but the playing does not follow them
    else { let k = 0; for (let i = 0; i < N; i++) { while (k + 1 < I.length && I[k + 1] <= i) k++; te[i] = set[i] * spb + offs[k]; } }
  }
  const bpm = grid ? grid.bpm : 60 / spbP, spt = 60 / bpm / TPQ;
  // ---- the tracks of the piece's own pitches: soft notes, fingers lifted early
  say('قياس كل نغمة', 0.68); await pause();
  const STEP = 0.01, freqs = uniq.map((c) => a4 * Math.pow(2, (c + off - 6900) / 1200)), C = await combSeries(h.x8, freqs, STEP, (p) => say('قياس كل نغمة', 0.68 + 0.18 * p));
  const riseAt = (k: number, t: number) => { const f = Math.round(t / STEP), s = C[k]; return f >= 3 && f + 3 < s.length ? s[f + 3] - s[f - 3] : 0; };
  const used = new Set<number>(); m.pick.forEach((j) => { if (j >= 0) used.add(j); });
  const firstI = I[0], lastI = I[I.length - 1], levels = I.map((i) => pl[m.pick[i]].level), lvMed = median(levels), frMed = median(I.map((i) => pl[m.pick[i]].fresh));
  const notes: NoteGrade[] = ev.map((e, i) => {
    const j = m.pick[i], p = j >= 0 ? pl[j] : null; const n: NoteGrade = { i, bar: e.bar, pass: e.pass, mi: e.mi, ni: e.ni, name: e.name, step: e.step, oct: e.oct, acc: e.acc, tick: e.tick, dur: e.dur, cents: e.cents, cont: e.cont, pick: e.pick, te: te[i], t: null, dev: null, miss: !p, wrong: false, unplayed: false, heard: e.name, heardOff: 0, rise: p ? p.rise : 0, ev: p ? E[pk[i]][j] : 0, conf: 'low', rel: null, lead: null, hold: null, level: p ? p.level - lvMed : null, lt: 0, lp: null, lh: null, lc: 0, cap: false };
    if (p) n.t = exactOnset(h.slope, p.t);
    else if (i > firstI && i < lastI) { // a soft pluck may hide under ringing strings: look for energy of exactly this pitch near its time
      const prevSame = i > 0 && ev[i - 1].cents === e.cents; let bt = -1, br = prevSame ? 3 : 6;
      for (let t = te[i] - 0.13; t <= te[i] + 0.13; t += 0.01) { const r = riseAt(pk[i], t); if (r > br) { br = r; bt = t; } }
      if (bt > 0) { const q = probe(h, bt, 0.16, freqs[pk[i]]), fit = evidence(h, { sal: q.sal } as Pluck, e.cents + off), sure = q.fresh >= frMed - (prevSame ? 13 : 11) && ((plaus(q, true) > 0.4 && fit >= 0.72) || (q.own >= 0.8 && fit >= 0.85)); if (!sure) bt = -1; }
      if (bt > 0) { const near = pl.findIndex((q, k) => !used.has(k) && Math.abs(q.t - bt) < 0.07); if (near >= 0) used.add(near); n.miss = false; n.t = exactOnset(h.slope, bt, 0.03); n.rise = Math.min(5, br / 2); n.ev = 0.6; }
    }
    return n;
  });
  // the written pitch must show its own ladder of partials at that moment: a drum that falls where a note was left out is not that note
  notes.forEach((n, i) => {
    const j = m.pick[i], p = j >= 0 ? pl[j] : null; if (n.t == null || (p && !skin(p) && (p.tone >= 0.7 || (n.ev < 0.62 && p.conf > 0.16 && p.harm > 0.7)))) return; let nx = duration; for (let k = i + 1; k < N; k++) if (notes[k].t != null) { nx = notes[k].t!; break; }
    if (probe(h, n.t, Math.min(0.2, nx - n.t), freqs[pk[i]]).own < (p && p.broad > 0.4 ? 0.85 : 0.5)) { n.miss = true; n.t = null; n.ev = 0; m.pick[i] = -1; }
  });
  // A drum struck just before a note gives that note its own moment. The partials of the string come in a little after the pluck, by about the same time all through a take. Where they
  // come clearly later, and the plectrum is heard at that later moment as well, there were two strokes, and the second one is the note.
  { const own = notes.map((n, i) => { if (n.t == null) return null; const p = m.pick[i] >= 0 ? pl[m.pick[i]] : null; return ownOnset(h.x8, p && n.ev < 0.62 && p.conf > 0.16 ? a4 * Math.pow(2, (p.top - 6900) / 1200) : freqs[pk[i]], n.t); }), D = own.flatMap((q, i) => (q == null ? [] : [q - notes[i].t!]));
    if (D.length > 7) { const lag = median(D), high = slopeOf(bandEnergy(x16, 1500, 6000)); own.forEach((q, i) => { const t = notes[i].t!, d = q == null ? 0 : q - lag - t; if (d < 0.009 || d > 0.045) return; const a = Math.round((q! - lag - 0.009) * 1000), b = Math.round((q! - lag + 0.007) * 1000), k0 = Math.round(t * 1000); let best = 0, at = -1; for (let k = Math.max(a, k0 + 7); k <= b; k++) { const v = high[k] || 0; if (v > best && v >= (high[k - 1] || 0) && v >= (high[k + 1] || 0)) { best = v; at = k; } } if (at > 0 && best > 0.25) notes[i].t = at / 1000; }); } }
  notes.forEach((n, i) => { if (n.miss && (i < firstI || i > lastI)) n.unplayed = true; });
  if (firstI <= 2) for (let i = 0; i < firstI; i++) notes[i].unplayed = false; if (N - 1 - lastI <= 2) for (let i = lastI + 1; i < N; i++) notes[i].unplayed = false;
  // ---- pitch
  const at = notes.map((n) => n.t ?? n.te), end = (i: number) => (i + 1 < N && !notes[i + 1].unplayed ? at[i + 1] : at[i] + 0.9), raw: number[] = [];
  notes.forEach((n, i) => {
    if (n.miss || n.unplayed) return; const t = at[i], nx = end(i); let a = t + 0.05, b = Math.min(t + 0.24, nx - 0.02); if (b - a < 0.07) { a = t + 0.03; b = Math.max(b, a + 0.07); }
    const p = m.pick[i] >= 0 ? pl[m.pick[i]] : null;
    if (p && n.ev < 0.62 && p.conf > 0.16) { // another pitch rang: name it, unless it is only the octave
      const d = p.top - (n.cents + off); const oct = Math.abs(Math.abs(d) - 1200) < 60;
      if (Math.abs(d) >= 70 && !oct) { n.wrong = true; const s = spell(p.top - off - pitchSettings.transpose * 100, {}); n.heard = noteName(s); n.heardOff = Math.round(d); return; }
    }
    const f = fineCents(h.x8, a, b, a4 * Math.pow(2, (n.cents + off) / 1200 - 5.75)); if (f && Math.abs(f.cents) < 150) { n.rel = f.cents; raw.push(f.cents); }
  });
  // how high the whole oud stands: the open strings say it, for no finger moves them. Two of them must agree, or one may only be out of tune; without them it is the middle of all notes
  const free = (o.open || []).map((c) => notes.filter((n) => n.rel != null && !n.miss && !n.wrong && Math.abs(n.cents - c) < 30).map((n) => n.rel!)).filter((L) => L.length > 1).map((L) => median(L)).sort((a, b) => a - b), middle = raw.length ? median(raw) : 0, pair = free.map((v, i) => [v, free[i + 1]]).filter((p) => p[1] !== undefined && p[1] - p[0] < 14).sort((p, q) => Math.abs((p[0] + p[1]) / 2 - middle) - Math.abs((q[0] + q[1]) / 2 - middle))[0];
  const fineOff = pair && Math.abs((pair[0] + pair[1]) / 2 - middle) < 45 ? (pair[0] + pair[1]) / 2 : middle, tuning = off - shift + fineOff; notes.forEach((n) => { if (n.rel != null) n.rel -= fineOff; });
  // ---- finger lifted before the next pluck
  const Cm = C.map((s) => medfilt(s, 3)), tot = new Float32Array(C[0].length); for (let f = 0; f < tot.length; f++) { let q = -200; for (const s of C) if (s[f] > q) q = s[f]; tot[f] = Math.pow(10, q / 20); }
  const totS = medfilt(tot, 3), fr = (t: number) => Math.max(0, Math.min(tot.length - 1, Math.round(t / STEP)));
  for (let i = 0; i + 1 < N; i++) {
    const X = notes[i], Y = notes[i + 1], kx = pk[i], ky = pk[i + 1]; if (kx === ky || X.miss || Y.miss || X.wrong || Y.wrong || Y.unplayed || X.unplayed) continue;
    const seg = Array.from(totS.subarray(fr(at[i] + 0.05), Math.max(fr(at[i] + 0.05) + 1, fr(at[i] + 0.25)))).sort((a, b) => a - b), ref = seg[Math.floor(0.9 * (seg.length - 1))] || 0, kE = fr(at[i + 1] - 0.03), k0 = fr(at[i] + 0.1);
    X.lead = 0; if (kE <= k0) continue; const gone = (k: number) => Cm[ky][k] > Cm[kx][k] + 3 && totS[k] > 0.1 * ref; if (!gone(kE)) continue; let k = kE; while (k > k0 && gone(k - 1)) k--; X.lead = Math.max(0, (at[i + 1] - k * STEP) * 1000);
  }
  // ---- how long the string sings while the finger holds it: the fall of its own partials from sixty thousandths after the stroke to the next stroke, three tenths at the most
  for (let i = 0; i < N; i++) { const X = notes[i]; X.fall = null; if (X.miss || X.wrong || X.unplayed) continue; const b = Math.min(at[i] + 0.36, end(i) - 0.035), a = at[i] + 0.06, s = Cm[pk[i]], f0 = Math.round(a / STEP), f1 = Math.min(s.length - 1, Math.round(b / STEP)), n = f1 - f0 + 1; if (n < 13) continue; let sx = 0, sy = 0, sxx = 0, sxy = 0; for (let f = f0; f <= f1; f++) { const x = (f - f0) * STEP; sx += x; sy += s[f]; sxx += x * x; sxy += x * s[f]; } X.fall = Math.round(-(n * sxy - sx * sy) / (n * sxx - sx * sx)); }
  // ---- a note that falls silent before its time: its own partials drop far faster than any string dies by itself, and do not come back before it should have ended. Written rests are not its time
  for (let i = 0; i < N; i++) {
    const X = notes[i]; if (X.miss || X.wrong || X.unplayed) continue; const full = at[i] + X.dur * spt, stop = Math.min(full, i + 1 < N && !notes[i + 1].unplayed ? at[i + 1] : full) - 0.035, s = Cm[pk[i]], f0 = Math.round((at[i] + 0.06) / STEP), fE = Math.min(s.length - 1, Math.round(stop / STEP)), w = Math.round(0.1 / STEP); if ((fE - f0) * STEP < 0.2 || (i + 1 < N && pk[i + 1] === pk[i] && X.dur * spt < 0.5)) continue;
    const L0 = median(Array.from(s.subarray(f0, f0 + Math.round(0.07 / STEP)))), gone = (f: number) => s[f] < L0 - 19 - 13 * (f - f0) * STEP; if (!gone(fE) || !gone(fE - 1)) continue; let k = fE; while (k > f0 && gone(k - 1)) k--; let a = k; while (a > f0 + 3 && s[a - 3] - s[a] > 2.6) a--; if (s[Math.max(f0, k - w)] - s[Math.min(fE, k)] < 11) continue; const lead = (stop + 0.035 - a * STEP) * 1000; if (lead > 90 && lead > (X.lead ?? 0)) { X.lead = lead; X.cut = true; }
  }
  // ---- grades
  say('التقييم', 0.92); await pause();
  const dv = notes.filter((n) => n.t != null && !n.unplayed).map((n) => (n.t! - n.te) * 1000), bias = grid ? 0 : dv.length ? median(dv) : 0;
  notes.forEach((n) => {
    if (n.unplayed) return; if (n.t != null) n.dev = (n.t - n.te) * 1000 - bias;
    n.conf = n.miss ? 'low' : n.rise >= 6 && n.ev >= 0.6 ? 'high' : n.rise >= 3 ? 'mid' : 'low';
    n.lt = n.miss ? 4 : lvTime(n.dev!); if (!n.miss && n.conf !== 'high' && n.lt >= 2) { n.lt = 1; n.cap = true; }
    n.lp = n.miss ? null : n.wrong ? 4 : n.rel == null ? null : lvPitch(n.rel); const nom = n.dur * spt * 1000; n.hold = n.lead == null ? null : n.lead / nom; n.lh = lvHold(n.lead, nom);
    n.lc = Math.max(n.lt, n.lp ?? 0, n.lh ?? 0);
  });
  // ---- plucks nobody wrote
  const extras: Extra[] = [], t0 = at[firstI] - 0.05, t1 = at[lastI] + 0.35;
  pl.forEach((p, j) => {
    if (used.has(j) || p.t < t0 || p.t > t1 || p.rise < (p.conf > 0.4 && ((p.tone > 0.9 && p.harm > 0.75) || (p.tone > 0.8 && p.harm > 0.9)) ? 6 : 8) || p.conf < 0.2 || p.level < lvMed - 13) return; // a clear string needs a smaller jump in loudness
    if ((p.harm < 0.75 && (p.tone < 0.7 || p.top < 5200 || (p.tone < 0.9 && p.broad > 0.12))) || p.tone < 0.15 || skin(p) || p.fresh < frRef - 12) return; // nothing was written here, so the string itself must be beyond doubt: a drum over a ringing string is not a stroke, and a dum rings on one low tone where a low string has a whole ladder
    let a = -1; for (let i = 0; i < N; i++) if (notes[i].t != null && notes[i].t! <= p.t + 0.02) a = i; if (a < 0) return;
    if (Math.abs(p.t - notes[a].t!) < 0.09 || (a + 1 < N && notes[a + 1].t != null && Math.abs(notes[a + 1].t! - p.t) < 0.09)) return;
    // a finger lifted early lets the next pitch ring before its pluck: that is counted as length, not as an extra stroke
    if (a + 1 < N && notes[a + 1].cents !== notes[a].cents && evidence(h, p, notes[a + 1].cents + off) >= 0.8) return;
    if (grid && p.conf < 0.35 && Math.abs(((p.t - grid.phi) / grid.period) - Math.round((p.t - grid.phi) / grid.period)) * grid.period < 0.02) return; // the click itself
    const same = evidence(h, p, notes[a].cents + off) >= 0.8, s = spell(p.top - off - pitchSettings.transpose * 100, {}); extras.push({ t: Math.round(p.t * 1000) / 1000, name: noteName(s), cents: Math.round(p.top - off), after: a, same, rise: Math.round(p.rise) });
  });
  // ---- tempo bar by bar
  const tempo: TempoPoint[] = [], barAt = perf.barTicks.map(beatAt), J = notes.filter((n) => n.t != null && !n.unplayed && !n.wrong), smooth = J.length > 5 ? curve(J.map((n) => beatAt(n.tick)), J.map((n) => n.t!), barAt, Math.max(6, bpb * 2)) : null;
  if (smooth) barAt.forEach((b, k) => { if (b >= beatAt(J[0].tick) - bpb && b <= beatAt(J[J.length - 1].tick) && smooth.slope[k] > 0.1) tempo.push({ bar: k, t: Math.round(smooth.y[k] * 1000) / 1000, bpm: Math.round(600 / smooth.slope[k]) / 10 }); });
  const res: Assessment = { bpmGiven: o.bpm, bpm: Math.round(bpm * 10) / 10, clicksFound: !!grid, grid, tuningOffset: Math.round(tuning * 10) / 10, shift: Math.round(shift / 100), duration, spt, bars: perf.bars, notes, extras, tempo, slips, quality: null as any, sum: null as any };
  const inside = h.energy.length ? median(I.map((i) => h.energy[Math.min(h.energy.length - 1, Math.round((at[i] + 0.08) * 1000))])) : 0, snr = Math.round(inside - h.noise), warn: string[] = [];
  if (snr < 10) warn.push('الضجيج قريب من مستوى العزف. سجّل في مكان أهدأ أو قرّب الهاتف.'); if (h.clip > 0.0004) warn.push('الصوت مشبع في بعض المواضع. أبعد الهاتف قليلًا.');
  if (I.length < 0.6 * (lastI - firstI + 1)) warn.push('جزء كبير من النغمات لم يتطابق مع النوطة. راجع اختيار المقطوعة أو المقطع.'); if (Math.abs(tuning) >= 15) warn.push('العود ' + (tuning > 0 ? 'أعلى' : 'أخفض') + ' من الضبط المعياري بنحو ' + Math.abs(Math.round(tuning)) + ' سنتًا.');
  res.quality = { snr, clip: h.clip, peakDb: Math.round(h.peakDb), plucks: pl.length, matched: I.length, warn }; res.sum = summarize(res); say('تم', 1); return res;
}

/** Is this another piece? Some notes of any recording fall in with any score, more of them the shorter the score and the longer the recording. Two shares are weighed: how much of what
    was played or written agrees, and how much is right on the way from the first to the last note that agrees. On that way about half is right by chance alone. Tried on real films with
    94 tunes in the same maqam that were not played there: none passes. The piece itself passes whole, in part, begun again and in noise, and 23 of 24 made
    takes pass that are slower than asked or have up to four notes in ten wrong. The player can always say that it is the piece. */
export function foreign(r: Pick<Assessment, 'notes' | 'quality'>): { heard: number; agree: number } | null { const seen = r.notes.filter((n) => !n.unplayed); return astray(r.notes.length, seen.length, seen.filter((n) => !n.miss && !n.wrong).length, r.quality.plucks, r.quality.matched); }
/** The same question put to the numbers that every saved report holds: notes written, notes on the way, notes right, strokes heard, strokes that agree. */
export function astray(written: number, seen: number, ok: number, plucks: number, matched: number): { heard: number; agree: number } | null {
  const k = Math.max(1, seen), both = matched / Math.max(1, Math.min(written, plucks)) + (0.5 * ok) / k;
  return (2 * ok - k) / Math.sqrt(k) >= 3 || both >= 1.4 || (both >= 1 && plucks <= 2 * written) ? null : { heard: plucks, agree: matched };
}
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
export function summarize(r: Pick<Assessment, 'notes' | 'extras' | 'tempo'>): Summary {
  const all = r.notes.filter((n) => !n.unplayed), N = all.length, counts = [0, 0, 0, 0, 0]; all.forEach((n) => counts[n.lc]++);
  const ex = r.extras.filter((x) => !x.same).length, miss = all.filter((n) => n.miss).length, wrong = all.filter((n) => n.wrong).length, dv = all.filter((n) => n.dev != null).map((n) => n.dev!), rel = all.filter((n) => n.rel != null && !n.wrong).map((n) => n.rel!);
  const part = (a: (number | null)[]) => { const q = a.filter((v): v is number => v != null); return q.length ? Math.round(100 * (1 - mean(q) / 4)) : null; }, bp = r.tempo.map((t) => t.bpm), cv = bp.length > 2 ? (100 * std(bp)) / mean(bp) : 0;
  const q = Math.max(1, Math.floor(bp.length / 4)), drift = bp.length > 3 ? (100 * (mean(bp.slice(-q)) - mean(bp.slice(0, q)))) / mean(bp) : 0;
  return {
    N, counts, score: Math.max(0, Math.round(100 * (1 - (all.reduce((s, n) => s + n.lc, 0) + 2 * ex) / (4 * Math.max(1, N))))),
    acc: pct(N - miss - wrong, N + ex), timing: part(all.filter((n) => !n.miss).map((n) => n.lt)), pitch: part(all.filter((n) => !n.miss && !n.wrong).map((n) => n.lp)), hold: part(all.filter((n) => !n.miss && !n.wrong).map((n) => n.lh)), done: pct(N - miss, N),
    steady: bp.length > 2 ? Math.max(0, Math.min(100, Math.round(100 - 6 * Math.max(0, cv - 0.6) - 1.5 * Math.abs(drift)))) : null,
    within40: pct(dv.filter((v) => Math.abs(v) <= 40).length, dv.length), pitchOk: pct(rel.filter((v) => Math.abs(v) <= 25).length, rel.length), missing: miss, wrong, extra: ex, leads: all.filter((n) => n.lead != null && n.lead >= 100 && n.dur >= 48).length,
    meanDev: dv.length ? mean(dv) : 0, sdDev: dv.length ? std(dv) : 0, cv: Math.round(cv * 10) / 10, drift: Math.round(drift * 10) / 10, cover: pct(N, r.notes.length),
  };
}
