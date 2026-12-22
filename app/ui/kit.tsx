/* The pieces every screen is built from. */
import { type ComponentChildren, type JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Icon } from './icons.tsx';
import { back, onBack } from '../nav.ts';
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
export const mb = (b: number) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' غ.ب' : b >= 1e6 ? (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + ' م.ب' : Math.max(1, Math.round(b / 1e3)) + ' ك.ب');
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
export function Seg<T extends string>({ value, options, onChange, label, wrap }: { value: T; options: { id: T; ar: ComponentChildren }[]; onChange: (v: T) => void; label: string; wrap?: boolean }) { return <div class={cx('seg', wrap && 'wrapd')} role="radiogroup" aria-label={label}>{options.map((o) => <button type="button" role="radio" aria-checked={o.id === value} class={cx(o.id === value && 'on')} onClick={() => onChange(o.id)}>{o.ar}</button>)}</div>; }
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
export const Bar = ({ v, label }: { v: number; label?: string }) => <div class="pbar" role="progressbar" aria-valuenow={Math.round(v * 100)} aria-label={label}><i style={{ transform: `scaleX(${Math.max(0.01, Math.min(1, v))})` }} /></div>;
export const Note = ({ children, kind }: Kids & { kind?: 'warn' | 'bad' | 'ok' }) => <p class={cx('note', kind)}>{kind && <Icon n={kind === 'ok' ? 'check' : 'warn'} s={19} />}<span>{children}</span></p>;
export const Field = ({ label, children, hint }: Kids & { label: string; hint?: string }) => <label class="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
export function Pick({ accept, multiple, capture, onFiles, children, kind = 'plain', icon, wide, disabled, small }: Kids & { accept: string; multiple?: boolean; capture?: 'user' | 'environment'; onFiles: (f: File[]) => void; kind?: string; icon?: string; wide?: boolean; disabled?: boolean; small?: boolean }) { return <label class={cx('btn', kind, wide && 'wide', small && 'small', disabled && 'off')}>{icon && <Icon n={icon} s={21} />}<span>{children}</span><input type="file" accept={accept} multiple={multiple} capture={capture as any} disabled={disabled} onChange={(e) => { const f = [...(e.currentTarget.files || [])]; e.currentTarget.value = ''; if (f.length) onFiles(f); }} /></label>; }

/* ---------- things above the page ---------- */
interface SheetState { title: string; body: () => ComponentChildren; full?: boolean; onClose?: () => void }
const sheet = signal<SheetState | null>(null), toastMsg = signal<{ t: string; k: number; act?: { ar: string; go: () => void } } | null>(null); let tt: any = 0;
export const openSheet = (title: string, body: () => ComponentChildren, o: { full?: boolean; onClose?: () => void } = {}) => { sheet.value = { title, body, ...o }; };
export const closeSheet = () => { const s = sheet.value; sheet.value = null; s?.onClose?.(); };
export function toast(t: string, ms = 3400, act?: { ar: string; go: () => void }) { toastMsg.value = { t, k: Date.now(), act }; clearTimeout(tt); tt = setTimeout(() => { toastMsg.value = null; }, ms); }
export const ask = (title: string, text: string, yes: string, danger = false) => new Promise<boolean>((res) => { let done = false; const end = (v: boolean) => { if (done) return; done = true; sheet.value = null; res(v); }; openSheet(title, () => <div class="stack"><p class="lead">{text}</p><div class="btns"><Btn kind={danger ? 'bad' : 'main'} onClick={() => end(true)}>{yes}</Btn><Btn kind="quiet" onClick={() => end(false)}>إلغاء</Btn></div></div>, { onClose: () => end(false) }); });
export function Overlay() {
  const s = sheet.value, t = toastMsg.value, ref = useRef<HTMLDivElement>(null), y0 = useRef<number | null>(null), [dy, setDy] = useState(0);
  useEffect(() => { if (!s) return; const last = document.activeElement as HTMLElement | null; ref.current?.focus(); setDy(0); const off = onBack(() => { closeSheet(); return true; }), key = (e: KeyboardEvent) => e.key === 'Escape' && closeSheet(); document.addEventListener('keydown', key); document.body.classList.add('held'); return () => { off(); document.removeEventListener('keydown', key); document.body.classList.remove('held'); try { last?.focus?.({ preventScroll: true }); } catch { /* gone */ } }; }, [s]);
  return <>{s && <div class="veil" onClick={(e) => e.target === e.currentTarget && closeSheet()}><div class={cx('sheet', s.full && 'full')} role="dialog" aria-modal="true" aria-label={s.title} tabIndex={-1} ref={ref} style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}>
    <div class="grab" onPointerDown={(e) => { y0.current = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (y0.current != null) setDy(Math.max(0, e.clientY - y0.current)); }} onPointerUp={() => { if (dy > 90) closeSheet(); y0.current = null; setDy(0); }}><i /></div>
    <div class="sheeth"><h2>{s.title}</h2><Tap n="close" label="إغلاق" onClick={closeSheet} /></div><div class="sheetb">{s.body()}</div></div></div>}
    <div class="toasts" role="status" aria-live="polite">{t && <div class="toast" key={t.k}><span>{t.t}</span>{t.act && <button type="button" onClick={() => { toastMsg.value = null; t.act!.go(); }}>{t.act.ar}</button>}</div>}</div></>;
}
/** Small menu of actions in a sheet. */
export const menu = (title: string, items: { icon: string; ar: string; sub?: string; bad?: boolean; go: () => void }[]) => openSheet(title, () => <div class="menu">{items.map((i) => <button type="button" class={cx(i.bad && 'bad')} onClick={() => { closeSheet(); i.go(); }}><Icon n={i.icon} /><span class="mid"><b>{i.ar}</b>{i.sub && <span class="sub">{i.sub}</span>}</span></button>)}</div>);
/** Runs f on every frame while the screen is shown. */
export function useFrame(f: (t: number) => void, on = true) { const r = useRef(f); r.current = f; useEffect(() => { if (!on) return; let id = 0; const k = (t: number) => { r.current(t); id = requestAnimationFrame(k); }; id = requestAnimationFrame(k); return () => cancelAnimationFrame(id); }, [on]); }
export function useWidth(): [{ current: HTMLDivElement | null }, number] { const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(0); useEffect(() => { const el = ref.current; if (!el) return; const f = () => setW(Math.round(el.clientWidth)); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []); return [ref, w]; }
/** A local web address for a stored picture or film, released when the screen closes. */
export function useBlobUrl(b: Blob | null | undefined): string { const [u, setU] = useState(''); useEffect(() => { if (!b) { setU(''); return; } const x = URL.createObjectURL(b); setU(x); return () => URL.revokeObjectURL(x); }, [b]); return u; }
export type { JSX };
