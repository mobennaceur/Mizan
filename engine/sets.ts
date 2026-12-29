/* Exercises for what a film has shown, each from easy to hard. One exercise answers one criterion of the evaluation: it says the number that called for it, it is written with the notes and in the
   bars where the fault was heard, and its goal is that same criterion, measured again in a film of the exercise. Everything lies on the strings of the player's own tuning. */
import type { Level } from './ability.ts';
import { type Crit, type CritId, type Ear, type Grade, RULES, fingersOf, gradeOf, pressOf, shiftsOf } from './criteria.ts';
import { type Drill, type DrillKind, type Goal, type Stage, bar, excerpt, fromCents, nt, r5, wrap } from './drills.ts';
import { type Finding, type Kind, type Place, placeOf } from './errors.ts';
import { type Fact, type FactId, FACT_AR, NEED } from './body.ts';
import { played } from './mastery.ts';
import { pointsOf } from './look.ts';
import { groupsOf } from './pulse.ts';
import type { Row, TakeRec } from './progress.ts';
import { type Dyn, type Mark, type Measure, type Meter, type PerfEvent, type Piece, TPQ, noteName, parse, performance } from './score.ts';
import { judgePiece } from './verdict.ts';

type Q = [number | null, number, { dots?: number; pick?: 'd' | 'u'; mark?: Mark; dyn?: Dyn }?];
/** A stage before its tempo and its goal are worked out. `rate`: notes a second at the goal, for patterns; `to`: share of the tempo of the film, for bars of the piece. */
interface Raw { ar: string; how: string[]; ms?: Measure[]; bars?: [number, number]; to?: number; rate?: number; reps?: number; goal: [Goal['metric'] | CritId | `b:${FactId}`, number]; beside?: Stage['beside']; hands?: boolean; drone?: number }
interface Made { title: string; kind: DrillKind; from: Kind; bars: number[]; stages: Raw[] }
interface Ctx { t: TakeRec; g: Grade; ear: Ear; p: Piece; E: PerfEvent[]; R: Row[]; F: Finding[]; used: number[]; at: (c: number) => Place | null; name: (c: number) => string; B: (...q: Q[]) => Measure; open: number; next: number }
const F4: Meter = [4, 4], MISS = 1, WRONG = 2, OUT = 16;
const DEN: Record<number, [number, number]> = { 192: [1, 0], 144: [2, 1], 96: [2, 0], 72: [4, 1], 48: [4, 0], 36: [8, 1], 24: [8, 0], 18: [16, 1], 12: [16, 0], 6: [32, 0] };
/** Bars by name: after a preposition, and standing alone as a title. */
const barName = (a: number, b = a) => (a === b ? 'المازورة ' + (a + 1) : b === a + 1 ? 'المازورتين ' + (a + 1) + ' و' + (b + 1) : 'المازورات من ' + (a + 1) + ' إلى ' + (b + 1)), barTitle = (a: number, b = a) => barName(a, b).replace('المازورتين', 'المازورتان');
/** The bar in which most of something happened. */
const worst = (L: number[]): number | null => { const m = new Map<number, number>(); L.forEach((b) => m.set(b, (m.get(b) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null; };
/** The value that came up most. */
const most = <T,>(L: T[], key: (x: T) => string): T | null => { const m = new Map<string, { x: T; n: number }>(); L.forEach((x) => { const k = key(x), o = m.get(k); if (o) o.n++; else m.set(k, { x, n: 1 }); }); return [...m.values()].sort((a, b) => b.n - a.n)[0]?.x ?? null; };
const near = (p: Piece, mi: number, before = 0, after = 0): [number, number] => [Math.max(0, mi - before), Math.min(p.measures.length - 1, mi + after)];

function ctxOf(t: TakeRec, g: Grade, ear: Ear): Ctx | null {
  const { piece: p, perf, ok } = played(t); if (!ok || !p.measures.length) return null; const at = (c: number) => placeOf(c, ear.courses, ear.a4), cents = (f: number) => 6900 + 1200 * Math.log2(f / (ear.a4 ?? 440)), used = [...new Set(perf.events.map((e) => e.cents))].sort((a, b) => a - b), on = perf.events.map((e) => at(e.cents)?.course), S = ear.courses.map((c) => ({ i: c.i, c: Math.round(cents(c.freq) / 50) * 50 })).sort((a, b) => a.c - b.c), main = most(on.filter((x) => x != null), String), k = Math.max(0, S.findIndex((s) => s.i === main)), o = S[k], up = S[k + 1] || S[k - 1] || o;
  return { t, g, ear, p, E: perf.events, R: t.n, F: t.fd || [], used, at, name: (c) => noteName(fromCents(c, p)), B: (...q) => bar(q.map(([c, den, o]) => nt(c == null ? null : fromCents(c, p), den, o)), F4), open: o?.c ?? used[0], next: up?.c ?? used[0] };
}
/** Neighbours of a pitch among the notes of the piece. */
const below = (x: Ctx, c: number) => [...x.used].reverse().find((v) => v < c - 40) ?? c - 200, above = (x: Ctx, c: number) => x.used.find((v) => v > c + 40) ?? (x.at(c + 200) ? c + 200 : c - 200);
/** Of the bars named, or of all, the one with the most quick or repeated strokes in it and beside it: there the plectrum has the most to do. */
function quickest(x: Ctx, bars: number[], before: number): number { const many = (b: number) => x.E.filter((e, i) => i > 0 && e.mi >= b - before && e.mi <= b + 1 && (e.tick - x.E[i - 1].tick <= 24 || e.cents === x.E[i - 1].cents)).length, L = bars.length ? bars : x.p.measures.map((_, i) => i); return [...L].sort((a, b) => many(b) - many(a) || a - b)[0] ?? 0; }
/** Beats of the piece's own meter on one string: level 1 a note on every beat, level 2 the beats divided. */
function pulseBar(x: Ctx, c: number, deep: boolean): Measure { const m = x.p.meter, G = groupsOf(m), out = G.flatMap((g) => { const n = deep ? (g % 72 === 0 && g % 48 !== 0 ? 3 : 2) : 1, L = g / n; return Array.from({ length: n }, () => L); }); return bar(out.map((L) => { const [den, dots] = DEN[L] || [4, 0]; return nt(fromCents(c, x.p), den, { dots }); }), m); }
const pairBars = (x: Ctx, a: number, b: number, deep: 0 | 1 | 2): Measure[] => (deep === 0 ? [x.B([a, 2], [b, 2]), x.B([a, 2], [b, 2]), x.B([a, 2], [b, 2]), x.B([b, 2], [a, 2]), x.B([a, 1])] : deep === 1 ? [x.B([a, 4], [b, 4], [a, 4], [b, 4]), x.B([a, 4], [a, 4], [b, 4], [b, 4]), x.B([b, 4], [a, 4], [b, 4], [a, 4]), x.B([a, 2], [b, 2])] : [x.B([a, 8], [b, 8], [a, 8], [b, 8], [a, 4], [b, 4]), x.B([a, 8], [a, 8], [b, 8], [b, 8], [a, 8], [b, 8], [a, 4]), x.B([b, 8], [a, 8], [b, 8], [a, 8], [b, 4], [a, 4]), x.B([a, 8], [b, 8], [a, 8], [b, 8], [a, 2])]);
/** The bars of the piece in which a fault was heard, slowly and then as fast as they were played in the film. */
const inPiece = (x: Ctx, mi: number, goal: Raw['goal'], o: { slow?: string[]; full?: string[]; hands?: boolean; heads?: boolean } = {}): Raw[] => { const [a, b] = near(x.p, mi, 0, 1), [c, d] = near(x.p, mi, 1, 1); return [
  { ar: barTitle(a, b) + ' ببطء', how: o.slow || ['اعزفها حتى تأتي خمس مرات بلا خطأ، ثم ارفع السرعة 5.', 'إن أخطأت مرتين متتاليتين فانزل 5 وأعد.'], bars: [a, b], to: 0.75, goal, hands: o.hands },
  { ar: barTitle(c, d) + ' على سرعة الفيديو', how: o.full || ['ابدأ مما قبل الموضع، ولا تتوقف عنده.', 'صوّرها حين تأتي ثلاث مرات متتالية نظيفة.'], bars: [c, d], to: 1, goal, hands: o.hands, beside: o.heads ? 'bar' : 'beat' }]; };

const MAKE: Record<CritId, (x: Ctx, c: Crit) => Made | null> = {
  notes(x, c) {
    const f = x.F.find((q) => ['wrong', 'low', 'high'].includes(q.kind) && !q.data.key && q.data.cents != null), gone = x.R.map((r, i) => ({ r, i })).filter(({ r }) => r[8] & MISS && !(r[8] & OUT));
    if (f && (f.sev >= 2 || !gone.length)) {
      const n = f.data.cents!, lo = below(x, n), up = above(x, n), N = x.name(n), mi = worst(f.at.map((a) => a.mi)) ?? f.bars[0] ?? 0, wrong = f.kind === 'wrong', high = (f.data.value || 0) > 0, move = wrong ? 'انظر إلى الموضع في المرة الأولى، ثم اعزفه دون أن تنظر.' : high ? 'سُمعت أعلى من موضعها: قرّب الإصبع قليلاً من رأس العود.' : 'سُمعت أخفض من موضعها: قرّب الإصبع قليلاً من الفرس.';
      return { title: 'موضع «' + N + '»', kind: 'pitch', from: f.kind, bars: f.bars, stages: [
        { ar: '«' + N + '» مع نغمة ممتدة', how: ['شغّل النغمة المرجعية واعزف فوقها.', 'أصغِ إلى الارتجاج بين النغمتين: يبطئ كلما اقتربت، ويختفي حين تتطابقان.', move], ms: [x.B([n, 2], [n, 2]), x.B([n, 1]), x.B([n, 2], [n, 2]), x.B([n, 1])], rate: 0.6, goal: ['pitch', 90], drone: n },
        { ar: '«' + N + '» بين جارتيها', how: ['ارفع الإصبع كل مرة ثم أعده إلى الموضع نفسه.', 'قف على كل نغمة حتى تسمعها كاملة قبل أن تنتقل.'], ms: [x.B([lo, 4], [n, 4], [lo, 4], [n, 4]), x.B([up, 4], [n, 4], [up, 4], [n, 4]), x.B([lo, 4], [n, 4], [up, 4], [n, 4]), x.B([n, 1])], rate: 1.6, goal: ['pitch', 90], drone: n }, ...inPiece(x, mi, ['pitch', 90])] };
    }
    if (!gone.length) return null; const mi = worst(gone.map((q) => q.r[0]))!, L = x.E.filter((e) => e.mi === mi).slice(0, 12), names = [...new Set(gone.filter((q) => q.r[0] === mi).map((q) => x.E[q.i].name))].slice(0, 3).join(' و'), ms: Measure[] = []; for (let i = 0; i < L.length; i += 4) { const g = L.slice(i, i + 4).map((e): Q => [e.cents, 4]); while (g.length < 4) g.push([L[L.length - 1].cents, 4]); ms.push(x.B(...g)); }
    return { title: 'كل نغمات ' + barName(mi), kind: 'loop', from: 'miss', bars: c.bars, stages: [
      { ar: 'نغماتها متساوية المدة', how: ['انقر كل نغمة بالقوة نفسها، ولا سيما ' + names + '.', 'لا تنتقل حتى تسمع كل نغمة وحدها.'], ms, rate: 1.4, goal: ['done', 97] }, { ar: barTitle(mi) + ' وحدها', how: ['عدّ النبضات بصوت مسموع وأنت تعزف.', 'أعدها خمس مرات قبل أن ترفع السرعة.'], bars: [mi, mi], to: 0.6, goal: ['done', 97] }, ...inPiece(x, mi, ['done', 97])] };
  },
  time(x, c) {
    const bad = x.R.filter((r) => !(r[8] & (MISS | OUT)) && r[2] >= 2), mi = worst(bad.map((r) => r[0])) ?? c.bars[0] ?? worst(x.R.filter((r) => r[2] >= 1).map((r) => r[0])); if (mi == null) return null; const L = x.R.filter((r) => r[0] === mi && r[5] != null).map((r) => r[5]!), late = L.reduce((s, v) => s + v, 0) > 0, O = x.name(x.open);
    return { title: 'الزمن في ' + barName(mi), kind: 'pulse', from: late ? 'late' : 'early', bars: c.bars.length ? c.bars : [mi], stages: [
      { ar: 'نقرة على كل نبضة', how: ['على وتر «' + O + '» المطلق وحده، مع المترونوم.', 'ضع ضربتك تحت النقرة حتى لا تسمعها: إذا سمعت الاثنتين فأنت قبلها أو بعدها.'], ms: [0, 0, 0, 0].map(() => pulseBar(x, x.open, false)), to: 1, goal: ['timing', 92] },
      { ar: 'تقسيم النبضة', how: ['مازورة على النبضة ثم مازورة مقسومة. النبضة نفسها لا تتغير.', late ? 'كنت تتأخر في هذا الموضع: حضّر الضربة قبل النقرة لا معها.' : 'كنت تسبق في هذا الموضع: عدّ التقسيم بصوت مسموع.'], ms: [false, true, false, true].map((d) => pulseBar(x, x.open, d)), to: 1, goal: ['timing', 90] },
      ...inPiece(x, mi, ['timing', 90], { heads: true, full: ['النقرة هنا على أول المازورة وحدها، فاحمل بقية النبضات في داخلك.', 'إذا وصلت إلى النقرة التالية في وقتها فالزمن ثبت.'] })] };
  },
  steady(x, c) {
    const n = x.p.measures.length, mi = c.bars[0] ?? 0, d = x.t.sm?.drift || 0, [a, b] = near(x.p, mi, 2, 3), O = x.name(x.open), say = d > 2.5 ? 'تسارعت في الفيديو: ارجع إلى النقرة كلما شعرت أنها تتأخر عنك.' : d < -2.5 ? 'تباطأت في الفيديو: لا تنتظر النقرة، بل اسبق إليها بتحضير الريشة.' : 'كانت سرعتك تتقلب: اجعل النقرة هي التي تقودك.';
    return { title: 'سرعة ثابتة', kind: 'pulse', from: 'tempo', bars: c.bars, stages: [
      { ar: 'ثماني مازورات مع النقرة', how: ['على وتر «' + O + '» المطلق وحده.', say], ms: Array.from({ length: 8 }, (_, i) => pulseBar(x, x.open, i % 4 > 1)), to: 1, reps: 3, goal: ['steady', 93] },
      { ar: 'النقرة على أول المازورة وحدها', how: ['احمل بقية النبضات في داخلك، وانظر هل تلتقي بالنقرة.', 'ارفع السرعة 5 بعد ثلاث مرات تلتقي فيها كل النقرات.'], ms: Array.from({ length: 8 }, (_, i) => pulseBar(x, x.open, i % 4 > 1)), to: 1, reps: 3, goal: ['steady', 92], beside: 'bar' },
      { ar: barTitle(a, b) + ' والنقرة على أولها', how: ['هنا ابتعدت سرعتك عن معدلها في الفيديو.', 'اعزف المقطع ثلاث مرات متصلة دون أن تتوقف بينها.'], bars: [a, b], to: 0.85, reps: 3, goal: ['steady', 90], beside: 'bar' },
      { ar: (n > 12 ? barTitle(0, 11) : 'المقطوعة كاملة') + ' بلا مترونوم', how: ['خذ السرعة من مازورة واحدة في رأسك ثم ابدأ.', 'يقيس الفيديو هل بقيت السرعة واحدة من الأول إلى الآخر.'], bars: [0, Math.min(n, 12) - 1], to: 1, reps: 2, goal: ['steady', 93], beside: 'off' }] };
  },
  moves(x, c) {
    const f = x.F.find((q) => q.kind === 'move' && q.data.from != null && q.data.to != null), L: { a: number; b: number; mi: number }[] = []; for (let i = 1; i < x.E.length; i++) { const u = x.R[i - 1], v = x.R[i]; if (u[8] & 19 || v[8] & 19 || x.E[i].cents === x.E[i - 1].cents) continue; if (v[2] > 1 || (u[4] ?? 0) >= 2) L.push({ a: x.E[i - 1].cents, b: x.E[i].cents, mi: x.E[i].mi }); }
    const w = f ? { a: f.data.from!, b: f.data.to!, mi: f.data.mi ?? f.bars[0] ?? 0 } : most(L, (q) => q.a + '>' + q.b); if (!w) return null; const A = x.name(w.a), B = x.name(w.b), pa = x.at(w.a), pb = x.at(w.b), cross = pa && pb && pa.course !== pb.course, fin = pb && !pb.open ? pb.finger : '';
    return { title: 'من «' + A + '» إلى «' + B + '»', kind: 'move', from: 'move', bars: [...new Set([w.mi, ...c.bars, ...L.filter((q) => q.a === w.a && q.b === w.b).map((q) => q.mi)])], stages: [
      { ar: 'نغمتان طويلتان', how: [fin ? 'ضع ' + fin + ' فوق «' + B + '» و«' + A + '» ما زالت ترنّ، ثم اضغط مع النقرة.' : 'حضّر الريشة عند «' + B + '» و«' + A + '» ما زالت ترنّ.', cross ? 'الوتر يتغيّر هنا: حرّك الريشة إلى الوتر الثاني قبل النقرة لا معها.' : 'الوتر واحد: لا ترفع يدك كلها، الأصابع وحدها تتحرك.'], ms: pairBars(x, w.a, w.b, 0), rate: 0.9, goal: ['moves', 88] },
      { ar: 'على كل نبضة', how: ['لا فراغ بين النغمتين: الأولى ترنّ حتى نقرة الثانية.', 'خمس مرات نظيفة، ثم ارفع السرعة 5.'], ms: pairBars(x, w.a, w.b, 1), rate: 1.7, goal: ['moves', 88] },
      { ar: 'نغمتان في النبضة', how: ['الانتقال نفسه بضعف السرعة. إن انقطع فارجع إلى المرحلة السابقة مرتين.', 'أرخِ اليد بين مرة وأخرى.'], ms: pairBars(x, w.a, w.b, 2), rate: 2.8, goal: ['moves', 86] },
      { ...inPiece(x, w.mi, ['moves', 88])[1], ar: 'في موضعه: ' + barTitle(...near(x.p, w.mi, 1, 1)) }] };
  },
  clean(x, c) {
    const ex = x.t.ex?.filter((q) => !q.same) || [], lifts = x.R.map((r, i) => ({ r, i })).filter(({ r, i }) => (r[4] ?? 0) >= 2 && !(r[8] & 19) && i + 1 < x.E.length && x.E[i + 1].cents !== x.E[i].cents), o = x.F.find((q) => q.kind === 'extra' && q.data.course != null);
    if (lifts.length > ex.length) return hold(x, lifts.map((q) => q.i), c, ['clean', 88]);
    const mi = worst(ex.map((q) => x.R[q.after]?.[0] ?? 0)) ?? c.bars[0]; if (mi == null) return null; const L = x.E.filter((e) => e.mi === mi).slice(0, 8), S = o && x.ear.courses.find((q) => q.i === o.data.course)?.ar, half: Measure[] = [], full: Measure[] = []; for (let i = 0; i < L.length; i += 2) half.push(x.B([L[i].cents, 4], [null, 4], [(L[i + 1] || L[i]).cents, 4], [null, 4])); for (let i = 0; i < L.length; i += 4) full.push(x.B(...[0, 1, 2, 3].map((k): Q => [(L[i + k] || L[L.length - 1]).cents, 4])));
    return { title: S ? 'وتر «' + S + '» لا يرنّ وحده' : 'ريشة نظيفة في ' + barName(mi), kind: 'cross', from: 'extra', bars: c.bars, stages: [
      { ar: 'نغمة ثم سكتة', how: ['بعد كل نغمة أسكت الوتر، وأصغِ في السكتة: أي رنين باقٍ هو لمسة زائدة.', S ? 'أسند باطن الإبهام على وتر «' + S + '» ليسكت.' : 'دع الريشة تستند إلى الوتر التالي بعد النازلة، فلا تلمس غيره.'], ms: half, rate: 0.8, goal: ['clean', 92] },
      { ar: 'النغمات نفسها بلا سكتات', how: ['الريشة قريبة من الأوتار، ولا ترتفع بعد النقرة أكثر من عرض وتر.', 'إن سمعت لمسة زائدة فارجع إلى السكتات.'], ms: full, rate: 1.5, goal: ['clean', 92] }, ...inPiece(x, mi, ['clean', 90])] };
  },
  pick(x, c) {
    const n = x.open, m = x.next, O = x.name(n), mi = quickest(x, c.bars, 1), d = (k: number): 'd' | 'u' => (k % 2 ? 'u' : 'd'), e8 = (L: number[]) => x.B(...L.map((v, k): Q => [v, 8, { pick: d(k) }]));
    return { title: 'ضربات متساوية القوة', kind: 'pick', from: 'repeat', bars: c.bars, stages: [
      { ar: 'نازلة وصاعدة على «' + O + '»', how: ['وتر مطلق واحد. اجعل الصاعدة في قوة النازلة، فهي الأضعف عادة.', 'الحركة من الرسغ، والريشة تدخل الوتر بالعمق نفسه كل مرة.'], ms: [0, 0, 0, 0].map(() => x.B(...[0, 1, 2, 3].map((k): Q => [n, 4, { pick: d(k) }]))), rate: 1.5, goal: ['pick', 88] },
      { ar: 'ضربتان في النبضة', how: ['القوة نفسها بضعف السرعة. إن ضعفت الصاعدة فأبطئ.', 'أغمض عينيك: يجب ألا تميّز النازلة من الصاعدة.'], ms: [0, 0].map(() => e8(Array(8).fill(n))), rate: 2.8, goal: ['pick', 86] },
      { ar: 'بين وترين', how: ['أربع ضربات على «' + O + '» وأربع على «' + x.name(m) + '»، ثم العكس.', 'أول ضربة على الوتر الجديد لا تكون أقوى من غيرها.'], ms: [e8([n, n, n, n, m, m, m, m]), e8([m, m, m, m, n, n, n, n])], rate: 3, goal: ['pick', 85] },
      { ...inPiece(x, mi, ['pick', 85])[1], ar: 'في ' + barName(...near(x.p, mi, 1, 1)), how: ['هنا تفاوتت قوة ضرباتك في الفيديو.', 'اعزفها أولاً خافتة كلها، ثم قوية كلها، ثم بقوتها العادية.'] }] };
  },
  alt(x, c) {
    const n = x.open, m = x.next, O = x.name(n), mi = quickest(x, c.bars, 0), d = (k: number): 'd' | 'u' => (k % 2 ? 'u' : 'd'), e8 = (L: number[]) => x.B(...L.map((v, k): Q => [v, 8, { pick: d(k) }]));
    return { title: 'نازلة ثم صاعدة بلا استثناء', kind: 'pick', from: 'repeat', bars: c.bars, stages: [
      { ar: 'على كل نبضة', how: ['وتر «' + O + '» المطلق. قل «نازلة، صاعدة» مع كل ضربة.', 'اليد لا تتوقف بين الضربتين: تنزل وتصعد كالبندول.'], ms: [0, 0, 0, 0].map(() => x.B(...[0, 1, 2, 3].map((k): Q => [n, 4, { pick: d(k) }]))), rate: 1.4, goal: ['alt', 90], hands: true },
      { ar: 'ضربتان في النبضة', how: ['النازلة على النبضة، والصاعدة بين النبضتين. دائماً.', 'إن اختلط الاتجاه فقف وابدأ من نازلة.'], ms: [0, 0].map(() => e8(Array(8).fill(n))), rate: 2.6, goal: ['alt', 90], hands: true },
      { ar: 'بين وترين', how: ['التناوب لا ينقطع حين يتغيّر الوتر.', 'أول ضربة على الوتر الجديد تتبع دورها، لا ما هو أسهل.'], ms: [e8([n, n, n, n, m, m, m, m]), e8([m, m, m, m, n, n, n, n])], rate: 2.8, goal: ['alt', 88], hands: true },
      { ar: 'في ' + barName(...near(x.p, mi, 0, 1)), how: ['اتجاه كل ضربة مكتوب فوق نغمتها. اتبعه كما هو.', 'صوّر من الأمام، ويد الريشة كلها داخل الإطار.'], ms: stroked(x.p, ...near(x.p, mi, 0, 1)), to: 0.9, goal: ['alt', 88], hands: true }] };
  },
  fingers(x, c) {
    const f = fingersOf(x.t, x.ear); if (!f?.run) return null; const quick = x.E.slice(f.run[0], f.run[1] + 1), mi = quickest(x, c.bars, 0), slow = f.slow && x.E.find((e) => { const q = x.at(e.cents); return q && !q.open && q.finger === f.slow!.finger; })?.cents, S = [...new Set(quick.map((e) => e.cents))].sort((a, b) => a - b); if (slow != null && !S.includes(slow)) S.push(slow); S.sort((a, b) => a - b);
    let D = S.length > 4 ? S.slice(Math.max(0, Math.min(S.length - 4, slow != null ? S.indexOf(slow) - 1 : 0))).slice(0, 4) : S.slice(); while (D.length < 4) { const u = above(x, D[D.length - 1]), l = below(x, D[0]); const v = !D.includes(u) && x.at(u) ? u : !D.includes(l) && x.at(l) ? l : D[D.length - 1] + 100; D.push(v); D = [...new Set(D)].sort((a, b) => a - b); } const [a, b, e, g] = D, k = slow != null && D.includes(slow) ? slow : b, rest = D.filter((v) => v !== k), [r, s, u] = rest, fin = f.slow?.finger;
    return { title: fin ? fin + ' أسرع وأوضح' : 'أصابع سريعة في ' + barName(mi), kind: 'finger', from: 'late', bars: c.bars.length ? c.bars : [mi], stages: [
      { ar: 'إصبع بعد إصبع', how: ['ارفع كل إصبع قليلاً ثم أنزله وحده، والبقية ساكنة قريبة من الوتر.', 'الأصابع لا تبتعد عن الأوتار أكثر من إصبع واحد عرضاً.'], ms: [x.B([a, 4], [b, 4], [e, 4], [g, 4]), x.B([g, 4], [e, 4], [b, 4], [a, 4]), x.B([a, 4], [e, 4], [b, 4], [g, 4]), x.B([g, 4], [b, 4], [e, 4], [a, 4])], rate: 1.6, goal: ['timing', 90] },
      { ar: 'واحد يثبت والبقية تتحرك', how: ['ارجع إلى «' + x.name(k) + '» بعد كل نغمة' + (fin ? '، فهي على ' + fin + ' الذي تأخر في الفيديو.' : '.'), 'هذا يعلّم كل إصبع أن يعمل دون الذي بجانبه.'], ms: [x.B([k, 8], [r, 8], [k, 8], [s, 8], [k, 8], [u, 8], [k, 8], [s, 8]), x.B([r, 8], [k, 8], [s, 8], [k, 8], [u, 8], [k, 8], [r, 8], [k, 8])], rate: 2.8, goal: ['timing', 88] }, ...inPiece(x, mi, ['fingers', 86], { slow: ['أبطأ من الفيديو حتى تتساوى النغمات السريعة في الطول والقوة.', 'أعدها مرة بإيقاع طويل قصير، ومرة قصير طويل، ثم متساوية.'] })] };
  },
  press(x, c) {
    const p = pressOf(x.t, x.ear), L = p ? [...p.dead, ...p.open] : [], n = most(L.map((i) => x.E[i].cents), String); if (n == null) return null; const mi = worst(L.filter((i) => x.E[i].cents === n).map((i) => x.E[i].mi)) ?? 0, N = x.name(n), lo = below(x, n), up = above(x, n), fin = x.at(n)?.finger;
    return { title: 'رنين «' + N + '» كاملاً', kind: 'press', from: p!.open.length > p!.dead.length ? 'wrong' : 'lift', bars: c.bars, stages: [
      { ar: '«' + N + '» حتى تنطفئ وحدها', how: ['اضغط بطرف ' + (fin || 'الإصبع') + ' عمودياً على الوتر، لا ببطنه.', 'إذا سمعت خشخشة أو انطفأت بسرعة فالضغط ناقص، أو الإصبع بعيد عن موضعه.'], ms: Array.from({ length: 5 }, () => x.B([n, 2], [n, 2])), rate: 0.8, goal: ['press', 90] },
      { ar: 'بين «' + N + '» وجارتيها', how: ['ثبّت الضغط من أول النقرة إلى النقرة التالية.', 'لا تضغط أكثر مما يلزم ليرنّ الوتر.'], ms: [x.B([lo, 4], [n, 4], [lo, 4], [n, 4]), x.B([up, 4], [n, 4], [up, 4], [n, 4]), x.B([n, 4], [lo, 4], [n, 4], [up, 4]), x.B([n, 2], [n, 2])], rate: 1.5, goal: ['press', 88] }, ...inPiece(x, mi, ['press', 88])] };
  },
  shift(x, c) {
    const s = shiftsOf(x.t, x.ear), bad = (i: number) => (x.R[i][8] & (MISS | WRONG) ? 3 : 0) + (x.R[i][2] > 1 ? 1 : 0) + ((x.R[i][3] ?? 0) > 1 ? 1 : 0), i = [...s.neck].sort((a, b) => bad(b) - bad(a))[0], j = [...s.maqam].sort((a, b) => bad(b) - bad(a))[0];
    if (i != null && (j == null || bad(i) >= bad(j))) { const a = x.E[i - 1].cents, b = x.E[i].cents, mi = x.E[i].mi, up = (x.at(b)?.semis ?? 0) > (x.at(a)?.semis ?? 0); return { title: 'النقلة من «' + x.name(a) + '» إلى «' + x.name(b) + '»', kind: 'shift', from: 'move', bars: c.bars.length ? c.bars : [mi], stages: [
      { ar: 'نغمتان طويلتان', how: ['انظر إلى الموضع الجديد قبل أن تتحرك اليد.', 'حرّك اليد كلها ' + (up ? 'نحو الفرس' : 'نحو رأس العود') + '، والإبهام معها، ثم ضع الإصبع.'], ms: pairBars(x, a, b, 0), rate: 0.8, goal: ['pitch', 88] }, { ar: 'على كل نبضة', how: ['اترك الضغط أثناء النقلة ولا تترك الوتر.', 'صل إلى الموضع قبل النقرة لا معها.'], ms: pairBars(x, a, b, 1), rate: 1.6, goal: ['pitch', 88] }, ...inPiece(x, mi, ['shift', 86])] }; }
    if (j == null) return null; const v = judgePiece(x.p), g = v?.path.findIndex((q) => j >= q.a && j <= q.b) ?? -1; if (!v || g < 1) return null; const P = v.path[g - 1], G = v.path[g], T = (q: { a: number; b: number }) => { const U = [...new Set(x.E.slice(q.a, q.b + 1).map((e) => e.cents))].sort((a, b) => a - b); while (U.length < 4) U.push(above(x, U[U.length - 1])); return U.slice(0, 4); }, A = T(P), D = T(G), mi = x.E[G.a].mi, run = ([a, b, e, d]: number[]) => [x.B([a, 4], [b, 4], [e, 4], [d, 4]), x.B([d, 4], [e, 4], [b, 4], [a, 4])];
    return { title: 'من ' + P.ar + ' إلى ' + G.ar, kind: 'shift', from: 'low', bars: c.bars.length ? c.bars : [mi], stages: [
      { ar: P.ar + ' على ' + P.on, how: ['صعوداً ونزولاً حتى يثبت لون الجنس في أذنك.', 'قف على ' + P.on + ' في الآخر.'], ms: [...run(A), ...run(A)], rate: 1.4, goal: ['pitch', 88] }, { ar: G.ar + ' على ' + G.on, how: ['انتبه إلى النغمات التي تغيّرت عن الجنس الأول.', 'ارتكز على ' + G.on + ' قبل أن تكمل.'], ms: [...run(D), ...run(D)], rate: 1.4, goal: ['pitch', 88] }, { ar: 'الجنسان متصلان', how: ['لا تتوقف عند التحويل: حضّر الإصبع الجديد في آخر نغمة من الجنس الأول.', 'اسمع النغمة المشتركة بين الجنسين واعتمد عليها.'], ms: [...run(A), ...run(D), ...run(A)], rate: 1.8, goal: ['pitch', 88] }, { ...inPiece(x, mi, ['shift', 86])[1], ar: 'التحويل في موضعه: ' + barTitle(...near(x.p, mi, 1, 1)) }] };
  },
  voice(x, c) {
    const n = x.open, O = x.name(n), k = Math.min(3, x.p.measures.length - 1), soft = (ms: Measure[]) => { const h = Math.ceil(ms.length / 2); ms.forEach((m, i) => { const q = m.notes.find((v) => v.kind === 'n'); if (q && i === 0) q.dyn = 'f'; else if (q && i === h) q.dyn = 'p'; }); return ms; };
    return { title: 'قوي وخافت بإرادتك', kind: 'voice', from: 'repeat', bars: c.bars, stages: [
      { ar: 'مازورة قوية ومازورة خافتة', how: ['وتر «' + O + '» المطلق. القوي من عمق الريشة في الوتر، لا من سرعتها.', 'الخافت واضح أيضاً: كل ضربة تُسمع.'], ms: (['f', 'p', 'f', 'p'] as Dyn[]).map((v) => x.B([n, 4, { dyn: v }], [n, 4], [n, 4], [n, 4])), rate: 1.3, goal: ['voice', 78] },
      { ar: 'نبر أول المازورة', how: ['الأولى أقوى، والبقية متساوية تحتها.', 'لا تبطئ لتقوّي: الزمن نفسه.'], ms: [0, 1, 2, 3].map(() => x.B([n, 4, { mark: 'ac' }], [n, 8], [n, 8], [n, 4], [n, 4])), rate: 2, goal: ['voice', 74] },
      { ar: 'أول المقطوعة: نصف قوي ونصف خافت', how: ['التحول من القوي إلى الخافت يأتي في ضربة واحدة، حيث كُتبت العلامة.', 'سجّل ثم اسمع: هل يعرف السامع أين تغيّر؟'], ms: soft(copy(x.p, 0, k)), to: 0.75, goal: ['voice', 76] },
      { ar: 'أول المقطوعة على سرعة الفيديو', how: ['أبقِ الفرق بين القوي والخافت كما كان ببطء.', 'أول كل مازورة أوضح من غيره.'], ms: soft(copy(x.p, 0, k)), to: 1, goal: ['voice', 78] }] };
  },
  flow(x, c) {
    const f = x.F.find((q) => q.kind === 'slip'), done = x.R.filter((r) => !(r[8] & OUT)), end = done.length < x.R.length ? done[done.length - 1]?.[0] : null, mi = c.bars[0] ?? f?.bars[0] ?? end; if (mi == null) return null; const W = (b: number, a: number) => near(x.p, mi, b, a), S = (q: [number, number], to: number, ar: string, how: string[]): Raw => ({ ar, how, bars: q, to, goal: ['flow', 94] });
    return { title: 'بلا توقف عند ' + barName(mi), kind: 'loop', from: 'slip', bars: c.bars.length ? c.bars : [mi], stages: [
      S(W(1, 0), 0.6, 'الدخول إلى ' + barName(mi), ['هنا انقطع العزف في الفيديو. اعزف ما قبله وادخل إليه ببطء.', 'إن أخطأت فأكمل ولا ترجع: المطلوب ألا ينقطع النبض.']), S(W(2, 1), 0.75, barTitle(...W(2, 1)) + ' متصلة', ['من قبل الموضع بمازورتين إلى ما بعده.', 'ثبّت نظرك على المازورة التالية لا على التي تعزفها.']), S(W(3, 2), 0.88, barTitle(...W(3, 2)) + ' متصلة', ['المقطع كله ثلاث مرات متتالية دون توقف بينها.', 'أي توقف يعيدك إلى المرحلة السابقة مرة واحدة.']), S(W(4, 5), 1, barTitle(...W(4, 5)) + ' على سرعة الفيديو', ['ابدأ من بعيد حتى تصل إلى الموضع وأنت في وسط العزف.', 'صوّرها مرة واحدة من أولها إلى آخرها.'])] };
  },
  other: (x, c) => { const L = x.R.map((r, i) => ({ r, i })).filter(({ r, i }) => (r[4] ?? 0) >= 2 && !(r[8] & 19) && i + 1 < x.E.length && x.E[i + 1].cents !== x.E[i].cents).map((q) => q.i); return L.length ? hold(x, L, c, ['hold', 90]) : null; },
};
/** Notes that were let go too early: the finger stays until the next stroke. */
function hold(x: Ctx, L: number[], c: Crit, goal: Raw['goal']): Made | null {
  const f = x.F.filter((q) => q.kind === 'lift' && q.data.from != null && q.data.to != null).sort((a, b) => b.sev - a.sev || b.n - a.n)[0], w = f ? { a: f.data.from!, b: f.data.to!, mi: f.data.mi ?? f.bars[0] ?? 0 } : most(L.map((i) => ({ a: x.E[i].cents, b: x.E[i + 1].cents, mi: x.E[i].mi })), (q) => q.a + '>' + q.b); if (!w) return null; const A = x.name(w.a), B = x.name(w.b), n = L.filter((i) => x.E[i].cents === w.a && x.E[i + 1].cents === w.b);
  return { title: 'أبقِ «' + A + '» حتى نقرة «' + B + '»', kind: 'hold', from: 'lift', bars: c.bars, stages: [
    { ar: 'نغمتان طويلتان', how: ['ثبّت الإصبع على «' + A + '» إلى أن تنقر الريشة «' + B + '».', 'أصغِ إلى ما بين النغمتين: لا صمت ولا نقرة مكتومة.'], ms: pairBars(x, w.a, w.b, 0), rate: 0.8, goal: ['hold', 90] }, { ar: 'على كل نبضة', how: ['الإصبع واليد الأخرى يتحركان معاً، لا أحدهما قبل الآخر.', 'خمس مرات متصلة، ثم ارفع السرعة 5.'], ms: pairBars(x, w.a, w.b, 1), rate: 1.6, goal: ['hold', 90] }, ...inPiece(x, x.E[n[0]]?.mi ?? w.mi, goal)] };
}
const copy = (p: Piece, a: number, b: number): Measure[] => p.measures.slice(a, b + 1).map((m, i, L) => ({ ...m, rs: false, re: false, fin: false, dbl: false, annot: [], meterChange: false, notes: m.notes.map((n, k) => ({ ...n, dyn: undefined, ...(i === L.length - 1 && k === m.notes.length - 1 ? { tie: false } : {}) })) }));
/** Bars of the piece with the stroke written over every note: down on the beat, up between two beats. */
function stroked(p: Piece, a: number, b: number): Measure[] { const ms = copy(p, a, b); ms.forEach((m) => { let t = 0, was: 'd' | 'u' = 'u'; m.notes.forEach((n) => { if (n.kind === 'n' && !n.tie) { const quick = n.ticks <= 24; was = !quick || t % 48 === 0 ? 'd' : was === 'd' ? 'u' : 'd'; n.pick = was; } t += n.ticks; }); }); return ms; }

/* ---------- what the picture showed ---------- */
/** The film of such an exercise has to show what it is about: the camera stays where it is, and the whole of it is in the picture. */
const CAMERA = 'صوّر من الأمام والهاتف ثابت، ورأسك والعود كله داخل الإطار.';
const BODY: Partial<Record<FactId, (x: Ctx, f: Fact) => Made | null>> = {
  still(x, f) {
    const bars = f.at.map((m) => (m.i != null ? x.E[m.i]?.mi : null)).filter((b): b is number => b != null), mi = worst(bars) ?? 0, k = x.E.findIndex((e, i) => i > 0 && e.mi === mi && Math.abs(e.cents - x.E[i - 1].cents) >= 250), hi = k > 0 ? x.E[k].cents : above(x, x.open), lo = k > 0 ? x.E[k - 1].cents : x.open;
    return { title: 'اليد تصل ثم تنقر', kind: 'shift', from: 'move', bars, stages: [
      { ar: 'سكتة للانتقال', how: ['اعزف «' + x.name(lo) + '»، وفي السكتة انقل يدك إلى «' + x.name(hi) + '» وثبّتها.', 'لا تنقر حتى تستقر اليد. السكتة وقت الحركة، والنبضة وقت النقرة.', CAMERA], ms: [x.B([lo, 4], [null, 4], [hi, 4], [null, 4]), x.B([lo, 4], [null, 4], [hi, 4], [null, 4]), x.B([hi, 4], [null, 4], [lo, 4], [null, 4]), x.B([lo, 2], [hi, 2])], rate: 0.9, goal: ['b:still', 94], hands: true },
      { ar: 'بلا سكتة', how: ['تتحرك اليد في آخر النغمة الأولى، لا مع نقرة الثانية.', 'ابدأ بطيئاً جداً: المهم ترتيب الحركة قبل سرعتها.'], ms: [x.B([lo, 2], [hi, 2]), x.B([lo, 4], [hi, 4], [lo, 4], [hi, 4]), x.B([hi, 4], [lo, 4], [hi, 4], [lo, 4]), x.B([lo, 1])], rate: 1.4, goal: ['b:still', 94], hands: true }, ...inPiece(x, mi, ['b:still', 94], { hands: true })] };
  },
  place(x, f) {
    const bars = f.at.map((m) => (m.i != null ? x.E[m.i]?.mi : null)).filter((b): b is number => b != null), mi = worst(bars) ?? quickest(x, [], 0), O = x.open, U = x.next;
    return { title: 'موضع واحد للريشة', kind: 'pick', from: 'move', bars, stages: [
      { ar: 'وتر مطلق', how: ['اختر موضعاً بين الفرس والشمسية، وانظر إليه في أول ضربة ثم ارفع عينك.', 'كل الضربات في الموضع نفسه: يتحرك الرسغ ولا تنزلق الذراع.', CAMERA], ms: [0, 0, 0, 0].map(() => x.B([O, 4], [O, 4], [O, 4], [O, 4])), rate: 1.6, goal: ['b:place', 88], hands: true },
      { ar: 'بين وترين', how: ['تنزل اليد إلى الوتر الآخر على خط واحد، ولا تقترب من الزند ولا من الفرس.'], ms: [x.B([O, 4], [O, 4], [U, 4], [U, 4]), x.B([O, 4], [U, 4], [O, 4], [U, 4]), x.B([U, 4], [U, 4], [O, 4], [O, 4]), x.B([O, 2], [U, 2])], rate: 1.8, goal: ['b:place', 88], hands: true }, ...inPiece(x, mi, ['b:place', 85], { hands: true })] };
  },
  curl(x, f) {
    const bars = f.at.map((m) => (m.i != null ? x.E[m.i]?.mi : null)).filter((b): b is number => b != null), mi = worst(bars) ?? 0, on = x.used.filter((c) => { const p = x.at(c); return p && !p.open; }).slice(0, 4), a = on[0] ?? above(x, x.open), b = on[1] ?? above(x, a), c = on[2] ?? above(x, b);
    return { title: 'أصابع مقوّسة', kind: 'finger', from: 'move', bars, stages: [
      { ar: 'نغمة في كل مرة', how: ['ضع طرف الإصبع على «' + x.name(a) + '» والمفصل الأوسط مثني، كأنك تمسك كرة صغيرة.', 'قبل كل نقرة انظر إلى المفصل. إن استقام فأعد وضعه.', CAMERA], ms: [x.B([a, 2], [null, 2]), x.B([b, 2], [null, 2]), x.B([c, 2], [null, 2]), x.B([a, 1])], rate: 0.6, goal: ['b:curl', 85], hands: true },
      { ar: 'ثلاث نغمات متصلة', how: ['الأصابع قريبة من الأوتار حتى التي لا تضغط، وكلها مثنية.'], ms: [x.B([a, 4], [b, 4], [c, 4], [b, 4]), x.B([a, 4], [c, 4], [b, 4], [a, 4]), x.B([c, 4], [b, 4], [a, 4], [b, 4]), x.B([a, 1])], rate: 1.4, goal: ['b:curl', 85], hands: true }, ...inPiece(x, mi, ['b:curl', 80], { hands: true })] };
  },
  head(x) {
    const mi = 0, O = x.open, n = x.used.find((c) => c > x.open + 40) ?? above(x, O);
    return { title: 'العين على النوتة', kind: 'body', from: 'move', bars: [], stages: [
      { ar: 'نغمتان بلا نظر', how: ['انظر إلى الموضع مرة واحدة، ثم ارفع رأسك واعزف والعين على الهاتف.', 'أصغِ إلى النغمة لتعرف هل أصاب الإصبع موضعه.', CAMERA], ms: [x.B([O, 4], [n, 4], [O, 4], [n, 4]), x.B([n, 2], [O, 2]), x.B([O, 4], [n, 4], [O, 4], [n, 4]), x.B([O, 1])], rate: 1, goal: ['b:head', 80], hands: true }, ...inPiece(x, mi, ['b:head', 70], { hands: true, slow: ['اقرأ من النوتة ولا تنظر إلى الزند إلا عند انتقال اليد.', 'ضع النوتة على مستوى العين، أمامك لا على جانبك.'] })] };
  },
};
/** Quiet notes on open strings: everything that has to do with sitting is learned on them, before there is anything else to think of. */
const seated = (x: Ctx): Measure[] => [x.B([x.open, 2], [x.next, 2]), x.B([x.open, 4], [x.open, 4], [x.next, 4], [x.next, 4]), x.B([x.next, 2], [x.open, 2]), x.B([x.open, 1])], sitting = (title: string, id: FactId, how: string[], min: number) => (x: Ctx): Made => ({ title, kind: 'body', from: 'move', bars: [], stages: [{ ar: 'أوتار مطلقة', how: [...how, CAMERA], ms: seated(x), rate: 0.8, goal: [`b:${id}`, min], hands: true }, ...inPiece(x, 0, [`b:${id}`, min], { hands: true, slow: [how[0], 'لا ترفع السرعة قبل أن تنسى الجلسة لأنها صارت عادة.'] })] });
BODY.neck = sitting('زند أفقي', 'neck', ['قبل أن تبدأ ارفع الزند حتى يصير أفقياً، ثم أبعد يد العفق عنه: يجب أن يبقى العود في مكانه وحده.', 'إن نزل الزند فالعود معتمد على يد العفق. قرّبه من جسمك وثبّته بالذراع.'], 90);
BODY.drift = sitting('عود لا يتحرك', 'drift', ['ثبّت العود بين الذراع والفخذ والصدر، ثم اعزف ويد العفق حرة.', 'توقف كلما أحسست أنه انزلق، وأعده إلى مكانه قبل أن تكمل.'], 90);
BODY.bow = sitting('ظهر ورأس مستقيمان', 'bow', ['ارفع النوتة أو الهاتف إلى مستوى العين.', 'خذ نفساً قبل كل مازورة وتأكد أن الرقبة مرتاحة.'], 75);
BODY.shoulder = sitting('كتفان مرتاحان', 'shoulder', ['ارفع الكتفين إلى الأذنين ثم أنزلهما. ابدأ من هذا الوضع.', 'أنزل الكتف مع كل زفير في آخر المازورة.'], 95);
BODY.level = sitting('كتفان في مستوى واحد', 'level', ['ضع الذراع على حافة العود من غير أن ترفع الكتف. إن ارتفع فأنزل العود قليلاً.', 'انظر إلى صورتك قبل التسجيل: خط الكتفين أفقي.'], 85);

/* ---------- from a plan to an exercise ---------- */
/** A take in which everything was played exactly as written. What cannot be measured even in it is not asked for. */
export function perfect(text: string, bpm: number): TakeRec { const { piece } = parse(text), E = performance(piece).events, spt = 60 / bpm / TPQ, N = E.length, ok = 100, sm = { N, score: ok, acc: ok, timing: ok, pitch: ok, hold: ok, done: ok, steady: ok, within40: ok, pitchOk: ok, missing: 0, wrong: 0, extra: 0, leads: 0, meanDev: 0, sdDev: 0, cv: 0, drift: 0, cover: ok }; return { id: 'perfect', ts: 0, pid: '', title: '', text, plan: { mode: 'full' }, nm: piece.measures.length, bpm, bpmGiven: bpm, clicksFound: true, tuning: 0, duration: 0, file: '', vid: null, acc: 'auto', sm, sk: { ...sm }, n: E.map((e): Row => [e.mi, 0, 0, 0, 0, 0, 0, null, 0, e.tick * spt, e.i % 2 ? -1 : 1, 25]), heard: {}, ho: {}, v: 3, ex: [], tp: [], fd: [], q: { snr: 30 }, hands: null, drill: null, spt } as any; }
const METER_AR: Record<string, string> = { timing: 'الالتزام بالزمن', pitch: 'دقة موضع النغمة', hold: 'مدة النغمة', done: 'النغمات المسموعة الصحيحة', steady: 'ثبات السرعة', score: 'النتيجة' };
const isCrit = (k: string): k is CritId => RULES.some((r) => r.id === k) && !(k in METER_AR);
function stage(x: Ctx, r: Raw, ease: number): Stage {
  const base = Math.max(40, Math.min(x.t.bpm, x.p.bpm * 1.15)), title = r.ar; let text: string, target: number;
  if (r.bars) { target = r5(base * (r.to || 1)); text = excerpt(x.p, r.bars[0], r.bars[1], title, target); }
  else { const ms = r.ms!, n = ms.reduce((s, m) => s + m.notes.filter((q) => q.kind === 'n').length, 0), q = ms.reduce((s, m) => s + m.ticks, 0) / TPQ, by = r.rate ? r5((60 * r.rate * ease * q) / Math.max(1, n)) : r5(base * (r.to || 1)); target = Math.max(40, Math.min(160, by)); text = wrap(title, x.p, target, ms, ms[0].meter); }
  let [m, min] = r.goal; if (isCrit(m) && m !== 'alt' && gradeOf(perfect(text, target), x.ear).items.find((q) => q.id === m)?.v == null) { m = m === 'moves' || m === 'fingers' || m === 'flow' ? 'timing' : m === 'shift' ? 'pitch' : 'score'; min = 88; }
  const fact = m.startsWith('b:') ? (m.slice(2) as FactId) : null, goal: Goal = fact ? { metric: 'body', fact, min, ar: FACT_AR[fact] + ' ' + min + '% من الفيديو' } : isCrit(m) ? { metric: 'crit', crit: m, min, ar: RULES.find((q) => q.id === m)!.ar + ' ' + min + ' من 100' } : { metric: m as Goal['metric'], min, ar: METER_AR[m] + ' ' + min + ' من 100' }, start = r5(target * 0.7);
  return { ar: title, how: r.how, text, start, target, bpm: start, reps: r.reps || 5, goal, beside: r.beside || 'beat', ...(r.drone != null ? { drone: r.drone } : {}), ...(r.hands ? { hands: true } : {}) };
}
/** The exercise for one criterion, or null when the film gives nothing to build it from. */
export function setFor(t: TakeRec, g: Grade, id: CritId, ear: Ear, o: { now?: number; level?: Level } = {}): Drill | null {
  const x = ctxOf(t, g, ear), c = g.items.find((q) => q.id === id); if (!x || !c || c.v == null) return null; const m = MAKE[id](x, c); if (!m || !m.stages.length) return null; const now = o.now ?? Date.now(), ease = o.level === 'new' ? 0.85 : o.level === 'adv' ? 1.2 : 1, stages = m.stages.map((r) => stage(x, r, ease)), s = stages[0], hard = (q: Stage) => pointsOf(parse(q.text).piece, ear.courses, ear.a4), strict = o.level === 'new' ? -4 : o.level === 'adv' ? 2 : 0;
  // a pattern is never harder than the stage after it: where it would be, it is played slower
  for (let k = stages.length - 2; k >= 0; k--) { const lim = hard(stages[k + 1]) + 2; for (let i = 0; i < 24 && !m.stages[k].bars && stages[k].target > 50 && hard(stages[k]) > lim; i++) { const q = stages[k], to = q.target - 5; stages[k] = { ...q, target: to, start: r5(to * 0.7), bpm: r5(to * 0.7), text: q.text.replace(/^tempo: \d+/m, 'tempo: ' + to) }; } }
  stages.forEach((q) => { if (q.goal.metric === 'done') return; const min = Math.max(70, Math.min(97, q.goal.min + strict)); q.goal = { ...q.goal, ar: q.goal.ar.replace(String(q.goal.min), String(min)), min }; });
  const { ar: _, bpm, ...first } = s; void _; return { id: 'd' + now.toString(36) + 'c' + id, ts: now, kind: m.kind, from: m.from, title: m.title, why: whyOf(c, x.F), pid: t.pid, aid: t.id, bars: [...new Set(m.bars)].sort((a, b) => a - b).slice(0, 12), step: 5, ...first, bpm, status: 'new', tries: [], crit: id, was: c.v, stages, lvl: 1 };
}
/** The exercise for a habit that the picture showed. */
export function bodySetFor(t: TakeRec, g: Grade, f: Fact, ear: Ear, o: { now?: number; level?: Level } = {}): Drill | null {
  const x = ctxOf(t, g, ear), m = x && BODY[f.id]?.(x, f); if (!x || !m || !m.stages.length) return null; const now = o.now ?? Date.now(), ease = o.level === 'new' ? 0.85 : o.level === 'adv' ? 1.2 : 1, stages = m.stages.map((r) => stage(x, r, ease)), { ar: _, bpm, ...first } = stages[0]; void _;
  return { id: 'd' + now.toString(36) + 'b' + f.id, ts: now, kind: m.kind, from: m.from, title: m.title, why: f.ar + ': ' + f.v + '% من ' + f.n + (f.of === 'pic' ? ' لقطة' : ' نقرة') + ' في هذا الفيديو. ' + f.say, pid: t.pid, aid: t.id, bars: [...new Set(m.bars)].sort((a, b) => a - b).slice(0, 12), step: 5, ...first, bpm, status: 'new', tries: [], fact: f.id, was: f.v, stages, lvl: 1 };
}
/** The habits of a film that are worth an exercise, the one furthest from its measure first. */
export const bodySets = (t: TakeRec, g: Grade, ear: Ear, o: { max?: number; now?: number; level?: Level } = {}): Drill[] => (t.body?.facts || []).filter((f) => f.is === 'work' && BODY[f.id]).sort((a, b) => a.v / NEED[a.id][0] - b.v / NEED[b.id][0]).slice(0, o.max ?? 2).map((f) => { try { return bodySetFor(t, g, f, ear, o); } catch (e) { console.warn('exercise', f.id, e); return null; } }).filter((d): d is Drill => !!d);
/** The heaviest thing that was found for a criterion. */
const worstOf = (F: Finding[], id: CritId): Finding | undefined => F.filter((f) => critOf(f) === id && !f.data.key).sort((a, b) => b.sev - a.sev || b.n - a.n)[0];
/** The result of the film that asks for the exercise: the criterion with its number, and what was found, in the numbers of the film. */
export const whyOf = (c: Crit, F: Finding[] = []): string => { const f = worstOf(F, c.id), dot = (s: string) => (/[.؟!]$/.test(s) ? s : s + '.'); return c.ar + ': ' + c.v + ' من 100 في هذا الفيديو. ' + (f ? dot(f.title) + ' ' + dot(f.detail) : c.ev.filter((e) => !/^بلا |^لا |^أخذت|^وصلت/.test(e)).slice(0, 2).join(' ')); };
/** Which criterion a finding belongs to, so that it can point to its exercise. */
export const critOf = (f: Pick<Finding, 'kind' | 'by' | 'id'>): CritId => (f.id === 'v-alt' || f.id === 'v-pick' ? 'alt' : ({ wrong: 'notes', miss: 'notes', high: 'notes', low: 'notes', late: 'time', early: 'time', tempo: 'steady', slip: 'flow', move: 'moves', extra: 'clean', lift: 'clean', repeat: 'pick', string: 'other' } as Record<Kind, CritId>)[f.kind]);
/** What to work on after a film: the criteria that cost the most, heaviest first, and those in which something serious was found, even once. A very good film still names its two weakest sides. */
export function wanted(g: Grade, F: Finding[] = []): Crit[] { const L = g.items.filter((c) => c.v != null).map((c) => { const bad = F.filter((f) => f.sev >= 3 && !f.data.key && f.kind !== 'string' && critOf(f) === c.id).reduce((s, f) => s + 45 * f.sev, 0); return { c, bad, lost: (100 - c.v!) * c.w + bad }; }).sort((a, b) => b.lost - a.lost); return L.filter((q, i) => q.bad > 0 || q.c.v! < 85 || (i < 2 && q.c.v! < 95)).map((q) => q.c); }
/** The music of a stage without its title and tempo: two exercises with the same notes are one. */
const notesOf = (text: string) => text.split('\n').filter((l) => l.startsWith('|')).join();
export function setsFor(t: TakeRec, g: Grade, ear: Ear, o: { max?: number; now?: number; level?: Level } = {}): Drill[] { const out: Drill[] = [], seen = new Set<string>(); for (const c of wanted(g, t.fd)) { if (out.length >= (o.max ?? 4)) break; let d: Drill | null = null; try { d = setFor(t, g, c.id, ear, o); } catch (e) { console.warn('exercise', c.id, e); } if (!d) continue; const key = notesOf(d.stages![0].text); if (seen.has(key)) continue; seen.add(key); out.push(d); } return out; }
