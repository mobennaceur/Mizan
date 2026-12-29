/* Which rhythm suits a piece, and why.
   Four things speak for a cycle, and each is said in words: what the sheet or the title names; the time signature; the tempo, if one is written; and the melody itself. A melody written on a cycle puts
   its long notes where the strokes stand, so the length of the notes is laid over the bar and compared with the strokes. Where a melody runs evenly it says nothing, and then that is what is said:
   several rhythms are named, and none is called the right one.
   Measured on 2,200 pieces whose rhythm is known (docs/ARCHITECTURE.md); nothing of them is in the app. */
import { type Meter, type Piece, barTicksOf, performance } from './score.ts';
import { type Iqa, type Region, type Source, allRhythms, baseId, cycleTicks, foldName, fromQuarterBpm, plain, slotTick, stretch, toQuarterBpm, widthsOf } from './iqa.ts';

/** What the player says about the character of a piece. It stands above the tempo, and helps most where the sheet gives none. */
export type Feel = 'calm' | 'mid' | 'lively';
export const FEELS: { id: Feel; ar: string }[] = [{ id: 'calm', ar: 'هادئ' }, { id: 'mid', ar: 'متوسط' }, { id: 'lively', ar: 'راقص' }];
/** said: the title or the sheet names it. only: the library has no other for this meter. likely: it stands clearly before the others. open: several suit the piece as well. */
export type Sure = 'said' | 'only' | 'likely' | 'open';
export interface RhythmFit { rhythm: Iqa; /** its share of what speaks for all of them, 0 to 1 */ p: number; /** for the player, the most telling first */ reasons: string[]; /** how well the long notes of the melody lie on its strokes, from -1 to 1 */ like: number }
export interface Suits {
  /** every cycle that goes with the meter, best first */ fits: RhythmFit[]; /** the few that are worth hearing: each name once, and not only those that strike at the same places */ few: RhythmFit[];
  sure: Sure; /** on what the first place rests, in words */ basis: string; /** the melody speaks for the first one rather than for the others */ speaks: boolean;
}

/** How common a cycle is among those of its meter, from 0 to 1: a teacher's estimate, not a measurement. It decides only where the piece itself does not. */
const COMMON: Record<string, number> = {
  maqsum: 1, baladi: 0.6, masmudi_saghir: 0.5, wahda: 0.6, saidi: 0.5, nawari: 0.3, chobi: 0.12, bambi: 0.12, sunbati: 0.15, zaffa: 0.1, malfuf: 0.6, laff: 0.25, ayyub: 0.55, fallahi: 0.5, khaliji: 0.25, karachi: 0.12, fox: 0.3,
  masmudi_kabir: 0.7, wahda_kabira: 0.5, chiftetelli: 0.3, mukhammas_arabi: 0.12, waltz: 0.6, samai_darij: 0.6, yuruk: 0.9, sankin: 0.8, sudasi: 0.25, samai_thaqil: 1, jurjina: 0.4, samai_aqsaq: 0.12, aqsaq: 0.8, dawr_hindi: 0.8, nawakht: 0.6, thurayya: 0.7, samai_tayir: 0.6, saraband: 0.3, aghar_aqsaq: 0.5, nim_rawan: 0.2,
};
/** The rhythms that are at home in calm singing, and those that belong to the dance: asked only when the player says what kind of piece it is. */
const AIR: Record<string, Feel> = Object.fromEntries([...'wahda wahda_kabira sunbati masmudi_saghir masmudi_kabir chiftetelli samai_thaqil samai_darij sankin aghar_aqsaq tn_btayhi tn_dkhul dz_btayhi dz_msaddar ma_btayhi'.split(' ').map((id) => [id, 'calm']), ...'saidi malfuf laff nawari chobi karachi fallahi khaliji bambi zaffa fox waltz sudasi jurjina samai_tayir tn_fazzani tn_bounawara tn_barwal dz_allaoui dz_rai ma_chaabi ma_ahwash'.split(' ').map((id) => [id, 'lively'])]) as Record<string, Feel>, airOf = (r: Iqa, f?: Feel | null): number => { const a = AIR[baseId(r.id)]; return !f || !a ? 0 : a === f ? 0.7 : f === 'mid' ? 0 : -0.7; };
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
/** How heavy a melody is on a stroke, the mean of the bar being 1, as measured on pieces of eleven known cycles: on a dum, on a tak, on a light tak; more by 0.45 for each part that the stroke rings on; and between strokes. */
const HEAVY: Record<string, number> = { D: 1.06, T: 0.9, S: 0.95, K: 0.8, t: 0.7, k: 0.65 }, RINGS = 0.45, REST = 0.58, BEAT = 0.3;
/** What a cycle expects of a melody on each part of the window. */
function expects(r: Iqa, win: number, g: number, beat: number): { E: number[]; hit: boolean[] } {
  const bones = r.base.replace(/TTT/g, 'T.T'), C = cycleTicks(r), n = Math.round(win / g), E = Array(n).fill(REST), hit = Array(n).fill(false), H: [number, string][] = []; for (let c = 0; c * C < win; c++) for (let i = 0; i < bones.length; i++) if (bones[i] !== '.') H.push([c * C + slotTick({ ...r, swing: 0.5 }, i), bones[i]]);
  H.forEach(([t, x], k) => { const next = k + 1 < H.length ? H[k + 1][0] : H[0][0] + Math.max(win, C), v = (HEAVY[x] ?? 0.7) + RINGS * (Math.max(0.5, Math.min((next - t) / 24, 3)) - 1), i = Math.floor(t / g + 1e-6); if (i >= n) return; if (Math.abs(t - i * g) < 1) { E[i] = Math.max(E[i], v); hit[i] = true; } else E[i] = Math.max(E[i], REST + 0.5 * (v - REST)); }); if (beat) for (let i = 0; i < n; i++) if (Math.round(i * g) % beat === 0) E[i] += BEAT; return { E, hit };
}
function weigh(ev: { tick: number; dur: number }[], origin: number, win: number, g: number): number[] { const n = Math.round(win / g), W = Array(n).fill(0); for (const e of ev) { const q = (((e.tick - origin) % win) + win) % win, i = Math.round(q / g); if (Math.abs(q - i * g) <= 3) W[i % n] += Math.min(e.dur, 96) / 24; } return W; }
function corr(a: number[], b: number[]): number { const n = a.length, A = a.reduce((x, y) => x + y, 0) / n, B = b.reduce((x, y) => x + y, 0) / n; let s = 0, p = 0, q = 0; for (let i = 0; i < n; i++) { s += (a[i] - A) * (b[i] - B); p += (a[i] - A) ** 2; q += (b[i] - B) ** 2; } return p > 1e-9 && q > 1e-9 ? s / Math.sqrt(p * q) : 0; }

