/* Which rhythm suits a piece, at what speed, and why.
   It goes by the melody first: where its phrases begin and come to rest, which tones it leans on and holds, where it runs on, whether it sings or dances (melos.ts). A melody that was made on a cycle holds its tones where the strokes of the cycle ring, runs on
   where they are quick, and begins its phrases at a stroke. That is laid beside every cycle of the meter, phrase by phrase, and what it is worth was learned from pieces whose rhythm is known. Then come what the sheet or the title names, the tempo, if one is
   written, and how common a cycle is; that last one decides only where the melody does not. Where nothing decides it is said, and several are offered.
   How often it is right, and on what it was learned and tested: docs/ARCHITECTURE.md. */
import { type Melos, danceOf, melosOf } from './melos.ts';
import { type Meter, type Piece, TPQ, barTicksOf, performance } from './score.ts';
import { type Iqa, type Region, type Source, allRhythms, baseId, cycleTicks, foldName, fromQuarterBpm, plain, slotTick, stretch, toQuarterBpm, widthsOf } from './iqa.ts';

/** What the player says about the character of a piece. It stands above the tempo, and helps most where the sheet gives none. */
export type Feel = 'calm' | 'mid' | 'lively';
export const FEELS: { id: Feel; ar: string }[] = [{ id: 'calm', ar: 'هادئ' }, { id: 'mid', ar: 'متوسط' }, { id: 'lively', ar: 'راقص' }];
/** said: the title or the sheet names it. only: the library has no other for this meter. likely: it stands clearly before the others. open: several suit the piece as well. */
export type Sure = 'said' | 'only' | 'likely' | 'open';
export interface RhythmFit { rhythm: Iqa; /** its share of what speaks for all of them, 0 to 1 */ p: number; /** for the player, the most telling first */ reasons: string[]; /** how far the melody speaks for it, in natural logarithms: 0 for a melody as most are, 1 for one that is found on it nearly three times as often */ like: number }
export interface Suits {
  /** every cycle that goes with the meter, best first */ fits: RhythmFit[]; /** the few that are worth hearing: each name once, and not only those that strike at the same places */ few: RhythmFit[];
  sure: Sure; /** on what the first place rests, in words */ basis: string; /** the melody speaks for the first one rather than for the others */ speaks: boolean;
  /** what was heard in the melody, one short sentence for each thing */ read: string[]; /** how many phrases go with the first one more than with the next kind, and how many there are */ agree: [number, number]; /** the tempo at which it is proposed, in quarter notes a minute: the written one, or, where none is written, what is usual for the rhythm and the character */ bpm: number;
}

/** How common a cycle is among those of its meter, from 0 to 1: a teacher's estimate, not a measurement. It decides only where the piece itself does not. */
const COMMON: Record<string, number> = {
  maqsum: 1, baladi: 0.6, masmudi_saghir: 0.5, wahda: 1, saidi: 0.5, nawari: 0.3, chobi: 0.12, bambi: 0.12, sunbati: 0.15, zaffa: 0.1, malfuf: 0.6, laff: 0.25, ayyub: 0.55, fallahi: 0.5, khaliji: 0.25, karachi: 0.12, fox: 0.3,
  masmudi_kabir: 0.7, wahda_kabira: 0.5, chiftetelli: 0.3, mukhammas_arabi: 0.12, waltz: 0.6, samai_darij: 0.6, yuruk: 0.9, sankin: 0.8, sudasi: 0.25, samai_thaqil: 1, jurjina: 0.7, samai_aqsaq: 0.12, aqsaq: 0.8, dawr_hindi: 0.8, nawakht: 0.6, thurayya: 0.7, samai_tayir: 0.6, saraband: 0.3, aghar_aqsaq: 0.5, nim_rawan: 0.2,
};
/** The rhythms that are at home in calm singing, and those that belong to the dance. c: from song (-1) to dance (1), as the player says, or as the melody shows. */
const AIR: Record<string, Feel> = Object.fromEntries([...'wahda wahda_kabira sunbati masmudi_saghir masmudi_kabir chiftetelli samai_thaqil samai_darij sankin aghar_aqsaq tn_btayhi tn_dkhul dz_btayhi dz_msaddar ma_btayhi'.split(' ').map((id) => [id, 'calm']), ...'saidi malfuf laff nawari chobi karachi fallahi khaliji bambi zaffa fox waltz sudasi jurjina samai_tayir tn_fazzani tn_bounawara tn_barwal dz_allaoui dz_rai ma_chaabi ma_ahwash'.split(' ').map((id) => [id, 'lively'])]) as Record<string, Feel>, airOf = (r: Iqa, c: number): number => { const a = AIR[baseId(r.id)]; return a ? (a === 'lively' ? 0.7 : -0.7) * c : 0; };
const FAR: Record<Region, number> = { mashriq: 1, muwashshah: 1, mine: 1, tunisia: 0.3, algeria: 0.25, morocco: 0.25 }, OFTEN: Record<Source, number> = { doc: 1, meter: 0.9, draft: 0.5, user: 1 };
const commonOf = (r: Iqa): number => (r.region === 'mine' ? 0.6 : (COMMON[baseId(r.id)] ?? 0.35 * FAR[r.region])) * OFTEN[r.src];

