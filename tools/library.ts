/* Builds the library of sheets that comes with the app from the open collection SymbTr (https://github.com/MTG/SymbTr, CC BY-NC-SA 4.0).
     node tools/library.ts <folder of SymbTr> --out=static/library/pieces.json
   Only pieces whose composer died at least seventy years ago, or whose composer nobody knows, are taken; the list of people below says who they are.
   What is done to a piece: the Turkish way of writing (Rast on G, signs in commas) becomes the Arabic one (Rast on C, half-flats), long cycles are written
   in bars of four, and what is played twice is written once between repeat signs. Nothing is added and no note is left out: a piece whose bars, repeats or
   maqam do not come out as they should is not taken, and the reason is told. */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { type Acc, type Measure, type Meter, type Orn, type Piece, type ScoreNote, type Step, TPQ, parse, performance, toText } from '../engine/score.ts';
import { groupTuplets, values } from '../engine/import/build.ts';
import { judgePiece } from '../engine/verdict.ts';
import { degreesOn, maqamInfo, tonicKey } from '../engine/maqam.ts';
import { look } from '../engine/look.ts';
import { type Sheet, type Shelf, instruments, rankOf } from '../engine/library.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { ALSO, FORMS, MAKAMS, PEOPLE, PICK, USULS } from './library-names.ts';

const L7 = 'CDEFGAB', WIDTH = [9, 9, 4, 9, 9, 9, 4]; // commas from a letter to the next one above it
interface Tone { i: number; a: number; dur: number; rest: boolean; orn?: Orn; slide?: boolean; grace: { i: number; a: number }[]; ms: number; say: string }
interface Raw { tones: Tone[]; /** where another cycle begins: the place in ticks, its length and its beat */ usul: { at: number; n: number; d: number; ar: string; id: string }[]; total: number; why: string }

