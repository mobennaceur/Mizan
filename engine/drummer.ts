/* How a cycle is played, not only written. A drummer keeps the written strokes where they are, for they are the name of the rhythm; between them he plays light ones that lead to the next strong
   one, he does not play two cycles alike, and at the end of a phrase he turns it over with a fill. Around him plays a section, and the whole grows from a bare variation to a full one (engine/takht.ts).
   All of this is worked out from the number of the cycle alone, so the live sound, the track for a locked screen and the tests play the same thing. */
import { type Performance, TPQ } from './score.ts';
import { type InstId, instById, renderStroke, soft, takesOf } from './percussion.ts';
import { type Iqa, type RenderOpt, baseId, cycleTicks, hitsOf, kitOf, partOf, slotTick, toQuarterBpm, widthOf } from './iqa.ts';
import { type Blow, type Role, carried, ease, inTime, lay, lean } from './arrange.ts';
import { type Beside, type Hand, type Plan, daffOf, handOf, plansOf, riqOf } from './company.ts';
import type { Melos, Role as PhraseRole } from './melos.ts';
import { BACK, type Frame, type Hit, type Part, TABLA, TURNS, type Var, chatter, frame, gourd, great, hands, jingles, metal, strong, under, varOf } from './takht.ts';

/** 0: the written strokes and nothing else. 1: as it is played, from a bare variation to a full one. 2: richly, for whoever knows the rhythm already. 11 to 14: one of the four variations, and it stays. */
export type Dress = 0 | 1 | 2 | 11 | 12 | 13 | 14;
export const isDress = (x: unknown): x is Dress => [0, 1, 2, 11, 12, 13, 14].includes(x as number);
/** The variation that was chosen to stay, or nought. */
export const fixed = (d?: Dress): 0 | Var => (d && d > 10 ? ((d - 10) as Var) : 0);
export const DRESS: { id: 0 | 1 | 2; ar: string; sub: string }[] = [{ id: 0, ar: 'الهيكل', sub: 'الضربات المكتوبة وحدها، لتحفظ الإيقاع' }, { id: 1, ar: 'مزخرف', sub: 'يبدأ هادئاً ويكبر مع الجمل، وقفلة في آخر كل جملة' }, { id: 2, ar: 'غني', sub: 'أغنى التنويعات من البداية، لمن يعرف الإيقاع' }];
/** Where a cycle stands: its number since the start, its place in a phrase of so many cycles, and the number of the phrase. end: the last note of the piece begins so many ticks into it. v, part: what the player has asked for himself. */
export interface Place { n: number; pos: number; len: number; ph: number; end?: number; v?: Var; part?: Part; /** with a melody: what it does in this cycle, and what the accompanist makes of it (company.ts) */ plan?: Plan }
export type { Blow } from './arrange.ts';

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
/** A hand of the table laid out on so many parts; null where it does not go into them evenly. */
const spread = (w: string, N: number): string | null => { const k = N / w.length; return Number.isInteger(k) ? [...w].map((c) => c + '.'.repeat(k - 1)).join('') : null; };
/** Light strokes for a rhythm that has no hand of its own in the table: they lead to the next strong stroke, and leave the last one room to sound. v: how full the variation is. */
function invent(B: string[], ub: number, v: Var, k: number): string[] {
  const N = B.length, out = B.slice(), M = B.map((c, i) => (c === '.' ? -1 : i)).filter((i) => i >= 0), p = [0, 0.25, 0.8, 1, 1][v]; if (!M.length) return out;
  M.forEach((a, j) => { const b = j + 1 < M.length ? M[j + 1] : N + M[0], gap = b - a, go = mix(k, a, 11); if (gap < 3) { if (gap === 2 && v >= 3 && go < (v === 4 ? 0.7 : 0.3)) out[(a + 1) % N] = 'k'; return; }
    for (let x = a + 1; x < b; x++) { const left = b - x, i = x % N, on = x % 2 === 0, q = left <= 2 ? (gap >= 4 ? p : on ? 0 : p * 0.7) : x - a < 2 ? (v === 4 ? 0.5 : 0) : on ? (x % ub === 0 ? 0.6 : 0.45) * p * (v > 1 ? 1 : 0) : v >= 3 ? (v === 4 ? 0.75 : 0.4) : 0; if ((left <= 2 ? go : mix(k, x, 5)) < q) out[i] = on ? 't' : 'k'; } });
  return out;
}
const LATE: Partial<Record<InstId, number>> = { riqq: 0.002, tar: 0.0015, daff: 0.001, sagat: 0.002, claps: 0.003, krakeb: 0.002, tabl: -0.0005, dohola: 0.0005, shaker: 0.001 };
/** How strongly the first drum plays a letter. Between a written stroke and a light one lie ten decibels, as with a player whose rhythm is understood from across the room. */
const FORCE: Record<string, number> = { D: 0.88, T: 0.76, K: 0.56, S: 0.84, F: 0.86, J: 0.6, j: 0.36, o: 0.7, x: 0.5, X: 0.76, t: 0.29, k: 0.24 };
/** Fills are about one beat long in the bare variations and two in the full ones; in an uneven rhythm the last group. */
function turnFrom(N: number, u: number, r: Iqa, v: Var, whole: boolean): number {
  const C = N * u, uneven = r.beat === 24 && (C / 24) % 2 === 1, size = r.beat === 72 ? 72 : uneven ? (C >= 200 ? 72 : 48) : C <= 96 ? (v >= 3 || whole ? 72 : 48) : C < 144 ? 48 : v >= 3 || whole ? 96 : 48; let n = Math.round(size / u); while (n > 1 && !TURNS[n]) n--; return N - Math.max(1, Math.min(n, N - 1));
}

