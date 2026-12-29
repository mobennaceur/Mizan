/* Progress over saved takes: compact records, sub-skills, trends, tempo reached, bars and faults followed from one take to the next,
   and the comparison of any two takes. Pure functions over what the archive holds, never over memories. */
import { type BodyReport, type FactId, factOf } from './body.ts';
import type { CritId } from './criteria.ts';
import type { Mark } from './levels.ts';
import { mean } from './dsp.ts';
import { type Assessment, type Extra, type Summary, type TempoPoint, astray } from './assess.ts';
import { type Finding, keyOf } from './errors.ts';

/** One row per note: [bar, level, time level, pitch level, length level, deviation ms, cents, early lift ms, flags, seconds, loudness in dB against the middle of the take].
    flags: 1 not heard, 2 another pitch, 4 softened judgement, 8 fell silent before its time (since version 4 of the record), 16 not attempted. The last one, since version 4.12, is how fast the note died while it was held, in dB a second. Same layout as version 2, so old takes stay readable. */
export type Row = [number, number, number, number | null, number | null, number | null, number | null, number | null, number, number | null, (number | null)?, (number | null)?];
export interface TakeRec {
  id: string; ts: number; pid: string; title: string; text: string; plan: any; nm: number; bpm: number; bpmGiven: number; clicksFound: boolean; tuning: number; duration: number;
  file: string; vid: string | null; acc: string; sm: any; sk: Parts | null; n: Row[]; heard: Record<string, string>; upd?: number;
  v?: number; ex?: Extra[]; tp?: TempoPoint[]; fd?: Finding[]; q?: Assessment['quality']; shift?: number; hands?: any; /** what the film showed of the way the player sits and moves (body.ts) */ body?: BodyReport | null; drill?: string | null; coach?: any; review?: any; off?: number; spt?: number; kor?: number; ho?: Record<string, number>;
  /** measured from the sound; the hands were still being looked at when this was written */ half?: number; /** the player's own word on the direction of a stroke */ fix?: Record<string, 'd' | 'u' | 'n'>; /** the player says that this is the piece, though little of it agrees */ sure?: number; /** what the thirteen criteria gave, worked out once and kept (levels.ts) */ mk?: Mark;
}
export interface Parts { acc: number | null; pitch: number | null; timing: number | null; hold: number | null; done: number | null; steady?: number | null }
export const SKILLS: { key: keyof Parts; ar: string; hint: string }[] = [
  { key: 'acc', ar: 'سلامة النغمات', hint: 'نغمات عُزفت كما كُتبت' }, { key: 'pitch', ar: 'دقة الطبقة', hint: 'قرب النغمة من موضعها بالسنت' }, { key: 'timing', ar: 'التوقيت', hint: 'وقوع النقرة في وقتها' },
  { key: 'steady', ar: 'ثبات السرعة', hint: 'النبض نفسه من الأول إلى الآخر' }, { key: 'hold', ar: 'مدة النغمة', hint: 'بقاء الإصبع حتى النقرة التالية' }, { key: 'done', ar: 'اكتمال العزف', hint: 'نغمات لم تضع' },
];
const rd = (v: number | null | undefined, k = 1) => (v == null ? null : Math.round(v * k) / k);
export function compact(r: Assessment): { n: Row[]; heard: Record<string, string>; ho: Record<string, number> } {
  const heard: Record<string, string> = {}, ho: Record<string, number> = {};
  const n = r.notes.map((o, i): Row => { if (o.wrong) { heard[i] = o.heard; ho[i] = o.heardOff; } return [o.mi, o.lc, o.lt, o.lp, o.lh, rd(o.dev), rd(o.rel), rd(o.lead), (o.miss ? 1 : 0) | (o.wrong ? 2 : 0) | (o.cap ? 4 : 0) | (o.cut ? 8 : 0) | (o.unplayed ? 16 : 0), rd(o.t, 1000), rd(o.level, 10), o.fall ?? null]; });
  return { n, heard, ho };
}
export function partsOf(s: Summary): Parts { return { acc: s.acc, pitch: s.pitch, timing: s.timing, hold: s.hold, done: s.done, steady: s.steady }; }
export function partsOfRows(n: Row[]): Parts | null {
  const a = n.filter((r) => !(r[8] & 16)), N = a.length; if (!N) return null; let miss = 0, wrong = 0; const lt: number[] = [], lp: number[] = [], lh: number[] = [];
  a.forEach((r) => { if (r[8] & 1) { miss++; return; } lt.push(r[2]); if (r[8] & 2) { wrong++; return; } if (r[3] != null) lp.push(r[3]); if (r[4] != null) lh.push(r[4]); });
  const sc = (q: number[]) => (q.length ? Math.round(100 * (1 - mean(q) / 4)) : null); return { acc: Math.round(100 * (1 - (miss + wrong) / N)), pitch: sc(lp), timing: sc(lt), hold: sc(lh), done: Math.round(100 * (1 - miss / N)), steady: null };
}
/** A report made before takes were checked may stand against the sheet of another piece, and its numbers say so. Null where the piece agrees, where the player says that it is the piece, and for exercises. */
export function alien(t: TakeRec): { heard: number; agree: number } | null {
  if (t.sure || t.drill || !t.n?.length || typeof t.q?.plucks !== 'number' || typeof t.q.matched !== 'number') return null; const seen = t.n.filter((r) => !(r[8] & 16)); return astray(t.n.length, seen.length, seen.filter((r) => !(r[8] & 3)).length, t.q.plucks, t.q.matched);
}
export const partsOfTake = (r: TakeRec): Parts | null => r.sk || (r.n ? partsOfRows(r.n) : null);

