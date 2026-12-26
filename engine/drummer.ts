/* How a cycle is played, not only written. A drummer keeps the written strokes where they are, for they are the name of the rhythm; between them he plays light ones that lead to the next strong
   one, he does not play two cycles alike, and at the end of a phrase he turns it over with a fill. All of this is worked out from the number of the cycle alone, so the live sound, the track for a
   locked screen and the tests play the same thing.
   In the ways below a cycle is cut into equal parts and written from left to right: D dum, T tak, K ka, S slap; t and k are light strokes of the one hand and the other; q is a quick pair. */
import { type Performance, TPQ } from './score.ts';
import { type InstId, instById, renderStroke, soft } from './percussion.ts';
import { type Iqa, type RenderOpt, baseId, cycleTicks, hitsOf, kitOf, partOf, slotTick, toQuarterBpm, widthOf } from './iqa.ts';

/** 0: the written strokes and nothing else. 1: as it is played. 2: richly, for whoever knows the rhythm already. */
export type Dress = 0 | 1 | 2;
export const DRESS: { id: Dress; ar: string; sub: string }[] = [{ id: 0, ar: 'الهيكل', sub: 'الضربات المكتوبة وحدها، لتحفظ الإيقاع' }, { id: 1, ar: 'مزخرف', sub: 'كما يعزفه الطبّال: نقرات بين الضربات، وقفلة في آخر الجملة' }, { id: 2, ar: 'غني', sub: 'زخارف أكثر، وقفلات ووقفات، لمن يعرف الإيقاع' }];
/** Where a cycle stands: its number since the start, its place in a phrase of so many cycles, and the number of the phrase. end: the last note of the piece begins so many ticks into it. */
export interface Place { n: number; pos: number; len: number; ph: number; end?: number }
/** One stroke. o: ticks from the beginning of the cycle. dt: seconds by which the hand is early or late. way: which recording. main: it belongs to the written cycle. */
export interface Blow { o: number; dt: number; inst: InstId; s: string; v: number; way: 0 | 1 | 2 | 3; rate: number; main: boolean }

