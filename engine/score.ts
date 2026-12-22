/* The score model: text notation, parser, serializer, pitch maths and the order in which bars are played.
   The text notation is what is stored for every piece, whatever it was imported from. */

export const TPQ = 48; // ticks per quarter note
export type Step = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
/** Accidental in quarter tones: -2 flat, -1 koron (half-flat), 0, 1 sori (half-sharp), 2 sharp. */
export type Acc = -2 | -1 | 0 | 1 | 2;
export type Meter = [number, number];

export interface ScoreNote {
  kind: 'n' | 'r';
  step?: Step; oct?: number; acc?: Acc;
  ticks: number; den: number; dots: number;
  tie?: boolean; pick?: 'd' | 'u' | null; tup?: { id: number; pos: number } | null;
}
export interface Measure {
  notes: ScoreNote[]; ticks: number;
  rs: boolean; re: boolean; fin: boolean; dbl: boolean;
  annot: string[]; warn: null | 'short' | 'long';
  meter: Meter; meterChange?: boolean; bpm?: number;
}
export interface Piece {
  title: string; maqam: string; composer?: string; meter: Meter; key: Record<string, Acc>; bpm: number;
  measures: Measure[]; form: number[]; formSegs: [number, number][]; clef: string; transpose: number; text: string;
  hasForm?: boolean;
}
export interface ParseResult { piece: Piece; errors: string[]; warnings: string[] }

export interface PerfEvent {
  i: number; bar: number; mi: number; ni: number; tick: number; dur: number;
  step: Step; oct: number; acc: Acc; name: string; freq: number; cents: number;
  cont: { mi: number; ni: number }[]; pick: 'd' | 'u' | null; pass: number;
}
export interface Performance {
  events: PerfEvent[]; bars: number; totalTicks: number; order: number[]; pass: number[]; passLabels: string[];
  segs: [number, number][]; barTicks: number[]; meters: Meter[];
}

export const STEP_SEMI: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const STEP_IDX: Record<Step, number> = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
export const AR_STEP: Record<Step, string> = { C: 'دو', D: 'ري', E: 'مي', F: 'فا', G: 'صول', A: 'لا', B: 'سي' };
export const AR_ACC: Record<string, string> = { '-2': 'بيمول', '-1': 'نصف بيمول', '0': '', '1': 'نصف دييز', '2': 'دييز' };
const ACC_CHAR: Record<string, Acc> = { b: -2, k: -1, n: 0, '+': 1, '#': 2 };
export const ACC_OUT: Record<string, string> = { '-2': 'b', '-1': 'k', '0': '', '1': '+', '2': '#' };
const DIRECTIVES = ['title', 'meter', 'key', 'tempo', 'form', 'maqam', 'clef', 'composer', 'transpose'];

/** App-wide pitch settings. kor = size of the half-flat in cents. transpose = sounding minus written pitch, in semitones. */
export const pitchSettings = { a4: 440, kor: 50, transpose: -12 };

export function ticksOf(den: number, dots: number): number {
  return Math.round(((4 * TPQ) / den) * (2 - Math.pow(2, -dots)));
}
export const barTicksOf = (m: Meter): number => (m[0] * 4 * TPQ) / m[1];

