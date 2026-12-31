/* What went wrong, kept on this device only, so that a fault can be found afterwards: when, on which kind of page, the words of the fault and its place in the program.
   Nothing that a person wrote, played or filmed goes there: a page is kept without its address, and a fault without the data it was about. */
import { signal } from '@preact/signals';
import { route } from './nav.ts';
declare const __VERSION__: string;
export type FaultKind = 'page' | 'sheet' | 'late' | 'still' | 'work' | 'sound' | 'app';
export interface Fault { ts: number; page: string; kind: FaultKind; what: string; where: string; v: string; /** how many times in a row */ n: number }
const KEY = 'mizan.faults', MOST = 40, V = typeof __VERSION__ === 'undefined' ? '' : __VERSION__;
const read = (): Fault[] => { try { const L = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(L) ? L.filter((f) => f && typeof f.ts === 'number' && typeof f.what === 'string') : []; } catch { return []; } };
export const faults = signal<Fault[]>(read());
/** What the system says of its own business and what harms nobody: a sound or a share that was called off, a size that was measured twice. */
const calm = (e: any) => e?.name === 'AbortError' || /ResizeObserver loop|interrupted by a (call|new)|The operation was aborted|closed$/i.test(String(e?.message || e));
const placeOf = (e: any) => String(e?.stack || '').split('\n').filter((l) => /\.js/.test(l)).slice(0, 3).map((l) => l.replace(/https?:\/\/[^\s)]*\//g, '').trim()).join(' < ').slice(0, 300);
let quiet = 0; /** called for a fault that nothing on the page has answered for, at most once in twenty seconds */ export const onFault: { f: ((x: Fault) => void) | null } = { f: null };
/** Writes a fault down. The same one several times in a row is one line with a number. */
export function fault(kind: FaultKind, e: any, note = ''): void {
  try {
    if (calm(e)) return; if (kind !== 'still' && kind !== 'sound') console.error(e); const f: Fault = { ts: Date.now(), page: route.peek().name, kind, what: ((note ? note + ': ' : '') + String(e?.message || e)).slice(0, 220), where: placeOf(e), v: V, n: 1 }, L = faults.peek().slice(), a = L[L.length - 1];
    if (a && a.what === f.what && a.page === f.page && a.kind === f.kind) L[L.length - 1] = { ...f, n: a.n + 1 }; else L.push(f); faults.value = L.slice(-MOST); try { localStorage.setItem(KEY, JSON.stringify(faults.value)); } catch { /* it is known until the app closes */ }
    if ((kind === 'app' || kind === 'late') && Date.now() - quiet > 20000) { quiet = Date.now(); onFault.f?.(f); }
  } catch { /* the one who writes down faults makes none */ }
}
/** What the player is told of a fault. The app's own words stay as they are. The phone's and the browser's are in English and say nothing to him: he gets plain ones, and theirs are written down with the faults, for whoever looks for the cause. */
export const ours = (e: any): string => { const m = String(e?.message || ''); return /[\u0600-\u06ff]/.test(m) ? m : ''; };
export function told(e: any, plain = 'لم يكتمل هذا الآن. أعد المحاولة.'): string { const m = String(e?.message || ''), o = ours(e); if (o) return o; fault('work', e instanceof Error || e?.name ? e : new Error(m || 'unknown')); return plain; }
export const clearFaults = () => { faults.value = []; try { localStorage.removeItem(KEY); } catch { /* none */ } };
const KIND_AR: Record<FaultKind, string> = { page: 'توقفت صفحة', sheet: 'توقفت نافذة', late: 'عمل لم يكتمل', still: 'توقفت الواجهة عن الاستجابة', work: 'توقف عمل في الخلفية', sound: 'توقف مخرج الصوت', app: 'خطأ غير متوقع' };
export const kindAr = (f: Fault) => KIND_AR[f.kind] || KIND_AR.app;
/** The whole list as text, for whoever is asked to look at it. */
export const faultsText = () => ['ميزان ' + V, navigator.userAgent, ...faults.peek().map((f) => [new Date(f.ts).toISOString(), f.v, f.page, f.kind, f.n > 1 ? '×' + f.n : '', f.what, f.where].filter(Boolean).join(' | '))].join('\n');

/** A helper from outside that works on the page itself: the tracker of the hands, or that of the body. When it breaks down it also throws where nobody can catch it, and the work that called it then starts another one or goes on without it. That is written down with the faults, and the player is not told of something that was put right. */
export const guest = { n: 0, left: -1e9, comes() { this.n++; }, goes() { this.n = Math.max(0, this.n - 1); this.left = performance.now(); } };
const its = (words: string) => (guest.n > 0 || performance.now() - guest.left < 4000) && /\/vision\/|^Script error/.test(words);
/** Listens for what nobody has caught, and for a page that does not answer. */
export function watch(): void {
  window.addEventListener('error', (e) => { if (e.error || e.message) fault(its(e.message + ' ' + (e.filename || '') + ' ' + (e.error?.stack || '')) ? 'work' : 'app', e.error || new Error(e.message)); }); window.addEventListener('unhandledrejection', (e) => { const r = (e as PromiseRejectionEvent).reason; fault(its(String(r?.stack || '')) ? 'work' : 'late', r); });
  // a beat every second: when the next one comes many seconds late although the app was on show all the time, the page stood still
  let last = performance.now(), away = document.hidden; document.addEventListener('visibilitychange', () => { away = true; }); setInterval(() => { const n = performance.now(), gap = n - last - 1000; last = n; if (gap > 4000 && !away && !document.hidden) fault('still', new Error(Math.round(gap / 1000) + ' s')); away = document.hidden; }, 1000);
}
