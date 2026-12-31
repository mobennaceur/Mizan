/* The accompanist. He knows the melody (melos.ts) and plays the rhythm to it: he keeps the strokes that give the rhythm its name, and what he adds between them he chooses by what the melody does at that very place.
   While it runs he leaves it room; where it holds a tone or falls silent he answers, now and then with its own figure; where it leans off the beat he leans with it; where a phrase comes to rest he closes it with the melody's own strokes, lets the last note
   breathe, and leads into the next. A phrase that comes back is not played as it was the first time. He grows with the force of the phrases, and the others come in and go out with them.
   For every cycle of a piece a plan is made here, once, from the notes; how its strokes sound is the matter of drummer.ts. Pure: the live sound, the prepared track and the tests are the same. */
import type { Melos, Phrase, Role } from './melos.ts';
import type { Var } from './takht.ts';
import { TURNS, strong } from './takht.ts';

/** What the melody does in one cycle, and what is made of it. All places are ticks from the beginning of the cycle. */
export interface Plan {
  /** how much force is in this place of the piece, 0 to 1, and whether it grows (1) or sinks (-1) through the cycle */ force: number; swell: number; v: Var;
  /** the notes that begin here: place, length, weight, height against the phrase (-1 to 1), and whether it stands on the resting tone */ on: { o: number; d: number; w: number; h: number; home: boolean }[];
  /** where the melody holds a tone or is silent long enough for an answer. rest: it is the end of a phrase */ room: { a: number; e: number; rest: boolean }[];
  /** the last note of a phrase begins here */ goal?: number; /** he plays the melody's own figure from here to the goal */ join?: number; /** the roll on a long tone */ roll?: { a: number; e: number };
  /** the melody leans here, off the strokes of the rhythm */ lean: number[]; /** more notes in a beat than usual: 0 to 1 */ busy: number;
  phrase: number; role: Role; turn: number; /** first cycle of a phrase, of a part, last of a phrase */ first: boolean; opens: boolean; last: boolean; /** which cycle of its phrase, counted from nought */ pos: number; /** the same for the same phrase whenever it comes: what he draws his figures from */ seed: number;
  /** the figure of the melody that is answered with, as places from its beginning, in ticks, and its length */ echo?: { at: number[]; heavy: boolean[]; len: number };
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const hash = (...k: number[]): number => { let h = 0x811c9dc5; for (const x of k) { h = Math.imul(h ^ (Math.round(x) | 0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; } h = Math.imul(h ^ (h >>> 13), 0x297a2d39); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const word = (s: string): number => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) | 0; return h; };

export interface CompanyOpt { /** ticks of the cycle, of its beat, and where its written strokes stand */ C: number; beat: number; strokes: number[]; start?: number; /** the tick after which nothing is planned */ total: number; /** richly, from the beginning */ rich?: boolean; /** this fullness and no other */ fixed?: Var | 0 }
/** One plan for every cycle of the piece. */
export function plansOf(m: Melos, o: CompanyOpt): Plan[] {
  const { C, beat, strokes, start = 0, total } = o, N = m.notes, P = m.phrases, count = Math.max(1, Math.ceil((total - start) / C - 1e-6)), out: Plan[] = [], half = beat / 2, near = (t: number) => { const q = (((t - start) % C) + C) % C; return strokes.some((s) => Math.min(Math.abs(s - q), C - Math.abs(s - q)) < 4); };
  let i0 = 0, answered = -9, rolled = -9; if (!N.length) return out;
  const phraseAt = (t: number): number => { let k = 0; while (k + 1 < P.length && P[k + 1].t0 <= t + 1e-6) k++; return k; };
  for (let c = 0; c < count; c++) {
    const a = start + c * C, e = a + C; while (i0 < N.length && N[i0].t < a - 1e-6) i0++; const L: typeof N = []; for (let i = i0; i < N.length && N[i].t < e - 1e-6; i++) L.push(N[i]);
    // the cycle belongs to the phrase that fills most of it
    const share = new Map<number, number>(); P.forEach((f, k) => { const s = Math.min(e, f.next) - Math.max(a, f.t0); if (s > 1e-6) share.set(k, s); }); const k = [...share].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0]?.[0] ?? phraseAt(a), f = P[k], g = P[k + 1], prev = P[k - 1], first = f.t0 >= a - half - 1e-6 && f.t0 < e - half, last = !g || g.t0 <= e + half + 1e-6;
    const mid = (f.lo + f.hi) / 2, span = Math.max(300, f.hi - f.lo) / 2, x = clamp((a + C / 2 - f.t0) / Math.max(C, f.next - f.t0), 0, 1);
    // force goes over from one phrase into the next, and does not jump but where a part begins
    const f0 = prev && !f.opens ? 0.5 * (prev.force + f.force) : f.force, f1 = g && !g.opens ? 0.5 * (g.force + f.force) : f.force, bow = f.shape === 'up' || f.role === 'climb' ? 0.06 * (2 * x - 1) : f.shape === 'down' || f.role === 'close' ? -0.05 * (2 * x - 1) : 0.05 * Math.sin(Math.PI * x), force = clamp((x < 0.5 ? f0 + (f.force - f0) * 2 * x : f.force + (f1 - f.force) * (2 * x - 1)) + bow + (o.rich ? 0.22 : 0), 0.05, 1);
    const inside = N.slice(Math.max(0, i0 - 1), i0).filter((q) => q.t + q.d > a), many = L.length / (C / beat), usual = Math.max(1.6, m.dens), busy = clamp((many - 0.75 * usual) / Math.max(1, 0.9 * usual), 0, 1);
    // the places where it holds or is silent: at least a beat from one note to the next
    const room: Plan['room'] = []; for (const q of [...inside, ...L]) { const i = N.indexOf(q), to = Math.min(N[i + 1]?.t ?? total, e), from = Math.max(a, q.t + (q.lean === 'goal' && q.d <= 1.05 * beat ? 0.25 * beat : Math.min(half, 0.5 * q.d))); if ((N[i + 1]?.t ?? total) - q.t >= 0.98 * beat + (q.lean === 'goal' ? 0 : half) && to - from >= half - 1) room.push({ a: from - a, e: to - a, rest: q.lean === 'goal' }); }
    if (!inside.length && L.length && L[0].t - a >= beat - 1) room.unshift({ a: 0, e: L[0].t - a, rest: true }); if (!L.length && !inside.length) room.push({ a: 0, e: C, rest: true });
    const goal = [...L].reverse().find((q) => q.lean === 'goal'), on = L.map((q) => ({ o: q.t - a, d: q.d, w: q.w, h: clamp((q.c - mid) / span, -1, 1), home: P[q.ph].end === 'home' && q.lean === 'goal' })), lean = L.filter((q) => q.w >= 0.5 && q.lean !== 'goal' && !near(q.t) && q.d >= 0.7 * half).map((q) => q.t - a);
    const base: Var = force < 0.3 ? 1 : force < 0.52 ? 2 : force < 0.78 ? 3 : 4; let v = base; if (busy > 0.75 && v > 1) v = (v - 1) as Var; if (many < 0.8 && v < 4 && force > 0.35) v = (v + 1) as Var; if (k === 0 && P.length > 3 && !o.rich) v = Math.min(v, 2) as Var;
    // he does not answer every held tone: at the end of a phrase always, inside one only now and then
    const keep = room.filter((r) => { if (r.rest) return true; if (c - answered < 2 || force < 0.28) return false; answered = c; return true; }); if (keep.some((r) => r.rest)) answered = c;
    const plan: Plan = { force, swell: clamp((f1 - f0) * 3 + (f.shape === 'up' ? 0.3 : f.shape === 'down' ? -0.3 : 0), -1, 1), v: o.fixed || v, on, room: keep, lean, busy, phrase: k, role: f.role, turn: f.turn, first, opens: first && f.opens, last, pos: Math.max(0, Math.round((a - f.t0) / C)), seed: word(f.theme) };
    if (goal) {
      const t = goal.t - a, i = N.indexOf(goal), q = P[goal.ph]; plan.goal = t; // the end of a part, an answer, the last phrase and what is heard again are closed with the melody's own strokes
      const back = N.slice(Math.max(q.a, i - 9), i + 1).filter((z) => goal.t - z.t <= Math.min(2 * beat, C) + 1e-6 && z.t >= a - 1e-6); /* an even run is no figure */ const gapsOf = new Set(back.slice(1).map((z, y) => Math.round((z.t - back[y].t) / 6))); if (back.length > 2 && back.length < 8 && gapsOf.size > 1 && (q.ends || q.role === 'close' || q.role === 'answer' || q.role === 'peak' || (q.turn % 2 === 1 && q.end === 'home'))) plan.join = back[0].t - a;
      const next = N[i + 1]?.t ?? total, long = next - goal.t; /* a roll is something rare: at the end of a part, at the height, or when a phrase comes again */ if (long >= 2.9 * beat && force > 0.3 && c - rolled > 5 && (q.ends || q.role === 'peak' || q.role === 'close' || q.turn > 0)) { plan.roll = { a: Math.max(0, t + beat), e: Math.min(C, next - a) }; rolled = c; }
    } else { const h = inside[0] || L[L.length - 1]; if (h) { const i = N.indexOf(h), next = N[i + 1]?.t ?? total; if (next - h.t >= 3.9 * beat && force > 0.3) { const s = Math.max(0, h.t + beat - a), z = Math.min(C, next - a); if (z - s >= beat && (c - rolled > 5 || rolled === c - 1)) { plan.roll = { a: s, e: z }; rolled = c; } } } }
    if (keep.length) { // the figure that he answers with: what the melody has just said, or how the phrase began
      const r = keep[keep.length - 1], end = a + r.a, want = Math.min(2 * beat, r.e - r.a), src = N.filter((z) => z.t < end - 1e-6 && z.t >= end - 4 * beat), take = (from: number) => src.filter((z) => z.t >= from - 1e-6 && z.t < from + want - 1e-6), G = [goal ? goal.t - want : end - want, goal ? goal.t - 2 * want : end - 2 * want, f.t0].map(take).find((z) => z.length > 1 && z.length <= want / 11); if (G) { const t0 = Math.floor(G[0].t / beat + 1e-6) * beat; plan.echo = { at: G.map((z) => z.t - t0), heavy: G.map((z) => z.w >= 0.42), len: want }; } }
    out.push(plan);
  }
  return out;
}

/* ---------- the hand between the strokes ---------- */
export interface Grid { /** parts of the cycle, parts of a beat, seconds and ticks of a part */ N: number; ub: number; sec: number; u: number; /** the written strokes, one letter on each part */ S: string[]; /** the hands that are written for this very rhythm, by their fullness */ own: string[][]; v: Var; /** which cycle, and which rhythm */ n: number; id: number; /** light strokes in a second that the ear still follows */ most: number }
/** What the first drum plays in one cycle. from: the part where what leads to the next phrase begins; hold: the parts where the section plays the figure of the melody with him; soft: how much lighter the light strokes are. */
export interface Hand { L: string[]; from: number; join: [number, number] | null; answers: [number, number][]; quiet: boolean[] }
const FULL = [0.1, 0.36, 0.56, 0.78];
/** The figures that every drummer has for so many free parts between two strokes, written towards the stroke they lead to. odd: the first of them is struck by the second hand. */
const HAVE: Record<number, string[]> = { 1: ['.', 'x'], 2: ['..', '.x', 'xx'], 3: ['...', '..x', '.xx', 'xxx', '.x.'], 4: ['....', '..xx', 'x.xx', '.xxx'], 5: ['.....', '...xx', '.x.xx', '.xxxx', 'xxxxx', '.x...'], 6: ['......', '....xx', '..xxxx', 'x...xx', 'xx..xx'], 7: ['.......', '.....xx', '...x.xx', '...xxxx', '.x...xx', '.x.x.xx', '.xx..xx', '.xxxxxx', '.x.xxxx'] };
const kept = new Map<string, string[]>();
function figures(g: number, odd: boolean): string[] {
  const key = g + (odd ? 'o' : 'e'); let L = kept.get(key); if (L) return L; if (HAVE[g]) L = HAVE[g]; else { const out = new Set<string>(); /* a long gap: the end of it as in a short one, and before it air, a light stroke on every beat, or pairs */ for (const w of HAVE[7]) for (const h of ['.'.repeat(g - 7), Array.from({ length: g - 7 }, (_, z) => ((g - 7 - z) % 4 === 0 ? 'x' : '.')).join(''), Array.from({ length: g - 7 }, (_, z) => ((g - 7 - z) % 4 === 0 || (g - 7 - z) % 4 === 1 ? 'x' : '.')).join('')]) out.add(h + w); L = [...out]; }
  // the second hand does not strike alone in the middle of nothing
  L = L.filter((w) => [...w].every((c, z) => c === '.' || (z % 2 === 0) !== odd || z === g - 1 || w[z + 1] === 'x' || w[z - 1] === 'x')); kept.set(key, L); return L;
}
export function handOf(p: Plan, G: Grid): Hand {
  const { N, ub, u, S, own, v, id } = G, L = S.map((c) => (strong(c) ? c : '.')), slot = (t: number) => Math.round(t / u), act = Array(N).fill(0), air = Array(N).fill(0), quiet: boolean[] = Array(N).fill(false), answers: [number, number][] = []; let from = N, join: Hand['join'] = null;
  for (const q of p.on) { const i = slot(q.o); if (i < N && Math.abs(i * u - q.o) < 0.4 * u) act[i] = Math.max(act[i], 0.4 + 0.6 * q.w); } /* how long the melody has not struck: a tone that rings leaves room little by little */ { const at = p.on.map((q) => q.o); for (let i = 0; i < N; i++) { const t = i * u, was = Math.max(-1e9, ...at.filter((x) => x <= t + 1)); air[i] = act[i] ? 0 : was < -1e8 ? 0.7 : clamp(((t - was) / u - 1) / 3, 0, 1); } } for (const r of p.room) for (let i = Math.ceil(r.a / u - 1e-6); i < Math.min(N, r.e / u); i++) air[i] = Math.max(air[i], act[i] ? 0 : 0.85);
  const M = S.map((c, i) => (strong(c) ? i : -1)).filter((i) => i >= 0), /* in a phrase he says one thing, another, the first again, and then what leads on */ bar = [0, 1, 0, 2][p.pos % 4] + (p.last && p.pos % 4 !== 3 ? 3 : 0), seed = (k: number) => hash(p.seed, id, p.turn, k, bar); if (!M.length) return { L, from, join, answers, quiet };
  /* between two written strokes: the ways that this rhythm is known to fill the gap in, and the few that every drummer has, are weighed against what the melody does there, and the best one is played */
  const gaps = M.map((a, j) => { const b = j + 1 < M.length ? M[j + 1] : N + M[0]; return { a, b, g: b - a - 1 }; }).filter((q) => q.g > 0), much = [0.72, 1.12, 0.86, 1.2][p.pos % 4], wish = gaps.map((q, j) => { let s = 0, c = 0; for (let i = q.a + 1; i < q.b; i++) { s += air[i % N]; c += act[i % N]; } return q.g * FULL[v - 1] * much * (0.8 + 0.5 * hash(p.seed, id, p.turn, 40 + j, bar)) * (1 - 0.55 * p.busy * Math.min(1, (2 * c) / q.g) - 0.2 * Math.min(1, (2 * c) / q.g) + 0.7 * (s / q.g)); }), sum = wish.reduce((x, y) => x + y, 0), cap = sum > G.most ? G.most / sum : 1;
  gaps.forEach(({ a, b, g }, j) => {
    const F = Array.from({ length: g }, (_, z) => (a + 1 + z) % N), ways = new Map<string, number>(), put = (w: string, x: number) => { if (x > (ways.get(w) ?? -9)) ways.set(w, x); }; for (const w of figures(g, (a + 1) % 2 === 1)) put(w, 0); G.own.forEach((L4, l) => L4.forEach((h) => put(F.map((i) => ('tkqK'.includes(h[i]) ? 'x' : '.')).join(''), 0.5 - 0.17 * Math.abs(l + 1 - v)))); put('.'.repeat(g), v === 1 ? 0.3 : 0.1);
    let best = '', top = -1e9; for (const [w, known] of ways) {
      let c = 0, s = known; for (let z = 0; z < g; z++) { const i = F[z]; if (w[z] === '.') { s -= 0.05 * air[i]; continue; } c++; /* no light stroke on top of a running note, one with it where it leans, and more where it is still */ s += act[i] ? -0.1 - 0.4 * p.busy + (act[i] > 0.8 ? 0.15 : 0) : 0.32 * air[i]; }
      s -= 0.42 * Math.abs(c - wish[j] * cap); if (b >= N && w.endsWith('xx')) s += p.pos % 2 ? 0.16 : 0.04; s += [0.25, 0.5, 0.6, 0.65][v - 1] * hash(p.seed, id, p.turn, a, word(w), bar); if (s > top) { top = s; best = w; } }
    for (let z = 0; z < g; z++) if (best[z] === 'x') L[F[z]] = F[z] % 2 ? 'k' : 't';
  });
  // colour: at some fullness a light stroke becomes a firm one of the other hand, a tak a stopped one, a pair a quick one
  if (v >= 3) { const E = L.map((c, i) => (c === 't' && i % ub === ub / 2 && !act[i] ? i : -1)).filter((i) => i >= 0); if (E.length && seed(3) < 0.55) L[E[Math.floor(seed(4) * E.length) % E.length]] = 'K'; const T = M.filter((i) => S[i] === 'T' && i); if (T.length > 1 && seed(5) < (v === 4 ? 0.75 : 0.4)) L[T[Math.floor(seed(6) * T.length) % T.length]] = v === 4 && seed(7) < 0.5 ? 'F' : 'S'; }
  if (v === 4 && G.sec > 0.072) { const Q = L.map((c, i) => (c === 't' && L[(i + 1) % N] === 'k' ? i : -1)).filter((i) => i >= 0); if (Q.length && seed(8) < 0.7) L[Q[Math.floor(seed(9) * Q.length) % Q.length]] = 'q'; }
  // where the melody leans off the strokes of the rhythm he leans with it
  for (const t of p.lean) { const i = slot(t); if (i < N && !strong(L[i]) && p.force > 0.34) L[i] = p.force > 0.6 ? 'T' : 'K'; }
  /* the melody's own figure, up to the note on which it rests */
  if (p.join !== undefined && p.goal !== undefined) {
    const a = slot(p.join), e = Math.min(N - 1, slot(p.goal)); if (e > a) { const deep = Math.min(...p.on.filter((q) => slot(q.o) >= a && slot(q.o) <= e).map((q) => q.h)); for (let i = a; i <= e; i++) L[i] = '.'; for (const q of p.on) { const i = slot(q.o); if (i < a || i > e) continue; L[i] = i === e ? (q.home || i % ub === 0 ? 'D' : 'T') : q.w >= 0.42 || i % ub === 0 ? (q.h <= deep + 0.15 && i % ub === 0 ? 'D' : 'T') : i % 2 ? 'k' : 'K'; } /* the written deep strokes are the rhythm: they stay */ for (let i = a; i <= e; i++) if (S[i] === 'D') L[i] = 'D'; join = [a, e]; } }
  else if (p.goal !== undefined && p.force > 0.3) { const i = slot(p.goal); if (i < N && !strong(L[i]) && i % (ub / 2) < 1e-6) L[i] = p.force > 0.5 ? 'T' : 'K'; }
  /* the answer, where the melody holds or is silent: a little air first, then a figure that leads on */
  for (const r of p.room) {
    const a = Math.ceil(r.a / u - 1e-6), e = Math.min(N, Math.floor(r.e / u + 1e-6)), len = e - a; if (len < Math.max(2, ub / 2) || /* the melody's own figure is not talked into */ (join && a >= join[0] && a < join[1])) continue; const big = Math.min(len, r.rest ? (p.force > 0.6 || v >= 3 ? 2 * ub : ub) : ub); let k = Math.min(big, 12); while (k > 1 && !TURNS[k]) k--; if (k < 2) continue; const at = e - k; if (!r.rest && at < a) continue;
    const E = p.echo, said = E && Array.from({ length: k }, (_, i) => { const j = E.at.findIndex((t) => slot(t) === i); return j < 0 ? '.' : E.heavy[j] ? 'T' : i % 2 ? 'k' : 't'; }), rich = said ? said.filter((c) => c !== '.').length : 0, row = TURNS[k], pickRow = v <= 1 || p.force < 0.35 ? row.slice(0, 3) : row, fig = said && rich > 1 && rich <= Math.ceil(0.8 * k) && seed(20 + a) < 0.55 ? said : [...pickRow[Math.floor(seed(30 + a) * pickRow.length) % pickRow.length]];
    if (r.rest && e === N && fig[k - 1] === '.') fig[k - 1] = 'k'; if (r.rest && e === N && k > 3 && fig[k - 2] === '.') fig[k - 2] = 't';
    for (let i = a; i < e; i++) { const c = i >= at ? fig[i - at] : '.', m = S[i]; quiet[i] = i < at; L[i] = m === 'D' ? 'D' : strong(m) ? (strong(c) && c !== 'D' ? c : i < at ? 'T' : r.rest ? (c === '.' ? '.' : 'T') : 'T') : c; } answers.push([at, e]); if (r.rest && e === N) from = Math.min(from, at);
  }
  return { L, from, join, answers, quiet };
}
/* ---------- the riqq and the daff beside him ---------- */
/** A stroke of one who plays beside the first drum: its part of the cycle, its letter, how strong it is, and whether it belongs to the rhythm. */
export interface Side { i: number; s: string; v: number; main?: boolean }
/** What he plays in a cycle, and where he shakes the jingles or lets the fingers run on the skin, in parts of the cycle. */
export interface Beside { hits: Side[]; shake?: [number, number] }
/** The cycle as those beside him see it. S: the strokes they hold on to. H: the hand of the first drum. */
export interface Around { N: number; ub: number; sec: number; u: number; S: string[]; H: Hand; id: number }
/** The manners of a player, from the quietest to the open one: by the force of the place, one less while the melody runs. */
const manner = (p: Plan): 0 | 1 | 2 | 3 => { const m = p.force < 0.34 ? 0 : p.force < 0.6 ? 1 : p.force < 0.8 ? 2 : 3; return (p.busy > 0.7 && m > 0 ? m - 1 : m) as 0 | 1 | 2 | 3; };
/** The figures of the fingers on the jingles for a beat of so many parts, in the four manners. */
const RIQ: Record<number, string[][]> = {
  2: [['x.', 'x.', '..'], ['x.', 'xx', '.x'], ['xx', 'x.', 'xx'], ['xx', 'xx', '.x']], 3: [['x..', 'x.x'], ['x.x', 'xx.', '..x'], ['xxx', 'x.x', 'xx.'], ['xxx', 'xxx', 'x.x']],
  4: [['x...', 'x.x.', '..x.'], ['x.x.', 'x.xx', '..xx', 'xxx.'], ['x.xx', 'xxx.', 'xxxx', '.xxx'], ['xxxx', 'xxxx', 'x.xx', '.xxx']], 6: [['x.....', 'x...x.', '....x.'], ['x.x.x.', 'x...xx', 'x.x...', '..x.x.'], ['x.xxx.', 'x.x.xx', 'xxx.x.', '..xxxx'], ['xxxxxx', 'x.xxxx', 'xxx.xx']],
};
/** The free places of a cycle: how long the melody has been still at each part, and where a note of it begins. */
function still(p: Plan, G: Around): { act: number[]; air: number[] } { const { N, u } = G, act = Array(N).fill(0), air = Array(N).fill(0); for (const q of p.on) { const i = Math.round(q.o / u); if (i < N && Math.abs(i * u - q.o) < 0.4 * u) act[i] = 0.4 + 0.6 * q.w; } for (const r of p.room) for (let i = Math.ceil(r.a / u - 1e-6); i < Math.min(N, r.e / u); i++) air[i] = act[i] ? 0 : 1; return { act, air }; }
/** The last note of a phrase has just been struck, and rings. */
const rings = (p: Plan, G: Around, i: number): boolean => p.goal !== undefined && i * G.u > p.goal + 1 && i * G.u < p.goal + 0.66 * G.ub * G.u;
/** A long rest of the melody, in parts, as far as the point where the first drum begins his answer. */
function rest(p: Plan, G: Around, beats: number): [number, number] | null { for (const r of p.room) { const a = Math.ceil(r.a / G.u - 1e-6), e = Math.min(G.N, Math.floor(r.e / G.u + 1e-6)), to = G.H.answers.find(([x]) => x > a && x < e)?.[0] ?? e; if (r.rest && to - a >= beats * G.ub) return [a, to]; } return null; }

/** The riqq. Quiet, the fingers only touch the jingles; louder, he fills the beat; in the open manner the jingles answer the high strokes. He keeps to one figure for a while and changes it with the phrase, shakes the jingles on a long rest, falls silent while the last note rings, and plays with the melody where the first drum does. */
export function riqOf(p: Plan, G: Around): Beside {
  const { N, ub, S, H, id } = G, m = manner(p), out: Side[] = [], { act, air } = still(p, G), W = RIQ[ub] || RIQ[2], step = RIQ[ub] ? ub : 2, bar = [0, 1, 0, 2][p.pos % 4] + (p.last ? 3 : 0), h = (...k: number[]) => hash(p.seed, id, p.turn, 500, ...k), loud = [0.74, 0.9, 1, 1.1][m], inJoin = (i: number) => !!H.join && i >= H.join[0] && i <= H.join[1];
  const fig: string[] = Array(N).fill('.'); let was = ''; for (let b = 0; b < N; b += step) { let best = '', top = -9; for (const [k, w] of (W[m] || W[1]).entries()) { let s = 0.62 * h(b % (4 * step), k, bar) + (w === was ? 0.16 : 0); for (let z = 0; z < step; z++) if (w[z] === 'x') s += 0.07 * (air[b + z] || 0) - 0.1 * p.busy * (act[b + z] ? 1 : 0); if (s > top) { top = s; best = w; } } was = best; for (let z = 0; z < step && b + z < N; z++) fig[b + z] = best[z]; }
  const free = rest(p, G, 1.4), shake: [number, number] | undefined = free && !p.roll && m >= 1 && h(1, bar) < 0.5 ? free : undefined;
  for (let i = 0; i < N; i++) {
    const c = S[i], open = m === 3 || (m === 2 && h(3, i % (2 * ub)) < 0.45); if (shake && i >= shake[0] && i < shake[1] && c !== 'D') continue;
    if (inJoin(i)) { const q = H.L[i]; if (q !== '.') out.push(strong(q) ? { i, s: q === 'D' ? 'D' : open ? 'J' : 'T', v: (q === 'D' ? 0.58 : 0.68) * loud, main: true } : { i, s: 'j', v: 0.36 * loud }); continue; }
    if (strong(c)) { out.push({ i, s: c === 'D' ? 'D' : c === 'K' ? 'K' : open ? 'J' : 'T', v: (c === 'D' ? (i ? 0.5 : 0.6) : c === 'K' ? 0.42 : open ? 0.72 : 0.6) * (H.quiet[i] ? 0.75 : 1) * loud, main: true }); continue; }
    if (fig[i] !== 'x' || H.quiet[i] || (rings(p, G, i) && !act[i])) continue; const on = i % ub === 0, half = ub % 2 === 0 && i % ub === ub / 2, near = strong(S[(i + 1) % N]); // the jingles speak on the weak half of the beat
    out.push({ i, s: half && m >= 1 ? 'J' : 'j', v: (on ? 0.3 : half ? [0.3, 0.42, 0.46, 0.5][m] : 0.2 + (near ? 0.08 : 0) + 0.03 * m) * loud * (act[i] ? 1 - 0.2 * p.busy : 1) });
  }
  return { hits: out, ...(shake ? { shake } : {}) };
}
/** The frame drum. Quiet, one deep stroke that rings; then all the strokes of the rhythm, laid under the first drum. What it adds stands where he leaves a place: a slap on a weak half, a deep stroke that leads into the next cycle, two fingers before a stroke, a double tak. Not the same in every cycle, and little while the melody runs. */
export function daffOf(p: Plan, G: Around): Beside {
  const { N, ub, S, H, id, sec } = G, m = manner(p), out: Side[] = [], { act, air } = still(p, G), bar = [0, 1, 0, 2][p.pos % 4] + (p.last ? 3 : 0), h = (...k: number[]) => hash(p.seed, id, p.turn, 700, ...k), loud = [0.86, 0.95, 1, 1.08][m], inJoin = (i: number) => !!H.join && i >= H.join[0] && i <= H.join[1], half = Math.max(1, Math.round(ub / 2)); let deep = 0;
  for (let i = 0; i < N; i++) { const q = inJoin(i) ? H.L[i] : S[i]; if (!strong(q)) continue; if (q === 'D') out.push({ i, s: 'D', v: (i ? (m ? 0.5 : 0.34) : 0.66) * loud * (deep++ && !m ? 0.8 : 1), main: true }); else if (m || i % ub === 0 || inJoin(i)) out.push({ i, s: 'T', v: (m ? 0.42 : 0.24) * loud, main: true }); }
  // what it may add, each with its place, and how well it stands there
  const M = S.map((c, i) => (strong(c) ? i : -1)).filter((i) => i >= 0), free = (i: number) => i >= 0 && i < N && !strong(S[i]) && !strong(H.L[i]) && !H.quiet[i] && !rings(p, G, i) && !inJoin(i), want: { at: [number, string, number][]; w: number }[] = [], put = (w: number, ...at: [number, string, number][]) => { if (at.every(([i]) => free(i))) want.push({ at, w: w - at.reduce((s, [i]) => s + (H.L[i] !== '.' ? 0.12 : 0) + (act[i] ? 0.1 + 0.3 * p.busy : 0) - 0.18 * (air[i] || 0), 0) }); };
  M.forEach((a, j) => { const b = j + 1 < M.length ? M[j + 1] : N, g = b - a; if (g >= 2 * half + 1) put(0.36 + 0.5 * h(1, a, bar), [a + half * Math.max(1, Math.round(g / 2 / half)), 'K', 0.34]); if (g > 2 && sec > 0.085) put(0.3 + 0.5 * h(2, a, bar), [b - 2, 'k', 0.22], [b - 1, 'k', 0.28]); if (g > half && S[a] !== 'D') put(0.28 + 0.5 * h(3, a, bar), [a + half, 'T', 0.34]); });
  if (S[0] === 'D') put(0.34 + 0.55 * h(4, bar) + (p.last ? 0.15 : 0), [N - half, 'D', 0.4]); const taken = new Set<number>(); let left = [0, 1, 2, 3][m] + (p.last ? 1 : 0); for (const { at } of want.filter((q) => q.w > 0.42).sort((x, y) => y.w - x.w)) { if (!left) break; if (at.some(([i]) => taken.has(i) || taken.has(i - 1) || taken.has(i + 1))) continue; for (const [i, s, v] of at) { out.push({ i, s, v: v * loud }); taken.add(i); } left--; }
  const long = rest(p, G, 1.9), shake: [number, number] | undefined = long && !p.roll && m >= 1 && h(5, bar) >= 0.62 ? long : undefined; return { hits: (shake ? out.filter((q) => q.main || q.i < shake[0] || q.i >= shake[1]) : out).sort((x, y) => x.i - y.i), ...(shake ? { shake } : {}) };
}
export type { Phrase };
