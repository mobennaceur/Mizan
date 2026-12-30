/* Everything that can stand on one note, open to correction by hand: what the reader can read, a reader can also get wrong. */
import { useState } from 'preact/hooks';
import { Btn, Seg, Stepper, Tap, Toggle, closeSheet, count, toast } from '../ui/kit.tsx';
import type { Spot } from '../ui/views.tsx';
import { type Acc, type Piece, SIGN_AR, type ScoreNote, type Step, type Tone, gather, keysOf, noteName, parse } from '../../engine/score.ts';
import { signPic } from '../../engine/figures.ts';
import { type PaceWord, paceWord } from '../../engine/pace.ts';
import { pieceById } from '../store.ts';

const STEPS: Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], ACCS: { a: Acc; ar: string; g: 'doubleFlat' | 'flatAndHalf' | 'flat' | 'koron' | 'natural' | 'sori' | 'sharp' | 'sharpAndHalf' | 'doubleSharp' }[] = [{ a: -4, ar: 'دبل بيمول', g: 'doubleFlat' }, { a: -3, ar: 'بيمول ونصف', g: 'flatAndHalf' }, { a: -2, ar: 'بيمول', g: 'flat' }, { a: -1, ar: 'نصف بيمول', g: 'koron' }, { a: 0, ar: 'بيكار', g: 'natural' }, { a: 1, ar: 'نصف دييز', g: 'sori' }, { a: 2, ar: 'دييز', g: 'sharp' }, { a: 3, ar: 'دييز ونصف', g: 'sharpAndHalf' }, { a: 4, ar: 'دبل دييز', g: 'doubleSharp' }];
const GROUPS = [3, 5, 6, 7, 2, 4, 9, 10, 11, 12, 13], UNITS = { one: 'نوتة', two: 'نوتتين', few: 'نوتات', many: 'نوتة' };
type View = 'play' | 'time' | 'more';