/** The result of a take, 0 to 100. The criteria of the evaluation (criteria.ts) put their weighted total here; without them it is the grade of the notes. */
export const totals: { of: (t: TakeRec) => number | null; /** the weight of each criterion, told by criteria.ts */ w: Partial<Record<CritId, number>> } = { of: (t) => t.sm?.score ?? null, w: {} };
const tot = (t: TakeRec): number => totals.of(t) ?? 0;
export { tot as totalOf };
/** Takes from before version 4 of the record did not hear a note that falls silent too early. What was measured otherwise then is not set against what is measured now. */
export const CHANGED: CritId[] = ['moves', 'clean', 'other'];
export const alike = (a: Pick<TakeRec, 'v'>, b: Pick<TakeRec, 'v'>): boolean => (a.v || 0) >= 4 === (b.v || 0) >= 4;
/** The results of two takes on the same footing: the totals, or where they were measured in different ways the mean of the criteria that were measured alike. */
export function onePair(a: TakeRec, b: TakeRec): [number, number] { if (alike(a, b) || !a.mk || !b.mk) return [tot(a), tot(b)]; let s = 0, x = 0, y = 0; for (const [id, w] of Object.entries(totals.w) as [CritId, number][]) { const p = a.mk.c[id], q = b.mk.c[id]; if (CHANGED.includes(id) || p == null || q == null) continue; s += w; x += w * p; y += w * q; } return s ? [Math.round(x / s), Math.round(y / s)] : [tot(a), tot(b)]; }
const gain = (a: TakeRec, b: TakeRec): number => { const [x, y] = onePair(a, b); return y - x; };

/* ---------- lines over time ---------- */
export const DAY = 86400000;
/** `c:` and the name of a criterion: its value in that take. */
export type Metric = 'score' | 'bpm' | keyof Parts | `c:${CritId}` | /** what the picture showed of a habit */ `b:${FactId}`;
export const valueOf = (r: TakeRec, m: Metric): number | null => (m.startsWith('b:') ? factOf(r.body, m.slice(2) as FactId)?.v ?? null : m.startsWith('c:') ? r.mk?.c[m.slice(2) as CritId] ?? null : m === 'score' ? totals.of(r) : m === 'bpm' ? r.bpm : (partsOfTake(r) as any)?.[m] ?? null);
export interface Point { id: string; ts: number; v: number; bpm: number; pid: string }
export function series(recs: TakeRec[], o: { pid?: string | null; days?: number; metric?: Metric; now?: number } = {}): Point[] {
  const now = o.now || Date.now(); return recs.filter((r) => !r.drill && (!o.pid || r.pid === o.pid) && (!o.days || r.ts >= now - o.days * DAY)).sort((a, b) => a.ts - b.ts).map((r) => ({ id: r.id, ts: r.ts, v: valueOf(r, o.metric || 'score')!, bpm: r.bpm, pid: r.pid })).filter((p) => p.v != null);
}
export function trend(p: { v: number }[]) {
  const n = p.length; if (!n) return { n: 0, last: null as number | null, first: null as number | null, recent: null as number | null, delta: null as number | null, best: null as number | null };
  const best = Math.max(...p.map((q) => q.v)); if (n < 2) return { n, last: p[0].v, first: p[0].v, recent: p[0].v, delta: null, best };
  const k = Math.max(1, Math.min(3, Math.floor(n / 2))), a = mean(p.slice(0, k).map((q) => q.v)), b = mean(p.slice(-k).map((q) => q.v)); return { n, last: p[n - 1].v, first: Math.round(a), recent: Math.round(b), delta: Math.round(b - a), best };
}
/** Best score reached at each tempo of a piece, the highest tempo already mastered and the next one to try. */
export function ladder(recs: TakeRec[], pid: string, goal = 85) {
  const by = new Map<number, { bpm: number; best: number; n: number; last: number }>();
  recs.filter((r) => r.pid === pid && !r.drill && r.sm).sort((a, b) => a.ts - b.ts).forEach((r) => { const b = Math.round(r.bpm / 5) * 5, q = by.get(b) || { bpm: b, best: 0, n: 0, last: 0 }; q.n++; q.best = Math.max(q.best, tot(r)); q.last = tot(r); by.set(b, q); });
  const rungs = [...by.values()].sort((a, b) => a.bpm - b.bpm), ok = rungs.filter((q) => q.best >= goal), top = ok.length ? ok[ok.length - 1].bpm : null; return { rungs, top, next: top == null ? null : top + 5, goal };
}