interface Ways { /** the way it is mostly played comes first */ a: string[]; /** for a rich dress */ rich?: string[]; /** how unevenly the light pairs are played; 0.5 is even */ lilt?: number }
export const WAYS: Record<string, Ways> = {
  maqsum: { a: ['D.T.tkT.D.tkT.tk', 'D.T.t.T.D.t.T.tk', 'D.Tkt.T.D.tkT.tk', 'D.T.tkT.D.t.Tktk'], rich: ['DkT.tkTkD.tkTktk', 'D.TktkT.DktkT.tk', 'DkTktkTkD.tkTkqk'], lilt: 0.52 },
  baladi: { a: ['D.D.tkT.D.tkT.tk', 'D.D.t.T.D.t.T.tk', 'D.Dkt.T.D.tkT.tk', 'D.D.tkT.D.t.Tktk'], rich: ['DkDktkT.D.tkTktk', 'D.DktkTkDktkT.tk', 'DkD.tkTkD.tkTkqk'], lilt: 0.53 },
  masmudi_saghir: { a: ['D.D.tkT.D.tkT.tk', 'D.Dkt.T.D.tkTktk', 'D.D.tkT.D.t.T.tk'], rich: ['D.DktkT.DktkTktk', 'DkD.tkTkD.tkTkqk', 'D.DktqT.D.tqTktk'], lilt: 0.52 },
  saidi: { a: ['D.T.tkD.D.tkT.tk', 'D.T.t.D.D.t.T.tk', 'D.Tkt.D.D.tkT.tk', 'D.T.tkD.D.t.Tktk'], rich: ['DkTktkD.DktkTktk', 'D.TktkDkD.tkT.tk', 'DkT.tkD.DktkTkqk'], lilt: 0.54 },
  wahda: { a: ['D.t.tkT.t.tkT.t.', 'D..kt.T.t.tkT.tk', 'D...tkT.tkt.T.t.', 'D.tkt.T...tkT.tk'], rich: ['D.tktkT.tktkT.tk', 'D..ktkT.tktkTktk', 'D.tktqT.t.tqTktk'], lilt: 0.52 },
  wahda_kabira: { a: ['D...tkT...tkT.tkD...tk..T...t.tk', 'D..kt.T...tkT...D...t.tkT...tk..', 'D...tkT...tkT.tkD.tk..tkT...t.tk'], rich: ['D.tktkT.tktkT.tkD.tktktkT.tk..tk', 'D..ktqT...tqT.tkD.tk..tkT.tktktk'], lilt: 0.52 },
  sunbati: { a: ['D.kT.kT.D.tkT.tk', 'D..T.kT.D...T.tk', 'D.kT..T.D.tkT...'], rich: ['DtkTtkT.DktkT.tk', 'D.kTtkT.D.tkTktk'], lilt: 0.52 },
  masmudi_kabir: { a: ['D...D.t.tkt.T...D...t.tkT.t.T.tk', 'D..kD...t.tkT...D...tk..T...T.tk', 'D...D.tkt.tkT...D.t.t.tkT.tkT.tk'], rich: ['D..kD.tkt.tkT.tkD.tkt.tkT.tkTktk', 'D.tkD.tktktkT...D.tktktkT.tkT.tk'], lilt: 0.52 },
  mukhammas_arabi: { a: ['D...T.tkD...t.tkT...t.tkT...T.tk', 'D..kT...D.t.t.tkT...t...T.tkT.tk'], rich: ['D.tkT.tkD.tkt.tkT.tkt.tkT.tkTktk'], lilt: 0.52 },
  chiftetelli: { a: ['D...tkT...tkT.tkD...D.tkT...t.tk', 'D..kt.T..kt.T...D..kD.tkT.......', 'D...tkT...tkT.tkD.tkD.tkT.tk....'], rich: ['D.tktkT.tktkT.tkD.tkD.tkT.tkt.tk', 'D..ktqT..ktqT.tkD..kD.tkT.tktktk'], lilt: 0.52 },
  malfuf: { a: ['D.kT.kT.', 'D.kT.kTk', 'D.kTtkT.', 'D..T.kT.'], rich: ['DtkTtkTk', 'D.kTtkTk', 'DtkT.kTk'] }, laff: { a: ['D.kT.kTK', 'D..T..TK', 'D.kT..TK'], rich: ['DtkTtkTK'] },
  ayyub: { a: ['D..KD.T.', 'D.tKD.T.', 'D..KD.Tk'], rich: ['D.tKDkTk', 'DktKD.Tk'], lilt: 0.53 }, fallahi: { a: ['DTKTD.Tk', 'DTKTDkT.', 'DTKTD.T.'], rich: ['DTKTDkTk'], lilt: 0.52 },
  khaliji: { a: ['D..D..T.', 'D.kD..T.', 'D..D.kT.'], rich: ['D.kD.kTk', 'DtkD.kT.'], lilt: 0.54 }, karachi: { a: ['T.tkT.D.', 'T...T.D.', 'T.tkT.Dk'], rich: ['TktkTkDk'] }, fox: { a: ['D.T.D.T.', 'D.T.D.Tk', 'D.TkD.T.'], rich: ['DkT.DkTk', 'D.TkDkTk'] },
  nawari: { a: ['T.D.tkT.D.tkT.tk', 'T.D...T.D.tkT.tk', 'T.Dkt.T.D...T.tk'], rich: ['TkDktkT.DktkTktk', 'T.DktkTkD.tkTktk'], lilt: 0.52 },
  chobi: { a: ['D.D.tkD.T...T.tk', 'D.D...D.T.tkT.tk', 'D.Dkt.D.T...T.tk'], rich: ['DkDktkD.TktkTktk'], lilt: 0.52 }, bambi: { a: ['D...tkT...tkD.D.', 'D..kt.T.tk..D.Dk', 'D...tkT...t.D.D.'], rich: ['D.tktkT.tktkDkDk'], lilt: 0.52 },
  sudasi: { a: ['D...T.D.D.tkT.D.D.tkT.tk', 'D.tkT.D.D...T.D.D...T.tk', 'D...T.D.D.tkT.D.D...T.tk'], rich: ['D.tkTkD.DktkTkD.DktkTktk'], lilt: 0.52 },
  zaffa: { a: ['D.TKT.T.D.T.T.tk', 'D.TKT.T.D.T.T...', 'DkTKT.T.D.T.T.tk'], rich: ['DkTKTkT.DkTkT.tk', 'D.TKT.TkDkT.Tktk'], lilt: 0.52 },
  waltz: { a: ['D...T.tkT.tk', 'D..kT...T.tk', 'D...T...T.tk'], rich: ['D.tkT.tkTktk', 'D..kTktkT.tk'] }, samai_darij: { a: ['D...T.K.T...', 'D..kT.K.T.tk', 'D...T.K.Tk..'], rich: ['D.tkT.K.Tktk', 'D..kTkK.T.tk'] },
  samai_thaqil: { a: ['D...tkT...D.D.T...tk', 'D..kt.T.tkD.D.T.t.tk', 'D...tkT.tkD.D.T..k..'], rich: ['D.tktkT.tkD.DkT.tktk', 'D..ktqT.tkD.D.Tktktk'], lilt: 0.52 },
  samai_aqsaq: { a: ['D...T.K.D...T...T.tk', 'D..kT.K.D...T.tkT.tk', 'D...T.K.D.tkT...T...'], rich: ['D.tkTkK.D.tkT.tkTktk'] }, jurjina: { a: ['D...T.T.tkD...T...tk', 'D..kT.T...D...T.t...', 'D...T.T...D.tkT...tk'], rich: ['D.tkT.TktkD.tkT.tktk'] },
  yuruk: { a: ['D.T.T.D.T.tk', 'D.T.T.D.T...', 'D.TkT.D.T.tk'], rich: ['DkT.TkDkT.tk', 'D.TkTkD.Tktk'] }, sankin: { a: ['D...T.tkT...D...T.t.tk..', 'D..kT...T.tkD...T...t.tk'], rich: ['D.tkT.tkT.tkD.tkT.tkt.tk'] },
  aqsaq: { a: ['D...T.tkD...T.T.T.', 'D..kT...D.t.T.T.Tk', 'D...T.t.D...T.T.T.'], rich: ['D.tkT.tkD.tkT.TkTk'] }, dawr_hindi: { a: ['D.T.T.D.tkT.tk', 'D.T.T.D...T.tk', 'D.TkT.D.t.T...'], rich: ['DkT.TkD.tkTktk', 'D.TkT.DktkT.tk'] },
  nawakht: { a: ['D...t.tkT...D...t.tkT...T.tk', 'D.t.t...T.tkD...t...T.tkT.tk'], rich: ['D.tkt.tkT.tkD.tkt.tkT.tkTktk'], lilt: 0.52 }, thurayya: { a: ['D...T..kT.', 'D..kT...T.', 'D...T...T.'], rich: ['D.tkT.tkTk'] },
  tn_fazzani: { a: ['D.TTD.T.', 'DkTTD.T.', 'D.TTD.Tk'], rich: ['DkTTDkTk', 'D.TTDkTk'] }, tn_barwal: { a: ['D.T.D.T.', 'D.TkD.T.', 'D.T.D.Tk'], rich: ['DkTkD.Tk'] }, tn_bounawara: { a: ['D.DT.DT.', 'DkDT.DT.', 'D.DTkDT.'], rich: ['DkDTkDTk'] },
  dz_rai: { a: ['TD.kT.D.TD..T.D.', 'TD..T.D.TD.kT.Dk', 'TD.kT.D.TD.kT.D.'], rich: ['TDtkTkD.TDtkTkDk'], lilt: 0.52 }, dz_allaoui: { a: ['D.DT.DT.', 'DkDT.DT.', 'D.DT.DTk'], rich: ['DkDTkDTk'] }, dz_berwali: { a: ['T.K.T.K.D...', 'T.K.T.K.D.tk', 'T.KkT.K.D...'], rich: ['TkK.TkK.D.tk'] },
  ma_chaabi: { a: ['T..kt.T.D.tk', 'T.....T.D...', 'T..kt.T.D...'], rich: ['T.tktkT.Dktk'] }, ma_gnawa: { a: ['T...D.T.D.t.', 'T.t.D.T.D...', 'T...D.TkD.t.'], rich: ['T.tkD.TkD.tk'] }, ma_quddam: { a: ['D...T.D...T.', 'D..kT.D...T.', 'D...T.D.t.T.'], rich: ['D.tkT.D.tkT.'] },
};
WAYS.tn_dkhul = { a: ['DD.TD.T.', 'DD.TD.Tk'], rich: ['DDkTDkTk'] }; WAYS.tn_mdawwar = WAYS.dz_khlas = { a: ['D...T.D...T.'], rich: ['D.tkT.D.tkT.'] }; WAYS.dz_khlas = { a: ['D...T.T...T.', 'D..kT.T...T.'], rich: ['D.tkT.T.tkT.'] };

