/* The path of the melody as the player reads it: the whole line with its phrases on it, then the phrases one by one, each with its own drawing, where it closes and what it takes up
   again. The same for a score and for a recording. The player joins or divides phrases where the division is not his. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Btn, Sec, Tap, count, cx, menu, useWidth } from './kit.tsx';
import type { Tone } from '../../engine/mode.ts';
import { type Close, type Line, type Sayr, halve } from '../../engine/sayr.ts';
import type { Stage, Verdict } from '../../engine/verdict.ts';
import { maqamInfo } from '../../engine/maqam.ts';

/** Each jins keeps its colour through the whole page: the first jins of the maqam in gold, those that belong to it in blue, a visitor in red. */
export const legColor = (g: Stage) => (g.few ? 'var(--line2)' : g.role === 'root' ? 'var(--fill)' : g.role === 'part' ? 'var(--info)' : g.role === 'in' ? 'var(--ok)' : 'var(--l3)');
const END: Record<Close, string> = { home: 'var(--fill)', high: 'var(--gold)', mid: 'var(--info)', other: 'var(--dim)' };

export interface Told { T: Tone[]; s: Sayr; /** the part of the path of ajnas that each note lies in, where the notes are not those of the verdict */ legs?: number[]; /** the order in which a written piece plays its phrases */ order?: number[]; at: (a: number, b: number) => string; play?: (a: number, b: number) => void; playAr?: string; /** keeps the ends of the phrases as the player sets them, in the time of the notes; null gives them back to the app */ cut: (ends: number[] | null) => void }

/** The notes a..b as short bars at their true height, with the lines of the resting note, the ghammaz and the octave behind them. */
function Curve({ v, d, a, b, w, h, names, now, on, tap }: { v: Verdict; d: Told; a: number; b: number; w: number; h: number; names?: boolean; now?: number; on?: number; tap?: (k: number) => void }) {
  const { T, s } = d, span = useMemo(() => { let lo = 0, hi = s.mid?.c ?? 500; for (const x of T) { const c = x.c - v.base; if (c < lo) lo = c; if (c > hi) hi = c; } return [lo - 70, hi + 70]; }, [T, v, s]), L = names ? 46 : 4, t0 = T[a].t, t1 = T[b].t + T[b].d, X = (t: number) => L + ((t - t0) / (t1 - t0 || 1)) * (w - L - 7), Y = (c: number) => 8 + ((span[1] - c) / (span[1] - span[0])) * (h - 16);
  const P = new Map<string, string>(), G = legsOf(v, d); let line = '', q = 0; for (let i = a; i <= b; i++) { while (q < s.lines.length - 1 && i > s.lines[q].b) q++; const g = v.path[G[i]], c = g ? legColor(g) : 'var(--dim)', y = Y(T[i].c - v.base).toFixed(1), x = X(T[i].t).toFixed(1), e = Math.max(X(T[i].t) + 1.5, X(T[i].t + T[i].d) - 1).toFixed(1); P.set(c, (P.get(c) || '') + 'M' + x + ' ' + y + 'H' + e); line += (i === a || i === s.lines[q].a ? 'M' : 'L') + x + ' ' + y + 'H' + e; }
  const lines: [number, string, string][] = [[0, 'القرار', 'var(--gold)']]; if (s.mid) lines.push([s.mid.c, 'الغمّاز', 'var(--info)']); if (span[1] > 1150) lines.push([1200, 'الجواب', 'var(--gold)']); if (span[0] < -1150) lines.push([-1200, 'القرار', 'var(--gold)']); const F = s.lines.filter((l) => l.b >= a && l.a <= b);
  return <svg class="curve" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden={!names} role={names ? 'img' : undefined} aria-label={names ? 'سير اللحن من اليسار إلى اليمين. ' + s.said.join(' ') : undefined}>
    {names && F.map((l) => { const k = s.lines.indexOf(l), x = X(l.t0), e = X(l.t1), y = Y(l.top.c) - 6; return <rect class={cx('jb', on === k && 'on')} x={x} y={y} width={Math.max(2, e - x - 1.5)} height={Y(l.low.c) + 6 - y} rx="3" onClick={tap && (() => tap(k))} />; })}
    {lines.map(([c, ar, col]) => <><line x1={L - 2} x2={w} y1={Y(c)} y2={Y(c)} stroke={col} stroke-width="1" stroke-dasharray={c === s.mid?.c ? '3 4' : undefined} opacity=".7" />{names && <text x={L - 7} y={Y(c) + 4} text-anchor="start" style={{ fill: col }}>{ar}</text>}</>)}
    <path d={line} fill="none" stroke="var(--hair)" stroke-width="1.2" stroke-linejoin="round" />{[...P].map(([c, p]) => <path d={p} stroke={c} stroke-width={names ? 3 : 4.5} fill="none" />)}{F.map((l) => <circle cx={Math.min(w - 5, X(T[l.b].t + T[l.b].d))} cy={Y(l.end.c)} r={names ? 3.6 : 5} fill={l.close === 'high' ? 'var(--surface)' : END[l.close]} stroke={l.close === 'high' ? END.high : 'var(--surface)'} stroke-width={l.close === 'high' ? 2 : 1.2} style="pointer-events: none" />)}
    {now != null && now >= t0 && now <= t1 && <line x1={X(now)} x2={X(now)} y1="2" y2={h - 2} stroke="var(--text)" stroke-width="2" />}</svg>;
}
const cache = new WeakMap<Verdict, Int32Array>();
/** The part of the path that each note lies in. The notes of a recording are those of the verdict. */
function legsOf(v: Verdict, d: Told): ArrayLike<number> { if (d.legs) return d.legs; let g = cache.get(v); if (!g || g.length !== d.T.length) { g = new Int32Array(d.T.length).fill(-1); v.path.forEach((x, k) => { for (let j = x.a; j <= x.b; j++) g![j] = k; }); cache.set(v, g); } return g; }

