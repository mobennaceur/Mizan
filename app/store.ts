/* What the screens show: everything the archive holds, as signals. Every change is written to the database first. */
import type { Unsure } from '../engine/unsure.ts';
import { computed, signal } from '@preact/signals';
import { db, newId, type Store } from './data/db.ts';
import { type Page, blobOf } from './data/vault.ts';
import { type Meter, type Piece, parse, pitchSettings } from '../engine/score.ts';
import { type Iqa, type KitSetting, type Region, setOwnRhythms } from '../engine/iqa.ts';
import type { InstId } from '../engine/percussion.ts';
import { type MetroConfig, defaultMetro } from '../engine/metronome.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { type TakeRec, type Session, type SessionKind, alien } from '../engine/progress.ts';
import type { Drill } from '../engine/drills.ts';
import type { DayPlan } from '../engine/plan.ts';
import { typed } from './media.ts';
import type { SysId } from '../engine/maqam.ts';
import type { Look, Newer } from '../engine/look.ts';
import type { Feel } from '../engine/suits.ts';
import { type Dress, isDress } from '../engine/drummer.ts';
import type { Goal } from '../engine/goals.ts';
import type { WeekPlan } from '../engine/plan.ts';
import type { Manner } from '../engine/voice.ts';
import { type Level } from '../engine/verdict.ts';
import { decided } from '../engine/mastery.ts';
import { type OudId, OUDS } from '../engine/oud.ts';
import type { OudFacts } from '../engine/luthier.ts';
import type { Marks } from '../engine/outline.ts';
import type { Result } from '../engine/quiz.ts';

/** What sounds beside the melody: the click alone, the rhythm alone, the two together, or nothing. */
export type Mode = 'metro' | 'rhythm' | 'both' | 'none';
/** Who plays the melody: the oud of the app, the player alone, or one round each. */
export type Who = 'oud' | 'turns' | 'me';
/** The tempo moves by itself, up or down, after so many rounds or bars. */
export interface Ramp { from: number; to: number; step: number; every: number; unit?: 'laps' | 'bars' }
/** How a piece is practised. It is kept with the piece, so the next practice opens where this one stopped. */
export interface Practice { mode?: Mode; who?: Who; /** how the app plays the melody when it is not the player's turn to practise: all of it, or every second round */ lead?: 'oud' | 'turns'; /** bars that come round again, counted from 0 */ loop?: [number, number] | null; /** the whole piece comes round again */ again?: boolean; ramp?: Ramp | null; /** what goes beside the piece at a speed of its own */ apart?: { rhythm?: boolean; click?: boolean } }

export interface PieceRec { id: string; title: string; text: string; src?: string | null; /** the sheet of the library that comes with the app, when it was taken from there */ lib?: string; ts: number; upd?: number; /** the rhythm that goes with it: its name, with @0.5 or @2 when it is played in shorter or longer notes */ rhythm?: string; bpm?: number; prac?: Practice; /** its character, as the player hears it: it helps to find the rhythm where the sheet gives no tempo */ feel?: Feel | null; map?: any; zones?: { from: number; to: number; f: number }[]; kind?: string; /** what the reading of the picture was not sure of */ doubts?: Unsure[]; /** the picture carries no tempo that could be found: the one in use is a proposal */ noTempo?: boolean; /** signs of the key that the picture shows and the text does not */ keyHint?: Record<string, any> | null; /** the reader that has looked at the picture last */ keySeen?: number; /** the name as it was found, until the player has seen it: from the letters on the sheet, the text of a PDF file, the note file itself or the name of the file */ called?: Called | null; /** the letters of its sheet are still to be read: there was no connection to fetch their reader with */ letters?: boolean; /** signs of repeat and return that a newer look wrote into the piece, and the text before it, until the player has seen it */ order?: { was: string; add: string[] } | null; /** a better reading of the same picture, offered once */ fresh?: { text: string; map: any; doubts: Unsure[]; diff: Newer; /** a line that stands on two pictures was written twice */ twice?: boolean } | null;
  /** what the player decided about the piece; each one stands above what the analysis proposes */ level?: number | null; maq?: string | null; /** the resting note set by hand, in cents above C */ mtau?: number | null; /** the ends of its phrases in quarter notes, as the player set them, and the length of the text they were set on */ cuts?: { of: number; e: number[] } | null; sub?: number | null; /** the note shape that says when the metronome clicks */ shape?: string | null; startBpm?: number | null; fav?: boolean; lists?: string[]; memo?: string;
  /** the analysis of the score, kept with the text it was made from */ look?: Look | null }