/** put changes the note itself; change may touch the whole bar. */
export function Signs({ id, at, put, change }: { id: string; at: Spot; put: (o: Partial<ScoreNote>) => void; change: (f: (q: Piece) => void) => void }) {
  const [view, setView] = useState<View>('play'), r = pieceById(id), piece = r && parse(r.text).piece, n = piece?.measures[at.mi]?.notes[at.ni]; if (!piece || !n) return null;
  const pick = (k: 'orn' | 'mark' | 'dyn' | 'hair' | 'head', L: string[], label: string) => <Row label={label}><Seg wrap label={label} value={(n[k] as string) || ''} options={[{ id: '', ar: 'بلا' }, ...L.map((x) => ({ id: x, ar: SIGN_AR[x] || <bdi dir="ltr">{x}</bdi> }))]} onChange={(v) => put({ [k]: v || undefined })} /></Row>;
  const here = (q: Piece) => q.measures[at.mi], group = (v: string) => change((q) => { const M = here(q), next = 1 + Math.max(0, ...q.measures.flatMap((b) => b.notes.map((y) => y.tup?.id || 0))); if (!gather(M.notes, at.ni, +v, next)) toast('المجموعة ' + v + ' تحتاج إلى ' + count(+v, UNITS.one, UNITS.two, UNITS.few, UNITS.many) + ' من القيمة نفسها، أو ما يساويها، تبدأ من هذه وتنتهي في المازورة نفسها', 5200); });
  const dots = <Row label="النقاط بعدها"><Seg label="النقاط بعدها" value={String(Math.min(2, n.dots))} options={[{ id: '0', ar: 'بلا' }, { id: '1', ar: 'نقطة' }, { id: '2', ar: 'نقطتان' }]} onChange={(v) => put({ dots: +v })} /></Row>, inGroup = String(n.tup ? n.tup.n ?? 3 : 0), groups = <Row label="مجموعة تبدأ من هذه النوتة"><Seg wrap label="مجموعة تبدأ من هذه النوتة" value={inGroup} options={[0, ...GROUPS, ...(GROUPS.includes(+inGroup) || inGroup === '0' ? [] : [+inGroup])].map((g) => ({ id: String(g), ar: g ? (g === 3 ? 'ثلاثية' : String(g)) : 'بلا' }))} onChange={group} /></Row>, done = <Btn kind="main" wide onClick={closeSheet}>تم</Btn>;
  if (n.kind === 'r') return <div class="stack">{pick('mark', ['fe'], 'الأداء')}{dots}{groups}{done}</div>;
  /** The key gives a new note its sign. */
  const natural = (q: Piece, k: number): Tone => { const s = STEPS[((k % 7) + 7) % 7]; return { step: s, oct: Math.floor(k / 7), acc: (keysOf(q)[at.mi][s] ?? 0) as Acc }; }, idx = (t: { step?: Step; oct?: number }) => STEPS.indexOf(t.step!) + 7 * t.oct!;
  const small = () => change((q) => { const x = here(q).notes[at.ni]; if (x.grace?.length) delete x.grace; else x.grace = [natural(q, idx(x) + 1)]; }), tones = n.chord || [], tone = (of: 'chord' | 'grace', i: number, f: (t: Tone, q: Piece) => Tone | null) => change((q) => { const x = here(q).notes[at.ni], L = x[of] || [], t = f(L[i], q), out = L.flatMap((y, k) => (k === i ? (t ? [t] : []) : [y])); if (out.length) x[of] = out; else delete x[of]; });
  /** A second head on the stem, or a small note before it: moved, given another accidental, or taken away. */
  const other = (of: 'chord' | 'grace', t: Tone, i: number) => { const name = (of === 'grace' ? 'النغمة الصغيرة ' : '') + noteName(t as any); return <div class="cols"><span><b style={{ display: 'block' }}>{noteName(t as any)}</b><span class="small dimt">{of === 'grace' ? 'صغيرة، قبل ' : 'تُعزف مع '}{noteName(n)}</span></span><span class="fix" style={{ display: 'flex' }}><Tap n="plus" label={'ارفع ' + name + ' درجة'} onClick={() => tone(of, i, (x, q) => natural(q, idx(x) + 1))} /><Tap n="minus" label={'أنزل ' + name + ' درجة'} onClick={() => tone(of, i, (x, q) => natural(q, idx(x) - 1))} /><Tap n="swap" label={'غيّر علامة ' + name} onClick={() => tone(of, i, (x) => ({ ...x, acc: (x.acc >= 2 ? -2 : x.acc + 1) as Acc }))} /><Tap n="trash" label={'احذف ' + name} onClick={() => tone(of, i, () => null)} /></span></div>; };
  return <div class="stack"><Seg label="أي علامات؟" value={view} options={[{ id: 'play', ar: 'الأداء' }, { id: 'time', ar: 'الزمن والطبقة' }, { id: 'more', ar: 'نغمات معها' }]} onChange={(v) => setView(v as View)} />
    {view === 'play' && <>{pick('orn', ['tr', 'mo', 'im', 'tu', 'ra', 'rb', 'tm'], 'الزخرفة')}{pick('mark', ['st', 'ac', 'te', 'ma', 'sm', 'ts', 'as', 'at', 'hm', 'fe'], 'النبر والأداء')}{pick('dyn', ['pp', 'p', 'mp', 'mf', 'f', 'ff', 'sf', 'fp'], 'القوة')}{pick('hair', ['cr', 'de', 'eh'], 'التدرّج')}
      <Row label="القوس"><Seg wrap label="القوس" value={(n.slur as string) || ''} options={[{ id: '', ar: 'بلا' }, { id: 'a', ar: 'يبدأ هنا' }, { id: 'z', ar: 'ينتهي هنا' }, { id: 'az', ar: 'ينتهي ويبدأ' }]} onChange={(v) => put({ slur: (v || undefined) as any })} /></Row>
      <Toggle on={!!n.slide} label="انزلاق إلى النوتة التالية" onChange={(v) => put({ slide: v || undefined })} /><Row label="بعدها"><Seg label="بعدها" value={n.breath || ''} options={[{ id: '', ar: 'بلا' }, { id: ',', ar: 'نفَس قصير' }, { id: ',,', ar: 'قطع' }]} onChange={(v) => put({ breath: (v || undefined) as any })} /></Row></>}
    {view === 'time' && <><Row label="علامة التحويل"><Seg wrap label="علامة التحويل" value={String(n.acc ?? 0)} options={ACCS.map((x) => ({ id: String(x.a), ar: <span class="clef" aria-label={x.ar}><span class="fig" aria-hidden="true" dangerouslySetInnerHTML={{ __html: signPic(x.g, 4.4).svg }} />{x.ar}</span> }))} onChange={(v) => put({ acc: +v as Acc })} /></Row>{dots}{groups}
      <Row label="خط الأوكتاف"><Seg wrap label="خط الأوكتاف" value={String(n.ott ?? 0)} options={[{ id: '0', ar: 'بلا' }, { id: '1', ar: 'تُعزف أعلى بأوكتاف' }, { id: '-1', ar: 'أخفض بأوكتاف' }, { id: '2', ar: 'أعلى بأوكتافين' }]} onChange={(v) => put({ ott: +v || undefined })} /></Row>{pick('head', ['xh', 'dh'], 'شكل الرأس')}</>}
    {view === 'more' && <><Toggle on={!!n.grace?.length} label="نغمة زخرفية صغيرة قبلها" sub={n.grace?.length ? n.grace.map((g) => noteName(g as any)).join('، ') : undefined} onChange={small} />
      {(n.grace || []).map((t, i) => other('grace', t, i))}
      {tones.map((t, i) => other('chord', t, i))}
      {tones.length < 4 && <Btn icon="plus" onClick={() => change((q) => { const x = here(q).notes[at.ni], low = Math.min(idx(x), ...(x.chord || []).map(idx)); x.chord = [...(x.chord || []), natural(q, low - 2)]; })}>أضف نغمة تحتها</Btn>}</>}
    {done}</div>;
}
const WORDS: [PaceWord, string, string][] = [['slow', 'rit.', 'تتباطأ'], ['fast', 'accel.', 'تتسارع'], ['back', 'a tempo', 'تعود إلى سرعتها'], ['more', 'più mosso', 'أسرع'], ['less', 'meno mosso', 'أبطأ']];
/** A tempo that begins with a bar, and the words that change it on the way. */
export function PaceSheet({ id, bar, change }: { id: string; bar: number; change: (f: (q: Piece) => void) => void }) {
  const r = pieceById(id), p = r && parse(r.text).piece, m = p?.measures[bar]; if (!p || !m) return null; const now = m.annot.map(paceWord).find(Boolean) || '';
  return <div class="stack">{bar > 0 && <Toggle on={!!m.bpm} label="سرعة جديدة من هذه المازورة" sub={m.bpm ? undefined : 'تبقى سرعة ما قبلها'} onChange={(v) => change((q) => { if (v) q.measures[bar].bpm = q.bpm; else delete q.measures[bar].bpm; })} />}{bar > 0 && !!m.bpm && <Stepper label="نوار في الدقيقة" value={m.bpm} min={30} max={260} unit="نوار في الدقيقة" onChange={(b) => change((q) => { q.measures[bar].bpm = b; })} />}
    <Row label="في هذه المازورة"><Seg wrap label="في هذه المازورة" value={now} options={[{ id: '', ar: 'لا تتغيّر' }, ...WORDS.map(([k, w, ar]) => ({ id: k as string, ar: <span>{ar} <bdi dir="ltr" class="small">{w}</bdi></span> }))]} onChange={(v) => change((q) => { const M = q.measures[bar], w = WORDS.find((x) => x[0] === v); M.annot = M.annot.filter((a) => !paceWord(a)); if (w) M.annot.push(w[1]); })} /></Row><Btn kind="main" wide onClick={closeSheet}>تم</Btn></div>;
}
function Row({ label, children }: { label: string; children: any }) { return <div><p class="small dimt" style={{ marginBottom: '6px' }}>{label}</p>{children}</div>; }
