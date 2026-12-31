/* The path of the melody (السير): where its phrases begin and end, how far each one goes, on which degree it comes to rest, and which earlier phrase it takes up again.
   A phrase ends where the ear hears it end: on a note held longer than its neighbours, before a breath, before a leap and, on a score, before a bar line or a double bar.
   The resting note of the maqam is not among the signs, so that the number of phrases that close on it says something. The weights were set on a third of 1339 written songs
   whose sung lines are marked, and checked on the others (docs/MAQAM.md). */
import { type Tone, gap, restOf } from './mode.ts';
import { maqamInfo, opensAr, opensOf } from './maqam.ts';
import type { Piece } from './score.ts';
import { type Verdict, clock, nearest, told, tonesOfPiece, zoneOf } from './verdict.ts';

/** A phrase as a run of bars. */
export interface Phrase { from: number; to: number }
export type Close = 'home' | 'high' | 'mid' | 'other';
export interface Spot { /** the note */ i: number; /** cents above the resting note, octaves kept */ c: number; ar: string }
export interface Line {
  a: number; b: number; t0: number; t1: number; from: Spot; top: Spot; low: Spot; end: Spot; close: Close; /** the last note is held or followed by silence */ firm: boolean;
  form: 'up' | 'down' | 'arch' | 'dip' | 'round' | 'level'; /** the part of the path of ajnas that most of it lies in */ leg: number;
  like?: { k: number; kind: 'same' | 'near' | 'start' | 'moved'; /** degrees up, or down below zero */ by: number }; /** takes up the phrase before it and brings it home */ answers?: boolean; ar: string; also: string;
}
export interface Sayr { lines: Line[]; n: Record<Close, number>; peak: { k: number; s: Spot }; /** where the ghammaz stands and its name */ mid: { c: number; ar: string } | null; /** the sentences that sum the path up */ said: string[]; mine: boolean }

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; }, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** How clearly each note closes a phrase, as the logarithm of its odds: its length, longer than the next one, longer than the one before, silence after it, a leap, a bar line. */
const HEARD = [0.72, 0.4, 0.65, 0.62, 0.97, 0, -5.35], WRITTEN = [0.33, 0.62, 0.68, 0.55, 0.96, 1.25, -5.4];
export function closings(T: Tone[], written: boolean): number[] {
  const n = T.length, W = written ? WRITTEN : HEARD, I = T.map((x, i) => Math.max(0.03, i + 1 < n ? T[i + 1].t - x.t : x.d + x.rest)), unit = median(I) || 1, L = I.map((x, i) => Math.log2(x / Math.max(0.15 * unit, median(I.slice(Math.max(0, i - 12), i + 13)))));
  /* in a recording, where no bar line helps: the fewer long notes a melody has, the more surely one of them closes a phrase (a small push: a larger one finds more line ends of songs, but cuts a melody of eighths into halves of phrases) */ const rare = written ? 0 : Math.max(0, 1 - L.filter((l) => l >= 0.75).length / n / 0.25);
  return T.map((x, i) => { if (i === n - 1) return 0; const p = x.at, q = T[i + 1].at, bar = p && q && (q.mi !== p.mi || q.ni < p.ni) ? 1 : 0; /* the end of a part: the music jumps, or the score draws a double bar */ const part = p?.end && bar ? 3 : 0;
    return W[0] * clamp(L[i], -1, 3) + W[1] * clamp(L[i] - L[i + 1], 0, 2.5) + W[2] * (i ? clamp(L[i] - L[i - 1], 0, 2.5) : 0) + W[3] * (x.rest > (written ? 0.22 * unit : 0.09) ? 1 : 0) + W[4] * Math.min(1, Math.abs(T[i + 1].c - x.c) / 700) + W[5] * bar + part + W[6] + (L[i] >= 0.75 ? 1.6 * rare : 0); });
}
/** Where a passage begins that is heard elsewhere too, small differences allowed: how many notes agree from there on, less twice those that agreed just before. */
export function returns(T: Tone[]): Float32Array {
  const n = T.length, out = new Float32Array(n); if (n < 10 || n > 4000) return out; const li = T.map((x, i) => Math.log2(Math.max(0.03, i + 1 < n ? T[i + 1].t - x.t : x.d))), same = (a: number, b: number) => Math.abs(T[a].c - T[b].c) < 60 && Math.abs(li[a] - li[b]) < 0.9;
  const R = new Uint8Array((n * (n + 1)) / 2), at = (i: number, j: number) => (j * (j + 1)) / 2 + i, get = (i: number, j: number) => (j >= n || i > j ? 0 : R[at(i, j)]), less = (x: number) => (x > 2 ? x - 2 : 0); // from here on, rows are the later note
  for (let j = n - 1; j > 0; j--) for (let i = j - 1; i >= 0; i--) { const d = get(i + 1, j + 1); R[at(i, j)] = same(i, j) ? Math.min(60, d + 1) : Math.max(less(d), less(get(i, j + 1)), i + 1 < j ? less(get(i + 1, j)) : 0); }
  let P = new Uint8Array(n + 1), Q = new Uint8Array(n + 1); for (let j = 1; j < n; j++) { for (let i = 0; i < j; i++) { const d = i ? P[i - 1] : 0, m = same(i, j); Q[i] = m ? Math.min(60, d + 1) : Math.max(less(d), less(P[i]), i ? less(Q[i - 1]) : 0); if (m && j - i > 2) { const r = R[at(i, j)], v = r - 2 * d; if (r > 3 && v > 0) { if (v > out[j]) out[j] = v; if (v > out[i]) out[i] = v; } } } [P, Q] = [Q, P]; Q.fill(0); }
  return out;
}
/** What a phrase of so many bars is worth on a score: short bars come in twos and fours, long ones such as 10/8 also alone. */
const FEW = [0, 0, 0.6, 0, 1, 0, 0.2, 0, 0.6], LONG = [0, 0.2, 0.4, 0, 0.3];
/** The phrases, as first and last note of each: the division that agrees best with the closings, most phrases having about a dozen notes. On a score a phrase tends to fill whole
    bars. In a recording a passage that comes back begins a phrase, and where one length keeps returning the phrases follow it; a free taqsim has no such length and is left alone. */
