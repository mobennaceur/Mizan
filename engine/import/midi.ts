/* Standard MIDI files to the score model: melodic track, tempo and meter maps, quarter tones from pitch bend, rhythmic quantising.
   Also writes small MIDI files, used for export and by the tests. */
import { TPQ, type Acc, type Measure, type Meter, type Performance, type Step, STEP_SEMI, waited } from '../score.ts';
import { type ImportResult, type RawNote, liftIfSounding, makePiece, toMeasures } from './build.ts';
import { judgePiece } from '../verdict.ts';
import { degreesOn, maqamInfo } from '../maqam.ts';

// usual spelling of each quarter-tone class when nothing else is known: flats on si, mi, la, re; sharps on fa, do, sol
const PLAIN: [Step, Acc][] = [['C', 0], ['C', 1], ['C', 2], ['D', -1], ['D', 0], ['E', -3 as Acc], ['E', -2], ['E', -1], ['E', 0], ['F', -1], ['F', 0], ['F', 1], ['F', 2], ['G', -1], ['G', 0], ['G', 1], ['A', -2], ['A', -1], ['A', 0], ['B', -3 as Acc], ['B', -2], ['B', -1], ['B', 0], ['C', -1]];
function nameOf(cents: number, table: Map<number, [Step, Acc]>): { step: Step; acc: Acc; oct: number } {
  const q = Math.round(cents / 50), pc = ((q % 24) + 24) % 24; let [step, acc] = table.get(pc) || PLAIN[pc]; if ((acc as number) === -3) { step = step === 'E' ? 'D' : 'A'; acc = 1; }
  return { step, acc, oct: Math.round((q - STEP_SEMI[step] * 2 - acc) / 24) - 1 };
}

interface MNote { on: number; off: number; key: number; vel: number; ch: number; bend: number }
interface MTrack { name: string; notes: MNote[] }
export interface MidiFile { ppq: number; tracks: MTrack[]; tempos: { tick: number; bpm: number }[]; meters: { tick: number; meter: Meter }[]; keys: { sf: number; mi: number }[] }

export function readMidi(u: Uint8Array): MidiFile {
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength), tag = (o: number) => String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]);
  let base = 0; if (tag(0) === 'RIFF') { for (let i = 0; i < Math.min(200, u.length - 4); i++) if (tag(i) === 'MThd') { base = i; break; } }
  if (tag(base) !== 'MThd') throw new Error('ليس ملف MIDI');
  const n = v.getUint16(base + 10), division = v.getUint16(base + 12);
  if (division & 0x8000) throw new Error('ملف MIDI بتوقيت SMPTE غير مدعوم');
  const f: MidiFile = { ppq: division, tracks: [], tempos: [], meters: [], keys: [] };
  let o = base + 8 + v.getUint32(base + 4);
  for (let t = 0; t < n && o + 8 <= u.length; t++) {
    if (tag(o) !== 'MTrk') { o += 8 + v.getUint32(o + 4); t--; continue; }
    const end = Math.min(u.length, o + 8 + v.getUint32(o + 4)); let p = o + 8, tick = 0, run = 0, name = '';
    const open = new Map<number, MNote>(), byCh = new Map<number, MNote[]>(), bend = new Float64Array(16), range = new Float64Array(16).fill(2), rpn = new Int32Array(16).fill(-1);
    const vlq = () => { let x = 0; for (let i = 0; i < 4 && p < end; i++) { const b = u[p++]; x = (x << 7) | (b & 127); if (!(b & 128)) break; } return x; };
    while (p < end) {
      tick += vlq(); let st = u[p];
      if (st & 0x80) { p++; if (st < 0xf0) run = st; } else st = run;
      if (st === 0xff) {
        const ty = u[p++], len = vlq(), d = u.subarray(p, p + len); p += len;
        if (ty === 0x51 && len === 3) f.tempos.push({ tick, bpm: 60000000 / ((d[0] << 16) | (d[1] << 8) | d[2]) });
        else if (ty === 0x58) f.meters.push({ tick, meter: [d[0], 1 << d[1]] });
        else if (ty === 0x59) f.keys.push({ sf: (d[0] << 24) >> 24, mi: d[1] });
        else if (ty === 0x03 && !name) name = new TextDecoder().decode(d).trim();
        else if (ty === 0x2f) break;
      } else if (st === 0xf0 || st === 0xf7) { const l = vlq(); p += l; }
      else {
        const ty = st >> 4, ch = st & 15, a = u[p++], b = ty === 12 || ty === 13 ? 0 : u[p++], id = ch * 128 + a;
        if (ty === 9 && b > 0) { const prev = open.get(id); if (prev) prev.off = tick; const q = { on: tick, off: tick, key: a, vel: b, ch, bend: bend[ch] }; open.set(id, q); if (!byCh.has(ch)) byCh.set(ch, []); byCh.get(ch)!.push(q); }
        else if (ty === 8 || ty === 9) { const q = open.get(id); if (q) { q.off = tick; open.delete(id); } }
        else if (ty === 14) { bend[ch] = (((b << 7) | a) - 8192) / 8192 * range[ch]; open.forEach((q) => { if (q.ch === ch && tick - q.on < f.ppq / 8) q.bend = bend[ch]; }); }
        else if (ty === 11) { if (a === 101) rpn[ch] = (rpn[ch] & 127) | (b << 7); else if (a === 100) rpn[ch] = (rpn[ch] < 0 ? 0 : rpn[ch] & ~127) | b; else if (a === 6 && rpn[ch] === 0) range[ch] = b; }
      }
    }
    open.forEach((q) => { q.off = tick; });
    [...byCh.entries()].forEach(([ch, notes]) => { if (ch !== 9) f.tracks.push({ name: name || 'مسار ' + (f.tracks.length + 1), notes }); });
    o = end;
  }
  f.tempos.sort((a, b) => a.tick - b.tick); f.meters.sort((a, b) => a.tick - b.tick);
  return f;
}

