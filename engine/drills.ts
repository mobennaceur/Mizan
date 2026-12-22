/* Drills made from the findings of a take: short pieces built out of the player's own notes, with a tempo ladder, a number of
   repetitions, a measurable goal, and a judge that decides from a new recording whether the goal is met. */
import { median } from './dsp.ts';
import type { Assessment } from './assess.ts';
import type { Finding, Kind } from './errors.ts';
import { type Acc, type Measure, type Meter, type Piece, type ScoreNote, type Step, TPQ, barTicksOf, noteName, parse, spell, ticksOf, toText, writtenCents } from './score.ts';

export type DrillKind = 'move' | 'loop' | 'pitch' | 'pick' | 'hold' | 'cross' | 'pulse';
export interface Drill {
  id: string; ts: number; kind: DrillKind; from: Kind; title: string; why: string; how: string[]; text: string; pid: string | null; aid: string | null; bars: number[];
  start: number; target: number; step: number; bpm: number; reps: number; drone?: number;
  goal: { metric: 'timing' | 'pitch' | 'hold' | 'done' | 'steady' | 'score'; min: number; ar: string };
  status: 'new' | 'open' | 'done'; tries: { ts: number; bpm: number; value: number; score: number; pass: boolean; aid?: string }[];
}
export const DRILL_AR: Record<DrillKind, string> = { move: 'انتقال', loop: 'مقطع', pitch: 'موضع النغمة', pick: 'الريشة', hold: 'مدة النغمة', cross: 'تغيير الوتر', pulse: 'النبض' };

type N = { step: Step; acc: Acc; oct: number };
const fromCents = (sounding: number, p: Piece): N => { const s = spell(sounding - p.transpose * 100, p.key); return { step: s.step, acc: s.acc, oct: s.oct }; };
const nt = (n: N | null, den: number, o: { dots?: number; pick?: 'd' | 'u'; tie?: boolean } = {}): ScoreNote => (n ? { kind: 'n', ...n, den, dots: o.dots || 0, ticks: ticksOf(den, o.dots || 0), tie: !!o.tie, pick: o.pick || null, tup: null } : { kind: 'r', den, dots: 0, ticks: ticksOf(den, 0), tup: null });
const bar = (notes: ScoreNote[], meter: Meter, extra: Partial<Measure> = {}): Measure => ({ notes, ticks: notes.reduce((s, n) => s + n.ticks, 0), rs: false, re: false, fin: false, dbl: false, annot: [], warn: null, meter, ...extra });
const wrap = (title: string, p: Piece, bpm: number, ms: Measure[], meter: Meter): string => { ms[ms.length - 1].fin = true; return toText({ title, meter, key: p.key, bpm, measures: ms, transpose: p.transpose }); };
const r5 = (v: number) => Math.max(30, Math.round(v / 5) * 5);
/** Copies bars a..b (0-based) of the piece as a score of their own. */
export function excerpt(p: Piece, a: number, b: number, title = p.title, bpm = p.bpm): string {
  const ms = p.measures.slice(Math.max(0, a), b + 1).map((m) => ({ ...m, rs: false, re: false, fin: false, dbl: false, annot: [], meterChange: false, notes: m.notes.map((n) => ({ ...n })) }));
  const last = ms[ms.length - 1].notes; if (last.length) last[last.length - 1].tie = false; return wrap(title, p, bpm, ms, ms[0].meter);
}
const barsAr = (a: number, b: number) => (a === b ? 'المازورة ' + (a + 1) : 'المازورتان ' + (a + 1) + ' و' + (b + 1));

