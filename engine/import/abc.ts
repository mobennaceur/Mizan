/* ABC notation to the score model: headers, repeats and endings, triplets, broken rhythm, quarter-tone accidentals (_/ and ^/). */
import { TPQ, type Acc, type Measure, type Meter, type ScoreNote, type Step } from '../score.ts';
import { sameKey } from '../keys.ts';
import { type Flow, type ImportResult, groupTriplets, makePiece, newMeasure, playOrder, values, writeFlow } from './build.ts';

const SH: Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FIFTHS: Record<string, number> = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
/** Decorations, by name and by the letters the notation reserves for them. */
type Deco = Partial<Pick<ScoreNote, 'orn' | 'mark' | 'dyn' | 'hair' | 'pick' | 'slur' | 'grace'>>;
const DECO: Record<string, Deco> = { trill: { orn: 'tr' }, 'trill(': { orn: 'tr' }, lowermordent: { orn: 'mo' }, mordent: { orn: 'mo' }, uppermordent: { orn: 'im' }, pralltriller: { orn: 'im' }, turn: { orn: 'tu' }, turnx: { orn: 'tu' }, invertedturn: { orn: 'tu' }, '///': { orn: 'tm' }, staccato: { mark: 'st' }, wedge: { mark: 'st' }, accent: { mark: 'ac' }, '>': { mark: 'ac' }, emphasis: { mark: 'ac' }, tenuto: { mark: 'te' }, marcato: { mark: 'ma' }, '^': { mark: 'ma' }, fermata: { mark: 'fe' }, invertedfermata: { mark: 'fe' }, upbow: { pick: 'u' }, downbow: { pick: 'd' }, pppp: { dyn: 'pp' }, ppp: { dyn: 'pp' }, pp: { dyn: 'pp' }, p: { dyn: 'p' }, mp: { dyn: 'mp' }, mf: { dyn: 'mf' }, f: { dyn: 'f' }, ff: { dyn: 'ff' }, fff: { dyn: 'ff' }, ffff: { dyn: 'ff' }, sfz: { dyn: 'sf' }, sf: { dyn: 'sf' }, fp: { dyn: 'fp' }, 'crescendo(': { hair: 'cr' }, '<(': { hair: 'cr' }, 'diminuendo(': { hair: 'de' }, '>(': { hair: 'de' }, 'crescendo)': { hair: 'eh' }, '<)': { hair: 'eh' }, 'diminuendo)': { hair: 'eh' }, '>)': { hair: 'eh' } };
const LETTER: Record<string, Deco> = { '.': { mark: 'st' }, H: { mark: 'fe' }, L: { mark: 'ac' }, M: { orn: 'mo' }, P: { orn: 'im' }, T: { orn: 'tr' }, u: { pick: 'u' }, v: { pick: 'd' } }, GOES: Record<string, Flow> = { 'D.C.': { dc: true }, dacapo: { dc: true }, 'D.C.alfine': { dc: true, al: 'fine' }, 'D.C.alcoda': { dc: true, al: 'coda' }, 'D.S.': { ds: true }, dalsegno: { ds: true }, 'D.S.alfine': { ds: true, al: 'fine' }, 'D.S.alcoda': { ds: true, al: 'coda' }, fine: { fine: true }, segno: { segno: true }, coda: { coda: true }, dacoda: { toCoda: true }, tocoda: { toCoda: true } };
const MODE: Record<string, number> = { maj: 0, ion: 0, mix: -1, dor: -2, min: -3, m: -3, aeo: -3, phr: -4, loc: -5, lyd: 1 };
function keyOf(s: string): Record<string, Acc> {
  const k: Record<string, Acc> = {}, m = /^([A-G][#b]?)\s*([a-zA-Z]*)/.exec(s.trim());
  if (m) { const mode = m[2].toLowerCase().slice(0, 3), n = (FIFTHS[m[1]] || 0) + (mode === 'm' ? -3 : MODE[mode] ?? 0); for (let i = 0; i < Math.abs(n); i++) k[n > 0 ? SH[i] : SH[6 - i]] = n > 0 ? 2 : -2; }
  for (const q of s.matchAll(/([_^=])(\/?)([A-Ga-g])/g)) { const a = (q[1] === '=' ? 0 : (q[1] === '_' ? -1 : 1) * (q[2] ? 1 : 2)) as Acc; if (a) k[q[3].toUpperCase()] = a; else delete k[q[3].toUpperCase()]; }
  return k;
}
export function importAbc(src: string): ImportResult {
  let title = '', composer = '', meter: Meter = [4, 4], unit = 0, bpm = 90, beat: [number, number] | undefined, key: Record<string, Acc> = {}, now = key, later: Record<string, Acc> | null = null, body = '', started = false; const out: string[] = [];
  for (const raw of src.replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/(^|[^\\])%.*$/, '$1'), h = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (h && !(started && /[|:]\s*$/.test(line) && !/^[KMLQVwWTC]:/.test(line))) {
      const v = h[2].trim();
      if (h[1] === 'X' && started) break; // only the first tune of a book
      if (h[1] === 'T' && !title) title = v; else if (h[1] === 'C') composer = v;
      else if (h[1] === 'M') { const m: Meter = v === 'C' ? [4, 4] : v === 'C|' ? [2, 2] : (v.split('/').map((x) => x.split('+').reduce((s, y) => s + +y, 0)) as Meter); if (m[0] && m[1]) { if (started) body += ' [M:' + m.join('/') + '] '; else meter = m; } }
      else if (h[1] === 'L') { const [a, b] = v.split('/').map(Number); unit = (4 * TPQ * a) / b; }
      else if (h[1] === 'Q') { const q = /(?:(\d+)\/(\d+)\s*=\s*)?(\d+)/.exec(v.replace(/"[^"]*"/g, '')); if (q) { bpm = +q[3] * (q[1] ? (+q[1] / +q[2]) * 4 : 1); beat = { '1/1': [1, 0], '3/4': [2, 1], '1/2': [2, 0], '3/8': [4, 1], '1/8': [8, 0], '3/16': [8, 1], '1/16': [16, 0] }[q[1] + '/' + q[2]] as [number, number] | undefined; } }
      else if (h[1] === 'K') { if (!started) key = now = keyOf(v); else body += '[K:' + v + '] '; started = true; }
      continue;
    }
    if (started && !/^\s*w:/.test(line)) body += line.replace(/\\$/, '') + ' ';
  }
  if (!started) throw new Error('ليس ملف ABC');
  if (!unit) unit = meter[0] / meter[1] < 0.75 ? 12 : 24;
  const ms: Measure[] = [], flow: Flow[] = []; let m = newMeasure(meter), notes: any[] = [], accs: Record<string, Acc> = {}, rs = false, end: number[] | undefined, broken = 0, trip = 0, i = 0, deco: Deco = {}, way: Flow = {};
  const close = (bar: string) => {
    if (notes.length) {
      groupTriplets(notes); m.notes = notes; m.ticks = notes.reduce((s, n) => s + n.ticks, 0); if (rs) { m.rs = true; rs = false; }
      if (bar.startsWith(':')) m.re = true; if (/\]$/.test(bar) || bar === '|]') m.fin = true; else if (bar === '||') m.dbl = true;
      ms.push(m); flow.push({ ...way, ...(end ? { ending: end } : {}) }); way = {}; if (/[:\]]/.test(bar[0] || '') || bar === '||' || bar === '|]') end = undefined;
      const mt = m.meter; m = newMeasure(mt); if (later) { m.key = later; later = null; } notes = []; accs = {};
    }
    if (bar.endsWith(':')) rs = true;
  };
  const add = (n: any, ticks: number) => { const v = trip > 0 ? [{ ticks: Math.round((ticks * 2) / 3), den: Math.round(192 / ticks), dots: 0, trip: true }] : values(ticks); if (trip > 0) trip--; v.forEach((q, k) => notes.push({ kind: n.rest ? 'r' : 'n', step: n.step, acc: n.acc ?? 0, oct: n.oct, ...q, tie: k < v.length - 1, pick: null, tup: null, ...(k ? {} : n.rest ? (deco.mark === 'fe' ? { mark: 'fe' } : {}) : deco) })); deco = {}; };
  while (i < body.length) {
    const s = body.slice(i); let q: RegExpExecArray | null;
    if ((q = /^\s+/.exec(s))) { i += q[0].length; continue; }
    if ((q = /^!([^!]*)!|^\+([^+]*)\+/.exec(s))) { const w = (q[1] ?? q[2]).trim(); if (DECO[w]) deco = { ...deco, ...DECO[w], ...(DECO[w].hair === 'eh' && deco.hair ? { hair: deco.hair } : {}) }; else if (GOES[w]) way = { ...way, ...GOES[w] }; i += q[0].length; continue; }
    if ((q = /^\{\/?([^}]*)\}/.exec(s))) { const g = [...q[1].matchAll(/([_^=]{0,2})(\/?)([A-Ga-g])([,']*)/g)].slice(-4).map((x) => { const st = x[3].toUpperCase() as Step, oct = 4 + (x[3] >= 'a' ? 1 : 0) + (x[4].match(/'/g) || []).length - (x[4].match(/,/g) || []).length; return { step: st, oct, acc: (x[1] ? (x[1][0] === '=' ? 0 : (x[1][0] === '_' ? -1 : 1) * (x[2] ? 1 : 2)) : accs[st + oct] ?? now[st] ?? 0) as Acc }; }); if (g.length) deco.grace = g; i += q[0].length; continue; }
    if ((q = /^"[^"]*"/.exec(s))) { i += q[0].length; continue; }
    if (s[0] === 'H' && /^H\s*[|:\]]/.test(s)) { const l = notes[notes.length - 1]; if (l) l.mark = 'fe'; i++; continue; } // held at the bar line: the last note
    if (LETTER[s[0]] && /^[.HLMPTuv]\s*[.~HLMOPSTuv!"({\[_^=A-Ga-gzx]/.test(s)) { deco = { ...deco, ...LETTER[s[0]] }; i++; continue; }
    if (s[0] === 'S' || s[0] === 'O') { way = { ...way, ...(s[0] === 'S' ? { segno: true } : { coda: true }) }; i++; continue; }
    if (s[0] === '(' && !/^\(\d/.test(s)) { deco.slur = 'a'; i++; continue; }
    if (s[0] === ')') { const l = notes[notes.length - 1] || ms[ms.length - 1]?.notes.slice(-1)[0]; if (l && l.kind === 'n') l.slur = l.slur === 'a' ? 'az' : 'z'; i++; continue; }
    if ((q = /^\[M:([^\]]*)\]/.exec(s))) { const a = q[1].split('/').map(Number); if (a[0] && a[1]) { m.meter = [a[0], a[1]]; m.meterChange = ms.length > 0; if (!ms.length) meter = m.meter; } i += q[0].length; continue; }
    if ((q = /^\[K:([^\]]*)\]/.exec(s))) { const k = keyOf(q[1]); if (!sameKey(k, now)) { now = k; if (notes.length) later = k; else if (ms.length) m.key = k; else key = k; } i += q[0].length; continue; } // another key from here on
    if ((q = /^\[[A-Za-z]:[^\]]*\]/.exec(s))) { i += q[0].length; continue; }
    if ((q = /^(::|:\|:|:\|\]|:\|{1,2}|\|\]|\|\||\|:|\[\||\|)\s*(\[?([0-9][0-9,-]*))?/.exec(s))) { close(q[1] === '::' ? ':|:' : q[1]); if (q[3]) end = q[3].split(',').map(Number); i += q[0].length; continue; }
    if ((q = /^\[([0-9][0-9,-]*)/.exec(s))) { end = q[1].split(',').map(Number); i += q[0].length; continue; }
    if ((q = /^\((\d)(:\d*)?(:\d*)?/.exec(s))) { if (q[1] === '3') trip = 3; else out.push('مجموعة إيقاعية من ' + q[1] + ' لم تُقرأ بدقة.'); i += q[0].length; continue; }
    if ((q = /^(\[)?((?:[_^=]{0,2}\/?[A-Ga-g][,']*\d*\/*\d*)+)(\])?(\d*)(\/*)(\d*)(-?)/.exec(s)) && (q[1] ? q[3] : true)) {
      let part = s; let len = 0;
      if (q[1]) { len = q[0].length; } // chord: the top note is kept
      const all = [...q[2].matchAll(/([_^=]{0,2})(\/?)([A-Ga-g])([,']*)(\d*)(\/*)(\d*)/g)].map((x) => ({ x, h: 'CDEFGAB'.indexOf(x[3].toUpperCase()) + (x[3] >= 'a' ? 7 : 0) + 7 * ((x[4].match(/'/g) || []).length - (x[4].match(/,/g) || []).length) }));
      const pick = q[1] ? all.sort((a, b) => b.h - a.h)[0].x : /^([_^=]{0,2})(\/?)([A-Ga-g])([,']*)(\d*)(\/*)(\d*)/.exec(part)!;
      if (!q[1]) len = pick[0].length;
      const st = pick[3].toUpperCase() as Step, oct = 4 + (pick[3] >= 'a' ? 1 : 0) + (pick[4].match(/'/g) || []).length - (pick[4].match(/,/g) || []).length, id = st + oct;
      if (pick[1]) accs[id] = (pick[1][0] === '=' ? 0 : (pick[1][0] === '_' ? -1 : 1) * (pick[2] ? 1 : 2)) as Acc;
      const L = q[1] ? [q[4] || pick[5], q[4] ? q[5] : pick[6], q[4] ? q[6] : pick[7]] : [pick[5], pick[6], pick[7]];
      let ticks = (unit * (+L[0] || 1)) / (L[1] ? (L[2] ? +L[2] : Math.pow(2, L[1].length)) : 1);
      i += len; let rest = body.slice(i); const tie = /^\s*-/.exec(rest); if (tie && !q[1]) { i += tie[0].length; rest = body.slice(i); }
      if (broken) { ticks *= broken; broken = 0; }
      const br = /^\s*([<>])/.exec(rest); if (br) { ticks *= br[1] === '>' ? 1.5 : 0.5; broken = br[1] === '>' ? 0.5 : 1.5; i += br[0].length; }
      add({ step: st, oct, acc: accs[id] ?? now[st] ?? 0 }, Math.round(ticks)); if ((tie || (q[1] && q[7])) && notes.length) notes[notes.length - 1].tie = true; continue;
    }
    if ((q = /^([zxZ])(\d*)(\/*)(\d*)/.exec(s))) { if (q[1] === 'Z') add({ rest: true }, (meter[0] * 4 * TPQ) / meter[1]); else add({ rest: true }, Math.round((unit * (+q[2] || 1)) / (q[3] ? (q[4] ? +q[4] : Math.pow(2, q[3].length)) : 1))); i += q[0].length; continue; }
    i++;
  }
  close('|');
  if (!ms.length) throw new Error('لا توجد نغمات في ملف ABC');
  writeFlow(ms, flow); const segs = playOrder(ms, flow);
  return { piece: makePiece({ title: title || 'مقطوعة ABC', composer: composer || undefined, meter, key, bpm: Math.round(bpm), ...(beat ? { beat } : {}), measures: ms, ...(segs ? { formSegs: segs, hasForm: true } : {}) }), info: { kind: 'abc', parts: [{ id: '1', name: title || 'ABC', notes: ms.reduce((s, x) => s + x.notes.length, 0) }], part: '1', notes: out } };
}
