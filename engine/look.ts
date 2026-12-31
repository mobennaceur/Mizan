/* What can be known about a piece from its score alone: maqam, how hard it is and why, the tempo to begin with, the division of the beat to
   practise with, the grouping of uneven meters, the rhythms that fit, and the bars that will give trouble. Every value is a proposal
   that the player can change; each one is computed from the notes, never guessed by name. */
import { type Meter, type Piece, SIGN_AR, TPQ, barTicksOf, keysOf, noteName, performance, writtenCents, waited } from './score.ts';
import { askOf, passesOf } from './order.ts';
import { judgePiece, type Level } from './verdict.ts';
import { maqamByName, tonicKey } from './maqam.ts';
import { placeOf } from './errors.ts';
import type { Course } from './tuner.ts';

export interface HardSpot { from: number; to: number; v: number; why: string }
export interface Look {
  v: number; of: string; maqam: { id: string; ar: string; tonic: string; tonicAr: string; sure: boolean; from: 'sheet' | 'notes'; /** how likely it is among all, and how sure the first jins is */ p: number; level: Level; root: string; rootSure: boolean } | null;
  points: number; level: 1 | 2 | 3 | 4 | 5; why: { ar: string; v: number }[]; bpm: number; rate: number; peak: number; /** notes a second in most of the bars: what the tempo to begin with is computed from */ dense: number; meter: Meter; groups: number[]; sub: 1 | 2 | 3 | 4; subWhy: string;
  hard: HardSpot[]; bars: number; notes: number; secs: number; low: string; high: string; bar: number[];
}
export const LOOK_V = 4, LEVELS = ['', 'سهلة جداً', 'سهلة', 'متوسطة', 'صعبة', 'صعبة جداً'];
export type Pace = 'slow' | 'mid' | 'fast'; export const PACE_AR: Record<Pace, string> = { slow: 'بطيئة', mid: 'متوسطة', fast: 'سريعة' };
export const paceOf = (bpm: number, rate: number): Pace => (rate >= 5 || bpm > 116 ? 'fast' : rate < 2.4 && bpm < 84 ? 'slow' : 'mid');
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
export const lookKey = (text: string, tuning: string) => LOOK_V + ':' + hash(text + '|' + tuning);
const lim = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)));

/** What makes a bar hard, each from 0 to 1. */
interface BarLoad { speed: number; leap: number; hand: number; cross: number; rhythm: number; signs: number; peak: number; big: number; trip: boolean; synco: boolean; total: number }
const PART: { k: 'speed' | 'leap' | 'hand' | 'cross' | 'rhythm' | 'signs'; ar: string; w: number }[] = [{ k: 'speed', ar: 'كثافة النغمات', w: 0.36 }, { k: 'rhythm', ar: 'تعقيد الزمن', w: 0.17 }, { k: 'hand', ar: 'مواضع بعيدة على الزند', w: 0.16 }, { k: 'leap', ar: 'قفزات واسعة', w: 0.13 }, { k: 'cross', ar: 'تغيير الأوتار', w: 0.1 }, { k: 'signs', ar: 'علامات عارضة', w: 0.08 }];