/** How much a track looks like the tune: many notes, one at a time, in the singing range. */
function melodic(t: MTrack): number {
  const n = t.notes.slice().sort((a, b) => a.on - b.on); if (n.length < 2) return -1;
  let over = 0; for (let i = 1; i < n.length; i++) if (n[i].on < n[i - 1].off - 10 && n[i].on - n[i - 1].on < 5) over++;
  const mid = n.map((q) => q.key).sort((a, b) => a - b)[n.length >> 1];
  return Math.min(1, n.length / 80) + 1.5 * (1 - over / n.length) - Math.abs(mid - 64) / 40 + (/mel|vocal|voice|lead|oud|عود|chant|solo/i.test(t.name) ? 1 : 0);
}

export function importMidi(u: Uint8Array, want?: string): ImportResult {
  const f = readMidi(u); if (!f.tracks.length) throw new Error('لا توجد نغمات في ملف MIDI');
  const scored = f.tracks.map((t, i) => ({ i, s: melodic(t) })).sort((a, b) => b.s - a.s);
  const ti = want !== undefined && f.tracks[+want] ? +want : scored[0].i, T = f.tracks[ti], out: string[] = [], k = TPQ / f.ppq;
  // one note at a time: at equal starts the highest wins, and a note ends when the next begins
  const src = T.notes.slice().sort((a, b) => a.on - b.on || b.key - a.key), mono: MNote[] = []; let dropped = 0;
  src.forEach((q) => { const l = mono[mono.length - 1]; if (l && q.on - l.on < f.ppq / 12) { dropped++; return; } if (l && l.off > q.on) l.off = q.on; mono.push({ ...q }); });
  if (dropped) out.push('أُخذت أعلى نغمة من التآلفات (' + dropped + ' نغمة حُذفت).');
  // quantise: sixteenths, thirty-seconds or triplets, whichever a beat sits on best
  const beatOf = (t: number) => Math.floor(t / TPQ + 1e-6), groups = new Map<number, number[]>();
  mono.forEach((q) => { const t = q.on * k, b = beatOf(t + 3); if (!groups.has(b)) groups.set(b, []); groups.get(b)!.push(t - b * TPQ); });
  const grid = new Map<number, number>();
  groups.forEach((off, b) => { const err = (g: number) => off.reduce((s, x) => s + Math.abs(x - Math.round(x / g) * g), 0) / off.length; const e12 = err(12), e16 = err(16), e6 = err(6); grid.set(b, e16 + 0.8 < Math.min(e12, e6 + 1.2) ? 16 : e6 + 1.6 < e12 ? 6 : 12); });
  const snap = (t: number) => { const b = beatOf(t + 3), g = grid.get(b) || 12; return b * TPQ + Math.round((t - b * TPQ) / g) * g; };
  const useBend = mono.some((q) => Math.abs(q.bend) > 0.2), cents = (q: MNote) => (q.key + (useBend ? Math.round(q.bend * 2) / 2 : 0)) * 100;
  const raw: RawNote[] = []; let last = -1;
  mono.forEach((q, i) => {
    let on = snap(q.on * k); if (on <= last) on = last + 6;
    const nx = mono[i + 1] ? Math.max(on + 6, snap(mono[i + 1].on * k)) : null, len = (q.off - q.on) * k;
    const s = grid.get(beatOf(on)) === 16 ? 16 : 12; let end = on + Math.max(s === 16 ? 16 : 6, Math.round(len / s) * s);
    if (nx !== null && (end > nx || nx - end <= 12 || (nx - on <= 48 && len > 0.45 * (nx - on)))) end = nx; // written legato
    raw.push({ tick: on, dur: end - on, ...nameOf(cents(q), new Map()) }); last = on;
  });
  const first = raw[0].tick, meters = f.meters.length ? f.meters.map((m) => ({ tick: Math.round(m.tick * k), meter: m.meter })) : [{ tick: 0, meter: [4, 4] as Meter }];
  if (meters[0].tick > 0) meters.unshift({ tick: 0, meter: meters[0].meter });
  const bar0 = (meters[0].meter[0] * 4 * TPQ) / meters[0].meter[1], shift = Math.floor(first / bar0) * bar0; // empty bars before the tune
  raw.forEach((n) => { n.tick -= shift; }); meters.forEach((m) => { m.tick = Math.max(0, m.tick - shift); });
  const layout = (): Measure[] => toMeasures(raw.map((r) => ({ ...r })), meters.filter((m, i) => i === 0 || m.tick > 0), raw[raw.length - 1].tick + raw[raw.length - 1].dur);
  // second pass: name the notes the way the likely maqam writes them
  let ms = layout(); const guess = judgePiece(makePiece({ measures: ms })), gm = guess && maqamInfo(guess.id);
  if (guess && gm && guess.inside > 0.8) {
    const t = new Map<number, [Step, Acc]>([...degreesOn(gm, 'down', guess.tonic), ...degreesOn(gm, 'up', guess.tonic)].map((d) => [((d.q % 24) + 24) % 24, [d.step, d.acc]]));
    mono.forEach((q, i) => Object.assign(raw[i], nameOf(cents(q), t))); ms = layout();
  }
  if (liftIfSounding(ms)) out.push('النغمات على طبقة الصوت، فرُفعت أوكتافًا لتُقرأ كنوطة العود.');
  const bpm = Math.round((f.tempos.length ? f.tempos[0].bpm : 90)); if (f.tempos.length > 3) out.push('في الملف تغيّرات سرعة كثيرة. اعتُمدت السرعة الأولى.');
  const piece = makePiece({ title: T.name && !/^مسار/.test(T.name) ? T.name : 'مقطوعة MIDI', measures: ms, bpm });
  // spell flats and half-flats the way the most likely maqam does, and move the common ones to the key
  const count = new Map<string, number>(); ms.forEach((m) => m.notes.forEach((n) => { if (n.kind === 'n') count.set(n.step + '|' + n.acc, (count.get(n.step + '|' + n.acc) || 0) + 1); }));
  'CDEFGAB'.split('').forEach((s) => { const c = [-2, -1, 0, 1, 2].map((a) => ({ a, n: count.get(s + '|' + a) || 0 })).sort((x, y) => y.n - x.n); if (c[0].n && c[0].a !== 0 && c[0].n > (c[1]?.n || 0)) piece.key[s] = c[0].a as Acc; });
  if (useBend) out.push('قُرئت أرباع الصوت من ثني الطبقة في الملف.');
  if (guess && guess.inside > 0.9 && (guess.level === 'sure' || guess.level === 'likely')) piece.maqam = guess.ar;
  return { piece, info: { kind: 'midi', parts: f.tracks.map((t, i) => ({ id: String(i), name: t.name, notes: t.notes.length })), part: String(ti), notes: out } };
}

