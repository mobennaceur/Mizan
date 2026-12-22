/* Arabic maqamat: interval tables in quarter tones, descriptions, and detection of the maqam of a piece. */
import { type Acc, type Piece, type Step, STEP_SEMI, STEP_IDX, AR_STEP, AR_ACC, performance } from './score.ts';

export interface Maqam {
  id: string; ar: string; family: string;
  steps: number[];        // seven intervals in quarter tones, from the tonic up
  ghammaz: number;        // scale degree (1-based) where the second jins starts
  home: [Step, Acc];      // usual tonic as written
  jins: [string, string]; // lower and upper ajnas
  note: string;           // one line on its character, for the coach and the library
}
const M = (id: string, ar: string, family: string, steps: number[], ghammaz: number, home: [Step, Acc], jins: [string, string], note: string): Maqam => ({ id, ar, family, steps, ghammaz, home, jins, note });

export const MAQAMAT: Maqam[] = [
  M('rast', 'راست', 'راست', [4, 3, 3, 4, 4, 3, 3], 5, ['C', 0], ['راست', 'راست'], 'ثالثة وسابعة في منزلة ثلاثة أرباع الصوت'),
  M('rast_nah', 'راست (نهاوند نزولًا)', 'راست', [4, 3, 3, 4, 4, 2, 4], 5, ['C', 0], ['راست', 'نهاوند'], 'صيغة النزول الشائعة، بسي بيمول'),
  M('suznak', 'سوزناك', 'راست', [4, 3, 3, 4, 2, 6, 2], 5, ['C', 0], ['راست', 'حجاز'], 'راست مع حجاز على الخامسة'),
  M('bayati', 'بياتي', 'بياتي', [3, 3, 4, 4, 2, 4, 4], 4, ['D', 0], ['بياتي', 'نهاوند'], 'الدرجة الثانية نصف مخفوضة، وهي مفتاح لونه'),
  M('husayni', 'حسيني', 'بياتي', [3, 3, 4, 4, 3, 3, 4], 5, ['D', 0], ['بياتي', 'بياتي'], 'بياتي يتركز على الخامسة'),
  M('shuri', 'بياتي شوري', 'بياتي', [3, 3, 4, 2, 6, 2, 4], 4, ['D', 0], ['بياتي', 'حجاز'], 'بياتي مع حجاز على الرابعة'),
  M('saba', 'صبا', 'صبا', [3, 3, 2, 6, 2, 4, 4], 3, ['D', 0], ['صبا', 'حجاز'], 'الرابعة مخفوضة، فتقترب من الثالثة'),
  M('hijaz', 'حجاز', 'حجاز', [2, 6, 2, 4, 2, 4, 4], 4, ['D', 0], ['حجاز', 'نهاوند'], 'مسافة صوت ونصف بين الثانية والثالثة'),
  M('hijaz_rast', 'حجاز (راست على الرابعة)', 'حجاز', [2, 6, 2, 4, 3, 3, 4], 4, ['D', 0], ['حجاز', 'راست'], 'صيغة الصعود الشائعة'),
  M('hijazkar', 'حجازكار', 'حجاز', [2, 6, 2, 4, 2, 6, 2], 5, ['C', 0], ['حجاز', 'حجاز'], 'حجازان على القرار والخامسة'),
  M('zanjaran', 'زنجران', 'حجاز', [2, 6, 2, 4, 4, 2, 4], 4, ['C', 0], ['حجاز', 'عجم'], 'حجاز مع عجم على الرابعة'),
  M('nahawand', 'نهاوند', 'نهاوند', [4, 2, 4, 4, 2, 4, 4], 5, ['C', 0], ['نهاوند', 'كرد'], 'أقرب المقامات إلى السلم الصغير'),
  M('nahawand_h', 'نهاوند (حجاز على الخامسة)', 'نهاوند', [4, 2, 4, 4, 2, 6, 2], 5, ['C', 0], ['نهاوند', 'حجاز'], 'صيغة الصعود بحساس مرفوع'),
  M('nawaathar', 'نوا أثر', 'نوا أثر', [4, 2, 6, 2, 2, 6, 2], 5, ['C', 0], ['نوا أثر', 'حجاز'], 'الرابعة مرفوعة'),
  M('nikriz', 'نكريز', 'نوا أثر', [4, 2, 6, 2, 4, 2, 4], 5, ['C', 0], ['نكريز', 'نهاوند'], 'رابعة مرفوعة مع خامسة وسادسة طبيعيتين'),
  M('ajam', 'عجم', 'عجم', [4, 4, 2, 4, 4, 4, 2], 5, ['B', -2], ['عجم', 'عجم'], 'أقرب المقامات إلى السلم الكبير'),
  M('jiharkah', 'جهاركاه', 'عجم', [4, 4, 2, 4, 4, 3, 3], 5, ['F', 0], ['جهاركاه', 'راست'], 'عجم بسابعة نصف مخفوضة'),
  M('kurd', 'كرد', 'كرد', [2, 4, 4, 4, 2, 4, 4], 4, ['D', 0], ['كرد', 'نهاوند'], 'نصف صوت بعد القرار، بلا أرباع'),
  M('sikah', 'سيكاه', 'سيكاه', [3, 4, 4, 3, 3, 4, 3], 3, ['E', -1], ['سيكاه', 'راست'], 'يبدأ من درجة نصف مخفوضة'),
  M('huzam', 'هزام', 'سيكاه', [3, 4, 2, 6, 2, 4, 3], 3, ['E', -1], ['سيكاه', 'حجاز'], 'سيكاه مع حجاز على الثالثة'),
  M('iraq', 'عراق', 'سيكاه', [3, 4, 3, 3, 4, 4, 3], 3, ['B', -1], ['سيكاه', 'بياتي'], 'سيكاه مع بياتي على الثالثة'),
];
export const maqamById = (id: string) => MAQAMAT.find((m) => m.id === id) || null;