/** Everything that is struck in one cycle, in order. spt: seconds of a tick. First all that the cycle may hold is written on its parts; then it is set in time (engine/arrange.ts), and what the hand has no time for at this speed is left out. */
export function blowsOf(r: Iqa, at: Place, opt: RenderOpt & { dress?: Dress; spt: number }): Blow[] {
  const dress = r.audio ? 0 : opt.dress ?? 1, C = cycleTicks(r), id = idOf(baseId(r.id)), kit = opt.kit, own = !!at.v || (!!at.part && at.part !== 'go'), lead = r.lead, plan = dress && !own ? at.plan : undefined, v = at.v ?? (fixed(dress) || plan?.v || varOf(at.ph, dress === 2)), out: (Blow & { k: number })[] = [];
  const add = (inst: InstId, o: number, s: string, x: number, role: Role, k: number, p = o) => { out.push({ o, p, inst, s, v: x, role, main: role === 'main', k, dt: 0, way: 0, rate: 1 }); };
  const part: Part = at.part ?? (!plan && at.len > 1 && at.pos === at.len - 1 && at.end === undefined && dress ? 'fill' : 'go');
  if (at.end !== undefined && at.end < 0) return []; // the last note still rings, and nobody strikes any more
  if (!dress && !own) { hitsOf(r, { kit }).forEach((h, k) => add(h.inst, h.o, h.s, h.v / (kit?.[h.inst]?.vol ?? 1), 'main', k)); if (at.end === undefined) return hands_(1); }

  const wide = widthOf(r.id), table = TABLA[baseId(r.id)], pick = (L: string[], k: number) => L[Math.floor(mix(id, at.ph, at.n, k) * L.length) % L.length];
  const unit0 = Math.min(12, r.slot / wide) * wide; let N = Math.round(C / unit0); if (N % r.base.length && !table) N = r.base.length * Math.max(1, Math.round(r.slot / 12));
  const ways = table?.[v - 1], turnOver = at.len > 2 ? at.pos % 4 === 2 || (at.pos % 2 === 1 && v >= 3) : (at.n & 1) === 1, way = ways ? ways[turnOver ? ways.length - 1 : 0] : null;
  let L: string[]; if (way) { const k = N / way.length; if (k >= 1 && Number.isInteger(k)) { L = Array(N).fill('.'); [...way].forEach((c, i) => { L[i * k] = c; }); } else { N = way.length; L = [...way]; } } else L = invent(bones(r, lead, N), Math.max(2, Math.round(r.beat / (C / N))), v, idOf((turnOver ? 'b' : 'a') + (at.ph % 4)) ^ id);
  const u = C / N, sec = u * opt.spt, ub = Math.max(1, Math.round(r.beat / u)), S = bones(r, lead, N), fills = part === 'fill' || part === 'end' || part === 'intro', H: Hand | null = plan ? handOf(plan, { N, ub, sec, u, S, own: table ? table.map((w) => w.map((x) => spread(x, N)).filter((x): x is string => !!x)) : ([1, 2, 3, 4] as Var[]).map((q) => [0, 1].map((k) => invent(S, ub, q, idOf('own' + k) ^ id).join(''))), v, n: at.n, id, most: [3, 5, 6.5, 8][v - 1] * C * opt.spt }) : null, from = fills ? turnFrom(N, u, r, v, at.part !== undefined) : H ? H.from : N; if (H) L = H.L;
  // a light stroke that is itself written belongs to the rhythm
  const writ = new Set<number>(); [...r.base].forEach((c, i) => { const j = Math.round(slotTick(r, i) / u); if ((c === 't' || c === 'k') && j < N) { writ.add(j); if (L[j] === '.') L[j] = c; } });
  if (fills) { const n = N - from, T = TURNS[n], row = T && (at.part === 'fill' || at.part === 'end' ? (T.length > 3 ? T.slice(3) : T) : v <= 2 ? T.slice(0, 3) : T), how = row ? pick(row, 9) : ''; for (let i = 0; i < n; i++) { const m = S[from + i], c = how[i] ?? '.'; L[from + i] = m === 'D' ? 'D' : strong(m) ? (strong(c) && c !== 'D' ? c : 'T') : c; } if (part === 'intro') for (let i = 0; i < from; i++) if (!strong(S[i])) L[i] = '.'; }
  // the stop: everybody strikes once, then it is quiet, and one hand brings the rhythm back. In a long cycle only its last part stops
  const stops = part === 'break', beats = Math.round(N / ub), stopAt = stops ? (beats > 5 ? N - (r.beat === 72 ? 2 : 4) * ub : 0) : N, back = stops ? Math.min(ub >= 4 ? ub : ub >= 3 ? ub : 2 * ub, N - 1) : 0, home = stops ? BACK[back] ?? BACK[4] : [], how = stops ? pick(home, 12) : '';
  if (stops) for (let i = stopAt; i < N; i++) L[i] = i === stopAt ? 'D' : i >= N - how.length ? how[i - N + how.length] : '.';
  const rise = (i: number) => Math.max(0, Math.min(1, (i - from + 1) / Math.max(1, N - from))), /* where he plays the melody's own figure the others play it with him */ S2 = H?.join ? S.map((c, i) => (i < H.join![0] || i > H.join![1] ? c : strong(L[i]) ? (L[i] === 'D' ? 'D' : 'T') : '.')) : S, F: Frame = { N, ub, sec, S: S2, v, from, part, rise, chance: (k) => mix(id, at.n, k, 77) };
  const lilt = LILT[baseId(r.id)] ?? 0.5, tick = (i: number, light: boolean): number => { const e = i % 2 === 1; if (r.swing && r.swing !== 0.5 && Math.abs(u - r.slot) < 1e-6 && Number.isInteger(i)) return slotTick(r, i); return i * u + (light && e && r.beat !== 72 ? (2 * lilt - 1) * u : 0); };
  const play = (inst: InstId, H: Hit[], can = instById(inst).strokes) => H.forEach((h) => { if (stops && h.i > stopAt) return; const s = can.includes(h.s) ? h.s : h.s === 'S' || h.s === 'K' || h.s === 'F' ? 'T' : h.s === 'J' ? (can.includes('j') ? 'j' : 'T') : h.s === 'k' ? (can.includes('K') ? 'K' : 'T') : h.s === 't' ? 'T' : h.s; if (!can.includes(s)) return; add(inst, tick(h.i, !h.main), s, h.v, h.main ? 'main' : !Number.isInteger(h.i) ? 'roll' : h.i >= from ? 'fill' : 'light', Math.round(h.i * 2) % 64, h.i * u); });

  // the first drum. Very slow, the pair before a strong stroke is played quickly, just before it
  const can = instById(lead).strokes, jing = lead === 'riqq' || lead === 'tar', hand = jing ? { t: 'j', k: 'k' } : { t: can.includes('t') ? 't' : 'T', k: can.includes('k') ? 'k' : can.includes('t') ? 't' : 'T' };
  const rolls = (i: number) => !!plan?.roll && i * u >= plan.roll.a - 1 && i * u < plan.roll.e - 1, breathes = jing && !stops && !writ.size; if (breathes) play(lead, jingles({ ...F, from: N, S: S }, true).filter((h) => h.i < from && (part !== 'intro' || h.main))); // the riqq has its own way between the strokes, up to the fill
  L.forEach((c, i) => {
    if (c === '.' || (breathes && i < from)) return; const said = H?.answers.find(([a, e]) => i >= a && i < e), joined = !!H?.join && i >= H.join[0] && i <= H.join[1], inTurn = i >= from || !!said || (stops && i > stopAt), up = stops ? 0.7 : said ? (i - said[0] + 1) / (said[1] - said[0]) : rise(i), role: Role = inTurn ? 'fill' : 'light'; if (rolls(i) && !(c === 'D' && S[i] === 'D')) return;
    if (strong(c)) {
      const m = S[i] !== '.', w = c === 'F' ? 'T' : c === 'S' && !can.includes('S') ? 'T' : c === 'K' && !can.includes('K') ? 'T' : c, x = i === 0 && c === 'D' ? 1 : c === 'T' && inTurn ? 0.5 + 0.36 * up : c === 'T' && i % (2 * ub) === ub ? 0.82 : FORCE[c] ?? 0.7; if (c === 'F') add(lead, i * u - 0.034 / opt.spt, hand.k, 0.3, 'grace', 63 - (i % 8), i * u); add(lead, tick(i, false), w, x * (0.97 + (0.04 * at.pos) / Math.max(1, at.len - 1)), m || joined || (stops && i === stopAt) ? 'main' : 'fill', i % 64); return;
    }
    if (writ.has(i)) { add(lead, tick(i, false), hand.t, 0.44, 'main', i % 64); return; }
    const near = strong(L[(i + 1) % N]), x = (inTurn ? 0.24 + 0.34 * up : FORCE[c === 'q' ? 't' : c]) * (inTurn ? 1 : (near ? 1.22 : 1) * [0, 0.86, 1, 1.05, 1.18][v]);
    if (c === 'q') { add(lead, tick(i, true), hand.t, x, role, i % 64, i * u); add(lead, (i + 0.5) * u, hand.k, x * 1.1, 'roll', (i + 32) % 64); return; }
    if (!inTurn && sec > 0.235 && near && L[i - 1] && !strong(L[i - 1]) && mix(id, at.ph, i, 21) < 0.6) { add(lead, i * u, hand.t, x, role, i % 64); add(lead, (i + 0.5) * u, hand.k, x * 1.15, role, (i + 32) % 64); return; }
    if (!inTurn && sec > 0.235 && strong(L[(i + 2) % N]) && !near && L[(i + 1) % N] !== '.' && mix(id, at.ph, i + 1, 21) < 0.6) return;
    add(lead, tick(i, true), c === 'k' ? hand.k : hand.t, x, role, i % 64, i * u);
  });

  if (plan?.roll && instById(lead).strokes.includes('t')) roll(lead, plan.roll, 0.15, 0.3 + 0.28 * plan.force); else if (plan?.roll) roll(lead, plan.roll, 0.2, 0.5);
  /** The roll on a long tone: both hands as fast as they go evenly, growing to the next stroke. */
  function roll(inst: InstId, z: { a: number; e: number }, x0: number, x1: number) { const can = instById(inst).strokes, two = can.includes('t') ? (inst === 'riqq' || inst === 'tar' ? 'jj' : can.includes('k') ? 'tk' : 'tt') : can.includes('K') ? 'KK' : can.includes('T') ? 'TT' : ''; if (!two) return; const k = Math.max(1, Math.round(sec / 0.072)), st = u / k, n = Math.round((z.e - z.a) / st); for (let i = 0; i < n; i++) { const q = i / Math.max(1, n - 1), o = z.a + i * st; add(inst, o, two[i % 2], (x0 + (x1 - x0) * q ** 1.4) * (i % (k * ub) === 0 ? 1.18 : 1), 'trem', i % 64, o); } }
  // whoever plays with him has a part of his own, written or grown out of the rhythm, and keeps out of his way
  /** The others come in with the force of the piece and go out with it; whoever has a written part in this rhythm belongs to it and stays. */
  function comes(inst: InstId): boolean { if (!plan || r.parts?.[inst]) return true; const need = { daff: 0.26, bendir: 0.26, dohola: 0.3, tabl: 0.4, naqqarat: 0.3, shaker: 0.5, claps: 0.56, sagat: 0.5, krakeb: 0.5, taarija: 0.4, guellal: 0.4 }[inst as string] ?? 0; return plan.force + (plan.opens ? 0.12 : 0) >= need; }
  for (const inst of kitOf(r, kit)) {
    if (inst === lead || !comes(inst)) continue; const own = r.parts?.[inst] ? bones(r, inst, N) : null, P = own && !(H?.join) ? own : S2, G: Frame = { ...F, S: P.map((c) => (strong(c) ? c : '.')) };
    if (part === 'intro' && inst !== 'riqq' && inst !== 'tar') G.S = G.S.map((c, i) => (i < from ? '.' : c));
    if (plan && H && ['riqq', 'tar', 'daff', 'bendir'].includes(inst)) { const B: Beside = (inst === 'riqq' || inst === 'tar' ? riqOf : daffOf)(plan, { N, ub, sec, u, S: own || S, H, id: idOf(inst) ^ id }); play(inst, B.hits); if (B.shake) roll(inst, { a: B.shake[0] * u, e: B.shake[1] * u }, 0.1, 0.2 + 0.3 * plan.force); }
    else if (inst === 'riqq' || inst === 'tar') play(inst, jingles(G, false)); else if (inst === 'dohola') play(inst, under(G)); else if (inst === 'daff' || inst === 'bendir') play(inst, frame(G)); else if (inst === 'tabl') play(inst, great(G, !!own)); else if (inst === 'sagat' || inst === 'krakeb') play(inst, metal(G, own || S.map((c) => (c === 'D' ? 'o' : strong(c) ? 'x' : '.'))));
    else if (inst === 'claps') play(inst, hands(G, own || S.map((c) => (c === 'T' ? 'X' : '.')))); else if (inst === 'shaker') play(inst, gourd(G)); else if (inst === 'darbuka') play(inst, invent(G.S, ub, v, idOf((turnOver ? 'b' : 'a') + inst) ^ id).flatMap((c, i): Hit[] => (c === '.' ? [] : [{ i, s: c, v: (FORCE[c] ?? 0.5) * (strong(c) ? 0.78 : 0.9) * (i >= from ? 0.9 + 0.3 * rise(i) : 1), main: strong(c) }]))); else play(inst, chatter(G));
  }
  if (stops) for (const inst of kitOf(r, kit)) if (inst !== lead && instById(inst).strokes.includes('D') && !out.some((b) => b.inst === inst && Math.abs(b.o - stopAt * u) < 1)) add(inst, stopAt * u, 'D', 0.7, 'main', 62);
  if (part === 'end') for (const inst of kitOf(r, kit)) close(inst, C); // the ending falls on the first beat after its cycle
  if (at.end !== undefined) { const e = at.end; for (let i = out.length - 1; i >= 0; i--) if (out[i].o > e - 1 || (!out[i].main && out[i].o > e - 1.5 * u)) out.splice(i, 1); for (const inst of kitOf(r, kit)) close(inst, e); } // the last note is struck together, and then it is quiet
  function close(inst: InstId, e: number) { if (instById(inst).strokes.includes('D')) add(inst, e, 'D', inst === lead ? 1 : 0.8, 'main', 60); else if (inst === 'sagat') add(inst, e, 'o', 0.7, 'main', 60); }
  { const M = new Set(out.filter((b) => Math.abs(b.o - b.p!) < 1e-6).map((b) => Math.round(b.p!))); for (const b of out) if (b.role !== 'grace' && M.has(Math.round(b.p!))) b.o = b.p!; } // where one of them plays straight nobody swings
  for (let i = out.length - 1; i >= 0; i--) { const b = out[i]; if (b.o < 0 || (b.o > C - 1e-6 && b.o !== at.end && part !== 'end')) out.splice(i, 1); }
  return hands_(v);
  /** Set in time, and given to hands: no stroke is the copy of the one before it, and the section leans a little, together. */
  function hands_(full: number): Blow[] {
    const how = { C, beat: r.beat, slot: r.slot, lead, v: full, round: at.end === undefined && part !== 'end' }, own = 60 / toQuarterBpm(r, r.tempo[2]) / TPQ, usual = opt.spt < own ? carried(inTime(out.map((b) => ({ ...b })), { ...how, spt: own })) / own : 0, L = inTime(out, { ...how, spt: opt.spt }) as (Blow & { k: number })[], taken = new Map<string, number>(), T = [...new Set(L.filter((b) => b.role !== 'grace' && b.role !== 'roll' && b.role !== 'trem').map((b) => b.o))].sort((a, b) => a - b);
    /** with a melody: as strong as the place of the piece asks, growing where it grows, and lighter between the strokes while it runs */ const weight = (b: Blow) => (plan ? (0.83 + 0.27 * plan.force) * (1 + 0.1 * plan.swell * ((2 * b.o) / C - 1)) * (b.main ? 1 : 1 - 0.2 * plan.busy) * (plan.opens && b.o < 1e-6 ? 1.06 : 1) : 1), room = (o: number) => { let g = Infinity; for (const x of T) if (Math.abs(x - o) > 0.5) g = Math.min(g, Math.abs(x - o)); return (g === Infinity ? C : g) * opt.spt; }, calm = dress ? 1 : 0.6, soft = usual ? ease(carried(L) / opt.spt, usual) : 1;
    for (const b of L) {
      const h = idOf(b.inst) ^ id, x = at.n * 64 + b.k, z = mix(h, x, 1) * 2 - 1, hard = b.v >= 0.5, n = takesOf(b.inst + '.' + b.s, hard), key = b.inst + b.s + hard, bar = at.n * 32 + (b.p! / C) * 32, k = lean(room(b.o)) * calm; let way = Math.floor(mix(h, x, 2) * n) % n; if (n > 1 && taken.get(key) === way) way = (way + 1) % n; taken.set(key, way);
      b.v = Math.max(0.02, Math.min(1.12, b.v * (1 + z * (b.main ? 0.07 : 0.2)) * weight(b))) * soft * (kit?.[b.inst]?.vol ?? 1); b.way = hard ? way : 16 + way; b.rate = 1 + 0.006 * (mix(h, x, 3) * 2 - 1);
      b.dt = b.role === 'grace' || b.role === 'roll' || b.role === 'trem' ? 0 : k * ((b.inst === lead ? 0 : LATE[b.inst] || 0) + sway(id, bar) * (b.p! < 1e-6 ? 0.002 : 0.005) + (mix(h, x, 4) * 2 - 1) * (b.main ? 0.0015 : 0.005));
    }
    return L.map(({ k, ...b }) => (void k, b)).sort((a, b) => a.o - b.o || (a.s === 'D' ? -1 : 1));
  }
}
/** How unevenly the light pairs are played; a half is even. */
const LILT: Record<string, number> = { maqsum: 0.52, baladi: 0.53, masmudi_saghir: 0.52, saidi: 0.54, wahda: 0.52, wahda_kabira: 0.52, sunbati: 0.52, masmudi_kabir: 0.52, mukhammas_arabi: 0.52, chiftetelli: 0.52, ayyub: 0.53, fallahi: 0.52, khaliji: 0.54, nawari: 0.52, chobi: 0.52, bambi: 0.52, sudasi: 0.52, zaffa: 0.52, samai_thaqil: 0.52, nawakht: 0.52, dz_rai: 0.52 };
/** Where the fill of a cycle begins, in ticks: until then a fill that is asked for can still be played in the same cycle. */
export function fillAt(r: Iqa, v: Var): number { const C = cycleTicks(r), wide = widthOf(r.id), u0 = Math.min(12, r.slot / wide) * wide, w = TABLA[baseId(r.id)]?.[v - 1][0].length, n = Math.round(C / u0), N = w && (n % w || n < w) ? w : n; return (turnFrom(N, C / N, r, v, true) * C) / N; }
/** Every sound that may be asked for: they are made before they are needed. all: the player may ask for any variation, for a stop and for an ending. */
export function soundsOf(r: Iqa, opt: RenderOpt & { dress?: Dress; spt: number; all?: boolean; /** the cycles of a piece, and how many */ places?: (n: number) => Place; count?: number }): [InstId, string, number][] {
  const seen = new Map<string, [InstId, string, number]>(), look = (at: Place, o = opt) => { for (const b of blowsOf(r, at, o)) { const k = b.inst + b.s + b.way; if (!seen.has(k)) seen.set(k, [b.inst, b.s, b.way]); } }, one = fixed(opt.dress); if (opt.places) for (let n = 0; n < (opt.count ?? 0); n++) look(opt.places(n)); else for (let n = 0; n < (one ? 2 : 4) * phraseOf(r) && n < 24; n++) look(placeOf(r, n));
  if (opt.all && opt.dress) for (const part of ['go', 'fill', 'break', 'intro', 'end'] as const) for (const v of [1, 2, 3, 4] as const) for (let n = 0; n < 3; n++) look({ ...placeOf(r, n), v, part }); return [...seen.values()];
}

