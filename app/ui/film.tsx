/* The bytes of a film for the page that shows it. What lies on this device is there at once. What was filmed on another device lies in the account: a short film comes from there by itself, a long one when it is asked for,
   because it may cost the player his mobile data; both say how far they are, and stay on this device from then on. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Bar, Btn, Icon, mb } from './kit.tsx';
import { fetchFilm, filmFar, filmHere, stillOf, videos } from '../store.ts';
/** Up to this size a film is fetched without a question. */
export const ALONE = 25e6;
export interface Stored { /** undefined: not known yet, or still in the account; null: it is nowhere */ blob: Blob | null | undefined; /** its size when it lies in the account only */ far: number; /** 0 to 1 while it comes */ p: number | null; err: string; get: () => void }
export function useStored(vid: string | null | undefined): Stored {
  const [s, set] = useState<Omit<Stored, 'get'>>({ blob: undefined, far: 0, p: null, err: '' }), now = useRef(0), get = () => { const k = ++now.current, far = filmFar(vid); if (!vid || !far) return; set({ blob: undefined, far, p: 0, err: '' }); fetchFilm(vid, (p) => k === now.current && set({ blob: undefined, far, p, err: '' })).then((blob) => k === now.current && set({ blob, far: 0, p: null, err: '' }), (e) => { console.warn('film: ' + (e?.message || e)); if (k === now.current) set({ blob: undefined, far, p: null, err: navigator.onLine === false ? 'لا اتصال بالإنترنت الآن. الفيديو محفوظ في حسابك، ويُنزَّل حين يعود الاتصال.' : 'لم يكتمل التنزيل. الفيديو محفوظ في حسابك، فحاول مرة أخرى.' }); }); };
  useEffect(() => { const k = ++now.current; set({ blob: undefined, far: 0, p: null, err: '' }); filmHere(vid).then((blob) => { if (k !== now.current) return; const far = blob ? 0 : filmFar(vid); if (blob || !far) set({ blob, far: 0, p: null, err: '' }); else if (far <= ALONE) get(); else set({ blob: undefined, far, p: null, err: '' }); }); return () => { now.current++; }; }, [vid, !!filmFar(vid)]);
  return { ...s, get };
}
/** Stands where the film will be, as long as that lies in the account. */
export function FarFilm({ s, vid }: { s: Stored; vid: string }) {
  const still = stillOf(vid), v = videos.value.find((x) => x.id === vid), what = v && /^audio\//.test(v.type) ? 'التسجيل' : 'الفيديو';
  return <div class="farfilm" style={still ? { backgroundImage: `linear-gradient(rgba(6,24,29,.72), rgba(6,24,29,.82)), url("${still}")` } : undefined}><Icon n="cloud" s={30} />{s.p != null ? <><p role="status">يُنزَّل {what} من حسابك: {Math.round(100 * s.p)}% من {mb(s.far)}</p><Bar v={s.p} label="تقدّم التنزيل" /></> : <><p>{s.err || what + ' محفوظ في حسابك (' + mb(s.far) + ')، وليس على هذا الجهاز بعد.'}</p><Btn small kind="main" icon="down" onClick={s.get}>{s.err ? 'حاول من جديد' : 'نزّله إلى هنا'}</Btn></>}</div>;
}
