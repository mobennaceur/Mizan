/* The thirteen criteria by which a film of the playing is judged. Each has a fixed weight, a number from 0 to 100, the measurements it rests on, and where they come from: the sound of the
   film or its picture. Where a film cannot show a criterion there is no number but the reason, and its weight is left out of the total. Nothing is read here but what was measured in the
   film and saved with it, so an evaluation gives the same numbers whenever it is opened, and old evaluations are judged by the same rule as new ones. */
import { mean, median, std } from './dsp.ts';
import { type Place, placeOf } from './errors.ts';
import { type Review, played, review } from './mastery.ts';
import { type Row, type TakeRec, partsOfTake } from './progress.ts';
import { TPQ } from './score.ts';
import type { Course } from './tuner.ts';
import { judgePiece } from './verdict.ts';

export type CritId = 'notes' | 'time' | 'steady' | 'moves' | 'clean' | 'pick' | 'alt' | 'fingers' | 'press' | 'shift' | 'voice' | 'flow' | 'other';
export type From = 'sound' | 'film' | 'both';
export interface Rule { id: CritId; ar: string; /** its share of the total, in hundredths */ w: number; /** what is measured, in a sentence */ how: string; /** what a film of an oud cannot show of it */ cannot?: string }
/** The weights are fixed: they stand here, in the app, and in docs/EVALUATION.md, and add up to a hundred. */
export const RULES: Rule[] = [
  { id: 'notes', ar: 'إصابة النغمات', w: 20, how: 'كم نغمة عُزفت كما كُتبت، وبُعد كل نغمة عن موضعها بالسنت.' },
  { id: 'time', ar: 'الالتزام بالزمن', w: 15, how: 'بُعد كل ضربة عن وقتها المكتوب، على المترونوم المسموع في الفيديو أو على نبضك أنت.' },
  { id: 'steady', ar: 'ثبات السرعة', w: 8, how: 'السرعة مازورة بعد مازورة: كم تتقلب، وهل تتسارع أو تتباطأ من الأول إلى الآخر.' },
  { id: 'moves', ar: 'الانتقال بين النغمات', w: 10, how: 'كم انتقالاً وصل في وقته ولم تنقطع قبله النغمة السابقة.' },
  { id: 'clean', ar: 'النظافة والوضوح', w: 10, how: 'النقرات الزائدة، والأوتار التي ترنّ بلا قصد، والنغمات المقطوعة قبل أوانها أو الخافتة جداً.' },
  { id: 'pick', ar: 'التحكم في الريشة', w: 6, how: 'تقارب القوة بين الضربات المتجاورة من الصوت، وتقارب اتساع حركة اليد من الصورة.', cannot: 'زاوية الريشة وعمقها بين الأوتار لا تظهر في فيديو من الأمام.' },
  { id: 'alt', ar: 'تناوب الريشة', w: 6, how: 'اتجاه كل ضربة من حركة اليد في الصورة: هل تتناوب نزولاً وصعوداً في النغمات السريعة، وهل توافق العلامات المكتوبة.', cannot: 'الصوت وحده لا يثبت اتجاه الضربة.' },
  { id: 'fingers', ar: 'سرعة الأصابع واستقلالها', w: 7, how: 'النغمات السريعة المتتالية: كم منها وصل صحيحاً وفي وقته، وانتظام ما بينها، وأي إصبع يتأخر عن بقية الأصابع.', cannot: 'يُقاس أثر الحركة في الصوت. شكل الأصابع وارتفاعها عن الأوتار لا يُقاسان من صورة واحدة. ورقم الإصبع هو المعتاد لهذا الموضع، لا ما شوهد.' },
  { id: 'press', ar: 'الضغط على الأوتار', w: 5, how: 'نغمات تنطفئ أسرع بكثير من مثيلاتها، ونغمات سُمع مكانها الوتر المطلق: كلاهما علامة إصبع لم يثبّت الوتر.', cannot: 'قوة الضغط نفسها لا تُقاس من فيديو. المقيس أثرها في الصوت.' },
  { id: 'shift', ar: 'تغيير الموضع والمقام', w: 3, how: 'النغمات التي تأتي بعد قفزة على الزند أو بعد تحويل إلى مقام آخر: كم منها وصل في وقته وموضعه.' },
  { id: 'voice', ar: 'التعبير والقوة والخفوت', w: 4, how: 'المدى بين القوي والخافت، ونبر أول المازورة، وأثر علامات القوة المكتوبة.', cannot: 'الهاتف يسوّي قوة الصوت وحده أثناء التصوير، فقد يكون المدى الحقيقي أوسع مما يُقاس.' },
  { id: 'flow', ar: 'الاستمرار والانتظام', w: 4, how: 'التوقفات، والنبضات الضائعة، وكم وصلت من المكتوب.' },
  { id: 'other', ar: 'تقنيات أخرى مقيسة', w: 2, how: 'مدة كل نغمة حتى التي بعدها، ودوزان الأوتار المطلقة، ومصدر حركة الريشة: الرسغ أم الذراع.', cannot: 'الجلسة وشدّ العضلات لا يقيسهما ميزان.' },
];
export const ruleOf = (id: CritId): Rule => RULES.find((r) => r.id === id)!;
export interface Crit { id: CritId; ar: string; w: number; /** 0 to 100, or nothing when the film does not show it */ v: number | null; from: From; /** the measurements behind the number */ ev: string[]; /** why there is no number */ why?: string; /** bars where it went wrong */ bars: number[] }
export interface Grade { /** the weighted mean of what was measured */ total: number | null; /** how much of the weight was measured, in hundredths */ cover: number; items: Crit[]; /** notes that were played */ n: number; /** enough was measured to speak of a level */ enough: boolean }
export interface Ear { courses: Pick<Course, 'i' | 'ar' | 'freq'>[]; a4?: number }

