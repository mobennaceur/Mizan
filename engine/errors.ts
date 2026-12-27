/* From grades to findings: what went wrong, where on the score, how sure we are, the likely cause, and which drill treats it.
   'proven' = follows from the measured sound; 'likely' = the usual explanation of such a measurement, stated as such. */
import { mean, median } from './dsp.ts';
import type { Assessment, NoteGrade } from './assess.ts';
import type { Course } from './tuner.ts';

export type Kind = 'wrong' | 'miss' | 'extra' | 'late' | 'early' | 'high' | 'low' | 'lift' | 'move' | 'tempo' | 'slip' | 'string' | 'repeat';
export interface Finding {
  id: string; kind: Kind; sev: 1 | 2 | 3 | 4; title: string; detail: string; cause: string; sure: 'proven' | 'likely';
  at: { mi: number; ni: number; i: number }[]; bars: number[]; n: number; of: number; by: 'audio' | 'video';
  data: { from?: number; to?: number; cents?: number; value?: number; mi?: number; course?: number; /** the sign on the sheet should be looked at again */ key?: boolean };
}
export interface Place { course: number; semis: number; open: boolean; finger: string; name: string }
const FINGERS = ['مطلق', 'السبابة', 'الوسطى', 'البنصر', 'الخنصر'];
/** Where a sounding pitch is usually played in first position, for a given tuning. */
export function placeOf(cents: number, courses: Pick<Course, 'i' | 'ar' | 'freq'>[], a4 = 440): Place | null {
  if (!courses.length) return null; const c = courses.map((q) => ({ i: q.i, ar: q.ar, c: 6900 + 1200 * Math.log2(q.freq / a4) })).sort((a, b) => a.c - b.c); let s = c[0];
  for (const q of c) if (q.c <= cents + 40) s = q; const semis = Math.round((cents - s.c) / 50) / 2; if (semis < -0.5) return null;
  const f = semis < 0.75 ? 0 : semis <= 1.5 ? 1 : semis <= 2.5 ? 2 : semis <= 3.5 ? 3 : 4; return { course: s.i, semis, open: f === 0, finger: FINGERS[f], name: s.ar };
}
/** The same fault in two takes has the same key, so that takes can be compared. */
export const keyOf = (f: Pick<Finding, 'kind' | 'data' | 'bars'>): string => f.kind + '|' + (f.data.from !== undefined ? Math.round(f.data.from / 25) + '>' + Math.round(f.data.to! / 25) : f.kind === 'string' || f.kind === 'extra' ? 'c' + (f.data.course ?? '-') : f.data.cents !== undefined ? 'p' + Math.round(f.data.cents / 25) + (f.kind === 'wrong' ? '~' + Math.round((f.data.value || 0) / 50) : '') : f.bars.length === 1 ? 'b' + f.bars[0] : 'all');
const uniq = (a: number[]) => [...new Set(a)].sort((x, y) => x - y);
export const barList = (a: number[], max = 6): string => { const u = uniq(a).map((v) => v + 1); return u.length === 1 ? 'المازورة ' + u[0] : u.length === 2 ? 'المازورتين ' + u[0] + ' و' + u[1] : 'المازورات ' + u.slice(0, max).join('، ') + (u.length > max ? ' وغيرها' : ''); };
export const cents = (n: number, two = 'سنتان'): string => (n === 1 ? 'سنت واحد' : n === 2 ? two : n >= 3 && n <= 10 ? n + ' سنتات' : n + ' سنتاً');
export const times = (n: number): string => (n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتين' : n <= 10 ? n + ' مرات' : n + ' مرة');
const notesW = (n: number) => (n === 1 ? 'نغمة واحدة' : n === 2 ? 'نغمتين' : n <= 10 ? n + ' نغمات' : n + ' نغمة');
const ms = (v: number) => Math.abs(Math.round(v)) + ' مللي ثانية', ct = (v: number) => Math.abs(Math.round(v)) + ' سنتًا';
const pos = (a: NoteGrade[]) => a.map((n) => ({ mi: n.mi, ni: n.ni, i: n.i })), sevOf = (a: number[]) => Math.max(1, Math.min(4, Math.round(mean(a)))) as 1 | 2 | 3 | 4;

/** Every finding of a take, heaviest first. courses = the player's tuning. */
/** sure speaks of the fact alone: proven = the measurement leaves no other reading. The cause is always an inference and is shown as one.
    Time is proven against an audible click, and only likely against the player's own pulse. Silence is proven when nothing else could cover the note. */
export function findings(r: Assessment, courses: Course[], a4 = 440): Finding[] {
  const out: Finding[] = [], N = r.notes.filter((n) => !n.unplayed), P = (n: NoteGrade) => placeOf(n.cents, courses, a4); let k = 0; const timed = r.clicksFound ? 'proven' as const : 'likely' as const, silent = (a: NoteGrade[]) => (r.quality.snr >= 18 && !(r.clicksFound && a.some((n) => n.tick % 48 === 0)) ? 'proven' as const : 'likely' as const);
  const add = (f: Omit<Finding, 'id' | 'by'> & { by?: 'audio' | 'video' }) => out.push({ id: 'f' + ++k, by: 'audio', ...f }), nextOf = (n: NoteGrade) => r.notes[n.i + 1], prevOf = (n: NoteGrade) => r.notes[n.i - 1];
  // ---- another pitch than the written one
  const gw = new Map<string, NoteGrade[]>(); N.filter((n) => n.wrong).forEach((n) => { const q = n.name + '>' + n.heard; gw.set(q, [...(gw.get(q) || []), n]); });
  gw.forEach((g) => {
    const n = g[0], p = P(n), heardC = n.cents + n.heardOff, all = N.filter((q) => q.cents === n.cents).length; let cause = 'موضع الإصبع بعيد عن مكان النغمة.'; const sure = g.every((q) => q.rise >= 6 && q.ev < 0.4) ? 'proven' : 'likely';
    const op = courses.find((c) => Math.abs(6900 + 1200 * Math.log2(c.freq / a4) - heardC) < 45);
    if (op && p && !p.open && op.i === p.course) cause = 'سُمع وتر ' + op.ar + ' مطلقًا، فالإصبع لم يضغط الوتر عند النقر.'; else if (op) cause = 'سُمع وتر ' + op.ar + ' مطلقًا بدل النغمة: نقرت الريشة وترًا آخر.';
    else if (Math.abs(n.heardOff) >= 350) cause = 'الفارق كبير: غالبًا وتر مجاور بنفس وضع الأصابع.'; else if (Math.abs(n.heardOff) <= 160) cause = 'الإصبع ' + (n.heardOff > 0 ? 'أعلى' : 'أدنى') + ' من موضعه بنحو ' + (Math.abs(n.heardOff) >= 130 ? 'ثلاثة أرباع الصوت' : Math.abs(n.heardOff) >= 80 ? 'نصف صوت' : 'ربع صوت') + '.';
    add({ kind: 'wrong', sev: 4, title: 'عزفت «' + n.heard + '» بدل «' + n.name + '»', detail: times(g.length) + ' من ' + all + '، في ' + barList(g.map((q) => q.mi)) + '.', cause, sure, at: pos(g), bars: uniq(g.map((q) => q.mi)), n: g.length, of: all, data: { cents: n.cents, value: n.heardOff } });
  });
  // ---- notes that were not heard
  const gm = N.filter((n) => n.miss); if (gm.length) {
    const rep = gm.filter((n) => prevOf(n) && prevOf(n).cents === n.cents), oth = gm.filter((n) => !rep.includes(n));
    if (rep.length) add({ kind: 'repeat', sev: 3, title: 'نقرة ناقصة في تكرار «' + rep[0].name + '»', detail: 'لم تُسمع النقرة في ' + notesW(rep.length) + '، في ' + barList(rep.map((n) => n.mi)) + '.', cause: 'النقرة الصاعدة أضعف من النازلة في الغالب، فتضيع عند تكرار النغمة نفسها.', sure: silent(rep), at: pos(rep), bars: uniq(rep.map((n) => n.mi)), n: rep.length, of: N.length, data: { cents: rep[0].cents } });
    if (oth.length) { const cross = oth.filter((n) => { const a = prevOf(n) && P(prevOf(n)), b = P(n); return a && b && a.course !== b.course; }).length; add({ kind: 'miss', sev: 4, title: 'نغمات لم تُسمع', detail: 'ضاعت ' + (oth.length === 1 ? 'نغمة واحدة' : oth.length === 2 ? 'نغمتان' : notesW(oth.length)) + ' في ' + barList(oth.map((n) => n.mi)) + ': ' + [...new Set(oth.map((n) => n.name))].slice(0, 5).join('، ') + '.', cause: cross * 2 >= oth.length ? 'أغلبها عند تغيير الوتر: الريشة لم تصل إلى الوتر التالي في الوقت.' : 'إما أنها تُركت، وإما أن نقرتها خفيفة جدًا.', sure: silent(oth), at: pos(oth), bars: uniq(oth.map((n) => n.mi)), n: oth.length, of: N.length, data: { mi: oth[0].mi } }); }
  }
  // ---- strokes nobody wrote
  const ex = r.extras.filter((x) => !x.same); if (ex.length) {
    const g = new Map<string, typeof ex>(); ex.forEach((x) => { const o = courses.find((c) => Math.abs(6900 + 1200 * Math.log2(c.freq / a4) - x.cents) < 45), q = o ? 'o' + o.i : 'x'; g.set(q, [...(g.get(q) || []), x]); });
    g.forEach((a, q) => { const at = a.map((x) => r.notes[x.after]), o = q !== 'x' ? courses.find((c) => 'o' + c.i === q)! : null; add({ kind: 'extra', sev: a.length > 3 ? 3 : 2, title: o ? 'وتر ' + o.ar + ' يرنّ بلا قصد' : 'نقرات زائدة', detail: times(a.length) + ' في ' + barList(at.map((n) => n.mi)) + (o ? '.' : ': ' + [...new Set(a.map((x) => x.name))].slice(0, 4).join('، ') + '.'), cause: o ? 'لمست الريشة وتر ' + o.ar + ' المطلق، أو رُفع الإصبع عنه فجأة.' : 'لمسة على وتر مجاور أثناء الانتقال.', sure: 'likely', at: pos(at), bars: uniq(at.map((n) => n.mi)), n: a.length, of: N.length, data: { course: o ? o.i : undefined, mi: at[0].mi } }); });
  }
  // ---- open strings out of tune are a matter of pegs, not of fingers
  const tuned = new Set<number>(); const byP = new Map<number, NoteGrade[]>(); N.filter((n) => n.rel != null && !n.wrong && !n.miss).forEach((n) => byP.set(n.cents, [...(byP.get(n.cents) || []), n]));
  byP.forEach((g, c) => {
    const med = median(g.map((n) => n.rel!)), p = placeOf(c, courses, a4), bad = g.filter((n) => Math.abs(n.rel!) > 25); if (g.length < 2 || Math.abs(med) < 20) return;
    if (p && p.open) { tuned.add(p.course); add({ kind: 'string', sev: Math.abs(med) > 35 ? 3 : 2, title: 'وتر ' + p.name + ' ' + (med > 0 ? 'مشدود' : 'مرخي') + ' بنحو ' + ct(med), detail: 'قيس على ' + times(g.length) + ' والوتر مطلق.', cause: 'نغمة الوتر المطلق لا يغيّرها إلا الملوى. اضبط الوتر قبل التسجيل التالي.', sure: 'proven', at: pos(g), bars: uniq(g.map((n) => n.mi)), n: g.length, of: g.length, data: { cents: c, value: med, course: p.course } }); return; }
    const near = Math.abs(Math.abs(med) - 50) < 16; // always a quarter tone off, and evenly: the finger may be right and the sign on the sheet a half-flat that was read as a flat, or not read
    const nm = g[0].name, half = near && g.length >= 4 && median(g.map((n) => Math.abs(n.rel! - med))) < 14 && !/نصف/.test(nm) ? (med > 0 && / بيمول$/.test(nm) ? 'نصف بيمول' : med < 0 && /^(مي|سي|لا|ري)$/.test(nm) ? 'نصف بيمول' : med > 0 && /^(فا|دو|صول)$/.test(nm) ? 'نصف دييز' : '') : '';
    if (half) { add({ kind: med > 0 ? 'high' : 'low', sev: 2, title: '«' + nm + '» تُسمع ' + half + ' في كل مرة', detail: 'أبعد من المكتوب بنحو ' + ct(med) + ' على ' + times(g.length) + ' وبالتساوي.', cause: 'انظر إلى علامتها في الورقة: إن كانت ' + half + ' فعزفك صحيح، والقراءة هي الخطأ. صحّح الدليل في قارئ النوتة ثم أعد التقييم.', sure: 'likely', at: pos(bad.length ? bad : g), bars: uniq(g.map((n) => n.mi)), n: g.length, of: g.length, data: { cents: c, value: med, key: true } }); return; }
    add({ kind: med > 0 ? 'high' : 'low', sev: sevOf(g.map((n) => n.lp || 0)), title: '«' + g[0].name + '» ' + (med > 0 ? 'أعلى' : 'أخفض') + ' من موضعها', detail: 'بنحو ' + ct(med) + ' في المتوسط على ' + times(g.length) + (near ? '، أي ربع صوت تقريبًا' : '') + '.', cause: (p ? 'إصبع ' + p.finger + ' على وتر ' + p.name + ' يقع ' : 'الإصبع يقع ') + (med > 0 ? 'أقرب إلى الفرس مما يلزم.' : 'أبعد عن الفرس مما يلزم.'), sure: 'proven', at: pos(bad.length ? bad : g), bars: uniq((bad.length ? bad : g).map((n) => n.mi)), n: bad.length || g.length, of: g.length, data: { cents: c, value: med } });
  });
  // ---- one kind of move that comes late or early again and again
  const mv = new Map<string, { a: NoteGrade; b: NoteGrade }[]>(); for (let i = 1; i < r.notes.length; i++) { const a = r.notes[i - 1], b = r.notes[i]; if (a.unplayed || b.unplayed || a.cents === b.cents || a.tick + a.dur !== b.tick) continue; const q = a.cents + '>' + b.cents; mv.set(q, [...(mv.get(q) || []), { a, b }]); }
  const seen = new Set<number>();
  mv.forEach((g) => {
    const bad = g.filter(({ b }) => b.miss || (b.lt >= 1 && b.conf !== 'low')); if (g.length < 2 || bad.length < 2 || bad.length / g.length < 0.5) return; const { a, b } = g[0], d = bad.filter((x) => x.b.dev != null).map((x) => x.b.dev!), m = d.length ? median(d) : 0, pa = P(a), pb = P(b); if (d.length && d.filter((v) => Math.sign(v) === Math.sign(m)).length < 0.7 * d.length) return;
    bad.forEach((x) => seen.add(x.b.i)); const span = Math.abs(a.cents - b.cents) / 100;
    const cause = pa && pb && pa.course !== pb.course ? 'الانتقال يغيّر الوتر من ' + pa.name + ' إلى ' + pb.name + ': ' + (m > 0 ? 'الريشة تصل متأخرة' : 'الريشة تسبق النبضة') + '.' : pa && pb && !pb.open && span >= 3 ? 'مسافة واسعة على الوتر نفسه: اليد اليسرى ' + (m > 0 ? 'تصل متأخرة' : 'تسبق') + '.' : pb && pb.open ? 'الوصول إلى الوتر المطلق ' + (m > 0 ? 'يتأخر' : 'يسبق وقته') + ' عند رفع الإصبع.' : m > 0 ? 'الإصبع لا يكون جاهزًا على الوتر قبل النقر.' : 'تُنقر النغمة قبل أن تكتمل مدة التي قبلها.';
    add({ kind: 'move', sev: sevOf(bad.map((x) => (x.b.miss ? 4 : x.b.lt))), title: 'الانتقال من «' + a.name + '» إلى «' + b.name + '»', detail: (d.length ? (m > 0 ? 'يتأخر ' : 'يسبق ') + 'بنحو ' + ms(m) : 'تضيع النغمة الثانية') + ' في ' + bad.length + ' من ' + times(g.length) + '.', cause, sure: d.length ? timed : 'likely', at: pos(bad.map((x) => x.b)), bars: uniq(bad.map((x) => x.b.mi)), n: bad.length, of: g.length, data: { from: a.cents, to: b.cents, value: m, mi: bad[0].b.mi } });
  });
  // ---- other notes out of time, grouped by bar
  const tb = new Map<string, NoteGrade[]>(); N.filter((n) => !n.miss && n.lt >= 2 && !seen.has(n.i)).forEach((n) => { const q = (n.dev! > 0 ? 'l' : 'e') + n.mi; tb.set(q, [...(tb.get(q) || []), n]); });
  tb.forEach((g, q) => { const m = median(g.map((n) => n.dev!)), late = q[0] === 'l', n = g[0], pv = prevOf(n); add({ kind: late ? 'late' : 'early', sev: sevOf(g.map((x) => x.lt)), title: (late ? 'تأخر' : 'استعجال') + ' في المازورة ' + (n.mi + 1), detail: g.map((x) => '«' + x.name + '»').slice(0, 4).join('، ') + ' بنحو ' + ms(m) + '.', cause: late ? 'التحضير للنغمة يبدأ بعد النبضة لا قبلها.' : pv && pv.dur >= 48 ? 'النغمة الطويلة التي قبلها لم تأخذ مدتها كاملة.' : 'اليد تسبق العدّ. عدّ التقسيم بصوت مسموع.', sure: timed, at: pos(g), bars: [n.mi], n: g.length, of: N.filter((x) => x.mi === n.mi).length, data: { value: m, mi: n.mi } }); });
  // ---- finger lifted before the next pluck
  const lf = new Map<string, NoteGrade[]>(); N.filter((n) => (n.lh || 0) >= 2 && nextOf(n)).forEach((n) => { const q = (n.cut ? 'c' : '') + n.cents + '>' + nextOf(n).cents; lf.set(q, [...(lf.get(q) || []), n]); });
  lf.forEach((g) => { const n = g[0], b = nextOf(n), all = N.filter((x) => x.cents === n.cents && nextOf(x) && nextOf(x).cents === b.cents).length, m = median(g.map((x) => x.lead!)); if (g.length < 2 && (n.lh || 0) < 3) return; if (n.cut) { add({ kind: 'lift', sev: sevOf(g.map((x) => x.lh!)), title: 'انقطعت «' + n.name + '» قبل «' + b.name + '»', detail: 'سكتت قبل نهاية مدتها بنحو ' + ms(m) + '، ' + times(g.length) + ' من ' + all + '.', cause: 'رُفع الإصبع عن الوتر، أو لمسته اليد، والنغمة لم تأخذ مدتها.', sure: 'proven', at: pos(g), bars: uniq(g.map((x) => x.mi)), n: g.length, of: all, data: { from: n.cents, to: b.cents, value: m, mi: n.mi } }); return; } add({ kind: 'lift', sev: sevOf(g.map((x) => x.lh!)), title: 'رفع الإصبع عن «' + n.name + '» قبل نقر «' + b.name + '»', detail: 'قبل نقرة «' + b.name + '» بنحو ' + ms(m) + '، ' + times(g.length) + ' من ' + all + '.', cause: 'سُمعت «' + b.name + '» قبل نقرها، وهذا يعني أن الإصبع ترك الوتر.', sure: 'proven', at: pos(g), bars: uniq(g.map((x) => x.mi)), n: g.length, of: all, data: { from: n.cents, to: b.cents, value: m, mi: n.mi } }); });
  // ---- the pulse as a whole
  const s = r.sum; if (Math.abs(s.drift) >= 4 && r.tempo.length > 4) { const a = r.tempo[0].bpm, b = r.tempo[r.tempo.length - 1].bpm; add({ kind: 'tempo', sev: Math.abs(s.drift) > 10 ? 3 : 2, title: s.drift > 0 ? 'السرعة تزيد أثناء العزف' : 'السرعة تنقص أثناء العزف', detail: 'من ' + Math.round(a) + ' إلى ' + Math.round(b) + ' نبضة في الدقيقة.', cause: s.drift > 0 ? 'المقاطع السهلة تُعزف أسرع، فيرتفع النبض دون انتباه.' : 'المقاطع الصعبة تُبطئ النبض ولا يعود بعدها.', sure: 'proven', at: [], bars: [], n: 1, of: 1, data: { value: s.drift } }); }
  else if (s.cv >= 3.5) add({ kind: 'tempo', sev: s.cv > 7 ? 3 : 2, title: 'النبض غير ثابت بين المازورات', detail: 'السرعة تتقلب بنسبة ' + s.cv.toFixed(1).replace('.0', '') + ' في المئة حول ' + Math.round(r.bpm) + '.', cause: 'العدّ الداخلي ينقطع عند المواضع الصعبة.', sure: 'proven', at: [], bars: [], n: 1, of: 1, data: { value: s.cv } });
  if (r.clicksFound && Math.abs(s.meanDev) >= 25) add({ kind: s.meanDev > 0 ? 'late' : 'early', sev: 2, title: s.meanDev > 0 ? 'تعزف خلف المترونوم' : 'تعزف أمام المترونوم', detail: 'بنحو ' + ms(s.meanDev) + ' في المتوسط على المقطع كله.', cause: s.meanDev > 0 ? 'تنتظر سماع النقرة ثم تنقر.' : 'تتوقع النقرة وتسبقها.', sure: 'proven', at: [], bars: [], n: 1, of: 1, data: { value: s.meanDev } });
  r.slips.forEach((x) => { const mi = r.notes.find((n) => n.bar === x.bar)?.mi ?? 0; add({ kind: 'slip', sev: 3, title: 'ضاع النبض في المازورة ' + (mi + 1), detail: 'انزلق العزف عن المترونوم ' + (Math.abs(x.beats) === 1 ? 'نبضة واحدة' : Math.abs(x.beats) + ' نبضات') + (x.beats > 0 ? ' إلى الخلف.' : ' إلى الأمام.'), cause: 'توقف أو قفزة في العدّ، ثم استمر العزف على نبض جديد.', sure: 'proven', at: [], bars: [mi], n: 1, of: 1, data: { mi, value: x.beats } }); });
  const W: Record<Kind, number> = { wrong: 5, miss: 4.6, slip: 4.2, move: 4, repeat: 3.6, low: 3.4, high: 3.4, string: 3.3, lift: 3, tempo: 2.8, late: 2.6, early: 2.6, extra: 2.2 };
  return out.sort((a, b) => b.sev * 0.8 + W[b.kind] + Math.min(2, b.n * 0.25) - (a.sev * 0.8 + W[a.kind] + Math.min(2, a.n * 0.25)));
}
