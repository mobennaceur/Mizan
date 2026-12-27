/* Training of the ear: questions with one right answer, made from the table of ajnas and maqamat and from the library of rhythms. A round goes from wide distances to narrow ones, so its end says how fine the ear is.
   Nothing here is a grade of the playing: the answers of the ear are kept apart from the films. */
import type { QuizId } from './course.ts';
import { type Iqa, cycleTicks, rhythmById, toQuarterBpm } from './iqa.ts';
import { type MaqamInfo, type SysId, MAQAMS, ORD, distance, jinsById, marksAr, maqamInfo, scale } from './maqam.ts';
import { median } from './dsp.ts';

/** One note: its pitch in cents above MIDI note 0, when it begins and how long it lasts, in seconds. */
export interface Tone { c: number; at: number; d: number }
export interface Opt { id: string; ar: string }
export interface Ask { kind: QuizId; say: string; /** what is heard */ tones: Tone[]; beat?: { id: string; bpm: number; cycles: number }; opts: Opt[]; right: string; /** said after the answer */ tell: string; /** the distance the question turns on, in cents */ size?: number; /** a note that is moved until it stands on another one: where it belongs and where it begins */ tune?: { want: number; from: number }; /** what each answer would have sounded like */ like?: Record<string, Tone[]> }
export interface Round { n: number; /** right answers that are asked for */ need: number; /** in words */ ar: string }
export const ROUNDS: Record<QuizId, Round> = {
  updown: { n: 12, need: 10, ar: '10 إجابات صحيحة من 12' }, gap: { n: 10, need: 8, ar: '8 إجابات صحيحة من 10' }, tune: { n: 6, need: 0, ar: 'فرق وسطه 10 سنتات أو أقل في 6 نغمات' }, jins: { n: 10, need: 8, ar: '8 إجابات صحيحة من 10' },
  degree: { n: 10, need: 8, ar: '8 إجابات صحيحة من 10' }, odd: { n: 10, need: 7, ar: '7 إجابات صحيحة من 10' }, iqa: { n: 10, need: 8, ar: '8 إجابات صحيحة من 10' }, maqam: { n: 10, need: 8, ar: '8 إجابات صحيحة من 10' },
};
/** A median error up to this many cents passes the matching of notes. */
export const MATCH = 10;
const UP = [200, 150, 100, 75, 60, 50, 40, 35, 30, 25, 20, 20], OFF = [45, 40, 35, 30, 30, 25, 25, 20, 20, 15];
const EASY = ['rast', 'hijaz', 'kurd', 'ajam'], ALL = ['rast', 'bayati', 'hijaz', 'nahawand', 'kurd', 'ajam', 'saba', 'sikah'];
const BEATS = [['maqsum', 'malfuf', 'samai_thaqil', 'waltz'], ['maqsum', 'baladi', 'saidi', 'malfuf', 'ayyub', 'masmudi_kabir'], ['baladi', 'saidi', 'maqsum', 'chiftetelli', 'samai_thaqil', 'dawr_hindi', 'aqsaq', 'jurjina']];
const FIRST = ['rast', 'hijaz', 'nahawand', 'kurd'], MORE = ['rast', 'bayati', 'hijaz', 'nahawand', 'kurd', 'ajam', 'saba', 'huzam', 'nawaathar', 'hijazkar'];
type Rand = () => number; const pick = <T,>(L: T[], r: Rand): T => L[Math.min(L.length - 1, Math.floor(r() * L.length))], mix = <T,>(L: T[], r: Rand): T[] => { const a = L.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** The right one and three others, always in the order of the table, so that the place on the page gives nothing away. */
const four = (right: string, L: string[], r: Rand): string[] => { const o = mix(L.filter((x) => x !== right), r).slice(0, 3); return L.filter((x) => x === right || o.includes(x)); };
/** A comfortable note to stand on: from G below to F above the third string. */
const ground = (r: Rand) => pick([4300, 4500, 4800, 5000, 5200, 5300], r), line = (L: number[], step = 0.42, at = 0, last = 1.1): Tone[] => L.map((c, i) => ({ c, at: at + i * step, d: i === L.length - 1 ? last : step + 0.08 }));
const jinsLine = (id: string, c0: number, sys: SysId): number[] => { const J = jinsById(id).c[sys].slice(0, 5); return [...J, ...J.slice(0, -1).reverse()].map((x) => c0 + x); };
const scaleOf = (m: MaqamInfo, c0: number, sys: SysId, d: 'up' | 'down' = 'up') => scale(m, d, sys).map((x) => c0 + x.cents);
/** The strokes of a rhythm in words: "دم، تك، سكتة، تك، دم، سكتة، تك، سكتة". */
export function strokesOf(r: Iqa): string { const s = Math.round(24 / r.slot), g = s > 1 && r.base.length % s === 0 && [...r.base].every((c, i) => i % s === 0 || c === '.') ? [...r.base].filter((_, i) => i % s === 0) : [...r.base]; return g.map((c) => (c === 'D' ? 'دم' : 'TKS'.includes(c) ? 'تك' : c === '.' ? 'سكتة' : 'كا')).join('، '); }

export interface Ctx { sys?: SysId; /** the maqam in which degrees are asked */ maqam?: MaqamInfo }
/** The question number i (from 0) of a round. The same chance numbers give the same question. */
export function askOf(kind: QuizId, i: number, r: Rand, x: Ctx = {}): Ask {
  const sys = x.sys || 'q24';
  if (kind === 'updown') { const s = UP[i % UP.length], c = ground(r) + Math.round(r() * 10) * 10, up = r() < 0.5; return { kind, say: 'أين النغمة الثانية من الأولى؟', tones: line([c, c + (up ? s : -s)], 0.95, 0, 1.4), opts: [{ id: 'up', ar: 'أعلى' }, { id: 'down', ar: 'أخفض' }], right: up ? 'up' : 'down', size: s, tell: 'الثانية ' + (up ? 'أعلى' : 'أخفض') + ' بـ ' + s + ' سنتاً' + (s === 200 ? '، صوت كامل' : s === 150 ? '، ثلاثة أرباع الصوت' : s === 100 ? '، نصف صوت' : s === 50 ? '، ربع صوت' : '') + '.', like: { up: line([c, c + s], 0.95, 0, 1.4), down: line([c, c - s], 0.95, 0, 1.4) } }; }
  if (kind === 'gap') { const Q = [2, 3, 4, 6], q = i < 4 ? [2, 4, 3, 6][Math.floor(r() * 4)] : pick(Q, r), c = ground(r), down = i > 4 && r() < 0.5, seq = (k: number) => line(down ? [c + k * 50, c] : [c, c + k * 50], 0.95, 0, 1.4); return { kind, say: 'كم بين النغمتين؟', tones: seq(q), opts: Q.map((k) => ({ id: String(k), ar: distance(k).ar })), right: String(q), size: q * 50, tell: distance(q).ar + '، ' + q * 50 + ' سنتاً' + ({ 2: ': كما بين مي وفا', 3: ': كما بين ري ومي نصف بيمول', 4: ': كما بين ري ومي', 6: ': كما بين مي بيمول وفا دييز، وهو لون الحجاز' } as Record<number, string>)[q] + '.', like: Object.fromEntries(Q.map((k) => [String(k), seq(k)])) }; }
  if (kind === 'tune') { const c = ground(r) + Math.round(r() * 12) * 25, off = (r() < 0.5 ? -1 : 1) * (25 + Math.round(r() * 45)); return { kind, say: 'حرّك الثانية حتى تطابق الأولى', tones: [{ c, at: 0, d: 2 }], opts: [], right: '', tell: '', tune: { want: c, from: c + off } }; }
  if (kind === 'jins') { const L = i < 4 ? EASY : ALL, id = pick(L, r), c = ground(r), J = jinsById(id), o = four(id, L, r); return { kind, say: 'أي جنس تسمع؟', tones: line(jinsLine(id, c, sys)), opts: o.map((k) => ({ id: k, ar: jinsById(k).ar })), right: id, tell: J.ar + ': ' + J.q.slice(0, 4).map((q) => distance(q).ar).join('، ') + '. ' + J.ear, like: Object.fromEntries(o.map((k) => [k, line(jinsLine(k, c, sys))])) }; }
  if (kind === 'degree') { const m = x.maqam || maqamInfo('rast')!, c = ground(r), S = scaleOf(m, c, sys), k = 1 + Math.floor(r() * 7); const T = line(S, 0.3, 0, 0.6); return { kind, say: 'سمعت سلّم ' + m.ar + '، ثم نغمة منه. أي درجة هي؟', tones: [...T, { c: S[0], at: 3.1, d: 0.9 }, { c: S[k], at: 4.3, d: 1.6 }], opts: ORD.slice(1).map((ar, j) => ({ id: String(j + 1), ar })), right: String(k), tell: 'الدرجة ' + ORD[k] + '.', like: Object.fromEntries(S.slice(1).map((v, j) => [String(j + 1), [{ c: S[0], at: 0, d: 0.9 }, { c: v, at: 1.1, d: 1.6 }]])) }; }
  if (kind === 'odd') { const m = x.maqam || maqamInfo('nahawand')!, c = ground(r), S = scaleOf(m, c, sys), k = 1 + Math.floor(r() * 6), s = OFF[i % OFF.length], up = r() < 0.5, B = S.map((v, j) => (j === k ? v + (up ? s : -s) : v)); return { kind, say: 'السلّم مرتين: أي درجة انحرفت في الثانية؟', tones: [...line(S, 0.36, 0, 0.7), ...line(B, 0.36, 3.6, 0.9)], opts: ORD.slice(1, 7).map((ar, j) => ({ id: String(j + 1), ar })), right: String(k), size: s, tell: ORD[k] + ' كانت ' + (up ? 'أعلى' : 'أخفض') + ' من موضعها بـ ' + s + ' سنتاً.' }; }
  if (kind === 'iqa') { const L = i < 3 ? BEATS[0] : i < 7 ? BEATS[1] : BEATS[2], id = pick(L, r), R = rhythmById(id)!, sec = (cycleTicks(R) / 48) * (60 / toQuarterBpm(R, R.tempo[2])), n = Math.max(1, Math.round(6 / sec)); return { kind, say: 'أي إيقاع تسمع؟', tones: [], beat: { id, bpm: R.tempo[2], cycles: Math.max(2, Math.min(4, n)) }, opts: four(id, L, r).map((k) => ({ id: k, ar: rhythmById(k)!.ar })), right: id, tell: R.ar + ' (' + R.meter.join('/') + '): ' + strokesOf(R) + '.' }; }
  const L = i < 4 ? FIRST : MORE, id = pick(L, r), m = maqamInfo(id)!, c = ground(r), o = four(id, L, r), song = (q: string) => { const M = maqamInfo(q)!, U = scaleOf(M, c, sys), D = scaleOf(M, c, sys, 'down'); return line([U[0], U[1], U[2], U[3], U[4], U[5], U[6], U[7], D[6], D[5], D[4], D[3], D[2], D[1], D[0]], 0.34); };
  return { kind, say: 'أي مقام تسمع؟', tones: song(id), opts: o.map((k) => ({ id: k, ar: maqamInfo(k)!.ar })), right: id, tell: m.ar + '. علاماته: ' + marksAr(m) + '.', like: Object.fromEntries(o.map((k) => [k, song(k)])) };
}
/** How long the question sounds, in seconds. */
export const lengthOf = (a: Ask): number => Math.max(0, ...a.tones.map((t) => t.at + t.d));

export interface Said { /** what was answered, or how far the note stood from its place, in cents */ pick: string; off?: number }
export interface Result { ts: number; unit: string; kind: QuizId; maqam?: string; n: number; right: number; /** the finest distance that was still heard, or the median error, in cents */ v: number | null; pass: boolean; /** what was taken for what */ miss: [want: string, got: string][] }
/** What a round shows. The finest distance is the smallest one above which at most one answer went wrong. */
export function sumUp(unit: string, A: Ask[], S: Said[], ts = Date.now(), maqam?: string): Result {
  const kind = A[0].kind, R = ROUNDS[kind], n = S.length; if (kind === 'tune') { const off = S.map((s) => Math.abs(s.off ?? 99)), v = Math.round(median(off) * 10) / 10; return { ts, unit, kind, n, right: off.filter((o) => o <= MATCH).length, v, pass: n >= R.n && v <= MATCH, miss: [] }; }
  const ok = S.map((s, i) => s.pick === A[i].right), right = ok.filter(Boolean).length; let v: number | null = null; if (A.every((a) => a.size != null) && kind !== 'gap') { const by = A.map((a, i) => ({ s: a.size!, ok: ok[i] })).slice(0, n).sort((a, b) => b.s - a.s); let bad = 0; for (const q of by) { if (!q.ok && ++bad > 1) break; if (q.ok) v = q.s; } }
  return { ts, unit, kind, ...(maqam ? { maqam } : {}), n, right, v, pass: n >= R.n && right >= R.need, miss: S.flatMap((s, i) => (ok[i] ? [] : [[A[i].right, s.pick] as [string, string]])) };
}
/** What the answers of the last rounds were mixed up with, the most frequent first. */
export function mixedUp(L: Result[], kinds: QuizId[] = ['jins', 'maqam', 'iqa', 'gap']): { a: string; b: string; n: number; kind: QuizId }[] { const m = new Map<string, { a: string; b: string; n: number; kind: QuizId }>(); L.filter((r) => kinds.includes(r.kind)).forEach((r) => r.miss.forEach(([w, g]) => { const [a, b] = [w, g].sort(), k = r.kind + a + b, q = m.get(k); if (q) q.n++; else m.set(k, { a, b, n: 1, kind: r.kind }); })); return [...m.values()].filter((x) => x.n > 1).sort((x, y) => y.n - x.n); }
export const nameOf = (kind: QuizId, id: string): string => (kind === 'jins' ? jinsById(id)?.ar : kind === 'maqam' ? MAQAMS.find((m) => m.id === id)?.ar : kind === 'iqa' ? rhythmById(id)?.ar : kind === 'gap' ? distance(+id).ar : '') || id;
