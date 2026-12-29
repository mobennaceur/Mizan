/* Note shapes on one line: what the click plays, drawn with the same signs as the score. The place of every note is given back, so that light can move over it. */
import { glyphs as G } from './glyphs.ts';
import { CLEFS, type Clef } from './score.ts';
import { type Fig, type ShapeId, SHAPES, beatFigs, figsOf } from './pulse.ts';

const r2 = (v: number) => Math.round(v * 100) / 100;
const sign = (n: string, x: number, y: number, k: number) => '<path d="' + G[n].d + '" transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + k.toFixed(5) + ' -' + k.toFixed(5) + ')"/>';
const bar = (x: number, y: number, w: number, h: number) => '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(w) + '" height="' + r2(h) + '"/>';
const REST: Record<number, string> = { 1: 'restWhole', 2: 'restHalf', 4: 'restQuarter', 8: 'rest8th', 16: 'rest16th', 32: 'rest32nd', 64: 'rest64th', 128: 'rest128th' }, FLAG: Record<number, string> = { 8: 'flag8thUp', 16: 'flag16thUp', 32: 'flag32ndUp', 64: 'flag64thUp', 128: 'flag128thUp' };
export interface Head { at: number; x: number; rest: boolean }
/** Draws figures with their heads on the line y. x says where a moment stands; sp is the size of one staff space. Every note is a group of its own (class n, data-at), beams and brackets are in class b. */
export function drawFigs(groups: Fig[][], o: { sp: number; y: number; x: (at: number) => number; cls?: (f: Fig) => string }): { svg: string; heads: Head[]; top: number } {
  const { sp, y } = o, k = sp / 250, out: string[] = [], heads: Head[] = [], hw = G.noteheadBlack.b[2] * k, stem = 3.3 * sp, tip = y - stem, th = 0.13 * sp;
  for (const g of groups) {
    const beamed = g.filter((f) => !f.rest && f.den >= 8).length > 1, tup = g.some((f) => f.tup), sx = (f: Fig) => o.x(f.at) + hw / 2 - th / 2;
    for (const f of g) {
      const x = o.x(f.at), p: string[] = []; heads.push({ at: f.at, x, rest: !!f.rest });
      if (f.rest) { const n = REST[f.den], b = G[n].b; p.push(sign(n, x - ((b[0] + b[2]) / 2) * k, y - 1.35 * sp, k)); }
      else {
        const n = f.den === 1 ? 'noteheadWhole' : f.den === 2 ? 'noteheadHalf' : 'noteheadBlack', w = G[n].b[2] * k; p.push(sign(n, x - w / 2, y, k)); if (f.den > 1) p.push(bar(sx(f) - th / 2, tip, th, stem - 0.17 * sp)); if (!beamed && FLAG[f.den]) p.push(sign(FLAG[f.den], sx(f) - th / 2, tip, k)); for (let z = 0; z < (f.dots || 0); z++) p.push(sign('dot', x + w / 2 + (0.42 + 0.55 * z) * sp, y - 0.5 * sp, k));
      }
      out.push('<g class="n ' + (f.rest ? 'r ' : '') + (o.cls ? o.cls(f) : '') + '" data-at="' + r2(f.at) + '">' + p.join('') + '</g>');
    }
    const L = g.filter((f) => !f.rest), b: string[] = [];
    if (beamed) for (let lv = 1; lv <= 5; lv++) { const yy = tip + (lv - 1) * 0.76 * sp; let i = 0; while (i < L.length) { if (L[i].den < 4 * 2 ** lv) { i++; continue; } let j = i; while (j + 1 < L.length && L[j + 1].den >= 4 * 2 ** lv) j++; let a = sx(L[i]) - th / 2, z = sx(L[j]) + th / 2; if (i === j) { const half = 1.05 * sp; if (i === 0) z = a + half; else a = z - half; } b.push(bar(a, yy, z - a, 0.48 * sp)); i = j + 1; } }
    if (tup) { const a = o.x(g[0].at) - hw / 2, z = o.x(g[g.length - 1].at) + hw / 2, m = (a + z) / 2, yy = tip - 0.95 * sp, gap = 0.85 * sp; b.push(bar(a, yy, th, 0.6 * sp), bar(a, yy, Math.max(0, m - gap - a), th), bar(m + gap, yy, Math.max(0, z - m - gap), th), bar(z - th, yy, th, 0.6 * sp), '<text x="' + r2(m) + '" y="' + r2(yy + 0.48 * sp) + '" font-size="' + r2(1.45 * sp) + '" font-weight="700" font-style="italic" text-anchor="middle">3</text>'); }
    if (b.length) out.push('<g class="b">' + b.join('') + '</g>');
  }
  return { svg: out.join(''), heads, top: tip - (groups.some((g) => g.some((f) => f.tup)) ? 1.3 * sp : 0) };
}
/** One shape as a small picture: a beat of it, or its one long note. beat is the length of the beat it stands in. */
export function shapePic(id: ShapeId, beat = 48, sp = 6): { svg: string; w: number; h: number } { return figPic(SHAPES[id].kind === 'long' ? figsOf(SHAPES[id].fig) : beatFigs(id, beat), sp); }
export function figPic(F: Fig[], sp = 6): { svg: string; w: number; h: number } {
  const many = F.length > 6, step = (f: Fig) => (many ? 1.42 : f.den >= 16 ? 1.75 : 2.15) * sp + (f.dots ? 0.7 * sp : 0), xs = new Map<number, number>(); let x = (F[0].den === 1 ? 1.1 : 0.9) * sp; F.forEach((f) => { xs.set(f.at, x); x += step(f); });
  const last = F[F.length - 1], flag = !last.rest && last.den >= 8 && F.filter((f) => !f.rest && f.den >= 8).length < 2, w = xs.get(last.at)! + (last.den === 1 ? 1.1 : 0.85) * sp + (last.dots ? (0.25 + 0.55 * last.dots) * sp : 0) + (flag ? 1.15 * sp : 0), tup = F.some((f) => f.tup), h = (tup ? 5.6 : 4.4) * sp, d = drawFigs([F], { sp, y: h - 0.7 * sp, x: (at) => xs.get(at)! });
  return { svg: '<svg viewBox="0 0 ' + r2(w) + ' ' + r2(h) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="currentColor" direction="ltr" aria-hidden="true">' + d.svg + '</svg>', w, h };
}
/** The digits of a time signature, one over the other, centred on x between the lines top and bottom. */
export function meterPic(m: [number, number], x: number, y: number, sp: number): { svg: string; w: number } { const k = sp / 250, W = (v: number) => [...String(v)].reduce((s, c) => s + G['tsig' + c].b[2] * k, 0), put = (v: number, yy: number) => { let a = x - W(v) / 2; return [...String(v)].map((c) => { const s = sign('tsig' + c, a, yy, k); a += G['tsig' + c].b[2] * k; return s; }).join(''); }; return { svg: '<g class="m">' + put(m[0], y - sp) + put(m[1], y + sp) + '</g>', w: Math.max(W(m[0]), W(m[1])) }; }
/** One note on a small staff: its height is seen, not only its name. */
export function tonePic(step: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B', oct: number, sp = 5, clef: Clef = 'G'): { svg: string; w: number; h: number } {
  const k = sp / 250, pos = 'CDEFGAB'.indexOf(step) + 7 * oct - CLEFS[clef], w = 7.2 * sp, over = Math.max(0, (pos - 8) / 2), under = Math.max(0, -pos / 2), top = (Math.max(over, 0) + (pos >= 4 ? 1 : 0.8)) * sp + sp, y = (q: number) => top + 4 * sp - (q * sp) / 2, h = top + 4 * sp + (Math.max(under, 0) + 1.2) * sp, hw = G.noteheadBlack.b[2] * k, x = w / 2 - hw / 2, up = pos < 4, out: string[] = [];
  for (let l = 0; l < 5; l++) out.push('<g class="l">' + bar(0, y(2 * l) - 0.06 * sp, w, 0.12 * sp) + '</g>'); for (let q = -2; q >= pos; q -= 2) out.push(bar(x - 0.45 * sp, y(q) - 0.065 * sp, hw + 0.9 * sp, 0.13 * sp)); for (let q = 10; q <= pos; q += 2) out.push(bar(x - 0.45 * sp, y(q) - 0.065 * sp, hw + 0.9 * sp, 0.13 * sp));
  const stem = Math.min(3.3 * sp, up ? y(pos) - 0.4 * sp : h - y(pos) - 0.3 * sp); out.push(sign('noteheadBlack', x, y(pos), k), up ? bar(x + hw - 0.13 * sp, y(pos) - stem, 0.13 * sp, stem - 0.15 * sp) : bar(x, y(pos) + 0.15 * sp, 0.13 * sp, stem - 0.15 * sp));
  return { svg: '<svg viewBox="0 0 ' + r2(w) + ' ' + r2(h) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="currentColor" direction="ltr" aria-hidden="true">' + out.join('') + '</svg>', w, h };
}
const CLEF_SIGN: Record<Clef, string> = { G: 'gClef', G8: 'gClef8', F: 'fClef', C: 'cClef' };
/** An accidental, a rest, a clef or a meter, alone. */
/** One sign of the music font by itself, cut to its own outline. h: its height. */
export function glyphPic(name: 'segno' | 'coda', h = 16): string { const [a, b, c, d] = G[name].b, k = h / (d - b), w = r2((c - a) * k); return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" fill="currentColor" aria-hidden="true"><path d="' + G[name].d + '" transform="translate(' + r2(-a * k) + ' ' + r2(-b * k) + ') scale(' + k.toFixed(5) + ' -' + k.toFixed(5) + ')"/></svg>'; }
export function signPic(name: 'flat' | 'koron' | 'natural' | 'sori' | 'sharp' | 'doubleFlat' | 'flatAndHalf' | 'sharpAndHalf' | 'doubleSharp' | 'noteheadX' | 'noteheadDiamond' | 'breath' | 'caesura' | { rest: number } | { clef: Clef } | { meter: [number, number] }, sp = 8): { svg: string; w: number; h: number } { if (typeof name === 'object' && 'meter' in name) { const w = meterPic(name.meter, 0, 0, sp).w, h = 4.4 * sp, { svg } = meterPic(name.meter, w / 2, h / 2, sp); return { svg: '<svg viewBox="0 0 ' + r2(w) + ' ' + r2(h) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="currentColor" direction="ltr" aria-hidden="true">' + svg + '</svg>', w, h }; } const n = typeof name === 'string' ? name : 'clef' in name ? CLEF_SIGN[name.clef] : REST[name.rest], b = G[n].b, k = sp / 250, w = (b[2] - b[0]) * k + 2, h = (b[3] - b[1]) * k + 2; return { svg: '<svg viewBox="0 0 ' + r2(w) + ' ' + r2(h) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="currentColor" aria-hidden="true">' + sign(n, 1 - b[0] * k, 1 + b[3] * k, k) + '</svg>', w, h }; }
