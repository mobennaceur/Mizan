/* Drills made from the findings of a take: short pieces built out of the player's own notes, with a tempo ladder, a number of
   repetitions, a measurable goal, and a judge that decides from a new recording whether the goal is met. */
import type { Level } from './ability.ts';
import { median } from './dsp.ts';
import type { Assessment } from './assess.ts';
import type { Finding, Kind } from './errors.ts';
import type { CritId, Grade } from './criteria.ts';
import { type Acc, type Dyn, type Mark, type Measure, type Meter, type Piece, type ScoreNote, type Step, TPQ, barTicksOf, noteName, parse, pitchSettings, spell, ticksOf, toText, writtenCents } from './score.ts';
import { type Degree, type MaqamInfo, type Tonic, degreesOn } from './maqam.ts';

export type DrillKind = 'move' | 'loop' | 'pitch' | 'pick' | 'hold' | 'cross' | 'pulse' | 'maqam' | 'finger' | 'press' | 'shift' | 'voice';
export interface Goal { /** 'crit': one of the criteria of the evaluation, named by `crit` */ metric: 'timing' | 'pitch' | 'hold' | 'done' | 'steady' | 'score' | 'crit'; crit?: CritId; min: number; ar: string }
/** One step of an exercise that goes from easy to hard. */
export interface Stage { ar: string; how: string[]; text: string; start: number; target: number; bpm: number; reps: number; goal: Goal; drone?: number; /** what goes with it: the click on every beat, only on the first of the bar, or nothing */ beside: 'beat' | 'bar' | 'off'; /** the strokes are looked for in the picture of the film */ hands?: boolean }
export interface Drill {
  id: string; ts: number; kind: DrillKind; from: Kind | 'trainer'; title: string; why: string; how: string[]; text: string; pid: string | null; aid: string | null; bars: number[];
  start: number; target: number; step: number; bpm: number; reps: number; drone?: number;
  goal: Goal; beside?: Stage['beside']; hands?: boolean;
  status: 'new' | 'open' | 'done'; tries: { ts: number; bpm: number; value: number; score: number; pass: boolean; aid?: string; /** the stage that was filmed */ lvl?: number }[];
  /** the criterion of the evaluation that asked for it, and what it stood at in that film */ crit?: CritId; was?: number; /** the way from easy to hard. The fields above are those of the stage that is worked on now, `lvl` counted from one */ stages?: Stage[]; /** a later film showed that the criterion is met */ met?: number;
  /** the ladder of the exercise: each level is a new exercise made when the one before is mastered */ lvl?: number; next?: string | null; prev?: string | null;
}
export const DRILL_AR: Record<DrillKind, string> = { move: 'انتقال', loop: 'مقطع', pitch: 'موضع النغمة', pick: 'الريشة', hold: 'مدة النغمة', cross: 'تغيير الوتر', pulse: 'النبض', maqam: 'مقام', finger: 'الأصابع', press: 'الضغط', shift: 'تغيير الموضع', voice: 'القوة والخفوت' };

type N = { step: Step; acc: Acc; oct: number };
export const fromCents = (sounding: number, p: Piece): N => { const s = spell(sounding - p.transpose * 100, p.key); return { step: s.step, acc: s.acc, oct: s.oct }; };
export const nt = (n: N | null, den: number, o: { dots?: number; pick?: 'd' | 'u'; tie?: boolean; mark?: Mark; dyn?: Dyn } = {}): ScoreNote => (n ? { kind: 'n', ...n, den, dots: o.dots || 0, ticks: ticksOf(den, o.dots || 0), tie: !!o.tie, pick: o.pick || null, tup: null, ...(o.mark ? { mark: o.mark } : {}), ...(o.dyn ? { dyn: o.dyn } : {}) } : { kind: 'r', den, dots: o.dots || 0, ticks: ticksOf(den, o.dots || 0), tup: null });
export const bar = (notes: ScoreNote[], meter: Meter, extra: Partial<Measure> = {}): Measure => ({ notes, ticks: notes.reduce((s, n) => s + n.ticks, 0), rs: false, re: false, fin: false, dbl: false, annot: [], warn: null, meter, ...extra });
export const wrap = (title: string, p: Piece, bpm: number, ms: Measure[], meter: Meter): string => { ms[ms.length - 1].fin = true; return toText({ title, meter, key: p.key, bpm, measures: ms, transpose: p.transpose }); };
export const r5 = (v: number) => Math.max(30, Math.round(v / 5) * 5);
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

