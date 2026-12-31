/* The score model: text notation, parser, serializer, pitch maths and the order in which bars are played.
   The text notation is what is stored for every piece, whatever it was imported from. */

import { loudness } from './loud.ts';
import { legsOf, orderFrom } from './order.ts';
import { type Pace, drift, pacesOf } from './pace.ts';
export const TPQ = 48; // ticks per quarter note
export type Step = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
/** Accidental in quarter tones: -4 double flat, -3 flat and a half, -2 flat, -1 koron (half-flat), 0, 1 sori (half-sharp), 2 sharp, 3 sharp and a half, 4 double sharp. */
export type Acc = -4 | -3 | -2 | -1 | 0 | 1 | 2 | 3 | 4;
/** How many of which value; g: how they are grouped, where the sheet says so (3+2+3 over 8). */
export type Meter = [number, number] & { g?: number[] };

export type Orn = 'tr' | 'mo' | 'im' | 'tu' | 'tm' | 'ra' | 'rb'; export type Mark = 'st' | 'ac' | 'te' | 'ma' | 'fe' | 'sm' | 'ts' | 'as' | 'at' | 'hm'; export type Dyn = 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff' | 'sf' | 'fp'; export type Hair = 'cr' | 'de' | 'eh';
export interface ScoreNote {
  kind: 'n' | 'r';
  step?: Step; oct?: number; acc?: Acc;
  ticks: number; den: number; dots: number;
  tie?: boolean; pick?: 'd' | 'u' | null; /** a group of n notes in the time of m; without n and m a triplet */ tup?: Tup | null;
  /** ornament: tr trill, mo mordent, im inverted mordent, tu turn, tm tremolo (three strokes through the stem), ra and rb one and two strokes: the note repeated in values one or two shorter; mark: st staccato, ac accent, te tenuto, ma marcato, fe fermata, sm staccatissimo, ts tenuto and staccato, as accent and staccato, at accent and tenuto, hm a small circle; dyn: loudness from this note on; hair: cr and de begin a change of it here, eh ends one; slur: opens or closes a curve */
  orn?: Orn; mark?: Mark; dyn?: Dyn; hair?: Hair; slur?: 'a' | 'z' | 'az'; grace?: Tone[];
  /** the other heads on the same stem */ chord?: Tone[]; /** under or over an octave line: how many octaves higher it sounds than it is written */ ott?: number; /** a line that slides to the next note */ slide?: boolean; /** a breath, or a cut, after it */ breath?: ',' | ',,'; /** another shape of the head: a cross, a diamond */ head?: 'xh' | 'dh';
}
export interface Tone { step: Step; acc: Acc; oct: number }
export interface Tup { id: number; pos: number; n?: number; m?: number }
export interface Measure {
  notes: ScoreNote[]; ticks: number;
  rs: boolean; re: boolean; fin: boolean; dbl: boolean;
  annot: string[]; warn: null | 'short' | 'long';
  meter: Meter; meterChange?: boolean; bpm?: number; /** another key begins with this bar */ key?: Record<string, Acc>; /** the first of so many bars of rest that the sheet draws as one sign */ multi?: number;
}
export interface Piece {
  title: string; maqam: string; composer?: string; meter: Meter; key: Record<string, Acc>; bpm: number;
  measures: Measure[]; form: number[]; formSegs: [number, number][]; clef: Clef; transpose: number; text: string;
  hasForm?: boolean; /** the note that the printed tempo counts, when it is not a plain quarter: its length and its dots. bpm is always in quarters */ beat?: [number, number];
}
export interface ParseResult { piece: Piece; errors: string[]; warnings: string[] }

export interface PerfEvent {
  i: number; bar: number; mi: number; ni: number; tick: number; dur: number;
  step: Step; oct: number; acc: Acc; name: string; freq: number; cents: number;
  cont: { mi: number; ni: number }[]; pick: 'd' | 'u' | null; pass: number;
  /** loudness against the ordinary one, and the signs that change how the note is played */ v?: number; orn?: Orn; mark?: Mark; grace?: number[]; /** neighbours above and below, in hertz, for ornaments */ up?: number; down?: number; /** a fermata: how much longer than written it is held, in ticks */ hold?: number; /** joined to the note before it under one bow */ leg?: boolean;
  /** the other tones struck with it, in hertz */ low?: number[]; /** strokes through the stem: so many equal strokes */ rep?: number; /** slides to this tone at its end, in hertz */ to?: number; breath?: ',' | ',,'; head?: 'xh' | 'dh';
}
export interface Performance {
  events: PerfEvent[]; bars: number; totalTicks: number; order: number[]; pass: number[]; /** beside the number of a bar while it plays: that it is a repeat, or a return, and where that goes back to */ says: string[];
  segs: [number, number][]; /** where each bar starts, in playing order */ barTicks: number[]; meters: Meter[]; /** fermatas: at the end of the note or the rest the music, and all that goes with it, waits */ holds: { at: number; wait: number }[]; /** where the sheet changes the tempo */ pace?: Pace[]; /** the piece that is played. It is not copied with the rest: whoever takes the performance elsewhere takes the text of the piece with it */ of?: Piece;
}
/** How long the music has waited before a tick, on fermatas and where it slows down, in ticks. Added to it, a tick tells the time that has passed. */
export const waited = (p: Pick<Performance, 'holds' | 'pace'>, k: number): number => { let s = drift(p.pace, k); for (const h of p.holds) if (h.at <= k) s += h.wait; return s; };
/** The bar, in playing order, that holds a tick: which one it is, where it starts and where it ends. */
export function barHolding(p: Performance, k: number): { i: number; from: number; to: number } { const B = p.barTicks; let a = 0, b = B.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (B[m] <= k) a = m; else b = m - 1; } return { i: Math.max(0, a), from: B[a] ?? 0, to: B[a + 1] ?? p.totalTicks }; }

