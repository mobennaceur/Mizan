/* The film of a take next to its sheet: the green line stands where the player really was at each moment, taken from the measured times. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Btn, NoFilm, Note, Seg, useFilm } from '../ui/kit.tsx';
import { type Cur, LEVEL, PictureView, ScoreView, type Spot } from '../ui/views.tsx';
import { settings, stillOf, videoBlob, videos } from '../store.ts';
import type { PageMap } from '../intake.ts';
import { tickOf } from '../audio/cursor.ts';
import type { Page } from '../data/vault.ts';
import type { Performance, Piece } from '../../engine/score.ts';
import type { TakeRec } from '../../engine/progress.ts';

/** Where the player was at a moment of the film: the note struck last, and how far the time has gone towards the next one that was heard. */
export function timeline(t: TakeRec, perf: Performance) {
  const T = perf.events.map((e, i) => ({ e, r: t.n[i], i })).filter((x) => x.r && x.r[9] != null && !(x.r[8] & 17)).map((x) => ({ t: x.r[9]!, i: x.i, bad: x.r[1] >= 2 })).sort((a, b) => a.t - b.t); let k = 0;
  return { first: T[0]?.t ?? 0, last: T[T.length - 1]?.t ?? 0, at(s: number): (Cur & { i: number }) | null { if (!T.length || s < T[0].t - 0.05) return null; if (k >= T.length || T[k].t > s) k = 0; while (k + 1 < T.length && T[k + 1].t <= s) k++; const a = T[k], b = T[k + 1], e = perf.events[a.i], n = perf.events[a.i + 1], end = b ? b.t - (b.i > a.i + 1 ? 0 : 0) : a.t + (e.dur / 48) * (60 / t.bpm), stop = !!b && b.t - a.t > (e.dur / 48) * (60 / t.bpm) * 2.2 + 0.3 && b.i === a.i + 1; const f = Math.max(0, Math.min(1, (s - a.t) / Math.max(0.05, stop ? (e.dur / 48) * (60 / t.bpm) : end - a.t))); return { mi: e.mi, ni: e.ni, i: a.i, to: n ? { mi: n.mi, ni: n.ni } : null, f, k: tickOf(perf, a.i, f), look: stop && s - a.t > (e.dur / 48) * (60 / t.bpm) ? 'wait' : a.bad ? 'err' : '' }; } };
}
/** What another part of the screen may ask of the film: the moment, in the time of the measurement, and to play a stretch. */
export interface Reel { time: () => number; play: (a: number, b?: number) => void }
export function Replay({ t, piece, perf, pages, maps, col, from, reel, onRun, ver = '' }: { t: TakeRec; piece: Piece; perf: Performance; pages: Page[] | null; maps: PageMap[]; col: (s: Spot) => string | null; from?: number | null; reel?: { current: Reel | null }; onRun?: (on: boolean) => void; ver?: string }) {
  const [blob, setBlob] = useState<Blob | null | undefined>(undefined), v = useRef<HTMLVideoElement>(null), { url, bad, again } = useFilm(v, blob), [on, setOn] = useState(false), [rate, setRate] = useState('1'), [page, setPage] = useState(0), [say, setSay] = useState(''), L = useMemo(() => timeline(t, perf), [t.id, t.n]), off = t.off || 0, m = videos.value.find((x) => x.id === t.vid), sound = !!m && /^audio\//.test(m.type), still = sound ? '' : stillOf(t.vid);
  useEffect(() => { let ok = true; videoBlob(t.vid).then((x) => ok && setBlob(x)); return () => { ok = false; }; }, [t.vid]);
  useEffect(() => { const e = v.current as any; if (e) { e.preservesPitch = true; e.webkitPreservesPitch = true; e.playbackRate = +rate; } }, [rate, url]);
  const jump = (s: number, play = true) => { const e = v.current; if (!e) return; e.currentTime = Math.max(0, s - off); if (play) e.play().catch(() => {}); }; useEffect(() => { if (from == null || !url) return; const e = v.current!, f = () => jump(from - 0.3); if (e.readyState >= 1) f(); else e.addEventListener('loadedmetadata', f, { once: true }); }, [from, url]);
  const until = useRef(0); if (reel) reel.current = { time: () => (v.current?.currentTime || 0) + off, play: (a, b) => { until.current = b ? b - off : 0; jump(a); } };
  const cursor = (): Cur | null => { const e = v.current, c = e ? L.at(e.currentTime + off) : null; if (c) { const k = maps.findIndex((x) => c.mi >= x.from && c.mi <= x.to); if (k >= 0 && k !== page) setPage(k); const w = 'المازورة ' + (c.mi + 1) + (c.look === 'wait' ? '، توقف' : ''); if (w !== say) setSay(w); } return c; };
  const tap = (s: Spot) => { const i = perf.events.findIndex((e, k) => e.mi === s.mi && e.ni >= s.ni && t.n[k]?.[9] != null); if (i >= 0) jump(t.n[i][9]! - 0.4); };
  if (!t.vid || blob === null) return <Note box>الفيديو غير محفوظ على هذا الجهاز، والتقييم محفوظ كاملاً. فعّل حفظ التسجيلات في الإعدادات لتشاهده مع النوتة.</Note>;
  return <div class="replay"><div class="stack rfilm" style={{ gap: '8px' }}>{bad ? <NoFilm again={again} /> : url ? <video ref={v} class="film" src={url} poster={still || undefined} controls playsInline style={sound ? { height: '64px' } : undefined} onPlay={() => { setOn(true); onRun?.(true); }} onPause={() => { setOn(false); until.current = 0; onRun?.(false); }} onTimeUpdate={() => { const e = v.current; if (e && until.current && e.currentTime >= until.current) e.pause(); }} onSeeked={() => setSay(' ')} /> : still ? <img class="film" src={still} alt="" /> : <div class="film skel" style={{ height: sound ? '64px' : '180px' }} />}<Seg label="سرعة العرض" value={rate} options={[{ id: '0.5', ar: 'نصف السرعة' }, { id: '0.75', ar: '75%' }, { id: '1', ar: 'العادية' }]} onChange={setRate} /><div class="cols"><span class="small dimt" role="status">{say.trim() || 'المس أي نوتة لترى لحظتها'}</span><span class="fix"><Btn small kind="quiet" icon="refresh" onClick={() => jump(L.first - 0.6)}>من أول نغمة</Btn></span></div></div>
    {pages && maps[page]?.map.ok ? <PictureView page={pages[page]} map={maps[page].map} perf={perf} piece={piece} cursor={cursor} running={on} onTap={tap} marks={(s) => { const c = col(s); return c && c !== LEVEL[0] ? { color: c } : null; }} /> : <div class="paper"><ScoreView piece={piece} perf={perf} sp={Math.min(10, settings.value.staff)} ver={t.id + 'r' + ver} colors={(_s, mi, ni) => { const c = col({ mi, ni }); return c && c !== LEVEL[0] ? c : null; }} cursor={cursor} running={on} onTap={tap} follow={false} /></div>}</div>;
}