const PRIOR: Record<string, number> = {
  rast: 1, bayati: 1, hijaz: 1, nahawand: 1, ajam: 0.95, kurd: 0.95, saba: 0.95, sikah: 0.8, huzam: 0.9, husayni: 0.75, shuri: 0.7, suznak: 0.7,
  rast_nah: 0.85, hijaz_rast: 0.85, hijazkar: 0.75, zanjaran: 0.5, nahawand_h: 0.9, nawaathar: 0.65, nikriz: 0.7, jiharkah: 0.55, iraq: 0.55,
};
/** Quarter-tone pitch class of a written note, 0..23, C = 0. */
export const qpc = (step: Step, acc: Acc): number => (((STEP_SEMI[step] * 2 + acc) % 24) + 24) % 24;
const STEPS: Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
/** Spelling of the quarter-tone class q on staff degree `deg` steps above the tonic letter. */
export function spellPc(q: number, tonic: Step, deg: number): { step: Step; acc: Acc; ar: string } {
  const step = STEPS[(STEP_IDX[tonic] + deg) % 7];
  let a = q - STEP_SEMI[step] * 2; a = ((a % 24) + 24) % 24; if (a > 12) a -= 24;
  const acc = Math.max(-2, Math.min(2, a)) as Acc;
  return { step, acc, ar: AR_STEP[step] + (AR_ACC[String(acc)] ? ' ' + AR_ACC[String(acc)] : '') };
}
/** The seven degrees of a maqam on a given tonic. */
export function degrees(m: Maqam, tonic: [Step, Acc] = m.home) {
  let q = qpc(tonic[0], tonic[1]);
  return m.steps.map((_, i) => { if (i) q = (q + m.steps[i - 1]) % 24; return { q, ...spellPc(q, tonic[0], i) }; });
}

export interface MaqamGuess { maqam: Maqam; tonic: { step: Step; acc: Acc; ar: string }; score: number; fit: number; used: number }

/** Ranks the maqamat for a piece from the pitches used, their weight in time, the closing note and the key signature. */
export function detectMaqam(piece: Piece): MaqamGuess[] {
  const perf = performance(piece, { mode: 'full' });
  if (!perf.events.length) return [];
  const H = new Float64Array(24), names = new Map<number, { step: Step; acc: Acc }>();
  let tot = 0;
  perf.events.forEach((e) => { const q = qpc(e.step, e.acc); H[q] += e.dur; tot += e.dur; names.set(q, { step: e.step, acc: e.acc }); });
  // written degrees never played still say something through the key signature
  const played = new Set(perf.events.map((e) => e.step));
  const K = new Float64Array(24);
  STEPS.forEach((s) => { if (!played.has(s)) K[qpc(s, (piece.key[s] || 0) as Acc)] = 1; });
  const last = perf.events[perf.events.length - 1], lastQ = qpc(last.step, last.acc);
  const once = performance(piece, { mode: 'once' }).events;
  const lastOnceQ = once.length ? qpc(once[once.length - 1].step, once[once.length - 1].acc) : lastQ;
  const out: MaqamGuess[] = [];
  names.forEach((nm, q0) => {
    const endHere = q0 === lastQ || q0 === lastOnceQ;
    if (!endHere && H[q0] / tot < 0.08) return;
    MAQAMAT.forEach((m) => {
      const deg = degrees(m, [nm.step, nm.acc]);
      const set = new Map(deg.map((d, i) => [d.q, i]));
      let inn = 0, out_ = 0, keyIn = 0, keyOut = 0;
      for (let q = 0; q < 24; q++) {
        if (H[q]) { if (set.has(q)) inn += H[q]; else out_ += H[q]; }
        if (K[q]) { if (set.has(q)) keyIn++; else keyOut++; }
      }
      const fit = inn / tot;
      const used = deg.filter((d) => H[d.q] > 0).length;
      // the lower jins carries the colour: its degrees must be present
      const low = deg.slice(0, m.ghammaz).filter((d) => H[d.q] > 0).length / m.ghammaz;
      const gh = H[deg[m.ghammaz - 1].q] / tot;
      const score = fit * 1.2 - (out_ / tot) * 1.6 + (q0 === lastQ ? 0.42 : 0) + (q0 === lastOnceQ ? 0.18 : 0)
        + low * 0.35 + Math.min(0.12, gh * 0.4) + (keyIn - keyOut * 1.5) * 0.07 + (PRIOR[m.id] || 0.5) * 0.12;
      out.push({ maqam: m, tonic: { step: nm.step, acc: nm.acc, ar: AR_STEP[nm.step] + (AR_ACC[String(nm.acc)] ? ' ' + AR_ACC[String(nm.acc)] : '') }, score, fit, used });
    });
  });
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, 6);
}
/** Confidence 0..1 from the lead over the best rival of another family. */
export function maqamConfidence(g: MaqamGuess[]): number {
  if (!g.length) return 0;
  const rival = g.find((x) => x.maqam.family !== g[0].maqam.family || x.tonic.step !== g[0].tonic.step);
  const lead = rival ? g[0].score - rival.score : 0.5;
  return Math.max(0, Math.min(1, (g[0].fit - 0.75) * 2 + lead * 1.6)) * Math.min(1, g[0].used / 5);
}
