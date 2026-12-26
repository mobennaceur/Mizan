/* One number for a rhythm and for the metronome that goes with it: whichever page changes it, the other shows the same. */
import { type Iqa, baseId, rhythmById } from '../engine/iqa.ts';
import type { Band } from '../engine/beatdrum.ts';
import { type MetroConfig, BPM_MAX, BPM_MIN } from '../engine/metronome.ts';
import { setSettings, settings } from './store.ts';
export const tempoOf = (r: Iqa): number => Math.round(settings.value.tempos[r.id] || r.tempo[2]);
export function setTempo(r: Iqa, v: number) { const s = settings.value, b = Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(v))); setSettings({ tempos: { ...s.tempos, [r.id]: b }, ...(s.metro.rhythm === r.id ? { metro: { ...s.metro, bpm: b } } : {}) }); }
/** The rhythm that plays with the metronome, as the player has set its instruments. */
export const bandOf = (c: MetroConfig): Band | null => { const r = c.rhythm ? rhythmById(c.rhythm) : null; return r ? { r, kit: settings.value.kits[baseId(r.id)], dress: settings.value.dress } : null; };