function loads(p: Piece, courses: Pick<Course, 'i' | 'ar' | 'freq'>[], a4: number): BarLoad[] {
  const spt = 60 / p.bpm / TPQ, KY = keysOf(p); return p.measures.map((m, mi) => {
    let t = 0; const N: { t: number; d: number; c: number; course: number; semis: number; sign: number; tup: boolean }[] = []; const beat = m.meter[1] === 8 && m.meter[0] % 3 === 0 && m.meter[0] > 3 ? 72 : (TPQ * 4) / m.meter[1] < TPQ ? TPQ / 2 : TPQ;
    m.notes.forEach((n) => { if (n.kind === 'n') { const c = writtenCents(n) + p.transpose * 100, pl = placeOf(c, courses, a4); N.push({ t, d: n.ticks, c, course: pl?.course ?? 0, semis: pl?.semis ?? 0, sign: (n.acc ?? 0) !== (KY[mi][n.step!] ?? 0) ? 1 : 0, tup: !!n.tup }); } t += n.ticks; });
    const prev = p.measures[mi - 1]?.notes.filter((n) => n.kind === 'n').pop(), first = N[0]; let peak = 0; // most notes sounding within one beat, per second
    for (let i = 0; i < N.length; i++) { let k = 0; for (let j = i; j < N.length && N[j].t < N[i].t + Math.max(TPQ, beat) - 0.5; j++) k++; const len = Math.max(TPQ, beat) * spt; peak = Math.max(peak, k / len); }
    const jumps = N.slice(1).map((n, i) => Math.abs(n.c - N[i].c) / 100); if (prev && first) jumps.push(Math.abs(writtenCents(prev) + p.transpose * 100 - first.c) / 100); const big = Math.max(0, ...jumps), crosses = N.slice(1).filter((n, i) => n.course !== N[i].course).length, skips = N.slice(1).filter((n, i) => Math.abs(n.course - N[i].course) > 1).length, far = Math.max(0, ...N.map((n) => n.semis));
    const synco = N.some((n) => n.t % beat > 1 && n.t % beat < beat - 1 && n.t + n.d > (Math.floor(n.t / beat) + 1) * beat + 2), trip = N.some((n) => n.tup), kinds = new Set(N.map((n) => n.d)).size, short = N.some((n) => n.d <= 6.5), dotted = m.notes.some((n) => n.dots > 0 && n.den >= 8);
    const L = { speed: lim(peak, 1.6, 10), leap: Math.max(lim(big, 4, 14), 0.8 * lim(jumps.filter((j) => j > 4).length, 0, 4)), hand: lim(far, 4.2, 10), cross: N.length ? lim((crosses + skips) / N.length, 0.18, 0.8) : 0, rhythm: Math.min(1, (synco ? 0.42 : 0) + (trip ? 0.34 : 0) + (short ? 0.3 : 0) + (dotted ? 0.16 : 0) + lim(kinds, 2, 6) * 0.3), signs: lim(N.reduce((s, n) => s + n.sign, 0), 0, 4) };
    return { ...L, peak, big, trip, synco, total: PART.reduce((s, q) => s + q.w * L[q.k], 0) };
  });
}
/** How hard a melody is, 0 to 100: its hardest quarter weighs more than the rest. */
function pointsFrom(sorted: number[]): number { const q = Math.max(1, Math.ceil(sorted.length / 4)), mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0); return Math.round(100 * Math.min(1, (0.6 * mean(sorted.slice(0, q)) + 0.4 * mean(sorted)) * 1.45)); }
/** The same for a piece that has no analysis kept with it, such as the sheet an old film was measured against. */
export const pointsOf = (p: Piece, courses: Pick<Course, 'i' | 'ar' | 'freq'>[], a4 = 440): number => pointsFrom(loads(p, courses, a4).filter((_, i) => p.measures[i].notes.some((n) => n.kind === 'n')).map((b) => b.total).sort((a, b) => b - a));
/** The borders between the five difficulties of a piece. The five levels of the player stand on the same ones. */
export const BORDERS = [0, 16, 31, 47, 64], hardAt = (points: number): Look['level'] => (points < BORDERS[1] ? 1 : points < BORDERS[2] ? 2 : points < BORDERS[3] ? 3 : points < BORDERS[4] ? 4 : 5);
/** Where the strong beats of an uneven meter fall, read from the long notes: 7/8 as 3+2+2 or 2+2+3, 10/8 as 3+2+2+3... */
export function groupsOf(p: Piece): number[] {
  const [n, d] = p.meter; if (d !== 8 || n % 3 === 0) return []; const opts: number[][] = []; const go = (left: number, a: number[]) => { if (!left) { opts.push(a); return; } for (const k of [2, 3]) if (left >= k) go(left - k, [...a, k]); }; go(n, []); if (!opts.length) return []; const W = new Float64Array(n * 2), bt = barTicksOf(p.meter);
  p.measures.forEach((m) => { if (Math.abs(m.ticks - bt) > 1) return; let t = 0; m.notes.forEach((x) => { const i = Math.round(t / 12); if (x.kind === 'n' && i < W.length) W[i] += Math.min(4, x.ticks / 24); t += x.ticks; }); });
  let best = opts[0], bs = -1; for (const o of opts) { let at = 0, s = 0; o.forEach((k) => { s += W[at * 2]; at += k; }); s /= Math.sqrt(o.length); if (s > bs) { bs = s; best = o; } } return best;
}
/** The tempo to begin with: slow enough that the densest beat stays within what a player of this level can follow. */
export function startTempo(l: Pick<Look, 'dense' | 'bpm'>, level: 'new' | 'mid' | 'adv'): number { const ease = { new: 2.8, mid: 4.6, adv: 7 }[level], t = Math.min(l.bpm * 0.85, l.dense > ease ? (l.bpm * ease) / l.dense : l.bpm * 0.85); return Math.max(40, Math.min(l.bpm, Math.round(t / 5) * 5)); }

