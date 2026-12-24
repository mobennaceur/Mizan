/* The metronome under the score: one bar of its clicks, written in notes, with the same green line as the score; its own start and stop, its tempo, and the note shape that says
   when it clicks. Everything that moves here is read from the clock that also hands the clicks to the speaker. */
import { type ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon, Stepper, arrows, cx, openSheet, useFrame, useWidth } from './kit.tsx';
import type { Pulse } from '../audio/transport.ts';
import { type Measure, type Meter, barTicksOf } from '../../engine/score.ts';
import { type ClickId, type ShapeId, SHAPES, barFigs, figsOfBar, groupsOf, plainShape, sayShape, shapesFor, unitOf } from '../../engine/pulse.ts';
import { drawFigs, figPic, meterPic, shapePic } from '../../engine/figures.ts';

const Raw = ({ svg, cls }: { svg: string; cls?: string }) => <span class={cls} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
/** What the click goes by, in words: a shape and what it is worth, or the notes of the piece. */
export const clickAr = (id: ClickId): string => (id === 'mel' ? 'نوتات المقطوعة' : SHAPES[id].ar);
export const clickSay = (m: Meter, id: ClickId, limp?: boolean): string => (id === 'mel' ? 'نقرة لكل نوتة، ونبضات ما طال منها' : sayShape(m, id, limp));
/** One note shape as a small picture. */
export const ShapeIcon = ({ id, m, sp = 5, limp }: { id: ClickId; m: Meter; sp?: number; limp?: boolean }) => id === 'mel' ? <Icon n="note" s={22} /> : <Raw cls="fig" svg={shapePic(id, groupsOf(m, limp)[0], sp).svg} />;
/** A single written length, for the keys that correct a note. */
export const LengthIcon = ({ den, sp = 5.4 }: { den: number; sp?: number }) => <Raw cls="fig" svg={figPic([{ at: 0, len: 192 / den, den }], sp).svg} />;

/** The choice of the clicks by note shapes: every tile shows the notes that will be heard. */
export function Shapes({ m, value, onChange, limp, fold, mel }: { m: Meter; value: ClickId; onChange: (id: ClickId) => void; limp?: boolean; /** the mixed shapes wait behind a button */ fold?: boolean; /** there is a piece whose own notes the click can read */ mel?: boolean }) {
  const [all, setAll] = useState(!fold || (value !== 'mel' && SHAPES[value].kind === 'mix')), { main, more } = shapesFor(m, limp), beat = groupsOf(m, limp)[0], tile = (id: ShapeId) => <button type="button" role="radio" aria-checked={id === value} aria-label={SHAPES[id].ar + ': ' + sayShape(m, id, limp)} tabIndex={id === value ? 0 : -1} class={cx('shape', id === value && 'on')} onClick={() => onChange(id)}><Raw cls="fig" svg={shapePic(id, beat, id === 't' ? 5.2 : 6.6).svg} /><b>{SHAPES[id].ar}</b><span class="sub">{sayShape(m, id, limp)}</span></button>;
  const out = (['w', 'h', 'q'] as ShapeId[]).filter((id) => !main.includes(id)).map((id) => SHAPES[id].ar);
  return <div role="radiogroup" aria-label="شكل النقرات" onKeyDown={arrows}><div class="shapes">{main.map(tile)}</div>{mel && <button type="button" role="radio" aria-checked={value === 'mel'} tabIndex={value === 'mel' ? 0 : -1} class={cx('shape wide', value === 'mel' && 'on')} onClick={() => onChange('mel')}><Icon n="note" s={26} /><span class="mid"><b>{clickAr('mel')}</b><span class="sub">{clickSay(m, 'mel')}</span></span></button>}{out.length > 0 && <p class="small dimt" style={{ marginTop: '8px' }}>{out.join(' و')}: لا {out.length > 1 ? 'تدخل' : 'يدخل'} في ميزان <bdi dir="ltr">{m.join('/')}</bdi> بلا باقٍ.</p>}{more.length > 0 && !all && <button type="button" class="link" style={{ minHeight: '44px' }} onClick={() => setAll(true)}>أشكال مركّبة وثلاثيات</button>}{more.length > 0 && all && <><p class="small dimt" style={{ margin: '14px 0 8px' }}>أشكال مركّبة وثلاثيات</p><div class="shapes">{more.map(tile)}</div></>}</div>;
}