export interface Called { from: 'sheet' | 'pdf' | 'notes' | 'file' | 'none'; title: string; composer?: string; /** how sure the letters are, 0 to 1 */ p: number; cp?: number; /** where they stand: the page, then the box in parts of its width and height */ box?: [number, number, number, number, number]; /** the player has seen it */ ok?: boolean; /** nothing was read yet for want of a connection: it is read when there is one */ later?: boolean }
export interface SourceRec { id: string; sig: string; name: string; size: number; type: string; kind: string; pages: Page[]; /** the file as it was given, when it is not a picture */ orig?: Page | null; /** the letters of the first page of a PDF file that carries them, in parts of its width and height */ lines?: { text: string; x0: number; y0: number; x1: number; y1: number }[]; thumb: string; w: number; h: number; pid: string | null; status: string; err: string; ts: number; upd?: number; cloud?: { pages: string[] } }
export interface VideoRec { id: string; sig: string; name: string; size: number; type: string; duration: number; poster: string; ts: number; upd?: number; /** its copy in the account. up: it is on its way there */ cloud?: { at?: string; asset?: string; up?: string; n?: number; size?: number; poster?: string } }
/** A recording examined for its maqam and its strokes, without a score. T: the held notes, each as start, length, cents above MIDI note 0, silence after it. */
export interface HearRec { id: string; ts: number; upd?: number; title: string; vid: string | null; film: boolean; dur: number; pid?: string | null; T: number[][]; /** the strokes: moment, pitch in cents or -1, loudness; what the film showed at each: number, speed of the hand, how far it came back; a word about the film; the player's own word on a stroke */ H?: number[][]; G?: (number | null)[][]; hs?: string; fix?: Record<string, 'd' | 'u' | 'n'>; /** what the player set by hand about the maqam */ own?: { tau?: number; id?: string } | null; /** the ends of the phrases in seconds, where the player has divided the melody himself */ cuts?: number[] | null; sm: { ar: string; on: string; p: number; level: Level } }
/** An instrument that is examined. Its pictures are kept as text inside the sealed record; the points are shares of the front picture. */
export interface OudRec extends OudFacts { id: string; ts: number; upd?: number; v: 1; name: string; pics: { k: PicSide; src: string; w: number; h: number }[]; marks?: Marks | null; /** the player has looked at the line that was drawn on the picture: it runs along the edge, or it does not */ agreed?: boolean; /** what kept the picture from being measured */ why?: string }
export type PicSide = 'front' | 'back' | 'side';
export interface ChatMsg { role: 'user' | 'assistant'; text: string; ts: number; acts?: any[] }
export interface Settings {
  a4: number; kor: number; tuning: string; custom: Record<string, (number | null)[]>; tunerMode: 'strings' | 'free';
  staff: number; volume: number; room: number; rhythmVol: number; clickVol: number; countIn: boolean; countBars: number; accomp: 'rhythm' | 'metro' | 'none'; /** how the drummer plays: the written strokes alone, dressed, or richly */ dress: Dress; /** on the page of a rhythm the metronome clicks along, on the same clock */ loopClick: boolean; regions: Region[];
  kits: Record<string, Partial<Record<InstId, KitSetting>>>; tempos: Record<string, number>; metro: MetroConfig; /** the rhythm that plays beside the metronome. tied: one speed for both, that of the rhythm; cfg: how the metronome counts while they are tied */ pair: { r: string | null; tied: boolean; cfg?: Partial<MetroConfig> }; /** on the page of a rhythm the metronome plays too, with its own speed */ loopMetro: boolean; /** the digital score, or the picture it was read from */ show: 'score' | 'photo'; /** how much later than it is sent the sound is heard, in milliseconds: for wireless headphones */ lag: number; /** a fermata is held, and what goes with the music waits for it */ holds: boolean;
  keepVideo: 'all' | 'analysis'; handCheck: boolean; name: string; level: 'new' | 'mid' | 'adv'; /** the level follows what the takes show */ autoLevel: boolean; since: string; goal: string; minutes: number; left: boolean; server: string;
  theme: 'auto' | 'night' | 'day'; instrument: string; days: number[]; sys: SysId; maqOwn: Record<string, number[]>; click: number; setUp: boolean; /** which oud plays, and how freely. 'mine' is the player's own, where he has given its sound */ oud: OudId | 'mine'; manner: Manner; /** what plays the pieces */ inst: 'oud' | 'piano'; /** the maqam in which the exercises of the curriculum are written, and the note it stands on; empty: that of the piece at hand */ exMaq: string; exTon: string;
}
export const DEFAULTS: Settings = {
  a4: 440, kor: 50, tuning: 'ar', custom: {}, tunerMode: 'strings', staff: 9, volume: 0.9, room: 0.16, rhythmVol: 0.62, clickVol: 0.75, countIn: true, countBars: 1, accomp: 'rhythm', dress: 1, loopClick: false, regions: [],
  kits: {}, tempos: {}, metro: defaultMetro(), pair: { r: null, tied: false }, loopMetro: false, show: 'score', lag: 0, holds: true, keepVideo: 'all', handCheck: true, name: '', level: 'new', autoLevel: true, since: '', goal: '', minutes: 25, left: false, server: '',
  theme: 'auto', instrument: '', days: [0, 1, 2, 3, 4, 6], sys: 'q24', maqOwn: {}, click: 1, setUp: false, oud: 'sharqi', manner: 1, inst: 'oud', exMaq: '', exTon: '',
};
/** `failed` says why the saved data could not be read at the start; the app then stays closed rather than look empty. */
export const failed = signal('');
export const ready = signal(false), settings = signal<Settings>(DEFAULTS), pieces = signal<PieceRec[]>([]), sources = signal<SourceRec[]>([]), videos = signal<VideoRec[]>([]), takes = signal<TakeRec[]>([]), drills = signal<Drill[]>([]), sessions = signal<Session[]>([]), rhythms = signal<Iqa[]>([]), hears = signal<HearRec[]>([]), ouds = signal<OudRec[]>([]), plan = signal<DayPlan | null>(null), week = signal<WeekPlan | null>(null), goals = signal<Goal[]>([]), lists = signal<List[]>([]), ear = signal<EarTest[]>([]), /** the rounds of questions for the ear */ quiz = signal<Result[]>([]), chat = signal<ChatMsg[]>([]), curPiece = signal<string | null>(null);
/** The takes that speak about the player. Those in which another piece than the one named was played are kept, but nothing is built on them until he says that it is the piece. */
export const counted = computed(() => takes.value.filter((t) => !alien(t)));
export interface List { id: string; name: string; ts: number }
/** One run through a maqam with the microphone: how far each degree was from its place, in cents. */
export interface EarTest { ts: number; maqam: string; tonic: string; sys: SysId; dir: 'up' | 'down'; dev: (number | null)[] }