/* ---------- what the sheet says ---------- */
/** Words that name a rhythm, and forms that are written on one (those say less: a samai has a last part in another meter). Only whole words count. Those that also mean something else, such as «وحدة», «بلدي» or «أيوب», count only after a word that says a rhythm is meant. */
const IQ = '(?:ايقاع|وزن|ضرب|رقص|iqa|rhythm) ';
const FORMS: [string, string[]][] = [['سماعي|samai|semai|semaisi|samaei', ['samai_thaqil', 'samai_darij', 'yuruk', 'samai_tayir']], ['لونغا|لونجا|لونقا|longa', ['fox', 'malfuf', 'ayyub']]];
const NAMES: [string, string[]][] = [
  ['سماعي ثقيل|sama[iy]* thaq\\w*', ['samai_thaqil']], ['سماعي دارج', ['samai_darij']], ['سماعي (?:طاير|طائر|سريع)', ['samai_tayir']], ['سربند', ['saraband']], ['سماعي اقصاق', ['samai_aqsaq']], ['سنكين|سنگين|sengin', ['sankin']], ['يورك|يوروك|yuruk', ['yuruk']],
  ['مارش|march|بولكا|polka|فوكس|foxtrot', ['fox']], ['فالس|waltz|valse|vals', ['waltz']], ['مقسوم|maqs[ou]*m|maksoum|duyek', ['maqsum']], [IQ + '(?:بلدي|baladi)', ['baladi']], ['صعيدي|' + IQ + 'sa[iy]*di', ['saidi']], ['مصمودي|masmoudi|masmudi', ['masmudi_kabir', 'masmudi_saghir']],
  [IQ + '(?:وحده|wah?da)', ['wahda', 'wahda_kabira']], ['ملفوف|malfou?f|' + IQ + 'لف', ['malfuf']], [IQ + '(?:ايوب|ayy?ou?b)', ['ayyub']], ['فلاحي|fellahi|fallahi', ['fallahi']], ['خليجي|khali[jg]i|khaleeji', ['khaliji']],
  ['دبكه|نواري|dabke', ['nawari', 'sudasi', 'chobi']], ['زفه|zaffa', ['zaffa']], ['جوبي|chobi', ['chobi']], ['جورجينا|curcuna|jurjina', ['jurjina']], ['اقصاق|aksak', ['aqsaq', 'aghar_aqsaq']], ['دور هندي|devri? ?hindi', ['dawr_hindi']], ['نواخت|نوخت|nawakht', ['nawakht']],
  ['شفتتلي|ci?h?iftetelli', ['chiftetelli']], ['فزاني|fezzani', ['tn_fazzani']], ['سعداوي', ['tn_saadaoui']], ['بطايحي', ['tn_btayhi', 'dz_btayhi', 'ma_btayhi']], ['برول|براول', ['tn_barwal']], ['كناوه|gnawa', ['ma_gnawa']], ['بروالي|berwali', ['dz_berwali']],
];
const SAID = [...NAMES.map(([w, ids]) => ({ re: new RegExp(' (' + w + ') '), ids, rhythm: true })), ...FORMS.map(([w, ids]) => ({ re: new RegExp(' (' + w + ') '), ids, rhythm: false }))];
/** The first name of a rhythm, or of a form, in the title or among the words of the sheet, as it is written there. */
export function namedIn(p: Piece): { ids: string[]; word: string; rhythm: boolean; title: boolean } | null {
  const L: [string, boolean][] = [[p.title, true], ...[...new Set(p.measures.flatMap((m) => m.annot))].map((a): [string, boolean] => [a, false])];
  for (const [t, title] of L) {
    const own = (t || '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean), line = ' ' + own.map((w) => foldName(w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC'))).join(' ') + ' ';
    for (const { re, ids, rhythm } of SAID) { const m = re.exec(line); if (!m) continue; const at = line.slice(0, m.index + 1).split(' ').length - 2; return { ids, word: own.slice(at, at + m[1].split(' ').length).join(' '), rhythm, title }; }
  }
  return null;
}