/** The drill that treats one finding, written with the notes of the piece. Tuning faults of open strings have none: the tuner treats them. */
export function drillFor(f: Finding, p: Piece, o: { pid?: string | null; aid?: string | null; bpm: number; now?: number }): Drill | null {
  if (f.data.key) return null; // a sign to be checked on the sheet, not a fault to be practised
  const now = o.now ?? Date.now(), base = o.bpm, F: Meter = [4, 4], clamp = (m: number) => Math.max(0, Math.min(p.measures.length - 1, m));
  const mk = (kind: DrillKind, title: string, how: string[], text: string, rest: Partial<Drill> & Pick<Drill, 'goal'>): Drill => ({ id: 'd' + now.toString(36) + f.id + Math.abs([...(title + f.kind)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)).toString(36).slice(0, 4), ts: now, kind, from: f.kind, title, why: f.title + '. ' + f.detail, how, text, pid: o.pid ?? null, aid: o.aid ?? null, bars: f.bars, start: r5(base * 0.6), target: r5(base), step: 5, bpm: r5(base * 0.6), reps: 5, status: 'new', tries: [], ...rest });
  const T = { metric: 'timing' as const, min: 90, ar: 'توقيت 90 من 100' };
  const context = (mi: number) => { const m = p.measures[clamp(mi)]; return { ...m, rs: false, re: false, fin: false, annot: [], meterChange: false, notes: m.notes.map((n) => ({ ...n, tie: false })) } as Measure; };
  const same = (m: Measure) => m.meter[0] === 4 && m.meter[1] === 4;
  if (f.kind === 'move' || f.kind === 'lift') {
    const a = fromCents(f.data.from!, p), b = fromCents(f.data.to!, p), A = noteName(a), B = noteName(b), lift = f.kind === 'lift';
    const ms = lift
      ? [bar([nt(a, 2), nt(b, 2)], F), bar([nt(a, 2), nt(b, 2)], F), bar([nt(a, 4), nt(b, 4), nt(a, 4), nt(b, 4)], F), bar([nt(a, 4), nt(b, 4), nt(a, 2)], F)]
      : [bar([nt(a, 4), nt(b, 4), nt(a, 4), nt(b, 4)], F), bar([nt(a, 8), nt(b, 8), nt(a, 8), nt(b, 8), nt(a, 4), nt(b, 4)], F), bar([nt(a, 8), nt(a, 8), nt(b, 8), nt(b, 8), nt(a, 8), nt(b, 8), nt(a, 4)], F)];
    const c = context(f.data.mi ?? f.bars[0] ?? 0); if (same(c)) ms.push(c);
    return mk(lift ? 'hold' : 'move', lift ? 'أبقِ «' + A + '» حتى نقرة «' + B + '»' : 'من «' + A + '» إلى «' + B + '»', lift ? ['ثبّت الإصبع على «' + A + '» إلى أن تنقر الريشة «' + B + '».', 'اسمع: لا يجوز أن تُسمع «' + B + '» قبل نقرتها.', 'ابدأ بالأبيض ثم انتقل إلى الأسود بالسرعة نفسها.'] : ['ضع إصبع «' + B + '» فوق موضعه قبل النقر، لا معه.', 'اعزف المازورات متتابعة خمس مرات بلا توقف.', 'ارفع السرعة 5 نبضات بعد خمس مرات نظيفة، وأعدها إن أخطأت مرتين.'], wrap(A + ' ← ' + B, p, r5(base * 0.6), ms, F), { goal: lift ? { metric: 'hold', min: 90, ar: 'مدة النغمة 90 من 100' } : T });
  }
  if (f.kind === 'low' || f.kind === 'high' || (f.kind === 'wrong' && Math.abs(f.data.value || 0) <= 210)) {
    const c = f.data.cents!, t = fromCents(c, p), used = [...new Set(p.measures.flatMap((m) => m.notes).filter((n) => n.kind === 'n').map((n) => writtenCents(n) + p.transpose * 100))].sort((x, y) => x - y), below = used.filter((v) => v < c).pop() ?? c - 200, above = used.find((v) => v > c) ?? c + 200;
    const lo = fromCents(below, p), up = fromCents(above, p), name = noteName(t);
    return mk('pitch', 'موضع «' + name + '»', ['اعزف مع النغمة المرجعية الممتدة، وأصغِ إلى الارتجاج: يختفي حين تطابقها.', f.data.value! > 0 && f.kind !== 'wrong' ? 'قرّب الإصبع قليلًا من رأس العود.' : f.kind === 'wrong' ? 'انظر إلى الموضع أول مرة، ثم اعزفه وعيناك مغمضتان.' : 'قرّب الإصبع قليلًا من الفرس.', 'ارفع الإصبع بين مرة وأخرى ثم أعده إلى الموضع نفسه.'],
      wrap('موضع ' + name, p, r5(Math.min(70, base * 0.7)), [bar([nt(t, 1)], F), bar([nt(lo, 2), nt(t, 2)], F), bar([nt(up, 2), nt(t, 2)], F), bar([nt(lo, 4), nt(t, 4), nt(up, 4), nt(t, 4)], F)], F), { start: r5(Math.min(60, base * 0.6)), bpm: r5(Math.min(60, base * 0.6)), target: r5(Math.min(90, base)), drone: c, reps: 6, goal: { metric: 'pitch', min: 92, ar: 'دقة النغمة 92 من 100' } });
  }
  if (f.kind === 'repeat') {
    const a = fromCents(f.data.cents!, p); return mk('pick', 'ريشة متساوية على «' + noteName(a) + '»', ['تناوب بين النازلة والصاعدة بلا استثناء.', 'اجعل الصاعدة في قوة النازلة: ميّزها أولًا بنقرة أقوى ثم سوِّ بينهما.', 'حرّك المعصم لا الساعد.'],
      wrap('ريشة على ' + noteName(a), p, r5(base * 0.6), [bar([nt(a, 4, { pick: 'd' }), nt(a, 4, { pick: 'u' }), nt(a, 4, { pick: 'd' }), nt(a, 4, { pick: 'u' })], F), bar(Array.from({ length: 8 }, (_, i) => nt(a, 8, { pick: i % 2 ? 'u' : 'd' })), F), bar([nt(a, 8, { pick: 'd' }), nt(a, 8, { pick: 'u' }), nt(a, 4, { pick: 'd' }), nt(a, 8, { pick: 'd' }), nt(a, 8, { pick: 'u' }), nt(a, 4, { pick: 'd' })], F)], F), { goal: { metric: 'done', min: 98, ar: 'كل النقرات مسموعة' } });
  }
  if (f.kind === 'extra') {
    const mi = clamp(f.data.mi ?? 0); return mk('cross', 'ريشة نظيفة في ' + barsAr(mi, mi), ['اعزف المازورة ببطء شديد وراقب أين تستقر الريشة بعد كل نقرة.', 'دع الريشة تستند إلى الوتر التالي بعد النازلة، فلا تلمس غيره.', 'خفّض ارتفاع الريشة عن الأوتار.'], excerpt(p, mi, clamp(mi + 1), 'نقرات نظيفة', r5(base * 0.5)), { start: r5(base * 0.5), bpm: r5(base * 0.5), goal: { metric: 'score', min: 88, ar: 'علامة 88 من 100 بلا نقرات زائدة' } });
  }
  if (f.kind === 'tempo' || ((f.kind === 'late' || f.kind === 'early') && !f.bars.length)) return mk('pulse', 'نبض ثابت على المقطوعة', ['شغّل المترونوم على النبضة، واعزف أول ثماني مازورات.', 'ثم اجعل النقرة على أول كل مازورة فقط، واحمل البقية في داخلك.', 'سجّل بلا مترونوم وقارن السرعة في الأول والآخر.'], excerpt(p, 0, Math.min(7, p.measures.length - 1), 'نبض ثابت', r5(base * 0.75)), { start: r5(base * 0.75), bpm: r5(base * 0.75), reps: 3, goal: { metric: 'steady', min: 92, ar: 'ثبات السرعة 92 من 100' } });
  if (f.kind === 'string') return null;
  const mi = clamp(f.bars[0] ?? f.data.mi ?? 0), a = clamp(mi - 1), b = clamp(mi + 1); // the bar with one bar of run-up and one after it
  return mk('loop', barsAr(mi, mi) + ' مع ما قبلها وما بعدها', ['اعزف المازورة وحدها أولًا حتى تثبت، ثم صلها بما قبلها.', 'كرّر المقطع بلا توقف، ولا ترفع السرعة قبل خمس مرات نظيفة.', f.kind === 'early' ? 'عدّ أنصاف النبضات بصوت مسموع حتى لا تسبق.' : 'حضّر الإصبع قبل النبضة بقليل.'], excerpt(p, a, b, barsAr(mi, mi), r5(base * 0.6)), { bars: [mi], goal: f.kind === 'miss' || f.kind === 'wrong' ? { metric: 'done', min: 97, ar: 'كل النغمات صحيحة ومسموعة' } : T });
}