/** Minutes one round of an exercise takes: its repetitions at its present tempo, with a breath after each and two recorded tries. */
export function minutesOf(d: Pick<Drill, 'text' | 'reps' | 'bpm'>): number { const p = parse(d.text).piece, q = p.measures.reduce((s, m) => s + m.ticks, 0) / TPQ, one = (q * 60) / Math.max(30, d.bpm); return Math.max(2, Math.min(12, Math.round((one * d.reps * 2 + 20 * d.reps * 0.5 + one * 2 + 30) / 60))); }
/** What must be true before an exercise counts as mastered, in one sentence. */
export const masteryOf = (d: Pick<Drill, 'goal' | 'target' | 'stages' | 'lvl'>): string => (wants(d) > 1 ? 'بفيديوين' : 'بفيديو واحد') + ' على سرعة ' + d.target + ': ' + d.goal.ar;
/** The last stage must succeed twice, for once may be luck. An earlier one opens the next with one good film. */
const wants = (d: Pick<Drill, 'stages' | 'lvl'>) => (d.stages && (d.lvl || 1) < d.stages.length ? 1 : 2);
const passesAt = (d: Drill, bpm: number) => { const T = d.tries.filter((x) => x.lvl == null || !d.stages || x.lvl === (d.lvl || 1)); let n = 0; for (let i = T.length - 1; i >= 0 && T[i].pass && T[i].bpm >= bpm - 1; i--) n++; return n; };
export const needsMore = (d: Drill): number => (d.status === 'done' ? 0 : Math.max(0, wants(d) - passesAt(d, d.target)));
/** The exercise as it stands at one of its stages. */
export function atStage(d: Drill, k: number): Drill { const s = d.stages?.[k - 1]; if (!s) return d; const { text, how, start, target, bpm, reps, goal, beside, hands, drone } = s; return { ...d, lvl: k, text, how, start, target, bpm, reps, goal, beside, hands, drone }; }
/** Whether a stage has been passed on film. */
export const stageDone = (d: Drill, k: number): boolean => d.status === 'done' || d.tries.some((x) => x.lvl === k && x.pass && x.bpm >= (d.stages?.[k - 1]?.target ?? 0) - 1);
/** How far an exercise has come, 0 to 1: the stages behind, and the tempo of the present one. */
export function progressOf(d: Drill): number { if (d.status === 'done') return 1; const one = Math.max(0, Math.min(1, (d.bpm - d.start) / Math.max(1, d.target - d.start))); if (!d.stages) return Math.min(0.95, one); const n = d.stages.length, k = (d.lvl || 1) - 1; return Math.min(0.97, (k + one * 0.9) / n); }
/** The next step of a mastered exercise: faster while there is room, else longer or with more turns. Null when nothing harder follows from it. */
export function levelUp(d: Drill, o: { piece?: Piece | null; now?: number; limit?: number } = {}): Drill | null {
  if (d.stages) return null; const now = o.now ?? Date.now(), lvl = (d.lvl || 1) + 1; if (lvl > 4) return null; const base = { ...d, id: 'd' + now.toString(36) + 'n' + lvl, ts: now, lvl, prev: d.id, next: null, status: 'new' as const, tries: [], step: 5 }, faster = r5(d.target * 1.15), top = o.limit || 240;
  if (d.kind === 'loop' && o.piece && lvl === 2) { const a = Math.max(0, d.bars[0] - 3), b = Math.min(o.piece.measures.length - 1, d.bars[d.bars.length - 1] + 3); if (b - a > 2) return { ...base, title: 'المازورات من ' + (a + 1) + ' إلى ' + (b + 1) + ' متصلة', text: excerpt(o.piece, a, b, 'وصل المقطع', r5(d.target * 0.8)), start: r5(d.target * 0.8), bpm: r5(d.target * 0.8), target: d.target, reps: 4, how: ['اعزف المقطع كله دون أن تتوقف عند الموضع الصعب.', 'إن عاد الخطأ فارجع إلى المازورة وحدها مرتين ثم صلها من جديد.'] }; }
  if (faster <= top && faster > d.target) { const min = Math.max(d.goal.min, Math.min(97, d.goal.min + 1)); return { ...base, start: d.target, bpm: d.target, target: faster, goal: { ...d.goal, min, ar: d.goal.ar.replace(String(d.goal.min), String(min)) } }; } return null;
}
/** A maqam as an exercise: the root jins, the second jins, then the scale up and down, judged by the place of each degree. */
export function maqamDrill(m: MaqamInfo, tonic: Tonic, o: { bpm: number; now?: number }): Drill {
  const up = degreesOn(m, 'up', tonic), dn = degreesOn(m, 'down', tonic), now = o.now ?? Date.now(), F: Meter = [4, 4], key: Record<string, Acc> = {}; up.slice(0, 7).forEach((d) => { if (d.acc) key[d.step] = d.acc; }); const N = (d: Degree): N => ({ step: d.step, acc: d.acc, oct: d.oct }), g = m.ghammaz - 1, seq: [Degree, number][] = []; const add = (l: Degree[], den: number) => l.forEach((d) => seq.push([d, den]));
  add(up.slice(0, Math.min(4, g + 1)), 4); while (seq.length % 4) seq.push([up[0], 4]); add([up[Math.min(3, g)], ...up.slice(0, Math.min(3, g)).reverse()], 4); while (seq.length % 4) seq.push([up[0], 4]); add(up.slice(0, 4), 4); add(up.slice(4, 8), 4); add([dn[7], dn[6], dn[5], dn[4]], 4); add([dn[3], dn[2], dn[1], dn[0]], 4); const ms: Measure[] = []; for (let i = 0; i < seq.length; i += 4) ms.push(bar(seq.slice(i, i + 4).map(([d, den]) => nt(N(d), den)), F)); ms.push(bar([nt(N(up[0]), 1)], F)); ms[ms.length - 1].fin = true;
  const text = toText({ title: m.ar + ' على ' + up[0].ar, maqam: m.ar, meter: F, key, bpm: r5(o.bpm), measures: ms, transpose: pitchSettings.transpose });
  return { id: 'd' + now.toString(36) + 'mq' + m.id, ts: now, kind: 'maqam', from: 'low', title: 'درجات ' + m.ar + ' على ' + up[0].ar, why: 'لتثبيت موضع كل درجة، وأهمها ' + up.slice(1, g).map((d) => d.ar).join(' و') + '.', how: ['اعزف الجنس الأول ببطء مع قرار ممتد من نافذة المقامات.', 'قف على الغمّاز ' + up[g].ar + ' قبل أن تكمل الصعود.', 'انزل وأنت تنتبه إلى الدرجات التي تتغير في الهبوط.'], text, pid: null, aid: null, bars: [], start: r5(o.bpm), target: r5(o.bpm * 1.4), step: 5, bpm: r5(o.bpm), reps: 4, drone: writtenCents(N(up[0])) + pitchSettings.transpose * 100, goal: { metric: 'pitch', min: 92, ar: 'دقة الطبقة 92 من 100' }, status: 'new', tries: [], lvl: 1 };
}