/* ---------- which cycles are asked ---------- */
/** Meters in which a cycle is also written in notes half or twice as long. */
const ALSO: Record<string, string[]> = { '4/4': ['2/4', '8/4'], '5/8': ['5/4', '5/16'], '7/8': ['7/4', '7/16'], '9/8': ['9/4', '9/16'], '10/8': ['10/4', '10/16'], '6/8': ['6/4'] };
const isComp = ([n, d]: Meter) => d >= 8 && n > 3 && n % 3 === 0;
export function candidates(meter: Meter, region?: Region): Iqa[] {
  const bt = barTicksOf(meter), comp = isComp(meter), nine = meter[0] === 9, name = meter.join('/'), out: Iqa[] = [], far: Iqa[] = [];
  for (const r of allRhythms()) {
    if (r.audio || (region && r.region !== region)) continue; const three = r.beat === 72; if (nine ? three : three !== comp) continue;
    const x = cycleTicks(r) / bt; if (x === 1 || x === 2 || (x === 0.5 && (meter[0] % 4 === 0 || (comp && meter[0] === 12) || meter[0] === 14))) out.push(r); else if (Number.isInteger(x) || Number.isInteger(1 / x)) far.push(r);
    for (const k of widthsOf(r)) if (k !== 1 && ALSO[r.meter.join('/')]?.includes(name)) { const w = stretch(r, k); if (cycleTicks(w) === bt) out.push(w); }
  }
  if (nine && meter[1] === 8 && out.length) out.push(plain(meter)); // three times three, which has no name of its own here
  return out.length ? out : far.length && !comp && meter[0] % 2 === 0 ? far : [plain(meter)];
}

/* ---------- the melody ---------- */
/** What a melody does at a place of its bar, whatever its rhythm. In turn: a tone that lasts begins there; one that another follows at once; the weight of those that last; a phrase begins there; a phrase comes to rest there. The first three in a bar, the last two in a phrase.
    Mean and spread between pieces, over 31 cycles that count alike. Places: 0 the first of the bar, 1 its half, 2 another beat, 3 between beats; in a compound bar 4 a beat, 5 inside one; 6 where beats of two and three are joined, any but the first. */
