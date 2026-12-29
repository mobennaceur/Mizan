/* The sheets that come with the app. Their file is fetched when it is first asked for, and the store for offline use keeps it with the rest of the app. */
import { signal } from '@preact/signals';
import type { Sheet, Shelf } from '../engine/library.ts';
import { type PieceRec, addPiece, pieces, setCur } from './store.ts';

export const shelf = signal<Shelf | null>(null), shelfErr = signal('');
let busy: Promise<Shelf | null> | null = null;
export function openShelf(): Promise<Shelf | null> {
  if (shelf.value) return Promise.resolve(shelf.value);
  return (busy ||= (async () => { shelfErr.value = ''; try { const r = await fetch('library/pieces.json'); if (!r.ok) throw new Error(String(r.status)); const b = (await r.json()) as Shelf; if (!Array.isArray(b?.items)) throw new Error('not a library'); shelf.value = b; return b; } catch { shelfErr.value = 'لم تُفتح المكتبة الجاهزة. افتحها مرة واحدة وأنت متصل، ثم تبقى على جهازك.'; return null; } finally { busy = null; } })());
}
export const sheetBy = (id: string): Sheet | null => shelf.value?.items.find((s) => s.id === id) || null;
/** The player's own copy of a sheet, when he has taken it already. */
export const mineOf = (id: string): PieceRec | null => pieces.value.find((p) => p.lib === id) || null;
/** Puts a sheet into the player's library, once: from there on it is a piece like any other, with its practice, its films and its marks. */
export async function keepSheet(s: Sheet): Promise<PieceRec> { const have = mineOf(s.id); if (have) { setCur(have.id); return have; } return addPiece(s.title, s.text, { lib: s.id }); }