/* ---------- bars followed over takes ---------- */
interface BarStat { mi: number; n: number; mean: number; max: number; faulty: boolean; miss: number; wrong: number; lt: number; lp: number; lh: number; dev: number; rel: number }
const statOf = (mi: number, a: Row[]): BarStat => { const av = (v: (number | null)[]) => { const q = v.filter((x): x is number => x != null); return q.length ? mean(q) : 0; }, m = mean(a.map((x) => x[1])), mx = Math.max(...a.map((x) => x[1])), ok = a.filter((x) => !(x[8] & 1)); return { mi, n: a.length, mean: m, max: mx, faulty: mx >= 3 || m >= 1.25, miss: a.filter((x) => x[8] & 1).length, wrong: a.filter((x) => x[8] & 2).length, lt: av(ok.map((x) => x[2])), lp: av(ok.map((x) => x[3])), lh: av(ok.map((x) => x[4])), dev: av(ok.map((x) => x[5])), rel: av(ok.map((x) => x[6])) }; };
export function barStats(r: TakeRec): Map<number, BarStat> { const g = new Map<number, Row[]>(); r.n.forEach((x) => { if (x[8] & 16) return; const a = g.get(x[0]); if (a) a.push(x); else g.set(x[0], [x]); }); return new Map([...g].map(([mi, a]) => [mi, statOf(mi, a)])); }
/** The same over a run of bars. Null where nothing of it was played. */
export function rangeStat(r: TakeRec, from: number, to: number): BarStat | null { const a = r.n.filter((x) => !(x[8] & 16) && x[0] >= from && x[0] <= to); return a.length ? statOf(from, a) : null; }
export function causeText(b: BarStat): string {
  if (b.wrong * 2 >= b.n) return 'نغمات تخالف المكتوب'; if (b.miss * 2 >= b.n) return 'نغمات لم تُسمع'; const c = ([['t', b.lt], ['p', b.lp], ['h', b.lh]] as [string, number][]).sort((x, y) => y[1] - x[1])[0]; if (c[1] < 0.8) return b.wrong ? 'نغمة تخالف المكتوب' : b.miss ? 'نغمة لم تُسمع' : 'أخطاء متفرقة';
  return c[0] === 't' ? (Math.abs(b.dev) < 15 ? 'توقيت غير منتظم' : (b.dev < 0 ? 'استعجال بنحو ' : 'تأخر بنحو ') + Math.abs(Math.round(b.dev)) + ' مللي ثانية') : c[0] === 'p' ? (Math.abs(b.rel) < 10 ? 'طبقة غير ثابتة' : 'طبقة ' + (b.rel > 0 ? 'أعلى' : 'أخفض') + ' بنحو ' + Math.abs(Math.round(b.rel)) + ' سنتًا') : 'رفع الإصبع قبل أوانه';
}
export type SpotState = 'rep' | 'new' | 'imp' | 'fix';
export const SPOT_AR: Record<SpotState, string> = { rep: 'يتكرر', new: 'جديد', imp: 'يتحسن', fix: 'صُحّح' };
export interface Spot { mi: number; state: SpotState; seen: number; bad: number; clean: number; cause: string; trail: number[]; weight: number; lastId: string }
/** Every bar that was ever weak in a piece: weak again, weak for the first time, clean once since, or clean twice in a row. */
export function spots(recs: TakeRec[], pid: string): Spot[] {
  const mine = recs.filter((r) => r.pid === pid && !r.drill && r.n && r.n.length).sort((a, b) => a.ts - b.ts); if (!mine.length) return []; const nm = mine[mine.length - 1].nm, per = mine.filter((r) => r.nm === nm).map((r) => ({ id: r.id, st: barStats(r) })), bars = new Set<number>(); per.forEach((p) => p.st.forEach((b, mi) => { if (b.faulty) bars.add(mi); }));
  const out: Spot[] = []; bars.forEach((mi) => { const s = per.filter((p) => p.st.has(mi)).map((p) => ({ id: p.id, b: p.st.get(mi)! })), f = s.map((x) => x.b.faulty), bad = f.filter(Boolean).length; let clean = 0; for (let i = f.length - 1; i >= 0 && !f[i]; i--) clean++; const last = s.slice().reverse().find((x) => x.b.faulty)!; const state: SpotState = f[f.length - 1] ? (bad === 1 ? 'new' : 'rep') : clean >= 2 ? 'fix' : 'imp'; let w = state === 'rep' ? 2 : state === 'new' ? 1 : 0; s.forEach((x, i) => { if (x.b.faulty) w += 1 + i / s.length; }); out.push({ mi, state, seen: s.length, bad, clean, cause: causeText(last.b), trail: s.map((x) => Math.round(x.b.mean * 100) / 100), weight: w, lastId: s[s.length - 1].id }); });
  const o = { rep: 0, new: 1, imp: 2, fix: 3 }; return out.sort((a, b) => o[a.state] - o[b.state] || b.weight - a.weight || a.mi - b.mi);
}