const DOES: [number[], number[]][] = [[[0.47, 0.44, 0.26, 0.61, 0.18], [0.24, 0.24, 0.15, 0.27, 0.19]], [[0.43, 0.46, 0.23, 0.04, 0.25], [0.2, 0.21, 0.12, 0.08, 0.21]], [[0.28, 0.47, 0.15, 0.06, 0.16], [0.19, 0.2, 0.12, 0.13, 0.16]], [[0.06, 0.47, 0.03, 0.06, 0.05], [0.11, 0.21, 0.08, 0.12, 0.12]], [[0.3, 0.61, 0.2, 0.04, 0.34], [0.22, 0.24, 0.16, 0.14, 0.32]], [[0.08, 0.53, 0.05, 0.01, 0.1], [0.18, 0.23, 0.11, 0.08, 0.2]], [[0.14, 0.57, 0.08, 0.04, 0.12], [0.18, 0.24, 0.12, 0.13, 0.18]]];
/** What one spread more of each of the five is worth, in natural logarithms (JOIN times as much where beats are joined, for there the grouping itself is heard), where the cycle has: a stroke that rings on; one that another follows at once; the empty place after a stroke; an empty place further on. */
const WORTH = [[0.27, -0.16, -0.06, -0.05], [-0.01, -0.22, -0.07, 0.3], [0.31, -0.1, -0.12, -0.09], [0.13, 0.08, 0.06, -0.27], [0.15, 0.12, -0.12, -0.15]];
/** Cycles whose tak is free. The wahda is one low stroke, and the melody has the bar to itself: it goes with the strokes as they are written, or on the beats, as in songs on the Turkish sofyan, which has the same single low stroke. */
const FREE: Record<string, string> = { wahda: 'D...T.T.' };
/** How many notes a melody has says nothing about where they stand: only the difference between the places is kept. */
const level = (a: number[]) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return a.map((x) => x - m); };
interface Ear { win: number; g: number; /** kind of every place in the window */ kind: number[]; /** for each of the five and each place: how many spreads above or below what is usual */ z: number[][]; /** the same for one phrase alone */ by: number[][][]; bars: number }
/** Beats of two and three joined in one bar, in eighths or in quarters. */
const joins = ([n, d]: Meter) => n > 4 && !isComp([n, d]) && (d >= 8 ? n % 4 !== 0 : n % 2 === 1 || n === 10 || n === 14), JOIN = 1.7;
const kinds = (m: Meter, g: number, win: number): number[] => { const bt = barTicksOf(m), n = Math.round(bt / g), joined = joins(m); return Array.from({ length: Math.round(win / g) }, (_, k) => { const i = k % n; return i === 0 ? 0 : isComp(m) ? ((i * g) % 72 === 0 ? 4 : 5) : joined ? 6 : n % 8 === 0 && i % 4 === 0 ? 1 : i % 2 === 0 ? 2 : 3; }); };
/** Listens to a melody: what it does at every place of a window of one bar or two. */
function hear(m: Melos, meter: Meter, origin: number, win: number, g: number): Ear {
  const bt = barTicksOf(meter), n = Math.round(bt / g), w = Math.round(win / bt), N = Math.max(1, Math.ceil((m.total - origin) / bt - 1e-6)), on = Array.from({ length: N + 1 }, () => new Float64Array(n).fill(-1)), some = new Uint8Array(N), kind = kinds(meter, g, win);
  for (const q of m.notes) { const t = q.t - origin; for (let b = Math.max(0, Math.floor(t / bt + 1e-6)); b < N && b * bt < t + q.d - 1; b++) some[b] = 1; if (t < -1) continue; const k = Math.round(t / g), b = Math.floor(k / n); if (b < N && Math.abs(t - k * g) <= 3) on[b][k - b * n] = q.w; }
  const five = (bars: number[], F: { a: number; b: number }[]): { X: number[][]; bn: number[]; } => { const X = Array.from({ length: 5 }, () => new Array(w * n).fill(0)), bn = new Array(w).fill(0); for (const b of bars) { const h = b % w; bn[h]++; for (let s = 0; s < n; s++) { const x = on[b][s]; if (x < 0) continue; const y = s + 1 < n ? on[b][s + 1] : on[b + 1][0]; if (y < 0) { X[0][h * n + s]++; X[2][h * n + s] += x; } else X[1][h * n + s]++; } } for (const f of F) { for (const [o, t] of [[3, f.a], [4, f.b]]) { const k = Math.floor((t - origin) / g + 1e-3), c = ((k % (w * n)) + w * n) % (w * n); X[o][c]++; } } return { X, bn }; };
  const P = m.phrases.map((f) => ({ a: f.t0, b: m.notes[f.b].t })), full = Array.from({ length: N }, (_, b) => b).filter((b) => some[b]), scale = ({ X, bn }: ReturnType<typeof five>, np: number, own: boolean): number[][] => X.map((row, o) => level(row.map((x, i) => { const [M, S] = DOES[kind[i]], c = o < 3 ? bn[Math.floor(i / n)] : np / w; if (!c) return 0; const v = M[o] * (o === 2 ? 0.55 - M[o] : 1 - M[o]); return clamp(((x / c - M[o]) / S[o]) * (own ? 1 : 1 / (1 + Math.max(0.004, v) / c / S[o] ** 2)), -3, own ? 9 : 3); }))); // what a few bars show is believed less
  return { win, g, kind, z: scale(five(full, P), P.length, false), bars: full.length, by: m.phrases.map((f) => { const a = Math.max(0, Math.floor((f.t0 - origin) / bt + 1e-6)), b = Math.min(N - 1, Math.floor((m.notes[f.b].t - origin) / bt + 1e-6)); return scale(five(Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i).filter((x) => some[x]), [{ a: f.t0, b: m.notes[f.b].t }]), 1, true); }) };
}
/** What each place of the window is in a cycle: 0 a stroke that rings on, 1 one that another follows at once, 2 the empty place after a stroke, 3 further on. And the stroke itself. */
function cells(r: Iqa, win: number, g: number, free = ''): { c: number[]; at: string[] } {
  const n = Math.round(win / g), at = new Array(n).fill(''), bones = free || r.base.replace(/TTT/g, 'T.T'), C = cycleTicks(r); for (let c = 0; c * C < win; c++) for (let i = 0; i < bones.length; i++) if (strongLetter(bones[i])) { const t = c * C + slotTick({ ...r, swing: 0.5 }, i), k = Math.round(t / g); if (k < n && Math.abs(t - k * g) < 1) at[k] = bones[i]; }
  return { at, c: at.map((x, i) => (x ? (at[(i + 1) % n] ? 1 : 0) : at[(i + n - 1) % n] ? 2 : 3)) };
}
const strongLetter = (c: string) => c >= 'A' && c <= 'Z', clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const says = (z: number[][], c: number[], per: number): number => { let s = 0; for (let o = 0; o < 5; o++) for (let i = 0; i < c.length; i++) s += z[o][i] * WORTH[o][c[i]]; return s / per; };
function weigh(ev: { tick: number; dur: number }[], origin: number, win: number, g: number): number[] { const n = Math.round(win / g), W = Array(n).fill(0); for (const e of ev) { const q = (((e.tick - origin) % win) + win) % win, i = Math.round(q / g); if (Math.abs(q - i * g) <= 3) W[i % n] += Math.min(e.dur, 96) / 24; } return W; }

