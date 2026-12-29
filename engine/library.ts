/* The sheets that come with the app: how a sheet is described, on which instruments it can be played, how hard it is, and how one is found.
   Every group is worked out from the notes or stands in the collection itself. The sheets are built by tools/library.ts. */
import { type Piece, type Step, writtenCents } from './score.ts';
import { MAQAMS } from './maqam.ts';

export type Instr = 'oud' | 'violin' | 'qanun' | 'nay' | 'piano' | 'guitar';
export const INSTR: { id: Instr; ar: string; /** what has to hold for it */ say: string }[] = [
  { id: 'oud', ar: 'عود', say: 'النغمات كلها على أوتار العود المعتادة، حتى جواب الجهاركاه' },
  { id: 'qanun', ar: 'قانون', say: 'لا تنزل عن اليكاه ولا تعلو على جواب السيكاه' },
  { id: 'violin', ar: 'كمان', say: 'لا تنزل عن اليكاه، وهو الوتر الغليظ في الكمان المشدود على صول' },
  { id: 'nay', ar: 'ناي', say: 'مداها لا يتجاوز ديوانين وربعاً، على ناي يناسب طبقتها' },
  { id: 'piano', ar: 'بيانو', say: 'لا أرباع فيها' }, { id: 'guitar', ar: 'كيتار', say: 'لا أرباع فيها، ومداها على الكيتار' },
];
const at = (s: Step, o: number) => writtenCents({ step: s, oct: o, acc: 0 });
/** The instruments a melody can be played on as it is written, from its range and its quarter tones alone. The oud and the guitar sound an octave under what is written. */
export function instruments(p: Piece): Instr[] {
  const N = p.measures.flatMap((m) => m.notes).filter((n) => n.kind === 'n'); if (!N.length) return []; const C = N.map(writtenCents), lo = Math.min(...C), hi = Math.max(...C), quarter = N.some((n) => Math.abs(n.acc || 0) % 2 === 1), out: Instr[] = [];
  if (lo >= at('C', 3) && hi <= at('F', 6)) out.push('oud'); if (lo >= at('G', 3) && hi <= at('E', 6)) out.push('qanun', 'violin'); if (hi - lo <= 2700) out.push('nay'); if (!quarter) { out.push('piano'); if (lo >= at('E', 3) && hi <= at('B', 5)) out.push('guitar'); } return out;
}
/** The four classes of difficulty, on the same borders as the five words the app has for a piece: the two easiest are one class here. */
export type Rank = 1 | 2 | 3 | 4; export const RANKS = ['', 'مبتدئ', 'متوسط', 'متقدم', 'احترافي'];
export const rankOf = (level: number): Rank => (level <= 2 ? 1 : level === 3 ? 2 : level === 4 ? 3 : 4);

export interface Person { ar: string; tr: string; y: string }
export interface Sheet {
  id: string; title: string; /** the name as the collection writes it, in Turkish letters, where it has one */ tr?: string; /** under what name an Arab player may know the tune */ also?: string;
  form: string; /** the maqam of the app */ maq: string; /** the Turkish maqam, by its Arabic name */ mak: string; on: string; usul: string; by: string; bpm: number; level: number; points: number; bars: number; secs: number; inst: Instr[]; text: string;
}
export interface Shelf { v: number; source: { ar: string; url: string; licence: string; licenceUrl: string; cite: string }; forms: Record<string, string>; people: Record<string, Person>; items: Sheet[] }
export interface Want { q: string; inst: Instr | ''; maq: string; rank: 0 | Rank; form: string }
export const ALL: Want = { q: '', inst: '', maq: '', rank: 0, form: '' };
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0655\u0640\u0670'’‘]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ı/g, 'i').replace(/(^|\s)ال(?=\S{2})/g, '$1').toLowerCase().trim();
/** Everything a sheet can be found by. */
const words = (s: Sheet, b: Shelf): string => plain([s.title, s.tr || '', s.also || '', s.mak, MAQAMS.find((m) => m.id === s.maq)?.ar || '', b.forms[s.form] || '', s.usul, b.people[s.by]?.ar || '', b.people[s.by]?.tr || '', RANKS[rankOf(s.level)]].join(' '));
export const find = (b: Shelf, w: Want, but?: keyof Want): Sheet[] => { const Q = plain(w.q).split(/\s+/).filter(Boolean), on = (k: keyof Want) => k !== but && !!w[k]; return b.items.filter((s) => (!on('inst') || s.inst.includes(w.inst as Instr)) && (!on('maq') || s.maq === w.maq) && (!on('rank') || rankOf(s.level) === w.rank) && (!on('form') || s.form === w.form) && (but === 'q' || !Q.length || (() => { const t = words(s, b); return Q.every((q) => t.includes(q)); })())); };
/** What can still be chosen, with how many sheets each choice would leave. */
export function choices<K extends 'inst' | 'maq' | 'rank' | 'form'>(b: Shelf, w: Want, k: K): { id: string; n: number }[] {
  const n = new Map<string, number>(), L = find(b, w, k); for (const s of L) for (const v of k === 'inst' ? s.inst : [k === 'maq' ? s.maq : k === 'rank' ? String(rankOf(s.level)) : s.form]) n.set(v, (n.get(v) || 0) + 1); return [...n].map(([id, c]) => ({ id, n: c }));
}
/** Sheets for a player: a little above what he can do now, first the ones in the maqam that needs work, and never two of one form when others are as near. can: what he masters, on the scale of difficulty from 0 to 100. */
export function fits(b: Shelf, o: { can: number; maq?: string | null; have?: Set<string>; inst?: Instr; n?: number }): { s: Sheet; why: 'maqam' | 'level' }[] {
  const L = b.items.filter((s) => !o.have?.has(s.id) && s.inst.includes(o.inst || 'oud') && s.points <= o.can + 14).map((s) => ({ s, d: Math.abs(s.points - (o.can + 5)), same: !!o.maq && s.maq === o.maq })).sort((x, y) => x.d - y.d || x.s.id.localeCompare(y.s.id)), out: { s: Sheet; why: 'maqam' | 'level' }[] = [], n = o.n || 3;
  const first = L.find((x) => x.same && x.d <= 14); if (first) out.push({ s: first.s, why: 'maqam' }); for (const x of L) { if (out.length >= n) break; if (out.some((q) => q.s.id === x.s.id || (q.s.form === x.s.form && L.some((z) => z.d <= x.d + 4 && !out.some((w) => w.s.form === z.s.form || w.s.id === z.s.id))))) continue; out.push({ s: x.s, why: 'level' }); } return out;
}