export const STEP_SEMI: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const STEP_IDX: Record<Step, number> = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
/** The clefs that are read and written. The number is the lowest line of the staff, counted in steps from C0: a note stands at its own number less this one. */
export type Clef = 'G' | 'G8' | 'F' | 'C';
export const CLEFS: Record<Clef, number> = { G: 30, G8: 30, F: 18, C: 24 }, CLEF_AR: Record<Clef, string> = { G: 'صول', G8: 'صول 8', F: 'فا', C: 'دو' };
export const AR_STEP: Record<Step, string> = { C: 'دو', D: 'ري', E: 'مي', F: 'فا', G: 'صول', A: 'لا', B: 'سي' };
export const AR_ACC: Record<string, string> = { '-4': 'دبل بيمول', '-3': 'بيمول ونصف', '-2': 'بيمول', '-1': 'نصف بيمول', '0': '', '1': 'نصف دييز', '2': 'دييز', '3': 'دييز ونصف', '4': 'دبل دييز' };
const ACC_CHAR: Record<string, Acc> = { bb: -4, bk: -3, b: -2, k: -1, n: 0, '+': 1, '#': 2, '#+': 3, '##': 4 }, ACC_RE = '(bb|bk|##|#\\+|[b#nk+])';
export const ACC_OUT: Record<string, string> = { '-4': 'bb', '-3': 'bk', '-2': 'b', '-1': 'k', '0': '', '1': '+', '2': '#', '3': '#+', '4': '##' };
const DIRECTIVES = ['title', 'meter', 'key', 'tempo', 'form', 'maqam', 'clef', 'composer', 'transpose'];

/** App-wide pitch settings. kor = size of the half-flat in cents. transpose = sounding minus written pitch, in semitones. */
export const pitchSettings = { a4: 440, kor: 50, transpose: -12 };

export function ticksOf(den: number, dots: number): number {
  return Math.round(((4 * TPQ) / den) * (2 - Math.pow(2, -dots)));
}
export const barTicksOf = (m: Meter): number => (m[0] * 4 * TPQ) / m[1];
/** Written values: from a whole note to a hundred-and-twenty-eighth. */
export const DENS = [1, 2, 4, 8, 16, 32, 64, 128];
/** In the time of how many a group of n notes stands when the sheet gives only n. In a bar of three eighths to a beat two and four stand for three. */
export const timeOf = (n: number): number => (n === 2 || n === 4 ? 3 : n < 4 ? 2 : 2 ** Math.floor(Math.log2(n - 0.5)));
/** The length of a note as it is written, in ticks, not rounded: a fifth of a quarter is no whole number of ticks. */
export const lengthOf = (n: Pick<ScoreNote, 'den' | 'dots' | 'tup'>): number => ((4 * TPQ) / n.den) * (2 - Math.pow(2, -n.dots)) * (n.tup ? (n.tup.m ?? 2) / (n.tup.n ?? 3) : 1);
/** Gives every note of a bar its whole number of ticks, so that the ends of groups fall exactly where they belong. */
export function retick(notes: ScoreNote[]): number { let at = 0, done = 0; for (const n of notes) { at += lengthOf(n); const e = Math.round(at + 1e-6); n.ticks = Math.max(0, e - done); done = e; } return done; }