/** Where the cycles stand that go with a piece. A phrase of the melody is a phrase of the drummer: he turns when it ends. Where the phrases are long he turns as he does alone. start: the tick at which the rhythm began.
    closes: the piece comes to its end, and is not played round again. */
export function placesFor(r: Iqa, perf: Performance, phr: { from: number }[], start = 0, closes = false): (n: number) => Place {
  const C = cycleTicks(r), own = phraseOf(r), least = C >= 8 * TPQ ? 1 : 2, heads = new Set(phr.map((f) => f.from)), begins = new Set<number>(); perf.order.forEach((mi, i) => { if (heads.has(mi) || (i && mi !== perf.order[i - 1] + 1)) begins.add(Math.round(perf.barTicks[i])); });
  const count = Math.max(1, Math.ceil((perf.totalTicks - start) / C - 1e-6)), out: Place[] = []; let a = 0, ph = 0; const E = perf.events, last = closes && E.length ? E[E.length - 1].tick : Infinity;
  for (let c = 1; c <= count; c++) { const t = Math.round(start + c * C), end = c === count, head = begins.has(t) && c - a >= least; if (!end && !head && c - a < own) continue; if (!end && !head && [1, 2].some((k) => begins.has(t + k * C)) && c - a < 2 * own) continue; /* a phrase that ends a little later is waited for */ for (let n = a; n < c; n++) out.push({ n, pos: n - a, len: c - a, ph }); a = c; ph++; }
  for (const p of out) { const o = last - (start + p.n * C); if (o < C - 1e-6) p.end = o >= -1e-6 ? Math.max(0, o) : -1; } return (n) => out[n] || placeOf(r, n);
}