const few = (n: number, one: string, two: string, some: string, many: string) => (n === 1 ? one : n === 2 ? two : n + ' ' + (n <= 10 ? some : many)), notesAr = (n: number) => few(n, 'نغمة واحدة', 'نغمتان', 'نغمات', 'نغمة'), lim = (v: number) => Math.round(Math.max(0, Math.min(100, v))), uniq = (a: number[]) => [...new Set(a)].sort((x, y) => x - y);
/** A noun after a number that is written in figures: three to ten take the plural. */
const np = (n: number, some: string, one: string) => (n >= 3 && n <= 10 ? some : one);
const barsAr = (a: number[], max = 5) => { const u = uniq(a).map((v) => v + 1); return u.length === 1 ? 'المازورة ' + u[0] : u.length === 2 ? 'المازورتين ' + u[0] + ' و' + u[1] : 'المازورات ' + u.slice(0, max).join('، ') + (u.length > max ? ' وغيرها' : ''); };
const MISS = 1, WRONG = 2, OUT = 16;
/** Notes shorter than this after the one before are quick: about three in a second. */
export const QUICK = 0.34;
/** A stopped note is called choked when it dies this much faster than the middle of the take, in dB a second. In real playing the middle is 18 to 28 and nineteen of twenty notes stay under 64. */
export const choked = (fall: number, mid: number) => fall > mid + Math.max(45, 1.6 * mid);