/* ---------- in words ---------- */
const ORD = ['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة', 'الحادية عشرة', 'الثانية عشرة', 'الثالثة عشرة', 'الرابعة عشرة'];
const phr = (n: number) => (n === 1 ? 'جملة واحدة' : n === 2 ? 'جملتان' : n <= 10 ? n + ' جمل' : n + ' جملة'), inPhr = (n: number) => (n === 2 ? 'جملتين' : phr(n)), barsAr = (n: number) => (n === 1 ? 'مازورة واحدة' : n === 2 ? 'مازورتين' : n <= 10 ? n + ' مازورات' : n + ' مازورة');
/** The place where the melody speaks most clearly for one cycle against another: what it does there, and which stroke stands there. Null where no single place stands out. */
function telling(E: Ear, r: Iqa, A: { c: number[]; at: string[] }, B: { c: number[] }, meter: Meter, wide: boolean): string | null {
  if (baseId(r.id) === 'wahda' && !A.at[3]) return 'لحنها يقف على النبضات ولا يتكئ بينها، فيكفيه دم واحد في أول المازورة';
  const all = A.c.length, bn = Math.round(barTicksOf(meter) / E.g), n = wide ? all : bn, sum = (d: number[]) => d.reduce((x, y) => x + y, 0), far = (o: number, i: number) => { let z = 0; for (let k = i; k < all; k += n) z += E.z[o][k]; return z; }, D = Array.from({ length: n }, (_, i) => [0, 1, 2, 3, 4].map((o) => far(o, i) * (WORTH[o][A.c[i]] - WORTH[o][B.c[i]]))), S = D.map((d, i) => (A.at[i] ? sum(d) + (A.at[(i + 1) % n] ? 0 : sum(D[(i + 1) % n])) : -9)), k = S.indexOf(Math.max(...S)), d = D[k]; if (S[k] < (0.35 * all) / n) return null;
  const long = d[0] + d[2], o = d[3] > long && d[3] >= d[4] && far(3, k) > 0 ? 3 : d[4] > long && far(4, k) > 0 ? 4 : far(0, k) + far(2, k) > 0 ? 0 : -1; if (o < 0) return null; const beat = isComp(meter) ? 72 : joins(meter) ? barTicksOf(meter) / meter[0] : TPQ, t = (k % bn) * E.g, i = Math.floor(t / beat + 1e-6) + 1, off = t % beat > 1, name = r.ar.split(' ').length > 1 ? 'الإيقاع' : 'ال' + r.ar.replace(/^ال/, '');
  return (o === 3 ? 'تدخل جملها ' : o === 4 ? 'تقف جملها ' : 'يطيل لحنها النغمة ') + (off ? 'بعد ' : 'على ') + (joins(meter) ? 'العدّة ' : 'النبضة ') + (ORD[i] || i) + (n > bn ? (k >= bn ? ' من المازورة الثانية' : ' من المازورة الأولى') : '') + '، حيث ' + (A.at[k] === 'D' ? 'دم ' : 'تك ') + name;
}
/** What was heard in the melody, in short sentences: its phrases, the course from the opening to the end, its character. */
function reading(m: Melos, meter: Meter, c: number): string[] {
  const P = m.phrases, bt = barTicksOf(meter), out: string[] = []; if (m.notes.length < 6) return out; const L = P.map((f) => Math.max(1, Math.round((f.next - f.t0) / bt))), most = [...new Set(L)].sort((a, b) => L.filter((x) => x === b).length - L.filter((x) => x === a).length)[0], share = L.filter((x) => x === most).length / L.length, rest = P.filter((f) => f.firm).length;
  out.push((P.length === 1 ? 'لحنها جملة واحدة' : 'لحنها ' + phr(P.length) + (share >= 0.5 ? '، ' + (share > 0.95 ? 'كل منها من ' : 'أغلبها من ') + barsAr(most) : '')) + (P.length > 1 ? rest === P.length ? '، وتستريح كلها في آخرها' : rest >= P.length / 2 ? '، وتستريح ' + rest + ' منها في آخرها' : '، وأكثرها يتصل بما بعده' : '') + '.');
  const again = P.filter((f) => f.turn > 0).length, pk = P[m.peak]; if (P.length > 3) out.push((again ? (again === 1 ? 'تعود فيها جملة' : 'تعود فيها ' + phr(again)) + (P.some((f) => f.like?.kind === 'near') ? '، بعضها بتغيير' : '') + '، و' : '') + 'ذروتها في المازورة ' + (pk.from + 1) + '.');
  out.push(c > 0.25 ? 'نغماتها قصيرة وفيها قفزات، أقرب إلى الرقص.' : c < -0.55 ? 'نغماتها ممتدة وفيها نَفَس، أقرب إلى الغناء.' : 'طابعها بين الغناء والرقص.'); return out;
}

