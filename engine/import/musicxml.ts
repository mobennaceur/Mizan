/* MusicXML (partwise) to the score model: one melodic voice, quarter tones, repeats and endings, ties, triplets, picking signs. */
import { TPQ, type Acc, type Measure, type Meter, type Step } from '../score.ts';
import { kid, kids, parseXml, path, text, type XNode } from './xml.ts';
import { type Flow, type ImportResult, type RawNote, groupTriplets, liftIfSounding, makePiece, newMeasure, playOrder, values } from './build.ts';

const SHARPS: Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const HALF_FLAT = /quarter-flat|slash-flat|flat-up|arrow-up.*flat|koron/, HALF_SHARP = /quarter-sharp|slash-quarter-sharp|sharp-down|sori/;
function accOf(alter: string, sign: string): { acc: Acc; odd: boolean } {
  const a = alter === '' ? 0 : parseFloat(alter);
  if (HALF_FLAT.test(sign) && !/three-quarters/.test(sign)) return { acc: -1, odd: false };
  if (HALF_SHARP.test(sign) && !/three-quarters/.test(sign)) return { acc: 1, odd: false };
  const q = Math.round(a * 2); return { acc: Math.max(-2, Math.min(2, q)) as Acc, odd: Math.abs(q) > 2 };
}
const DEN: Record<string, number> = { whole: 1, half: 2, quarter: 4, eighth: 8, '16th': 16, '32nd': 32 };