/** The tempo that such a word stands for, in quarter notes a minute. */
export function feelBpm(m: Meter, f: Feel): number { const k = { calm: 0, mid: 1, lively: 2 }[f]; return (isComp(m) ? [90, 132, 186] : m[1] >= 8 && m[0] % 4 ? [60, 88, 118] : m[0] === 3 ? [90, 126, 168] : [62, 92, 126])[k]; }
/** How such a rhythm is mostly played, for a list that has to tell one from another. */
const paceAr = (r: Iqa): string => { const q = toQuarterBpm(r, r.tempo[2]); return q < 80 ? 'هادئ' : q < 112 ? 'متوسط السرعة' : 'سريع راقص'; };
const roundAr = (x: number): string => (x === 1 ? '' : x === 2 ? 'دورته مازورتان' : x > 2 ? 'دورته ' + x + ' مازورات' : x === 0.5 ? 'دورته نصف مازورة' : 'تتكرر دورته ' + Math.round(1 / x) + ' مرات في المازورة');
/** What a difference in likeness is worth against the tempo and against how common a cycle is; and how far apart two kinds of cycle must stand before the melody is said to speak for one of them. */
const WORTH = 6.5, APART = 0.1, /** a bar beaten without a name comes in only where the melody asks for it */ PLAIN = -1.5;
/** The bars of a piece that stand under one meter, as a piece of their own. */
export const under = (p: Piece, m: Meter): Piece => ({ ...p, meter: m, measures: p.measures.filter((x) => x.meter[0] === m[0] && x.meter[1] === m[1]).map((x) => ({ ...x, meterChange: false })), form: [], formSegs: [], hasForm: false });
/** The meters of a piece in the order in which they come, each once. */
export const metersOf = (p: Piece): Meter[] => p.measures.reduce<Meter[]>((L, x) => (L.some((m) => m[0] === x.meter[0] && m[1] === x.meter[1]) ? L : [...L, x.meter]), []);
/** What the drummer plays under each meter of a piece that changes it: the rhythm that was chosen under the first, and under every other one what suits its own bars best. Undefined when there is only one meter. */
export function band(piece: Piece, chosen: Iqa, o: Parameters<typeof suits>[1] = {}): Record<string, Iqa> | undefined { const L = metersOf(piece); if (L.length < 2) return undefined; const c = cycleTicks(chosen); return Object.fromEntries(L.map((m) => { const t = barTicksOf(m), main = m.join() === piece.meter.join(); return [m.join('/'), main || (t === c && chosen.meter.join() === m.join()) ? chosen : suits(under(piece, m), o).fits[0].rhythm]; })); }
export function suits(piece: Piece, o: { bpm?: number; /** false when the sheet gives no tempo and one had to be put there */ told?: boolean; feel?: Feel | null; prefer?: Region[] } = {}): Suits {
  if (metersOf(piece).length > 1) piece = under(piece, piece.meter); // a rhythm is chosen for the bars of its own meter
  const perf = performance(piece, { mode: 'once' }), ev = perf.events, meter = piece.meter, bt = barTicksOf(meter), bpm = o.feel ? feelBpm(meter, o.feel) : o.bpm ?? piece.bpm, told = !!o.feel || o.told !== false, prefer = o.prefer || [], nm = meter.join('/');
  const first = piece.measures[0], origin = first && first.ticks < bt - 1 ? first.ticks : 0, bars = Math.max(1, (perf.totalTicks - origin) / bt), said = namedIn(piece), all = candidates(meter), g = bt <= 96 && bt % 48 === 0 ? 12 : bt >= 384 && !ev.some((e) => (e.tick - origin) % 48 > 3 && (e.tick - origin) % 48 < 45) ? 48 : 24;
  const two = bars >= 8 && all.some((r) => cycleTicks(r) === 2 * bt), win = two ? 2 * bt : bt, W = weigh(ev, origin, win, g), trust = bars / (bars + 3), beat = isComp(meter) ? 72 : meter[1] < 8 || meter[0] % 4 === 0 ? 48 : 0;
  const rows = all.map((r) => {
    const x = cycleTicks(r) / bt, { E, hit } = expects(r, win, g, beat), like = ev.length ? corr(W, E) : 0, q = fromQuarterBpm(r, bpm), [lo, hi, at] = r.tempo, z = Math.log2(q / at) / Math.max(0.28, Math.log2(hi / lo) / 3.2), k = said ? said.ids.indexOf(baseId(r.id)) : -1;
    const usual = Math.log(commonOf(r)) + (x === 1 ? 0 : meter[0] % 2 ? -3 : -1.4) + (r.id.includes('@') ? -0.5 : 0) + (prefer.includes(r.region) ? 1.2 : 0) + (r.id.startsWith('plain:') ? PLAIN : 0) + (x === 1 && meter[0] % 5 === 0 && r.meter[0] !== meter[0] ? -2.5 : 0) + airOf(r, o.feel);
    return { r, x, like, k, /** where the tempo stands against the range in which it is mostly played */ off: q < lo ? -1 : q > hi ? 1 : 0, near: prefer.includes(r.region) || FAR[r.region] === 1, kind: hit.map(Number).join(''), score: usual + (told ? -Math.min(3.5, 0.5 * z * z) : 0) + WORTH * trust * like + (k < 0 ? 0 : (said!.rhythm ? 5 : 3) - 0.6 * k) };
  }).sort((a, b) => b.score - a.score), lead = rows[0];
  const sum = rows.reduce((a, b) => a + Math.exp(b.score - lead.score), 0), P = rows.map((b) => Math.exp(b.score - lead.score) / sum);
  const best = new Map<string, number>(); for (const b of rows) if (b.near && b.x === 1) best.set(b.kind, Math.max(best.get(b.kind) ?? -1, b.like)); const L = [...best.values()].sort((a, b) => b - a), speaks = ev.length >= 12 && L.length > 1 && L[0] >= 0.5 && L[0] - L[1] >= APART && best.get(lead.kind) === L[0];
  const sure: Sure = lead.k >= 0 && said!.rhythm ? 'said' : rows.length === 1 ? 'only' : P[0] >= 0.36 && P[0] > 1.7 * (P[1] || 0) ? 'likely' : 'open';
  const mean = W.reduce((a, b) => a + b, 0) / W.length, flat = !(Math.sqrt(W.reduce((a, b) => a + (b - mean) ** 2, 0) / W.length) > 0.2 * mean);
  const fits = rows.map((b, i): RhythmFit => ({ rhythm: b.r, p: P[i], like: b.like, reasons: [
    b.k >= 0 && (said!.title ? 'في اسمها «' : 'مكتوب على النوتة «') + said!.word + '»', ev.length >= 6 && (b.like >= 0.72 ? 'النغمات الطويلة على ضرباته' : b.like >= 0.45 ? 'أكثر النغمات الطويلة على ضرباته' : b.like < 0.2 && !flat && 'النغمات الطويلة بين ضرباته'),
    !told ? paceAr(b.r) : b.off < 0 ? 'يُعزف عادة أسرع من هذا' : b.off > 0 ? 'يُعزف عادة أبطأ من هذا' : o.feel ? 'يناسب طابعها' : 'يناسب سرعتها', roundAr(b.x)].filter(Boolean) as string[] }));
  // the few to be heard: a name once, no more than two that strike at the same places before others have had their turn
  const few: RhythmFit[] = [], ids = new Set<string>(), kinds = new Map<string, number>(); for (const [cap, least, all] of [[2, 0.004, 5], [9, 0.004, 5], [9, 0, 3]]) rows.forEach((b, i) => { const id = baseId(b.r.id), n = kinds.get(b.kind) || 0; if (few.length >= all || ids.has(id) || n >= cap || (i && P[i] < (b.r.id.startsWith('plain:') ? 0.1 : least))) return; ids.add(id); kinds.set(b.kind, n + 1); few.push(fits[i]); });
  const rest = few.slice(1, 3).map((f) => f.rhythm.ar), most = few.every((f) => commonOf(f.rhythm) <= commonOf(lead.r)), off = lead.off < 0 ? ' أبطأ من المعتاد فيه' : lead.off > 0 ? ' أسرع من المعتاد فيه' : '';
  const pace = !told ? 'والسرعة غير مكتوبة على النوتة' : o.feel ? (off ? 'والطابع الذي اخترته' + off : 'ويناسب الطابع الذي اخترته') : 'وسرعتها ' + Math.round(bpm) + (off || ' تناسبه');
  const against = !flat && ev.length >= 12 && lead.like < 0.2 ? '، لكن نغماتها الطويلة لا تقع على ضرباته' : '', kin = few.slice(1, 3).every((f) => rows[fits.indexOf(f)].kind === lead.kind);
  const notes = lead.k >= 0 ? (said!.title ? 'اسمها يذكر «' : 'النوتة تذكر «') + said!.word + '»، وميزانها ' + nm : ev.length < 6 ? 'نغماتها قليلة، وهذا أكثر ما يُستعمل على ميزان ' + nm : speaks ? 'ميزانها ' + nm + '، ونغماتها الطويلة على ضرباته أكثر من غيره'
    : sure === 'likely' ? 'ميزانها ' + nm + (lead.like >= 0.45 ? '، ولحنها يوافق ضرباته' : '') + (most ? '، وهو أكثر ما يُستعمل عليه' : '') : flat ? 'نغماتها متساوية فلا ترجّح إيقاعاً بعينه، ' + (most ? 'وهذا أكثر ما يُستعمل على ميزان ' : 'وميزانها ') + nm : 'لحنها يوافق عدة إيقاعات على ميزان ' + nm + (most ? '، وهذا أكثرها استعمالاً' : '');
  const basis = sure === 'only' ? (lead.r.id.startsWith('plain:') ? 'لا إيقاع مسمى في المكتبة على ميزان ' + nm + '، وهذه ضربات تتبع نبضاته.' : 'هو الوحيد في المكتبة على ميزان ' + nm + against + '.') : notes + (sure === 'said' ? '' : '، ' + pace) + against + '.' + (sure === 'open' && rest.length ? (kin ? ' ومثله في مواضع الضرب: ' : ' يصلح لها أيضاً: ') + rest.join('، ') + '.' : '');
  return { fits, few, sure, basis, speaks };
}
/** A melody laid over a cycle, or over the bar when the cycle is shorter: how long the notes are that begin on each part, the longest being 1, and the stroke that falls there. Null when the two do not come round together. */
export function layOver(piece: Piece, r: Iqa): { weight: number[]; strokes: string[]; /** how many parts make a beat */ per: number } | null {
  const bt = barTicksOf(piece.meter), C = cycleTicks(r), L = Math.max(C, bt); if (L % bt || L % C) return null; const S: [number, string][] = []; for (let c = 0; c * C < L; c++) for (let i = 0; i < r.base.length; i++) if (r.base[i] !== '.') S.push([c * C + slotTick({ ...r, swing: 0.5 }, i), r.base[i]]);
  const g = [48, 24, 12].find((x) => L % x === 0 && L / x >= 5 && S.every(([t]) => t % x === 0)); if (!g || L / g > 20) return null; const perf = performance(piece, { mode: 'once' }), m0 = piece.measures[0], W = weigh(perf.events, m0 && m0.ticks < bt - 1 ? m0.ticks : 0, L, g), max = Math.max(...W); if (!(max > 0)) return null;
  const strokes = W.map(() => ''); S.forEach(([t, x]) => { strokes[t / g] = x; }); return { weight: W.map((v) => v / max), strokes, per: Math.max(1, Math.round(r.beat / g)) };
}
/** The cycles that suit a piece, best first. */
export const suggest = (piece: Piece, bpm = piece.bpm, prefer: Region[] = []): RhythmFit[] => (piece.measures.some((m) => m.notes.some((n) => n.kind === 'n')) ? suits(piece, { bpm, prefer }).fits : []);
