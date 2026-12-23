/* The analysis of each piece, made once for its text and kept with it. What the player decided by hand stands above what the analysis proposes. */
import { computed } from '@preact/signals';
import { type PieceRec, counted, courses, pieceById, savePiece, scoreOf, settings } from './store.ts';
import { abilityOf, levelFrom } from '../engine/ability.ts';
import { type Look, look, lookKey, startTempo } from '../engine/look.ts';
import { AR_ACC, AR_STEP, type Piece, parse } from '../engine/score.ts';
import { type Phrase, phrases } from '../engine/phrases.ts';
import { barLines } from '../engine/sayr.ts';
import type { TakeRec } from '../engine/progress.ts';
import { maqamInfo } from '../engine/maqam.ts';
import { spell } from '../engine/verdict.ts';
const made = new Map<string, Look>();
export function lookOf(p: PieceRec | null | undefined): Look | null {
  if (!p) return null; const key = lookKey(p.text, settings.value.tuning + settings.value.regions.join()), c = p.look?.of === key ? p.look : made.get(p.id); if (c?.of === key) return c; const s = scoreOf(p); if (!s || !s.measures.length) return null;
  try { const l = look(s, { courses: courses.value, a4: settings.value.a4, regions: settings.value.regions, key }); made.set(p.id, l); setTimeout(() => { const now = pieceById(p.id); if (now && now.text === p.text && now.look?.of !== key) savePiece({ ...now, look: l }).catch(() => {}); }, 400); return l; } catch (e) { console.warn('look', e); return null; }
}
const divided = new Map<string, { text: string; e: string; P: Phrase[] }>();
/** The phrases of a piece, one division for the whole app: the page of the maqam shows it, the report, the practice loops and the trainer go by it, and where the player set the ends himself they stand everywhere. */
export function linesOf(p: Pick<PieceRec, 'id' | 'text' | 'cuts'>, s: Piece | null): Phrase[] {
  if (!s) return []; const own = p.cuts?.of === p.text.length ? p.cuts.e : null, e = JSON.stringify(own), c = divided.get(p.id); if (c && c.text === p.text && c.e === e) return c.P; const L = barLines(s, own), P = L.length ? L : phrases(s); if (divided.size > 40) divided.clear(); divided.set(p.id, { text: p.text, e, P }); return P;
}
/** The same for an evaluated take, which keeps the text it was measured against. */
export function linesOfTake(t: Pick<TakeRec, 'id' | 'pid' | 'text'>): Phrase[] { const p = pieceById(t.pid); return p && p.text === t.text ? linesOf(p, scoreOf(p)) : linesOf({ id: 'take ' + t.id, text: t.text }, parse(t.text).piece); }
/** The level that the takes show, and the one that tempos, exercises and the plan go by. */
export const ability = computed(() => abilityOf(counted.value, (pid) => lookOf(pieceById(pid)), settings.value.level)), levelNow = computed(() => (settings.value.autoLevel === false ? settings.value.level : levelFrom(settings.value.level, ability.value)));
/** Where the level comes from, in a sentence. */
export function levelWhy(): string { const a = ability.value, own = settings.value.level, now = levelNow.value, top = a?.n ? '«' + a.top.title + '» على سرعة ' + a.top.bpm + ' بنتيجة ' + a.top.score : ''; if (settings.value.autoLevel === false) return 'كما اخترته بنفسك.'; if (now !== own) return a?.strain ? 'أخفض مما اخترته مؤقتاً، لأن آخر تقييماتك في مقطوعات من مستواك لم تثبت.' : 'أظهره عزفك: ' + top + '.'; return a && a.n > 1 && a.level === own ? 'تؤكده تقييماتك: ' + top + '.' : 'كما اخترته. يرتفع وحده حين يُظهر تقييمان كاملان أكثر منه.'; }
/** What holds for a piece: the player's choice, else the proposal. */
export function factsOf(p: PieceRec) { const l = lookOf(p), m = maqamInfo(p.maq || l?.maqam?.id), t = m && p.mtau != null ? spell(p.mtau, m).t : null, mine = !!p.maq || p.mtau != null; return { l, maqam: m, maqamMine: mine, maqamSure: mine || !!l?.maqam?.sure, tonicAr: t ? AR_STEP[t.step] + (AR_ACC[String(t.acc)] ? ' ' + AR_ACC[String(t.acc)] : '') : p.maq ? '' : l?.maqam?.tonicAr || '', level: p.level || l?.level || 1, levelMine: !!p.level, sub: (p.sub || l?.sub || 1) as 1 | 2 | 3 | 4, start: p.startBpm || (l ? startTempo(l, levelNow.value) : 60), startMine: !!p.startBpm }; }
