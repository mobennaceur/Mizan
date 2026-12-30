/* SVG music engraver for the score model: treble staff, koron and sori, repeats, ties, triplets, picking signs, changes of meter.
   Returns the drawing together with the place of every note and bar, so a cursor or marks can be laid over it. */
import { hairpins } from './loud.ts';
import { paceWord } from './pace.ts';
import { passesOf } from './order.ts';
import { CLEFS, type Clef, type Meter, type Piece, STEP_IDX, keysOf, timeOf } from './score.ts';
import { glyphs } from './glyphs.ts';
import { groupsOf } from './pulse.ts';

export interface NoteBox { si: number; mi: number; ni: number; x: number; y: number; x0: number; x1: number; sys: number; rest: boolean }
export interface SystemBox { si: number; y0: number; top: number; bottom: number; x0: number; x1: number; bars: { mi: number; x0: number; x1: number }[] }
export interface Engraving { svg: string; width: number; height: number; sp: number; boxes: NoteBox[]; systems: SystemBox[]; /** where the tempo ends, and its middle: a sign can stand beside it */ mark?: { x: number; y: number } }
export interface EngraveOpt {
  sp?: number; width?: number; numbers?: boolean; /** the tempo, over the first line, as it is printed */ tempo?: boolean; /** false: without the time signature, for a bar that is shown alone */ time?: boolean; segments?: { label: string; measures: number[] }[];
  colors?: (si: number, mi: number, ni: number) => string | null; labels?: (si: number, mi: number, ni: number) => { text: string; color: string } | null;
}

export const INK = '#2A1C11', GOLD = '#C98F3C';
const STAFF = '#8C7A63', MUTED = '#8A7761';
const FLAT_POS: Record<string, number> = { B: 4, E: 7, A: 3, D: 6, G: 2, C: 5, F: 1 };
const SHARP_POS: Record<string, number> = { F: 8, C: 5, G: 9, D: 6, A: 3, E: 7, B: 4 };
/** How large a small note is beside a full one. */
const SMALL = 0.62;
const ACCN: Record<string, string> = { '-4': 'doubleFlat', '-3': 'flatAndHalf', '-2': 'flat', '-1': 'koron', '0': 'natural', '1': 'sori', '2': 'sharp', '3': 'sharpAndHalf', '4': 'doubleSharp' };
/** Heads of other shapes, and rests, by the value of the note. */
const HEADS: Record<string, [string, string]> = { xh: ['noteheadX', 'noteheadXHalf'], dh: ['noteheadDiamond', 'noteheadDiamondHalf'] }, RESTS: Record<number, string> = { 1: 'restWhole', 2: 'restHalf', 4: 'restQuarter', 8: 'rest8th', 16: 'rest16th', 32: 'rest32nd', 64: 'rest64th', 128: 'rest128th' }, FLAGS: Record<number, string> = { 8: 'flag8th', 16: 'flag16th', 32: 'flag32nd', 64: 'flag64th', 128: 'flag128th' };
/** How many beams or flags a value has. */
const beamsOf = (den: number): number => (den < 8 ? 0 : Math.log2(den) - 2), topOf = (m: Meter): string => (m.g?.length ? m.g.join('+') : String(m[0]));
/** Each clef: its sign, the line of the staff it stands on (from the top, in spaces), and how far the signs of the key stand from their places under the treble clef. */
const CLEF: Record<Clef, [string, number, number]> = { G: ['gClef', 3, 0], G8: ['gClef8', 3, 0], F: ['fClef', 1, -2], C: ['cClef', 2, -1] };
/** Strokes through a stem. */
const SLASH: Record<string, number> = { ra: 1, rb: 2, tm: 3 };
const r2 = (v) => Math.round(v * 100) / 100;
const esc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c]);

