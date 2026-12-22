/* The analysis of each piece, made once for its text and kept with it. What the player decided by hand stands above what the analysis proposes. */
import { type PieceRec, courses, pieceById, savePiece, scoreOf, settings } from './store.ts';
import { type Look, look, lookKey, startTempo } from '../engine/look.ts';
import { maqamInfo } from '../engine/maqam.ts';
const made = new Map<string, Look>();
export function lookOf(p: PieceRec | null | undefined): Look | null {
  if (!p) return null; const key = lookKey(p.text, settings.value.tuning + settings.value.regions.join()), c = p.look?.of === key ? p.look : made.get(p.id); if (c?.of === key) return c; const s = scoreOf(p); if (!s || !s.measures.length) return null;
  try { const l = look(s, { courses: courses.value, a4: settings.value.a4, regions: settings.value.regions, key }); made.set(p.id, l); setTimeout(() => { const now = pieceById(p.id); if (now && now.text === p.text && now.look?.of !== key) savePiece({ ...now, look: l }).catch(() => {}); }, 400); return l; } catch (e) { console.warn('look', e); return null; }
}
/** What holds for a piece: the player's choice, else the proposal. */
export function factsOf(p: PieceRec) { const l = lookOf(p), m = maqamInfo(p.maq || l?.maqam?.id); return { l, maqam: m, maqamSure: !!p.maq || !!l?.maqam?.sure, tonicAr: p.maq ? '' : l?.maqam?.tonicAr || '', level: p.level || l?.level || 1, levelMine: !!p.level, sub: (p.sub || l?.sub || 1) as 1 | 2 | 3 | 4, start: p.startBpm || (l ? startTempo(l, settings.value.level) : 60), startMine: !!p.startBpm }; }
