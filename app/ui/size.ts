/* The size of a page. An iPhone enlarges a whole page at two quick touches, and when two fingers are drawn apart. In the app on the Home Screen that is a trap: the arrow at the top and the bar at
   the bottom lie outside the screen, the next page comes just as large, and the phone has no button of its own that leads back. So a page keeps its size there. Two quick touches enlarge it nowhere,
   and two fingers enlarge what they are meant for: the notes, or the picture that lies under them. A browser has a way back of its own, and keeps two fingers for the rest of the page. */
import { useEffect, useRef } from 'preact/hooks';
import { route } from '../nav.ts';
/** The app stands by itself: on the Home Screen, or inside the iPhone app. */
export const alone = (): boolean => (navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches || !!(globalThis as any).Capacitor?.isNativePlatform?.();
const PLAIN = 'width=device-width, initial-scale=1, viewport-fit=cover', FIRM = PLAIN + ', maximum-scale=1', say = (s: string) => { const m = document.querySelector<HTMLMetaElement>('meta[name=viewport]'); if (m) m.content = s; };
let firm = false, soon: any = 0, refused = false;
/** Some browsers heed that line only when the page is laid out the next time: so it is, at once. */
const anew = (s: string) => { say(s); const r = document.documentElement; r.style.paddingBottom = '1px'; void r.offsetHeight; r.style.paddingBottom = ''; };
/** An enlarged page goes back to its size: the phone does it when it is told anew that a page has no more than that. */
export function plain() { if ((window.visualViewport?.scale || 1) <= 1.01) return; say(PLAIN); requestAnimationFrame(() => { anew(FIRM); if (!firm) setTimeout(() => anew(PLAIN), 400); }); }
/** Before the first picture. How fingers act on each part of the page is written in app.css. A phone that enlarges the page all the same is answered twice: the page goes back, and the app refuses the
    two fingers itself from then on. Not before that, because a page that may refuse them has to be asked before every finger that draws it. */
export function keepSize() {
  firm = alone(); if (firm) { document.documentElement.dataset.alone = ''; say(FIRM); }
  route.subscribe(() => plain()); window.visualViewport?.addEventListener('resize', () => {
    if (!firm || window.visualViewport!.scale <= 1.01) return; clearTimeout(soon); soon = setTimeout(plain, 250);
    if (!refused) { refused = true; for (const k of ['gesturestart', 'gesturechange']) document.addEventListener(k, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); }
  });
}

/** Two fingers on notes or on a picture. What lies under them grows with them, around the place between them; the page may be drawn along with both, as with one. When they are lifted,
    `apply` is told by how much, and where that place is now, and draws it anew: sharp, and broken into lines that fit the screen. */
export function usePinch(box: { current: HTMLElement | null }, inner: () => HTMLElement | null, apply: (k: number, x: number, y: number) => void) {
  const f = useRef(apply), g = useRef(inner); f.current = apply; g.current = inner;
  useEffect(() => {
    const el = box.current; if (!el) return; let far = 0, k = 1, x = 0, y = 0, it: HTMLElement | null = null;
    const two = (e: TouchEvent): Touch[] | null => { const t = [...e.touches].filter((q) => el.contains(q.target as Node)); return t.length === 2 && e.touches.length === 2 ? t : null; }, gap = ([a, b]: Touch[]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const rest = () => { if (it) it.style.transform = it.style.transformOrigin = it.style.willChange = ''; far = 0; };
    const start = (e: TouchEvent) => { const t = two(e); if (far) rest(); if (!t || !(it = g.current())) return; const r = it.getBoundingClientRect(); far = Math.max(20, gap(t)); k = 1; x = (t[0].clientX + t[1].clientX) / 2 - r.left; y = (t[0].clientY + t[1].clientY) / 2 - r.top; it.style.transformOrigin = x + 'px ' + y + 'px'; it.style.willChange = 'transform'; };
    const move = (e: TouchEvent) => { const t = far ? two(e) : null; if (!t || !it) return; k = Math.max(0.4, Math.min(3, gap(t) / far)); it.style.transform = 'scale(' + k.toFixed(3) + ')'; };
    const end = () => { if (!far || !it) return; const q = k; rest(); if (Math.abs(Math.log(q)) < 0.06) return; const r = it.getBoundingClientRect(); f.current(q, r.left + x, r.top + y); };
    const how = { passive: true }; el.addEventListener('touchstart', start, how); el.addEventListener('touchmove', move, how); el.addEventListener('touchend', end, how); el.addEventListener('touchcancel', end, how);
    return () => { rest(); el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, []);
}
/** The size of the printed notes after two fingers, in half steps, and that of a picture, in tenths: between the smallest and the largest that can still be read and played from. */
export const notesBy = (staff: number, k: number) => Math.max(6, Math.min(14, Math.round(staff * k * 2) / 2)), pictureBy = (zoom: number, k: number) => Math.max(1, Math.min(3, Math.round(zoom * k * 10) / 10));
/** What has to stay in its place while the size changes. It is meant for the drawing that follows at once, and for no later one. */
export const held = <T>() => { const r = useRef<{ v: T; at: number } | null>(null); return { set: (v: T | null) => { r.current = v == null ? null : { v, at: performance.now() }; }, take: (): T | null => { const q = r.current; r.current = null; return q && performance.now() - q.at < 1500 ? q.v : null; } }; };