/** Writes a performance as a one-track MIDI file, quarter tones as pitch bend. The format has no oud, and a file that names no instrument is played on a piano: it asks for the nylon guitar, the nearest plucked string. */
export function writeMidi(perf: Performance, bpm: number, meter: Meter, name = 'Mizan'): Uint8Array {
  const b: number[] = [], vlq = (n: number) => { const s = [n & 127]; while ((n >>= 7)) s.unshift((n & 127) | 128); return s; };
  const us = Math.round(60000000 / bpm), nm = [...new TextEncoder().encode(name)].slice(0, 100);
  b.push(0, 0xff, 3, nm.length, ...nm, 0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 0xff, 0x58, 4, meter[0], Math.round(Math.log2(meter[1])), 24, 8, 0, 0xc0, 24);
  let t = 0, bend = 8192;
  perf.events.forEach((q) => { const e = { ...q, tick: q.tick + waited(perf, q.tick), dur: q.dur + (q.hold || 0) };
    const key = Math.round(e.cents / 100 - 1e-9), off = e.cents / 100 - key, w = Math.round(8192 + (off / 2) * 8192); let d = e.tick - t;
    if (w !== bend) { b.push(...vlq(d), 0xe0, w & 127, w >> 7); d = 0; bend = w; }
    b.push(...vlq(d), 0x90, key, e.pick === 'u' ? 78 : 92, ...vlq(e.dur), 0x80, key, 0); t = e.tick + e.dur;
  });
  b.push(0, 0xff, 0x2f, 0);
  const H = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, TPQ, 0x4d, 0x54, 0x72, 0x6b, (b.length >> 24) & 255, (b.length >> 16) & 255, (b.length >> 8) & 255, b.length & 255];
  return Uint8Array.from([...H, ...b]);
}