/* ---------- chance that is always the same ---------- */
const mix = (...k: number[]): number => { let h = 0x811c9dc5; for (const x of k) { h = Math.imul(h ^ (x | 0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; } h = Math.imul(h ^ (h >>> 13), 0x297a2d39); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const idOf = (s: string): number => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) | 0; return h; };
/** A hand does not err anew with every stroke: it runs a little ahead for a while, and falls back. From -1 to 1, slow waves and a little of the quick. */
function sway(k: number, x: number): number { const at = (s: number, w: number) => { const q = x / w, a = Math.floor(q), f = q - a, g = f * f * (3 - 2 * f); return (mix(k, s, a) * (1 - g) + mix(k, s, a + 1) * g) * 2 - 1; }; return 0.42 * at(1, 21) + 0.33 * at(2, 5) + 0.25 * (mix(k, 3, Math.round(x)) * 2 - 1); }

/** How many cycles make a phrase when no melody says it: about four bars, so that a fill comes when the ear expects it. */
export function phraseOf(r: Iqa): number { const q = cycleTicks(r) / TPQ; return q <= 3 ? 8 : q <= 6 ? 4 : q <= 9 ? 4 : 2; }
export const placeOf = (r: Iqa, n: number): Place => { const len = phraseOf(r); return { n, pos: ((n % len) + len) % len, len, ph: Math.floor(n / len) }; };

/** The strokes of one part of a cycle: letters on equal parts, from the written rhythm. */
function bones(r: Iqa, inst: InstId, N: number): string[] { const out = Array(N).fill('.'), p = partOf(r, inst), reps = Math.max(1, Math.round(r.base.length / p.length)), u = cycleTicks(r) / N; for (let c = 0; c < reps; c++) for (let i = 0; i < p.length; i++) if (p[i] !== '.') { const x = Math.round(((c * p.length + i) * r.slot) / u); if (x < N) out[x] = p[i]; } return out; }
const strong = (c: string) => c >= 'A' && c <= 'Z';
/** Light strokes for a cycle that has no way of its own here: they lead to the next strong stroke, and leave the last one room to sound. */
function invent(B: string[], ub: number, rich: boolean, k: number): string[] {
  const N = B.length, out = B.slice(), M = B.map((c, i) => (c === '.' ? -1 : i)).filter((i) => i >= 0); if (!M.length) return out;
  M.forEach((a, j) => { const b = j + 1 < M.length ? M[j + 1] : N + M[0], gap = b - a, go = mix(k, a, 11); if (gap < 3) { if (gap === 2 && rich && go < 0.4) out[(a + 1) % N] = 'k'; return; }
    for (let x = a + 1; x < b; x++) { const left = b - x, i = x % N, on = x % 2 === 0, p = left <= 2 ? (gap >= 4 ? 0.82 : on ? 0 : 0.6) : x - a < 2 ? (rich ? 0.25 : 0) : on ? (x % ub === 0 ? 0.55 : 0.4) : rich ? 0.4 : 0.1; if ((left <= 2 ? go : mix(k, x, 5)) < p + (rich ? 0.12 : 0)) out[i] = on ? 't' : 'k'; } });
  return out;
}
/** Fills, by the number of parts they take. Every one of them leads to a strong first beat. */
const TURNS: Record<number, string[]> = { 2: ['Tk', 'tk'], 3: ['Tkt', 'T.k', 'tkt'], 4: ['TkTk', 'T.TT', 'tkTk', 'TtkT', 'TkTT'], 6: ['TkTkTk', 'T.tkTk', 'TktTkt', 'T.T.TT', 'tktkTk'], 8: ['TkTktkTk', 'T.tkTkTk', 'T..T..Tk', 'tktkTkTk', 'TktTktTk', 'T.T.TkTT'] }, STOPS: Record<number, string> = { 2: 'S.', 3: 'S..', 4: 'S...', 6: 'S.....', 8: 'S.....tk' };

const FORCE: Record<string, number> = { D: 0.94, T: 0.78, K: 0.74, S: 0.86, J: 0.66, j: 0.42, o: 0.8, x: 0.56, X: 0.8, t: 0.47, k: 0.41 }, LATE: Partial<Record<InstId, number>> = { riqq: 0.002, tar: 0.0015, daff: 0.001, sagat: 0.002, claps: 0.004, krakeb: 0.002, tabl: -0.0005 };

/** Which way a cycle is played. A player builds: whoever comes in lets the rhythm be heard first; he keeps to one way through a phrase and answers it with another; and every fourth phrase is the fullest. */
function wayOf(own: Ways, at: Place, odd: boolean, rich: boolean): string {
  const a = own.a, R = own.rich || a, k = ((at.ph % 4) + 4) % 4, light = (w: string) => w.replace(/[^tkq]/g, '').length; if (!at.n && !rich) return a.reduce((x, w) => (light(w) < light(x) ? w : x));
  const i = [0, 1, 0, 2][k] % a.length; if (rich) return odd ? R[(k + (at.ph >> 2)) % R.length] : at.pos % 2 || k === 3 ? R[(k + 1) % R.length] : a[i];
  return !odd ? a[i] : k === 3 ? R[(at.ph >> 2) % R.length] : a[(i + 1 + (at.ph >> 1)) % a.length === i ? (i + 1) % a.length : (i + 1 + (at.ph >> 1)) % a.length];
}

/** Everything that is struck in one cycle, in order. spt: seconds of a tick, for a slow cycle is dressed otherwise than a fast one. */
export function blowsOf(r: Iqa, at: Place, opt: RenderOpt & { dress?: Dress; spt: number }): Blow[] {
  const dress = r.audio ? 0 : opt.dress ?? 1, C = cycleTicks(r), id = idOf(baseId(r.id)), out: Blow[] = [], kit = opt.kit;
  const add = (inst: InstId, o: number, s: string, v: number, main: boolean, k: number) => {
    const h = idOf(inst) ^ id, x = at.n * 64 + k, z = mix(h, x, 1) * 2 - 1, hard = v >= 0.55, first = main && o === 0; let way = (hard ? 0 : 2) + (Math.floor(mix(h, x >> 1, 2) * 2) ^ (x & 1)); if (inst === 'claps') way = Math.floor(mix(h, x, 4) * 4);
    out.push({ o, inst, s, main, v: Math.max(0.02, Math.min(1.12, v * (1 + z * (main ? 0.08 : 0.24)))) * (kit?.[inst]?.vol ?? 1), way: way as Blow['way'], rate: 1 + 0.007 * (mix(h, x, 3) * 2 - 1), dt: (inst === r.lead ? 0 : LATE[inst] || 0) * (dress ? 1 : 0.5) + sway(h, at.n * 16 + k) * (first ? 0.003 : main ? 0.006 : 0.011) * (dress ? 1 : 0.6) });
  };
  if (at.end !== undefined && at.end < 0) return out; // the last note still rings, and nobody strikes any more
  if (!dress) { hitsOf(r, { kit }).forEach((h, k) => add(h.inst, h.o, h.s, h.v / (kit?.[h.inst]?.vol ?? 1), true, k)); if (at.end === undefined) return out.sort((a, b) => a.o - b.o); }

  const rich = dress === 2, turn = at.len > 1 && at.pos === at.len - 1 && at.end === undefined, wide = widthOf(r.id), own = WAYS[baseId(r.id)], unit0 = Math.min(12, r.slot / wide) * wide; let N = Math.round(C / unit0); if (N % r.base.length && !own) N = r.base.length * Math.max(1, Math.round(r.slot / 12));
  const pick = (L: string[], k: number) => L[Math.floor(mix(id, at.ph, k) * L.length) % L.length], odd = at.len > 2 ? at.pos % 4 === 2 : at.ph % 2 === 1;
  const lead = r.lead, B = bones(r, lead, N), way = own ? wayOf(own, at, odd, rich) : null;
  let L: string[]; if (way) { const w = [...way], k = N / w.length; if (k >= 1 && Number.isInteger(k)) { L = Array(N).fill('.'); w.forEach((c, i) => { L[i * k] = c; }); } else { N = w.length; L = w; } } else L = invent(B, Math.max(2, Math.round(r.beat / (C / N))), rich, idOf(odd ? 'b' + at.ph : 'a' + (at.ph % 4)) ^ id);
  const u = C / N, sec = u * opt.spt, ub = Math.max(1, Math.round(r.beat / u)), M = L.length === B.length ? B : bones(r, lead, N), from = turnFrom(N, u, r, at, rich), stop = turn && rich && at.ph % 4 === 3;
  if (turn) { const n = N - from, T = stop ? STOPS[n] : pick(TURNS[n], 9); if (T) for (let i = 0; i < n; i++) { const m = M[from + i], c = T[i]; L[from + i] = m === 'D' ? 'D' : stop ? c : strong(m) ? 'T' : c; } }
  // a light stroke that is itself written belongs to the rhythm
  const writ = new Set<number>(); [...r.base].forEach((c, i) => { const j = Math.round(slotTick(r, i) / u); if ((c === 't' || c === 'k') && j < N) { writ.add(j); if (L[j] === '.') L[j] = c; } });
  const lilt = own?.lilt ?? 0.5, tick = (i: number, light: boolean): number => { const e = i % 2 === 1; if (r.swing && r.swing !== 0.5 && Math.abs(u - r.slot) < 1e-6) return slotTick(r, i); return i * u + (light && e && r.beat !== 72 ? (2 * lilt - 1) * u : 0); };
  const near = (i: number) => strong(L[(i + 1) % N]) || strong(L[(i + 2) % N]), hand = lead === 'riqq' || lead === 'tar' ? { t: 'j', k: 'k' } : lead === 'tabl' || lead === 'taarija' || lead === 'naqqarat' ? { t: 't', k: 't' } : { t: 't', k: 'k' }, can = instById(lead).strokes;
  // the first drum. The faster it goes the fewer light strokes there are; very slow, and the pair before a strong stroke is played quickly, just before it
  L.forEach((c, i) => {
    if (c === '.') return; const inTurn = turn && i >= from, rise = inTurn ? (i - from + 1) / (N - from) : 0;
    if (strong(c)) { const m = M[i] !== '.', w = c === 'S' && !can.includes('S') ? 'T' : c === 'K' && !can.includes('K') ? 'T' : c, v = i === 0 && c === 'D' ? 1 : c === 'T' && inTurn ? 0.62 + 0.24 * rise : c === 'T' && i % (2 * ub) === ub ? 0.83 : FORCE[c] ?? 0.7; add(lead, tick(i, false), w, v * (0.96 + (0.05 * at.pos) / Math.max(1, at.len - 1)), m, i); return; }
    if (writ.has(i)) { add(lead, tick(i, false), hand.t, FORCE.t * 1.1, true, i); return; }
    if (sec * 2 < 0.1 || (i % 2 === 1 && sec < 0.07)) return; const up = inTurn ? 0.7 + 0.75 * rise : near(i) ? (strong(L[(i + 1) % N]) ? 1.18 : 0.98) : 0.86;
    if (c === 'q') { if (sec > 0.105) { add(lead, i * u, hand.t, FORCE.t * up, false, i); add(lead, (i + 0.5) * u, hand.k, FORCE.k * up, false, i + 32); } else add(lead, tick(i, true), i % 2 ? hand.k : hand.t, FORCE.t * up, false, i); return; }
    if (!inTurn && sec > 0.235 && strong(L[(i + 1) % N]) && L[i - 1] && !strong(L[i - 1]) && mix(id, at.ph, i, 21) < 0.6) { add(lead, i * u, hand.t, FORCE.t * 0.9, false, i); add(lead, (i + 0.5) * u, hand.k, FORCE.k * 1.15, false, i + 32); return; }
    if (!inTurn && sec > 0.235 && strong(L[(i + 2) % N]) && !strong(L[(i + 1) % N]) && L[(i + 1) % N] !== '.' && mix(id, at.ph, i + 1, 21) < 0.6) return;
    add(lead, tick(i, true), c === 'k' ? hand.k : hand.t, FORCE[c] * up, false, i);
  });
  // a roll through the last beat before a new phrase
  if (turn && rich && !stop && sec > 0.1 && sec < 0.21 && mix(id, at.ph, 31) < 0.45) { const a = N - Math.min(4, N - from); for (let i = out.length - 1; i >= 0; i--) if (out[i].inst === lead && out[i].o >= a * u - 0.5 && !out[i].main) out.splice(i, 1); for (let i = 0; i < (N - a) * 2; i++) { const o = (a + i / 2) * u; if (!out.some((b) => b.inst === lead && Math.abs(b.o - o) < 1)) add(lead, o, i % 2 ? hand.k : hand.t, 0.24 + (0.42 * i) / ((N - a) * 2), false, 40 + i); } }

  // whoever plays with him keeps out of his way: the written part, a little lighter, and something of his own at the turn
  for (const inst of kitOf(r, kit)) {
    if (inst === lead) continue; const P0 = bones(r, inst, N), P = inst === 'darbuka' && !r.parts?.darbuka ? invent(P0, ub, rich, idOf((odd ? 'b' : 'a') + inst) ^ id) : P0, given = !!r.parts?.[inst], I = instById(inst).strokes, run = inst === 'riqq' || inst === 'tar';
    for (let i = 0; i < N; i++) {
      const c = P[i], o = tick(i, false), inTurn = turn && i >= from, rise = inTurn ? (i - from + 1) / (N - from) : 0, z = mix(id, idOf(inst), at.n, i); if (stop && i > from && i < N - 2) continue;
      if (c === 't' || c === 'k') { if (sec * 2 >= 0.1 && (i % 2 === 0 || sec >= 0.07)) add(inst, tick(i, true), c, FORCE[c] * (0.8 + 0.4 * rise), false, i); continue; }
      if (c !== '.' && c !== 'j') { let v = FORCE[c] ?? 0.6; if (inst === 'darbuka') v *= 0.9; if (inst === 'daff' || inst === 'bendir') v *= c === 'D' ? 0.92 : 0.74; else if (run) v *= c === 'D' ? 0.72 : 0.8; else if (inst === 'claps') { if (!inTurn && z < 0.06) continue; v *= 0.9; } else if (inst === 'sagat' || inst === 'krakeb') v *= i % ub === 0 ? 1 : 0.8; if (i === 0) v *= 1.06; add(inst, o, c, v, true, i); continue; }
      if (run && sec * 2 >= 0.1) { const on = i % 2 === 0; if (inTurn && i === N - 2 && I.includes('J')) add(inst, o, 'J', 0.6, false, i); else if (on ? z > 0.06 : sec >= 0.095 && (rich || inTurn || (i % 4 === 3 && z < 0.55))) add(inst, tick(i, true), 'j', (on ? (i % ub === 0 ? 0.5 : 0.4) : 0.27) * (0.9 + 0.4 * rise), false, i); }
      else if (inst === 'tabl' && I.includes('t') && i % 2 === 0 && !given && z < (rich ? 0.6 : 0.4) && sec >= 0.06) add(inst, o, 't', 0.3 + 0.3 * rise, false, i);
      else if (inst === 'claps' && inTurn && ub > 1 && i % ub === ub / 2 && z < 0.7) add(inst, o, 'X', 0.55 + 0.2 * rise, false, i);
      else if (inst === 'sagat' && sec >= 0.07 && i % 2 === 0 && (inTurn || rich ? z < 0.7 : z < 0.25)) add(inst, o, 'x', 0.4, false, i);
      else if (inst === 'daff' && inTurn && i >= N - 2 && sec >= 0.08) add(inst, o, 'K', 0.45 + 0.1 * (i - N + 2), false, i);
      else if ((inst === 'naqqarat' || inst === 'taarija') && sec >= 0.07 && i % 2 === 0 && z < (rich ? 0.5 : 0.28)) add(inst, o, 'T', 0.34 + 0.2 * rise, false, i);
    }
  }
  if (at.end !== undefined) { const e = at.end; for (let i = out.length - 1; i >= 0; i--) if (out[i].o > e - 1 || (!out[i].main && out[i].o > e - 1.5 * u)) out.splice(i, 1); for (const inst of kitOf(r, kit)) if (instById(inst).strokes.includes('D')) add(inst, e, 'D', inst === lead ? 1 : 0.8, true, 60); else if (inst === 'sagat') add(inst, e, 'o', 0.8, true, 60); } // the last note is struck together, and then it is quiet
  return out.filter((b) => b.o < C - 1e-6 || b.o === at.end).sort((a, b) => a.o - b.o || (a.s === 'D' ? -1 : 1));
}
/** Where the fill begins: half of a short cycle, one or two beats of a longer one, the last group of an uneven one. */
function turnFrom(N: number, u: number, r: Iqa, at: Place, rich: boolean): number {
  const C = N * u, size = r.beat === 72 ? 72 : r.beat === 24 && C / 24 % 2 ? (C >= 200 ? 72 : 48) : C <= 96 ? 48 : C <= 192 && !rich && mix(idOf(r.id), at.ph, 13) < 0.5 ? 48 : C < 144 ? 48 : 96; let n = Math.round(size / u); while (n > 1 && !TURNS[n]) n--; return N - Math.max(1, Math.min(n, N - 1));
}
/** Every sound that may be asked for: they are made before they are needed. */
export function soundsOf(r: Iqa, opt: RenderOpt & { dress?: Dress; spt: number }): [InstId, string, number][] { const seen = new Map<string, [InstId, string, number]>(); for (let n = 0; n < 4 * phraseOf(r) && n < 24; n++) for (const b of blowsOf(r, placeOf(r, n), opt)) { const k = b.inst + b.s + b.way; if (!seen.has(k)) seen.set(k, [b.inst, b.s, b.way]); } return [...seen.values()]; }

/** Where the cycles stand that go with a piece. A phrase of the melody is a phrase of the drummer: he turns when it ends. Where the phrases are long he turns as he does alone. start: the tick at which the rhythm began.
    closes: the piece comes to its end, and is not played round again. */
export function placesFor(r: Iqa, perf: Performance, phr: { from: number }[], start = 0, closes = false): (n: number) => Place {
  const C = cycleTicks(r), own = phraseOf(r), least = C >= 8 * TPQ ? 1 : 2, heads = new Set(phr.map((f) => f.from)), begins = new Set<number>(); perf.order.forEach((mi, i) => { if (heads.has(mi) || (i && mi !== perf.order[i - 1] + 1)) begins.add(Math.round(perf.barTicks[i])); });
  const count = Math.max(1, Math.ceil((perf.totalTicks - start) / C - 1e-6)), out: Place[] = []; let a = 0, ph = 0; const E = perf.events, last = closes && E.length ? E[E.length - 1].tick : Infinity;
  for (let c = 1; c <= count; c++) { const t = Math.round(start + c * C), end = c === count, head = begins.has(t) && c - a >= least; if (!end && !head && c - a < own) continue; if (!end && !head && [1, 2].some((k) => begins.has(t + k * C)) && c - a < 2 * own) continue; /* a phrase that ends a little later is waited for */ for (let n = a; n < c; n++) out.push({ n, pos: n - a, len: c - a, ph }); a = c; ph++; }
  for (const p of out) { const o = last - (start + p.n * C); if (o < C - 1e-6) p.end = o >= -1e-6 ? Math.max(0, o) : -1; } return (n) => out[n] || placeOf(r, n);
}

/** Renders whole cycles to one channel. The track for a locked screen, and the tests, are made with it. exact: the written strokes at their very moments. */
export function renderRhythm(r: Iqa, bpm: number, cycles: number, fs: number, opt: RenderOpt & { dress?: Dress; exact?: boolean; tail?: boolean; vol?: number; places?: (n: number) => Place } = {}): Float32Array {
  const spt = 60 / toQuarterBpm(r, bpm) / TPQ, C = cycleTicks(r), total = Math.round(C * cycles * spt * fs), y = new Float32Array(total + (opt.tail ? fs : 0)), cache = new Map<string, Float32Array | null>(), dress = opt.exact ? 0 : opt.dress;
  for (let c = 0; c < cycles; c++) for (const b of blowsOf(r, (opt.places || ((n) => placeOf(r, n)))(c), { kit: opt.kit, dress, spt })) {
    const way = opt.exact ? 0 : b.way, key = b.inst + b.s + way; if (!cache.has(key)) cache.set(key, renderStroke(b.inst, b.s, fs, way)); const s = cache.get(key); if (!s) continue;
    const at = Math.max(0, Math.round((c * C + b.o) * spt * fs + (opt.exact ? 0 : b.dt * fs))), g = b.v * instById(b.inst).gain, rate = opt.exact ? 1 : b.rate, n = Math.floor((s.length - 1) / rate); for (let i = 0; i < n; i++) { let q = at + i; if (q >= y.length) { if (opt.tail) break; q %= y.length; } const x = i * rate, j = Math.floor(x); y[q] += (rate === 1 ? s[i] : s[j] + (x - j) * (s[j + 1] - s[j])) * g; }
  }
  const vol = opt.vol ?? 0.6; for (let i = 0; i < y.length; i++) y[i] = soft(y[i] * LOUD) * vol;
  return y;
}
/** Recorded strokes have sharp peaks and little body: so much louder they enter the curve that all drums share. */
export const LOUD = 1.5;