/** The same exercise for another level: where it starts and how strict its criterion is. That every note must be there and right holds for everybody. */
export function fitTo(d: Drill, level: Level): Drill { if (level === 'mid') return d; const start = Math.min(d.target, r5(d.start * (level === 'new' ? 0.9 : 1.2))), min = d.goal.metric === 'done' ? d.goal.min : Math.max(80, Math.min(97, d.goal.min + (level === 'new' ? -4 : 3))); return { ...d, start, bpm: start, goal: { ...d.goal, min, ar: d.goal.ar.replace(String(d.goal.min), String(min)) } }; }
/** The set of drills for a take: the heaviest findings first, no two drills on the same spot. */
export function drillsFor(fs: Finding[], p: Piece, o: { pid?: string | null; aid?: string | null; bpm: number; max?: number; now?: number; level?: Level }): Drill[] {
  const out: Drill[] = [], keys = new Set<string>();
  for (const f of fs) { if (out.length >= (o.max ?? 5)) break; if (f.sev < 2 && out.length >= 2) continue; const e = drillFor(f, p, o), d = e && fitTo(e, o.level || 'mid'); if (!d) continue; const body = d.text.split('\n').filter((l) => l.startsWith('|')).join(); if (keys.has(body)) continue; keys.add(body); out.push(d); }
  return out;
}