/** The quick notes that follow one another on different pitches: what they show about the fingers. */
export interface Fingers { n: number; good: number; /** notes a second in the fastest clean run of four */ top: number; /** scatter of the gaps against the written ones */ uneven: number; slow: { finger: string; ms: number; n: number } | null; bars: number[]; /** the longest stretch of quick notes, as numbers of notes */ run: [number, number] | null }
export function fingersOf(t: TakeRec, ear: Ear): Fingers | null {
  const { perf, ok } = played(t); if (!ok) return null; const E = perf.events, R = t.n, spt = t.spt || 60 / t.bpm / TPQ, P = E.map((e) => placeOf(e.cents, ear.courses, ear.a4)), Q: number[] = []; let top = 0, run: [number, number] | null = null, a = -1;
  for (let i = 1; i < E.length; i++) { const quick = (E[i].tick - E[i - 1].tick) * spt <= QUICK && E[i].cents !== E[i - 1].cents && !(R[i][8] & OUT) && !(R[i - 1][8] & OUT) && !(P[i]?.open && P[i - 1]?.open); if (quick) { Q.push(i); if (a < 0) a = i - 1; if (!run || i - a > run[1] - run[0]) run = [a, i]; } else a = -1; }
  if (Q.length < 8) return null; const fine = (i: number) => !(R[i][8] & (MISS | WRONG)) && R[i][2] <= 1, good = Q.filter(fine).length, gaps: number[] = [];
  for (const i of Q) { const x = R[i][9], y = R[i - 1][9]; if (x != null && y != null) { const want = (E[i].tick - E[i - 1].tick) * spt; gaps.push((x - y) / want - 1); } }
  for (let i = 3; i < E.length; i++) if ([i, i - 1, i - 2].every((k) => Q.includes(k) && fine(k)) && fine(i - 3) && R[i][9] != null && R[i - 3][9] != null) top = Math.max(top, 3 / (R[i][9]! - R[i - 3][9]!));
  const by = new Map<string, number[]>(); for (const i of Q) { const p = P[i], d = R[i][5]; if (!p || p.open || d == null || R[i][8] & (MISS | WRONG)) continue; by.set(p.finger, [...(by.get(p.finger) || []), d]); } const L = [...by].filter(([, v]) => v.length >= 4).map(([finger, v]) => ({ finger, ms: median(v), n: v.length })), rest = (f: string) => L.filter((x) => x.finger !== f).map((x) => x.ms), w = L.map((x) => ({ ...x, d: rest(x.finger).length ? x.ms - mean(rest(x.finger)) : 0 })).sort((x, y) => y.d - x.d)[0];
  return { n: Q.length, good, top: Math.round(top * 10) / 10, uneven: gaps.length > 5 ? Math.round(std(gaps.filter((g) => Math.abs(g) < 0.8)) * 100) : 0, slow: w && w.d >= 18 ? { finger: w.finger, ms: Math.round(w.d), n: w.n } : null, bars: uniq(Q.filter((i) => !fine(i)).map((i) => E[i].mi)), run };
}
/** Notes that died as if the string had not been held down, and notes in whose place the open string of the same course was heard. */
export interface Press { n: number; dead: number[]; open: number[]; /** no number was kept: the take is older than this measurement */ old: boolean }
export function pressOf(t: TakeRec, ear: Ear): Press | null {
  const { perf, ok } = played(t); if (!ok) return null; const E = perf.events, P = E.map((e) => placeOf(e.cents, ear.courses, ear.a4)), R = t.n, F = R.map((r, i) => ({ i, f: r[11] })).filter((x): x is { i: number; f: number } => x.f != null && !(R[x.i][8] & (MISS | WRONG | OUT))), held = F.filter((x) => P[x.i] && !P[x.i]!.open), mid = held.length ? Math.max(8, median(held.map((x) => x.f))) : 0;
  const open = R.map((r, i) => ({ r, i })).filter(({ r, i }) => { const p = P[i]; if (!(r[8] & WRONG) || !p || p.open) return false; const c = E[i].cents + (t.ho?.[i] ?? 9999), q = placeOf(c, ear.courses, ear.a4); return !!q && q.open && q.course === p.course && Math.abs(q.semis) < 0.6; }).map((x) => x.i);
  return { n: held.length, dead: held.filter((x) => choked(x.f, mid)).map((x) => x.i), open, old: !R.some((r) => r.length > 11 && r[11] != null) };
}
/** Notes that come right after the hand had to move along the neck, or after the melody turned to another maqam. */
export interface Shifts { neck: number[]; maqam: number[]; names: string[] }
export function shiftsOf(t: TakeRec, ear: Ear): Shifts {
  const { piece, perf, ok } = played(t), out: Shifts = { neck: [], maqam: [], names: [] }; if (!ok) return out; const E = perf.events, P = E.map((e) => placeOf(e.cents, ear.courses, ear.a4)), high = (p: Place | null) => !!p && p.semis > 5.2;
  for (let i = 1; i < E.length; i++) { const a = P[i - 1], b = P[i]; if (a && b && !b.open && !a.open && (high(a) !== high(b) || (high(b) && Math.abs(a.semis - b.semis) >= 4))) out.neck.push(i); } for (const i of (t.hands?.ok?.fret && t.hands?.shifts?.at) || []) if (!out.neck.includes(i)) out.neck.push(i);
  try { const v = judgePiece(piece); (v?.path || []).forEach((g, k) => { if (!k || g.few || g.p < 0.6 || !['visit', 'out'].includes(g.role)) return; const L = Array.from({ length: Math.min(6, g.b - g.a + 1) }, (_, j) => g.a + j).filter((i) => i < E.length); out.maqam.push(...L); out.names.push(g.ar + ' على ' + g.on); }); } catch { /* a melody without a maqam */ }
  return out;
}

