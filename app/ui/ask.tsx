/* What the reading of a picture was not sure of, one place after another: the place in the player's own picture, the same bar as it is written here, and the readings to choose from.
   Nothing is decided in silence. An answer is written into the piece at once, and the whole round can be taken back. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Btn, Seg, Stepper, arrows, closeSheet, cx, openSheet, toast, useBlobUrl } from './kit.tsx';
import { ScoreView } from './views.tsx';
import { type PieceRec, pieceById, savePiece, scoreOf, sources } from '../store.ts';
import type { PageMap } from '../intake.ts';
import { pluck, unlock } from '../audio/core.ts';
import { go } from '../nav.ts';
import { type Acc, AR_ACC, AR_STEP, CLEF_AR, type Piece, type ScoreNote, noteFreq, parse, toText } from '../../engine/score.ts';
import { RETURNS } from '../../engine/form.ts';
import { type Fix, type Unsure, follow, mend, movePlaces, underClef } from '../../engine/unsure.ts';
import { barBox } from '../../engine/sheetmap.ts';
import { figPic, signPic, tonePic } from '../../engine/figures.ts';

export const DEN_AR: Record<number, string> = { 1: 'روند', 2: 'بلانش', 4: 'نوار', 8: 'كروش', 16: 'دوبل كروش', 32: 'تريبل كروش' };
export const lenAr = (den: number, dots = 0) => DEN_AR[den] + (dots ? ' ' + (den > 4 ? 'منقوطة' : 'منقوط') : '');
const SIGN: Record<string, 'flat' | 'koron' | 'natural' | 'sori' | 'sharp'> = { '-2': 'flat', '-1': 'koron', '0': 'natural', '1': 'sori', '2': 'sharp' }, toneAr = (n: Pick<ScoreNote, 'step' | 'acc'>) => AR_STEP[n.step!] + (n.acc ? ' ' + AR_ACC[String(n.acc)] : '');
export const lenPic = (den: number, dots = 0, sp = 6) => figPic([{ at: 0, len: 192 / den, den, dots }], sp).svg;

/** The doubts of a piece that still have a place in it. */
export const asksOf = (p?: PieceRec | null): Unsure[] => { const s = scoreOf(p || undefined); return s ? (p!.doubts || []).filter((d) => s.measures[d.bar] && (d.ni === undefined || d.kind === 'ink' || s.measures[d.bar].notes[d.ni])) : []; };
/** The page of the source that holds a bar, and its map. */
export function pageOf(p: PieceRec | undefined, bar: number, at?: Unsure['at']): { page: any; map: PageMap['map']; i: number } | null { const src = sources.value.find((s) => s.id === p?.src), M: PageMap[] = Array.isArray(p?.map) ? p!.map : []; if (!src?.pages.length) return null; const k = M.findIndex((m, i) => (at ? (m.page ?? i) === at[0] : bar >= m.from && bar <= m.to)); if (k < 0 || !M[k].map.ok) return null; const i = M[k].page ?? k; return src.pages[i] ? { page: src.pages[i], map: M[k].map, i } : null; }

/** One bar of the player's own sheet, large enough to compare, with a ring where the question is. */
export function Cut({ p, bar, at, half, tall = 168 }: { p: PieceRec; bar: number; at?: Unsure['at']; half?: Unsure['half']; tall?: number }) {
  const g = pageOf(p, bar, at), url = useBlobUrl(g?.page), b = useMemo(() => (g ? barBox(g.map, bar, at ? [at[1], at[2]] : null, half) : null), [g?.map, bar, at?.[1], at?.[2]]); if (!g || !b) return null; const W = b.x1 - b.x0, H = b.y1 - b.y0, m = g.map;
  return <div class="cut" style={{ aspectRatio: W + ' / ' + H, width: `min(100%, ${Math.round((tall * W) / H)}px)` }} role="img" aria-label={'المازورة ' + (bar + 1) + ' في الصورة الأصلية'}>{url && <img src={url} alt="" style={{ width: (100 * m.w) / W + '%', left: (-100 * b.x0) / W + '%', top: (-100 * b.y0) / H + '%' }} />}{at && <svg viewBox={`${b.x0} ${b.y0} ${W} ${H}`} aria-hidden="true">{half ? <rect x={(at[1] - half[0]) * m.w - b.s * 0.7} y={(at[2] - half[1]) * m.h - b.s * 0.6} width={2 * half[0] * m.w + b.s * 1.4} height={2 * half[1] * m.h + b.s * 1.2} rx={b.s} fill="none" stroke="var(--midp)" stroke-width={b.s * 0.26} /> : <circle cx={at[1] * m.w} cy={at[2] * m.h} r={b.s * 1.5} fill="none" stroke="var(--midp)" stroke-width={b.s * 0.26} />}</svg>}</div>;
}
/** One bar of the piece, with an answer already written into it. */
function barWith(p: PieceRec, d: Unsure, f: Fix | null): Piece | null { const q = parse(p.text).piece; if (f?.word === undefined) mend(q, d, f); else q.measures[d.bar].annot.push(f.word); const M = q.measures[d.bar]; return M ? { ...q, meter: M.meter, measures: [{ ...M, meterChange: false }], formSegs: [], hasForm: false } : null; }

