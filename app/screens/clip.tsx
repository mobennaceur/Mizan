/* Listening back: the player's own recording at one place, and the right version of the same place. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Btn, NoFilm, Note, Seg, openSheet, useFilm } from '../ui/kit.tsx';
import { stillOf, videoBlob, videos } from '../store.ts';
import { Transport } from '../audio/transport.ts';
import { ScoreView } from '../ui/views.tsx';
import { curAt } from '../audio/cursor.ts';
import { type Piece, performance as perform } from '../../engine/score.ts';
import type { TakeRec } from '../../engine/progress.ts';

export function Film({ vid, a, b, big }: { vid: string; a?: number; b?: number; big?: boolean }) {
  const [blob, setBlob] = useState<Blob | null | undefined>(undefined), v = useRef<HTMLVideoElement>(null), { url, bad, again } = useFilm(v, blob), [rate, setRate] = useState('1'), m = videos.value.find((x) => x.id === vid); useEffect(() => { let live = true; videoBlob(vid).then((x) => live && setBlob(x)); return () => { live = false; }; }, [vid]);
  useEffect(() => { const e = v.current; if (!e || !url) return; const from = Math.max(0, a ?? 0), seek = () => { try { e.currentTime = from; } catch { /* not ready */ } if (a != null) e.play().catch(() => {}); }; if (e.readyState >= 1) seek(); else e.addEventListener('loadedmetadata', seek, { once: true }); const tick = () => { if (b != null && e.currentTime > b) { e.currentTime = from; } }; e.addEventListener('timeupdate', tick); return () => { e.removeEventListener('timeupdate', tick); e.pause(); }; }, [url, a, b]); useEffect(() => { const e = v.current as any; if (e) { e.preservesPitch = true; e.webkitPreservesPitch = true; e.playbackRate = +rate; } }, [rate, url]);
  if (blob === null) return <Note>التسجيل الأصلي غير محفوظ على هذا الهاتف، والتقييم محفوظ كاملاً.</Note>; if (bad) return <NoFilm again={again} />; const sound = m && /^audio\//.test(m.type), still = sound ? '' : stillOf(vid), size = sound ? { height: '64px' } : big ? undefined : { maxHeight: '38vh' }; if (!url && !still) return <p class="dimt small">فتح التسجيل…</p>;
  return <div class="stack">{url ? <video ref={v} class="film" src={url} poster={still || undefined} controls playsInline style={size} /> : <img class="film" src={still} alt="" style={size} />}<Seg label="سرعة العرض" value={rate} options={[{ id: '0.5', ar: 'نصف السرعة' }, { id: '0.75', ar: '75%' }, { id: '1', ar: 'العادية' }]} onChange={setRate} /></div>;
}
export const hearMine = (t: TakeRec, from: number, to: number, title: string) => openSheet(title, () => <div class="stack">{t.vid ? <Film vid={t.vid} a={Math.max(0, from - ((t as any).off || 0) - 0.25)} b={to - ((t as any).off || 0) + 0.35} /> : <Note>لم يُحفظ التسجيل مع هذا التقييم، فلا يمكن سماعه. فعّل حفظ التسجيلات في الإعدادات.</Note>}<p class="small dimt">يُعاد المقطع حتى توقفه.</p></div>);
/** Plays bars a..b of a piece as written, with the notes shown. */
export function Right({ piece, a, b, bpm }: { piece: Piece; a: number; b: number; bpm: number }) {
  const [rate, setRate] = useState('1'), cut = useMemo((): Piece => ({ ...piece, measures: piece.measures.slice(a, b + 1), formSegs: [], form: [] }), [piece, a, b]), perf = useMemo(() => perform(cut), [cut]), T = useRef(new Transport({ perf, bpm, rhythm: null, click: true, countIn: false, loop: true, oud: 1, rest: 0.6 })).current, on = T.playing.value; useEffect(() => { T.play(0); return () => T.stop(); }, []); useEffect(() => { T.set({ bpm: bpm * +rate }); }, [rate]);
  return <div class="stack"><div class="paper" style={{ margin: '0 calc(-1 * var(--pad))' }}><ScoreView piece={cut} perf={perf} sp={10} numbers={false} follow={false} running={on} cursor={() => curAt(perf, T.now(), T.waiting)} /></div><Seg label="السرعة" value={rate} options={[{ id: '0.6', ar: '60%' }, { id: '0.8', ar: '80%' }, { id: '1', ar: 'سرعتك ' + Math.round(bpm) }]} onChange={setRate} /><Btn wide icon={on ? 'pause' : 'play'} onClick={() => (on ? T.stop() : T.play(0))}>{on ? 'أوقف' : 'أعد'}</Btn></div>;
}
export const hearRight = (piece: Piece, a: number, b: number, bpm: number) => openSheet(a === b ? 'المازورة ' + (a + 1) + ' كما كُتبت' : 'من المازورة ' + (a + 1) + ' إلى ' + (b + 1) + ' كما كُتبت', () => <Right piece={piece} a={a} b={b} bpm={bpm} />);
