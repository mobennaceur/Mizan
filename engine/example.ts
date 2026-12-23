/* A short melody for each maqam that goes the way its melodies go: where it begins, where it rests, how it comes down to its tonic.
   It is put together here from the degrees of the maqam; it is no traditional tune and is not presented as one. */
import { type Acc, type Measure, type Meter, type ScoreNote, barTicksOf, pitchSettings, toText } from './score.ts';
import { type Degree, type MaqamInfo, type SysId, type Tonic, degreesOn } from './maqam.ts';

/** Eight bars of four beats. degree:length in eighths; v is the form that goes down, 0 the degree under the tonic, 9 the second above the octave. */
const END = '3:1 2:1 1:1 0:1 1:4', WAYS: Record<string, string> = {
  low5: '1:2 1:1 2:1 3:2 2:1 1:1|2:1 3:1 4:2 5:4|5:1 6:1 5:1 4:1 3:2 4:1 3:1|4:2 6:1 4:1 5:4|5:1 6:1 7:1 8:1 8:2 7v:1 6v:1|7v:1 6v:1 4:1 6v:1 5:4|5:1 4:1 3:2 4:1 3:1 2:2|' + END,
  low4: '1:2 1:1 2:1 3:2 2:1 1:1|2:1 3:1 2:1 3:1 4:4|4:1 5:1 4:1 3:1 2:2 3:1 2:1|3:2 5:1 3:1 4:4|4:1 5:1 6:1 7:1 8:2 7v:1 6v:1|7v:1 6v:1 5v:2 4:4|4:1 5v:1 4:1 3:1 2:2 3:1 2:1|' + END,
  fifth: '5:2 5:1 6:1 5:2 4:1 3:1|4:1 5:1 6:1 4:1 5:4|5:1 6:1 7:1 8:1 7v:2 6v:1 5:1|6v:1 5:1 4:1 6v:1 5:4|5:1 4:1 3:1 4:1 5:2 4:1 3:1|4:1 3:1 2:1 3:1 4:4|4:1 5:1 4:1 3:1 2:2 3:1 2:1|' + END,
  fourth: '4:2 4:1 5:1 4:2 3:1 2:1|3:1 2:1 3:1 5v:1 4:4|4:1 5:1 6:1 7:1 8:2 7v:1 6v:1|7v:1 6v:1 5v:2 4:4|4:1 5v:1 4:1 3:1 2:2 3:1 4:1|3:1 2:1 3:1 5v:1 4:4|4:1 5v:1 4:1 3:1 2:2 3:1 2:1|' + END,
  high5: '8:2 8:1 9:1 8:2 7:1 8:1|9:1 8:1 7:1 9:1 8:4|8:1 7v:1 6v:2 5:1 6v:1 7v:1 6v:1|7v:1 6v:1 4:1 6v:1 5:4|5:1 4:1 3:1 4:1 5:2 4:1 3:1|4:1 3:1 2:1 4:1 5:4|5:1 4:1 3:2 4:1 3:1 2:2|' + END,
  high4: '8:2 8:1 9:1 8:2 7:1 8:1|9:1 8:1 7:1 9:1 8:4|8:1 7v:1 6v:2 5v:1 6v:1 7v:1 6v:1|6v:1 5v:1 3:1 5v:1 4:4|4:1 5v:1 4:1 3:1 2:2 3:1 4:1|3:1 2:1 3:1 5v:1 4:4|4:1 5v:1 4:1 3:1 2:2 3:1 2:1|' + END,
  saba: '1:2 1:1 2:1 3:2 2:1 1:1|2:1 3:1 4:1 2:1 3:4|3:1 4:1 5:2 4:1 3:1 4:1 3:1|4:1 3:1 2:1 4:1 3:4|3:1 4:1 5:1 6:1 6:2 5:1 4:1|5:1 4:1 2:1 4:1 3:4|4:1 3:1 2:2 3:1 2:1 1:2|' + END,
  sikah: '1:2 0:1 1:1 2:1 1:1 2:2|3:1 2:1 1:1 2:1 3:4|3:1 4:1 5:2 4:1 3:1 4:2|5:1 4:1 2:1 4:1 3:4|3:1 4:1 5:1 6:1 6:2 5:1 4:1|5:1 4:1 2:1 4:1 3:4|3:2 4:1 3:1 2:1 1:1 2:2|' + END,
};
export const wayOf = (m: MaqamInfo): string => (m.open === 'high' ? 'high' + m.ghammaz : m.family === 'صبا' ? 'saba' : m.family === 'سيكاه' ? 'sikah' : m.open === 'mid' ? (m.ghammaz === 5 ? 'fifth' : 'fourth') : 'low' + m.ghammaz);
/** The melody on a tonic: its score, and for every note its distance from the tonic in cents, as the tuning system and the player's own changes place it. */
export function exampleOf(m: MaqamInfo, tonic: Tonic, sys: SysId = 'q24', own: number[] = []): { text: string; cents: number[] } {
  const up = degreesOn(m, 'up', tonic, sys, own), dn = degreesOn(m, 'down', tonic, sys, own), meter: Meter = [4, 4], cents: number[] = [], key: Record<string, Acc> = {}; up.slice(0, 7).forEach((d) => { if (d.acc) key[d.step] = d.acc; });
  const at = (w: string): { d: Degree; o: number } => { const k = parseInt(w, 10), D = w.endsWith('v') ? dn : up; return k < 1 ? { d: D[k + 6], o: -1 } : k > 8 ? { d: D[k - 8], o: 1 } : { d: D[k - 1], o: 0 }; };
  const measures = WAYS[wayOf(m)].split('|').map((b): Measure => { const notes = b.split(' ').map((x): ScoreNote => { const [w, l] = x.split(':'), { d, o } = at(w), n = +l; cents.push(d.cents + 1200 * o); return { kind: 'n', step: d.step, acc: d.acc, oct: d.oct + o, ticks: n * 24, den: 8 / n, dots: 0, tie: false, pick: null, tup: null }; }); return { notes, ticks: barTicksOf(meter), rs: false, re: false, fin: false, dbl: false, annot: [], warn: null, meter }; }); measures[measures.length - 1].fin = true;
  return { text: toText({ title: 'مثال من ' + m.ar + ' على ' + up[0].ar, maqam: m.ar, meter, key, bpm: 76, measures, transpose: pitchSettings.transpose }), cents };
}