/** Puts the notes from ni on together under the figure n (0: takes the group of that note apart). They must make exactly n values of one kind. Says whether it could be done. */
export function gather(notes: ScoreNote[], ni: number, n: number, id: number): boolean {
  const had = notes[ni].tup, was = notes.map((x) => x.tup); if (had) for (const x of notes) if (x.tup?.id === had.id) x.tup = null; if (!n) { retick(notes); return true; }
  for (const unit of [1, 2, 4].map((k) => (4 * TPQ) / notes[ni].den / k)) { let sum = 0, k = ni; while (k < notes.length && !notes[k].tup && sum < n * unit - 0.01) sum += ticksOf(notes[k].den, notes[k].dots), k++; if (Math.abs(sum - n * unit) > 0.01 || k - ni < 2) continue; const m = timeOf(n); for (let i = ni; i < k; i++) notes[i].tup = { id, pos: i - ni, ...(n === 3 && m === 2 ? {} : { n, m }) }; retick(notes); return true; }
  notes.forEach((x, i) => { x.tup = was[i]; }); return false;
}
export function parseKey(s: string): Record<string, Acc> {
  const key: Record<string, Acc> = {};
  for (const t of s.split(/[\s,]+/).filter(Boolean)) {
    const m = /^([A-Ga-g])(bb|bk|##|#\+|[b#k+])?$/.exec(t);
    if (!m) continue;
    const acc = m[2] ? ACC_CHAR[m[2]] : 0;
    if (acc) key[m[1].toUpperCase()] = acc;
  }
  return key;
}

function parseForm(s: string, count: number): [number, number][] {
  const segs: [number, number][] = [];
  for (const t of s.split(/[\s,]+/).filter(Boolean)) {
    const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(t);
    if (!m) continue;
    const a = +m[1], b = m[2] ? +m[2] : a;
    if (a < 1 || b < a || a > count) continue;
    segs.push([a - 1, Math.min(b, count) - 1]);
  }
  return segs;
}

/** Signs a note can carry in the text, and where each one is kept. */
export const SIGNS: Record<string, 'orn' | 'mark' | 'dyn' | 'hair' | 'head'> = { tr: 'orn', mo: 'orn', im: 'orn', tu: 'orn', tm: 'orn', st: 'mark', ac: 'mark', te: 'mark', ma: 'mark', fe: 'mark', ra: 'orn', rb: 'orn', sm: 'mark', ts: 'mark', as: 'mark', at: 'mark', hm: 'mark', xh: 'head', dh: 'head', pp: 'dyn', p: 'dyn', mp: 'dyn', mf: 'dyn', f: 'dyn', ff: 'dyn', sf: 'dyn', fp: 'dyn', cr: 'hair', de: 'hair', eh: 'hair' };
export const SIGN_AR: Record<string, string> = { tr: 'تريل', mo: 'موردان', im: 'موردان معكوس', tu: 'جروبيتو', tm: 'رش (تريمولو)', st: 'ستكاتو', ac: 'نبر', te: 'ممتدة', ma: 'نبر قوي', fe: 'كورونا', ra: 'شرطة على الساق: تكرار', rb: 'شرطتان على الساق: تكرار أسرع', sm: 'ستكاتو حاد', ts: 'ممتدة ومنفصلة', as: 'نبر وستكاتو', at: 'نبر وممتدة', hm: 'دائرة: وتر مطلق أو هارمونيك', xh: 'رأس بشكل ×: ضربة مكتومة', dh: 'رأس معيّن: هارمونيك', pp: 'خافت جداً', p: 'خافت', mp: 'خافت قليلاً', mf: 'متوسط القوة', f: 'قوي', ff: 'قوي جداً', sf: 'قوة مفاجئة', fp: 'قوي ثم خافت', cr: 'يقوى تدريجياً', de: 'يخفت تدريجياً', eh: 'نهاية التدرّج' };
const okMeter = (n: number, d: number) => n > 0 && n <= 64 && [1, 2, 4, 8, 16, 32].includes(d);
/** 7/8, or 3+2+2/8 where the sheet gives the grouping. */
export function readMeter(t: string): Meter | null { const m = /^(\d+(?:\s*\+\s*\d+)*)\s*\/\s*(\d+)$/.exec(t.trim()); if (!m) return null; const g = m[1].split('+').map(Number), n = g.reduce((a, b) => a + b, 0); return okMeter(n, +m[2]) && g.every((q) => q > 0) ? Object.assign([n, +m[2]] as [number, number], g.length > 1 ? { g } : {}) : null; }
export const meterText = (m: Meter): string => (m.g?.length ? m.g.join('+') : m[0]) + '/' + m[1];
export const sameMeter = (a: Meter, b: Meter): boolean => meterText(a) === meterText(b);

/** Music for the oud is written an octave higher than it sounds, under the treble clef. Under the other two it is written as it sounds. */
export const soundsAt = (c: Clef = 'G'): number => (c === 'F' || c === 'C' ? 0 : pitchSettings.transpose);
/** The same signs on the same lines under another clef: every note, the small ones too, and every sign of the key takes the name of its line. */
export function reclef(p: Piece, to: Clef): void {
  const d = CLEFS[to] - CLEFS[p.clef], LET = Object.keys(STEP_IDX) as Step[], move = (n: { step?: Step; oct?: number }) => { const i = STEP_IDX[n.step!] + 7 * n.oct! + d; n.step = LET[((i % 7) + 7) % 7]; n.oct = Math.floor(i / 7); };
  if (p.transpose === soundsAt(p.clef)) p.transpose = soundsAt(to); p.clef = to; if (!d) return;
  p.measures.forEach((m) => m.notes.forEach((n) => { if (n.kind === 'n') move(n); n.grace?.forEach(move); n.chord?.forEach(move); })); const named = (k: Record<string, Acc>) => Object.fromEntries(Object.entries(k).map(([s, a]) => [LET[(STEP_IDX[s as Step] + d + 70) % 7], a])); p.key = named(p.key); p.measures.forEach((m) => { if (m.key) m.key = named(m.key); });
}

/** Parse the text notation. Never throws. */
/** asWritten: the order of playing stays as the text says it, for what was judged by it. */
const GRACE = new RegExp("^'([A-G])" + ACC_RE + '?(-?\\d)'), TONE = new RegExp('^\\^([A-G])' + ACC_RE + '?(-?\\d)'), SIGN1 = new RegExp('^' + ACC_RE);
export function parse(text: string, asWritten = false): ParseResult {
  const errors: string[] = [], warnings: string[] = [];
  const piece: Piece = {
    title: 'مقطوعة', maqam: '', meter: [4, 4], key: {}, bpm: 80, measures: [], form: [], formSegs: [],
    clef: 'G', transpose: pitchSettings.transpose, text,
  };
  let formText = '', told = false;
  const body: string[] = [];
  String(text || '').replace(/\r/g, '').split('\n').forEach((raw) => {
    const line = raw.replace(/\/\/.*$/, '').trim();
    if (!line) return;
    const m = /^([a-zA-Z_]+)\s*:\s*(.*)$/.exec(line);
    if (m && DIRECTIVES.includes(m[1].toLowerCase())) {
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === 'title') piece.title = v || piece.title;
      else if (k === 'maqam') piece.maqam = v;
      else if (k === 'composer') piece.composer = v;
      else if (k === 'meter') {
        const mm = readMeter(v);
        if (mm) piece.meter = mm;
        else errors.push('الميزان الزمني غير مفهوم: ' + v);
      } else if (k === 'key') piece.key = parseKey(v);
      else if (k === 'tempo') { const q = /^\s*(\d+)(?:\s*@\s*(1|2|4|8|16)(\.?))?/.exec(v), n = q ? +q[1] : 0; if (n >= 20 && n <= 400) { piece.bpm = n; if (q![2] && (q![2] !== '4' || q![3])) piece.beat = [+q![2], q![3] ? 1 : 0]; } }
      else if (k === 'form') formText = v;
      else if (k === 'clef') { const c = /^(G8|G|F|C)\b/i.exec(v)?.[1].toUpperCase() as Clef | undefined; if (c) { piece.clef = c; if (!told) piece.transpose = soundsAt(c); } else errors.push('المفتاح غير مفهوم: ' + v); }
      else if (k === 'transpose') { const n = parseInt(v, 10); if (Number.isFinite(n)) { piece.transpose = n; told = true; } }
      return;
    }
    body.push(line);
  });

  const src = body.join('\n');
  let meter: Meter = piece.meter;
  const newMeasure = (): Measure => ({ notes: [], ticks: 0, rs: false, re: false, fin: false, dbl: false, annot: [], warn: null, meter });
  let cur = newMeasure();
  let lastDen = 8;
  let trip = 0, tripId = 0, tripPos = 0, group: { n?: number; m?: number } = {}, at = 0, done = 0;
  let pendingRS = false, grace: NonNullable<ScoreNote['grace']> = [];
  let i = 0;
  const where = () => 'المازورة ' + (piece.measures.length + 1);

  function closeMeasure(bar: string) {
    if (cur.notes.length === 0) {
      const keep = cur; cur = newMeasure();
      if (keep.meterChange) { cur.meterChange = true; }
      if (keep.bpm) cur.bpm = keep.bpm; if (keep.key) cur.key = keep.key; if (keep.multi) cur.multi = keep.multi;
      if (pendingRS) cur.rs = true;
      return;
    }
    if (pendingRS) { cur.rs = true; pendingRS = false; }
    cur.ticks = cur.notes.reduce((s, n) => s + n.ticks, 0);
    const want = barTicksOf(cur.meter);
    if (Math.abs(cur.ticks - want) > 1) {
      cur.warn = cur.ticks < want ? 'short' : 'long';
      warnings.push(where() + (cur.ticks < want ? ' ناقصة' : ' زائدة') + ' عن الميزان ' + cur.meter[0] + '/' + cur.meter[1]);
    }
    if (bar === ':|' || bar === ':|:') cur.re = true;
    if (bar === '|.') cur.fin = true; else if (bar === '||') cur.dbl = true;
    piece.measures.push(cur);
    cur = newMeasure(); at = done = 0;
    if (bar === '|:' || bar === ':|:') pendingRS = true;
  }

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '|' || ch === ':') {
      let bar = '';
      if (src.startsWith(':|:', i)) bar = ':|:';
      else if (src.startsWith(':|', i)) bar = ':|';
      else if (src.startsWith('|:', i)) bar = '|:';
      else if (src.startsWith('|.', i)) bar = '|.';
      else if (src.startsWith('||', i)) bar = '||';
      else if (ch === '|') bar = '|';
      else { i++; continue; }
      i += bar.length;
      if (bar === '|:' && cur.notes.length === 0) { pendingRS = true; continue; }
      closeMeasure(bar);
      continue;
    }
    if (ch === '{') {
      const j = src.indexOf('}', i);
      const t = src.slice(i + 1, j < 0 ? src.length : j).trim();
      if (t) cur.annot.push(t);
      i = j < 0 ? src.length : j + 1;
      continue;
    }
    if (ch === '[') { // inline change: [6/8] for the meter, [t=96] for the tempo, [k=Bb Eb] for the key, [k=] for a key without signs
      const j = src.indexOf(']', i);
      const t = src.slice(i + 1, j < 0 ? src.length : j).trim();
      const mm = readMeter(t), tt = /^t\s*=\s*(\d+)$/i.exec(t), kk = /^k\s*=\s*(.*)$/i.exec(t), rr = /^r(\d+)$/.exec(t);
      if (rr) cur.multi = Math.max(1, Math.min(200, +rr[1])); else if (mm) {
        meter = mm; cur.meter = meter; cur.meterChange = piece.measures.length > 0;
        if (!piece.measures.length) piece.meter = meter;
      } else if (tt) cur.bpm = Math.max(20, Math.min(300, +tt[1]));
      else if (kk) { if (piece.measures.length) cur.key = parseKey(kk[1]); else piece.key = parseKey(kk[1]); }
      else warnings.push(where() + ': رمز غير مفهوم «[' + t + ']»');
      i = j < 0 ? src.length : j + 1;
      continue;
    }
    if (ch === '(' && /\d/.test(src[i + 1] || '')) { // (3 = three notes in the time of two; (3:2 = the same group written with two notes; (5 = five in the time of four; (7/6:7 = seven in the time of six
      const g = /^\((\d{1,2})(?:\/(\d{1,2}))?(?::(\d{1,2}))?/.exec(src.slice(i, i + 9))!, n = Math.max(1, +g[1]), m = g[2] ? Math.max(1, +g[2]) : timeOf(n); trip = g[3] ? +g[3] : n; group = n === 3 && m === 2 ? {} : { n, m }; tripId++; tripPos = 0; i += g[0].length; continue;
    }
    if (ch === ')') { i++; continue; }
    if (ch === "'") { const g = GRACE.exec(src.slice(i, i + 7)); if (g) { grace.push({ step: g[1] as Step, acc: g[2] ? ACC_CHAR[g[2]] : 0, oct: +g[3] }); i += g[0].length; continue; } }
    const rest = /^[rRzZ]/.test(ch);
    let step: Step | undefined, acc: Acc = 0, oct = 4;
    let j = i;
    if (rest) j++;
    else if (/[A-G]/.test(ch)) {
      step = ch as Step; j++;
      const sign = () => { const q = SIGN1.exec(src.slice(j, j + 2)); if (q) { acc = ACC_CHAR[q[1]]; j += q[1].length; } }; sign();
      const mo = /^-?\d/.exec(src.slice(j));
      if (mo) {
        oct = parseInt(mo[0], 10); j += mo[0].length;
        if (acc === 0) sign();
      } else warnings.push(where() + ': أُهمل رقم الأوكتاف في «' + src.slice(i, i + 4).trim() + '» فاعتُبر 4');
    } else {
      let k = i;
      while (k < src.length && !/[\s|]/.test(src[k])) k++;
      k = Math.max(k, i + 1);
      warnings.push(where() + ': رمز غير مفهوم «' + src.slice(i, k) + '»');
      i = k; continue;
    }
    const chord: Tone[] = []; while (src[j] === '^') { const q = TONE.exec(src.slice(j, j + 7)); if (!q) break; chord.push({ step: q[1] as Step, acc: q[2] ? ACC_CHAR[q[2]] : 0, oct: +q[3] }); j += q[0].length; }
    let den = lastDen, dots = 0;
    if (src[j] === ':') {
      const md = /^:(\d+)(\.{0,2})/.exec(src.slice(j));
      if (md) { den = parseInt(md[1], 10); dots = md[2].length; j += md[0].length; }
    }
    if (!DENS.includes(den)) { warnings.push('مدة غير مدعومة: ' + den); den = 8; }
    lastDen = den;
    // what may follow a note, in any order: ~ tie, ;d ;u picking, !tr !ac !f... a sign, < and > the ends of a slur
    let tie = false, pick: 'd' | 'u' | null = null; const more: Partial<ScoreNote> = {};
    for (;;) {
      if (src[j] === '~') { tie = true; j++; } else if (src[j] === ';' && /[du]/.test(src[j + 1] || '')) { pick = src[j + 1] as 'd' | 'u'; j += 2; } else if (src[j] === '<' || src[j] === '>') { const q = src[j] === '<' ? 'a' : 'z'; more.slur = more.slur && more.slur !== q ? 'az' : q; j++; } else if (src[j] === '!') { const q = /^!([a-z]{1,2})/.exec(src.slice(j, j + 3))?.[1]; if (!q || !SIGNS[q]) break; (more as any)[SIGNS[q]] = q; j += 1 + q.length; } else if (src[j] === '@') { const q = /^@(-?)(8|15)/.exec(src.slice(j, j + 4)); if (!q) break; more.ott = (q[2] === '8' ? 1 : 2) * (q[1] ? -1 : 1); j += q[0].length; } else if (src[j] === '=') { more.slide = true; j++; } else if (src[j] === ',') { more.breath = src[j + 1] === ',' ? ',,' : ','; j += more.breath.length; } else break;
    }
    if (j < src.length && !/[\s|(){['A-GrRzZ]/.test(src[j]) && !(src[j] === ':' && src[j + 1] === '|')) {
      let k = j;
      while (k < src.length && !/[\s|]/.test(src[k])) k++;
      warnings.push(where() + ': رمز غير مفهوم «' + src.slice(i, k) + '»');
      j = k;
    }
    let tup: Tup | null = null;
    if (trip > 0) { tup = { id: tripId, pos: tripPos++, ...group }; trip--; }
    at += lengthOf({ den, dots, tup }); const end = Math.round(at + 1e-6), ticks = end - done; done = end; if (chord.length) more.chord = chord;
    if (!rest && grace.length) { more.grace = grace; grace = []; }
    cur.notes.push(rest ? { kind: 'r', ticks, den, dots, tup, ...(more.mark === 'fe' ? { mark: 'fe' as const } : {}) } : { kind: 'n', step, oct, acc, ticks, den, dots, tie, pick, tup, ...more });
    i = j;
  }
  if (cur.notes.length) closeMeasure('|');
  if (!piece.measures.length) errors.push('لا توجد نوتات في النص');
  upbeats(piece.measures).forEach((i) => { piece.measures[i].warn = null; });

  let segs: [number, number][] | null = null;
  if (formText) {
    segs = parseForm(formText, piece.measures.length);
    if (!segs.length) { segs = null; warnings.push('ترتيب التشغيل (form) غير مفهوم'); }
  }
  if (!asWritten) segs = orderFrom(piece.measures, segs); if (segs) piece.hasForm = true; // the endings and the words of return on the page say how it is played, also where nobody wrote the order out
  if (!segs) segs = splitSegs(autoForm(piece.measures));
  piece.formSegs = segs;
  piece.form = [];
  segs.forEach(([a, b]) => { for (let k = a; k <= b; k++) piece.form.push(k); });
  return { piece, errors, warnings };
}

/** Bars that are short by right: the upbeat that opens a part of the piece, and the bar that closes a part and leaves room for it. The two together make a whole bar. */
export function upbeats(ms: Measure[]): Set<number> {
  const out = new Set<number>(), n = ms.length, T = (i: number) => barTicksOf(ms[i].meter), len = (i: number) => ms[i].notes.reduce((a, x) => a + x.ticks, 0), short = (i: number) => i >= 0 && i < n && len(i) < T(i) - 1, opens = (i: number) => i === 0 || ms[i].rs || ms[i - 1].re || ms[i - 1].dbl || ms[i - 1].fin, closes = (i: number) => i === n - 1 || ms[i].re || ms[i].dbl || ms[i].fin || ms[i + 1].rs, pair = (a: number, b: number) => a !== b && short(a) && short(b) && Math.abs(len(a) + len(b) - T(a)) <= 1;
  for (let i = 0; i < n; i++) { if (!short(i) || !opens(i)) continue; const Z: number[] = [i - 1]; for (let k = i; k < n; k++) if (closes(k)) { Z.push(k); if (ms[k].re || ms[k].fin) break; } for (const z of Z) if (pair(i, z) && (z < i ? closes(z) : true)) { out.add(i); out.add(z); } }
  // what the last bar of a part lacks may also stand at the very beginning, when every part goes back to it
  if (short(0)) for (let k = 1; k < n; k++) if (closes(k) && pair(0, k)) { out.add(0); out.add(k); } return out;
}

export function autoForm(measures: Measure[]): number[] {
  const order: number[] = [], used = new Set<number>();
  let i = 0, repStart = 0, guard = 0;
  while (i < measures.length && guard++ < 10000) {
    if (measures[i].rs) repStart = i;
    order.push(i);
    if (measures[i].re && !used.has(i)) { used.add(i); i = repStart; continue; }
    if (measures[i].re) repStart = i + 1; // the next repeat, when nothing opens it, goes back to where this one closed
    i++;
  }
  return order;
}
function splitSegs(order: number[]): [number, number][] {
  const segs: [number, number][] = [];
  order.forEach((m, k) => {
    if (k > 0 && m === order[k - 1] + 1) segs[segs.length - 1][1] = m;
    else segs.push([m, m]);
  });
  return segs;
}

/* ---------- writing the notation back ---------- */
export function noteText(n: ScoreNote): string {
  const signs = (n.orn ? '!' + n.orn : '') + (n.mark ? '!' + n.mark : '') + (n.dyn ? '!' + n.dyn : '') + (n.hair ? '!' + n.hair : '') + (n.head ? '!' + n.head : '') + (n.ott ? '@' + (n.ott < 0 ? '-' : '') + (Math.abs(n.ott) > 1 ? 15 : 8) : '') + (n.slide ? '=' : '') + (n.breath || ''); if (n.kind === 'r') return 'r:' + n.den + '.'.repeat(n.dots) + (n.mark === 'fe' ? '!fe' : '');
  return (n.grace || []).map((g) => "'" + g.step + ACC_OUT[String(g.acc)] + g.oct + ' ').join('') + n.step! + ACC_OUT[String(n.acc)] + n.oct + (n.chord || []).map((g) => '^' + g.step + ACC_OUT[String(g.acc)] + g.oct).join('') + ':' + n.den + '.'.repeat(n.dots) + (n.tie ? '~' : '') + (n.pick ? ';' + n.pick : '') + signs + (n.slur ? (n.slur === 'az' ? '><' : n.slur === 'a' ? '<' : '>') : '');
}
const keyText = (k: Record<string, Acc>) => Object.entries(k).filter(([, a]) => a).map(([s, a]) => s + ACC_OUT[String(a)]).join(' ');
/** The key that holds in each bar, in the order in which they are written. */
export function keysOf(p: Pick<Piece, 'key' | 'measures'>): Record<string, Acc>[] { let k = p.key || {}; return p.measures.map((m) => (k = m.key || k)); }
/** Another key from a bar on, up to where the sheet changes it again: notes that followed the old sign of a letter follow the new one. Bar 0 is the key of the piece; null takes a change away. */
export function setKey(p: Piece, bar: number, key: Record<string, Acc> | null): void {
  const K = keysOf(p), before = bar ? K[bar - 1] : {}, was = bar ? K[bar] : p.key, to = key || before; if (!p.measures[bar]) return;
  for (let i = bar; i < p.measures.length && (i === bar || !p.measures[i].key); i++) for (const n of p.measures[i].notes) if (n.kind === 'n') for (const x of [n as Tone, ...(n.chord || [])]) if ((x.acc ?? 0) === (was[x.step] ?? 0)) x.acc = (to[x.step] ?? 0) as Acc;
  if (!bar) p.key = to; else if (key && keyText(key) !== keyText(before)) p.measures[bar].key = key; else delete p.measures[bar].key;
}
export function toText(p: Partial<Piece> & { measures: Measure[] }): string {
  const L: string[] = [];
  L.push('title: ' + (p.title || 'مقطوعة'));
  if (p.maqam) L.push('maqam: ' + p.maqam);
  if (p.composer) L.push('composer: ' + p.composer);
  const m0: Meter = p.meter || [4, 4];
  L.push('meter: ' + meterText(m0));
  if (Object.keys(p.key || {}).length) L.push('key: ' + keyText(p.key!));
  L.push('tempo: ' + Math.round(p.bpm || 80) + (p.beat && (p.beat[0] !== 4 || p.beat[1]) ? ' @' + p.beat[0] + (p.beat[1] ? '.' : '') : ''));
  if (p.clef && p.clef !== 'G') L.push('clef: ' + p.clef);
  if (p.transpose !== undefined && p.transpose !== soundsAt(p.clef)) L.push('transpose: ' + p.transpose);
  if (p.hasForm && p.formSegs) L.push('form: ' + p.formSegs.map(([a, b]) => (a === b ? String(a + 1) : a + 1 + '-' + (b + 1))).join(' '));
  const line: string[] = [];
  let meter = m0;
  p.measures.forEach((m, mi) => {
    const t: string[] = [];
    if (m.meter && !sameMeter(m.meter, meter)) { t.push('[' + meterText(m.meter) + ']'); meter = m.meter; }
    if (m.multi && m.multi > 1) t.push('[r' + m.multi + ']'); if (m.bpm) t.push('[t=' + m.bpm + ']'); if (m.key && mi) t.push('[k=' + keyText(m.key) + ']');
    m.notes.forEach((n, k) => {
      if (n.tup && n.tup.pos === 0) { let c = 1; while (m.notes[k + c] && m.notes[k + c].tup && m.notes[k + c].tup!.id === n.tup.id) c++; const g = n.tup.n ?? 3, w = n.tup.m ?? 2; t.push('(' + g + (w === timeOf(g) ? '' : '/' + w) + (c === g ? '' : ':' + c)); }
      t.push(noteText(n));
    });
    m.annot.forEach((a) => t.push('{' + a.replace(/[{}]/g, '') + '}'));
    const next = p.measures[mi + 1];
    const end = m.re ? (next && next.rs ? ':|:' : ':|') : m.fin || m.dbl ? (m.fin ? '|.' : '||') + /* a part closes with a double line and the next one opens with a repeat: both are kept */ (next && next.rs ? ' |:' : '') : next && next.rs ? '|:' : '|';
    line.push((mi === 0 ? (m.rs ? '|: ' : '| ') : '') + t.join(' ') + ' ' + end);
    if ((mi + 1) % 4 === 0) { L.push(line.join(' ')); line.length = 0; }
  });
  if (line.length) L.push(line.join(' '));
  return L.join('\n');
}

/* ---------- pitch ---------- */
export function noteName(n: { step?: Step; acc?: Acc; oct?: number }, withOct = false): string {
  const a = AR_ACC[String(n.acc || 0)];
  const base = AR_STEP[n.step!] + (a ? ' ' + a : '');
  return withOct ? base + ' ' + n.oct : base;
}
export const accCents = (acc: Acc): number => Math.sign(acc) * (100 * (Math.abs(acc) >> 1) + (acc % 2 ? pitchSettings.kor : 0));
/** Written pitch in cents above C-1 (MIDI 0). An octave line belongs to what is written. */
export const writtenCents = (n: { step?: Step; acc?: Acc; oct?: number; ott?: number }): number => (12 * (n.oct! + (n.ott || 0) + 1) + STEP_SEMI[n.step!]) * 100 + accCents(n.acc || 0);
export function freqFromCents(c: number, transpose = pitchSettings.transpose): number {
  return pitchSettings.a4 * Math.pow(2, (c + transpose * 100 - 6900) / 1200);
}
export const noteFreq = (n: { step?: Step; acc?: Acc; oct?: number; ott?: number }, transpose?: number): number => freqFromCents(writtenCents(n), transpose);

/** Nearest quarter-tone spelling of a sounding pitch in cents (above MIDI 0), preferring the key's spelling. */
export function spell(cents: number, key: Record<string, Acc> = {}): { step: Step; acc: Acc; oct: number; off: number } {
  let best: any = null;
  const steps: Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const oct0 = Math.floor(cents / 1200) - 1;
  for (let o = oct0 - 1; o <= oct0 + 1; o++) for (const s of steps) for (const a of [0, -1, -2, 2, 1] as Acc[]) {
    const off = cents - writtenCents({ step: s, acc: a, oct: o });
    const inKey = (key[s] || 0) === a;
    const cost = Math.abs(off) + (inKey ? 0 : a === 0 ? 4 : Math.abs(a) === 1 ? 14 : 10);
    if (!best || cost < best.cost) best = { step: s, acc: a, oct: o, off, cost };
  }
  return { step: best.step, acc: best.acc, oct: best.oct, off: best.off };
}

/* ---------- order of performance ---------- */
/** What to play. from and to are bar numbers as printed, starting at 1. */
export interface PlanOpt { mode?: 'full' | 'once' | 'range'; from?: number; to?: number; times?: number; /** fermatas and changes of the tempo are only written: the beat goes on evenly */ strict?: boolean }
export function plan(piece: Piece, opt: PlanOpt = {}) {
  const n = piece.measures.length;
  let segs: [number, number][];
  if (opt.mode === 'once') segs = [[0, n - 1]];
  else if (opt.mode === 'range') {
    const a = Math.max(1, Math.min(n, opt.from || 1)), b = Math.max(a, Math.min(n, opt.to || n));
    const times = Math.max(1, Math.min(32, opt.times || 1));
    segs = []; for (let k = 0; k < times; k++) segs.push([a - 1, b - 1]);
  } else segs = piece.formSegs && piece.formSegs.length ? piece.formSegs : [[0, n - 1]];
  const order: number[] = [], pass: number[] = [];
  segs.forEach(([a, b], si) => { for (let m = a; m <= b; m++) { order.push(m); pass.push(si); } });
  return { order, pass, segs, says: opt.mode === 'range' || opt.mode === 'once' ? order.map((_, i) => ((opt.times || 1) > 1 ? 'المرة ' + (pass[i] + 1) : '')) : legsOf(piece.measures, segs).flatMap((q) => Array(q.to - q.from + 1).fill(q.why === 'rep' ? (q.time > 2 ? 'المرة ' + q.time : 'إعادة') : q.why === 'dc' ? 'D.C. من البداية' : q.why === 'ds' ? 'من المرجع' : q.why === 'coda' ? 'Coda' : '') as string[]) };
}

/** Flatten a piece into plucked events in performance order. Ties are merged into the first note. */
export function performance(piece: Piece, opt: PlanOpt = {}): Performance {
  const pl = plan(piece, opt);
  const evs: PerfEvent[] = [], barTicks: number[] = [], meters: Meter[] = [], holds: { at: number; wait: number }[] = [];
  const L = loudness(piece.measures), KY = keysOf(piece); let inBar = 0, tick = 0, arc = false, last = -1;
  // a fermata adds one beat to a short note and two to a long one, so that what goes with the music comes in again on its beat
  const wait = (d: number, m: Meter) => { const b = m[1] === 8 && m[0] % 3 === 0 && m[0] > 3 ? 72 : m[1] >= 4 ? TPQ : (4 * TPQ) / m[1]; return b * Math.max(1, Math.min(2, Math.round(d / b))); }, hold = (at: number, d: number, m: Meter, e?: PerfEvent) => { if (opt.strict) return; const w = wait(d, m); holds.push({ at, wait: w }); if (e) e.hold = w; };
  const next = (n: ScoreNote, d: number) => { const i = STEP_IDX[n.step!] + 7 * (n.oct! + (n.ott || 0)) + d, step = (Object.keys(STEP_IDX) as Step[])[((i % 7) + 7) % 7], oct = Math.floor(i / 7); return noteFreq({ step, oct, acc: (KY[inBar][step] || 0) as Acc }, piece.transpose); };
  let prev: (PerfEvent & { tieNext?: boolean }) | null = null, sliding: PerfEvent | null = null;
  // a breath takes a little from the end of its note; after a cut the music waits for a beat
  const after = (e: PerfEvent, n: ScoreNote, t: number, m: Meter) => { e.breath = n.breath; if (n.breath === ',,' && !opt.strict && n.mark !== 'fe') holds.push({ at: t, wait: wait(1, m) }); };
  pl.order.forEach((mi, bar) => {
    const m = piece.measures[mi];
    if (!m) return;
    let t = tick; if (mi !== last + 1) arc = false; last = mi; inBar = mi;
    barTicks.push(tick); meters.push(m.meter);
    m.notes.forEach((n, ni) => {
      if (n.kind === 'r') { t += n.ticks; prev = null; sliding = null; if (n.mark === 'fe') hold(t, n.ticks, m.meter); return; }
      if (prev && prev.tieNext && prev.step === n.step && prev.oct === n.oct && prev.acc === n.acc) {
        prev.dur += n.ticks; prev.cont.push({ mi, ni }); prev.tieNext = !!n.tie; t += n.ticks; if (n.mark === 'fe') prev.mark = 'fe'; if (prev.mark === 'fe' && !n.tie) hold(t, prev.dur, m.meter, prev); if (n.slur) arc = n.slur !== 'z'; if (n.slide) sliding = prev; if (n.breath) after(prev, n, t, m.meter); return;
      }
      const ev: PerfEvent & { tieNext?: boolean } = {
        i: evs.length, bar, mi, ni, tick: t, dur: n.ticks, step: n.step!, oct: n.oct!, acc: n.acc!,
        name: noteName(n), freq: noteFreq(n, piece.transpose), cents: writtenCents(n) + piece.transpose * 100,
        cont: [], tieNext: !!n.tie, pick: n.pick || null, pass: pl.pass[bar],
      };
      const loud = L[mi][ni], v = (n.dyn === 'sf' ? Math.max(1.5, loud * 1.4) : n.dyn === 'fp' ? 1.3 : loud) * (n.mark === 'ac' || n.mark === 'as' || n.mark === 'at' ? 1.3 : n.mark === 'ma' ? 1.45 : n.mark === 'te' || n.mark === 'ts' ? 1.08 : 1) * (n.head === 'xh' ? 0.75 : 1); if (Math.abs(v - 1) > 0.01) ev.v = Math.min(1.7, v); if (n.mark) ev.mark = n.mark; if (n.orn) { ev.orn = n.orn; ev.up = next(n, 1); ev.down = next(n, -1); } if (n.grace) ev.grace = n.grace.map((g) => noteFreq({ ...g, ott: n.ott }, piece.transpose)); if (n.chord) ev.low = n.chord.map((g) => noteFreq({ ...g, ott: n.ott }, piece.transpose)); if (n.head) ev.head = n.head; if (n.orn === 'ra' || n.orn === 'rb') ev.rep = Math.max(2, Math.round(n.ticks / ((4 * TPQ) / (Math.max(4, n.den) * (n.orn === 'ra' ? 2 : 4))))); if (sliding && ev.freq !== sliding.freq) sliding.to = ev.freq; sliding = n.slide ? ev : null;
      if (arc && evs.length) ev.leg = true; if (n.slur) arc = n.slur !== 'z'; evs.push(ev); prev = ev; t += n.ticks; if (n.mark === 'fe' && !n.tie) hold(t, n.ticks, m.meter, ev); if (n.breath) after(ev, n, t, m.meter);
    });
    tick += m.ticks || barTicksOf(m.meter);
  });
  evs.forEach((e: any) => { delete e.tieNext; }); const PC = opt.strict ? null : pacesOf(piece.measures, piece.bpm), pace = PC ? pl.order.map((mi, i): Pace => ({ from: barTicks[i], to: barTicks[i + 1] ?? tick, a: PC[mi][0], b: PC[mi][1] })).filter((q) => q.to > q.from && (q.a !== 1 || q.b !== 1)) : [];
  const out: Performance = { ...(pace.length ? { pace } : {}), events: evs, bars: pl.order.length, totalTicks: tick, order: pl.order, pass: pl.pass, says: pl.says, segs: pl.segs, barTicks, meters, holds }; Object.defineProperty(out, 'of', { value: piece, enumerable: false }); return out;
}

/** How long a note with a dot over it sounds, in seconds: a plucked string has faded so far after half its value that the dot would not be heard, so it is stopped well before. */
export const dotted = (d: number): number => Math.min(d * 0.5, Math.max(0.08, Math.min(0.2, d * 0.36)));
/** One written note as the strokes that sound: its ornament, its grace notes and its shortening. t in seconds from its beat, d its length in seconds. */
export function strokesOf(e: Pick<PerfEvent, 'freq' | 'pick' | 'v' | 'orn' | 'mark' | 'grace' | 'up' | 'down' | 'rep' | 'breath' | 'head'>, d: number): { t: number; d: number; f: number; v: number; up: boolean }[] {
  const v = e.v ?? 1, up = e.pick === 'u', len = e.head === 'xh' ? Math.min(0.09, d) : e.mark === 'sm' ? dotted(d) * 0.7 : e.mark === 'st' || e.mark === 'as' ? dotted(d) : e.mark === 'ts' ? d * 0.72 : e.mark === 'ma' ? d * 0.8 : e.breath ? Math.max(d * 0.6, d - 0.22) : d, o: { t: number; d: number; f: number; v: number; up: boolean }[] = [], g = (e.grace || []).slice(0, 4), gd = Math.min(0.085, d / (g.length + 2)); let t = 0;
  g.forEach((f) => { o.push({ t, d: gd, f, v: v * 0.8, up: o.length % 2 === 1 }); t += gd; }); const left = len - t, U = e.up || e.freq * 1.09, L = e.down || e.freq * 0.92;
  if (e.rep) { for (let i = 0; i < e.rep; i++) o.push({ t: t + (i * left) / e.rep, d: left / e.rep, f: e.freq, v: v * (i % 2 ? 0.88 : 1), up: i % 2 === 1 }); return o; }
  if (e.orn === 'tm' || e.orn === 'tr') { const step = Math.max(0.062, Math.min(0.1, left / 4)), n = Math.max(2, Math.floor(left / step)); for (let i = 0; i < n; i++) o.push({ t: t + (i * left) / n, d: left / n, f: e.orn === 'tr' && i % 2 ? U : e.freq, v: v * (i ? 0.78 : 1), up: i % 2 === 1 }); return o; }
  const turn = e.orn === 'mo' ? [e.freq, L, e.freq] : e.orn === 'im' ? [e.freq, U, e.freq] : e.orn === 'tu' ? [U, e.freq, L, e.freq] : null; if (turn && left > 0.16) { const s = Math.min(0.075, left / (turn.length + 1)); turn.forEach((f, i) => { const last = i === turn.length - 1; o.push({ t: t + i * s, d: last ? left - i * s : s, f, v: v * (i ? 0.8 : 1), up: i % 2 === 1 }); }); return o; } o.push({ t, d: left, f: e.freq, v, up }); return o;
}
export const formatSeconds = (s: number): string => Math.floor(Math.max(0, s) / 60) + ':' + String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0');