/* ---------- faults followed over takes ---------- */
export interface Fault { key: string; title: string; kind: string; state: SpotState; seen: number; bad: number; last: Finding; firstTs: number; lastTs: number; pid: string }
/** Follows each kind of fault (a move between two notes, the pitch of one note, an open string...) through the takes of a piece. */
export function faults(recs: TakeRec[], pid?: string | null): Fault[] {
  const byPiece = new Map<string, TakeRec[]>(); recs.filter((r) => !r.drill && r.fd && (!pid || r.pid === pid)).sort((a, b) => a.ts - b.ts).forEach((r) => byPiece.set(r.pid, [...(byPiece.get(r.pid) || []), r])); const out: Fault[] = [];
  byPiece.forEach((mine, p) => { const keys = new Map<string, Finding>(); mine.forEach((r) => r.fd!.forEach((f) => keys.set(keyOf(f), f)));
    keys.forEach((f, key) => { const has = mine.map((r) => r.fd!.some((x) => keyOf(x) === key)), i0 = has.indexOf(true), h = has.slice(i0), bad = h.filter(Boolean).length; let clean = 0; for (let i = h.length - 1; i >= 0 && !h[i]; i--) clean++; const li = has.lastIndexOf(true); out.push({ key, title: f.title, kind: f.kind, state: clean === 0 ? (bad === 1 ? 'new' : 'rep') : clean >= 2 ? 'fix' : 'imp', seen: h.length, bad, last: f, firstTs: mine[i0].ts, lastTs: mine[li].ts, pid: p }); }); });
  const o = { rep: 0, new: 1, imp: 2, fix: 3 }; return out.sort((a, b) => o[a.state] - o[b.state] || b.bad - a.bad || b.lastTs - a.lastTs);
}

