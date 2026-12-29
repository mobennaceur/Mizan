/* Where the user is. The address after # is the screen, so the phone's back gesture works and a screen survives a reload.
   One list decides where the way back leads: the screens behind the present one, kept here. The browser's own history only follows it. Every entry there carries the list that
   belongs to it, so the phone's gesture and a reload find the same way back as the arrow at the top of the page. */
import { signal } from '@preact/signals';
export interface Route { name: string; id: string; q: Record<string, string>; key: string }
const parse = (h: string): Route => { const [path, qs] = h.replace(/^#\/?/, '').split('?'), [name, id] = path.split('/'); let own = id || ''; try { own = decodeURIComponent(own); } catch { /* an address cut in the middle of a sign: as it stands */ } return { name: name || 'home', id: own, q: Object.fromEntries(new URLSearchParams(qs || '')), key: h }; };
/** Every section of the app, in the order of the menu. The first five stand at the bottom of a phone; the rest open from them, and all stand at the side of a wider screen. */
export interface Place { id: string; ar: string; n: string; group: 'main' | 'track' | 'tools' }
export const PLACES: Place[] = [
  { id: 'home', ar: 'الرئيسية', n: 'home', group: 'main' }, { id: 'pieces', ar: 'المكتبة', n: 'note', group: 'main' }, { id: 'studio', ar: 'التقييم', n: 'video', group: 'main' }, { id: 'maqamat', ar: 'المقامات', n: 'maqam', group: 'main' }, { id: 'coach', ar: 'المدرب', n: 'coach', group: 'main' },
  { id: 'plan', ar: 'الخطة والأهداف', n: 'calendar', group: 'track' }, { id: 'drills', ar: 'التمارين', n: 'dumbbell', group: 'track' }, { id: 'progress', ar: 'التطور', n: 'chart', group: 'track' }, { id: 'sessions', ar: 'سجل التدريب', n: 'clock', group: 'track' },
  { id: 'tuner', ar: 'الموالف', n: 'fork', group: 'tools' }, { id: 'metro', ar: 'المترونوم', n: 'metro', group: 'tools' }, { id: 'rhythms', ar: 'الإيقاعات', n: 'drum', group: 'tools' }, { id: 'oud', ar: 'عودي', n: 'oud', group: 'tools' },
];
export const TABS = PLACES.filter((p) => p.group === 'main').map((p) => p.id);
/** Which section a screen belongs to: it stays lit in the menu while the screen is open. */
export const UNDER: Record<string, string> = { read: 'pieces', piece: 'pieces', train: 'pieces', card: 'pieces', shelf: 'pieces', sheet: 'pieces', record: 'studio', take: 'progress', compare: 'progress', story: 'progress', drill: 'drills', trainer: 'drills', field: 'drills', quiz: 'drills', start: 'coach', rhythm: 'rhythms', makerhythm: 'rhythms', maqam: 'maqamat', mode: 'pieces', hear: 'studio', pick: 'progress', chat: 'coach', myoud: 'oud' };
const DEPTH: Record<string, number> = { home: 0, pieces: 0, studio: 0, maqamat: 0, coach: 0, plan: 1, drills: 1, progress: 1, sessions: 1, tuner: 1, metro: 1, rhythms: 1, settings: 1, account: 1, files: 1, card: 1, shelf: 1, sheet: 2, maqam: 1, mode: 2, hear: 1, pick: 2, oud: 1, myoud: 2, take: 1, story: 2, chat: 1, rhythm: 2, train: 2, piece: 3, read: 2, record: 2, field: 2, start: 2, drill: 3, quiz: 3, trainer: 4, compare: 2, makerhythm: 3 };
export const route = signal<Route>(parse(typeof location === 'undefined' ? '' : location.hash)), motion = signal<'push' | 'pop' | 'fade'>('fade');

/** A screen that was left: its address, how far down it stood, and the number of its entry in the browser's history. */
interface Left { h: string; y: number; n: number }
const guards = new Set<() => boolean>(), HOME = '#/home', MOST = 60; let stack: Left[] = [], cur = HOME, at = 0, own = 0; // own: whose entries these are. They stay his when another person signs in
/** A screen may close its own sheet first when the user goes back. */
export const onBack = (f: () => boolean) => { guards.add(f); return () => { guards.delete(f); }; };
const closes = (): boolean => { for (const g of [...guards].reverse()) if (g()) return true; return false; };
/** A screen is the same one whatever stands behind the question mark. */
const page = (h: string) => h.split('?')[0], down = () => { try { return Math.round(window.scrollY) || 0; } catch { return 0; } };

/* ---------- the browser's history follows ---------- */
/* A step back there is done only when the browser says so. What the user does in between waits for that word, else the late answer would throw him back into the page that he has just left. */
interface Mark { s: Left[]; n: number; k: number } let trip = false, clock: any = 0; const later: (() => void)[] = [];
const mark = (): { mz: Mark } => ({ mz: { s: stack.slice(-MOST), n: at, k: own } }), told = (): Mark | undefined => { try { const m = (history.state as any)?.mz; return m && Array.isArray(m.s) && typeof m.n === 'number' ? m : undefined; } catch { return undefined; } }, follow = (f: () => void) => { if (trip) { later.push(f); return; } try { f(); } catch { /* the address stays: the list here goes on without it */ } };
/** The entry the browser stands on is given the screen that belongs there now. */
const name = () => { const h = cur, m = mark(); follow(() => { const t = told(); if (location.hash !== h || t?.n !== m.mz.n || t.k !== m.mz.k) history.replaceState(m, '', h); }); };
/** The address shows the screen that is open, whatever came between. While a step back is under way there is nothing to put right yet: it is looked at when all is done. */
const sync = () => { if (!trip) name(); };
const landed = () => { if (!trip) return; clearTimeout(clock); trip = false; while (later.length && !trip) follow(later.shift()!); sync(); };
/** Goes to the entry with this number, as far as it is one of ours. */
const travel = (n: number, ahead = false) => follow(() => { const m = told(); if (!m || m.k !== own || m.n === n || n < 0 || (n > m.n && !ahead)) return; trip = true; clock = setTimeout(() => { clock = setTimeout(landed, 300); }, 700); /* a page that stood still for a while hears the browser's word first, and the clock after it */ history.go(n - m.n); });

/** Opens a screen. The app keeps its own path of screens, so it also works in frames where the address cannot change. A screen that is already on the way back is returned to,
    not opened a second time on top of itself: two screens that lead to one another never make a circle that has no end. */
export function go(to: string, o: { replace?: boolean } = {}) {
  const h = '#/' + to.replace(/^#?\//, ''); if (cur === h) return; const j = stack.findIndex((x) => page(x.h) === page(h));
  if (j >= 0 && page(cur) !== page(h)) { at = stack[j].n; stack = stack.slice(0, j); set(h); travel(at); name(); return; }
  if (o.replace) { set(h); name(); return; }
  stack.push({ h: cur, y: down(), n: at }); if (stack.length > MOST) stack.shift(); at++; set(h); const m = mark(); follow(() => history.pushState(m, '', h));
}
/** Which of its sheets a page shows. It stands in the address, so the way back and a reload find it again, and another page can lead straight to it. */
export function sheetOf<T extends string>(ids: readonly T[], first: T): [T, (v: T) => void] {
  const r = route.value, v = ids.includes(r.q.v as T) ? (r.q.v as T) : first;
  return [v, (x) => { const q = new URLSearchParams(r.q); if (x === first) q.delete('v'); else q.set('v', x); const s = q.toString(); go(r.name + (r.id ? '/' + encodeURIComponent(r.id) : '') + (s ? '?' + s : ''), { replace: true }); }];
}
/** One step back: a sheet that is open closes; else the screen before this one, as it was left; else the one it belongs under. */
export function back(fallback = 'home') { if (closes()) return; const p = stack.pop(); if (!p) { go(fallback, { replace: true }); return; } at = p.n; set(p.h, p.y); travel(at); name(); }
function set(h: string, y = 0) {
  const r = parse(h), a = DEPTH[route.value.name] ?? 1, b = DEPTH[r.name] ?? 1; motion.value = a === b ? 'fade' : b > a ? 'push' : 'pop'; cur = h; route.value = r;
  // never past the end: a page may have become shorter meanwhile, and an iPhone shows the emptiness behind it
  const move = () => { try { const d = typeof document === 'undefined' ? null : document.documentElement, end = d ? d.scrollHeight - window.innerHeight : y; window.scrollTo(0, Math.max(0, Number.isFinite(end) ? Math.min(y, end) : y)); } catch { /* none */ } }; move(); if (y) try { requestAnimationFrame(() => { if (cur === h) { move(); requestAnimationFrame(() => cur === h && move()); } }); } catch { /* it stands at the top */ }
}
/** The phone's own gesture, or an address that was typed. Every entry of ours brings the list that belongs to it. */
function moved() {
  if (trip) { landed(); return; } const h = location.hash.startsWith('#/') ? location.hash : HOME, m = told(); if (h === cur && (!m || m.n === at)) return;
  if (m && m.k !== own) { sync(); return; } // an entry of the person who was here before
  if (m) { if (m.n < at && closes()) { travel(at, true); return; } const y = m.n < at ? stack.find((x) => x.n === m.n)?.y ?? 0 : 0; stack = m.s.slice(); at = m.n; set(h, y); return; }
  const j = stack.findIndex((x) => page(x.h) === page(h)); if (j >= 0 && page(cur) !== page(h)) stack = stack.slice(0, j); else stack.push({ h: cur, y: down(), n: at }); if (stack.length > MOST) stack.shift(); at++; set(h); follow(() => history.replaceState(mark(), '', h));
}
export function startNav() {
  window.addEventListener('popstate', moved); window.addEventListener('hashchange', () => { if (!trip) moved(); }); try { history.scrollRestoration = 'manual'; } catch { /* the browser's own way */ }
  const m = told(); stack = m?.s.slice() || []; at = m?.n || 0; own = m?.k || Date.now(); set(location.hash.startsWith('#/') ? location.hash : HOME); motion.value = 'fade'; sync();
}
export const here = () => cur;
/** Another person has signed in: the way back of the last one is forgotten. */
export const freshNav = () => { stack = []; at = 0; own = Math.max(Date.now(), own + 1); if (cur !== HOME) set(HOME); follow(() => history.replaceState(mark(), '', HOME)); };