export function engrave(piece: Piece, opt: EngraveOpt = {}): Engraving {
  const G = glyphs, low = CLEFS[piece.clef] ?? CLEFS.G, [clefSign, clefLine, keyShift] = CLEF[piece.clef] || CLEF.G;
  const sp = opt.sp || 8;
  const W = Math.max(220, opt.width || 360);
  const k = sp / 250;
  const kf = k.toFixed(5);
  const meter = piece.meter || [4, 4];
  /* where the beams of a bar break: at its beats; eighths of a bar in halves or in three are joined over two or three beats, as they are printed */
  const beatsOf = (m: Meter): number[] => { let t = 0; const at = [0]; for (const g of m[1] < 8 ? Array(Math.ceil((m[0] * 4) / m[1])).fill(48) : groupsOf(m)) at.push((t += g)); return at; }, beatAt = (B: number[], t: number) => { let i = 0; while (i + 1 < B.length && B[i + 1] <= t) i++; return i; };
  type KeyList = [string, number][]; const KY = keysOf(piece), listOf = (k: Record<string, number>): KeyList => Object.entries(k || {}).filter(([, a]) => a), keyPos = (L: KeyList) => (L.some(([, a]) => a < 0) ? FLAT_POS : SHARP_POS);
  /** What is printed where another key begins: naturals for the signs that go, then the new signs. */
  const turnOf = (mi: number): { a: number; p: number }[] => { const was = listOf(KY[mi - 1] || {}), now = listOf(KY[mi]), W = keyPos(was), P = keyPos(now); return [...was.filter(([s]) => !now.some(([t]) => t === s)).map(([s]) => ({ a: 0, p: W[s] + keyShift })), ...now.map(([s, a]) => ({ a, p: P[s] + keyShift }))]; };
  const segs: { label: string; measures: number[] }[] = opt.segments && opt.segments.length ? opt.segments : [{ label: '', measures: piece.measures.map((_, i) => i) }];
  const colorOf = opt.colors || (() => null), labelOf = opt.labels || (() => null);
  const showNums = opt.numbers !== false;

  const adv = (name) => (G[name] ? G[name].b[2] * k : 0);
  const glyph = (name: string, x: number, y: number, extra?: string): string => {
    const g = G[name];
    return g ? '<path d="' + g.d + '" transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + kf + ' -' + kf + ')"' + (extra || '') + '/>' : '';
  };
  const rect = (x: number, y: number, w: number, h: number, extra?: string): string => '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(w) + '" height="' + r2(h) + '"' + (extra || '') + '/>';
  const text = (s: string, x: number, y: number, size: number, fill: string, anchor?: string, extra?: string): string =>
    '<text x="' + r2(x) + '" y="' + r2(y) + '" font-size="' + r2(size) + '" fill="' + fill + '" text-anchor="' + (anchor || 'start') + '"' + (extra || '') + '>' + esc(s) + '</text>';
  const dY = (p, y0) => y0 + 4 * sp - (p * sp) / 2;

  /* ----- prefix: clef, key signature, time signature ----- */
  function prefixWidth(withTime, keyList: KeyList) {
    let w = 0.5 * sp + adv(clefSign) + 0.9 * sp;
    if (keyList.length) { keyList.forEach(([, a]) => { w += adv(ACCN[a]) + 0.35 * sp; }); w += 0.6 * sp; }
    if (withTime) w += timeW() + 1.0 * sp;
    return w;
  }
  function digitsW(str) { let w = 0; for (const c of String(str)) w += adv('tsig' + c); return w; }
  function timeW() { return Math.max(digitsW(topOf(meter)), digitsW(meter[1])); }
  function drawDigits(str, cx, y) {
    let x = cx - digitsW(str) / 2, s = '';
    for (const c of String(str)) { s += glyph('tsig' + c, x, y); x += adv('tsig' + c); }
    return s;
  }
  function drawPrefix(y0, withTime, keyList: KeyList) {
    let x = 0.5 * sp, s = '<g fill="' + INK + '">';
    s += glyph(clefSign, x, y0 + clefLine * sp);
    x += adv(clefSign) + 0.9 * sp;
    if (keyList.length) {
      keyList.forEach(([st, a]) => {
        const p = keyPos(keyList)[st] + keyShift;
        s += glyph(ACCN[a], x, dY(p, y0));
        x += adv(ACCN[a]) + 0.35 * sp;
      });
      x += 0.6 * sp;
    }
    if (withTime) {
      const cx = x + timeW() / 2;
      s += drawDigits(topOf(meter), cx, y0 + sp) + drawDigits(meter[1], cx, y0 + 3 * sp);
    }
    return s + '</g>';
  }

  /* ----- measure layout ----- */
  function mlayout(mi: number): any {
    const m = piece.measures[mi], mt: Meter = m.meter || meter, B = beatsOf(mt);
    const state: Record<string, number> = {};
    const items: any[] = [], [run, inRun] = runAt.get(mi) || [0, 0], rest0 = run > 1;
    let tick = 0;
    m.notes.forEach((n: any, ni) => {
      const it: any = { n, ni, kind: n.kind, tick, ticks: n.ticks, den: n.den, dots: n.dots || 0, tup: n.tup };
      if (n.kind === 'n') {
        it.p = STEP_IDX[n.step] + 7 * n.oct - low;
        // small notes come first: the accidental before one of them is printed as well, and holds for what follows it in the bar
        let gw = 0; it.small = (n.grace || []).map((g: any) => { const q = g.step + g.oct, was = q in state ? state[q] : KY[mi][g.step] || 0, acc = g.acc !== was ? ACCN[g.acc] : '', a = acc ? adv(acc) * SMALL + 0.22 * sp : 0, x = gw + a; state[q] = g.acc; gw += a + 1.15 * sp; return { acc, x, a }; });
        const key = n.step + n.oct;
        const eff = key in state ? state[key] : KY[mi][n.step] || 0;
        it.showAcc = n.acc !== eff;
        state[key] = n.acc;
        it.accName = ACCN[n.acc];
        it.heads = [{ p: it.p, acc: it.showAcc ? it.accName : '' }]; (n.chord || []).forEach((c: any) => { const p = STEP_IDX[c.step as 'C'] + 7 * c.oct - low, k2 = c.step + c.oct, was = k2 in state ? state[k2] : KY[mi][c.step] || 0; state[k2] = c.acc; if (!it.heads.some((h: any) => h.p === p)) it.heads.push({ p, acc: c.acc !== was ? ACCN[c.acc] : '' }); });
        it.heads.sort((a: any, b: any) => b.p - a.p); it.hi = it.heads[0].p; it.lo0 = it.heads[it.heads.length - 1].p; let col = 0; const cols: { w: number; p: number }[] = []; for (const h of it.heads) { if (!h.acc) continue; let i = 0; while (cols[i] && cols[i].p - h.p < 6) i++; const w = adv(h.acc) + 0.3 * sp; if (cols[i]) { cols[i].p = h.p; cols[i].w = Math.max(cols[i].w, w); } else cols.push({ w, p: h.p }); h.col = i; } for (const h of it.heads) if (h.acc) h.ax = cols.slice(0, h.col).reduce((a, c) => a + c.w, 0) + 0.3 * sp + adv(h.acc); col = cols.reduce((a, c) => a + c.w, 0);
        it.grW = gw ? gw + 0.25 * sp : 0; it.accW = col + it.grW;
        it.head = n.head ? HEADS[n.head][n.den <= 2 ? 1 : 0] : n.den === 1 ? 'noteheadWhole' : n.den === 2 ? 'noteheadHalf' : 'noteheadBlack';
        it.hw = adv(it.head); it.side = it.heads.some((h: any, i: number) => i && it.heads[i - 1].p - h.p === 1) ? it.hw : 0; /* two heads beside each other */
      } else { it.accW = 0; it.hw = adv(n.den === 1 ? 'restWhole' : n.den === 2 ? 'restHalf' : 'restQuarter'); }
      it.dotW = (it.dots ? 0.55 * sp * it.dots : 0) + (it.side || 0) + (n.breath ? 0.8 * sp : 0) + (n.slide ? 1.1 * sp : 0);
      it.w = rest0 ? (Math.max(9, 0.55 * run) * sp) / run : 1.9 * sp + 1.7 * sp * Math.sqrt(it.ticks / 24);
      items.push(it);
      tick += n.ticks;
    });
    // beam groups
    const groups: any[] = [];
    let cur: any = null;
    items.forEach((it) => {
      const ok = it.kind === 'n' && it.den >= 8;
      if (!ok) { cur = null; return; }
      const beat = beatAt(B, it.tick);
      if (cur && ((it.tup && cur.tup && it.tup.id === cur.tup.id) || (!it.tup && !cur.tup && cur.beat === beat))) cur.items.push(it);
      else { cur = { items: [it], beat, tup: it.tup }; groups.push(cur); }
    });
    if (mt[1] === 4) { const plain = (g: any) => !g.tup && g.items.length === 2 && g.items.every((it) => it.den === 8 && !it.dots), wide = mt[0] === 3 ? 3 : 2; for (let i = 0; i + 1 < groups.length; ) { const a = groups[i], b = groups[i + 1], last = a.items[a.items.length - 1]; if ((a.wide || plain(a)) && plain(b) && b.items[0].tick === last.tick + last.ticks && (mt[0] === 3 || Math.floor(a.beat / wide) === Math.floor(b.beat / wide))) { a.items.push(...b.items); a.wide = true; groups.splice(i + 1, 1); } else i++; } }
    groups.forEach((g) => { if (g.items.length >= 2) g.items.forEach((it) => { it.grp = g; }); else g.items[0].flag = true; });
    const chg = m.meterChange ? m.meter : null, chgW = chg ? Math.max(digitsW(topOf(chg)), digitsW(chg[1])) + 1.2 * sp : 0;
    const lpad = (rest0 && inRun ? 0 : 1.0 * sp) + (m.rs ? 1.8 * sp : 0) + chgW, rpad = rest0 && inRun < run - 1 ? 0 : 0.9 * sp, turn = m.key ? turnOf(mi) : [], turnW = turn.length ? turn.reduce((w, q) => w + adv(ACCN[q.a]) + 0.35 * sp, 0) + 0.5 * sp : 0; // not at the head of a line, where the whole key stands
    let fixed = lpad + rpad, scal = 0;
    items.forEach((it) => { fixed += it.accW + it.dotW; scal += it.w; });
    return { mi, m, items, groups: groups.filter((g) => g.items.length >= 2), lpad, rpad, fixed, scal, chg, chgW, turn, turnW, run, inRun };
  }
  /* bars of rest that the sheet draws as one sign: how many, and which of them a bar is */
  const runAt = new Map<number, [number, number]>(); piece.measures.forEach((m, i) => { const n = m.multi || 0; if (n < 2 || runAt.has(i)) return; let k = 1; while (k < n && piece.measures[i + k] && !piece.measures[i + k].multi && piece.measures[i + k].notes.every((x) => x.kind === 'r')) k++; if (k > 1 && m.notes.every((x) => x.kind === 'r')) for (let j = 0; j < k; j++) runAt.set(i + j, [k, j]); });

  /* ----- what stands over the bars: signs of return, words, and the brackets of the endings ----- */
  const SIGN = /^(segno|coda)$/i, BACK = /^(?:al|au|to)\s+(?:segno|signe)$/i, /* the sign of return printed a second time, over the end of the bar that sends back */ PART = /^(?:ال)?(?:خانة|تسليم|لازمة|مذهب|ميان|مطلع|مقدمة|قفلة|كوبليه|بدنية|دور|رديدة|غصن)(?:\s|$)/, /* names of parts stand over the beginning of their bar, everything else over its end */ parts = (m: any): string[] => (m.annot || []).filter((a: string) => PART.test(a.trim())), words = (m: any): string[] => (m.annot || []).filter((a: string) => !SIGN.test(a) && !BACK.test(a) && !passesOf(a) && !PART.test(a.trim()) && !paceWord(a)), /* what changes the tempo stands where it begins */ paces = (m: any): string[] => (m.annot || []).filter((a: string) => paceWord(a)), endOf = (m: any): string | undefined => (m.annot || []).find((a: string) => passesOf(a))?.trim().replace(/\s*\.$/, ''), marksOf = (m: any): string[] => (m.annot || []).filter((a: string) => SIGN.test(a)).map((a: string) => a.toLowerCase());
  const ends = new Map<number, { n: string; first: boolean; last: boolean; shut: boolean }>(); piece.measures.forEach((m: any, i) => { const n = endOf(m); if (!n) return; let j = i; const stop = (k: number) => { const q: any = piece.measures[k]; return q.re || q.fin || q.dbl; }, start = (k: number) => !!endOf(piece.measures[k]); while (j + 1 < piece.measures.length && !stop(j) && !start(j + 1) && j - i < 7) j++; if (!(piece.measures[j] as any).re && !(j + 1 < piece.measures.length && start(j + 1)) && (!stop(j) || j - i > 1)) j = i; /* a second ending is marked over its first bar only */ for (let k = i; k <= j; k++) ends.set(k, { n, first: k === i, last: k === j, shut: stop(j) }); });

  /* ----- drawing state ----- */
  const out: string[] = [];
  const boxes: NoteBox[] = [], systems: SystemBox[] = [];
  let Y = 0.7 * sp, mark: Engraving['mark'];
  const labelsH = 2.7 * sp;
  /** The tempo as it is printed: the note it counts, and how many of them in a minute. Where it ends, as well. */
  const counted = (bpm: number, hx: number, y: number, z: number): [string, number] => {
    const k2 = k * 0.78 * z, q = sp * z, [den, dots] = piece.beat || [4, 0], head = G[den === 1 ? 'noteheadWhole' : den === 2 ? 'noteheadHalf' : 'noteheadBlack'], w = head.b[2] * k2, put = (n: string, x: number, yy: number) => '<path d="' + G[n].d + '" transform="translate(' + r2(x) + ' ' + r2(yy) + ') scale(' + k2.toFixed(5) + ' -' + k2.toFixed(5) + ')"/>', flag = den >= 8 ? (den > 8 ? 'flag16thUp' : 'flag8thUp') : '', ext = Math.max(flag ? G[flag].b[2] * k2 : 0, dots ? 0.75 * q : 0), n = Math.round(bpm / ((4 / den) * (dots ? 1.5 : 1)));
    return ['<g fill="' + INK + '">' + put(den === 1 ? 'noteheadWhole' : den === 2 ? 'noteheadHalf' : 'noteheadBlack', hx, y) + (den > 1 ? rect(hx + w - 0.11 * q, y - 2.55 * q, 0.11 * q, 2.45 * q) : '') + (flag ? put(flag, hx + w - 0.11 * q, y - 2.55 * q) : '') + (dots ? put('dot', hx + w + 0.35 * q, y - 0.05 * q) : '') + text('= ' + n, hx + w + ext + 0.55 * q, y + 0.18 * q, 1.5 * q, INK, 'start', ' font-weight="600" class="tempo"') + '</g>', hx + w + ext + (1.9 + 0.86 * String(n).length) * q]; };
  if (opt.tempo && piece.bpm) { const y = Y + 2.5 * sp, [s, x] = counted(piece.bpm, 0.6 * sp, y, 1); Y += 1.7 * sp; out.push(s); mark = { x, y: y - 0.4 * sp }; }

  const hairs = hairpins(piece.measures), figure = (t: { n?: number; m?: number }): string => String(t.n ?? 3) + (t.n && t.m && t.m !== timeOf(t.n) ? ':' + t.m : '');
  segs.forEach((seg, si) => {
    if (seg.label) {
      const wTxt = Math.max(2.4, String(seg.label).length * 1.1 + 1.2) * sp;
      out.push('<g><rect x="' + r2(0.5 * sp) + '" y="' + r2(Y) + '" width="' + r2(wTxt) + '" height="' + r2(1.9 * sp) + '" rx="' + r2(0.95 * sp) + '" fill="' + INK + '"/>' +
        text(seg.label, 0.5 * sp + wTxt / 2, Y + 1.35 * sp, 1.2 * sp, '#F6EEDF', 'middle', ' font-weight="700"') + '</g>');
      Y += labelsH;
    }
    const mls = seg.measures.map(mlayout);
    let idx = 0, first = opt.time !== false;
    const segFlat: any[] = [];
    while (idx < mls.length) {
      const keyHere = listOf(KY[mls[idx].mi]), pw = prefixWidth(first, keyHere);
      const avail = W - pw - 1.2 * sp;
      let sum = 0, n = 0;
      while (idx + n < mls.length) {
        const w = mls[idx + n].fixed + mls[idx + n].scal + (n ? mls[idx + n].turnW : 0), q0 = mls[idx + n], all = q0.run > 1 && !q0.inRun ? mls.slice(idx + n, idx + n + q0.run).reduce((a, z) => a + z.fixed + z.scal, 0) : w;
        if (n > 0 && !(q0.run > 1 && q0.inRun) && sum + all > avail) break;
        sum += w; n++;
      }
      const sys = mls.slice(idx, idx + n);
      const last = idx + n >= mls.length;
      let fixedSum = 0, scalSum = 0;
      sys.forEach((q, i) => { q.kw = i ? q.turnW : 0; fixedSum += q.fixed + q.kw; scalSum += q.scal; });
      let f = (avail - fixedSum) / scalSum;
      f = Math.max(0.55, Math.min(f, last ? 1.25 : 1.75));
      const every = sys.flatMap((q) => q.items), over8 = every.some((it) => it.n.ott > 0) ? 1.9 * sp : 0, under8 = every.some((it) => it.n.ott < 0) ? 1.7 * sp : 0, y0 = Y + 4.4 * sp + over8;
      const sysStartX = pw;
      const g: string[] = [];
      let x = sysStartX;
      const body: string[] = [];
      const sysBox: SystemBox = { si, y0, top: y0 - 3.4 * sp - over8, bottom: y0 + 6.8 * sp + under8, x0: pw, x1: 0, bars: [] };
      const sysId = out.length;
      sys.forEach((q, qi) => {
        const mw = q.fixed + q.kw + q.scal * f;
        const mx = x, xEnd = x + mw;
        const m = q.m;
        sysBox.bars.push({ mi: q.mi, x0: mx, x1: xEnd });
        if (m.rs) {
          body.push(rect(mx + 0.1 * sp, y0, 0.5 * sp, 4 * sp, ' fill="' + INK + '"') + rect(mx + 0.9 * sp, y0, 0.14 * sp, 4 * sp, ' fill="' + INK + '"') +
            '<circle cx="' + r2(mx + 1.55 * sp) + '" cy="' + r2(y0 + 1.5 * sp) + '" r="' + r2(0.2 * sp) + '" fill="' + INK + '"/>' +
            '<circle cx="' + r2(mx + 1.55 * sp) + '" cy="' + r2(y0 + 2.5 * sp) + '" r="' + r2(0.2 * sp) + '" fill="' + INK + '"/>');
        }
        if (showNums && !q.inRun) body.push(text(String(q.mi + 1), mx + (m.rs ? 2.0 : 0.5) * sp, y0 - 3.1 * sp - over8, 1.15 * sp, MUTED, 'start', ' font-weight="600"'));
        { const w = words(m); let we = xEnd - 0.4 * sp; if ((m as any).annot?.some((a: string) => BACK.test(a))) { const g0 = G.segno, k2 = k * 0.8, w0 = g0.b[2] * k2; body.push('<path class="sign" data-sign="back" d="' + g0.d + '" transform="translate(' + r2(we - w0) + ' ' + r2(y0 - 1.75 * sp) + ') scale(' + k2.toFixed(5) + ' -' + k2.toFixed(5) + ')" fill="' + INK + '"/>'); we -= w0 + 0.6 * sp; } if (w.length) body.push(text(w.join(', '), we, y0 - 3.1 * sp, 1.35 * sp, INK, 'end', ' font-style="italic" font-weight="600"')); let gx = mx + (m.rs ? 3.5 : 2.4) * sp + (showNums ? 0.6 * sp * String(q.mi + 1).length : 0); if (q.mi && (m as any).bpm) { const [s, x] = counted((m as any).bpm, gx, y0 - 2.95 * sp, 0.8); body.push(s); gx = x + 0.6 * sp; } for (const a of paces(m)) { body.push(text(a, gx, y0 - 2.95 * sp, 1.35 * sp, INK, 'start', ' font-style="italic" font-weight="600" class="pace"')); gx += (0.62 * 1.35 * a.length + 0.8) * sp; } for (const a of marksOf(m)) { const g0 = G[a], k2 = k * (a === 'coda' ? 0.62 : 0.8); body.push('<path class="sign" data-sign="' + a + '" d="' + g0.d + '" transform="translate(' + r2(gx) + ' ' + r2(y0 - 1.75 * sp) + ') scale(' + k2.toFixed(5) + ' -' + k2.toFixed(5) + ')" fill="' + INK + '"/>'); gx += g0.b[2] * k2 + 0.6 * sp; } for (const a of parts(m)) { body.push(text(a, gx, y0 - (endOf(m) ? 3.4 : 2.1) * sp, 1.5 * sp, INK, 'start', ' font-weight="600" class="part" direction="ltr"')); gx += 0.72 * 1.5 * sp * a.length + sp; }
          const e = ends.get(q.mi); if (e) { const yy = y0 - 4.15 * sp, th = 0.12 * sp, a = mx + (e.first ? 0.25 * sp : 0), b = xEnd - (e.last ? 0.25 * sp : 0); body.push('<g class="ending" fill="' + INK + '">' + rect(a, yy, b - a, th) + (e.first ? rect(a, yy, th, 2 * sp) + text(e.n + '.', a + (showNums ? 1.9 : 0.6) * sp + 0.55 * sp * (showNums ? String(q.mi + 1).length : 0), yy + 1.55 * sp, 1.35 * sp, INK, 'start', ' font-weight="600"') : '') + (e.last && e.shut ? rect(b - th, yy, th, 2 * sp) : '') + '</g>'); } }
        if (q.kw) { let kx = mx + 0.6 * sp + (m.rs ? 1.8 * sp : 0); body.push('<g class="turn" fill="' + INK + '">' + q.turn.map((t) => { const s = glyph(ACCN[t.a], kx, dY(t.p, y0)); kx += adv(ACCN[t.a]) + 0.35 * sp; return s; }).join('') + '</g>'); }
        if (q.chg) { const cx = mx + 0.8 * sp + q.kw + (m.rs ? 1.8 * sp : 0) + q.chgW / 2 - 0.3 * sp; body.push('<g fill="' + INK + '">' + drawDigits(topOf(q.chg), cx, y0 + sp) + drawDigits(q.chg[1], cx, y0 + 3 * sp) + '</g>'); }
        // hit area for the whole measure
        body.push('<rect class="mh" data-s="' + si + '" data-m="' + q.mi + '" x="' + r2(mx) + '" y="' + r2(y0 - 3.4 * sp) + '" width="' + r2(mw) + '" height="' + r2(10.2 * sp) + '" fill="transparent"/>');
        // positions
        let cx = mx + q.lpad + q.kw;
        q.items.forEach((it) => {
          it.x0 = cx; it.hx = cx + it.accW; it.slotW = it.accW + it.dotW + it.w * f;
          it.cx = it.hx + it.hw / 2;
          cx += it.slotW;
          if (it.kind === 'n') { it.y = dY(it.p, y0); it.yT = dY(it.hi, y0); it.yB = dY(it.lo0, y0); }
        });
        // stems and beams geometry
        const stemLen = 3.5 * sp, longer = (den: number) => stemLen + Math.max(0, beamsOf(den) - 2) * 0.75 * sp;
        q.items.forEach((it) => {
          if (it.kind !== 'n' || it.den === 1) return;
          if (!it.grp) it.up = it.hi + it.lo0 < 8;
        });
        q.groups.forEach((gr) => {
          const ps = gr.items.flatMap((it) => [it.hi, it.lo0]);
          const up = Math.max(...ps) - 4 <= 4 - Math.min(...ps);
          gr.up = up;
          gr.items.forEach((it) => { it.up = up; });
          const most = Math.max(...gr.items.map((it) => longer(it.den))); gr.tip = up ? Math.min(...gr.items.map((it) => it.yT - most)) : Math.max(...gr.items.map((it) => it.yB + most));
        });
        q.items.forEach((it) => {
          if (it.kind !== 'n' || it.den === 1) return;
          it.sx = it.up ? it.hx + it.hw - 0.06 * sp : it.hx + 0.06 * sp;
          it.sy = it.up ? it.yB - 0.168 * sp : it.yT + 0.168 * sp;
          it.tip = it.grp ? it.grp.tip : it.up ? it.yT - longer(it.den) : it.yB + longer(it.den);
        });
        // note drawing
        q.items.forEach((it) => {
          const col = it.kind === 'n' ? colorOf(si, q.mi, it.ni) || INK : INK;
          const gAttr = ' class="nt" data-s="' + si + '" data-m="' + q.mi + '" data-n="' + it.ni + '" fill="' + col + '"';
          const parts: string[] = [];
          parts.push(rect(it.x0 - 0.1 * sp, y0 - 1.3 * sp, it.slotW + 0.2 * sp, 6.6 * sp, ' class="hl" rx="' + r2(0.5 * sp) + '" fill="' + GOLD + '" opacity="0"'));
          if (it.kind === 'r') {
            if (q.run > 1) { body.push('<g' + gAttr + '>' + parts.join('') + '</g>'); return; }
            const nm = RESTS[it.den] || 'rest32nd';
            const ry = it.den === 1 ? y0 + 1 * sp : y0 + 2 * sp;
            parts.push(glyph(nm, it.cx - (nm === 'restWhole' || nm === 'restHalf' ? adv(nm) / 2 : 0), ry));
            if (it.dots) for (let d = 0; d < it.dots; d++) parts.push(glyph('dot', it.hx + it.hw + 0.5 * sp + d * 0.5 * sp, y0 + 1.5 * sp));
            body.push('<g' + gAttr + '>' + parts.join('') + '</g>');
            return;
          }
          // ledger lines
          const ledX = it.hx - 0.45 * sp, ledW = it.hw + 0.9 * sp;
          if (it.lo0 <= -2) for (let p = -2; p >= it.lo0; p -= 2) parts.push(rect(ledX, dY(p, y0) - 0.065 * sp, ledW, 0.13 * sp));
          if (it.hi >= 10) for (let p = 10; p <= it.hi; p += 2) parts.push(rect(ledX, dY(p, y0) - 0.065 * sp, ledW, 0.13 * sp));
          { let aside = false, was = 99; const L = it.up || it.den === 1 ? [...it.heads].reverse() : it.heads; for (const h of L) { aside = Math.abs(h.p - was) === 1 && !aside; was = h.p; const hy = dY(h.p, y0); if (h.acc) parts.push(glyph(h.acc, it.hx - h.ax, hy)); parts.push(glyph(it.head, it.hx + (aside ? (it.up || it.den === 1 ? it.hw - 0.06 * sp : -it.hw + 0.06 * sp) : 0), hy)); if (it.dots) for (let d = 0; d < it.dots; d++) parts.push(glyph('dot', it.hx + it.hw + it.side + 0.5 * sp + d * 0.5 * sp, h.p % 2 === 0 ? hy - 0.5 * sp : hy)); } }
          if (it.den >= 2) {
            const yA = Math.min(it.sy, it.tip), yB = Math.max(it.sy, it.tip);
            parts.push(rect(it.sx - 0.06 * sp, yA, 0.12 * sp, yB - yA));
            if (it.flag) {
              const nm = (FLAGS[it.den] || 'flag8th') + (it.up ? 'Up' : 'Down');
              parts.push(glyph(nm, it.sx - 0.06 * sp, it.tip));
            }
          }
          body.push('<g' + gAttr + '>' + parts.join('') + '<rect class="hit" x="' + r2(it.x0) + '" y="' + r2(y0 - 3.4 * sp) + '" width="' + r2(it.slotW) + '" height="' + r2(10.2 * sp) + '" fill="transparent"/></g>');
          // pick marks
          if (it.n.pick) {
            const top = it.up && it.den >= 2 ? Math.min(it.tip, it.y) : it.y;
            const py = Math.max(y0 - 4.6 * sp, Math.min(y0 - 1.0 * sp, top - 1.45 * sp));
            const px = it.hx + it.hw / 2;
            const pd = it.n.pick === 'd'
              ? 'M' + r2(px - 0.5 * sp) + ' ' + r2(py + 0.75 * sp) + 'V' + r2(py) + 'H' + r2(px + 0.5 * sp) + 'V' + r2(py + 0.75 * sp)
              : 'M' + r2(px - 0.5 * sp) + ' ' + r2(py) + 'L' + r2(px) + ' ' + r2(py + 0.85 * sp) + 'L' + r2(px + 0.5 * sp) + ' ' + r2(py);
            body.push('<path d="' + pd + '" fill="none" stroke="' + INK + '" stroke-width="' + r2(0.15 * sp) + '" stroke-linejoin="miter"/>');
          }
          // signs of the note: articulation next to the head, ornaments and holds above, loudness below
          { const n = it.n, mid = it.hx + it.hw / 2, hi = Math.min(y0 - 0.4 * sp, it.up && it.den >= 2 ? it.tip - 0.35 * sp : it.y - 0.75 * sp), lo = Math.max(y0 + 4.4 * sp, !it.up && it.den >= 2 ? it.tip + 0.35 * sp : it.y + 0.75 * sp), put = (nm: string, x: number, y: number, k2 = 1) => { const g = G[nm]; return '<path d="' + g.d + '" transform="translate(' + r2(x - ((g.b[0] + g.b[2]) / 2) * k * k2) + ' ' + r2(y) + ') scale(' + (k * k2).toFixed(5) + ' -' + (k * k2).toFixed(5) + ')" fill="' + INK + '"/>'; }; let above = hi;
            /* a wide sign over the note keeps clear of the stem of a small note right before it */ if ((n.orn || n.mark === 'fe') && n.grace?.length && it.accW - it.grW < 0.6 * sp) { const g = n.grace[n.grace.length - 1]; above = Math.min(above, dY(STEP_IDX[g.step as 'C'] + 7 * g.oct - low, y0) - 2.3 * sp); }
            { const N2 = ({ st: ['staccato'], te: ['tenuto'], ac: ['accent'], sm: ['wedge'], ts: ['staccato', 'tenuto'], as: ['staccato', 'accent'], at: ['tenuto', 'accent'] } as Record<string, string[]>)[n.mark as string]; if (N2) { const below = it.up, yh = below ? it.yB : it.yT, ph = below ? it.lo0 : it.hi; let yy = below ? yh + 1.05 * sp + (ph % 2 === 0 && ph >= 0 ? 0.45 * sp : 0) : yh - 1.05 * sp - (ph % 2 === 0 && ph <= 8 ? 0.45 * sp : 0); for (const w of N2) { body.push(put(w === 'wedge' ? (below ? 'staccatissimoBelow' : 'staccatissimoAbove') : w, mid, yy + (w === 'accent' ? 0.45 * sp : 0.1 * sp) + (w === 'accent' && N2.length > 1 ? (below ? 0.35 : -0.1) * sp : 0))); yy += (below ? 0.8 : -0.8) * sp; } } }
            if (n.pick) above -= 1.3 * sp; if (n.mark === 'ma') { body.push(put('marcato', mid, above)); above -= 1.3 * sp; } if (n.mark === 'hm') { body.push('<circle cx="' + r2(mid) + '" cy="' + r2(above - 0.45 * sp) + '" r="' + r2(0.36 * sp) + '" fill="none" stroke="' + INK + '" stroke-width="' + r2(0.13 * sp) + '"/>'); above -= 1.2 * sp; } if (n.orn && !SLASH[n.orn]) { body.push(put({ tr: 'trill', mo: 'mordent', im: 'mordentInv', tu: 'turn' }[n.orn as string]!, mid, above)); above -= 1.4 * sp; } if (n.mark === 'fe') body.push(put('fermata', mid, above));
            if (SLASH[n.orn as string]) { const c = SLASH[n.orn as string], b = beamsOf(it.den) * 0.75 * sp, tip = it.den < 2 ? it.yT - 3.2 * sp : it.up ? it.tip + b : it.tip - b, cy = it.den < 2 ? it.yT - 1.9 * sp : ((it.up ? it.yT : it.yB) + tip) / 2 + (it.up ? 0.15 : -0.15) * sp; void tip; for (let d = -(c - 1) / 2; d <= (c - 1) / 2; d++) body.push('<path class="sl" d="M' + r2((it.sx ?? mid) - 0.6 * sp) + ' ' + r2(cy + d * 0.62 * sp + 0.24 * sp) + 'L' + r2((it.sx ?? mid) + 0.6 * sp) + ' ' + r2(cy + d * 0.62 * sp - 0.24 * sp) + '" stroke="' + INK + '" stroke-width="' + r2(0.34 * sp) + '"/>'); }
            if (n.breath) body.push('<g class="br">' + put(n.breath === ',' ? 'breath' : 'caesura', it.x0 + it.slotW - 0.55 * sp, n.breath === ',' ? y0 - 0.45 * sp : y0 + 0.9 * sp) + '</g>');
            it.lo = lo; if (n.dyn) { const yy = lo + 1.75 * sp; it.half = 0; { let x = mid - ([...n.dyn].reduce((w: number, c: string) => w + (G['dyn' + c.toUpperCase()].b[2] - G['dyn' + c.toUpperCase()].b[0]) * k * 0.82, 0)) / 2; for (const c of n.dyn as string) { const g = G['dyn' + c.toUpperCase()]; body.push('<path d="' + g.d + '" transform="translate(' + r2(x - g.b[0] * k * 0.82) + ' ' + r2(yy) + ') scale(' + (k * 0.82).toFixed(5) + ' -' + (k * 0.82).toFixed(5) + ')" fill="' + INK + '"/>'); x += (g.b[2] - g.b[0]) * k * 0.82; } it.half = x - mid; } }
            (n.grace || []).forEach((g: any, gi: number) => { const p2 = STEP_IDX[g.step as 'C'] + 7 * g.oct - low, z = it.small[gi], gx = it.hx - it.accW + 0.15 * sp + z.x, gy = dY(p2, y0), s2 = SMALL; body.push('<g fill="' + INK + '">' + (z.acc ? '<path d="' + G[z.acc].d + '" transform="translate(' + r2(gx - z.a) + ' ' + r2(gy) + ') scale(' + (k * s2).toFixed(5) + ' -' + (k * s2).toFixed(5) + ')"/>' : '') + '<path d="' + G.noteheadBlack.d + '" transform="translate(' + r2(gx) + ' ' + r2(gy) + ') scale(' + (k * s2).toFixed(5) + ' -' + (k * s2).toFixed(5) + ')"/>' + rect(gx + adv('noteheadBlack') * s2 - 0.1 * sp, gy - 2.1 * sp, 0.09 * sp, 2.05 * sp) + '<path d="M' + r2(gx + 0.1 * sp) + ' ' + r2(gy - 0.8 * sp) + 'L' + r2(gx + 1.25 * sp) + ' ' + r2(gy - 1.75 * sp) + '" stroke="' + INK + '" stroke-width="' + r2(0.09 * sp) + '"/></g>'); if (p2 <= -2) for (let p = -2; p >= p2; p -= 2) body.push(rect(gx - 0.2 * sp, dY(p, y0) - 0.05 * sp, 1.1 * sp, 0.1 * sp, ' fill="' + INK + '"')); if (p2 >= 10) for (let p = 10; p <= p2; p += 2) body.push(rect(gx - 0.2 * sp, dY(p, y0) - 0.05 * sp, 1.1 * sp, 0.1 * sp, ' fill="' + INK + '"')); }); }
          const lb = labelOf(si, q.mi, it.ni); if (lb) body.push(text(lb.text, it.cx, y0 + 6.5 * sp, 1.3 * sp, lb.color, 'middle', ' font-weight="600" direction="rtl"'));
          segFlat.push({ it, sys: sysId, y0, mi: q.mi, tie: !!it.n.tie, xr: 0 });
        });
        q.items.forEach((it) => boxes.push({ si, mi: q.mi, ni: it.ni, x: it.cx, y: it.kind === 'n' ? it.y : y0 + 2 * sp, x0: it.x0, x1: it.x0 + it.slotW, sys: systems.length, rest: it.kind !== 'n' }));
        // beams
        q.groups.forEach((gr) => {
          const its = gr.items;
          const lv = (it) => beamsOf(it.den);
          for (let L = 1; L <= 5; L++) {
            let a = 0;
            while (a < its.length) {
              if (lv(its[a]) < L) { a++; continue; }
              let b = a;
              while (b + 1 < its.length && lv(its[b + 1]) >= L) b++;
              let x1 = its[a].sx - 0.06 * sp, x2 = its[b].sx + 0.06 * sp;
              if (a === b) { if (a === 0) x2 = x1 + 1.2 * sp; else x1 = x2 - 1.2 * sp; }
              const yy = gr.up ? gr.tip + (L - 1) * 0.75 * sp : gr.tip - (L - 1) * 0.75 * sp - 0.5 * sp;
              body.push(rect(x1, yy, x2 - x1, 0.5 * sp, ' fill="' + INK + '"'));
              a = b + 1;
            }
          }
          if (gr.tup) {
            const mx2 = (its[0].sx + its[its.length - 1].sx) / 2;
            body.push(text(figure(gr.tup), mx2, gr.up ? gr.tip - 0.5 * sp : gr.tip + 1.5 * sp, 1.35 * sp, INK, 'middle', ' font-style="italic" font-weight="700"'));
          }
        });
        // a triplet that is not one beam still needs its figure
        const tl = new Map<number, any[]>(); q.items.forEach((it) => { if (it.tup) tl.set(it.tup.id, [...(tl.get(it.tup.id) || []), it]); });
        tl.forEach((a) => { if (a.length > 1 && a.every((it) => it.grp && it.grp === a[0].grp)) return; const yy = Math.min(y0 - 1.1 * sp, ...a.filter((it) => it.kind === 'n').map((it) => (it.up && it.den >= 2 ? it.tip : it.yT) - 0.9 * sp)), x1 = a[0].hx ?? a[0].cx, x2 = a[a.length - 1].cx + 0.7 * sp, c = (x1 + x2) / 2, f = figure(a[0].tup), h = 0.55 * sp * f.length + 0.35 * sp, by = yy - 0.45 * sp, th = r2(0.12 * sp); body.push(text(f, c, yy, 1.35 * sp, INK, 'middle', ' font-style="italic" font-weight="700"')); if (x2 - x1 > 2 * h + sp) body.push('<path class="tb" d="M' + r2(x1) + ' ' + r2(by + 0.6 * sp) + 'V' + r2(by) + 'H' + r2(c - h) + 'M' + r2(c + h) + ' ' + r2(by) + 'H' + r2(x2) + 'V' + r2(by + 0.6 * sp) + '" fill="none" stroke="' + INK + '" stroke-width="' + th + '"/>'); });
        if (q.run > 1 && q.inRun === q.run - 1) { const from = sys[qi - q.inRun]; if (from && from.run === q.run && !from.inRun) { const x1 = from.items[0].x0 + 0.4 * sp, x2 = q.items[q.items.length - 1].x0 + q.items[q.items.length - 1].slotW - 0.4 * sp; body.push('<g class="multi" fill="' + INK + '">' + rect(x1, y0 + 1.6 * sp, x2 - x1, 0.8 * sp) + rect(x1, y0 + sp, 0.14 * sp, 2 * sp) + rect(x2 - 0.14 * sp, y0 + sp, 0.14 * sp, 2 * sp) + drawDigits(q.run, (x1 + x2) / 2, y0 - 1.3 * sp) + '</g>'); } }
        // bar line at the end
        const bx = xEnd;
        const thin = (xx) => rect(xx - 0.07 * sp, y0, 0.14 * sp, 4 * sp, ' fill="' + INK + '"');
        const thick = (xx) => rect(xx - 0.25 * sp, y0, 0.5 * sp, 4 * sp, ' fill="' + INK + '"');
        const dots = (xx) => '<circle cx="' + r2(xx) + '" cy="' + r2(y0 + 1.5 * sp) + '" r="' + r2(0.2 * sp) + '" fill="' + INK + '"/><circle cx="' + r2(xx) + '" cy="' + r2(y0 + 2.5 * sp) + '" r="' + r2(0.2 * sp) + '" fill="' + INK + '"/>';
        if (m.re) body.push(dots(bx - 1.55 * sp) + thin(bx - 0.9 * sp) + thick(bx - 0.25 * sp));
        else if (m.fin) body.push(thin(bx - 0.9 * sp) + thick(bx - 0.25 * sp));
        else if (m.dbl) body.push(thin(bx - 0.5 * sp) + thin(bx - 0.07 * sp));
        else if (!(q.run > 1 && q.inRun < q.run - 1)) body.push(thin(bx - 0.07 * sp));
        x = xEnd;
      });
      // staff lines, left edge, prefix
      const xEndSys = x; sysBox.x1 = x; systems.push(sysBox);
      for (let i = 0; i < 5; i++) g.push(rect(0, y0 + i * sp - 0.065 * sp, xEndSys, 0.13 * sp, ' fill="' + STAFF + '"'));
      g.push(rect(0.1 * sp, y0, 0.14 * sp, 4 * sp, ' fill="' + INK + '"'));
      g.push(drawPrefix(y0, first, keyHere));
      out.push('<g class="sys">' + g.join('') + body.join('') + '</g>');
      segFlat.forEach((q) => { if (q.sysEnd === undefined && q.sys === sysId) { q.sysEnd = xEndSys; q.prefixEnd = sysStartX; } });
      Y += 11.8 * sp + over8 + under8;
      idx += n; first = false;
    }
    // ties across the segment
    const tieSvg: string[] = [];
    for (let i = 0; i < segFlat.length; i++) {
      const a = segFlat[i];
      if (!a.tie) continue;
      const b = segFlat[i + 1];
      const au = a.it.up;
      const sgn = a.it.den >= 2 ? (au ? 1 : -1) : 1; // tie below when the stem is up
      const ay = a.it.y + sgn * 0.55 * sp;
      const arc = (x1, x2, ym, y1, y2) => {
        const mx = (x1 + x2) / 2, d = sgn * Math.min(1.0 * sp, 0.25 * (x2 - x1) + 0.35 * sp);
        return '<path d="M' + r2(x1) + ' ' + r2(y1) + 'Q' + r2(mx) + ' ' + r2(ym + d) + ' ' + r2(x2) + ' ' + r2(y2) + 'Q' + r2(mx) + ' ' + r2(ym + d - sgn * 0.34 * sp) + ' ' + r2(x1) + ' ' + r2(y1) + 'Z" fill="' + INK + '"/>';
      };
      const x1 = a.it.hx + a.it.hw + 0.12 * sp;
      if (b && b.sys === a.sys) tieSvg.push(arc(x1, b.it.hx - 0.12 * sp, ay, ay, ay));
      else {
        tieSvg.push(arc(x1, a.sysEnd - 0.2 * sp, ay, ay, ay));
        if (b) tieSvg.push(arc(b.prefixEnd + 0.1 * sp, b.it.hx - 0.12 * sp, b.it.y + sgn * 0.55 * sp, b.it.y + sgn * 0.55 * sp, b.it.y + sgn * 0.55 * sp));
      }
    }
    for (let i = 0; i < segFlat.length; i++) { const a = segFlat[i], o = a.it.n.slur; if (!o || o === 'z') continue; let j = i + 1; while (j < segFlat.length && !/z/.test(segFlat[j].it.n.slur || '') && j - i < 40) j++; if (j >= segFlat.length || j - i >= 40) continue; const b = segFlat[j], run = segFlat.slice(i, j + 1), over = run.filter((q) => q.it.up).length * 2 < run.length ? -1 : 1; // below when most stems go up
      const part = (l: any[], x1: number, x2: number) => { const base = over > 0 ? Math.max(...l.map((q) => q.it.y)) + 1.1 * sp : Math.min(...l.map((q) => q.it.y)) - 1.1 * sp, y1 = l[0].it.y + over * 0.95 * sp, y2 = l[l.length - 1].it.y + over * 0.95 * sp, h = over * Math.min(1.7 * sp, 0.5 * sp + 0.09 * (x2 - x1)), cy = (over > 0 ? Math.max(base, (y1 + y2) / 2) : Math.min(base, (y1 + y2) / 2)) + h; if (over > 0) l.forEach((q) => { q.it.arc = 0.25 * (y1 + y2) + 0.5 * cy + 0.1 * sp; }); tieSvg.push('<path d="M' + r2(x1) + ' ' + r2(y1) + 'Q' + r2((x1 + x2) / 2) + ' ' + r2(cy) + ' ' + r2(x2) + ' ' + r2(y2) + 'Q' + r2((x1 + x2) / 2) + ' ' + r2(cy - over * 0.36 * sp) + ' ' + r2(x1) + ' ' + r2(y1) + 'Z" fill="' + INK + '"/>'); };
      if (a.sys === b.sys) part(run, a.it.cx, b.it.cx); else { const f = run.filter((q) => q.sys === a.sys), l = run.filter((q) => q.sys === b.sys); part(f, a.it.cx, a.sysEnd - 0.2 * sp); part(l, b.prefixEnd + 0.1 * sp, b.it.cx); } }
    // octave lines, a piece on every line of the page; slides from one head to the next
    for (let i = 0; i < segFlat.length; i++) { const o = segFlat[i].it.n.ott; if (!o || (i && segFlat[i - 1].it.n.ott === o)) continue; let j = i; while (j + 1 < segFlat.length && segFlat[j + 1].it.n.ott === o) j++; const run = segFlat.slice(i, j + 1); for (const s of new Set(run.map((q) => q.sys))) { const l = run.filter((q) => q.sys === s), end = l[l.length - 1] === run[run.length - 1], up = o > 0, y = up ? Math.min(l[0].y0 - 2.4 * sp, ...l.map((q) => Math.min(q.it.yT, q.it.den >= 2 ? q.it.tip : 1e9) - 1.6 * sp)) : Math.max(l[0].y0 + 6.2 * sp, ...l.map((q) => Math.max(q.it.yB, q.it.den >= 2 ? q.it.tip : -1e9) + 1.9 * sp)), x1 = l[0].it.hx - 0.2 * sp, x2 = l[l.length - 1].it.hx + l[l.length - 1].it.hw + 0.4 * sp, w = (Math.abs(o) > 1 ? 2.9 : 2.2) * sp, name = (Math.abs(o) > 1 ? '15' : '8') + (up ? (Math.abs(o) > 1 ? 'ma' : 'va') : Math.abs(o) > 1 ? 'mb' : 'vb'); tieSvg.push('<g class="ott">' + text(name, x1, y + 0.45 * sp, 1.4 * sp, INK, 'start', ' font-style="italic" font-weight="600"') + (x2 > x1 + w ? '<path d="M' + r2(x1 + w) + ' ' + r2(y) + 'H' + r2(x2) + '" fill="none" stroke="' + INK + '" stroke-width="' + r2(0.13 * sp) + '" stroke-dasharray="' + r2(0.7 * sp) + ' ' + r2(0.45 * sp) + '"/>' : '') + (end && x2 > x1 + w ? '<path d="M' + r2(x2) + ' ' + r2(y - 0.06 * sp) + 'v' + r2((up ? 0.9 : -0.9) * sp) + '" stroke="' + INK + '" stroke-width="' + r2(0.13 * sp) + '"/>' : '') + '</g>'); } i = j; }
    for (let i = 0; i < segFlat.length; i++) { const a = segFlat[i], b = segFlat[i + 1]; if (!a.it.n.slide) continue; const x1 = a.it.hx + a.it.hw + 0.25 * sp, same = b && b.sys === a.sys, x2 = same ? b.it.hx - b.it.accW - 0.2 * sp : x1 + 1.8 * sp, y2 = b ? (same ? b.it.y : a.it.y + Math.sign(a.it.p - b.it.p) * 0.9 * sp) : a.it.y, n = Math.hypot(x2 - x1, y2 - a.it.y) || 1; tieSvg.push('<path class="gl" d="M' + r2(x1) + ' ' + r2(a.it.y + ((y2 - a.it.y) * 0.08)) + 'L' + r2(x2) + ' ' + r2(y2 - ((y2 - a.it.y) * 0.08)) + '" stroke="' + INK + '" stroke-width="' + r2(0.16 * sp) + '"/>'); void n; }
    // hairpins, from their first note to their last; one that goes over the end of a line goes on in the next, and opens or closes there as far as it had come
    hairs.forEach(({ k: kind, from, to, short }) => { const i = segFlat.findIndex((q) => q.mi === from[0] && q.it.ni === from[1]), z = segFlat.findIndex((q, j) => j >= i && q.mi === to[0] && q.it.ni === to[1]); if (i < 0) return; const run = segFlat.slice(i, (z < 0 ? i : z) + 1), a = run[0], b = run[run.length - 1], lines = [...new Set(run.map((q) => q.sys))];
      const P = lines.map((s) => { const l = run.filter((q) => q.sys === s), x1 = s === a.sys ? (a.it.half ? a.it.hx + a.it.hw / 2 + a.it.half + 0.5 * sp : a.it.hx) : l[0].prefixEnd + 0.2 * sp, x2 = s !== b.sys ? l[0].sysEnd - 0.3 * sp : short ? b.it.hx - Math.max(0, (b.it.half || 0) - b.it.hw / 2) - 0.45 * sp : b.it.hx + b.it.hw; return { x1, x2: Math.max(x2, x1 + 1.6 * sp), y: Math.max(...l.filter((q) => q !== b || !short || l.length === 1).map((q) => (a.it.half || (short && b.it.half) ? q.it.lo : Math.max(q.it.lo, q.it.arc || 0)))) + 1.3 * sp }; /* clear of a curve under the notes, unless it stands in one row with a sign of loudness */ }), all = P.reduce((s, p) => s + p.x2 - p.x1, 0); let done = 0;
      P.forEach((p) => { const f = done / all, e = (done += p.x2 - p.x1) / all, o = (t: number) => 0.6 * sp * (kind === 'cr' ? t : 1 - t), L = (d: number) => 'M' + r2(p.x1) + ' ' + r2(p.y + d * o(f)) + 'L' + r2(p.x2) + ' ' + r2(p.y + d * o(e)); tieSvg.push('<path class="hp" d="' + L(-1) + L(1) + '" fill="none" stroke="' + INK + '" stroke-width="' + r2(0.13 * sp) + '"/>'); }); });
    out.push(tieSvg.join(''));
    Y += 0.5 * sp;
  });

  const H = Math.ceil(Y + 0.4 * sp);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" class="mz-staff" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H +
    '" direction="ltr" font-family="IBM Plex Sans Arabic, Arial, sans-serif">' + out.join('') + '</svg>';
  return { svg, width: W, height: H, sp, boxes, systems, ...(mark ? { mark } : {}) };
}
