/* MusicXML (partwise) to the score model: one melodic voice with its chords, quarter tones, repeats and endings, ties, groups of any number, octave lines, slides, picking signs. */
import { TPQ, type Acc, type Clef, type Dyn, type Hair, type Mark, type Measure, type Meter, type Orn, type ScoreNote, type Step, type Tone, lengthOf, retick } from '../score.ts';
import { kid, kids, parseXml, path, text, type XNode } from './xml.ts';
import { type Flow, type ImportResult, type RawNote, groupTuplets, withMark, liftIfSounding, makePiece, newMeasure, playOrder, values, writeFlow } from './build.ts';
import { askOf } from '../order.ts';
import { sameKey } from '../keys.ts';

const SHARPS: Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const HALF_FLAT = /quarter-flat|slash-flat|flat-up|arrow-up.*flat|koron/, HALF_SHARP = /quarter-sharp|slash-quarter-sharp|sharp-down|sori/;
function accOf(alter: string, sign: string): { acc: Acc; odd: boolean } {
  const a = alter === '' ? 0 : parseFloat(alter);
  if (HALF_FLAT.test(sign) && !/three-quarters/.test(sign)) return { acc: -1, odd: false };
  if (HALF_SHARP.test(sign) && !/three-quarters/.test(sign)) return { acc: 1, odd: false };
  const q = Math.round(a * 2); return { acc: Math.max(-4, Math.min(4, q)) as Acc, odd: Math.abs(q) > 4 || Math.abs(a * 2 - q) > 0.01 };
}
/** What stands on a note: ornament, mark, loudness, slurs. */
type Signs = Pick<ScoreNote, 'orn' | 'mark' | 'dyn' | 'hair' | 'slur' | 'grace' | 'slide' | 'breath' | 'head' | 'ott'>;
const ORN: [string, Orn][] = [['trill-mark', 'tr'], ['wavy-line', 'tr'], ['mordent', 'mo'], ['inverted-mordent', 'im'], ['turn', 'tu'], ['delayed-turn', 'tu'], ['inverted-turn', 'tu']], ART: [string, Mark][] = [['staccato', 'st'], ['staccatissimo', 'sm'], ['spiccato', 'sm'], ['detached-legato', 'ts'], ['strong-accent', 'ma'], ['accent', 'ac'], ['tenuto', 'te']];
const DYN: Record<string, Dyn> = { ppp: 'pp', pppp: 'pp', pp: 'pp', p: 'p', mp: 'mp', mf: 'mf', f: 'f', ff: 'ff', fff: 'ff', ffff: 'ff', sf: 'sf', sfz: 'sf', sffz: 'sf', rf: 'sf', rfz: 'sf', fz: 'sf', fp: 'fp', sfp: 'fp', pf: 'f' };
function signsOf(x: XNode): Signs {
  const o: Signs = {}, N = kids(x, 'notations'); let a = false, z = false; for (const n of N) { const or = kid(n, 'ornaments'), ar = kid(n, 'articulations'), dy = kid(n, 'dynamics'); if (or && !o.orn) { const t = kid(or, 'tremolo'), k = t && (!t.a.type || t.a.type === 'single') ? +(t.t || 3) : 0; o.orn = k ? (k === 1 ? 'ra' : k === 2 ? 'rb' : 'tm') : ORN.find(([t]) => kid(or, t))?.[1]; } if (ar && !o.mark) o.mark = ART.filter(([t]) => kid(ar, t)).reduce<Mark | undefined>((m, [, k]) => withMark(m, k), undefined); if (ar && kid(ar, 'breath-mark')) o.breath = ','; if (ar && kid(ar, 'caesura')) o.breath = ',,'; if ([...kids(n, 'glissando'), ...kids(n, 'slide')].some((g) => g.a.type === 'start')) o.slide = true; const te = kid(n, 'technical'); if (te && !o.mark && (kid(te, 'open-string') || kid(te, 'harmonic'))) o.mark = 'hm'; if (kid(n, 'fermata')) o.mark = 'fe'; if (dy) { const d = dy.c.map((q) => DYN[q.n]).find(Boolean); if (d) o.dyn = d; } for (const s of kids(n, 'slur')) { if (s.a.type === 'start') a = true; if (s.a.type === 'stop') z = true; } }
  if (a || z) o.slur = a && z ? 'az' : a ? 'a' : 'z'; const nh = text(x, 'notehead'); if (/^(x|cross|circle-x)$/.test(nh)) o.head = 'xh'; else if (nh === 'diamond') o.head = 'dh'; for (const k of Object.keys(o) as (keyof Signs)[]) if (!o[k]) delete o[k]; return o;
}
const DEN: Record<string, number> = { whole: 1, half: 2, quarter: 4, eighth: 8, '16th': 16, '32nd': 32, '64th': 64, '128th': 128 };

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

  let div = 1, meter: Meter = [4, 4], key: Record<string, Acc> = {}, bpm = 0, octShift = 0, transposed = false, clef: Clef | undefined, beat: [number, number] | undefined, firstKey = true, nowKey: Record<string, Acc> = {};
  let odd = 0, tied: any = null, ott = 0; // tied = last written note still waiting for its second half
  const ms: Measure[] = [], flow: Flow[] = []; let open: number[] | null = null, owed: Dyn | null = null, owedHair: Hair | null = null; // a loudness written after the last note of a bar waits for the next one
  kids(part, 'measure').forEach((xm) => {
    const m = newMeasure(meter), fl: Flow = {}, raw: (RawNote & { den?: number; dots?: number; tr?: [number, number]; end?: boolean; stop?: boolean; signs?: Signs; more?: Tone[] })[] = [], loud: { tick: number; dyn: Dyn }[] = [], hairs: { tick: number; k: Hair }[] = []; let pos = 0, small: NonNullable<ScoreNote['grace']> = [];
    const endings = new Set<number>(open || []);
    for (const x of xm.c) {
      if (x.n === 'attributes') {
        if (text(x, 'divisions')) div = parseFloat(text(x, 'divisions'));
        const t = kid(x, 'time');
        if (t) { const g = text(t, 'beats').split('+').map((v) => +v || 0), b = g.reduce((s, v) => s + v, 0), u = +text(t, 'beat-type'); if (b && u) { meter = [b, u]; if (g.length > 1) meter.g = g; m.meter = meter; m.meterChange = ms.length > 0; } }
        const k = kid(x, 'key');
        if (k) {
          const nk: Record<string, Acc> = {}, f = text(k, 'fifths');
          if (f !== '') { const n = +f; for (let i = 0; i < Math.abs(n); i++) nk[n > 0 ? SHARPS[i % 7] : SHARPS[6 - (i % 7)]] = n > 0 ? 2 : -2; }
          else { let st = ''; k.c.forEach((q) => { if (q.n === 'key-step') st = q.t.trim(); else if (q.n === 'key-alter' && st) nk[st] = accOf(q.t.trim(), '').acc; else if (q.n === 'key-accidental' && st) nk[st] = accOf(String((nk[st] || 0) / 2), q.t).acc; }); }
          Object.keys(nk).forEach((s) => { if (!nk[s]) delete nk[s]; });
          if (firstKey) { key = nowKey = nk; firstKey = false; } else if (!sameKey(nk, nowKey)) m.key = nowKey = nk;
        }
        const cl = kid(x, 'clef'), oc = text(cl, 'clef-octave-change'), sign = text(cl, 'sign'); if (oc) octShift = -(+oc); if (cl && !clef) clef = sign === 'F' ? 'F' : sign === 'C' ? 'C' : oc === '-1' ? 'G8' : 'G';
        const tr = kid(x, 'transpose'); if (tr) transposed = true; const mr = +text(kid(x, 'measure-style'), 'multiple-rest'); if (mr > 1) m.multi = mr;
      } else if (x.n === 'direction' || x.n === 'sound') {
        const snd = x.n === 'sound' ? x : kid(x, 'sound');
        const set = (v: number) => { if (v >= 20 && v <= 400) { if (!bpm) bpm = v; else if (Math.abs(v - bpm) > 1) m.bpm = Math.round(v); } };
        if (snd) { if (snd.a.tempo) set(parseFloat(snd.a.tempo)); if (snd.a.dacapo) fl.dc = true; if (snd.a.dalsegno) fl.ds = true; if (snd.a.fine) fl.fine = true; if (snd.a.segno) fl.segno = true; if (snd.a.coda) fl.coda = true; if (snd.a.tocoda) fl.toCoda = true; }
        kids(x, 'direction-type').forEach((d) => {
          const w = kids(d, 'words').map((q) => q.t.trim()).filter(Boolean).join(' ');
          if (w) { Object.assign(fl, askOf(w)); if (w.length < 40) m.annot.push(w); }
          const dy = kid(d, 'dynamics'), wd = kid(d, 'wedge'), D = dy?.c.map((q) => DYN[q.n]).find(Boolean), h: Hair | undefined = wd ? ({ crescendo: 'cr', diminuendo: 'de', stop: 'eh' } as const)[wd.a.type as 'stop'] : /^cresc/i.test(w) ? 'cr' : /^(dim|decresc)/i.test(w) ? 'de' : undefined, at = pos + Math.round((parseFloat(text(x, 'offset') || '0') / div) * TPQ); if (!text(x, 'staff') || text(x, 'staff') === voice.split('/')[0]) { if (D) loud.push({ tick: at, dyn: D }); if (h) hairs.push({ tick: at, k: h }); }
          const os = kid(d, 'octave-shift'); if (os && (!text(x, 'staff') || text(x, 'staff') === voice.split('/')[0])) ott = os.a.type === 'down' || os.a.type === 'up' ? (+(os.a.size || 8) >= 15 ? 2 : 1) * (os.a.type === 'down' ? 1 : -1) : os.a.type === 'stop' ? 0 : ott;
          if (kid(d, 'segno')) fl.segno = true; if (kid(d, 'coda')) fl.coda = true;
          const mt = kid(d, 'metronome'); if (mt && !(snd && snd.a.tempo)) { const u = DEN[text(mt, 'beat-unit')] || 4, pm = parseFloat(text(mt, 'per-minute')); if (pm) { const dot = kid(mt, 'beat-unit-dot') ? 1 : 0; if (!beat) beat = [u, dot]; set(pm * (4 / u) * (dot ? 1.5 : 1)); } }
        });
      } else if (x.n === 'note') {
        const d = (parseFloat(text(x, 'duration') || '0') / div) * TPQ; // not rounded: a fifth of a beat is no whole number of ticks
        const v = (text(x, 'staff') || '1') + '/' + (text(x, 'voice') || '1'), chord = !!kid(x, 'chord'), p0 = kid(x, 'pitch');
        if (kid(x, 'grace')) { if (v === voice && p0 && !chord) small.push({ step: text(p0, 'step') as Step, oct: +text(p0, 'octave') - ott, acc: accOf(text(p0, 'alter'), text(x, 'accidental')).acc }); continue; }
        if (v === voice) {
          const p = p0;
          if (chord) { const l = raw[raw.length - 1]; if (p && l && !l.rest) { const at = (t: { step?: Step; oct?: number }) => t.oct! * 7 + 'CDEFGAB'.indexOf(t.step!), q: Tone = { step: text(p, 'step') as Step, oct: +text(p, 'octave') - ott, acc: accOf(text(p, 'alter'), text(x, 'accidental')).acc }; /* the highest tone carries the melody */ if (at(q) > at(l)) { (l.more ||= []).push({ step: l.step!, oct: l.oct!, acc: l.acc! }); l.step = q.step; l.oct = q.oct; l.acc = q.acc; } else if (at(q) !== at(l)) (l.more ||= []).push(q); } continue; }
          const tm = kid(x, 'time-modification'), tr = tm && +text(tm, 'actual-notes') > 0 && +text(tm, 'normal-notes') > 0 && text(tm, 'actual-notes') !== text(tm, 'normal-notes') ? [+text(tm, 'actual-notes'), +text(tm, 'normal-notes')] as [number, number] : undefined, end = !!tr && kids(x, 'notations').some((n) => kids(n, 'tuplet').some((t) => t.a.type === 'stop')), den = DEN[text(x, 'type')], dots = kids(x, 'dot').length;
          const base = { tick: pos, dur: d, den, dots, tr, end };
          if (p) {
            const a = accOf(text(p, 'alter'), text(x, 'accidental')); if (a.odd) odd++;
            const tie = kids(x, 'tie').some((t) => t.a.type === 'start'), tech = path(x, 'notations', 'technical');
            raw.push({ ...base, step: text(p, 'step') as Step, oct: +text(p, 'octave') - ott, acc: a.acc, tie, stop: kids(x, 'tie').some((t) => t.a.type === 'stop'), pick: kid(tech, 'down-bow') ? 'd' : kid(tech, 'up-bow') ? 'u' : null, signs: { ...signsOf(x), ...(ott ? { ott } : {}), ...(small.length ? { grace: small.slice(-4) } : {}) } }); small = [];
          } else if (kid(x, 'rest')) raw.push({ ...base, rest: true, signs: signsOf(x).mark === 'fe' ? { mark: 'fe' } : undefined });
        }
        if (!chord) pos += d;
      } else if (x.n === 'backup') pos -= (parseFloat(text(x, 'duration')) / div) * TPQ;
      else if (x.n === 'forward') pos += (parseFloat(text(x, 'duration')) / div) * TPQ;
      else if (x.n === 'barline') {
        const r = kid(x, 'repeat'), st = text(x, 'bar-style'), e = kid(x, 'ending');
        if (r) { if (r.a.direction === 'forward') m.rs = true; else { m.re = true; if (+(r.a.times || 2) > 2) fl.times = +r.a.times; } }
        else if (x.a.location !== 'left') { if (st === 'light-heavy') m.fin = true; else if (st === 'light-light') m.dbl = true; }
        if (e) { const n = (e.a.number || '1').split(/[,\s]+/).map(Number).filter(Boolean); n.forEach((q) => endings.add(q)); if (e.a.type === 'start') open = n; else open = null; }
      }
    }
    // a loudness belongs to the first note at its place or after it
    if (owed) { loud.unshift({ tick: 0, dyn: owed }); owed = null; } const own = raw.filter((q) => !q.rest).sort((a, b) => a.tick - b.tick), from = (t: number) => own.find((q) => q.tick >= t - 2); for (const l of loud) { const n = from(l.tick); if (n) n.signs = { ...n.signs, dyn: l.dyn }; else owed = l.dyn; }
    // a hairpin begins with the first note at its place and ends with the last one before the place of its end; one under a single note leads to the next
    if (owedHair) { if (own[0]) own[0].signs = { ...own[0].signs, hair: owedHair }; owedHair = null; }
    for (const l of hairs) { if (l.k !== 'eh') { const n = from(l.tick); if (n) n.signs = { ...n.signs, hair: l.k }; else owedHair = l.k; continue; } const k = own.filter((q) => q.tick < l.tick - 2).length - 1, n = own[k]; if (n?.signs?.hair) { const x = own[k + 1]; if (x && !x.signs?.hair) x.signs = { ...x.signs, hair: 'eh' }; } else if (n) n.signs = { ...n.signs, hair: 'eh' }; else { const z = ms[ms.length - 1]?.notes.filter((q) => q.kind === 'n').pop(); if (z && !z.hair) z.hair = 'eh'; } }
    if (endings.size) fl.ending = [...endings];
    // lay the voice out, with rests in its holes
    let at = 0; const out: any[] = [];
    const push = (n: any, ticks: number, w?: { den: number; dots: number; tr?: [number, number]; end?: boolean }) => {
      const want = w ? lengthOf({ den: w.den, dots: w.dots, tup: w.tr ? { id: 0, pos: 0, n: w.tr[0], m: w.tr[1] } : null }) : -1;
      const v = w && w.dots <= 3 && Math.abs(want - ticks) <= 1 ? [{ ticks: Math.round(want), den: w.den, dots: w.dots, tr: w.tr, end: w.end }] : values(Math.round(ticks)).map((q) => ({ ...q, tr: q.trip ? [3, 2] : undefined }));
      v.forEach((q: any, i) => out.push({ kind: n.rest ? 'r' : 'n', step: n.step, oct: n.oct, acc: n.acc ?? 0, ticks: q.ticks, den: q.den, dots: q.dots, tie: !n.rest && (!!n.tie || i < v.length - 1), pick: i === 0 ? n.pick || null : null, tup: null, ...(n.more?.length ? { chord: n.more.map((t: Tone) => ({ ...t })) } : {}), ...(q.tr ? { tr: q.tr, ...(q.end ? { end: true } : {}) } : {}), ...(i === 0 ? n.signs : {}), ...(n.signs?.ott ? { ott: n.signs.ott } : {}) }));
    };
    raw.sort((a, b) => a.tick - b.tick).forEach((n) => {
      if (n.tick > at + 2) push({ rest: true }, n.tick - at);
      if (tied && !n.stop) tied.tie = false; // a tie sign that the next note does not close
      if (n.dur >= 1) push(n, n.dur, n.den && n.dots !== undefined ? { den: n.den, dots: n.dots, tr: n.tr, end: n.end } : undefined);
      tied = n.tie && out.length ? out[out.length - 1] : null; at = Math.max(at, n.tick) + n.dur;
    });
    if (!out.length) push({ rest: true }, Math.round((meter[0] * 4 * TPQ) / meter[1]));
    groupTuplets(out); m.notes = out; m.ticks = retick(out); ms.push(m); flow.push(fl);
  });
  if (octShift) ms.forEach((m) => m.notes.forEach((n) => { if (n.kind === 'n') { n.oct! += octShift; [...(n.grace || []), ...(n.chord || [])].forEach((g) => { g.oct += octShift; }); } }));
  else if (!transposed && (!clef || clef === 'G') && liftIfSounding(ms)) notesOut.push('النغمات مكتوبة على طبقة الصوت، فرُفعت أوكتافًا لتُقرأ كنوطة العود.');
  if (odd) notesOut.push(odd + ' علامة تحويل خارج أرباع الصوت المدعومة قُرّبت.');
  writeFlow(ms, flow); const segs = playOrder(ms, flow), title = text(kid(score, 'work'), 'work-title') || text(score, 'movement-title') || (kids(score, 'credit').map((c) => text(c, 'credit-words')).find(Boolean) ?? '');
  const composer = kids(kid(score, 'identification'), 'creator').find((c) => c.a.type === 'composer')?.t.trim();
  return { piece: makePiece({ title: title || 'مقطوعة', composer, key, clef: clef || 'G', ...(beat && (beat[0] !== 4 || beat[1]) ? { beat } : {}), bpm: Math.round(bpm || 80), measures: ms, ...(segs ? { formSegs: segs, hasForm: true } : {}) }), info: { kind: 'musicxml', parts: info, part: pick.id, notes: notesOut } };
}