export function divide(T: Tone[], written: boolean): [number, number][] {
  const n = T.length; if (!n) return []; const Z = closings(T, written), unit = Math.max(0.05, median(T.map((x, i) => (i + 1 < n ? T[i + 1].t - x.t : x.d)))), end = T[n - 1].t + T[n - 1].d, on = (e: number) => (e < n ? T[e].t : end), base = written ? 2.25 : 1.8;
  if (!written) { const r = returns(T); for (let i = 0; i < n - 1; i++) Z[i] += 3 * Math.min(1, r[i + 1] / 12); }
  // a score is measured by its own notes, so that the speed it is practised at changes nothing; a recording by its notes and by the clock
  const size = (s: number) => (written ? s / unit / 12 : Math.sqrt((s / 5) * (s / unit / 12)));
  const path = (fit: (l: number) => number) => { const best = new Float64Array(n + 1).fill(-1e9), from = new Int32Array(n + 1); best[0] = 0; for (let e = 1; e <= n; e++) for (let s = e - 1; s >= 0; s--) { const l = on(e) - T[s].t, len = size(l), k = e - s; if (len > 4.5 && k > 1) break; const z = Math.log(Math.max(0.04, len)) / 0.5, v = best[s] - 0.5 * z * z - (k < 4 ? 0.9 * (4 - k) : 0) + (e < n ? Z[e - 1] + base : 0) + fit(l); if (v > best[e]) { best[e] = v; from[e] = s; } } const out: [number, number][] = []; for (let e = n; e > 0; e = from[e]) out.unshift([from[e], e - 1]); return { v: best[n], out }; };
  if (written) { const B: number[] = []; let p = -1; for (let i = 0; i < n; i++) if (T[i].at?.ni === 0) { if (p >= 0 && T[i].at!.mi === T[p].at!.mi + 1) B.push(T[i].t - T[p].t); p = i; } const bar = median(B), W = bar / unit > 13 ? LONG : FEW; return path((l) => { if (!bar) return 0; const m = Math.round(l / bar); return m && Math.abs(l / bar - m) < 0.03 ? W[m] ?? 0 : 0; }).out; }
  let top = path(() => 0); if (n <= 2500) for (let U = 1.6; U < 11; U *= 1.05) { const p = path((l) => { const x = l / U, d = Math.min(Math.abs(x - 1), Math.abs(x - 2) / 1.5, Math.abs(x - 0.5) * 2.5); return d > 0.25 ? -0.525 : 1.5 * (Math.exp(-0.5 * (d / 0.055) ** 2) - 0.35); }); if (p.v > top.v) top = p; } return top.out;
}
/** Where to cut one phrase in two: after the inner note that closes best. */
export function halve(T: Tone[], written: boolean, a: number, b: number): number { const Z = closings(T, written); let k = -1, m = -1e9; for (let i = a + 1; i < b - 1; i++) { const v = Z[i] - 2 * Math.abs((T[i].t - T[a].t) / (T[b].t - T[a].t || 1) - 0.5); if (v > m) { m = v; k = i; } } return k; }

