/* The tempo as the sheet changes it: another number of beats, a return to the first one, and the words that let the music slow down or press on.
   What comes out is a factor of the tempo of the piece for every place, so that whoever practises slower hears the same changes, only slower. */
import type { Measure } from './score.ts';

/** A stretch of the music in which the tempo runs evenly from one factor to another. Ticks of the performance. */
export interface Pace { from: number; to: number; a: number; b: number }
export type PaceWord = 'slow' | 'fast' | 'back' | 'first' | 'more' | 'less' | 'double' | 'half';
const RE: [PaceWord, RegExp][] = [
  ['first', /\b(?:tempo\s+(?:primo|i|1)|1\s*(?:er|re|°)?\s*(?:tempo|mouvement|mouvt))\b|السرعة الأولى/i], ['back', /\ba\s*tempo\b|\bin\s+tempo\b|\bau\s+mouv(?:emen)?t\b|(?:ال)?عودة إلى السرعة|بالسرعة الأصلية/i],
  ['double', /\bdoppio\s+movimento\b/i], ['more', /\bpi[uù]\s+(?:mosso|vivo|allegro)\b|\bplus\s+vite\b/i], ['less', /\bmeno\s+mosso\b|\bpi[uù]\s+(?:lento|tranquillo)\b|\bmoins\s+vite\b|\bplus\s+lent\b/i],
  ['slow', /\b(?:rit|ritard|ritardando|riten|ritenuto|rall|rallentando|allarg|allargando|slargando|slent|slentando|calando|morendo|smorzando)\b|\ben\s+ralentissant\b|تباطؤ|يبطئ|تبطيء|إبطاء/i], ['fast', /\b(?:accel|accelerando|string|stringendo|stretto|affrett|affrettando)\b|\ben\s+acc[ée]l[ée]rant\b|تسارع|يسرع|تسريع/i]];
/** What a word over the staff does to the tempo, if anything. */
export const paceWord = (w: string): PaceWord | null => RE.find(([, r]) => r.test(w))?.[0] ?? null;
/** The same for letters that were read from a picture, where l, I, i, 1, ! and | look alike, a letter is seen twice and an accent is lost: "rail." is rall., "Tempo !" is Tempo I. */
export function paceSeen(w: string): PaceWord | null {
  const sure = paceWord(w); if (sure) return sure; const s = w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[l1!|]/g, 'i').replace(/[^a-z ]/g, ' ').replace(/ +/g, ' ').trim(), t = s.replace(/([a-z])\1+/g, '$1');
  return SEEN.find(([, r, twice]) => r.test(twice ? s : t))?.[0] ?? null;
}
/** The last word says that a letter which stands twice is looked at: rai is not rall. */
const SEEN: [PaceWord, RegExp, 1?][] = [['first', /^tempo ?(?:i|primo)$/], ['back', /^.?a ?f?tempo$/], ['more', /^pi[ue]? moso$/], ['less', /^meno moso$/], ['slow', /(?:^|\b(?:poco|moito) ?)rit(?:ar[a-z]{0,2}|ard[a-z]*|en[a-z]*)?$/], ['slow', /(?:^|\b(?:poco|moito) ?)raii(?:en[a-z]*)?$/, 1], ['fast', /(?:^|\b(?:poco|moito) ?)ac?ei(?:er[a-z]*)?$/]];
const HOW = (w: string) => (/\bpoco\b(?!\s+a\s+poco)|قليلا/i.test(w) ? 0.5 : /\bmolto\b|كثيرا/i.test(w) ? 1.4 : 1);

/** The factor at the beginning and at the end of every bar, in the order in which they are written; null when the tempo never changes. */
export function pacesOf(ms: Pick<Measure, 'annot' | 'bpm' | 're' | 'fin' | 'dbl'>[], bpm: number): [number, number][] | null {
  const says = ms.map((m) => m.annot.map((w) => [paceWord(w), w] as const).filter((q) => q[0])), any = (i: number) => !!ms[i].bpm || says[i].length > 0; if (!ms.some((_, i) => any(i))) return null;
  const out: [number, number][] = []; let base = 1, now = 1;
  for (let i = 0; i < ms.length; i++) {
    if (ms[i].bpm) base = now = ms[i].bpm! / Math.max(1, bpm); let run = 0;
    for (const [k, w] of says[i]) { if (k === 'first') base = now = 1; else if (k === 'back') now = base; else if (k === 'more') base = now = now * (1 + 0.15 * HOW(w)); else if (k === 'less') base = now = now * (1 - 0.15 * HOW(w)); else if (k === 'double') base = now = now * 2; else run = (k === 'slow' ? -0.28 : 0.28) * HOW(w); }
    if (!run) { out.push([now, now]); continue; }
    // it lasts until the sheet says something else, or to the end of the part; not longer than eight bars
    let j = i; while (j + 1 < ms.length && !any(j + 1) && !ms[j].re && !ms[j].fin && !ms[j].dbl && j - i < 7) j++; const n = j - i + 1, end = now * (1 + run), from = now; for (let k = 0; k < n; k++) out.push([from + ((end - from) * k) / n, from + ((end - from) * (k + 1)) / n]); now = base; i = j;
  }
  return out;
}
/** The factor at a tick. */
export const speedAt = (P: Pace[] | undefined, k: number): number => { if (!P) return 1; for (const p of P) if (k >= p.from && k < p.to) return p.a + ((p.b - p.a) * (k - p.from)) / (p.to - p.from); return 1; };
/** By how many ticks of the tempo of the piece the music is late at a tick, because it was slowed down; less than nothing where it was pressed on. */
export function drift(P: Pace[] | undefined, k: number): number { let s = 0; if (P) for (const p of P) { if (k <= p.from) break; const L = p.to - p.from, x = Math.min(1, (k - p.from) / L), b = p.a + (p.b - p.a) * x; s += (Math.abs(b - p.a) < 1e-9 ? (L * x) / p.a : (L * x * Math.log(b / p.a)) / (b - p.a)) - L * x; } return s; }