export function importMusicXml(src: string, want?: string): ImportResult {
  const doc = parseXml(src), score = kid(doc, 'score-partwise');
  if (!score) throw new Error(kid(doc, 'score-timewise') ? 'صيغة MusicXML من نوع timewise غير مدعومة. صدّر الملف بصيغة partwise.' : 'ليس ملف MusicXML');
  const names = new Map(kids(kid(score, 'part-list'), 'score-part').map((p) => [p.a.id, text(p, 'part-name') || p.a.id]));
  const all = kids(score, 'part'), info = all.map((p) => ({ id: p.a.id, name: names.get(p.a.id) || p.a.id, notes: kids(p, 'measure').reduce((s, m) => s + kids(m, 'note').filter((n) => kid(n, 'pitch')).length, 0) }));
  const pick = info.find((p) => p.id === want) || info.find((p) => p.notes > 0) || info[0];
  if (!pick || !pick.notes) throw new Error('لا توجد نغمات في الملف');
  const part = all.find((p) => p.a.id === pick.id)!, notesOut: string[] = [];
  // the voice (and staff) that carries most notes is the melody
  const count = new Map<string, number>();
  kids(part, 'measure').forEach((m) => kids(m, 'note').forEach((n) => { if (kid(n, 'pitch') && !kid(n, 'chord')) { const k = (text(n, 'staff') || '1') + '/' + (text(n, 'voice') || '1'); count.set(k, (count.get(k) || 0) + 1); } }));
  const voice = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  if (count.size > 1) notesOut.push('في الملف أكثر من صوت. أُخذ الصوت الذي يحمل أكثر النغمات.');

  let div = 1, meter: Meter = [4, 4], key: Record<string, Acc> = {}, bpm = 0, octShift = 0, transposed = false, firstKey = true;
  let grace = 0, chords = 0, odd = 0, tied: any = null; // tied = last written note still waiting for its second half
  const ms: Measure[] = [], flow: Flow[] = []; let open: number[] | null = null;
  kids(part, 'measure').forEach((xm) => {
    const m = newMeasure(meter), fl: Flow = {}, raw: (RawNote & { den?: number; dots?: number; trip?: boolean; stop?: boolean })[] = []; let pos = 0;
    const endings = new Set<number>(open || []);
    for (const x of xm.c) {
      if (x.n === 'attributes') {
        if (text(x, 'divisions')) div = parseFloat(text(x, 'divisions'));
        const t = kid(x, 'time');
        if (t) { const b = text(t, 'beats').split('+').reduce((s, v) => s + (+v || 0), 0), u = +text(t, 'beat-type'); if (b && u) { meter = [b, u]; m.meter = meter; m.meterChange = ms.length > 0; } }
        const k = kid(x, 'key');
        if (k) {
          const nk: Record<string, Acc> = {}, f = text(k, 'fifths');
          if (f !== '') { const n = +f; for (let i = 0; i < Math.abs(n); i++) nk[n > 0 ? SHARPS[i % 7] : SHARPS[6 - (i % 7)]] = n > 0 ? 2 : -2; }
          else { let st = ''; k.c.forEach((q) => { if (q.n === 'key-step') st = q.t.trim(); else if (q.n === 'key-alter' && st) nk[st] = accOf(q.t.trim(), '').acc; else if (q.n === 'key-accidental' && st) nk[st] = accOf(String((nk[st] || 0) / 2), q.t).acc; }); }
          Object.keys(nk).forEach((s) => { if (!nk[s]) delete nk[s]; });
          if (firstKey) { key = nk; firstKey = false; } else if (JSON.stringify(nk) !== JSON.stringify(key)) notesOut.push('يتغير الدليل في المازورة ' + (ms.length + 1) + '. كُتبت علاماته على النغمات نفسها.');
        }
        const oc = text(kid(x, 'clef'), 'clef-octave-change'); if (oc) octShift = -(+oc);
        const tr = kid(x, 'transpose'); if (tr) transposed = true;
      } else if (x.n === 'direction' || x.n === 'sound') {
        const snd = x.n === 'sound' ? x : kid(x, 'sound');
        const set = (v: number) => { if (v >= 20 && v <= 400) { if (!bpm) bpm = v; else if (Math.abs(v - bpm) > 1) m.bpm = Math.round(v); } };
        if (snd) { if (snd.a.tempo) set(parseFloat(snd.a.tempo)); if (snd.a.dacapo) fl.dc = true; if (snd.a.dalsegno) fl.ds = true; if (snd.a.fine) fl.fine = true; if (snd.a.segno) fl.segno = true; if (snd.a.coda) fl.coda = true; if (snd.a.tocoda) fl.toCoda = true; }
        kids(x, 'direction-type').forEach((d) => {
          const w = kids(d, 'words').map((q) => q.t.trim()).filter(Boolean).join(' ');
          if (w) { if (/^D\.?\s*C/i.test(w)) fl.dc = true; else if (/^D\.?\s*S/i.test(w)) fl.ds = true; else if (/^fine$/i.test(w)) fl.fine = true; else if (/to coda/i.test(w)) fl.toCoda = true; if (w.length < 40) m.annot.push(w); }
          if (kid(d, 'segno')) fl.segno = true; if (kid(d, 'coda')) fl.coda = true;
          const mt = kid(d, 'metronome'); if (mt && !(snd && snd.a.tempo)) { const u = DEN[text(mt, 'beat-unit')] || 4, pm = parseFloat(text(mt, 'per-minute')); if (pm) set(pm * (4 / u) * (kid(mt, 'beat-unit-dot') ? 1.5 : 1)); }
        });
      } else if (x.n === 'note') {
        const d = Math.round((parseFloat(text(x, 'duration') || '0') / div) * TPQ);
        if (kid(x, 'grace')) { grace++; continue; }
        const v = (text(x, 'staff') || '1') + '/' + (text(x, 'voice') || '1'), chord = !!kid(x, 'chord');
        if (v === voice) {
          const p = kid(x, 'pitch');
          if (chord) { chords++; const l = raw[raw.length - 1]; if (p && l && !l.rest) { const o = +text(p, 'octave'), s = text(p, 'step') as Step; if (o * 7 + 'CDEFGAB'.indexOf(s) > l.oct! * 7 + 'CDEFGAB'.indexOf(l.step!)) { l.step = s; l.oct = o; l.acc = accOf(text(p, 'alter'), text(x, 'accidental')).acc; } } continue; }
          const tm = kid(x, 'time-modification'), trip = !!tm && +text(tm, 'actual-notes') === 3 && +text(tm, 'normal-notes') === 2, den = DEN[text(x, 'type')], dots = kids(x, 'dot').length;
          const base = { tick: pos, dur: d, den, dots, trip };
          if (p) {
            const a = accOf(text(p, 'alter'), text(x, 'accidental')); if (a.odd) odd++;
            const tie = kids(x, 'tie').some((t) => t.a.type === 'start'), tech = path(x, 'notations', 'technical');
            raw.push({ ...base, step: text(p, 'step') as Step, oct: +text(p, 'octave'), acc: a.acc, tie, stop: kids(x, 'tie').some((t) => t.a.type === 'stop'), pick: kid(tech, 'down-bow') ? 'd' : kid(tech, 'up-bow') ? 'u' : null });
          } else if (kid(x, 'rest')) raw.push({ ...base, rest: true });
        }
        if (!chord) pos += d;
      } else if (x.n === 'backup') pos -= Math.round((parseFloat(text(x, 'duration')) / div) * TPQ);
      else if (x.n === 'forward') pos += Math.round((parseFloat(text(x, 'duration')) / div) * TPQ);
      else if (x.n === 'barline') {
        const r = kid(x, 'repeat'), st = text(x, 'bar-style'), e = kid(x, 'ending');
        if (r) { if (r.a.direction === 'forward') m.rs = true; else m.re = true; }
        else if (x.a.location !== 'left') { if (st === 'light-heavy') m.fin = true; else if (st === 'light-light') m.dbl = true; }
        if (e) { const n = (e.a.number || '1').split(/[,\s]+/).map(Number).filter(Boolean); n.forEach((q) => endings.add(q)); if (e.a.type === 'start') open = n; else open = null; }
      }
    }
    if (endings.size) fl.ending = [...endings];
    // lay the voice out, with rests in its holes
    let at = 0; const out: any[] = [];
    const push = (n: any, ticks: number, w?: { den: number; dots: number; trip: boolean }) => {
      const want = w ? Math.round(((192 / w.den) * (2 - Math.pow(2, -w.dots)) * (w.trip ? 2 : 3)) / 3) : -1;
      const v = w && w.dots <= 2 && Math.abs(want - ticks) <= 1 ? [{ ticks: want, den: w.den, dots: w.dots, trip: w.trip }] : values(ticks);
      v.forEach((q: any, i) => out.push({ kind: n.rest ? 'r' : 'n', step: n.step, oct: n.oct, acc: n.acc ?? 0, ticks: q.ticks, den: q.den, dots: q.dots, tie: !n.rest && (!!n.tie || i < v.length - 1), pick: i === 0 ? n.pick || null : null, tup: null, ...(q.trip ? { trip: true } : {}) }));
    };
    raw.sort((a, b) => a.tick - b.tick).forEach((n) => {
      if (n.tick > at + 2) push({ rest: true }, n.tick - at);
      if (tied && !n.stop) tied.tie = false; // a tie sign that the next note does not close
      if (n.dur >= 4) push(n, n.dur, n.den && n.dots !== undefined ? { den: n.den, dots: n.dots, trip: !!n.trip } : undefined);
      tied = n.tie && out.length ? out[out.length - 1] : null; at = Math.max(at, n.tick) + n.dur;
    });
    if (!out.length) push({ rest: true }, Math.round((meter[0] * 4 * TPQ) / meter[1]));
    groupTriplets(out); m.notes = out; m.ticks = out.reduce((s, n) => s + n.ticks, 0); ms.push(m); flow.push(fl);
  });
  if (octShift) ms.forEach((m) => m.notes.forEach((n) => { if (n.kind === 'n') n.oct! += octShift; }));
  else if (!transposed && liftIfSounding(ms)) notesOut.push('النغمات مكتوبة على طبقة الصوت، فرُفعت أوكتافًا لتُقرأ كنوطة العود.');
  if (grace) notesOut.push('أُسقطت ' + grace + ' نغمة زخرفية صغيرة.');
  if (chords) notesOut.push('أُخذت أعلى نغمة من كل تآلف.');
  if (odd) notesOut.push(odd + ' علامة تحويل خارج أرباع الصوت المدعومة قُرّبت.');
  const segs = playOrder(ms, flow), title = text(kid(score, 'work'), 'work-title') || text(score, 'movement-title') || (kids(score, 'credit').map((c) => text(c, 'credit-words')).find(Boolean) ?? '');
  const composer = kids(kid(score, 'identification'), 'creator').find((c) => c.a.type === 'composer')?.t.trim();
  return { piece: makePiece({ title: title || 'مقطوعة', composer, key, bpm: Math.round(bpm || 80), measures: ms, ...(segs ? { formSegs: segs, hasForm: true } : {}) }), info: { kind: 'musicxml', parts: info, part: pick.id, notes: notesOut } };
}