/** One bar of the clicks on a single line. pos says which bar is heard and how far it has gone; heard, whether the clicks sound. */
export function Lane({ m, id, limp, pos, running, heard, bar: M }: { m: Meter; id: ClickId; limp?: boolean; pos: () => Pulse; running: boolean; heard: boolean; /** the written bar, when the click reads the score */ bar?: Measure | null }) {
  const [ref, w] = useWidth(), box = useRef<HTMLDivElement>(null), line = useRef<HTMLDivElement>(null), was = useRef({ n: -1, u: -1 }), nodes = useRef<{ n: Element[]; u: Element[]; at: number[] }>({ n: [], u: [], at: [] });
  const D = useMemo(() => {
    const W = Math.max(120, w - 12), read = id === 'mel' && M ? figsOfBar(M, m, limp) : null, { span, groups } = read?.length ? { span: barTicksOf(m), groups: read } : barFigs(m, id === 'mel' ? plainShape(m, limp) : id, limp), bar = barTicksOf(m), H = 66, y = 35, mt = meterPic(m, 0, 0, 5.4).w, x0 = 4, a = x0 + mt + 20, z = W - 8, last = groups.flat().at(-1)!, room = (z - a - 6) / span, x = (t: number) => a + t * room, least = Math.min(...groups.flat().map((f) => f.len)), sp = Math.max(2.5, Math.min(6.2, (least * room) / 1.52));
    const F = drawFigs(groups, { sp, y, x, cls: (f) => (f.at === 0 ? 'one' : '') }), u = unitOf(m, limp), n = Math.round(span / u), per = Math.round(bar / u), starts = new Set<number>(); let t = 0; for (const g of groupsOf(m, limp)) { starts.add(t); t += g; } const small = room * u < 17;
    const nums = Array.from({ length: n }, (_, i) => { const at = i * u, strong = starts.has(at % bar); return small && !strong ? '<g class="u"></g>' : '<g class="u' + (i % per === 0 ? ' one' : '') + (strong ? '' : ' weak') + '"><circle cx="' + x(at).toFixed(1) + '" cy="' + (H - 10.5) + '" r="' + (small ? 8 : 9.5) + '"/><text x="' + x(at).toFixed(1) + '" y="' + (H - 6.2) + '" text-anchor="middle">' + ((i % per) + 1) + '</text></g>'; }).join('');
    const rule = (xx: number, h: number, th: number) => '<rect x="' + xx.toFixed(1) + '" y="' + (y - h) + '" width="' + th + '" height="' + 2 * h + '"/>', bars = Array.from({ length: Math.round(span / bar) - 1 }, (_, i) => rule(x((i + 1) * bar) - 7, 8, 1)).join(''), acc = (heard && groups[0][0].rest) || groups[0][0].at > 0 ? '' : '<path class="acc" d="M' + (x(0) - 4.5).toFixed(1) + ' ' + (F.top - 8).toFixed(1) + 'l9 2.6l-9 2.6" fill="none"/>'; void last;
    return { span, x, H, at: F.heads.map((h) => h.at), svg: '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" direction="ltr"><rect class="l" x="' + x0 + '" y="' + (y - 0.5) + '" width="' + (z - x0) + '" height="1"/><g class="l">' + rule(z - 3, 8, 1) + rule(z - 0.5, 8, 2.5) + bars + '</g>' + meterPic(m, x0 + 2 + mt / 2, y, 5.4).svg + acc + F.svg + nums + '</svg>' };
  }, [w, m[0], m[1], id, limp, id === 'mel' ? M : null]);
  useEffect(() => { const e = box.current; if (e) nodes.current = { n: [...e.querySelectorAll('.n')], u: [...e.querySelectorAll('.u')], at: D.at }; was.current = { n: -1, u: -1 }; draw(); }, [D]);
  const draw = () => {
    const l = line.current, N = nodes.current; if (!l) return; const p = pos(), bar = barTicksOf(p.m), k = p.m[0] === m[0] && p.m[1] === m[1] ? ((((p.b * bar + Math.min(p.at, bar - 1e-3)) % D.span) + D.span) % D.span) : 0; l.style.transform = `translateX(${D.x(k).toFixed(1)}px)`;
    let n = -1; if (running) for (let i = 0; i < N.at.length && N.at[i] <= k + 1e-6; i++) n = i; const u = running ? Math.floor(k / unitOf(m, limp) + 1e-6) : -1, o = was.current; if (n !== o.n) { N.n[o.n]?.classList.remove('now'); N.n[n]?.classList.add('now'); o.n = n; } if (u !== o.u) { N.u[o.u]?.classList.remove('now'); N.u[u]?.classList.add('now'); o.u = u; }
  };
  useFrame(draw, running); useEffect(() => { if (!running) draw(); });
  return <div class={cx('mline', !heard && 'mute')} ref={ref} role="img" aria-label={'مازورة المترونوم ' + m.join('/') + '، ' + clickAr(id)}><div ref={box} dangerouslySetInnerHTML={{ __html: D.svg }} /><div class="cur" ref={line} /></div>;
}