/** The set of drills for a take: the heaviest findings first, no two drills on the same spot. */
export function drillsFor(fs: Finding[], p: Piece, o: { pid?: string | null; aid?: string | null; bpm: number; max?: number; now?: number }): Drill[] {
  const out: Drill[] = [], keys = new Set<string>();
  for (const f of fs) { if (out.length >= (o.max ?? 5)) break; if (f.sev < 2 && out.length >= 2) continue; const d = drillFor(f, p, o); if (!d) continue; const body = d.text.split('\n').filter((l) => l.startsWith('|')).join(); if (keys.has(body)) continue; keys.add(body); out.push(d); }
  return out;
}

export interface Verdict { pass: boolean; value: number; score: number; text: string; next: number }
/** Judges a recording of the drill, and says which tempo comes next. */
export function judge(d: Drill, r: Assessment, bpm: number): Verdict {
  const s = r.sum, v = Math.round((d.goal.metric === 'score' ? s.score : d.goal.metric === 'done' ? Math.min(s.done, s.acc) : s[d.goal.metric]) ?? 0), whole = s.cover >= 80, ok = whole && v >= d.goal.min && s.missing + s.wrong <= Math.max(0, Math.floor(s.N * 0.05)), top = bpm >= d.target - 0.5, next = ok ? Math.min(d.target, bpm + d.step) : v < d.goal.min - 15 ? Math.max(30, bpm - d.step) : bpm;
  const text = !whole ? 'سُمع جزء من التمرين فقط. سجّله كاملًا مرة واحدة على الأقل.' : ok && top ? 'تحقق الهدف بالسرعة المطلوبة. أُغلق هذا التمرين.' : ok ? 'نظيف على ' + bpm + '. انتقل إلى ' + next + '.' : v >= d.goal.min ? 'النتيجة جيدة، لكن بقيت نغمات خاطئة أو ناقصة. أعده على السرعة نفسها.' : next < bpm ? 'السرعة أعلى من الآن. انزل إلى ' + next + ' وأعد خمس مرات.' : 'قريب من الهدف. أعده على ' + bpm + '.';
  return { pass: ok && top, value: v, score: s.score, text, next };
}
export function record(d: Drill, v: Verdict, bpm: number, ts: number, aid?: string): Drill {
  return { ...d, bpm: v.next, status: v.pass ? 'done' : 'open', tries: [...d.tries, { ts, bpm, value: v.value, score: v.score, pass: v.pass, aid }] };
}
export { TPQ, barTicksOf, median, parse };