export const tuning = computed(() => { const s = settings.value, t = TUNINGS.find((q) => q.id === s.tuning) || TUNINGS[0]; return { ...t, custom: (s.custom[t.id] || []).map((v) => v || 0) }; });
export const courses = computed(() => coursesOf(tuning.value, settings.value.a4));
/** The open strings in cents, for whoever judges the place of a note. */
export const openCents = (): number[] => courses.value.map((c) => 6900 + 1200 * Math.log2(c.freq / settings.value.a4));
const cache = new Map<string, { text: string; piece: Piece }>();
/** The parsed score of a piece, kept until its text changes. */
export function scoreOf(p: PieceRec | null | undefined): Piece | null { if (!p) return null; const c = cache.get(p.id); if (c && c.text === p.text) return c.piece; const piece = parse(p.text).piece; if (!piece.title || piece.title === 'مقطوعة') piece.title = p.title; cache.set(p.id, { text: p.text, piece }); return piece; }
export const pieceById = (id: string | null | undefined) => pieces.value.find((p) => p.id === id) || null;
decided.of = (pid) => { const p = pieceById(pid); return p && (p.maq || p.mtau != null) ? { id: p.maq, tau: p.mtau } : null; };

const applySettings = () => { const s = settings.value; pitchSettings.a4 = s.a4; if (pitchSettings.kor !== s.kor) { pitchSettings.kor = s.kor; cache.clear(); } };
let saveT: any = 0, unsaved = false;
export function setSettings(p: Partial<Settings>, now = false) { settings.value = { ...settings.value, ...p }; applySettings(); clearTimeout(saveT); if ('theme' in p) paint(); unsaved = true; if (now) void holdSettings(); else saveT = setTimeout(holdSettings, 500); }
/** Writes what was changed a moment ago and is still on its way. */
export async function holdSettings(): Promise<void> { if (!unsaved) return; unsaved = false; clearTimeout(saveT); await db.put('kv', { id: 'settings', v: settings.value }).catch(() => {}); }
const THEME = 'mizan.theme', dark = () => { try { return matchMedia('(prefers-color-scheme: dark)').matches; } catch { return true; } };
/** Puts the chosen theme on the page. The choice is also noted outside the account, so the entrance looks the same. */
export function paint(first = false) { let t = settings.value.theme; try { if (first) t = (localStorage.getItem(THEME) as any) || 'auto'; else localStorage.setItem(THEME, t); } catch { /* private mode */ } const d = t === 'auto' ? (dark() ? 'night' : 'day') : t, h = document.documentElement; h.dataset.theme = d; document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#0A2B33'); }
if (typeof matchMedia === 'function') try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => paint(!ready.value)); } catch { /* old browser */ }

