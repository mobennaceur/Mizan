/* Where the user is. The address after # is the screen, so the phone's back gesture works and a screen survives a reload. */
import { signal } from '@preact/signals';
export interface Route { name: string; id: string; q: Record<string, string>; key: string }
const parse = (h: string): Route => { const [path, qs] = h.replace(/^#\/?/, '').split('?'), [name, id] = path.split('/'); return { name: name || 'home', id: id ? decodeURIComponent(id) : '', q: Object.fromEntries(new URLSearchParams(qs || '')), key: h }; };
/** Every section of the app, in the order of the menu. The first five stand at the bottom of a phone; the rest open from them, and all stand at the side of a wider screen. */
export interface Place { id: string; ar: string; n: string; group: 'main' | 'track' | 'tools' }
export const PLACES: Place[] = [
  { id: 'home', ar: 'الرئيسية', n: 'home', group: 'main' }, { id: 'pieces', ar: 'المكتبة', n: 'note', group: 'main' }, { id: 'studio', ar: 'التقييم', n: 'video', group: 'main' }, { id: 'maqamat', ar: 'المقامات', n: 'maqam', group: 'main' }, { id: 'coach', ar: 'المدرب', n: 'coach', group: 'main' },
  { id: 'plan', ar: 'الخطة والأهداف', n: 'calendar', group: 'track' }, { id: 'drills', ar: 'التمارين', n: 'dumbbell', group: 'track' }, { id: 'progress', ar: 'التطور', n: 'chart', group: 'track' }, { id: 'sessions', ar: 'سجل التدريب', n: 'clock', group: 'track' },
  { id: 'tuner', ar: 'الموالف', n: 'fork', group: 'tools' }, { id: 'metro', ar: 'المترونوم', n: 'metro', group: 'tools' }, { id: 'rhythms', ar: 'الإيقاعات', n: 'drum', group: 'tools' }, { id: 'oud', ar: 'فحص العود', n: 'oud', group: 'tools' },
];
export const TABS = PLACES.filter((p) => p.group === 'main').map((p) => p.id);
/** Which section a screen belongs to: it stays lit in the menu while the screen is open. */
export const UNDER: Record<string, string> = { read: 'pieces', piece: 'pieces', train: 'pieces', card: 'pieces', record: 'studio', take: 'progress', compare: 'progress', drill: 'drills', trainer: 'drills', rhythm: 'rhythms', makerhythm: 'rhythms', maqam: 'maqamat', mode: 'pieces', hear: 'studio', pick: 'progress', chat: 'coach' };
const DEPTH: Record<string, number> = { home: 0, pieces: 0, studio: 0, maqamat: 0, coach: 0, plan: 1, drills: 1, progress: 1, sessions: 1, tuner: 1, metro: 1, rhythms: 1, settings: 1, account: 1, files: 1, card: 1, maqam: 1, mode: 2, hear: 1, pick: 2, oud: 1, take: 1, chat: 1, rhythm: 2, train: 2, piece: 3, read: 2, record: 2, drill: 2, trainer: 2, compare: 2, makerhythm: 3 };
export const route = signal<Route>(parse(typeof location === 'undefined' ? '' : location.hash)), motion = signal<'push' | 'pop' | 'fade'>('fade');
const guards = new Set<() => boolean>(), stack: string[] = []; let cur = '#/home';
/** A screen may close its own sheet first when the user goes back. */
export const onBack = (f: () => boolean) => { guards.add(f); return () => { guards.delete(f); }; };
/** The app keeps its own path of screens, so it also works in frames where the address cannot change. */
export function go(to: string, o: { replace?: boolean } = {}) { const h = '#/' + to.replace(/^#?\//, ''); if (cur === h) return; const old = cur; if (!o.replace) { stack.push(old); if (stack.length > 60) stack.shift(); } set(h); try { if (o.replace) history.replaceState(history.state, '', h); else location.hash = h; } catch { /* the address stays */ } }
export function back(fallback = 'home') { for (const g of [...guards].reverse()) if (g()) return; const p = stack.pop(); if (p) { set(p); try { if (location.hash !== p) history.back(); } catch { /* the address stays */ } } else go(fallback, { replace: true }); }
function set(h: string) { const r = parse(h), a = DEPTH[route.value.name] ?? 1, b = DEPTH[r.name] ?? 1; motion.value = a === b ? 'fade' : b > a ? 'push' : 'pop'; route.value = r; cur = h; try { window.scrollTo(0, 0); } catch { /* none */ } }
export function startNav() {
  window.addEventListener('hashchange', () => { const h = location.hash || '#/home'; if (h === cur || !h.startsWith('#/')) return; if (stack[stack.length - 1] === h) stack.pop(); else stack.push(cur); set(h); });
  if (!location.hash.startsWith('#/')) try { history.replaceState(null, '', '#/home'); } catch { /* the address stays */ } set(location.hash.startsWith('#/') ? location.hash : '#/home'); motion.value = 'fade';
}
export const here = () => cur;
/** Another person has signed in: the way back of the last one is forgotten. */
export const freshNav = () => { stack.length = 0; go('home', { replace: true }); };