const kept = new Map<string, { n: unknown; fd: unknown; h: unknown; key: string; g: Grade }>();
/** The thirteen criteria of a take. */
export function gradeOf(t: TakeRec, ear: Ear): Grade { const key = ear.courses.map((c) => c.freq.toFixed(2)).join() + t.bpm, c = kept.get(t.id); if (c && c.n === t.n && c.fd === t.fd && c.h === t.hands && c.key === key) return c.g; const g = work(t, ear); if (kept.size > 400) kept.clear(); kept.set(t.id, { n: t.n, fd: t.fd, h: t.hands, key, g }); return g; }
function work(t: TakeRec, ear: Ear): Grade {
  const R = t.n, sm = t.sm || {}, P = partsOfTake(t), on = R.filter((r) => !(r[8] & OUT)), N = on.length, { perf, ok } = played(t), E = perf.events, miss = on.filter((r) => r[8] & MISS).length, wrong = on.filter((r) => r[8] & WRONG).length, H = t.hands, noisy = (t.q?.snr ?? 99) < 10, out: Partial<Record<CritId, Omit<Crit, 'id' | 'ar' | 'w'>>> = {}; let V: Review | null = null; try { V = review(t, [], []); } catch { /* an old record of another shape */ }
  const put = (id: CritId, v: number | null, from: From, ev: string[], why = '', bars: number[] = []) => { out[id] = { v: v == null ? null : lim(v), from, ev: ev.filter(Boolean), bars: uniq(bars), ...(v == null ? { why } : {}) }; }, at = (f: (r: Row) => boolean) => on.filter(f).map((r) => r[0]);
  // 1. the notes themselves
  const right = N - miss - wrong, fd = t.fd || [], named = fd.filter((f) => ['wrong', 'low', 'high'].includes(f.kind) && !f.data.key).slice(0, 2).map((f) => f.title + '.'); // a wrong note is heard by everybody: one in twenty costs twenty-five points, one in five sixty
  const off = N ? (N - right) / N : 0, hit = Math.max(0, 100 - 500 * Math.min(0.05, off) - 235 * Math.max(0, off - 0.05)); put('notes', N ? (P?.pitch == null ? hit : 0.65 * hit + 0.35 * P.pitch) : null, 'sound', [right + ' من ' + N + np(N, ' نغمات', ' نغمة') + ' كما كُتبت' + (miss ? '، و' + (miss === 1 ? 'واحدة لم تُسمع' : miss + ' لم تُسمع') : '') + (wrong ? '، و' + (wrong === 1 ? 'واحدة سُمع غيرها' : wrong + ' سُمع غيرها') : '') + '.', sm.pitchOk != null ? sm.pitchOk + '% من النغمات على أقل من ربع نصف صوت من موضعها.' : '', ...named], 'لم تُسمع نغمات كافية.', at((r) => !!(r[8] & (MISS | WRONG)) || (r[3] ?? 0) >= 2));
  // 2, 3. time and tempo
  put('time', P?.timing == null ? null : sm.within40 == null ? P.timing : 0.5 * P.timing + 0.5 * sm.within40, 'sound', [(sm.within40 != null ? sm.within40 + '% من الضربات في حدود 40 جزءاً من الألف من وقتها. ' : '') + (t.clicksFound ? 'المرجع هو المترونوم المسموع في الفيديو.' : 'المرجع نبضك أنت، إذ لا مترونوم مسموعاً في الفيديو.'), t.clicksFound && Math.abs(sm.meanDev || 0) >= 12 ? (sm.meanDev > 0 ? 'تأتي بعد المترونوم' : 'تسبق المترونوم') + ' بنحو ' + Math.abs(Math.round(sm.meanDev)) + ' جزءاً من الألف في المتوسط.' : ''], 'لم تُسمع ضربات كافية لقياس الزمن.', at((r) => !(r[8] & MISS) && r[2] >= 2));
  const tp = t.tp || [], bp = tp.map((x) => x.bpm); put('steady', P?.steady ?? null, 'sound', [bp.length > 2 ? 'السرعة بين ' + Math.round(Math.min(...bp)) + ' و' + Math.round(Math.max(...bp)) + ' حول ' + Math.round(t.bpm) + '.' : '', Math.abs(sm.drift || 0) > 2.5 ? (sm.drift > 0 ? 'تسارعت ' : 'تباطأت ') + Math.abs(Math.round(sm.drift)) + '% من أول العزف إلى آخره.' : 'لا تسارع ولا تباطؤ من الأول إلى الآخر.'], 'العزف أقصر من ثلاث مازورات متصلة.', offBars(tp, perf.order));
  // 4. moves
  const M = V?.moves, mv = fd.find((f) => f.kind === 'move'), broke: number[] = []; if (ok) for (let i = 1; i < E.length; i++) { const a = R[i - 1], b = R[i]; if (!(a[8] & 19) && !(b[8] & 19) && E[i].cents !== E[i - 1].cents && (b[2] > 1 || (a[4] ?? 0) >= 2)) broke.push(b[0]); } put('moves', M ? M.score : null, 'sound', M ? [M.good + ' من ' + M.of + np(M.of, ' انتقالات', ' انتقالاً') + ' وصلت في وقتها وبلا انقطاع.', mv ? mv.title + ': ' + mv.detail : ''] : [], 'لا انتقالات كافية بين نغمات مختلفة.', broke);
  // 5. clean
  if (noisy) put('clean', null, 'sound', [], 'الضجيج في الفيديو قريب من مستوى العزف، فلا يُعرف ما هو من العود وما هو من حوله.');
  else { const ex = (t.ex || []).filter((x) => !x.same), dirty = new Set<number>(ex.map((x) => x.after)); let lift = 0, faint = 0; R.forEach((r, i) => { if (r[8] & (OUT | MISS)) return; if ((r[4] ?? 0) >= 2) { lift++; dirty.add(i); } if (r[10] != null && r[10] < -14) { faint++; dirty.add(i); } }); const open = fd.find((f) => f.kind === 'extra' && f.data.course != null); put('clean', N ? 100 - 260 * (dirty.size / N) : null, 'sound', [ex.length ? few(ex.length, 'نقرة زائدة واحدة', 'نقرتان زائدتان', 'نقرات زائدة', 'نقرة زائدة') + '.' : 'بلا نقرات زائدة.', open ? open.title + '.' : '', lift ? notesAr(lift) + ' رُفع عنها الإصبع قبل أوانها.' : '', faint ? notesAr(faint) + ' أخفت من بقية العزف بكثير.' : ''], 'لم تُسمع نغمات كافية.', [...dirty].filter((i) => R[i]).map((i) => R[i][0])); }
  // 6, 7. the plectrum
  const hand = !!H?.ok?.pick && !noisy, blind = !H ? 'لم تُفحص اليدان في هذا الفيديو. شغّل «افحص حركة اليدين» قبل التقييم.' : (H.unsaid || []).find((x: string) => /الريشة|اليدان|اليدين|لقطات/.test(x)) || 'يد الريشة لم تظهر بوضوح كافٍ. صوّر من الأمام واليد كلها داخل الإطار.', jumps: number[] = [], weak: number[] = [];
  if (ok) for (let i = 1; i < E.length; i++) { const a = R[i - 1], b = R[i]; if (a[8] & 19 || b[8] & 19 || a[10] == null || b[10] == null || !(E[i].tick - E[i - 1].tick <= 24 || E[i].cents === E[i - 1].cents)) continue; const d = Math.abs(b[10]! - a[10]!); jumps.push(d); if (d > 7) weak.push(b[0]); }
  const force = jumps.length >= 5 ? mean(jumps) : null, wide = hand && H.even != null ? H.even as number : null, pk = [force != null ? 100 - 11 * Math.max(0, force - 2) : null, wide != null ? 100 - 110 * Math.max(0, wide - 0.25) : null].filter((x): x is number => x != null);
  put('pick', pk.length ? mean(pk) : null, wide != null && force != null ? 'both' : wide != null ? 'film' : 'sound', [force != null ? 'فرق القوة بين ضربتين متجاورتين ' + force.toFixed(1).replace('.0', '') + ' ديسيبل في المتوسط.' : '', wide != null ? 'اتساع الضربة يختلف ' + Math.round(100 * wide) + '% عن معتادك.' : 'اتساع الضربة لم يُقس: ' + blind], 'لا ضربات متجاورة كافية، ' + blind, weak);
  const al = H?.alt, mk = H?.marked, aN = al?.n || 0, mN = mk?.n || 0; if (!hand) put('alt', null, 'film', [], noisy ? 'الضجيج يمنع ربط الضربات بالصورة.' : blind); else if (aN < 5 && mN < 4) put('alt', null, 'film', [], 'لا نغمات سريعة متتالية على وتر واحد تكفي للحكم: ' + (aN ? 'وُجد منها ' + aN : 'لم يوجد منها شيء') + ' في اللقطات المفحوصة.');
  else { const wA = aN >= 5 ? aN : 0, wM = mN >= 4 ? mN : 0; put('alt', (100 * ((wA ? wA * (1 - al.same / aN) : 0) + (wM ? wM * (mk.ok / mN) : 0))) / (wA + wM), 'film', [wA ? 'تناوب الاتجاه في ' + (aN - al.same) + ' من ' + aN + np(aN, ' نغمات', ' نغمة') + ' سريعة متتالية.' : '', wM ? 'وافق اتجاه الريشة العلامات المكتوبة في ' + mk.ok + ' من ' + mN + '.' : ''], '', [...(al?.at || []), ...(mk?.bad || [])].map((i: number) => R[i]?.[0]).filter((x: any) => x != null)); }
  // 8, 9. the left hand
  const fg = fingersOf(t, ear); put('fingers', fg ? 0.7 * ((100 * fg.good) / fg.n) + 0.3 * (100 - 4 * Math.max(0, fg.uneven - 8)) : null, 'sound', fg ? [fg.good + ' من ' + fg.n + np(fg.n, ' نغمات', ' نغمة') + ' سريعة وصلت صحيحة وفي وقتها' + (fg.top ? '، وأسرع مقطع نظيف ' + fg.top + ' نغمات في الثانية.' : '.'), fg.slow ? fg.slow.finger + ' يتأخر عن بقية الأصابع بنحو ' + fg.slow.ms + ' جزءاً من الألف، على ' + fg.slow.n + np(fg.slow.n, ' نغمات', ' نغمة') + '.' : ''] : [], 'لا مقاطع سريعة في هذا العزف تكفي للحكم: يلزم ثماني نغمات أسرع من ثلاث في الثانية.', fg?.bars || []);
  const pr = pressOf(t, ear), badP = pr ? pr.dead.length + pr.open.length : 0; put('press', noisy || !pr || pr.old || pr.n < 8 ? null : 100 - 420 * (badP / (pr.n + pr.open.length)), 'sound', pr && !pr.old ? [badP ? '' : 'لا نغمة انطفأت قبل مثيلاتها، من ' + pr.n + np(pr.n, ' نغمات', ' نغمة') + ' بالإصبع.', pr.dead.length ? notesAr(pr.dead.length) + ' من ' + pr.n + ' انطفأت أسرع بكثير من مثيلاتها، في ' + barsAr(pr.dead.map((i) => R[i][0])) + '.' : '', pr.open.length ? notesAr(pr.open.length) + ' سُمع مكانها الوتر المطلق.' : ''] : [], noisy ? 'الضجيج في الفيديو يخفي انطفاء النغمات.' : pr?.old ? 'هذا التقييم أقدم من هذا القياس. أعد تقييم الفيديو ليظهر.' : 'لا نغمات كافية بالإصبع، طويلة بما يكفي لقياس انطفائها.', pr ? [...pr.dead, ...pr.open].map((i) => R[i][0]) : []);
  // 10. positions and maqams
  const sh = shiftsOf(t, ear), land = (L: number[]) => { const q = uniq(L).filter((i) => R[i] && !(R[i][8] & OUT)), g = q.filter((i) => !(R[i][8] & (MISS | WRONG)) && R[i][2] <= 1 && (R[i][3] ?? 0) <= 1); return { n: q.length, g: g.length, bad: q.filter((i) => !g.includes(i)).map((i) => R[i][0]) }; }, nk = land(sh.neck), mq = land(sh.maqam), sN = (nk.n >= 3 ? nk.n : 0) + (mq.n >= 4 ? mq.n : 0);
  put('shift', sN ? (100 * ((nk.n >= 3 ? nk.g : 0) + (mq.n >= 4 ? mq.g : 0))) / sN : null, nk.n >= 3 && H?.ok?.fret ? 'both' : 'sound', [nk.n >= 3 ? nk.g + ' من ' + nk.n + np(nk.n, ' انتقالات', ' انتقالاً') + ' على الزند وصلت في وقتها وموضعها.' : '', mq.n >= 4 ? 'التحويل إلى ' + [...new Set(sh.names)].slice(0, 2).join(' وإلى ') + ': ' + mq.g + ' من ' + mq.n + np(mq.n, ' نغمات', ' نغمة') + ' في وقتها وموضعها.' : ''], 'المقطوعة كلها في موضع واحد على الزند وفي مقام واحد، فلا انتقال يُحكم عليه.', [...(nk.n >= 3 ? nk.bad : []), ...(mq.n >= 4 ? mq.bad : [])]);
  // 11, 12, 13
  const D = V?.dyn; put('voice', D && !noisy ? D.score : null, 'sound', D ? ['المدى بين القوي والخافت ' + D.range + ' ديسيبل.', D.accent != null ? 'أول المازورة ' + (D.accent > 0 ? 'أقوى' : 'أضعف') + ' من غيره بـ ' + Math.abs(D.accent) + ' ديسيبل.' : '', D.marks.length ? 'علامات القوة المكتوبة: سُمع أثر ' + D.marks.filter((m) => m.ok).length + ' من ' + D.marks.length + '.' : '', V?.orn ? 'الزخارف المكتوبة: سُمعت ' + V.orn.heard + ' من ' + V.orn.asked + '.' : ''] : [], noisy ? 'الضجيج في الفيديو يخفي الخافت من العزف.' : 'لم تُقس قوة النغمات في هذا التقييم. أعد تقييم الفيديو ليظهر.');
  const fl = V?.flow, slips = fd.filter((f) => f.kind === 'slip'), cover = Math.min(100, sm.cover ?? Math.round((100 * N) / Math.max(1, R.length))); put('flow', fl ? 0.65 * fl.score + 0.35 * cover - 8 * slips.length : null, 'sound', fl ? [fl.stops.length ? few(fl.stops.length, 'توقف واحد', 'توقفان', 'توقفات', 'توقفاً') + ' عند ' + barsAr(fl.stops.map((s) => s.mi)) + '.' : 'بلا توقف.', cover >= 97 ? 'وصلت إلى آخر المكتوب.' : 'عُزف ' + cover + '% من المكتوب.', slips.length ? 'ضاع النبض ' + few(slips.length, 'مرة واحدة', 'مرتين', 'مرات', 'مرة') + '.' : ''] : [], 'العزف أقصر من أن يُحكم على استمراره.', [...(fl?.stops || []).map((s) => s.mi), ...slips.flatMap((f) => f.bars)]);
  const pegs = fd.filter((f) => f.kind === 'string' && f.by !== 'video' && f.data.course != null); put('other', P?.hold == null ? null : P.hold - 8 * pegs.length, H?.arm != null && hand ? 'both' : 'sound', [sm.leads ? notesAr(sm.leads) + ' طويلة انتهت قبل أوانها.' : 'أخذت النغمات مدتها.', pegs.length ? pegs.map((f) => f.title).slice(0, 2).join('، ') + '.' : Math.abs(t.tuning || 0) >= 10 ? 'العود كله ' + (t.tuning > 0 ? 'أعلى' : 'أخفض') + ' من المرجع بـ ' + Math.abs(Math.round(t.tuning)) + ' سنتاً، ولم يُحسب خطأً.' : 'الدوزان مطابق.', H?.arm != null && hand ? (H.arm > 0.75 ? 'حركة الريشة من الذراع أكثر من الرسغ.' : 'حركة الريشة من الرسغ.') : ''], 'لم تُقس مدد النغمات.', at((r) => (r[4] ?? 0) >= 2));
  const items = RULES.map((r): Crit => ({ id: r.id, ar: r.ar, w: r.w, ...out[r.id]! })), m = items.filter((x) => x.v != null), w = m.reduce((s, x) => s + x.w, 0); return { total: w ? Math.round(m.reduce((s, x) => s + x.w * x.v!, 0) / w) : null, cover: w, items, n: N, enough: w >= 60 && N >= 16 };
}
/** Bars whose tempo strays most from the tempo of the take. */
function offBars(tp: { bar: number; bpm: number }[], order: number[]): number[] { if (tp.length < 4) return []; const m = median(tp.map((x) => x.bpm)); return tp.filter((x) => Math.abs(x.bpm / m - 1) > 0.06).map((x) => order[x.bar] ?? x.bar); }