/** One file of the collection as tones in ticks. A letter goes a fifth down: G becomes C. */
function read(file: string): Raw {
  const R = readFileSync(file, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t')), tones: Tone[] = [], usul: Raw['usul'] = []; let t = 0, grace: Tone['grace'] = [], why = '', base = 0, from = 0, len = 0;
  for (const r of R) {
    const code = +r[1], pay = +r[6], payda = +r[7];
    if (code === 51) { if (!payda) { why ||= 'a cycle without a length'; continue; } if (usul.length && Math.abs((t - from) % len) > 0.5 && Math.abs(((t - from) % len) - len) > 0.5) why ||= 'the cycle changes within a bar'; if (len) base += (t - from) / len; from = t; len = (192 * pay) / payda; usul.push({ at: t, n: pay, d: payda, ar: r[11] || '', id: '' }); continue; }
    if (code > 50 || code === 35 || code === 14 || code === 21) { if (code === 35) why ||= 'a sign for the bar before'; continue; }
    const m = /^([A-G])(\d)(?:([b#])(\d+))?$/.exec(r[3]), rest = r[3] === 'Es' || r[3] === ''; if (!m && !rest) { why ||= 'an unknown note ' + r[3]; continue; }
    const i = m ? L7.indexOf(m[1]) + 7 * +m[2] - 4 : 0, a = m ? (m[3] ? (m[3] === '#' ? 1 : -1) * +m[4] : 0) - (m[1] === 'F' ? 5 : 0) : 0; // F a fifth down is B flat
    if (code === 8 || !pay) { if (m && code === 8) grace.push({ i, a }); continue; }
    const dur = (192 * pay) / payda, orn = ({ 12: 'tr', 23: 'mo', 24: 'im', 28: 'tu', 7: 'tm' } as Record<number, Orn>)[code]; if (!len) { why ||= 'no cycle is named'; len = 192; }
    tones.push({ i, a, dur, rest, ...(orn && !rest ? { orn } : {}), ...(code === 4 && !rest ? { slide: true } : {}), grace, ms: +r[8], say: (r[11] || '').trim() }); grace = []; t += dur;
    const off = +r[12]; if (r[12] && Math.abs(base + (t - from) / len - off) > 0.02) why ||= `the lengths do not agree with the places at ${off}`;
  }
  return { tones, usul, total: t, why };
}
const flat = (a: number) => a <= -4, near = (T: Tone[], k: number, i: number): number | null => { for (let d = 1; d <= 9; d++) for (const j of [k - d, k + d]) if (T[j] && !T[j].rest && T[j].i === i) return T[j].a; return null; };
/** The Arabic sign of a tone. A comma under a letter is a half-flat, unless it stands over a flat one: that is the wide step of hijaz, whose upper note is natural in Arabic writing.
    Four commas over a letter are a sharp, unless they make a step of three quarters with the letter below: that is the third of a rast. Null: a sign that Arabic writing has not.
    One written sign of the Turkish staff is two things: F with four commas is the leading note half a tone under Rast, B natural in Arabic, and the seventh of the maqam Rast, B half-flat. The maqam tells which. */
export interface Where { /** the maqam, its first jins, and whether the piece writes sharps of five commas too */ id: string; root: string; five: boolean }
export function arabic(T: Tone[], k: number, w: Where, g?: { i: number; a: number }): Acc | null {
  const { i, a } = g || T[k], under = near(T, k, i - 1), step = under === null ? null : WIDTH[(((i - 1) % 7) + 7) % 7] + a - under, lead = ((i % 7) + 7) % 7 === 6 && a === -1;
  if (a === 0 || a === 1) return 0; if (a >= -3 && a < 0) { if (under !== null && flat(under) && step! >= 11) return 0; if (lead) { if (['nahawand', 'nawaathar', 'hijazkar', 'kurdc', 'shawqafza', 'ajam'].includes(w.id)) return 0; if (w.id === 'nikriz' || w.id === 'suznak') return i < 28 || under !== 0 ? 0 : -1; if (w.id === 'mahur') return w.five ? -1 : 0; } return -1; } if (a === -4 || a === -5) return -2; if (a === -6) return -2; if (a === -9 || a === -10) return -4;
  if (a === 4) return under === 0 && step === 8 && ['rast', 'bayati', 'sikah', 'saba', 'hijaz'].includes(w.root) ? 1 : 2; if (a === 5) return 2; if (a === 2 || a === 3) return 1; return null;
}
/** The words over the parts. */
const PARTS: [RegExp, (n: string) => string][] = [[/^(\d+)\.\s*HANE/i, (n) => 'الخانة ' + (['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة'][+n] || n)], [/^(SON|SER)\s*HANE/i, () => 'الخانة الأخيرة'], [/^(TESL[İI]M|M[ÜU]L[ÂA]Z[İI]ME)/i, () => 'التسليم'], [/^ARANA[ĞG]ME/i, () => 'اللازمة'], [/^NAKARAT/i, () => 'المذهب'], [/^MEYAN/i, () => 'الميان'], [/^ZEM[İI]N/i, () => 'المطلع'], [/^G[İI]R[İI][ŞS]/i, () => 'المقدمة']];
const partOf = (s: string): string => { for (const [re, f] of PARTS) { const m = re.exec(s); if (m) return f(m[1] || ''); } return ''; };

/** Bars of the score model. A cycle longer than nine beats of its kind is written in bars of four quarters. */
function bars(raw: Raw, T: Tone[], w: Where): { ms: Measure[]; why: string } {
  const out: Measure[] = []; let why = '', k = 0, left = 0, first = true; const E = T.map((x, j) => ({ x, acc: x.rest ? (0 as Acc) : arabic(T, j, w), grace: x.grace.map((g) => ({ ...g, acc: arabic(T, j, w, g) })) }));
  if (E.some((e) => e.acc === null || e.grace.some((g) => g.acc === null))) return { ms: [], why: 'a sign that Arabic writing has not' };
  for (let u = 0; u < raw.usul.length; u++) {
    const { at, n, d } = raw.usul[u], end = u + 1 < raw.usul.length ? raw.usul[u + 1].at : raw.total, cycle = (192 * n) / d; if (end <= at) continue;
    let m: Meter = [n, d]; if (d === 4 && n > 9) { if (n % 4) return { ms: [], why: `a cycle of ${n}/${d}` }; m = [4, 4]; } else if (d === 8 && n >= 16) { if (n % 8) return { ms: [], why: `a cycle of ${n}/${d}` }; m = [4, 4]; } else if (n === 8 && d === 8) m = [4, 4]; else if (n === 8 && d === 4) m = [4, 4];
    const len = (192 * m[0]) / m[1]; for (let t = at; t < end - 0.5; t += len) {
      const bar: Measure = { notes: [], ticks: 0, rs: false, re: false, fin: false, dbl: false, annot: [], warn: null, meter: m, ...(out.length && String(out[out.length - 1].meter) !== String(m) ? { meterChange: true } : {}) }; let pos = 0;
      while (pos < len - 0.01) {
        if (k >= E.length) { bar.notes.push(...write({ rest: true } as Tone, 0, [], len - pos, false, true)); pos = len; break; }
        const { x, acc, grace } = E[k], whole = left || x.dur, take = Math.min(whole, len - pos), over = whole - take > 0.01, begins = !left; if (begins && x.say) { const w = partOf(x.say); if (w && pos < 0.01 && !bar.annot.includes(w)) bar.annot.push(w); }
        const N = write(x, acc!, begins ? grace.map((g) => ({ i: g.i, acc: g.acc! })) : [], take, over, begins); if (!N.length) return { ms: [], why: `a length of ${Math.round(take * 100) / 100} ticks` }; bar.notes.push(...N); pos += take; if (over) left = whole - take; else { left = 0; k++; }
      }
      groupTuplets(bar.notes as any); bar.ticks = bar.notes.reduce((s, q) => s + q.ticks, 0); if (Math.abs(bar.ticks - len) > 0.6) why ||= `bar ${out.length + 1} has ${Math.round(bar.ticks)} of ${len} ticks`; out.push(bar); first = false;
    }
    void cycle;
  }
  while (out.length > 1 && out[out.length - 1].notes.every((q) => q.kind === 'r')) out.pop(); if (out.length) out[out.length - 1].fin = true; void first; return { ms: out, why };
}
function write(x: Tone, acc: Acc, grace: { i: number; acc: Acc }[], ticks: number, tie: boolean, begins: boolean): ScoreNote[] {
  const step = (i: number) => L7[((i % 7) + 7) % 7] as Step, oct = (i: number) => Math.floor(i / 7), trip = Math.abs(ticks - Math.round(ticks / 1.5) * 1.5) > 0.01, V = trip ? [] : values(Math.round(ticks * 2) / 2);
  const three: Record<string, [number, number]> = { 64: [2, 0], 32: [4, 0], 16: [8, 0], 8: [16, 0], 4: [32, 0], 48: [4, 1], 24: [8, 1], 12: [16, 1] }, t3 = Math.round(ticks * 1000) / 1000, as3 = three[String(t3)] && ![48, 24, 12].includes(t3) ? three[String(t3)] : null;
  const L: { ticks: number; den: number; dots: number; tr?: [number, number] }[] = as3 ? [{ ticks: t3, den: as3[0], dots: 0, tr: [3, 2] }] : V.some((v) => v.trip) || !V.length || Math.abs(V.reduce((s, v) => s + v.ticks, 0) - ticks) > 0.01 ? [] : V;
  return L.map((v, j) => ({ kind: x.rest ? 'r' : 'n', ...(x.rest ? {} : { step: step(x.i), oct: oct(x.i) }), acc, ticks: v.ticks, den: v.den, dots: v.dots, tie: !x.rest && (j < L.length - 1 || tie), pick: null, tup: null, ...(v.tr ? { tr: v.tr } : {}), ...(begins && !j && x.orn && (x.orn !== 'tm' || !tie) ? { orn: x.orn } : {}), ...(x.slide && j === L.length - 1 && !tie ? { slide: true } : {}), ...(begins && !j && grace.length ? { grace: grace.slice(-3).map((g) => ({ step: step(g.i), oct: oct(g.i), acc: g.acc })) } : {}) }) as unknown as ScoreNote);
}

/* ---------- what is played twice is written once ---------- */
const same = (a: Measure, b: Measure) => sig(a) === sig(b), SIG = new WeakMap<Measure, string>();
const sig = (m: Measure): string => { let s = SIG.get(m); if (s === undefined) { s = m.meter.join('/') + ' ' + m.notes.map((n) => [n.kind, n.step, n.oct, n.acc, n.ticks, n.tie ? 1 : 0, n.orn || '', (n.grace || []).map((g) => g.step + String(g.acc) + g.oct).join('')].join(',')).join(' '); SIG.set(m, s); } return s; };
/** Two equal stretches that follow each other become one between repeat signs; where only the last bar or two differ, they get a first and a second ending. */
function fold(ms: Measure[]): Measure[] {
  const out: Measure[] = [], n = ms.length, clean = (m: Measure): Measure => ({ ...m, annot: m.annot.slice() }); let i = 0;
  while (i < n) {
    let best = 0, tail = 0; const lim = Math.min(48, Math.floor((n - i) / 2)); for (let L = lim; L >= 1 && !best; L--) { let k = 0; while (k < L && same(ms[i + k], ms[i + L + k])) k++; if (k === L && (L > 1 || !ms[i].notes.every((x) => x.kind === 'r'))) { best = L; tail = 0; } else if (L >= 4 && (k === L - 1 || k === L - 2)) { best = L; tail = L - k; } }
    if (best && best > 1) { // a part starts where the notes say; a stretch that crosses the name of another part is left as it is written
      const crosses = ms.slice(i + 1, i + best).some((m) => m.annot.length); if (crosses) { best = 0; }
    }
    if (best < 2 && !(best === 1)) { out.push(clean(ms[i])); i++; continue; } if (best === 1) { out.push(clean(ms[i])); i++; continue; }
    const A = ms.slice(i, i + best).map(clean); A[0].rs = true; if (!tail) { A[best - 1].re = true; A[best - 1].fin = false; out.push(...A); } else { const B = ms.slice(i + 2 * best - tail, i + 2 * best).map(clean); A[best - tail].annot.push('1.'); A[best - 1].re = true; A[best - 1].fin = false; B[0].annot = B[0].annot.filter((w) => !A[0].annot.includes(w)); B[0].annot.push('2.'); if (tail === 1 || !B[tail - 1].fin) B[tail - 1].dbl = !B[tail - 1].fin; out.push(...A, ...B); }
    i += 2 * best;
  }
  out.forEach((m, k) => { if (out[k + 1]?.rs) m.dbl = false; }); const last = out[out.length - 1]; if (!last.re) last.fin = true; return out;
}
/** A part that comes back whole after every khana is written once, with the sign of return. */
function refrain(ms: Measure[]): Measure[] | null {
  const at = ms.flatMap((m, i) => (m.annot.includes('التسليم') ? [i] : [])); if (at.length < 2) return null; const a = at[0]; let L = 0; const next = ms.findIndex((m, i) => i > a && m.annot.some((w) => w.startsWith('الخانة'))); if (next < 0) return null; L = next - a; const block = ms.slice(a, next), key = block.map((m) => sig(m) + m.rs + m.re).join('|');
  for (const b of at.slice(1)) if (ms.slice(b, b + L).map((m) => sig(m) + m.rs + m.re).join('|') !== key) return null;
  const out: Measure[] = []; ms.forEach((m, i) => { const b = at.slice(1).find((x) => i >= x && i < x + L); if (b !== undefined) return; const c = { ...m, annot: m.annot.slice() }; if (i === a) c.annot.push('Segno'); const open = !!ms[i + 1]?.rs || (at.slice(1).includes(i + 1) && !!ms[i + 1 + L]?.rs); if (i === next - 1 && !c.re && !open) c.dbl = true; if (at.slice(1).includes(i + 1)) { c.annot.push('D.S.'); if (!c.re && !open) c.dbl = true; } out.push(c); }); out.forEach((m, i) => { if (out[i + 1]?.rs) m.dbl = false; }); const last = out[out.length - 1]; if (!last.re) { last.fin = true; last.dbl = false; } return out;
}
const played = (p: Piece): string => performance(p, { mode: 'full', strict: true } as any).events.map((e) => Math.round(e.tick * 10) / 10 + ':' + Math.round(e.cents) + ':' + Math.round(e.dur * 10) / 10).join(' ');

const [, , dir, ...opt] = process.argv, all = opt.includes('--all'); if (!dir || !existsSync(join(dir, 'txt'))) { console.error('node tools/library.ts <folder of SymbTr>'); process.exit(1); }
/** Pieces whose refrain closes on another degree than the piece rests on, though all seven letters carry the signs of the maqam that the name says. */
const SURE = ['sehnaz--longa--sofyan----santuri_ethem_efendi'];
const courses = coursesOf(TUNINGS[0]), items: (Sheet & { heard: string; agree: number })[] = [], left: string[] = [], files = readdirSync(join(dir, 'txt')).filter((f) => f.endsWith('.txt')).sort(), only = opt.find((o) => o.startsWith('--one='))?.slice(6);
for (const f of files) {
  const id = f.slice(0, -4), [makam, form, usul, name, by] = id.split('--'), who = PEOPLE[by], F = FORMS[form], M = MAKAMS[makam]; if (only && !id.includes(only)) continue; if (!F || !who || !M || (all ? !F.song : !PICK(id, form, by, name))) continue; const skip = (why: string) => { left.push(id + ': ' + why); };
  const raw = read(join(dir, 'txt', f)); if (raw.why) { skip(raw.why); continue; } if (!raw.tones.some((t) => !t.rest)) continue; const B = bars(raw, raw.tones, { id: M.id, root: maqamInfo(M.id)!.up[0][0], five: raw.tones.some((t) => !t.rest && (t.a === 5 || (((t.i % 7) + 7) % 7 === 6 && t.a === 0))) }); if (B.why || !B.ms.length) { skip(B.why || 'empty'); continue; }
  const head = existsSync(join(dir, 'mu2', id + '.mu2')) ? readFileSync(join(dir, 'mu2', id + '.mu2'), 'utf8').split(/\r?\n/).map((l) => l.split('\t')) : [], say = (c: string) => (head.find((r) => r[0] === c)?.[7] || '').trim();
  // the key signature: for each letter the sign it carries for the longest time
  const W: Record<string, Record<string, number>> = {}; B.ms.forEach((m) => m.notes.forEach((n) => { if (n.kind === 'n') { (W[n.step!] ||= {})[String(n.acc || 0)] = (W[n.step!][String(n.acc || 0)] || 0) + n.ticks; } })); const key: Record<string, Acc> = {}; for (const s of Object.keys(W)) { const [a] = Object.entries(W[s]).sort((x, y) => y[1] - x[1])[0]; if (+a) key[s] = +a as Acc; }
  // the tempo: how long the first plain notes last
  const speeds = raw.tones.filter((t) => t.ms > 60).slice(0, 12).map((t) => (60000 * t.dur) / (TPQ * t.ms)), bpm = Math.max(30, Math.min(240, Math.round(speeds.sort((a, b) => a - b)[speeds.length >> 1] || 80)));
  const nm = say('60').replace(/\s+/g, ' ') || '', U = USULS[usul], title = F.song ? nm || name.replace(/_/g, ' ') : F.ar + ' ' + M.ar, base = { title, maqam: maqamInfo(M.id)?.ar || M.ar, composer: who.ar, meter: B.ms[0].meter, key, bpm };
  const plain = parse(toText({ ...base, measures: B.ms })), want = played(plain.piece); if (plain.errors.length || plain.piece.measures.some((m) => m.warn)) { skip('the text is not read back: ' + (plain.errors[0] || 'a bar of another length')); continue; }
  let best = plain.piece, text = toText({ ...base, measures: B.ms }); const folded = fold(B.ms); for (const ms of [folded, refrain(folded)]) { if (!ms) continue; const t = toText({ ...base, measures: ms }), r = parse(t); if (!r.errors.length && !r.piece.measures.some((m) => m.warn) && played(r.piece) === want && r.piece.measures.length < best.measures.length) { best = r.piece; text = t; } }
  // the maqam: what the notes say has to be what the name says
  const v = judgePiece(parse(text.replace(/^maqam:.*$/m, '')).piece), info = maqamInfo(M.id)!, root = (q: string) => maqamInfo(q)?.up[0][0] || '', on = v ? tonicKey(v.tonic) : ''; const E = performance(best).events, lastN = E[E.length - 1], home = { step: M.on[0] as Step, acc: ({ b: -2, k: -1 } as Record<string, Acc>)[M.on[1]] ?? (0 as Acc), oct: 4 }, letters = (d: 'up' | 'down') => degreesOn(info, d, home).slice(0, 7).filter((q) => (key[q.step] || 0) === q.acc).length, close = tonicKey(lastN as any) === M.on, agree = Math.max(letters('up'), letters('down'));
  if (!SURE.includes(id) && (!v || on !== M.on || (root(v.id) !== root(M.id) && !(M.roots || []).includes(root(v.id)))) && !(close && agree >= 6)) { skip(`the notes say ${v ? v.ar + ' on ' + on : 'nothing'}, the name says ${info.ar} on ${M.on}; it ends on ${tonicKey(lastN as any)}, ${agree} letters agree, key ${JSON.stringify(key)}`); continue; }
  const lk = look(best, { courses, key: id }), inst = instruments(best); if (!inst.includes('oud')) { skip('it leaves the oud'); continue; }
  items.push({ id, title, ...(nm && (F.song || name) ? { tr: nm } : {}), ...(ALSO[id] ? { also: ALSO[id] } : {}), form, maq: M.id, mak: M.ar, on: M.on, usul: U || usul, by, bpm, level: lk.level, points: lk.points, bars: best.measures.length, secs: lk.secs, inst, text, heard: v ? v.id + (on === M.on ? '' : ' on ' + on) : '', agree });
}
console.log(items.length + ' pieces taken, ' + left.length + ' left out'); const why: Record<string, number> = {}; left.forEach((l) => { const w = l.slice(l.indexOf(': ') + 2).replace(/\d+(\.\d+)?/g, 'N').replace(/the notes say .*/, 'the maqam is another'); why[w] = (why[w] || 0) + 1; }); console.log(why);
const c: Record<string, number> = {}; items.forEach((x) => { const k = 'rank ' + rankOf(x.level); c[k] = (c[k] || 0) + 1; }); console.log(c);
if (opt.includes('--left')) left.forEach((l) => console.log(l)); if (opt.includes('--list')) items.forEach((x) => console.log(x.id, x.points, x.bars, x.bpm, x.heard, x.agree, x.inst.join(',')));
const outAt = opt.find((o) => o.startsWith('--out='))?.slice(6), used = new Set(items.map((x) => x.by)), order = Object.keys(FORMS), shelf: Shelf = {
  v: 1, source: { ar: 'مجموعة SymbTr المفتوحة للموسيقى المقامية التركية، M. Kemal Karaosmanoğlu و Music Technology Group في جامعة Pompeu Fabra', url: 'https://github.com/MTG/SymbTr', licence: 'CC BY-NC-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/', cite: 'M. K. Karaosmanoğlu, A Turkish makam music symbolic database for music information retrieval: SymbTr, ISMIR 2012, pp. 223–228' },
  forms: Object.fromEntries(Object.entries(FORMS).filter(([k]) => items.some((x) => x.form === k)).map(([k, f]) => [k, f.ar])), people: Object.fromEntries(Object.entries(PEOPLE).filter(([k]) => used.has(k)).map(([k, q]) => [k, { ar: q.ar, tr: q.tr, y: q.y }])),
  items: items.map(({ heard, agree, ...x }) => x).sort((a, b) => order.indexOf(a.form) - order.indexOf(b.form) || a.points - b.points),
}; if (outAt) writeFileSync(outAt, JSON.stringify(shelf));
