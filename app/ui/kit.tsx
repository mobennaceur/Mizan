/* The pieces every screen is built from. */
import { type ComponentChildren, type JSX } from 'preact';
import { useEffect, useErrorBoundary, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Icon } from './icons.tsx';
import { back, onBack, route } from '../nav.ts';
import { fault } from '../faults.ts';
import { type Page, blobOf } from '../data/vault.ts';
export { Icon };
type Kids = { children?: ComponentChildren };

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
/** Arabic counting: 1, 2, 3 to 10, more. */
export const count = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + many);
const MON = ['جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'], DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const day0 = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const dayName = (t: number) => { const n = Math.round((day0(Date.now()) - day0(t)) / 86400000); return n <= 0 ? 'اليوم' : n === 1 ? 'أمس' : n < 7 ? DAYS[new Date(t).getDay()] : new Date(t).getDate() + ' ' + MON[new Date(t).getMonth()] + (new Date(t).getFullYear() !== new Date().getFullYear() ? ' ' + new Date(t).getFullYear() : ''); };
export const clock = (t: number) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
export const when = (t: number) => dayName(t) + ' ' + clock(t);
export const mmss = (s: number) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const minutes = (s: number) => (s < 60 ? 'أقل من دقيقة' : count(Math.round(s / 60), 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة'));
export const mb = (b: number) => (b <= 0 ? '0' : b >= 1e9 ? (b / 1e9).toFixed(1) + ' غ.ب' : b >= 1e6 ? (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + ' م.ب' : Math.max(1, Math.round(b / 1e3)) + ' ك.ب');
/** A name between quotation marks, unless it already has some of its own. */
export const quote = (t: string) => (/[«»]/.test(t) ? t : '«' + t + '»');
export const Ltr = ({ children }: Kids) => <bdi dir="ltr">{children}</bdi>;

export function Btn({ children, kind = 'plain', icon, onClick, disabled, busy, wide, small, label, type }: Kids & { kind?: 'main' | 'plain' | 'quiet' | 'bad' | 'paper'; icon?: string; onClick?: (e: any) => void; disabled?: boolean; busy?: boolean; wide?: boolean; small?: boolean; label?: string; type?: 'submit' }) {
  return <button type={type || 'button'} class={cx('btn', kind, wide && 'wide', small && 'small', !children && 'only')} onClick={onClick} disabled={disabled || busy} aria-label={label} aria-busy={busy || undefined}>{busy ? <span class="spin" /> : icon ? <Icon n={icon} s={small ? 18 : 21} fill={icon === 'play'} /> : null}{children ? <span>{children}</span> : null}</button>;
}
export const Tap = ({ n, label, onClick, s = 24, on, fill }: { n: string; label: string; onClick?: (e: any) => void; s?: number; on?: boolean; fill?: boolean }) => <button type="button" class={cx('tap', on && 'on')} aria-label={label} aria-pressed={on === undefined ? undefined : on} onClick={onClick}><Icon n={n} s={s} fill={fill} /></button>;

/** Header of an inner screen: back, title, and at most two actions. */
export function Head({ title, sub, children, root, to }: Kids & { title: ComponentChildren; sub?: ComponentChildren; root?: boolean; to?: string }) { return <header class={cx('head', root && 'root')}>{!root && <Tap n="back" label="رجوع" onClick={() => back(to)} s={26} />}<div class="ttl"><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div class="acts">{children}</div></header>; }
export const Sec = ({ title, side, children, cls }: Kids & { title?: ComponentChildren; side?: ComponentChildren; cls?: string }) => <section class={cx('sec', cls)}>{title && <div class="sech"><h2>{title}</h2>{side}</div>}{children}</section>;
export function Row({ title, sub, lead, end, onClick, cls, label }: { title: ComponentChildren; sub?: ComponentChildren; lead?: ComponentChildren; end?: ComponentChildren; onClick?: () => void; cls?: string; label?: string }) {
  const T = <>{lead != null && <span class="lead">{lead}</span>}<span class="mid"><b>{title}</b>{sub != null && <span class="sub">{sub}</span>}</span></>;
  return <div class={cx('row', cls)}>{onClick ? <button type="button" class="rowb" onClick={onClick} aria-label={label}>{T}</button> : <div class="rowb">{T}</div>}{end != null && <span class="end">{end}</span>}</div>;
}
/** The keyboard inside a group of choices: arrows move and choose, as everywhere on the system. The page reads from the right, so left is onward. */
export const arrows = (e: any) => { const L = [...e.currentTarget.querySelectorAll('[role=radio]')] as HTMLElement[], i = L.indexOf(document.activeElement as HTMLElement), k = e.key; if (i < 0) return; const j = k === 'ArrowLeft' || k === 'ArrowDown' ? i + 1 : k === 'ArrowRight' || k === 'ArrowUp' ? i - 1 : k === 'Home' ? 0 : k === 'End' ? L.length - 1 : -9; if (j === -9) return; e.preventDefault(); const t = L[(j + L.length) % L.length]; t.focus(); t.click(); };
export function Seg<T extends string>({ value, options, onChange, label, wrap }: { value: T; options: { id: T; ar: ComponentChildren }[]; onChange: (v: T) => void; label: string; wrap?: boolean }) { return <div class={cx('seg', wrap && 'wrapd')} role="radiogroup" aria-label={label} onKeyDown={arrows}>{options.map((o, i) => <button type="button" role="radio" aria-checked={o.id === value} tabIndex={o.id === value || (!i && !options.some((x) => x.id === value)) ? 0 : -1} class={cx(o.id === value && 'on')} onClick={() => onChange(o.id)}>{o.ar}</button>)}</div>; }
/** Number with minus and plus; holding a button repeats; tapping the number opens the keyboard. While typing, the old number is only a hint behind the new one:
    Safari drops a selection made on focus, so selecting the old number would leave its digits in front of the typed ones. */
export function Stepper({ value, min, max, step = 1, onChange, label, unit, fmt }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label: string; unit?: string; fmt?: (v: number) => string }) {
  const t = useRef<any>(0), v = useRef(value), inp = useRef<HTMLInputElement>(null), typing = useRef(false); v.current = value; const text = fmt ? fmt(value) : String(value);
  const cl = (x: number) => Math.min(max, Math.max(min, Math.round(x / step) * step)), add = (d: number) => { const x = +cl(v.current + d).toFixed(3); if (x !== v.current) { v.current = x; onChange(x); } };
  const hold = (d: number) => (e: any) => { e.preventDefault(); inp.current?.blur(); add(d); let k = 0; const f = () => { add(d * (++k > 12 ? 5 : 1)); t.current = setTimeout(f, k > 4 ? 70 : 140); }; t.current = setTimeout(f, 420); }, off = () => clearTimeout(t.current); useEffect(() => off, []);
  const done = () => { typing.current = false; const e = inp.current; if (!e) return; e.placeholder = ''; e.style.width = Math.max(2, text.length) + 0.7 + 'ch'; const x = parseFloat(e.value.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/[,٫]/, '.')); if (isFinite(x)) { const y = +Math.min(max, Math.max(min, x)).toFixed(2); if (y !== v.current) onChange(y); e.value = fmt ? fmt(y) : String(y); } else e.value = text; }; useEffect(() => { if (inp.current && !typing.current) inp.current.value = text; }, [text]);
  return <div class="stepper" role="group" aria-label={label}><button type="button" aria-label={label + ' أقل'} onPointerDown={hold(-step)} onPointerUp={off} onPointerLeave={off} onPointerCancel={off} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && add(-step)}><Icon n="minus" s={20} /></button>
    <label class="val"><input ref={inp} type="text" inputMode="decimal" dir="ltr" defaultValue={text} style={{ width: Math.max(2, text.length) + 0.7 + 'ch' }} aria-label={label} onFocus={(e) => { typing.current = true; const f = e.currentTarget; f.style.width = '4.6ch'; f.placeholder = f.value; f.value = ''; }} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'ArrowUp') { e.preventDefault(); typing.current = false; add(step); } else if (e.key === 'ArrowDown') { e.preventDefault(); typing.current = false; add(-step); } }} />{unit && <small>{unit}</small>}</label>
    <button type="button" aria-label={label + ' أكثر'} onPointerDown={hold(step)} onPointerUp={off} onPointerLeave={off} onPointerCancel={off} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && add(step)}><Icon n="plus" s={20} /></button></div>;
}
export function Slider({ value, min, max, step = 0.01, onChange, label, show }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label: string; show?: string }) { const p = ((value - min) / (max - min)) * 100; return <label class="slider"><span class="lab">{label}{show != null && <em><Ltr>{show}</Ltr></em>}</span><input type="range" min={min} max={max} step={step} value={value} style={{ '--p': p + '%' }} onInput={(e) => onChange(+e.currentTarget.value)} /></label>; }
export const Toggle = ({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: ComponentChildren; sub?: ComponentChildren }) => <button type="button" class="toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}><span class="mid"><b>{label}</b>{sub && <span class="sub">{sub}</span>}</span><i class={cx('sw', on && 'on')} /></button>;
export const Empty = ({ icon, title, children, act }: Kids & { icon?: string; title: string; act?: ComponentChildren }) => <div class="empty">{icon && <Icon n={icon} s={40} w={1.3} />}<h3>{title}</h3>{children && <p>{children}</p>}{act && <div class="btns">{act}</div>}</div>;
export const Bar = ({ v, label, ok }: { v: number; label?: string; ok?: boolean }) => <div class={cx('pbar', ok && 'ok')} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-label={label}><i style={{ transform: `scaleX(${Math.max(0.01, Math.min(1, v))})` }} /></div>;
export const Note = ({ children, kind, box }: Kids & { kind?: 'warn' | 'bad' | 'ok'; box?: boolean }) => <p class={cx('note', kind, box && 'box')}>{kind && <Icon n={kind === 'ok' ? 'check' : 'warn'} s={19} />}<span>{children}</span></p>;
export const Field = ({ label, children, hint }: Kids & { label: string; hint?: string }) => <label class="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
export function Pick({ accept, multiple, capture, onFiles, children, kind = 'plain', icon, wide, disabled, small }: Kids & { accept: string; multiple?: boolean; capture?: 'user' | 'environment'; onFiles: (f: File[]) => void; kind?: string; icon?: string; wide?: boolean; disabled?: boolean; small?: boolean }) { return <label class={cx('btn', kind, wide && 'wide', small && 'small', disabled && 'off')}>{icon && <Icon n={icon} s={21} />}<span>{children}</span><input type="file" accept={accept} multiple={multiple} capture={capture as any} disabled={disabled} onChange={(e) => { const f = [...(e.currentTarget.files || [])]; e.currentTarget.value = ''; if (f.length) onFiles(f); }} /></label>; }