/* ---------- two takes side by side ---------- */
export interface Compare { a: TakeRec; b: TakeRec; score: number; bpm: number; skills: { key: keyof Parts; ar: string; a: number | null; b: number | null; d: number | null }[]; better: { mi: number; cause: string }[]; worse: { mi: number; cause: string }[]; same: { mi: number; cause: string }[]; fixed: Finding[]; again: Finding[]; fresh: Finding[]; comparable: boolean }
/** a = the earlier take, b = the later one. */
export function compare(x: TakeRec, y: TakeRec): Compare {
  const [a, b] = x.ts <= y.ts ? [x, y] : [y, x], pa = partsOfTake(a), pb = partsOfTake(b), sa = barStats(a), sb = barStats(b), better: Compare['better'] = [], worse: Compare['worse'] = [], same: Compare['same'] = [], comparable = a.pid === b.pid && a.nm === b.nm;
  if (comparable) sb.forEach((q, mi) => { const p = sa.get(mi); if (!p) return; if (p.faulty && !q.faulty) better.push({ mi, cause: causeText(p) }); else if (!p.faulty && q.faulty) worse.push({ mi, cause: causeText(q) }); else if (p.faulty && q.faulty) same.push({ mi, cause: causeText(q) }); });
  const fa = a.fd || [], fb = b.fd || [], ka = new Set(fa.map(keyOf)), kb = new Set(fb.map(keyOf)), srt = (q: { mi: number; cause: string }[]) => q.sort((m, n) => m.mi - n.mi);
  return { a, b, score: gain(a, b), bpm: b.bpm - a.bpm, skills: SKILLS.map((s) => { const u = (pa as any)?.[s.key] ?? null, v = (pb as any)?.[s.key] ?? null; return { key: s.key, ar: s.ar, a: u, b: v, d: u == null || v == null ? null : v - u }; }), better: srt(better), worse: srt(worse), same: srt(same), fixed: a.fd && b.fd ? fa.filter((f) => !kb.has(keyOf(f))) : [], again: fb.filter((f) => ka.has(keyOf(f))), fresh: a.fd && b.fd ? fb.filter((f) => !ka.has(keyOf(f))) : [], comparable };
}
/** Place of a take in the history of its piece: against the first one, the one before, and the best. */
export function standing(recs: TakeRec[], id: string) {
  const r = recs.find((q) => q.id === id); if (!r) return null; const mine = recs.filter((q) => q.pid === r.pid && !q.drill && q.sm && q.ts <= r.ts).sort((a, b) => a.ts - b.ts), i = mine.findIndex((q) => q.id === id); if (i < 0) return null; const prev = mine[i - 1] || null, first = mine[0], sc = tot(r);
  return { n: i + 1, first: i === 0, vsFirst: i ? gain(first, r) : null, vsPrev: prev ? gain(prev, r) : null, best: i > 0 && sc > Math.max(...mine.slice(0, i).map(tot)), prev, start: first };
}
export interface PieceLine { pid: string; title: string; n: number; last: number; best: number; top: number | null; ts: number; first: number }
export function byPiece(recs: TakeRec[]): PieceLine[] {
  const m = new Map<string, TakeRec[]>(); recs.filter((r) => !r.drill && r.sm).sort((a, b) => a.ts - b.ts).forEach((r) => m.set(r.pid, [...(m.get(r.pid) || []), r]));
  return [...m.entries()].map(([pid, a]) => ({ pid, title: a[a.length - 1].title, n: a.length, last: tot(a[a.length - 1]), best: Math.max(...a.map(tot)), top: ladder(a, pid).top, ts: a[a.length - 1].ts, first: tot(a[0]) })).sort((a, b) => b.ts - a.ts);
}

/* ---------- practice log ---------- */
export type SessionKind = 'tuner' | 'metro' | 'rhythm' | 'play' | 'train' | 'drill' | 'maqam' | 'take' | 'coach' | 'ear';
export const SESSION_AR: Record<SessionKind, string> = { tuner: 'دوزان', metro: 'مترونوم', rhythm: 'إيقاع', play: 'عزف مع المقطوعة', train: 'تكرار مقطع', maqam: 'تدريب مقام', drill: 'تمرين', take: 'تحليل تسجيل', coach: 'حديث مع المدرب', ear: 'تدريب الأذن' };
export interface Session { id: string; ts: number; sec: number; kind: SessionKind; label: string; pid?: string | null; bpm?: number | null; ref?: string | null; upd?: number }
const dayOf = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export function practice(ss: Session[], now = Date.now()) {
  const days = new Map<number, number>(); ss.forEach((s) => { const d = dayOf(s.ts); days.set(d, (days.get(d) || 0) + s.sec); }); const today = dayOf(now), week = Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - (6 - i)); return { ts: d.getTime(), sec: days.get(dayOf(d.getTime())) || 0 }; });
  let streak = 0; const c = new Date(today); if (!days.get(today)) c.setDate(c.getDate() - 1); while ((days.get(dayOf(c.getTime())) || 0) >= 60) { streak++; c.setDate(c.getDate() - 1); }
  return { today: days.get(today) || 0, week, weekSec: week.reduce((a, b) => a + b.sec, 0), streak, total: ss.reduce((a, b) => a + b.sec, 0), days: days.size };
}