const plans = (r: Iqa, perf: Performance, mel: Melos, start: number, dress?: Dress): Plan[] => { const C = cycleTicks(r); return plansOf(mel, { C, beat: r.beat === 72 ? 72 : r.beat === 24 ? (C % 48 ? 24 : 48) : 48, strokes: hitsOf(r).filter((h) => h.inst === r.lead && strong(h.s)).map((h) => h.o), start, total: perf.totalTicks, rich: dress === 2, fixed: fixed(dress) }); };
/** The course of the accompaniment through a piece, for the eye: how strong it is from cycle to cycle, and in each phrase whether he closes it, plays the figure of the melody with it, or rolls on its long tone. */
export interface Course { total: number; line: { t: number; f: number }[]; P: { t0: number; t1: number; bar: number; role: PhraseRole; opens: boolean; closes: boolean; joins: boolean; rolls: boolean }[] }
export function courseOf(r: Iqa, perf: Performance, mel: Melos, dress?: Dress): Course { const C = cycleTicks(r), L = plans(r, perf, mel, 0, dress); return { total: perf.totalTicks, line: L.map((p, n) => ({ t: Math.min(perf.totalTicks, (n + 0.5) * C), f: p.force })), P: mel.phrases.map((f, k) => { const own = L.filter((p) => p.phrase === k); return { t0: f.t0, t1: f.next, bar: f.from, role: f.role, opens: f.opens, closes: own.some((p) => p.room.some((q) => q.rest)), joins: own.some((p) => p.join !== undefined), rolls: own.some((p) => !!p.roll) }; }) }; }