interface Choice { fix: Fix | null; ar: string; sub?: string; pic?: string }
/** The meters that a player can choose from. */
export const METERS = ['2/4', '3/4', '4/4', '6/4', '6/8', '3/8', '5/8', '7/8', '9/8', '10/8', '12/8', '2/2', '8/4', '10/4'];
/** The notes that a printed tempo counts. */
const BEATS: [number, number][] = [[4, 0], [4, 1], [2, 0], [2, 1], [8, 0]];
/** The readings to choose from. The first is the one that stands in the piece now. */
function choicesOf(s: Piece, d: Unsure): Choice[] {
  if (d.kind === 'tempo') return []; const clef = (c: Piece['clef']) => ({ ar: CLEF_AR[c], pic: signPic({ clef: c }, 5.6).svg }); const beats = (m: [number, number]) => ({ ar: m.join('/'), pic: signPic({ meter: m }, 9).svg }); if (d.kind === 'meter') return [{ fix: null, ...beats(s.meter) }, ...(d.or || []).map((f) => ({ fix: f, ...beats(f.meter!) }))]; if (d.kind === 'clef') return [{ fix: null, ...clef(s.clef) }, ...(d.or || []).map((f) => ({ fix: f, ...clef(f.clef!) }))];
  const n = d.ni === undefined ? null : s.measures[d.bar]?.notes[d.ni], or = d.or || [], len = (x: Fix | ScoreNote) => lenAr(x.den!, x.dots); if (d.kind === 'word') return [{ fix: null, ar: 'لا شيء من هذا' }, ...or.map((f) => ({ fix: f, ar: f.word! }))];
  if (d.kind === 'ink') return [{ fix: null, ar: or.length ? 'ليست من المازورة' : 'لا ينقصها شيء' }, ...or.map((f) => ({ fix: f, ar: 'أضفها', sub: (f.kind === 'r' ? 'سكتة ' : toneAr(f as ScoreNote) + '، ') + len(f), pic: f.kind === 'r' ? signPic({ rest: f.den! }, 9).svg : tonePic(f.step!, f.oct!, 6.4, s.clef).svg }))];
  if (d.kind === 'sum' || !n) return [{ fix: null, ar: d.bar ? 'هي كذلك في الورقة' : 'نعم، هي مدخل' }];
  if (d.kind === 'link') { const now: Choice = n.tie ? { fix: null, ar: 'رباط زمني', sub: 'تُضرب مرة واحدة' } : { fix: null, ar: n.slur ? 'قوس أداء' : 'بلا قوس', sub: 'تُضرب النغمتان' }; return [now, ...or.map((f): Choice => ({ fix: f, ar: f.link === 'tie' ? 'رباط زمني' : f.link === 'slur' ? 'قوس أداء' : 'بلا قوس', sub: f.link === 'tie' ? 'تُضرب مرة واحدة' : 'تُضرب النغمتان' }))]; }
  const pic = (x: Partial<ScoreNote>, by: 'tone' | 'acc' | 'len') => (n.kind === 'r' ? signPic({ rest: x.den || n.den }, 9).svg : by === 'tone' ? tonePic(x.step!, x.oct!, 6.4, s.clef).svg : by === 'acc' ? signPic(SIGN[String(x.acc ?? 0)], 11).svg : lenPic(x.den!, x.dots, 7.6)), by = d.kind === 'pitch' || d.kind === 'note' ? 'tone' : d.kind === 'acc' ? 'acc' : 'len', say = (x: Partial<ScoreNote>) => (n.kind === 'r' ? 'سكتة ' + lenAr(x.den!, x.dots) : by === 'len' ? lenAr(x.den!, x.dots) : toneAr(x as ScoreNote));
  return [{ fix: null, ar: say(n), pic: pic(n, by) }, ...or.map((f): Choice => (f.gone ? { fix: f, ar: n.kind === 'r' ? 'لا شيء هنا' : 'ليست نوتة' } : { fix: f, ar: say({ ...n, ...f }), pic: pic({ ...n, ...f }, by) }))];
}
/** Writes an answer into the stored piece: its text, the doubts that are left, and the places of the notes on the picture. */
export async function answer(p: PieceRec, d: Unsure, f: Fix | null): Promise<void> {
  const q = parse(p.text).piece, n = q.measures[d.bar]?.notes.length || 0, under = q.clef; mend(q, d, f); let L = (p.doubts || []).filter((x) => x !== d), map = p.map; if (f?.clef) L = underClef(L, under, f.clef); const by = f?.add ? 1 : f?.gone && f.word === undefined && d.ni !== undefined && n > 1 ? -1 : 0;
  if (by) { const ni = Math.min(d.ni ?? n, n); L = follow(L, { bar: d.bar, ni, d: by as 1 | -1 }); if (Array.isArray(map)) map = map.map((m: PageMap, i: number) => (d.at ? (m.page ?? i) === d.at[0] : d.bar >= m.from && d.bar <= m.to) ? { ...m, map: movePlaces(m.map, d.bar, ni, by as 1 | -1, f!.kind === 'r' || !d.at ? undefined : [d.at[1], d.at[2]]) } : m); }
  await savePiece({ ...p, text: f ? toText(q) : p.text, doubts: L, map, ...(d.kind === 'tempo' ? { noTempo: !f } : {}) });
}
/** Opens the round. from is the doubt that was touched; hand is what the page with the keys does when the player wants to write the sign himself. */
export const openAsk = (id: string, from?: Unsure, hand?: (d: Unsure) => void) => { const D = asksOf(pieceById(id)); if (D.length) openSheet('هل القراءة صحيحة؟', () => <Ask id={id} at={Math.max(0, from ? D.indexOf(from) : 0)} hand={hand} />); };
function Ask({ id, at, hand }: { id: string; at: number; hand?: (d: Unsure) => void }) {
  const p = pieceById(id), D = asksOf(p), first = useRef(p), all = useRef(D.length).current, [k, setK] = useState(at), d = D[Math.min(k, D.length - 1)], [pick, setPick] = useState(0), [word, setWord] = useState<string | null>(null), [mark, setMark] = useState({ n: 80, den: 4, dots: 0 }), [busy, setBusy] = useState(false), s = scoreOf(p), over = !p || !s || !d;
  const top = useRef<HTMLDivElement>(null); useEffect(() => { let e = top.current?.parentElement; while (e && !e.classList.contains('veil')) { e.scrollTop = 0; e = e.parentElement; } setPick(0); setWord(null); if (d?.mark) setMark({ n: d.mark.n || 80, den: d.mark.den, dots: d.mark.dots }); }, [d]); useEffect(() => { if (!over) return; closeSheet(); const was = first.current; toast('اكتملت المراجعة', 6000, was ? { ar: 'تراجع', go: () => { savePiece(was); } } : undefined); }, [over]);
  const L = s && d ? choicesOf(s, d) : [], tempo = d?.kind === 'tempo', bpm = Math.max(20, Math.min(400, Math.round(mark.n * (4 / mark.den) * (mark.dots ? 1.5 : 1)))), other = word && d?.kind === 'meter' ? (word.split('/').map(Number) as [number, number]) : null, c: Choice | undefined = other ? { fix: { meter: other }, ar: word! } : tempo ? { fix: { bpm, beat: [mark.den, mark.dots] }, ar: String(bpm) } : word ? { fix: { word }, ar: word } : L[Math.min(pick, L.length - 1)], one = useMemo(() => (p && d ? barWith(p, d, c?.fix || null) : null), [p?.text, d, pick, word, mark]); if (over || !c || !one) return null; const sum = one.measures[0].warn, i = all - D.length + 1;
  const write = async (f: Fix | null) => { setBusy(true); await answer(pieceById(id)!, d, f); setBusy(false); };
  const hear = (x: Choice) => { const n = x.fix?.gone || x.fix?.link || x.fix?.word || d.kind === 'clef' || d.kind === 'meter' ? null : ({ ...(d.ni === undefined ? null : s.measures[d.bar].notes[d.ni]), ...x.fix } as ScoreNote); if (n?.step && n.kind !== 'r') { unlock(); pluck(noteFreq({ ...n, acc: (n.acc ?? 0) as Acc }, s.transpose), { dur: 0.7 }); } };
  return <div class="stack probe" ref={top}><div class="cols"><b>{tempo ? 'السرعة' : d.kind === 'clef' ? 'المفتاح' : d.kind === 'meter' ? 'الميزان' : 'المازورة ' + (d.bar + 1)}</b><span class="fix small dimt">{all > 1 ? i + ' من ' + all : ''}</span></div>
    <figure><Cut p={p} bar={d.bar} at={d.at} half={d.half} /><figcaption>في الصورة</figcaption></figure><figure><div class="paper"><ScoreView piece={one} sp={9} numbers={false} alone={!tempo && d.kind !== 'meter'} tempo={tempo} follow={false} colors={(_s, _m, ni) => (ni === d.ni ? 'var(--midp)' : null)} /></div><figcaption>{tempo || c.fix ? 'بعد اختيارك' : 'كما قُرئت'}{sum ? (sum === 'short' ? '، وزمنها ناقص' : '، وزمنها زائد') : ''}</figcaption></figure>
    <p class="q">{d.why}</p>{tempo && <><Seg label="النوتة التي تُعدّ" value={mark.den + '.' + mark.dots} options={BEATS.map(([den, dots]) => ({ id: den + '.' + dots, ar: <span class="unit" aria-label={lenAr(den, dots)}><span class="fig" aria-hidden="true" dangerouslySetInnerHTML={{ __html: lenPic(den, dots, 5) }} /></span> }))} onChange={(v) => { const [den, dots] = v.split('.').map(Number); setMark({ ...mark, den, dots }); }} /><Stepper label="العدد المكتوب" value={mark.n} min={20} max={300} onChange={(n) => setMark({ ...mark, n })} />{(mark.den !== 4 || mark.dots > 0) && <p class="small dimt">تساوي {bpm} نواراً في الدقيقة، وهي السرعة التي يعرضها المترونوم.</p>}</>}{!tempo && <div class={cx('picks', (d.kind === 'clef' || d.kind === 'meter') && 'four')} role="radiogroup" aria-label={d.why} onKeyDown={arrows}>{L.map((x, j) => { const on = !word && j === Math.min(pick, L.length - 1); return <button type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} class={cx('shape', on && 'on')} onClick={() => { setPick(j); setWord(null); hear(x); }}>{x.pic && <span class="fig" aria-hidden="true" dangerouslySetInnerHTML={{ __html: x.pic }} />}<b>{/^[A-Z\d]/.test(x.ar) ? <bdi dir="ltr">{x.ar}</bdi> : x.ar}</b>{x.sub && <span class="sub">{x.sub}</span>}</button>; })}</div>}
    {d.kind === 'meter' && <><p class="small dimt">أو اختر المكتوب فعلاً:</p><Seg wrap label="الميزان" value={word || ''} options={METERS.filter((m) => m !== s.meter.join('/') && !d.or?.some((o) => o.meter?.join('/') === m)).map((id) => ({ id, ar: <bdi dir="ltr">{id}</bdi> }))} onChange={(v) => setWord(v)} /></>}
    {d.kind === 'word' && <><p class="small dimt">أو اختر المكتوب فعلاً:</p><Seg wrap label="كلمة العودة" value={word || ''} options={RETURNS.filter((w) => !d.or?.some((o) => o.word === w)).map((w) => ({ id: w, ar: <bdi dir="ltr">{w}</bdi> }))} onChange={(v) => setWord(v)} /></>}
    <div class="btns"><Btn kind="main" disabled={busy} onClick={() => write(c.fix)}>{D.length > 1 ? 'اعتمد، والتالي' : 'اعتمد'}</Btn>{d.kind === 'clef' || d.kind === 'meter' ? null : tempo ? <Btn key="none" disabled={busy} onClick={() => write(null)}>لا سرعة على الورقة</Btn> : <Btn key="hand" onClick={() => { closeSheet(); if (hand) hand(d); else go('read/' + id + '?m=' + (d.bar + 1) + (d.ni === undefined ? '' : '&n=' + (d.ni + 1))); }}>أصلحها بنفسي</Btn>}{D.length > 1 && k < D.length - 1 && <Btn kind="quiet" onClick={() => setK(k + 1)}>لاحقاً</Btn>}</div></div>;
}