/** A drawing as wide as the place it stands in. */
function Fit(p: Omit<Parameters<typeof Curve>[0], 'w'>) { const [ref, w] = useWidth(); return <div ref={ref} style={{ height: p.h + 'px', overflow: 'hidden' }}>{w > 0 && <Curve {...p} w={w} />}</div>; }

export function SayrView({ v, d, now }: { v: Verdict; d: Told; now?: number }) {
  const { T, s } = d, n = s.lines.length, [ref, w] = useWidth(), [all, setAll] = useState(n <= 5), [on, setOn] = useState(-1), list = useRef<HTMLOListElement>(null), m = maqamInfo(v.id), times = useMemo(() => { const c = new Array(n).fill(0); d.order?.forEach((k) => c[k]++); return c; }, [d.order, n]), end = (k: number) => T[s.lines[k].b].t + T[s.lines[k].b].d, ends = () => s.lines.slice(0, -1).map((_, k) => end(k));
  useEffect(() => { if (on >= 0) list.current?.querySelector(`[data-k="${on}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [on, all]); useEffect(() => { setOn(-1); }, [n]);
  const tap = (k: number) => { if (k > 3) setAll(true); setOn(k); }, more = (l: Line, k: number) => menu('الجملة ' + (k + 1), [
    ...(k < n - 1 ? [{ icon: 'join', ar: 'ضُمّها إلى الجملة التي بعدها', go: () => d.cut(ends().filter((_, i) => i !== k)) }] : []),
    ...(l.b - l.a >= 5 ? [{ icon: 'cut', ar: 'اقسمها جملتين', sub: 'عند أوضح وقفة في داخلها', go: () => { const i = halve(T, v.written, l.a, l.b); if (i > 0) d.cut([...ends(), T[i].t + T[i].d].sort((a, b) => a - b)); } }] : []),
    ...(s.mine ? [{ icon: 'refresh', ar: 'أعد تقسيم ميزان', go: () => d.cut(null) }] : []) ]);
  const big = Math.max(w || 340, n * 13), shown = all ? s.lines : s.lines.slice(0, 4);
  return <Sec title="سير اللحن وجمله" side={<span class="small dimt">{s.mine ? 'بتقسيمك' : count(n, 'جملة واحدة', 'جملتان', 'جمل', 'جملة')}</span>}>
    <div ref={ref} /><div class="scrollx" dir="ltr">{w > 0 && <Curve v={v} d={d} a={0} b={T.length - 1} w={big} h={156} names now={now} on={on} tap={tap} />}</div>
    <p class="small dimt" style={{ margin: '4px 0 10px' }}>كل إطار جملة، والنقطة في آخره هي النغمة التي قفلت عليها: {[s.n.home && 'ذهبية على القرار', s.n.high && 'مفرّغة على الجواب', s.n.mid && 'زرقاء على الغمّاز', s.n.other && 'رمادية على غير ذلك'].filter(Boolean).join('، ')}. المس جملة لتقرأها.</p>
    <ul class="dots">{s.said.map((x) => <li>{x}</li>)}{!!d.order && d.order.length > n && <li>ترتيب العزف مع الإعادات: {d.order.slice(0, 40).map((k) => k + 1).join('، ')}{d.order.length > 40 ? '، وما بعدها' : ''}.</li>}{m && <li class="dimt">السير المعتاد في المراجع: {m.sayr}</li>}</ul>
    <ol class="jumal" ref={list}>{shown.map((l, k) => <li data-k={k} class={cx(on === k && 'on', now != null && now >= l.t0 && now < l.t1 && 'live')}><header>{d.play ? <Tap n="play" fill s={20} label={(d.playAr || 'اسمع') + ' الجملة ' + (k + 1)} onClick={() => d.play!(l.a, l.b)} /> : null}<span class="mid"><b>الجملة {k + 1}</b><span class="sub">{d.at(l.a, l.b)}{times[k] > 1 ? '، تُعزف ' + count(times[k], 'مرة', 'مرتين', 'مرات', 'مرة') : ''}</span></span><Tap n="more" label={'صحّح تقسيم الجملة ' + (k + 1)} onClick={() => more(l, k)} /></header>
      <Fit v={v} d={d} a={l.a} b={l.b} h={62} now={now} /><p>{l.ar}.{l.also && <b> {l.also}.</b>}</p></li>)}</ol>
    {n > shown.length && <Btn small kind="quiet" onClick={() => setAll(true)}>كل الجمل ({n})</Btn>}<p class="small dimt" style={{ marginTop: '8px' }}>حدود الجمل تقدير من الوقفات وطول النغمات{v.written ? ' ومن المازورات' : ' ومن عودة اللحن نفسه'}. إن قُسمت جملة في غير موضعها فصحّحها من زر الخيارات بجانبها.</p></Sec>;
}