/** Settings coming from outside (an older version, the account, a backup) are taken field by field, only when they have the right shape. */
export function cleanSettings(x: any): Partial<Settings> {
  const o: any = {}; if (!x || typeof x !== 'object') return o; const num = (k: string, a: number, b: number) => { if (typeof x[k] === 'number' && x[k] >= a && x[k] <= b) o[k] = x[k]; };
  num('a4', 400, 480); num('kor', 30, 70); num('staff', 6, 14); num('volume', 0, 1.2); num('room', 0, 0.6); num('rhythmVol', 0, 1.2); num('clickVol', 0, 1.2); num('minutes', 5, 180); num('countBars', 1, 2);
  if (isDress(x.dress)) o.dress = x.dress;
  for (const k of ['countIn', 'handCheck', 'left', 'loopClick', 'loopMetro']) if (typeof x[k] === 'boolean') o[k] = x[k];
  for (const k of ['name', 'since', 'goal', 'server', 'exMaq', 'exTon']) if (typeof x[k] === 'string') o[k] = x[k].slice(0, 300);
  const one = (k: string, v: string[]) => { if (v.includes(x[k])) o[k] = x[k]; }; one('tuning', TUNINGS.map((t) => t.id)); one('tunerMode', ['strings', 'free']); one('accomp', ['rhythm', 'metro', 'none']); one('show', ['score', 'photo']); num('lag', 0, 500); one('keepVideo', ['all', 'analysis']); one('level', ['new', 'mid', 'adv']); one('theme', ['auto', 'night', 'day']); one('sys', ['q24', 'mashriq', 'mw', 'zalzal', 'turk']); one('oud', [...OUDS.map((o) => o.id), 'mine']); one('inst', ['oud', 'piano']); if ([0, 1, 2].includes(x.manner)) o.manner = x.manner; num('click', 1, 4); if (typeof x.setUp === 'boolean') o.setUp = x.setUp; if (typeof x.instrument === 'string') o.instrument = x.instrument.slice(0, 80); if (Array.isArray(x.days)) o.days = x.days.filter((d: any) => Number.isInteger(d) && d >= 0 && d < 7); if (x.maqOwn && typeof x.maqOwn === 'object' && !Array.isArray(x.maqOwn)) o.maqOwn = Object.fromEntries(Object.entries(x.maqOwn).filter(([, v]) => Array.isArray(v) && v.every((n: any) => typeof n === 'number' && Math.abs(n) <= 60)));
  for (const k of ['custom', 'kits', 'tempos']) if (x[k] && typeof x[k] === 'object' && !Array.isArray(x[k])) o[k] = x[k]; if (Array.isArray(x.regions)) o.regions = x.regions.filter((r: any) => typeof r === 'string');
  if (x.metro && typeof x.metro.bpm === 'number' && Array.isArray(x.metro.accents)) { const m = { ...defaultMetro(), ...x.metro, ramp: { ...defaultMetro().ramp, ...(x.metro.ramp || {}) } }; const was = typeof m.rhythm === 'string' ? m.rhythm : null; /* up to version 6 one number held for the metronome and its rhythm: each keeps it as its own */ if (was && m.per >= 6 && m.per <= 192) { o.pair = { r: was, tied: false }; m.bpm = Math.max(20, Math.min(320, Math.round((m.bpm * m.per) / (192 / m.unit)))); } delete m.rhythm; delete m.per; o.metro = m; }
  if (x.pair && typeof x.pair === 'object') o.pair = { r: typeof x.pair.r === 'string' ? x.pair.r : null, tied: x.pair.tied === true, ...(x.pair.cfg && typeof x.pair.cfg === 'object' ? { cfg: x.pair.cfg } : {}) };
  // names used by version 2
  if (typeof x.preset === 'string' && !x.tuning) o.tuning = ({ ar: 'ar', ar_old: 'ar_g', iq: 'iq', tr: 'tr' } as any)[x.preset] || 'ar'; if (typeof x.rhVol === 'number') o.rhythmVol = x.rhVol; if (typeof x.reverb === 'number') o.room = x.reverb; if (typeof x.sp === 'number' && !x.staff) o.staff = Math.max(8, Math.min(12, x.sp)); if (x.rh && typeof x.rh === 'object') o.oldRh = x.rh;
  return o;
}