/** The tempo that such a word stands for, in quarter notes a minute. */
export function feelBpm(m: Meter, f: Feel): number { const k = { calm: 0, mid: 1, lively: 2 }[f]; return (isComp(m) ? [90, 132, 186] : m[1] >= 8 && m[0] % 4 ? [60, 88, 118] : m[0] === 3 ? [90, 126, 168] : [62, 92, 126])[k]; }
/** The tempo at which a rhythm is proposed for a melody: what is usual for it, slower for one that sings, faster for one that dances, and never so fast that its short notes cannot be played. */
export function paceFor(r: Iqa, m: Melos, c: number): number { const [lo, hi, at] = r.tempo, t = at * (c >= 0 ? hi / at : at / lo) ** (0.45 * c), S = m.notes.slice(1).map((x, i) => x.t - m.notes[i].t).filter((x) => x > 0).sort((a, b) => a - b), quick = S[Math.floor(S.length * 0.1)] || TPQ; return clamp(Math.round(Math.min(toQuarterBpm(r, t), (60 * quick) / (TPQ * 0.12)) / 2) * 2, 30, 240); }
/** How such a rhythm is mostly played, for a list that has to tell one from another. */
const paceAr = (r: Iqa): string => { const q = toQuarterBpm(r, r.tempo[2]); return q < 80 ? 'هادئ' : q < 112 ? 'متوسط السرعة' : 'سريع راقص'; };
const roundAr = (x: number): string => (x === 1 ? '' : x === 2 ? 'دورته مازورتان' : x > 2 ? 'دورته ' + x + ' مازورات' : x === 0.5 ? 'دورته نصف مازورة' : 'تتكرر دورته ' + Math.round(1 / x) + ' مرات في المازورة');
/** How far the melody has to stand for one kind of cycle before the others for it to be said that it speaks. */ const SPEAKS = 1;
/** a bar beaten without a name comes in only where the melody asks for it */ const PLAIN = -1.5;
/** The bars of a piece that stand under one meter, as a piece of their own. */
export const under = (p: Piece, m: Meter): Piece => ({ ...p, meter: m, measures: p.measures.filter((x) => x.meter[0] === m[0] && x.meter[1] === m[1]).map((x) => ({ ...x, meterChange: false })), form: [], formSegs: [], hasForm: false });
/** The meters of a piece in the order in which they come, each once. */
export const metersOf = (p: Piece): Meter[] => p.measures.reduce<Meter[]>((L, x) => (L.some((m) => m[0] === x.meter[0] && m[1] === x.meter[1]) ? L : [...L, x.meter]), []);
/** What the drummer plays under each meter of a piece that changes it: the rhythm that was chosen under the first, and under every other one what suits its own bars best. Undefined when there is only one meter. */
export function band(piece: Piece, chosen: Iqa, o: Parameters<typeof suits>[1] = {}): Record<string, Iqa> | undefined { const L = metersOf(piece); if (L.length < 2) return undefined; const c = cycleTicks(chosen); return Object.fromEntries(L.map((m) => { const t = barTicksOf(m), main = m.join() === piece.meter.join(); return [m.join('/'), main || (t === c && chosen.meter.join() === m.join()) ? chosen : suits(under(piece, m), { ...o, ends: undefined }).fits[0].rhythm]; })); }
export function suits(piece: Piece, o: { bpm?: number; /** false when the sheet gives no tempo and one had to be put there */ told?: boolean; feel?: Feel | null; prefer?: Region[]; /** the ends of the phrases, where the player set them */ ends?: number[] | null } = {}): Suits {
  if (metersOf(piece).length > 1) { piece = under(piece, piece.meter); o = { ...o, ends: undefined }; } // a rhythm is chosen for the bars of its own meter
  const perf = performance(piece, { mode: 'once' }), ev = perf.events, meter = piece.meter, bt = barTicksOf(meter), bpm = o.feel ? feelBpm(meter, o.feel) : o.bpm ?? piece.bpm, told = !!o.feel || o.told !== false, prefer = o.prefer || [], nm = meter.join('/'), m = melosOf(piece, { perf, ends: o.ends });
  const first = piece.measures[0], origin = first && first.ticks < bt - 1 ? first.ticks : 0, bars = Math.max(1, (perf.totalTicks - origin) / bt), said = namedIn(piece), all = candidates(meter), g0 = bt <= 96 && bt % 48 === 0 ? 12 : joins(meter) && meter[1] === 4 && all.every((r) => r.slot >= 48 || r.id.startsWith('plain:')) ? 48 : bt >= 384 && !ev.some((e) => (e.tick - origin) % 48 > 3 && (e.tick - origin) % 48 < 45) ? 48 : 24, g = [g0, 24, 12, 6, 3].find((x) => bt % x === 0) ?? 24;
  const two = bars >= 8 && all.some((r) => cycleTicks(r) === 2 * bt), win = two ? 2 * bt : bt, E = hear(m, meter, origin, win, g), per = win / bt, enough = ev.length >= 6 && bt % g === 0, air = o.feel ? { calm: -1, mid: 0, lively: 1 }[o.feel] : ev.length >= 24 ? danceOf(m, o.told !== false ? bpm : undefined) : 0;
  const even = m.notes.length > 1 && m.notes.slice(1, -1).every((x, i) => Math.abs(x.t - m.notes[i].t - (m.notes[1].t - m.notes[0].t)) < 2); // one length throughout: only the height of the notes and the ends of the phrases say anything
  const rows = all.map((r) => {
    const x = cycleTicks(r) / bt, own = cells(r, win, g), other = g === 24 && r.slot === 24 && FREE[baseId(r.id)] ? cells(r, win, g, FREE[baseId(r.id)]) : null, ownSay = says(E.z, own.c, per), loose = other ? says(E.z, other.c, per) : -9, cell = loose > ownSay ? other! : own, like = enough ? Math.max(ownSay, loose) * (joins(meter) ? JOIN : 1) * (even ? 0.3 : 1) : 0, q = fromQuarterBpm(r, bpm), [lo, hi, at] = r.tempo, z = Math.log2(q / at) / Math.max(0.28, Math.log2(hi / lo) / 3.2), k = said ? said.ids.indexOf(baseId(r.id)) : -1;
    const usual = Math.log(commonOf(r)) + (x === 1 ? 0 : meter[0] % 2 ? -3 : -1.4) + (r.id.includes('@') ? -0.5 : 0) + (prefer.includes(r.region) ? 1.2 : 0) + (r.id.startsWith('plain:') ? PLAIN : 0) + (x === 1 && meter[0] % 5 === 0 && r.meter[0] !== meter[0] ? -2.5 : 0) + airOf(r, air);
    return { r, x, like, k, cell, /** where the tempo stands against the range in which it is mostly played */ off: q < lo ? -1 : q > hi ? 1 : 0, near: prefer.includes(r.region) || FAR[r.region] === 1, kind: own.c.join(''), score: usual + (told ? -Math.min(3.5, 0.5 * z * z) : 0) + like + (k < 0 ? 0 : (said!.rhythm ? 5 : 3) - 0.6 * k) };
  }).sort((a, b) => b.score - a.score), lead = rows[0];
  const sum = rows.reduce((a, b) => a + Math.exp(b.score - lead.score), 0), P = rows.map((b) => Math.exp(b.score - lead.score) / sum);
  // does the melody itself speak for the first one: the best of the other kinds of cycle stands clearly below it, and most phrases say the same
  const rival = rows.filter((b) => b.near && b.x === 1 && b.kind !== lead.kind && !b.r.id.startsWith('plain:')).sort((a, b) => b.like - a.like)[0], gap = rival ? lead.like - rival.like : 0, votes = rival && enough ? E.by.map((z) => says(z, lead.cell.c, per) - says(z, rival.cell.c, per)) : [], agree: [number, number] = [votes.filter((v) => v > 0).length, m.phrases.length], speaks = ev.length >= 12 && E.bars >= 3 && !!rival && gap >= SPEAKS && lead.like > 0.2 && agree[0] > 0.6 * agree[1] && !even;
  const sure: Sure = lead.k >= 0 && said!.rhythm ? 'said' : rows.length === 1 ? 'only' : P[0] >= 0.36 && P[0] > 1.7 * (P[1] || 0) ? 'likely' : 'open';
  const best = Math.max(...rows.filter((b) => b.near).map((b) => b.like), lead.like), fits = rows.map((b, i): RhythmFit => ({ rhythm: b.r, p: P[i], like: b.like, reasons: [
    b.k >= 0 && (said!.title ? 'في اسمها «' : 'مكتوب على النوتة «') + said!.word + '»', enough && !even && (b.like >= best - 0.35 && b.like > 0.2 ? 'ضرباته أقرب إلى لحنها' : b.like <= best - 1.4 && 'لحنها أبعد عن ضرباته'),
    !told ? paceAr(b.r) : b.off < 0 ? 'يُعزف عادة أسرع من هذا' : b.off > 0 ? 'يُعزف عادة أبطأ من هذا' : o.feel ? 'يناسب طابعها' : 'يناسب سرعتها', roundAr(b.x)].filter(Boolean) as string[] }));
  // the few to be heard: a name once, no more than two that strike at the same places before others have had their turn
  const few: RhythmFit[] = [], ids = new Set<string>(), byKind = new Map<string, number>(); for (const [cap, least, all] of [[2, 0.004, 5], [9, 0.004, 5], [9, 0, 3]]) rows.forEach((b, i) => { const id = baseId(b.r.id), n = byKind.get(b.kind) || 0; if (few.length >= all || ids.has(id) || n >= cap || (i && P[i] < (b.r.id.startsWith('plain:') ? 0.1 : least))) return; ids.add(id); byKind.set(b.kind, n + 1); few.push(fits[i]); });
  const rest = few.slice(1, 3).map((f) => f.rhythm.ar), most = few.every((f) => commonOf(f.rhythm) <= commonOf(lead.r)), off = lead.off < 0 ? ' أبطأ من المعتاد فيه' : lead.off > 0 ? ' أسرع من المعتاد فيه' : '', go = o.told === false ? paceFor(lead.r, m, air) : Math.round(o.bpm ?? piece.bpm);
  const pace = !told ? 'والسرعة غير مكتوبة على النوتة، والمعتاد له هنا قرب ' + go : o.feel ? (off ? 'والطابع الذي اخترته' + off : 'ويناسب الطابع الذي اخترته') : 'وسرعتها ' + Math.round(bpm) + (off || ' تناسبه');
  const against = enough && ev.length >= 12 && !even && lead.like < -0.8 ? '، لكن لحنها يتكئ بين ضرباته' : '', kin = few.slice(1, 3).every((f) => rows[fits.indexOf(f)].kind === lead.kind), tell = speaks ? telling(E, lead.r, lead.cell, rival.cell, meter, lead.x > 1 || rival.x > 1) : null;
  const notes = lead.k >= 0 ? (said!.title ? 'اسمها يذكر «' : 'النوتة تذكر «') + said!.word + '»، وميزانها ' + nm : ev.length < 6 ? 'نغماتها قليلة، وهذا من أكثر ما يُستعمل على ميزان ' + nm : speaks ? (tell || 'لحنها يتكئ على ضرباته أكثر من غيره') + (agree[1] > 2 ? '، في ' + (agree[0] === agree[1] ? 'كل جملها' : inPhr(agree[0]) + ' من ' + agree[1]) : '')
    : even ? 'نغماتها متساوية فلا ترجّح إيقاعاً بعينه، ' + (most ? 'وهذا من أكثر ما يُستعمل على ميزان ' : 'وميزانها ') + nm : sure === 'likely' ? 'ميزانها ' + nm + (lead.like >= 0.3 ? '، ولحنها يوافق أكثر ضرباته' : '') + (most ? '، وهو من أكثر ما يُستعمل عليه' : '') : 'لحنها يوافق عدة إيقاعات على ميزان ' + nm + (most ? '، وهذا من أكثرها استعمالاً' : '');
  const basis = sure === 'only' ? (lead.r.id.startsWith('plain:') ? 'لا إيقاع مسمى في المكتبة على ميزان ' + nm + '، وهذه ضربات تتبع نبضاته.' : 'هو الوحيد في المكتبة على ميزان ' + nm + against + '.') : notes + (sure === 'said' ? '' : '، ' + pace) + against + '.' + (sure === 'open' && rest.length ? (kin ? ' ومثله في مواضع الضرب: ' : ' يصلح لها أيضاً: ') + rest.join('، ') + '.' : '');
  return { fits, few, sure, basis, speaks, read: reading(m, meter, air), agree, bpm: go };
}
/** A melody laid over a cycle, or over the bar when the cycle is shorter: how long the notes are that begin on each part, the longest being 1, and the stroke that falls there. Null when the two do not come round together. */
export function layOver(piece: Piece, r: Iqa): { weight: number[]; strokes: string[]; /** how many parts make a beat */ per: number } | null {
  const bt = barTicksOf(piece.meter), C = cycleTicks(r), L = Math.max(C, bt); if (L % bt || L % C) return null; const S: [number, string][] = []; for (let c = 0; c * C < L; c++) for (let i = 0; i < r.base.length; i++) if (r.base[i] !== '.') S.push([c * C + slotTick({ ...r, swing: 0.5 }, i), r.base[i]]);
  const g = [48, 24, 12].find((x) => L % x === 0 && L / x >= 5 && S.every(([t]) => t % x === 0)); if (!g || L / g > 20) return null; const perf = performance(piece, { mode: 'once' }), m0 = piece.measures[0], W = weigh(perf.events, m0 && m0.ticks < bt - 1 ? m0.ticks : 0, L, g), max = Math.max(...W); if (!(max > 0)) return null;
  const strokes = W.map(() => ''); S.forEach(([t, x]) => { strokes[t / g] = x; }); return { weight: W.map((v) => v / max), strokes, per: Math.max(1, Math.round(r.beat / g)) };
}
/** The cycles that suit a piece, best first. */
export const suggest = (piece: Piece, bpm = piece.bpm, prefer: Region[] = []): RhythmFit[] => (piece.measures.some((m) => m.notes.some((n) => n.kind === 'n')) ? suits(piece, { bpm, prefer }).fits : []);