/** A group of facts or actions that belong together on a page. */
export const Card = ({ title, side, children, cls }: Kids & { title?: ComponentChildren; side?: ComponentChildren; cls?: string }) => <section class={cx('card', cls)}>{title && <div class="sech"><h2>{title}</h2>{side}</div>}{children}</section>;
/** How much of a goal is reached: a ring with a word or a number inside. */
export function Ring({ v, size = 76, w = 7, ok, children, label }: Kids & { v: number; size?: number; w?: number; ok?: boolean; label: string }) { const r = (size - w) / 2, c = 2 * Math.PI * r, x = Math.max(0, Math.min(1, v)); return <div class={cx('ring', ok && 'ok')} style={{ width: size + 'px', height: size + 'px' }} role="progressbar" aria-label={label} aria-valuenow={Math.round(x * 100)}><svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><circle class="a" cx={size / 2} cy={size / 2} r={r} fill="none" stroke-width={w} /><circle class="b" cx={size / 2} cy={size / 2} r={r} fill="none" stroke-width={w} stroke-linecap="round" stroke-dasharray={c} stroke-dashoffset={c * (1 - x)} style={{ opacity: x > 0.005 ? 1 : 0 }} /></svg><div>{children}</div></div>; }
/** A password box whose text can be shown. */
export function Secret({ label, value, onInput, auto, hint, min }: { label: string; value: string; onInput: (v: string) => void; auto: 'new-password' | 'current-password'; hint?: string; min?: number }) { const [see, setSee] = useState(false); return <label class="field"><span>{label}</span><span class="pw" style={{ display: 'block' }}><input {...({ type: see ? 'text' : 'password' } as any)} dir="ltr" required minLength={min} value={value} autoComplete={auto} autoCapitalize="none" spellcheck={false} aria-label={label} onInput={(e) => onInput(e.currentTarget.value)} /><Tap n={see ? 'eyeoff' : 'eye'} label={see ? 'أخفِ كلمة المرور' : 'أظهر كلمة المرور'} s={21} onClick={(e) => { e.preventDefault(); setSee(!see); }} /></span>{hint && <small>{hint}</small>}</label>; }
export const Find = ({ value, onInput, label }: { value: string; onInput: (v: string) => void; label: string }) => <div class="find0"><Icon n="search" s={21} /><input class="ta" type="search" placeholder={label} aria-label={label} value={value} onInput={(e) => onInput(e.currentTarget.value)} /></div>;
export const Scroll = ({ children }: Kids) => <div class="scrollx">{children}</div>;

