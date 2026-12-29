/* The speeds of the app. Each belongs to one thing and to nothing else: the metronome has its number, every rhythm has its own, every piece has its own. No page that changes one of them touches another.
   Where two of them sound together each keeps its speed; only when the player asks for it are they tied, and then one number, that of the rhythm or of the piece, holds for both while the numbers of their own wait as they were. */
import { type Iqa, baseId, fromQuarterBpm, rhythmById, toQuarterBpm } from '../engine/iqa.ts';
import { type Band, tuneTo } from '../engine/beatdrum.ts';
import { type MetroConfig, BPM_MAX, BPM_MIN, clampBpm } from '../engine/metronome.ts';
import { type PieceRec, setSettings, settings } from './store.ts';

/** The speed of a rhythm, in its own beats. */
export const tempoOf = (r: Iqa): number => Math.round(settings.value.tempos[r.id] || r.tempo[2]);
export function setTempo(r: Iqa, v: number) { setSettings({ tempos: { ...settings.value.tempos, [r.id]: Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(v))) } }); }
/** The instruments of a rhythm, as the player has set them. */
export const bandFor = (r: Iqa): Band => ({ r, kit: settings.value.kits[baseId(r.id)], dress: settings.value.dress });

/** The rhythm that plays beside the metronome, if any. */
export const besideMetro = (): Iqa | null => { const p = settings.value.pair; return p.r ? rhythmById(p.r) : null; };
/** What the metronome plays now. On its own it has its own numbers. Tied to a rhythm it counts that rhythm at the speed of the rhythm, and its own numbers stay as they are. */
export function metroPlan(): { cfg: MetroConfig; band: Band | null; /** a rhythm with its own speed */ side: Iqa | null } {
  const s = settings.value, r = besideMetro(); if (!r) return { cfg: s.metro, band: null, side: null }; if (!s.pair.tied) return { cfg: s.metro, band: null, side: r };
  const c = tuneTo({ ...s.metro, ...s.pair.cfg, beats: s.pair.cfg?.accents?.length || s.metro.beats }, r, tempoOf(r)); return { cfg: { ...c, shape: s.pair.cfg?.shape || c.shape }, band: bandFor(r), side: null };
}
/** The metronome set anew: its own numbers, or, while it is tied, those of the pair. */
export function setMetro(p: Partial<MetroConfig>) {
  const s = settings.value, r = besideMetro(); if (r && s.pair.tied) { const { bpm, voice, countIn, ...o } = p; if (bpm) setTempo(r, bpm); if (voice || countIn !== undefined) setSettings({ metro: { ...settings.value.metro, ...(voice ? { voice } : {}), ...(countIn !== undefined ? { countIn } : {}) } }); if (Object.keys(o).length) setSettings({ pair: { ...settings.value.pair, cfg: { ...settings.value.pair.cfg, ...o } } }); return; }
  setSettings({ metro: { ...s.metro, ...p } });
}
/** The same speed in the beats of a rhythm: for a player who wants both to go together, without tying them. */
export const metroIn = (r: Iqa): number => { const c = settings.value.metro; return clampBpm(Math.round(fromQuarterBpm(r, (c.bpm * 192) / c.unit / 48))); };
/** Whether two of them go at the same speed. */
export const level = (r: Iqa): boolean => { const c = settings.value.metro; return Math.abs(toQuarterBpm(r, tempoOf(r)) - (c.bpm * 192) / c.unit / 48) < 0.05; };

/** Which companions of a piece go at a speed of their own. Without a word from the player they go with the piece. */
export const apartOf = (p: PieceRec | null | undefined): { rhythm: boolean; click: boolean } => ({ rhythm: !!p?.prac?.apart?.rhythm, click: !!p?.prac?.apart?.click });