export function look(p: Piece, o: { courses: Course[]; a4?: number; key: string }): Look {
  const B = loads(p, o.courses, o.a4 ?? 440), tot = B.map((b) => b.total), full = B.filter((_, i) => p.measures[i].notes.some((n) => n.kind === 'n')), sorted = full.map((b) => b.total).sort((a, b) => b - a), q = Math.max(1, Math.ceil(sorted.length / 4)), mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), points = pointsFrom(sorted), level = hardAt(points);
  const once = performance(p, { mode: 'once' }), all = performance(p), secs = ((all.totalTicks + waited(all, all.totalTicks)) / TPQ) * (60 / p.bpm), ns = once.events, C = ns.map((e) => e.cents), lo = ns[C.indexOf(Math.min(...C))], hi = ns[C.indexOf(Math.max(...C))];
  // maqam: what the sheet says, else what the notes say
  let maqam: Look['maqam'] = null; const said = maqamByName(p.maqam || ''), g = (said && judgePiece(p, { id: said.id })) || judgePiece(p); if (g) maqam = { id: said ? said.id : g.id, ar: said ? said.ar : g.ar, tonic: tonicKey(g.tonic), tonicAr: g.on, sure: !!said || g.level === 'sure' || g.level === 'likely', from: said ? 'sheet' : 'notes', p: Math.round(100 * g.p) / 100, level: g.level, root: g.rootAr, rootSure: g.lRoot === 'sure' };
  // the division of the beat
  const comp = p.meter[1] === 8 && p.meter[0] % 3 === 0 && p.meter[0] > 3, cnt = { t: 0, s: 0, e: 0, n: 0 }; p.measures.forEach((m) => m.notes.forEach((n) => { if (n.kind !== 'n') return; cnt.n++; if (n.tup) cnt.t++; else if (n.den >= 16) cnt.s++; else if (n.den === 8) cnt.e++; })); const r = (x: number) => x / Math.max(1, cnt.n); const sub: 1 | 2 | 3 | 4 = comp ? 3 : r(cnt.t) > 0.2 && cnt.t > cnt.s ? 3 : r(cnt.s) > 0.14 ? 4 : r(cnt.e) > 0.12 ? 2 : 1; const subWhy = comp ? 'النبضة نوار منقوط، فتُقسم ثلاثة' : sub === 3 ? 'فيها ثلاثيات كثيرة' : sub === 4 ? 'فيها دوبل كروش' : sub === 2 ? 'أغلبها كروش' : 'أغلبها نوار وما فوقه';
  // hard places: bars well above the rest of this very piece
  const mid = sorted[Math.floor(sorted.length / 2)] || 0, cut = Math.max(mid * 1.22, sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.22))] || 0, 0.12), runs: [number, number][] = []; tot.forEach((v, i) => { if (v < cut || v <= mid + 0.02) return; const l = runs[runs.length - 1]; if (l && i - l[1] <= 1 && i - l[0] < 4) l[1] = i; else runs.push([i, i]); });
  const say = (b: BarLoad): string => { const w: [number, string][] = [[b.speed * 0.36, Math.round(b.peak) + ' نغمات في الثانية على السرعة المكتوبة'], [b.leap * 0.13, b.big >= 12 ? 'قفزة ديوان أو أكثر' : 'قفزة واسعة'], [b.hand * 0.16, 'موضع بعيد عن رأس العود'], [b.cross * 0.1, 'تنقل كثير بين الأوتار'], [b.rhythm * 0.17, b.trip ? 'ثلاثية وسط تقسيم آخر' : b.synco ? 'نغمات تبدأ بين النبضات' : 'مدد متنوعة متجاورة'], [b.signs * 0.08, 'علامات عارضة خارج الدليل']]; const s = w.sort((x, y) => y[0] - x[0]).filter((x) => x[0] > 0.03).slice(0, 2).map((x) => x[1]); return s.join('، ') || 'أكثف من بقية المقطوعة'; };
  const hard = runs.map(([a, b]) => { let m = a; for (let i = a; i <= b; i++) if (tot[i] > tot[m]) m = i; return { from: a, to: b, v: Math.round(100 * Math.min(1, tot[m] * 1.45)), why: say(B[m]) }; }).sort((x, y) => y.v - x.v).slice(0, 6).sort((x, y) => x.from - y.from);
  const why = PART.map((k) => ({ ar: k.ar, v: Math.round(100 * (0.6 * mean(full.map((b) => b[k.k]).sort((a, b) => b - a).slice(0, q)) + 0.4 * mean(full.map((b) => b[k.k])))) })).sort((a, b) => b.v - a.v);
  return { v: LOOK_V, of: o.key, maqam, points, level, why, bpm: p.bpm, rate: Math.round((10 * ns.length) / Math.max(1, (once.totalTicks / TPQ) * (60 / p.bpm))) / 10, peak: Math.round(10 * Math.max(0, ...B.map((b) => b.peak))) / 10, dense: Math.round(10 * (full.map((b) => b.peak).sort((a, b) => a - b)[Math.floor(full.length * 0.8)] || 0)) / 10, meter: p.meter, groups: groupsOf(p), sub, subWhy, hard, bars: p.measures.length, notes: ns.length, secs: Math.round(secs), low: lo ? noteName(lo) : '', high: hi ? noteName(hi) : '', bar: tot.map((v) => Math.round(100 * v)) };
}
/** Every sign of the sheet that was read, counted: what it is, how many, and so many of it in words. */
type Count = [id: string, k: number, say: (k: number) => string];
function tally(p: Piece): Count[] {
  const all = p.measures.flatMap((m) => m.notes), c = (f: (x: Piece['measures'][0]['notes'][0]) => unknown) => all.filter(f).length, n = (id: string, k: number, one: string, two: string, few: string, many: string): Count[] => (k ? [[id, k, (k) => (k === 1 ? one : k === 2 ? two : k <= 10 ? k + ' ' + few : k + ' ' + many)]] : []);
  const by = (k: 'orn' | 'mark' | 'dyn' | 'hair') => { const M = new Map<string, number>(); all.forEach((x) => { if (x[k] && x[k] !== 'eh') M.set(x[k]!, (M.get(x[k]!) || 0) + 1); }); return [...M].sort((a, b) => b[1] - a[1]).map(([s, v]): Count => [s, v, (v) => (v > 1 ? SIGN_AR[s] + ' ×' + v : SIGN_AR[s])]); };
  let said = 0; const KY = keysOf(p); for (const [mi, m] of p.measures.entries()) { const now = new Map<string, number>(); for (const x of m.notes) { if (x.kind !== 'n') continue; const id = x.step! + x.oct, was = now.get(id) ?? KY[mi][x.step!] ?? 0; if ((x.acc ?? 0) !== was) said++; now.set(id, x.acc ?? 0); } }
  const tr = new Set(all.filter((x) => x.tup).map((x) => x.tup!.id)).size, words = [...new Set(p.measures.flatMap((m) => m.annot))].filter((a) => passesOf(a) || Object.keys(askOf(a)).length > 0);
  return [...n('key', Object.keys(p.key).length, 'علامة في الدليل', 'علامتان في الدليل', 'علامات في الدليل', 'علامة في الدليل'), ...p.measures.flatMap((m, i): Count[] => (m.key ? [['turn' + i, 1, () => 'دليل جديد من المازورة ' + (i + 1)]] : [])), ...n('acc', said, 'علامة تحويل عارضة', 'علامتا تحويل عارضتان', 'علامات تحويل عارضة', 'علامة تحويل عارضة'), ...n('rest', c((x) => x.kind === 'r'), 'سكتة', 'سكتتان', 'سكتات', 'سكتة'), ...n('tie', c((x) => x.tie), 'رباط', 'رباطان', 'أربطة', 'رباطاً'), ...n('slur', c((x) => x.slur === 'a' || x.slur === 'az'), 'قوس', 'قوسان', 'أقواس', 'قوساً'), ...n('tup', tr, 'ثلاثية', 'ثلاثيتان', 'ثلاثيات', 'ثلاثية'), ...n('grace', all.reduce((a, x) => a + (x.grace?.length || 0), 0), 'نغمة زخرفية صغيرة', 'نغمتان زخرفيتان صغيرتان', 'نغمات زخرفية صغيرة', 'نغمة زخرفية صغيرة'), ...by('orn'), ...by('mark'), ...by('dyn'), ...by('hair'), ...n('pick', c((x) => x.pick), 'اتجاه ريشة', 'اتجاها ريشة', 'اتجاهات ريشة', 'اتجاه ريشة'), ...n('rep', p.measures.filter((m) => m.re).length, 'إعادة', 'إعادتان', 'إعادات', 'إعادة'), ...words.map((w): Count => [w, 1, () => (/^(al )?segno$/i.test(w) ? 'علامة المرجع' : w)])];
}
/** What the player compares with the original. */
export const signsIn = (p: Piece): string[] => [...new Set(tally(p).map(([, k, say]) => say(k)))];
export interface Newer { /** bars of the new reading whose notes are not in the old one, from 0 */ bars: number[]; /** bars of the old one that the new one has not */ gone: number; /** signs that only the new one has, or as many as it has more; and the other way round */ more: string[]; less: string[] }
/** What a new reading of the same sheet says that the one in use does not. Null when both say the same. */
export function newer(was: Piece, now: Piece): Newer | null {
  const of = (p: Piece) => p.measures.map((m) => m.notes.map((n) => [n.kind, n.step, n.oct, n.acc ?? 0, n.ticks].join()).join(' ')), A = of(was), B = of(now), n = A.length, W = B.length + 1, L = new Uint16Array((n + 1) * W); for (let i = n - 1; i >= 0; i--) for (let j = W - 2; j >= 0; j--) L[i * W + j] = A[i] === B[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
  const bars: number[] = []; let i = 0, j = 0; while (j < W - 1) { if (i < n && A[i] === B[j]) { i++; j++; } else if (i < n && L[(i + 1) * W + j] >= L[i * W + j + 1]) i++; else bars.push(j++); }
  const a = tally(was), b = tally(now), over = (x: Count[], y: Count[]) => x.flatMap(([id, k, say]) => { const d = k - (y.find((q) => q[0] === id)?.[1] || 0); return d > 0 ? [say(d)] : []; }), more = over(b, a), less = over(a, b), gone = Math.max(0, n - (W - 1)); return bars.length || gone || more.length || less.length ? { bars, gone, more, less } : null;
}