/** Where the cycles stand that go with a melody: each with what the melody does in it. closes: the piece comes to its end, and is not played round again. */
export function placesWith(r: Iqa, perf: Performance, mel: Melos, o: { start?: number; closes?: boolean; dress?: Dress } = {}): (n: number) => Place {
  const C = cycleTicks(r), start = o.start || 0, L = plans(r, perf, mel, start, o.dress), E = perf.events, last = o.closes && E.length ? E[E.length - 1].tick : Infinity;
  const out = L.map((plan, n): Place => { let a = n, b = n; while (a > 0 && L[a - 1].phrase === plan.phrase) a--; while (b + 1 < L.length && L[b + 1].phrase === plan.phrase) b++; const p: Place = { n, pos: n - a, len: b - a + 1, ph: plan.phrase, plan }, t = last - (start + n * C); if (t < C - 1e-6) p.end = t >= -1e-6 ? Math.max(0, t) : -1; return p; });
  return (n) => out[n] || placeOf(r, n);
}

/** Renders whole cycles to one channel. The track for a locked screen, and the tests, are made with it. exact: the written strokes at their very moments. */
export function renderRhythm(r: Iqa, bpm: number, cycles: number, fs: number, opt: RenderOpt & { dress?: Dress; exact?: boolean; tail?: boolean; vol?: number; places?: (n: number) => Place; /** when a tick of the track is heard, in seconds, where the tempo is not even; and how long the track is */ when?: (k: number) => number; sec?: number } = {}): Float32Array {
  const spt = 60 / toQuarterBpm(r, bpm) / TPQ, C = cycleTicks(r), total = Math.round((opt.sec ?? C * cycles * spt) * fs), y = new Float32Array(total + (opt.tail ? fs : 0)), cache = new Map<string, Float32Array | null>(), dress = opt.exact ? 0 : opt.dress;
  for (let c = 0; c < cycles; c++) for (const b of blowsOf(r, (opt.places || ((n) => placeOf(r, n)))(c), { kit: opt.kit, dress, spt })) {
    const way = opt.exact ? 0 : b.way, key = b.inst + b.s + way; if (!cache.has(key)) cache.set(key, renderStroke(b.inst, b.s, fs, way)); const s = cache.get(key); if (!s) continue;
    lay(y, s, Math.max(0, Math.round((opt.when ? opt.when(c * C + b.o) : (c * C + b.o) * spt) * fs + (opt.exact ? 0 : b.dt * fs))), b.v * instById(b.inst).gain, opt.exact ? { rate: 1 } : b, spt, fs, !opt.tail);
  }
  const vol = opt.vol ?? 0.6; for (let i = 0; i < y.length; i++) y[i] = soft(y[i] * LOUD) * vol;
  return y;
}
/** So much louder the strokes enter the curve that all drums share: then only several strong ones together reach the bend of it. And so much louder they leave it, to stand beside the oud. */
export const LOUD = 1.5, BESIDE = 1.25;