/** Two evaluations side by side, by the criteria that were measured in both. */
export interface Against { /** the difference of the totals over the criteria they share */ d: number; shared: number; up: { ar: string; id: CritId; d: number; v: number }[]; down: { ar: string; id: CritId; d: number; v: number }[] }
export function against(now: Grade, was: Grade, least = 5): Against | null {
  const L = now.items.map((x, i) => ({ x, y: was.items[i] })).filter(({ x, y }) => x.v != null && y?.v != null), w = L.reduce((s, q) => s + q.x.w, 0); if (!w) return null; const sum = (f: (q: (typeof L)[number]) => number) => L.reduce((s, q) => s + q.x.w * f(q), 0) / w, ch = L.map(({ x, y }) => ({ ar: x.ar, id: x.id, d: x.v! - y!.v!, v: x.v! }));
  return { d: Math.round(sum((q) => q.x.v!) - sum((q) => q.y.v!)), shared: w, up: ch.filter((c) => c.d >= least).sort((a, b) => b.d - a.d), down: ch.filter((c) => c.d <= -least).sort((a, b) => a.d - b.d) };
}
/** The criteria that carry a playing, and those that hold it back, the heavier ones first. */
export const strongOf = (g: Grade): Crit[] => g.items.filter((x) => (x.v ?? 0) >= 88).sort((a, b) => b.w - a.w || b.v! - a.v!);
export const weakOf = (g: Grade): Crit[] => g.items.filter((x) => x.v != null && x.v < 78).sort((a, b) => (78 - b.v!) * b.w - (78 - a.v!) * a.w);