/** Steps from one list of degrees to the other, for two phrases: 0 = the same, 1 = nothing in common. */
function apart(A: number[], B: number[], by: number): number { const n = A.length, m = B.length; let P = Array.from({ length: m + 1 }, (_, j) => j); for (let i = 1; i <= n; i++) { const Q = [i]; for (let j = 1; j <= m; j++) Q.push(Math.min(P[j] + 1, Q[j - 1] + 1, P[j - 1] + (Math.abs(A[i - 1] + by - B[j - 1]) < 0.3 ? 0 : 1))); P = Q; } return P[m] / Math.max(n, m, 1); }
const steps = (n: number) => (n === 1 ? 'درجة واحدة' : n === 2 ? 'درجتين' : n + ' درجات');
const nTimes = (n: number) => (n === 1 ? 'جملة واحدة' : n === 2 ? 'جملتان' : n <= 10 ? n + ' جمل' : n + ' جملة');

/** The path of the melody under a verdict. `ends`: the ends of the phrases as the player set them, in the time of the notes. `leg`: which part of the path of ajnas a note
    lies in, where the notes are not those that the verdict was made from. */
/** The player's own division: the ends he set, each taken to the note that ends nearest to it. */
function own(T: Tone[], ends: number[]): [number, number][] {
  const n = T.length, E = [...new Set(ends.map((t) => { let b = 0; for (let i = 0; i < n; i++) if (Math.abs(T[i].t + T[i].d - t) < Math.abs(T[b].t + T[b].d - t)) b = i; return b; }))].filter((i) => i < n - 1).sort((a, b) => a - b); return [...E, n - 1].map((e, i) => [i ? E[i - 1] + 1 : 0, e]);
}
/** The phrases of a written piece as first and last note of each, in the order of the paper: the player's own division where he made one, else the one that agrees best with the closings. */
export const spansOf = (T: Tone[], ends?: number[] | null): [number, number][] => (T.length < 6 ? (T.length ? [[0, T.length - 1]] : []) : ends ? own(T, ends) : divide(T, true));
/** The phrases of a written piece as runs of bars, for the pages that work bar by bar. The same division as on the page of the maqam, and the player's own where he made one. A phrase that sets in before the bar line keeps the bar it sets in. */
export function barLines(p: Piece, ends?: number[] | null): Phrase[] {
  const T = tonesOfPiece(p, 'once'); return T.length ? spansOf(T, ends).map(([a, b]) => ({ from: T[a].at!.mi, to: T[b].at!.mi })) : p.measures.length ? [{ from: 0, to: p.measures.length - 1 }] : [];
}
export function sayrOf(T: Tone[], v: Verdict, o: { ends?: number[] | null; leg?: (i: number) => number } = {}): Sayr | null {
  const n = T.length, ends = o.ends, legAt = o.leg || ((i: number) => v.path.findIndex((g) => i >= g.a && i <= g.b)); if (n < 6) return null; const m = maqamInfo(v.id), tol = v.written ? 26 : 45, at = (i: number) => (T[i].at ? 'المازورة ' + (T[i].at!.mi + 1) : clock(T[i].t)), R = restOf(T); let D = divide(T, v.written); const I = T.map((x, i) => (i + 1 < n ? T[i + 1].t - x.t : x.d + x.rest));
  if (ends) D = own(T, ends);
  // the degree of a note as a number that goes on through the octaves; a foreign note stands half-way
  const G = v.degs.filter((d) => d.n > 0 || !v.degs.some((q) => q.i === d.i && q.n > 0)), degOf = (c: number) => { let b = G[0], z = 1e9; for (const d of G) { const q = Math.abs(gap(c, d.want)); if (q < z) { z = q; b = d; } } const k = Math.round((c - b.want) / 1200); return { d: b, k, z, no: b.i - 1 + 7 * k + (z > tol ? 0.5 : 0) }; }, H = T.map((x) => x.c - v.base), N = H.map(degOf);
  const nameOf = (i: number): string => { const q = N[i], ar = q.z > tol ? nearest(T[i].c - v.off) : q.d.ar; return q.z <= tol && q.d.i === 1 ? (q.k === 0 ? ar : q.k > 0 ? 'جواب ' + ar : 'قرار ' + ar) : H[i] > 1200 + tol ? 'جواب ' + ar : H[i] < -tol ? 'قرار ' + ar : ar; }, spot = (i: number): Spot => ({ i, c: Math.round(H[i]), ar: nameOf(i) });
  const gh = m ? v.degs.find((d) => d.i === m.ghammaz && d.n > 0) || v.degs.find((d) => d.i === m.ghammaz) : undefined, seq = D.map(([a, b]) => { const s: number[] = []; for (let i = a; i <= b; i++) if (v.written || !s.length || s[s.length - 1] !== N[i].no) s.push(N[i].no); return s; });
  const lines: Line[] = D.map(([a, b], q) => {
    const may = (i: number) => told(T[i], v.written); let top = a, low = a; for (let i = a; i <= b; i++) { if (may(i) && (H[i] > H[top] + 20 || !may(top))) top = i; if (may(i) && (H[i] < H[low] - 20 || !may(low))) low = i; } const s = H[a], e = H[b], up = H[top] - Math.max(s, e), dn = Math.min(s, e) - H[low], form: Line['form'] = H[top] - H[low] < 260 ? 'level' : Math.max(up, dn) > 190 ? (up > 190 && dn > 190 ? 'round' : up > dn ? 'arch' : 'dip') : e - s > 140 ? 'up' : s - e > 140 ? 'down' : 'round';
    const x = N[b], close: Close = x.z > tol ? 'other' : x.d.i === 1 ? (x.k > 0 ? 'high' : 'home') : gh && x.d.i === gh.i && x.k === 0 ? 'mid' : 'other', firm = b === n - 1 || R[b] > 0.34 || T[b].rest > 0.12 || I[b] >= 1.35 * median(I.slice(Math.max(0, b - 12), b + 13)); const lw = new Map<number, number>(); for (let i = a; i <= b; i++) { const k = legAt(i); if (k >= 0) lw.set(k, (lw.get(k) || 0) + T[i].d); } const leg = [...lw].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0;
    const L: Line = { a, b, t0: T[a].t, t1: T[b].t + T[b].d, from: spot(a), top: spot(top), low: spot(low), end: spot(b), close, firm, form, leg, ar: '', also: '' };
    // an earlier phrase taken up again: the whole of it, its beginning, or all of it on other degrees
    const S = seq[q], len = L.t1 - L.t0; if (S.length >= 4) { let bestK = -1, bk: NonNullable<Line['like']>['kind'] = 'same', by = 0, bz = 0.22; for (let k = 0; k < q; k++) { const O = seq[k], ol = T[D[k][1]].t + T[D[k][1]].d - T[D[k][0]].t; if (O.length < 4 || len / ol > 1.7 || ol / len > 1.7 || Math.abs(O[O.length - 1] - S[S.length - 1]) > 0.3) continue; const z = apart(O, S, 0); if (z < bz - 0.02) { bz = z; bestK = k; bk = z <= (v.written ? 0.01 : 0.1) ? 'same' : 'near'; } }
      for (let k = q - 1; k >= 0 && bestK < 0; k--) { const O = seq[k], l = Math.max(4, Math.ceil(0.5 * Math.min(O.length, S.length))); if (O.length >= 4 && apart(O.slice(0, l), S.slice(0, l), 0) <= (l > 5 ? 0.17 : 0) && Math.abs(O[O.length - 1] - S[S.length - 1]) > 0.6) { bestK = k; bk = 'start'; } }
      if (S.length >= 5 && new Set(S).size > 2) for (let k = q - 1; k >= 0 && bestK < 0; k--) { const O = seq[k], ol = T[D[k][1]].t + T[D[k][1]].d - T[D[k][0]].t; if (O.length < 5 || len / ol > 1.6 || ol / len > 1.6) continue; for (const j of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 7, -7]) if (apart(O, S, j) <= (S.length > 7 ? 0.15 : 0)) { bestK = k; bk = 'moved'; by = j; break; } }
      if (bestK >= 0) L.like = { k: bestK, kind: bk, by }; }
    return L;
  });
  lines.forEach((L, q) => { const p = lines[q - 1]; if (p && L.like?.kind === 'start' && L.like.k === q - 1 && L.close === 'home' && p.close !== 'home') L.answers = true;
    const on = L.close === 'home' ? 'القرار ' + L.end.ar : L.close === 'high' ? 'الجواب' : L.close === 'mid' ? 'الغمّاز ' + L.end.ar : L.end.ar, go = L.form === 'level' ? 'تدور حول ' + L.from.ar : L.form === 'arch' ? 'تصعد من ' + L.from.ar + ' إلى ' + L.top.ar + ' ثم تنزل' : L.form === 'dip' ? 'تنزل من ' + L.from.ar + ' إلى ' + L.low.ar + ' ثم تصعد' : L.form === 'up' ? 'تصعد من ' + L.from.ar : L.form === 'down' ? 'تنزل من ' + L.from.ar : 'تبدأ على ' + L.from.ar + ' وتتحرك بين ' + L.low.ar + ' و' + L.top.ar;
    L.ar = go + '، وتقفل على ' + on + (L.firm ? '' : ' دون وقفة واضحة'); const k = L.like; L.also = !k ? '' : L.answers ? 'جواب للجملة ' + (k.k + 1) + ': تبدأ مثلها وتعود إلى القرار' : k.kind === 'same' ? 'إعادة للجملة ' + (k.k + 1) : k.kind === 'near' ? 'مثل الجملة ' + (k.k + 1) + ' مع اختلاف يسير' : k.kind === 'start' ? 'تبدأ كالجملة ' + (k.k + 1) + ' وتقفل على نغمة أخرى' : 'الجملة ' + (k.k + 1) + ' منقولة ' + (Math.abs(k.by) === 7 ? 'أوكتافاً' : steps(Math.abs(k.by))) + (k.by > 0 ? ' إلى الأعلى' : ' إلى الأسفل'); });
  const cnt = { home: 0, high: 0, mid: 0, other: 0 }; lines.forEach((l) => cnt[l.close]++); let pk = 0; lines.forEach((l, k) => { if (l.top.c > lines[pk].top.c + 20) pk = k; });
  const few = (k: number) => (k === 1 ? 'واحدة' : k === 2 ? 'اثنتان' : String(k)), far = new Map<string, number>(); lines.forEach((l) => { if (l.close === 'other') far.set(l.end.ar, (far.get(l.end.ar) || 0) + 1); }); const rest = [...far].sort((a, b) => b[1] - a[1]), other = rest.length === 1 ? 'على ' + rest[0][0] : 'على غير ذلك: ' + rest.slice(0, 4).map(([a, k]) => a + ' ' + k).join('، ') + (rest.length > 4 ? '، وغيرها' : '');
  const said: string[] = [], parts = [cnt.home ? few(cnt.home) + ' على القرار ' + v.on : '', cnt.mid && gh ? few(cnt.mid) + ' على الغمّاز ' + gh.ar : '', cnt.high ? few(cnt.high) + ' على الجواب' : '', cnt.other ? few(cnt.other) + ' ' + other : ''].filter(Boolean); said.push(nTimes(lines.length) + '. تقفل ' + parts.join('، و') + '.');
  // the register in each third of the time, by the length of the notes
  let first: 'low' | 'mid' | 'high' | null = null; if (lines.length > 2) { const t0 = T[0].t, all = T[n - 1].t + T[n - 1].d - t0, h = [0, 0, 0], w = [0, 0, 0]; T.forEach((x, i) => { const k = Math.min(2, Math.floor((3 * (x.t - t0)) / all)); h[k] += H[i] * x.d; w[k] += x.d; }); const zone = h.map((x, k) => ['low', 'mid', 'high'].indexOf(zoneOf(x / (w[k] || 1), gh?.want ?? 700))), Z = ['القرار', 'الغمّاز', 'الجواب'], P = zone.filter((z, k) => !k || z !== zone[k - 1]); first = (['low', 'mid', 'high'] as const)[zone[0]];
    said.push(P.length === 1 ? 'في كل ثلث منه يدور حول منطقة ' + Z[P[0]] + '.' : (zone[1] === zone[0] ? 'في ثلثيه الأولين يدور حول ' : 'في ثلثه الأول يدور حول ') + Z[P[0]] + P.slice(1).map((z, k) => (z > P[k] ? '، ثم يصعد إلى ' : '، ثم ينزل إلى ') + 'منطقة ' + Z[z]).join('') + '.'); }
  said.push('أعلى نغمة ' + lines[pk].top.ar + ' في الجملة ' + (pk + 1) + ' عند ' + at(lines[pk].top.i) + '.');
  // The books speak of an improvisation; four songs in ten that they themselves give as examples open one region away from it. So only the opposite end is told: from the octave where the books say from the resting note, or the other way round
  const IX = { low: 0, mid: 1, high: 2 }, off = (z: 'low' | 'mid' | 'high') => Math.min(...opensOf(m!).map((o) => Math.abs(IX[o] - IX[z]))); if (m && opensOf(m).length && off(v.opens) > 1 && (!first || off(first) > 0)) said.push('المعتاد في مقام ' + m.ar + ' أن يبدأ ' + opensAr(m) + '، وهنا بدأ ' + { low: 'قرب القرار', mid: 'حول الوسط', high: 'قرب الجواب' }[v.opens] + '.');
  return { lines, n: cnt, peak: { k: pk, s: lines[pk].top }, mid: gh ? { c: gh.want, ar: gh.ar } : null, said, mine: !!ends };
}
/** The path of a written piece: its phrases as they stand on the paper, and the order in which they are played. */
export function sayrOfPiece(p: Piece, v: Verdict, ends?: number[] | null): { s: Sayr; T: Tone[]; order: number[]; /** the part of the path of ajnas that each note lies in */ legs: number[] } | null {
  const T = tonesOfPiece(p, 'once'), F = tonesOfPiece(p), key = (x: Tone) => x.at!.mi + '/' + x.at!.ni, G = new Map<string, number>(); v.path.forEach((g, k) => { for (let i = g.a; i <= g.b && i < F.length; i++) if (!G.has(key(F[i]))) G.set(key(F[i]), k); });
  const legs = T.map((x) => G.get(key(x)) ?? -1), s = sayrOf(T, v, { ends, leg: (i) => legs[i] }); if (!s) return null; const L = new Map<string, number>(); s.lines.forEach((l, k) => { for (let i = l.a; i <= l.b; i++) L.set(key(T[i]), k); });
  const order: number[] = []; let was = -1, pos = -1; F.forEach((x) => { const k = L.get(key(x)) ?? -1, q = x.at!.mi * 1000 + x.at!.ni; if (k >= 0 && (k !== was || q <= pos)) order.push(k); was = k; pos = q; }); return { s, T, order, legs };
}
/** Neighbouring degrees of the scale, as they were played and as they are usual: the intervals of the maqam in this melody. */
export function stepsOf(v: Verdict): { i: number; from: string; to: string; got: number | null; want: number }[] {
  const pick = [1, 2, 3, 4, 5, 6, 7].map((i) => v.degs.filter((d) => d.i === i).sort((a, b) => b.share - a.share)[0]).filter(Boolean), up = [...pick, { ...pick[0], i: 8, want: 1200, got: pick[0]?.got != null ? 1200 + pick[0].got! : null }]; return up.slice(1).map((d, k) => ({ i: k + 1, from: up[k].ar, to: d.ar, got: d.got != null && up[k].got != null ? d.got - up[k].got! : null, want: d.want - up[k].want }));
}