export function parseKey(s: string): Record<string, Acc> {
  const key: Record<string, Acc> = {};
  for (const t of s.split(/[\s,]+/).filter(Boolean)) {
    const m = /^([A-Ga-g])([b#k+]?)$/.exec(t);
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

const okMeter = (n: number, d: number) => n > 0 && n <= 64 && [1, 2, 4, 8, 16].includes(d);

/** Parse the text notation. Never throws. */
export function parse(text: string): ParseResult {
  const errors: string[] = [], warnings: string[] = [];
  const piece: Piece = {
    title: 'مقطوعة', maqam: '', meter: [4, 4], key: {}, bpm: 80, measures: [], form: [], formSegs: [],
    clef: 'G', transpose: pitchSettings.transpose, text,
  };
  let formText = '';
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
        const mm = /^(\d+)\s*\/\s*(\d+)$/.exec(v);
        if (mm && okMeter(+mm[1], +mm[2])) piece.meter = [+mm[1], +mm[2]];
        else errors.push('الميزان الزمني غير مفهوم: ' + v);
      } else if (k === 'key') piece.key = parseKey(v);
      else if (k === 'tempo') { const n = parseInt(v, 10); if (n >= 20 && n <= 300) piece.bpm = n; }
      else if (k === 'form') formText = v;
      else if (k === 'transpose') { const n = parseInt(v, 10); if (Number.isFinite(n)) piece.transpose = n; }
      return;
    }
    body.push(line);
  });

  const src = body.join('\n');
  let meter: Meter = piece.meter;
  const newMeasure = (): Measure => ({ notes: [], ticks: 0, rs: false, re: false, fin: false, dbl: false, annot: [], warn: null, meter });
  let cur = newMeasure();
  let lastDen = 8;
  let trip = 0, tripId = 0, tripPos = 0;
  let pendingRS = false;
  let i = 0;
  const where = () => 'المازورة ' + (piece.measures.length + 1);

  function closeMeasure(bar: string) {
    if (cur.notes.length === 0) {
      const keep = cur; cur = newMeasure();
      if (keep.meterChange) { cur.meterChange = true; }
      if (keep.bpm) cur.bpm = keep.bpm;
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
    cur = newMeasure();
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
    if (ch === '[') { // inline change: [6/8] for the meter, [t=96] for the tempo
      const j = src.indexOf(']', i);
      const t = src.slice(i + 1, j < 0 ? src.length : j).trim();
      const mm = /^(\d+)\s*\/\s*(\d+)$/.exec(t), tt = /^t\s*=\s*(\d+)$/i.exec(t);
      if (mm && okMeter(+mm[1], +mm[2])) {
        meter = [+mm[1], +mm[2]]; cur.meter = meter; cur.meterChange = piece.measures.length > 0;
        if (!piece.measures.length) piece.meter = meter;
      } else if (tt) cur.bpm = Math.max(20, Math.min(300, +tt[1]));
      else warnings.push(where() + ': رمز غير مفهوم «[' + t + ']»');
      i = j < 0 ? src.length : j + 1;
      continue;
    }
    if (ch === '(' && src[i + 1] === '3') { // (3 = three notes in the time of two; (3:2 = the same group written with two notes
      const g = /^\(3:(\d)/.exec(src.slice(i, i + 4)); trip = g ? +g[1] : 3; tripId++; tripPos = 0; i += g ? 4 : 2; continue;
    }
    if (ch === ')') { i++; continue; }
    const rest = /^[rRzZ]/.test(ch);
    let step: Step | undefined, acc: Acc = 0, oct = 4;
    let j = i;
    if (rest) j++;
    else if (/[A-G]/.test(ch)) {
      step = ch as Step; j++;
      if (src[j] !== undefined && /[b#nk+]/.test(src[j])) { acc = ACC_CHAR[src[j]]; j++; }
      const mo = /^-?\d/.exec(src.slice(j));
      if (mo) {
        oct = parseInt(mo[0], 10); j += mo[0].length;
        if (acc === 0 && src[j] !== undefined && /[b#nk+]/.test(src[j])) { acc = ACC_CHAR[src[j]]; j++; }
      } else warnings.push(where() + ': أُهمل رقم الأوكتاف في «' + src.slice(i, i + 4).trim() + '» فاعتُبر 4');
    } else {
      let k = i;
      while (k < src.length && !/[\s|]/.test(src[k])) k++;
      k = Math.max(k, i + 1);
      warnings.push(where() + ': رمز غير مفهوم «' + src.slice(i, k) + '»');
      i = k; continue;
    }
    let den = lastDen, dots = 0;
    if (src[j] === ':') {
      const md = /^:(\d+)(\.{0,2})/.exec(src.slice(j));
      if (md) { den = parseInt(md[1], 10); dots = md[2].length; j += md[0].length; }
    }
    if (![1, 2, 4, 8, 16, 32].includes(den)) { warnings.push('مدة غير مدعومة: ' + den); den = 8; }
    lastDen = den;
    let tie = false, pick: 'd' | 'u' | null = null;
    if (src[j] === '~') { tie = true; j++; }
    if (src[j] === ';' && /[du]/.test(src[j + 1] || '')) { pick = src[j + 1] as 'd' | 'u'; j += 2; }
    if (src[j] === '~') { tie = true; j++; }
    if (j < src.length && !/[\s|(){[A-GrRzZ]/.test(src[j]) && !(src[j] === ':' && src[j + 1] === '|')) {
      let k = j;
      while (k < src.length && !/[\s|]/.test(src[k])) k++;
      warnings.push(where() + ': رمز غير مفهوم «' + src.slice(i, k) + '»');
      j = k;
    }
    let ticks = ticksOf(den, dots);
    let tup: { id: number; pos: number } | null = null;
    if (trip > 0) { ticks = Math.round((ticks * 2) / 3); tup = { id: tripId, pos: tripPos++ }; trip--; }
    cur.notes.push(rest ? { kind: 'r', ticks, den, dots, tup } : { kind: 'n', step, oct, acc, ticks, den, dots, tie, pick, tup });
    i = j;
  }
  if (cur.notes.length) closeMeasure('|');
  if (!piece.measures.length) errors.push('لا توجد نوتات في النص');

  let segs: [number, number][] | null = null;
  if (formText) {
    segs = parseForm(formText, piece.measures.length);
    if (!segs.length) { segs = null; warnings.push('ترتيب التشغيل (form) غير مفهوم'); } else piece.hasForm = true;
  }
  if (!segs) segs = splitSegs(autoForm(piece.measures));
  piece.formSegs = segs;
  piece.form = [];
  segs.forEach(([a, b]) => { for (let k = a; k <= b; k++) piece.form.push(k); });
  return { piece, errors, warnings };
}

export function autoForm(measures: Measure[]): number[] {
  const order: number[] = [], used = new Set<number>();
  let i = 0, repStart = 0, guard = 0;
  while (i < measures.length && guard++ < 10000) {
    if (measures[i].rs) repStart = i;
    order.push(i);
    if (measures[i].re && !used.has(i)) { used.add(i); i = repStart; continue; }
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
  if (n.kind === 'r') return 'r:' + n.den + '.'.repeat(n.dots);
  return n.step! + ACC_OUT[String(n.acc)] + n.oct + ':' + n.den + '.'.repeat(n.dots) + (n.tie ? '~' : '') + (n.pick ? ';' + n.pick : '');
}
export function toText(p: Partial<Piece> & { measures: Measure[] }): string {
  const L: string[] = [];
  L.push('title: ' + (p.title || 'مقطوعة'));
  if (p.maqam) L.push('maqam: ' + p.maqam);
  if (p.composer) L.push('composer: ' + p.composer);
  const m0: Meter = p.meter || [4, 4];
  L.push('meter: ' + m0[0] + '/' + m0[1]);
  const key = Object.entries(p.key || {}).map(([s, a]) => s + ACC_OUT[String(a)]);
  if (key.length) L.push('key: ' + key.join(' '));
  L.push('tempo: ' + Math.round(p.bpm || 80));
  if (p.transpose !== undefined && p.transpose !== pitchSettings.transpose) L.push('transpose: ' + p.transpose);
  if (p.hasForm && p.formSegs) L.push('form: ' + p.formSegs.map(([a, b]) => (a === b ? String(a + 1) : a + 1 + '-' + (b + 1))).join(' '));
  const line: string[] = [];
  let meter = m0;
  p.measures.forEach((m, mi) => {
    const t: string[] = [];
    if (m.meter && (m.meter[0] !== meter[0] || m.meter[1] !== meter[1])) { t.push('[' + m.meter[0] + '/' + m.meter[1] + ']'); meter = m.meter; }
    if (m.bpm) t.push('[t=' + m.bpm + ']');
    m.notes.forEach((n, k) => {
      if (n.tup && n.tup.pos === 0) { let c = 1; while (m.notes[k + c] && m.notes[k + c].tup && m.notes[k + c].tup!.id === n.tup.id) c++; t.push(c === 3 ? '(3' : '(3:' + c); }
      t.push(noteText(n));
    });
    m.annot.forEach((a) => t.push('{' + a.replace(/[{}]/g, '') + '}'));
    const next = p.measures[mi + 1];
    const end = m.re ? (next && next.rs ? ':|:' : ':|') : m.fin ? '|.' : m.dbl ? '||' : next && next.rs ? '|:' : '|';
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
export const accCents = (acc: Acc): number => (acc === -2 ? -100 : acc === -1 ? -pitchSettings.kor : acc === 1 ? pitchSettings.kor : acc === 2 ? 100 : 0);
/** Written pitch in cents above C-1 (MIDI 0). */
export const writtenCents = (n: { step?: Step; acc?: Acc; oct?: number }): number => (12 * (n.oct! + 1) + STEP_SEMI[n.step!]) * 100 + accCents(n.acc || 0);
export function freqFromCents(c: number, transpose = pitchSettings.transpose): number {
  return pitchSettings.a4 * Math.pow(2, (c + transpose * 100 - 6900) / 1200);
}
export const noteFreq = (n: { step?: Step; acc?: Acc; oct?: number }, transpose?: number): number => freqFromCents(writtenCents(n), transpose);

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
const PASS_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي'];
export function passLabels(segs: [number, number][]): string[] {
  const kinds = new Map<string, number>(), total = new Map<string, number>();
  segs.forEach(([a, b]) => { const k = a + '-' + b; total.set(k, (total.get(k) || 0) + 1); });
  const seen = new Map<string, number>();
  return segs.map(([a, b]) => {
    const k = a + '-' + b;
    if (!kinds.has(k)) kinds.set(k, kinds.size);
    const c = (seen.get(k) || 0) + 1; seen.set(k, c);
    const letter = PASS_LETTERS[kinds.get(k)!] || String(kinds.get(k)! + 1);
    return [total.size > 1 ? 'القسم ' + letter : '', total.get(k)! > 1 ? 'المرة ' + c : ''].filter(Boolean).join('، ');
  });
}
/** What to play. from and to are bar numbers as printed, starting at 1. */
export interface PlanOpt { mode?: 'full' | 'once' | 'range'; from?: number; to?: number; times?: number }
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
  return { order, pass, segs, labels: passLabels(segs) };
}

/** Flatten a piece into plucked events in performance order. Ties are merged into the first note. */
export function performance(piece: Piece, opt: PlanOpt = {}): Performance {
  const pl = plan(piece, opt);
  const evs: PerfEvent[] = [], barTicks: number[] = [], meters: Meter[] = [];
  let tick = 0;
  let prev: (PerfEvent & { tieNext?: boolean }) | null = null;
  pl.order.forEach((mi, bar) => {
    const m = piece.measures[mi];
    if (!m) return;
    let t = tick;
    barTicks.push(tick); meters.push(m.meter);
    m.notes.forEach((n, ni) => {
      if (n.kind === 'r') { t += n.ticks; prev = null; return; }
      if (prev && prev.tieNext && prev.step === n.step && prev.oct === n.oct && prev.acc === n.acc) {
        prev.dur += n.ticks; prev.cont.push({ mi, ni }); prev.tieNext = !!n.tie; t += n.ticks; return;
      }
      const ev: PerfEvent & { tieNext?: boolean } = {
        i: evs.length, bar, mi, ni, tick: t, dur: n.ticks, step: n.step!, oct: n.oct!, acc: n.acc!,
        name: noteName(n), freq: noteFreq(n, piece.transpose), cents: writtenCents(n) + piece.transpose * 100,
        cont: [], tieNext: !!n.tie, pick: n.pick || null, pass: pl.pass[bar],
      };
      evs.push(ev); prev = ev; t += n.ticks;
    });
    tick += m.ticks || barTicksOf(m.meter);
  });
  evs.forEach((e: any) => { delete e.tieNext; });
  return { events: evs, bars: pl.order.length, totalTicks: tick, order: pl.order, pass: pl.pass, passLabels: pl.labels, segs: pl.segs, barTicks, meters };
}

export const formatSeconds = (s: number): string => Math.floor(Math.max(0, s) / 60) + ':' + String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0');