const by = (a: { ts: number }, b: { ts: number }) => b.ts - a.ts;
export async function reload(which: Store[] = ['pieces', 'psrc', 'vmeta', 'analyses', 'sessions', 'drills', 'rhythms', 'kv', 'hears', 'ouds']) {
  const L = async (s: Store) => (which.includes(s) ? await db.all(s) : null); const [p, q, v, a, s, d, r, k, h, i] = await Promise.all((['pieces', 'psrc', 'vmeta', 'analyses', 'sessions', 'drills', 'rhythms', 'kv', 'hears', 'ouds'] as Store[]).map(L)); if (i) ouds.value = i.map((x: any) => ({ ...x, pics: x.pics || [] })).sort(by); if (h) hears.value = h.filter((x: any) => Array.isArray(x.T)).sort(by);
  if (p) pieces.value = p.sort(by); if (q) sources.value = q.sort(by); if (v) videos.value = v.sort(by); if (a) takes.value = a.filter((t: any) => Array.isArray(t.n) && t.sm).sort(by); if (s) sessions.value = s.sort(by); if (d) drills.value = d.sort(by); if (r) { rhythms.value = r.sort(by); setOwnRhythms(rhythms.value); }
  if (k) { const g = (id: string) => k.find((x: any) => x.id === id)?.v; const st = g('settings'); if (st) { settings.value = { ...DEFAULTS, ...cleanSettings(st) }; applySettings(); } plan.value = g('plan') || null; week.value = g('week') || null; goals.value = Array.isArray(g('goals')) ? g('goals') : []; lists.value = Array.isArray(g('lists')) ? g('lists') : []; ear.value = Array.isArray(g('ear')) ? g('ear') : []; quiz.value = Array.isArray(g('quiz')) ? g('quiz').filter((q: any) => q && typeof q.unit === 'string' && q.n > 0) : []; chat.value = g('chat') || []; curPiece.value = g('cur') || null; }
}
/** One record as it now is in the archive, or null when it is gone: the screens follow at once. */
export function show(s: Store, id: string, r: any | null) {
  if (s === 'kv') { if (r) void reload(['kv']); return; } remote.came[s]?.(); const sig = ({ pieces, psrc: sources, vmeta: videos, analyses: takes, sessions, drills, rhythms, hears, ouds } as Partial<Record<Store, { value: any[] }>>)[s]; if (!sig) return; if (r && ((s === 'analyses' && !(Array.isArray(r.n) && r.sm)) || (s === 'hears' && !Array.isArray(r.T)))) return; if (r && s === 'ouds') r = { ...r, pics: r.pics || [] };
  const rest = sig.value.filter((x) => x.id !== id); if (!r && rest.length === sig.value.length) return; sig.value = r ? [...rest, r].sort(by) : rest; if (s === 'rhythms') setOwnRhythms(rhythms.value); if (s === 'pieces' && !r && curPiece.value === id) curPiece.value = pieces.value[0]?.id || null;
}
/** Opens the archive of the person who has just signed in. */
export async function boot() {
  const rest = () => new Promise((r) => setTimeout(r, 700)); if ((await db.init()) !== 'idb' && db.locked) { await rest(); if (!(await db.heal())) throw new Error('لم يفتح الجهاز مساحة الحفظ (' + db.reason + ').'); } // an account is never shown empty because its archive did not open
  try { await reload(); } catch { await rest(); await reload(); }
  if (db.locked) { // an archive that has just moved in from the version without accounts: what that version kept outside its database comes along
    if (!(await db.get('kv', 'settings'))) try { const s = JSON.parse(localStorage.getItem('mizan.v3.settings') || 'null'); if (s) settings.value = { ...DEFAULTS, ...cleanSettings(s) }; } catch { /* none */ } applySettings(); setSettings({}, true); try { localStorage.removeItem('mizan.v3.settings'); } catch { /* none */ }
  } else if (!(await db.get('kv', 'v3'))) await db.put('kv', { id: 'v3', v: Date.now() }, true);
  paint(); ready.value = true; db.persist();
}
/** Nothing of one person stays on the screen or in memory for the next. */
export function forget() { clearTimeout(saveT); unsaved = false; ready.value = false; settings.value = DEFAULTS; applySettings(); cache.clear(); pieces.value = []; sources.value = []; videos.value = []; takes.value = []; drills.value = []; hears.value = []; ouds.value = []; sessions.value = []; rhythms.value = []; setOwnRhythms([]); plan.value = null; week.value = null; goals.value = []; lists.value = []; ear.value = []; quiz.value = []; chat.value = []; curPiece.value = null; remote.fetchFile = null; }