export interface BeatsProps {
  /** the bar that is heard */ pos: () => Pulse; /** the meter where the music would start */ meter: Meter; running: boolean; id: ClickId; limp?: boolean; onShape: (id: ClickId) => void; shapeFor?: (m: Meter) => ClickId; /** the written bars: with them the click can read the score */ bars?: Measure[]; /** the bar where the music would start */ first?: number;
  /** whether the clicks are heard now, and the button that starts and stops them */ heard: boolean; onBeat: () => void; bpm: number; onBpm: (v: number) => void; where: ComponentChildren; /** the colour of the sheet it stands under */ tone?: 'page' | 'paper';
}
/** The metronome as it stands under a sheet: it stays in view while the sheet moves. */
export function Beats(q: BeatsProps) {
  const [run, setRun] = useState<{ m: Meter; mi: number | null }>({ m: q.meter, mi: null }), key = useRef(''), mel = q.id === 'mel', look = () => { const n = q.pos(), mi = mel && !n.count ? n.mi ?? null : null, k = n.m.join() + '|' + mi; if (k !== key.current) { key.current = k; setRun({ m: n.m, mi }); } }; useFrame(look, q.running); const m = q.running ? run.m : q.meter, id = q.shapeFor ? q.shapeFor(m) : q.id, mi = q.running ? run.mi : q.first ?? null;
  const pick = () => openSheet('شكل النقرات', () => <Live q={q} m={m} />);
  return <section class={cx('met', q.tone === 'page' && 'tpage')} aria-label="المترونوم"><div class="mlane"><Lane m={m} id={id} limp={q.limp} pos={q.pos} running={q.running} heard={q.heard} bar={mi == null ? null : q.bars?.[mi]} />{q.where}</div>
    <div class="mbar"><button type="button" class={cx('chip', q.heard && 'on')} aria-label={q.heard ? 'أوقف المترونوم' : 'شغّل المترونوم'} aria-pressed={q.heard} onClick={q.onBeat}><Icon n={q.heard ? 'stop' : 'play'} s={17} fill /><span>المترونوم</span></button><Stepper label="السرعة" value={q.bpm} min={20} max={260} onChange={q.onBpm} /><button type="button" class="chip shp" aria-label={'شكل النقرات: ' + clickAr(id)} aria-haspopup="dialog" onClick={pick}><ShapeIcon id={id} m={m} sp={id === 't' ? 3.1 : id === 's' ? 3.9 : 4.6} limp={q.limp} /></button></div></section>;
}
/** The sheet of shapes stays open while shapes are tried: the choice is heard at once. */
function Live({ q, m }: { q: BeatsProps; m: Meter }) { const [v, setV] = useState<ClickId>(q.shapeFor ? q.shapeFor(m) : q.id); return <Shapes mel={!!q.bars} m={m} limp={q.limp} value={v} onChange={(x) => { setV(x); q.onShape(x); }} />; }
/** The clicks alone, under the short score of an exercise: the same bar and the same line, without controls. */
export function BeatLine({ pos, meter, running, heard }: { pos: () => Pulse; meter: Meter; running: boolean; heard: boolean }) { return <section class="met flat" aria-label="المترونوم"><div class="mlane"><Lane m={meter} id={plainShape(meter)} pos={pos} running={running} heard={heard} /></div></section>; }
/** Tells the page how tall the panel at the bottom is, so that the metronome stands on it. */
export function useDeck() { const ref = useRef<HTMLDivElement>(null); useEffect(() => { const e = ref.current; if (!e) return; const r = document.documentElement, f = () => r.style.setProperty('--deckh', Math.round(e.getBoundingClientRect().height) + 'px'); f(); const o = new ResizeObserver(f); o.observe(e); return () => { o.disconnect(); r.style.removeProperty('--deckh'); }; }, []); return ref; }
