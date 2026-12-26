/* The open part of the window: below the clock of the phone, above whatever stands at the bottom of it. The line that is played is kept there. */
let top = -1; if (typeof window !== 'undefined') addEventListener('resize', () => { top = -1; });
/** The height that the phone keeps for its own clock and camera, when the app covers the whole screen. */
export function safeTop(): number { if (top >= 0) return top; const e = document.createElement('div'); e.style.cssText = 'position:fixed;top:0;height:0;visibility:hidden;padding-top:var(--st)'; document.body.append(e); top = parseFloat(getComputedStyle(e).paddingTop) || 0; e.remove(); return top; }
/** What the header of the page covers when the page is scrolled: it stops below the clock with its own row. */
const covered = (): number => { const h = document.querySelector<HTMLElement>('main .head:not(.root)'); return h ? Math.max(safeTop(), h.offsetHeight + (parseFloat(getComputedStyle(h).top) || 0)) : safeTop(); };
export function openPart(): [number, number] { let hi = innerHeight; for (const e of document.querySelectorAll<HTMLElement>('.deck, .met, .navi')) { const r = e.getBoundingClientRect(); if (r.height && r.top > innerHeight * 0.3 && r.top < hi) hi = r.top; } return [covered() + 10, hi - 10]; }
/** Scrolls so that the line between y0 and y1 is seen whole, and the next one too when both have room. Nothing moves while they are. */
export function bringIn(y0: number, y1: number, next: number | null) {
  const [lo, hi] = openPart(), tall = hi - lo, need = next != null && next - y0 <= tall ? next : y1; if (y0 >= lo && need <= hi) return; const still = matchMedia('(prefers-reduced-motion: reduce)').matches, room = Math.max(0, tall - (need - y0));
  window.scrollBy({ top: y0 - lo - Math.min(tall * 0.06, room), behavior: still ? 'auto' : 'smooth' });
}
/** The opening screen gives way to the first page: it fades, and is gone. It takes no touch meanwhile. */
export function unveil() { const e = document.getElementById('splash'); if (!e || e.classList.contains('off')) return; e.classList.add('off'); setTimeout(() => e.remove(), 420); }
