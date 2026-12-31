/* What the melody does, told from its notes: where it rises and falls, where a phrase begins and ends, what it leans on and what it only passes through, where it rests and breathes, how it gathers and lets go, and what each phrase
   is to the whole: the opening, a theme, its answer, its return, a climb, a way over, the height, the end.
   The division into phrases is that of the path of the melody (sayr.ts), the same for the whole app and for the player's own cuts. All is worked out in the order in which the piece is played, so that a part that comes back is known to come back.
   The rhythm that is proposed (suits.ts) and the hands that accompany (company.ts) go by this. Pure: the same piece gives the same answer. */
import { maqamInfo } from './maqam.ts';
import { type Performance, type Piece, TPQ, barTicksOf, performance } from './score.ts';
import { spansOf } from './sayr.ts';
import { type Verdict, judgePiece, tonesOfPiece } from './verdict.ts';

/** What a note is in its line. goal: the phrase comes to rest on it. stress: the line leans on it. pass: a step on the way between two others. turn: it leaves a tone and comes back to it. same: the tone before it, struck again. */
export type Lean = 'goal' | 'stress' | 'pass' | 'turn' | 'same' | 'plain';
export interface Note { /** ticks from the beginning, in the order of playing */ t: number; d: number; /** silence after it */ gap: number; c: number; /** how much weight it has of its own, whatever the bar line says: 0 to 1 */ w: number; lean: Lean; /** 0 at rest, 1 pulled tight */ tens: number; ph: number; mi: number; ni: number }
export type Shape = 'up' | 'down' | 'arch' | 'dip' | 'round' | 'level';
/** open: the piece begins. theme: said for the first time. again, vary: a phrase that was heard before, unchanged or nearly. climb, sink: the phrase before it on other degrees. answer: it takes up the open end of the one before and brings it to rest. bridge: short, and open towards the next part. peak: the height. close: the last. */
export type Role = 'open' | 'theme' | 'again' | 'vary' | 'climb' | 'sink' | 'answer' | 'bridge' | 'peak' | 'close';
export interface Phrase {
  /** its first and last note */ a: number; b: number; /** the bars of the paper it stands on */ from: number; to: number; /** from its first note to the end of its last, and to the first note of the next */ t0: number; t1: number; next: number;
  shape: Shape; lo: number; hi: number; /** where it comes to rest */ end: 'home' | 'high' | 'mid' | 'other'; /** the last note is held, or silence follows */ firm: boolean; /** how long the last note is held, and the silence after it, in ticks */ hold: number; breath: number;
  /** notes in a beat, share of notes that lean over the beat, share of tones struck again */ dens: number; synco: number; same: number;
  /** the letter of its theme, and how often that theme was heard before it */ theme: string; turn: number; like?: { k: number; kind: 'same' | 'near' | 'start' | 'moved'; /** cents up, or down below nought */ by: number };
  role: Role; /** how much of the piece's force is in it: 0 to 1 */ force: number; /** the part of the piece it belongs to, and whether it opens or ends that part */ part: number; opens: boolean; ends: boolean;
}
export interface Melos {
  notes: Note[]; phrases: Phrase[]; /** the phrase that stands highest */ peak: number; total: number; /** ticks of the beat it is counted in */ beat: number; /** for every beat: notes that begin in it, whether it is held or silent, tension */ beats: { n: number; held: number; still: number; tens: number }[];
  /** the character that the notes themselves show, from song (-1) to dance (1), and what it goes by: how much of the time is long tones, the share of leaps, of phrases that come back, of notes that lean over the beat, of breath */ drive: number; air: { long: number; leap: number; turn: number; syn: number; breath: number }; /** notes in a beat, over the whole */ dens: number; verdict: Verdict | null;
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; }, mod = (x: number) => ((x % 1200) + 1200) % 1200;
/** Edit distance between two lines, as a share of the longer one. */
function apart<T>(A: T[], B: T[], same: (a: T, b: T) => boolean): number { const n = A.length, m = B.length; if (!n || !m) return 1; let P = Array.from({ length: m + 1 }, (_, j) => j); for (let i = 1; i <= n; i++) { const Q = [i]; for (let j = 1; j <= m; j++) Q.push(Math.min(P[j] + 1, Q[j - 1] + 1, P[j - 1] + (same(A[i - 1], B[j - 1]) ? 0 : 1))); P = Q; } return P[m] / Math.max(n, m); }

