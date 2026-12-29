/* What the film can prove about the hands. Input: hand points (21 per hand, MediaPipe order) at chosen instants around the plucks heard in the sound.
   Measured: stroke direction, width and evenness of the stroke, share of the arm, travel of the fretting hand. Nothing is said when the hands are not seen well enough. */
import { median } from './dsp.ts';
import type { Finding } from './errors.ts';

export type Pt = [number, number];
export interface HandSeen { side: 'L' | 'R'; score: number; lm: Pt[]; /** how far the middle joint of index, middle, ring and little finger is bent, in degrees, measured in space */ fx?: number[] }
/** One analysed instant. Points are fractions of the picture's width and height. */
export interface HandFrame { t: number; hands: HandSeen[] }
export interface StrokeNote { i: number; mi: number; ni: number; bar: number; t: number; dur: number; pick: 'd' | 'u' | null; course?: number | null }
export interface Stroke { i: number; dir: 'd' | 'u'; /** hand lengths a second, downwards positive */ v: number; sure: boolean; /** how far the hand came back up since the stroke before, in hand lengths */ lift?: number }
export interface HandsReport {
  frames: number; notes: number; seen: { pick: number; fret: number }; ok: { pick: boolean; fret: boolean }; pickSide: 'left' | 'right' | null; /** -1, 0 or 1: the pictures come before the sound, with it, or after it, by about a fifteenth of a second */ late: number;
  strokes: Stroke[]; marked: { n: number; ok: number; bad: number[] }; alt: { n: number; same: number; at: number[] };
  width: number | null; even: number | null; arm: number | null; shifts: { n: number; at: number[] } | null; said: string[]; unsaid: string[]; findings: Finding[];
}
/** Instants worth looking at: four around each pluck (enough for direction and width), plus one every `every` seconds for the posture. */
export const OFFSETS = [-0.1, -0.033, 0.033, 0.1];
/** `must`: notes that are looked at in any case, because the sound found a fault in them; `more`: single instants besides. */
export function instants(notes: { t: number }[], duration: number, maxNotes = 70, every = 1, must: number[] = [], more: number[] = []): { times: number[]; picked: number[] } {
  const usable = notes.map((n, i) => ({ t: n.t, i })).filter((n) => n.t > 0.15 && n.t < duration - 0.15), step = Math.max(1, usable.length / maxNotes), picked: number[] = [], ts: number[] = [];
  // whole runs of notes rather than isolated ones, so that alternation can be judged
  if (step <= 1) usable.forEach((n) => picked.push(n.i)); else { const run = 7, gap = Math.round(run * step); for (let a = 0; a < usable.length; a += gap) for (let k = a; k < Math.min(usable.length, a + run); k++) picked.push(usable[k].i); }
  const had = new Set(picked); for (const i of must) for (const k of [i - 1, i]) if (!had.has(k) && usable.some((n) => n.i === k)) { had.add(k); picked.push(k); } picked.sort((a, b) => a - b);
  picked.forEach((i) => OFFSETS.forEach((o) => ts.push(notes[i].t + o))); ts.push(...more.filter((t) => t < duration - 0.1)); for (let t = 0.5; t < duration; t += every) ts.push(t);
  ts.sort((a, b) => a - b); return { times: ts.filter((t, i) => t >= 0 && (!i || t - ts[i - 1] > 0.012)), picked };
}
/** The same choice when there is time for `max` pictures only: fewer runs of notes, spread over the whole film. */
export function fewer(notes: { t: number }[], duration: number, max: number, must: number[] = [], more: number[] = []): number[] {
  const every = Math.max(2, duration / 12); for (const [M, X] of must.length || more.length ? [[must, more], [must.slice(0, 8), more.slice(0, 33)], [[], []]] : [[[], []]]) for (let n = 7 * Math.floor((max - duration / every) / OFFSETS.length / 7); n >= 14; n -= 7) { const { times } = instants(notes, duration, n, every, M, X); if (times.length <= max) return times; }
  return [];
}
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The two sides of the picture that the hands keep to: the hands of an oud player do not change places. */
export function sidesOf(frames: HandFrame[]): { split: number; two: boolean } {
  const xs = frames.flatMap((f) => f.hands.map((h) => (h.lm[0][0] + h.lm[9][0]) / 2)); if (!xs.length) return { split: 0.5, two: false }; let c1 = Math.min(...xs), c2 = Math.max(...xs); for (let k = 0; k < 12; k++) { const m = (c1 + c2) / 2, a = xs.filter((x) => x <= m), b = xs.filter((x) => x > m); if (a.length) c1 = a.reduce((s, x) => s + x, 0) / a.length; if (b.length) c2 = b.reduce((s, x) => s + x, 0) / b.length; }
  return { split: (c1 + c2) / 2, two: c2 - c1 > 0.14 };
}
/** How far the middle joint of each finger is bent, from the 21 points in space. */
export function bends(w: { x: number; y: number; z: number }[]): number[] { const d = (a: number, b: number) => [w[b].x - w[a].x, w[b].y - w[a].y, w[b].z - w[a].z], ang = (p: number[], q: number[]) => { const n = Math.hypot(...p) * Math.hypot(...q); return n ? (Math.acos(Math.max(-1, Math.min(1, (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / n))) * 180) / Math.PI : 0; }; return [5, 9, 13, 17].map((k) => Math.round(ang(d(k, k + 1), d(k + 1, k + 2)))); }
const PICK_MIN = 0.35; // hand lengths per second under which a direction is not claimed
/** Knuckles and fingertips together, without the thumb: it holds the plectrum, is half hidden, and its point wanders. Six points show a stroke far more clearly than the tips of thumb and index (docs/PLECTRUM.md). */
export const BODY = [5, 6, 8, 12, 16, 20];

export function readHands(frames: HandFrame[], notes: StrokeNote[], o: { aspect: number; leftHanded?: boolean }): HandsReport {
  const said: string[] = [], unsaid: string[] = [], out: HandsReport = { frames: frames.length, notes: 0, seen: { pick: 0, fret: 0 }, ok: { pick: false, fret: false }, pickSide: null, late: 0, strokes: [], marked: { n: 0, ok: 0, bad: [] }, alt: { n: 0, same: 0, at: [] }, width: null, even: null, arm: null, shifts: null, said, unsaid, findings: [] };
  if (frames.length < 12) { unsaid.push('لم تُقرأ لقطات كافية من الفيديو، فلا حكم على اليدين.'); return out; }
  // two tracks by place in the picture: the hands of an oud player stay on their own side
  const xs = frames.flatMap((f) => f.hands.map((h) => (h.lm[0][0] + h.lm[9][0]) / 2)); if (!xs.length) { unsaid.push('اليدان غير ظاهرتين في الفيديو، فلا حكم على حركتهما.'); return out; }
  const { split, two } = sidesOf(frames), W = o.aspect, px = (p: Pt): Pt => [p[0] * W, p[1]];
  type Tr = Map<number, { lm: Pt[]; side: string }>; const T: [Tr, Tr] = [new Map(), new Map()];
  frames.forEach((f, k) => f.hands.forEach((h) => { const x = (h.lm[0][0] + h.lm[9][0]) / 2, s = two && x > split ? 1 : 0; const old = T[s].get(k); if (!old || h.score > 0.9) T[s].set(k, { lm: h.lm.map(px), side: h.side }); }));
  const size = T.map((t) => median([...t.values()].map((h) => dist(h.lm[0], h.lm[9])))) as number[];
  const at = (t: number) => { let a = 0, b = frames.length - 1; while (a < b) { const m = (a + b) >> 1; if (frames[m].t < t) a = m + 1; else b = m; } const c = a > 0 && Math.abs(frames[a - 1].t - t) < Math.abs(frames[a].t - t) ? a - 1 : a; return Math.abs(frames[c].t - t) < 0.02 ? c : -1; };
  const tip = (h: { lm: Pt[] }): Pt => h.lm[8], body = (h: { lm: Pt[] }) => BODY.reduce((a, i) => a + h.lm[i][1], 0) / BODY.length;
  const look = notes.map((n) => ({ n, k: OFFSETS.map((d) => at(n.t + d)) })).filter((q) => q.k.every((k) => k >= 0)); out.notes = look.length;
  if (look.length < 8) { unsaid.push('عدد النوتات التي أمكن ربطها بلقطات واضحة قليل، فلا حكم على اليدين.'); return out; }
  // the plectrum hand: it moves up or down at the instant of nearly every pluck. Its speed is taken in each of the three gaps between the four pictures
  const pace = T.map((t, s) => [0, 1, 2].map((j) => { const v = look.map((q) => { const a = t.get(q.k[j]), b = t.get(q.k[j + 1]); return a && b ? Math.abs(body(b) - body(a)) / size[s] : NaN; }).filter(isFinite); return v.length >= 6 ? median(v) : 0; })), drive = pace.map((v) => Math.max(...v));
  let p = drive[0] >= drive[1] ? 0 : 1; if (Math.abs(drive[0] - drive[1]) < 0.25 * Math.max(...drive) && two) p = o.leftHanded ? 1 : 0; const fr = 1 - p; out.pickSide = p ? 'right' : 'left';
  // a film that was sent or converted can show its pictures a little before or after the sound. The gap in which the hand is fastest tells: the stroke itself falls into it
  const g = Math.max(pace[p][0], pace[p][2]) > 1.25 * pace[p][1] ? (pace[p][0] > pace[p][2] ? 0 : 2) : 1; out.late = g - 1;
  const seenAt = (s: number) => look.filter((q) => q.k.every((k) => T[s].has(k))).length / look.length; out.seen = { pick: seenAt(p), fret: two ? seenAt(fr) : 0 }; out.ok = { pick: out.seen.pick >= 0.6, fret: out.seen.fret >= 0.6 }; const pc = (v: number) => Math.round(100 * v) + '%';
  if (out.ok.pick) {
    const S = size[p], amps: number[] = [], arms: number[] = [], after = new Map<number, number>();
    for (const q of look) {
      const h = q.k.map((k) => T[p].get(k)); if (h.some((x) => !x)) continue; const tp = h.map((x) => tip(x!)), wr = h.map((x) => x!.lm[0]), bd = h.map((x) => body(x!)), v = (bd[g + 1] - bd[g]) / S / (frames[q.k[g + 1]].t - frames[q.k[g]].t), low = after.get(q.n.i - 1); after.set(q.n.i, bd[Math.min(3, g + 2)]);
      out.strokes.push({ i: q.n.i, dir: v > 0 ? 'd' : 'u', v, sure: Math.abs(v) >= PICK_MIN, ...(low != null ? { lift: Math.round(((low - bd[Math.max(0, g - 1)]) / S) * 100) / 100 } : {}) }); const ys = tp.map((x) => x[1]), ws = wr.map((x) => x[1]), A = (Math.max(...ys) - Math.min(...ys)) / S, w = (Math.max(...ws) - Math.min(...ws)) / S; amps.push(A); if (A > 0.08) arms.push(Math.min(1.5, w / A));
    }
    out.width = median(amps); const mid = amps.filter((a) => a > 0.04); out.even = mid.length > 8 ? median(mid.map((a) => Math.abs(a - out.width!))) / out.width! : null; out.arm = arms.length > 8 ? median(arms) : null;
    const dir = new Map(out.strokes.filter((s) => s.sure).map((s) => [s.i, s]));
    for (const n of notes) if (n.pick && dir.has(n.i)) { out.marked.n++; if (dir.get(n.i)!.dir === n.pick) out.marked.ok++; else out.marked.bad.push(n.i); }
    for (let k = 1; k < notes.length; k++) { const a = notes[k - 1], b = notes[k], gap = b.t - a.t; if (b.i !== a.i + 1 || gap > 0.28 || a.pick || b.pick || (a.course != null && b.course != null && a.course !== b.course)) continue; const x = dir.get(a.i), y = dir.get(b.i); if (!x || !y) continue; out.alt.n++; if (x.dir === y.dir) { out.alt.same++; out.alt.at.push(b.i); } }
    said.push('يد الريشة ظاهرة في ' + pc(out.seen.pick) + ' من اللقطات.' + (g !== 1 ? ' الصورة ' + (g > 1 ? 'متأخرة عن' : 'سابقة على') + ' الصوت بنحو جزء من خمسة عشر من الثانية، فحُسب ذلك.' : '')); const by = new Map(notes.map((n) => [n.i, n]));
    if (out.marked.n >= 4 && out.marked.bad.length >= 2) { const b = out.marked.bad.map((i) => by.get(i)!); out.findings.push({ id: 'v-pick', kind: 'string', sev: out.marked.bad.length / out.marked.n > 0.4 ? 3 : 2, title: 'اتجاه ريشة مخالف للنوتة', detail: 'خالف اتجاه الريشة العلامة المكتوبة في ' + out.marked.bad.length + ' من ' + out.marked.n + ' ضربات واضحة في الفيديو.', cause: 'الريشة تتبع عادة اليد لا العلامات المكتوبة.', sure: 'proven', at: b.map((n) => ({ mi: n.mi, ni: n.ni, i: n.i })), bars: [...new Set(b.map((n) => n.mi))], n: b.length, of: out.marked.n, by: 'video', data: { value: b.length } }); }
    else if (out.marked.n >= 4) said.push('اتجاه الريشة وافق العلامات المكتوبة في ' + out.marked.ok + ' من ' + out.marked.n + ' ضربات واضحة.');
    if (out.alt.n >= 6 && out.alt.same / out.alt.n >= 0.35) { const b = out.alt.at.map((i) => by.get(i)!); out.findings.push({ id: 'v-alt', kind: 'repeat', sev: 2, title: 'الريشة لا تتناوب في النوتات السريعة', detail: 'تكرر الاتجاه نفسه بين نوتتين سريعتين على وتر واحد ' + out.alt.same + ' مرة من ' + out.alt.n + '.', cause: 'إعادة الريشة إلى أعلى قبل كل ضربة تستهلك وقتاً وتؤخر النوتة التالية.', sure: 'likely', at: b.map((n) => ({ mi: n.mi, ni: n.ni, i: n.i })), bars: [...new Set(b.map((n) => n.mi))], n: b.length, of: out.alt.n, by: 'video', data: { value: b.length } }); }
    if (out.arm != null) said.push(out.arm > 0.75 ? 'حركة الريشة تأتي من الذراع أكثر من الرسغ: الرسغ نفسه يقطع ' + pc(Math.min(1, out.arm)) + ' من مسافة الريشة.' : 'حركة الريشة من الرسغ: الذراع تشارك بنحو ' + pc(out.arm) + ' من المسافة.');
    if (out.even != null) said.push(out.even > 0.45 ? 'مدى الضربة متفاوت: يختلف عادة بنحو ' + pc(out.even) + ' عن المدى المعتاد لك.' : 'مدى الضربة متقارب: الفرق المعتاد نحو ' + pc(out.even) + '.');
  } else unsaid.push('يد الريشة واضحة في ' + pc(out.seen.pick) + ' من اللقطات فقط، والحد المطلوب 60%. لا حكم على اتجاه الريشة ومداها.');
  if (out.ok.fret) {
    const S = size[fr], P = look.map((q) => ({ n: q.n, h: T[fr].get(q.k[2]) })).filter((x) => x.h).map((x) => ({ n: x.n, w: x.h!.lm[0] })); const jumps: number[] = []; for (let k = 1; k < P.length; k++) if (P[k].n.i === P[k - 1].n.i + 1 && dist(P[k].w, P[k - 1].w) / S > 0.45) jumps.push(P[k].n.i); out.shifts = { n: jumps.length, at: jumps };
    said.push('يد العفق ظاهرة في ' + pc(out.seen.fret) + ' من اللقطات. ' + (jumps.length ? 'انتقلت اليد كلها على الزند ' + jumps.length + ' مرات في المقاطع المفحوصة.' : 'بقيت اليد في موضعها على الزند في المقاطع المفحوصة.')); unsaid.push('ضغط الأصابع وموضع كل إصبع على الوتر لا يُقاسان من فيديو أمامي، فلا حكم عليهما.');
  } else unsaid.push('يد العفق واضحة في ' + pc(out.seen.fret) + ' من اللقطات فقط. لا حكم على حركة أصابعها. صوّر من الأمام والزند كله داخل الإطار.');
  return out;
}