/* ---------- things above the page ---------- */
interface SheetState { title: string; body: () => ComponentChildren; full?: boolean; onClose?: () => void; /** the page it was opened on: it goes with it */ on: string; /** no two sheets share anything */ k: number }
const sheet = signal<SheetState | null>(null), toastMsg = signal<{ t: string; k: number; act?: { ar: string; go: () => void } } | null>(null); let tt: any = 0, serial = 0;
const pageNow = () => route.peek().name + '/' + route.peek().id, shut = (s: SheetState | null) => { try { s?.onClose?.(); } catch (e) { fault('sheet', e, s?.title); } };
/** Opens a sheet. One that is open already is closed by it, and whoever waited for its answer gets one. */
export const openSheet = (title: string, body: () => ComponentChildren, o: { full?: boolean; onClose?: () => void } = {}) => { const was = sheet.peek(); sheet.value = { title, body, ...o, on: pageNow(), k: ++serial }; shut(was); };
export const closeSheet = () => { const s = sheet.peek(); sheet.value = null; shut(s); };
export function toast(t: string, ms = 3400, act?: { ar: string; go: () => void }) { toastMsg.value = { t, k: Date.now(), act }; clearTimeout(tt); tt = setTimeout(() => { toastMsg.value = null; }, ms); }
export const ask = (title: string, text: string, yes: string, danger = false) => new Promise<boolean>((res) => { let v = false; openSheet(title, () => <div class="stack"><p class="lead">{text}</p><div class="btns"><Btn kind={danger ? 'bad' : 'main'} onClick={() => { v = true; closeSheet(); }}>{yes}</Btn><Btn kind="quiet" onClick={closeSheet}>إلغاء</Btn></div></div>, { onClose: () => res(v) }); });
/* What stands in a sheet is a part of its own. When it fails, the sheet says so and can still be closed: the page under it, and every other sheet, go on as before. */
function Words({ f }: { f: () => ComponentChildren }) { return <>{f()}</>; }
function Inside({ s }: { s: SheetState }) { const [err] = useErrorBoundary((e) => fault('sheet', e, s.title)); return err ? <div class="stack"><Note kind="bad" box>توقفت هذه النافذة. بياناتك محفوظة كما هي. أغلقها وأعد المحاولة.</Note><Btn wide onClick={closeSheet}>أغلقها</Btn></div> : <Words f={s.body} />; }
export function Overlay() {
  const s = sheet.value, t = toastMsg.value, at = route.value.key, ref = useRef<HTMLDivElement>(null), y0 = useRef<number | null>(null), [dy, setDy] = useState(0);
  // a sheet leaves with the page it belongs to, however that page was left
  useLayoutEffect(() => { const q = sheet.peek(); if (q && q.on !== pageNow()) closeSheet(); }, [at]);
  // what was said about one page leaves with it; what is said while the page changes, and what still has a button, stays
  useEffect(() => { const m = toastMsg.value; if (m && !m.act && Date.now() - m.k > 700) toastMsg.value = null; }, [at]);
  // the focus moves to the sheet before it is seen, and never away from a field in it that was touched at once
  useLayoutEffect(() => { if (!s) return; const last = document.activeElement as HTMLElement | null; if (!ref.current?.contains(last)) ref.current?.focus(); setDy(0); const off = onBack(() => { closeSheet(); return true; }), key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeSheet(); if (e.key !== 'Tab' || !ref.current) return; const L = [...ref.current.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex="0"]')].filter((x) => !(x as any).disabled && x.tabIndex >= 0 && x.getClientRects().length), a = document.activeElement; if (!L.length) return; if (e.shiftKey ? a === L[0] || a === ref.current : a === L[L.length - 1]) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } }; document.addEventListener('keydown', key); return () => { off(); document.removeEventListener('keydown', key); try { last?.focus?.({ preventScroll: true }); } catch { /* gone */ } }; }, [s]);
  return <>{s && <div class="veil" onClick={(e) => e.target === e.currentTarget && closeSheet()}><div class={cx('sheet', s.full && 'full')} role="dialog" aria-modal="true" aria-label={s.title} tabIndex={-1} ref={ref} style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}>
    <div class="grab" onPointerDown={(e) => { y0.current = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (y0.current != null) setDy(Math.max(0, e.clientY - y0.current)); }} onPointerUp={() => { if (dy > 90) closeSheet(); y0.current = null; setDy(0); }} onPointerCancel={() => { y0.current = null; setDy(0); }}><i /></div>
    <div class="sheeth"><h2>{s.title}</h2><Tap n="close" label="إغلاق" onClick={closeSheet} /></div><div class="sheetb"><Inside s={s} key={s.k} /></div></div></div>}
    <div class="toasts" role="status" aria-live="polite">{t && <div class="toast" key={t.k}><span>{t.t}</span>{t.act && <button type="button" onClick={() => { toastMsg.value = null; t.act!.go(); }}>{t.act.ar}</button>}</div>}</div></>;
}
/** Small menu of actions in a sheet. */
export const menu = (title: string, items: { icon: string; ar: string; sub?: string; bad?: boolean; go: () => void }[]) => openSheet(title, () => <div class="menu">{items.map((i) => <button type="button" class={cx(i.bad && 'bad')} onClick={() => { closeSheet(); i.go(); }}><Icon n={i.icon} /><span class="mid"><b>{i.ar}</b>{i.sub && <span class="sub">{i.sub}</span>}</span></button>)}</div>);
/** Runs f on every frame while the screen is shown. */
/** The phone takes the microphone and the camera away from an app that is not on show. What was listening then stops by itself, and says so when the player is back. */
export function useLeaving(on: boolean, leave: () => void, back: () => void = () => {}) { const f = useRef({ leave, back }); f.current = { leave, back }; useEffect(() => { if (!on) return; const h = () => (document.hidden ? f.current.leave() : f.current.back()); document.addEventListener('visibilitychange', h); return () => document.removeEventListener('visibilitychange', h); }, [on]); }
export function useFrame(f: (t: number) => void, on = true) { const r = useRef(f); r.current = f; useEffect(() => { if (!on) return; let id = 0; const k = (t: number) => { r.current(t); id = requestAnimationFrame(k); }; id = requestAnimationFrame(k); return () => cancelAnimationFrame(id); }, [on]); }
export function useWidth(): [{ current: HTMLDivElement | null }, number] { const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(0); useEffect(() => { const el = ref.current; if (!el) return; const f = () => setW(Math.round(el.clientWidth)); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []); return [ref, w]; }
/** A local web address for a stored picture or film, released when the screen closes. */
export function useBlobUrl(b: Page | Blob | null | undefined): string { const [u, setU] = useState(''); useEffect(() => { let x = '', live = true; setU(''); if (b) blobOf(b as Page).then((f) => { if (live) setU((x = URL.createObjectURL(f))); }).catch(() => {}); return () => { live = false; /* a picture that is just being opened still reads from its address after its page was left */ if (x) setTimeout(() => URL.revokeObjectURL(x), 5000); }; }, [b]); return u; }
/** The address of a film that is shown. Safari sometimes leaves a film from the device unopened without a word, or refuses it although it is whole.
    It then gets a new address and is asked for again; a film that is still refused after that is said to be so, with a button to try once more.
    A phone that took long to take the film out of the archive is given longer to open it: asking again would only make it start over. */
export function useFilm(v: { current: HTMLVideoElement | null }, b: Page | Blob | null | undefined): { url: string; bad: boolean; again: () => void } {
  const [k, setK] = useState(0), [url, setUrl] = useState(''), [bad, setBad] = useState(false), slow = useRef(0), WAIT = [300, 1500, 4000, 8000], turn = k % 5;
  useEffect(() => { let x = '', live = true; const t0 = performance.now(); setUrl(''); if (b) blobOf(b as Page).then((f) => { slow.current = performance.now() - t0; if (live) setUrl((x = URL.createObjectURL(turn ? f.slice(0, f.size, f.type) : f))); }).catch(() => { if (live) setBad(true); }); return () => { live = false; /* a film that is just being opened still reads from its address after it has left the page */ if (x) setTimeout(() => URL.revokeObjectURL(x), 5000); }; }, [b, k]);
  useEffect(() => {
    const e = v.current; if (!e || !url) return; let t: any = 0; const next = () => { if (turn < 4) { clearTimeout(t); t = setTimeout(() => setK(k + 1), WAIT[turn]); } }, no = () => { if (turn < 4) next(); else setBad(true); }, open = () => { clearTimeout(t); clearTimeout(still); setBad(false); }, still = setTimeout(() => { if (e.readyState === 0 && !e.error && e.paused) next(); }, 4500 + 3 * slow.current);
    if (e.error) no(); e.addEventListener('error', no); e.addEventListener('loadedmetadata', open); return () => { clearTimeout(t); clearTimeout(still); e.removeEventListener('error', no); e.removeEventListener('loadedmetadata', open); /* the page is left: Safari would go on reading the film for a player that nobody sees */ if (e.getAttribute('src') === url) { e.pause(); e.removeAttribute('src'); e.load(); } };
  }, [url]);
  return { url, bad, again: () => { setBad(false); setK(k - turn + 5); } };
}
/** What stands in the place of a film that the phone does not open. */
export const NoFilm = ({ again }: { again: () => void }) => <div class="stack" style={{ gap: '10px' }}><Note box><b>لم يفتح الهاتف هذا الفيديو.</b> هو محفوظ كما هو، ويمكن تنزيله من «ملفاتي».</Note><Btn small icon="refresh" onClick={again}>أعد المحاولة</Btn></div>;
export type { JSX };