export interface Verdict { /** the goal was met at the tempo it was played */ ok: boolean; /** the exercise is mastered with this try */ pass: boolean; value: number; score: number; text: string; next: number; left: number }
/** Judges a film of the exercise and says which tempo comes next. */
export function judge(d: Drill, r: Assessment, bpm: number, grade: Grade | null = null): Verdict {
  const s = r.sum, C = d.goal.metric === 'crit' ? grade?.items.find((x) => x.id === d.goal.crit) || null : null, blind = d.goal.metric === 'crit' && C?.v == null, v = Math.round((d.goal.metric === 'crit' ? C?.v : d.goal.metric === 'score' ? s.score : d.goal.metric === 'done' ? Math.min(s.done, s.acc) : s[d.goal.metric]) ?? 0), whole = s.cover >= 80, ok = whole && !blind && v >= d.goal.min && s.missing + s.wrong <= Math.max(0, Math.floor(s.N * 0.05)), top = bpm >= d.target - 0.5, need = wants(d), left = ok && top ? Math.max(0, need - 1 - passesAt(d, d.target)) : need, stage = d.stages && need === 1, last = d.tries[d.tries.length - 1], twice = !ok && !!last && !last.pass && last.bpm >= bpm - 1, next = ok ? Math.min(d.target, bpm + d.step) : !whole || blind ? bpm : v < d.goal.min - 15 || twice ? Math.max(30, bpm - d.step) : bpm;
  const text = !whole ? 'سُمع جزء من التمرين فقط. صوّره كاملاً مرة واحدة على الأقل.' : blind ? 'لم يظهر المطلوب في هذا الفيديو. ' + (C?.why || '') : ok && top && !left && stage ? 'نجحت هذه المرحلة على سرعتها الهدف. انتقل إلى التي بعدها.' : ok && top && !left ? 'فيديوان ناجحان على السرعة الهدف. أتقنت هذا التمرين.' : ok && top ? 'نجح على السرعة الهدف. صوّره مرة ثانية مثلها ليُعدّ متقناً.' : ok ? 'نظيف على ' + bpm + '. انتقل إلى ' + next + '.' : v >= d.goal.min ? 'النتيجة جيدة، لكن بقيت نغمات خاطئة أو ناقصة. أعده على السرعة نفسها.' : next < bpm ? 'السرعة أعلى مما يثبت الآن. انزل إلى ' + next + ' وأعد خمس مرات.' : 'وصلت إلى ' + v + ' والمطلوب ' + d.goal.min + '. أعده على ' + bpm + '.';
  return { ok, pass: ok && top && !left, value: v, score: s.score, text, next, left };
}
/** Writes a film into the exercise. A stage that has been passed opens the next one; the whole is mastered with its last stage. */
export function record(d: Drill, v: Verdict, bpm: number, ts: number, aid?: string): Drill {
  const k = d.lvl || 1, tries = [...d.tries, { ts, bpm, value: v.value, score: v.score, pass: v.ok, ...(aid ? { aid } : {}), ...(d.stages ? { lvl: k } : {}) }]; if (!d.stages) return { ...d, bpm: v.next, status: v.pass || d.status === 'done' ? 'done' : 'open', tries };
  const stages = d.stages.map((s, i) => (i === k - 1 ? { ...s, bpm: v.next } : s)), over = v.pass && k === stages.length, e: Drill = { ...d, stages, bpm: v.next, status: over || d.status === 'done' ? 'done' : 'open', tries }; return v.pass && !over ? atStage(e, k + 1) : e;
}
export interface Round { ok: boolean; /** clean at the tempo aimed at */ top: boolean; score: number; next: number; text: string }
/** One round of practice, heard with the microphone. It only chooses the next tempo: nothing of it enters the evaluation, the level or the mastery of an exercise. */
export function roundOf(d: Drill, r: Assessment, bpm: number): Round {
  const s = r.sum, m = d.goal.metric, v = Math.round((m === 'score' || m === 'crit' ? s.score : m === 'done' ? Math.min(s.done, s.acc) : s[m]) ?? 0), whole = s.cover >= 80, ok = whole && v >= Math.min(90, d.goal.min) && s.missing + s.wrong <= Math.max(0, Math.floor(s.N * 0.05)), top = ok && bpm >= d.target - 0.5, next = ok ? Math.min(d.target, bpm + d.step) : !whole || v >= d.goal.min - 15 ? bpm : Math.max(30, bpm - d.step);
  return { ok, top, score: s.score, next, text: !whole ? 'سُمع جزء من المقطع فقط. نعيده كاملاً.' : top ? 'نظيف على السرعة الهدف.' : ok ? 'نظيف على ' + bpm + '. ننتقل إلى ' + next + '.' : next < bpm ? 'السرعة أعلى مما يثبت الآن. ننزل إلى ' + next + '.' : 'لم يثبت بعد. نعيده على ' + bpm + '.' };
}
export { TPQ, barTicksOf, median, parse };