const heard = new WeakMap<Performance, { ends: string; m: Melos }>(), judged = new WeakMap<Piece, { v: Verdict | null }>();
/** What the melody of a performance does. It is worked out once for each, and once more when the player sets the ends of the phrases himself. */
export function melosIn(perf: Performance, ends?: number[] | null): Melos | null {
  const p = perf.of; if (!p || !perf.events.length) return null; const key = ends ? ends.join() : '', c = heard.get(perf); if (c?.ends === key) return c.m; let j = judged.get(p); if (!j) judged.set(p, (j = { v: judgePiece(p) })); const m = melosOf(p, { perf, ends, verdict: j.v }); heard.set(perf, { ends: key, m }); return m;
}
export interface MelosOpt { perf?: Performance; /** the player's own ends of phrases */ ends?: number[] | null; /** the verdict on the maqam, where it is known already */ verdict?: Verdict | null }
export function melosOf(p: Piece, o: MelosOpt = {}): Melos {
  const perf = o.perf ?? performance(p), E = perf.events, n = E.length, total = perf.totalTicks, m0 = p.meter, comp = m0[1] >= 8 && m0[0] % 3 === 0 && m0[0] > 3 && m0[0] !== 9, beat = comp ? 72 : TPQ, v = o.verdict !== undefined ? o.verdict : judgePiece(p);
  const out: Melos = { notes: [], phrases: [], peak: 0, total, beat, beats: [], drive: 0, air: { long: 0, leap: 0, turn: 0, syn: 0, breath: 0 }, dens: 0, verdict: v }; if (!n) return out;
  /* ---- the notes ---- */
  const once = tonesOfPiece(p, 'once'), heads = new Set(spansOf(once, o.ends).map(([a]) => once[a].at!.mi + ':' + once[a].at!.ni)), ioi = E.map((e, i) => Math.max(1, (E[i + 1]?.tick ?? Math.max(total, e.tick + e.dur)) - e.tick)), C = E.map((e) => e.cents), info = maqamInfo(v?.id), home = v ? mod(v.base) : mod(C[n - 1]), gh = v && info ? v.degs.find((d) => d.i === info.ghammaz) : undefined, mid = gh ? mod(home + gh.want) : -1;
  const near = (a: number, b: number) => Math.min(mod(a - b), 1200 - mod(a - b)) < 60, stand = (c: number): 'home' | 'high' | 'mid' | 'other' => (near(c, home) ? (v && c > v.base + 600 ? 'high' : 'home') : mid >= 0 && near(c, mid) ? 'mid' : 'other'), low = Math.min(...C), high = Math.max(...C), range = Math.max(700, high - low);
  const med = ioi.map((_, i) => median(ioi.slice(Math.max(0, i - 12), i + 13)) || TPQ), starts: number[] = []; E.forEach((e, i) => { if (!i || heads.has(e.mi + ':' + e.ni) || (e.mi !== E[i - 1].mi && e.bar !== E[i - 1].bar && ![0, 1].includes(e.mi - E[i - 1].mi)) || (e.mi === E[i - 1].mi && e.bar !== E[i - 1].bar)) starts.push(i); });
  // a jump back that falls into the middle of a phrase cuts off no more than a note or two: they stay with what they lead to
  const S = starts.filter((s, k) => !k || s - starts[k - 1] > 2 || heads.has(E[s].mi + ':' + E[s].ni)), last = new Set(S.slice(1).map((s) => s - 1).concat(n - 1)), phOf: number[] = []; { let k = -1; for (let i = 0; i < n; i++) { if (S[k + 1] === i) k++; phOf.push(k); } }
  E.forEach((e, i) => {
    const a = i ? C[i] - C[i - 1] : 0, b = i < n - 1 ? C[i + 1] - C[i] : 0, sound = Math.min(ioi[i], e.dur + Math.min(e.dur, Math.max(0, ioi[i] - e.dur))), L = clamp((Math.log2(sound / med[i]) + 0.6) / 2.2, 0, 1), first = S.includes(i), end = last.has(i), in1 = i > 0 && !first, in2 = i < n - 1 && !end;
    const top = in1 && in2 ? (a > 0 && b <= 0 ? 1 : a < 0 && b >= 0 ? 0.35 : 0) : 0.3, leap = clamp((Math.abs(a) - 200) / 500, 0, 1), st = stand(C[i]), firm = st === 'home' ? 1 : st === 'high' ? 0.85 : st === 'mid' ? 0.7 : 0.2; let w = 0.5 * L + 0.17 * top + 0.12 * leap + 0.12 * firm + (end ? 0.2 : first ? 0.08 : 0); if (e.mark === 'ac' || e.mark === 'ma' || e.mark === 'fe') w += 0.2; w = clamp(w, 0, 1);
    const short = ioi[i] <= 1.05 * med[i], lean: Lean = end ? 'goal' : w >= 0.5 ? 'stress' : in1 && Math.abs(a) < 30 ? 'same' : in1 && in2 && short && a * b > 0 && Math.abs(a) <= 270 && Math.abs(b) <= 270 ? 'pass' : in1 && in2 && short && a * b < 0 && Math.abs(a + b) < 30 && Math.abs(a) <= 270 ? 'turn' : 'plain';
    const inst = st === 'home' ? 0 : st === 'high' ? 0.12 : st === 'mid' ? 0.25 : 0.62, k0 = E.filter((q, j) => Math.abs(j - i) < 24 && q.tick > e.tick - beat && q.tick < e.tick + beat).length / 2, tens = clamp(0.4 * inst + 0.42 * ((C[i] - low) / range) + 0.18 * Math.min(1, k0 / 4), 0, 1);
    out.notes.push({ t: e.tick, d: e.dur, gap: Math.max(0, ioi[i] - e.dur), c: C[i], w, lean, tens, ph: phOf[i], mi: e.mi, ni: e.ni });
  });
  /* ---- the beats ---- */
  const N = Math.max(1, Math.ceil(total / beat - 1e-6)), B = Array.from({ length: N }, () => ({ n: 0, held: 0, still: 1, tens: 0, q: 0 })); for (const x of out.notes) { const k = Math.min(N - 1, Math.floor(x.t / beat + 1e-6)); B[k].n++; for (let j = k; j < N && j * beat < x.t + x.d - 1e-6; j++) { const s = (Math.min((j + 1) * beat, x.t + x.d) - Math.max(j * beat, x.t)) / beat; B[j].still -= s; B[j].tens += s * x.tens; B[j].q += s; if (x.t < j * beat - 1e-6) B[j].held += s; } }
  { let was = 0; for (const b of B) { b.still = clamp(b.still, 0, 1); b.tens = b.q > 0.05 ? b.tens / b.q : was * 0.6; was = b.tens; } const T = B.map((b) => b.tens); B.forEach((b, i) => { b.tens = 0.25 * (T[i - 1] ?? T[i]) + 0.5 * T[i] + 0.25 * (T[i + 1] ?? T[i]); }); } out.beats = B.map(({ q, ...b }) => (void q, b));
  /* ---- the phrases ---- */
  const M = p.measures, endBar = (mi: number) => !!(M[mi]?.re || M[mi]?.dbl || M[mi]?.fin || M[mi + 1]?.rs), P: Phrase[] = S.map((a, k) => {
    const b = (S[k + 1] ?? n) - 1, L = out.notes.slice(a, b + 1), c = L.map((x) => x.c), hi = Math.max(...c), lo = Math.min(...c), s = c[0], e = c[c.length - 1], up = hi - Math.max(s, e), dn = Math.min(s, e) - lo, shape: Shape = hi - lo < 260 ? 'level' : Math.max(up, dn) > 190 ? (up > 190 && dn > 190 ? 'round' : up > dn ? 'arch' : 'dip') : e - s > 140 ? 'up' : s - e > 140 ? 'down' : 'round';
    const z = L[L.length - 1], t1 = z.t + z.d, next = out.notes[b + 1]?.t ?? total, span = Math.max(beat / 2, z.t - L[0].t + Math.min(z.d, beat)) / beat, off = (x: Note) => { const q = x.t % beat; return q > 1 && q < beat - 1 && x.t + x.d > Math.ceil(x.t / beat) * beat + 2; };
    return { a, b, from: L[0].mi, to: z.mi, t0: L[0].t, t1, next, shape, lo, hi, end: stand(e), firm: z.d + z.gap >= 1.35 * med[b] || z.gap > 6, hold: z.d, breath: Math.max(0, next - t1), dens: L.length / span, synco: L.filter(off).length / L.length, same: L.slice(1).filter((x, i) => Math.abs(x.c - L[i].c) < 30).length / Math.max(1, L.length - 1), theme: '', turn: 0, role: 'theme' as Role, force: 0.5, part: 0, opens: false, ends: false };
  });
  // which phrase takes up which: the same notes, nearly the same, the same beginning, or the same line on other degrees
  const seq = P.map((f) => out.notes.slice(f.a, f.b + 1).map((x, i, L) => ({ c: x.c, d: i < L.length - 1 ? L[i + 1].t - x.t : Math.min(x.d, 96) }))), eq = (by = 0) => (x: { c: number; d: number }, y: { c: number; d: number }) => Math.abs(x.c + by - y.c) < 30 && Math.abs(Math.log2(x.d / y.d)) < 0.4, letters: string[] = [];
  P.forEach((f, k) => {
    let best = -1, bz = 0.3; for (let j = k - 1; j >= 0; j--) { const z = apart(seq[j], seq[k], eq()); if (z < bz - 0.02) { bz = z; best = j; } } if (best >= 0) { f.like = { k: best, kind: bz < 0.02 ? 'same' : 'near', by: 0 }; f.theme = P[best].theme; f.turn = P.slice(0, k).filter((q) => q.theme === f.theme).length; return; }
    if (seq[k].length >= 4) { for (let j = k - 1; j >= Math.max(0, k - 6) && !f.like; j--) { const h = Math.max(3, Math.ceil(0.5 * Math.min(seq[j].length, seq[k].length))); if (apart(seq[j].slice(0, h), seq[k].slice(0, h), eq()) < 0.05) f.like = { k: j, kind: 'start', by: 0 }; }
      const lines = (q: { c: number }[]) => new Set(q.map((x) => Math.round(x.c / 50))).size > 2; if (!f.like && lines(seq[k])) for (let j = k - 1; j >= Math.max(0, k - 3) && !f.like; j--) { const by = Math.round((mean(seq[k].map((x) => x.c)) - mean(seq[j].map((x) => x.c))) / 50) * 50; /* on other degrees the steps are not all alike: a half-step more or less is the same line */ if (Math.abs(by) >= 100 && Math.abs(seq[j].length - seq[k].length) <= 1 && apart(seq[j], seq[k], (x, y) => Math.abs(x.c + by - y.c) <= 100 && Math.abs(Math.log2(x.d / y.d)) < 0.4) <= 0.2) f.like = { k: j, kind: 'moved', by }; } }
    f.theme = String.fromCharCode(65 + (letters.length % 26)) + (letters.length > 25 ? Math.floor(letters.length / 26) : ''); letters.push(f.theme);
  });
  // parts: where the paper draws a double bar or a repeat, or where the order of playing jumps
  { let part = 0; P.forEach((f, k) => { const q = P[k - 1]; if (q) { const x = out.notes[q.b], y = out.notes[f.a], cut = y.mi !== x.mi && (endBar(x.mi) || ![0, 1].includes(y.mi - x.mi)); if (cut) part++; } f.part = part; }); P.forEach((f, k) => { f.opens = !k || P[k - 1].part !== f.part; f.ends = k === P.length - 1 || P[k + 1].part !== f.part; }); }
  /* ---- how much force each has ---- */
  const len = P.map((f) => f.next - f.t0), cAll = out.notes.reduce((s, x) => s + x.c * x.d, 0) / Math.max(1, out.notes.reduce((s, x) => s + x.d, 0)), dAll = n / Math.max(1, (out.notes[n - 1].t + Math.min(96, out.notes[n - 1].d) - out.notes[0].t) / beat); out.dens = dAll;
  P.forEach((f, k) => { const L = out.notes.slice(f.a, f.b + 1), c = L.reduce((s, x) => s + x.c * x.d, 0) / Math.max(1, L.reduce((s, x) => s + x.d, 0)), h = clamp((c - cAll) / (range / 3), -1, 1), t = clamp((f.hi - cAll) / (range / 2), -1, 1), d = clamp(Math.log2(f.dens / dAll), -1, 1), loud = mean(E.slice(f.a, f.b + 1).map((e) => e.v ?? 1)) - 1, at = (f.t0 + f.next) / 2 / Math.max(1, total); f.force = clamp(0.46 + 0.17 * h + 0.1 * t + 0.15 * d + 0.7 * clamp(loud, -0.35, 0.35) + 0.07 * Math.min(2, f.turn) + 0.1 * Math.sin(Math.PI * clamp(at * 1.15, 0, 1)) - (k === 0 ? 0.14 : 0) - (f.role === 'bridge' ? 0.05 : 0), 0.08, 1); });
  let pk = 0; P.forEach((f, k) => { if (f.hi > P[pk].hi + 20 || (Math.abs(f.hi - P[pk].hi) <= 20 && f.force > P[pk].force + 0.02)) pk = k; }); out.peak = pk; const usual = median(len);
  /* ---- what each is to the whole ---- */
  P.forEach((f, k) => {
    const q = P[k - 1], x = P[k + 1], lone = !P.some((z, j) => j !== k && z.theme === f.theme), open = f.end === 'other' || f.end === 'mid' || !f.firm;
    f.role = k === P.length - 1 && P.length > 1 ? 'close' : k === 0 ? (P.length > 3 && (lone || f.ends) ? 'open' : 'theme') : k === pk && P.length > 3 && f.hi > P[0].hi + 100 ? 'peak' : f.like?.kind === 'same' ? 'again' : f.like?.kind === 'near' ? 'vary' : f.like?.kind === 'moved' ? (f.like.by > 0 ? 'climb' : 'sink') : f.like?.kind === 'start' && f.like.k === k - 1 && f.end === 'home' && q.end !== 'home' ? 'answer' : lone && open && x && len[k] <= 0.75 * usual && (f.ends || x.turn > 0 || x.opens) ? 'bridge' : q && q.end !== 'home' && q.end !== 'high' && f.end === 'home' && Math.abs(len[k] / len[k - 1] - 1) < 0.3 && lone ? 'answer' : 'theme';
  });
  out.phrases = P;
  /* ---- its character ---- */
  { const iv = out.notes.slice(1).map((x, i) => Math.abs(x.c - out.notes[i].c)); out.air = { long: out.notes.filter((x) => x.d >= 1.9 * beat).reduce((s, x) => s + x.d, 0) / Math.max(1, total), leap: iv.filter((d) => d >= 380).length / Math.max(1, iv.length), turn: mean(P.map((f) => (f.turn > 0 || f.like?.kind === 'moved' ? 1 : 0))), syn: mean(P.map((f) => f.synco)), breath: P.reduce((s, f) => s + f.breath + Math.max(0, f.hold - beat), 0) / Math.max(1, total) }; out.drive = danceOf(out); }
  void barTicksOf; return out;
}
/** From song (-1) to dance (1). Long tones and breath sing; leaps, phrases that come back and quick notes dance. How much each counts was learned on 1,900 Turkish pieces whose form is known, 67 of them dances and marches:
    of a dance and a song taken at random it puts the dance higher in 77 of 100 pairs by the notes alone, and in 79 where the tempo is known (docs/ARCHITECTURE.md). Tones struck again say nothing about it. */
export function danceOf(m: Melos, bpm?: number): number { const a = m.air, z = bpm ? 1.4 * Math.log2(Math.max(0.1, (m.dens * bpm * TPQ) / m.beat / 60)) - 2.7 * a.long + 18 * Math.min(0.3, a.leap) + 1.8 * a.turn - 2.4 * a.syn - 7.7 * a.breath - 3.4 : 0.4 * Math.log2(Math.max(0.1, m.dens)) - 6.3 * a.long + 16.6 * Math.min(0.3, a.leap) + 2.5 * a.turn - 3.9 * a.syn - 2.4; return Math.tanh(z / 2); }