/* ---------- changes ---------- */
const swap = <T extends { id: string }>(a: T[], r: T): T[] => (a.some((x) => x.id === r.id) ? a.map((x) => (x.id === r.id ? r : x)) : [r, ...a]);
/** The name of the piece also stands in its text. */
/** Writes the composer into the text of a piece, or takes the line away. */
export const madeBy = (text: string, who: string) => { const t = text.replace(/^composer:.*\n?/im, ''); return who ? t.replace(/^title:.*$/im, (x) => x + '\ncomposer: ' + who) : t; };
export const named = (text: string, title: string) => (/^title:/im.test(text) ? text.replace(/^title:.*$/im, () => 'title: ' + title) : 'title: ' + title + '\n' + text);
/** The app knows a change at once and writes it then: whoever reads the record in between already sees it. When it cannot be written, the old one comes back. */
async function saveAs<T extends { id: string }>(s: Store, sig: { value: T[] }, r: T) { const was = sig.value.find((x) => x.id === r.id), now = { ...r }; sig.value = swap(sig.value, now); try { await db.put(s, { ...r }); } catch (e) { if (sig.value.some((x) => x === now)) sig.value = was ? swap(sig.value, was) : sig.value.filter((x) => x.id !== r.id); throw e; } }
export const savePiece = (p: PieceRec) => saveAs('pieces', pieces, p);
export async function addPiece(title: string, text: string, o: Partial<PieceRec> = {}): Promise<PieceRec> { const p: PieceRec = { id: newId('p'), title, text, ts: Date.now(), ...o }; await savePiece(p); setCur(p.id); if (p.src) await patchSource(p.src, { pid: p.id, status: 'read', err: '' }); return p; }
export async function removePiece(id: string) { const p = pieceById(id); await db.del('pieces', id); pieces.value = pieces.value.filter((x) => x.id !== id); if (p?.src) await removeSource(p.src); if (curPiece.value === id) setCur(pieces.value[0]?.id || null); }
export function setCur(id: string | null) { curPiece.value = id; db.put('kv', { id: 'cur', v: id }).catch(() => {}); }
export const saveSource = (s: SourceRec) => saveAs('psrc', sources, s);
export async function patchSource(id: string, p: Partial<SourceRec>) { const r = await db.patch('psrc', id, p); if (r) sources.value = swap(sources.value, r); return r as SourceRec | null; }
export async function removeSource(id: string) { await db.del('psrc', id); sources.value = sources.value.filter((s) => s.id !== id); }
export async function saveTake(t: TakeRec) { await db.put('analyses', t); takes.value = swap(takes.value, { ...t }).sort(by); }
export async function removeTake(id: string) { const t = takes.value.find((x) => x.id === id); await db.del('analyses', id); takes.value = takes.value.filter((x) => x.id !== id); if (t?.vid) await spare(t.vid); }
/** A film is let go when nothing refers to it any more. */
const spare = async (vid: string) => { if (!takes.value.some((x) => x.vid === vid) && !hears.value.some((x) => x.vid === vid)) await removeVideo(vid); };
export const saveHear = (h: HearRec) => saveAs('hears', hears, h), hearById = (id: string | null | undefined) => hears.value.find((h) => h.id === id) || null;
export const saveOud = (o: OudRec) => saveAs('ouds', ouds, o), oudById = (id: string | null | undefined) => ouds.value.find((o) => o.id === id) || null;
export async function removeOud(id: string) { await db.del('ouds', id); ouds.value = ouds.value.filter((x) => x.id !== id); }
export async function removeHear(id: string) { const h = hearById(id); await db.del('hears', id); hears.value = hears.value.filter((x) => x.id !== id); if (h?.vid) await spare(h.vid); }
export async function saveVideo(file: Blob & { name?: string; lastModified?: number }, info: { duration: number; poster: string; name?: string }): Promise<string> {
  const sig = [file.name || info.name || 'rec', file.size, file.lastModified || 0].join('|'), known = videos.value.find((v) => v.sig === sig); if (known) return known.id; const id = newId('v');
  const blob = typed(file); await db.put('vblob', { id, blob }, true); const m: VideoRec = { id, sig, name: file.name || info.name || 'تسجيل', size: file.size, type: blob.type, duration: info.duration, poster: info.poster, ts: Date.now() }; try { await db.put('vmeta', m); } catch (e) { await db.del('vblob', id, true).catch(() => {}); throw e; } videos.value = [m, ...videos.value]; return id;
}
/** The still picture of a film. It stands in the place of the film until that opens: it has the same shape, so nothing on the page jumps under the finger. */
export const stillOf = (vid?: string | null): string => (vid && videos.value.find((v) => v.id === vid)?.poster) || '';
export async function removeVideo(id: string) { await db.del('vblob', id, true); await db.del('vmeta', id); videos.value = videos.value.filter((v) => v.id !== id); }
export const remote = { fetchFile: null as null | ((id: string, say?: (p: number) => void) => Promise<Blob>), /** what must be told when a record of such a kind has come from another device */ came: {} as Partial<Record<Store, () => void>> };
/** The bytes of a film that lies on this device. */
export async function filmHere(id: string | null | undefined): Promise<Blob | null> { if (!id) return null; const r = await db.get('vblob', id); return r?.blob ? blobOf(r.blob) : null; }
/** The size of a film that is not on this device but in the account; 0 when it is not there either. */
export const filmFar = (id: string | null | undefined): number => { const v = id ? videos.value.find((x) => x.id === id) : null; return v?.cloud?.asset && remote.fetchFile ? v.size || 1 : 0; };
/** From the account to this device, where it stays. */
export async function fetchFilm(id: string, say?: (p: number) => void): Promise<Blob> { const b = await remote.fetchFile!(videos.value.find((v) => v.id === id)!.cloud!.asset!, say); await db.put('vblob', { id, blob: b }, true).catch(() => {}); return b; }
/** The film wherever it is. */
export async function videoBlob(id: string | null | undefined): Promise<Blob | null> { const b = await filmHere(id); if (b || !filmFar(id)) return b; try { return await fetchFilm(id!); } catch { return null; } }
export const saveDrill = (d: Drill) => saveAs('drills', drills, d);
export async function removeDrill(id: string) { await db.del('drills', id); drills.value = drills.value.filter((d) => d.id !== id); }
export async function saveRhythm(r: Iqa) { await db.put('rhythms', r as any); rhythms.value = swap(rhythms.value, { ...r }); setOwnRhythms(rhythms.value); }
export async function removeRhythm(id: string) { await db.del('rhythms', id); rhythms.value = rhythms.value.filter((r) => r.id !== id); setOwnRhythms(rhythms.value); }
const keep = <T>(id: string, sig: { value: T }) => (v: T) => { sig.value = v; db.put('kv', { id, v }).catch(() => {}); };
export const setWeek = keep<WeekPlan | null>('week', week), setGoals = keep<Goal[]>('goals', goals), setLists = keep<List[]>('lists', lists), addEar = (t: EarTest) => keep<EarTest[]>('ear', ear)([...ear.value, t].slice(-240)), addQuiz = (r: Result) => keep<Result[]>('quiz', quiz)([...quiz.value, r].slice(-600));
/** Changes a few fields of a piece without touching what another screen changed meanwhile. */
export async function editPiece(id: string, p: Partial<PieceRec>) { const r = pieceById(id); if (r) await savePiece({ ...r, ...p }); }
export const editPractice = (id: string, p: Partial<Practice>) => { const r = pieceById(id); return r ? savePiece({ ...r, prac: { ...r.prac, ...p } }) : Promise.resolve(); };
export function setPlan(p: DayPlan | null) { plan.value = p; db.put('kv', { id: 'plan', v: p }).catch(() => {}); }
export function setChat(c: ChatMsg[]) { chat.value = c.slice(-80); db.put('kv', { id: 'chat', v: chat.value }).catch(() => {}); }
/** Practice is logged when it lasted at least twenty seconds. Pieces of the same kind within five minutes are joined. */
export async function logSession(kind: SessionKind, sec: number, label: string, o: Partial<Session> = {}) {
  if (sec < 20) return; const now = Date.now(), l = sessions.value[0]; sec = Math.round(sec);
  if (kind !== 'take' && l && l.kind === kind && l.label === label && now - (l.ts + l.sec * 1000) < 300000) { const s = { ...l, sec: l.sec + sec, ...o }; await db.put('sessions', s); sessions.value = swap(sessions.value, s); return; }
  const s: Session = { id: newId('s'), ts: now - sec * 1000, sec, kind, label, ...o }; await db.put('sessions', s); sessions.value = [s, ...sessions.value];
}
export type { Meter, Piece };
