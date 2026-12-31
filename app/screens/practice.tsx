/* How a piece is practised: with the click, with a rhythm, or with both; which rhythm of the whole library, and in which time signature; on which oud, and who plays
   the melody; how the tempo moves by itself; and which bars come round again. The practice page sets all of it before the start, the player changes any of it while
   the music goes on. Everything is kept with the piece, so the next practice opens where the last one stopped. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Btn, Empty, Find, Head, Icon, Note, Row, Sec, Seg, Slider, Speed, Stepper, Tap, Toggle, arrows, closeSheet, count, cx, openSheet, toast } from '../ui/kit.tsx';
import { CourseView, Over, Strip } from '../ui/views.tsx';
import { Shapes } from '../ui/beats.tsx';
import { asksOf, openAsk } from '../ui/ask.tsx';
import { Hint, unsureAr } from './reader.tsx';
import { type Mode, type PieceRec, type Ramp, type Who, editPiece, editPractice, pieceById, rhythms, scoreOf, setCur, setSettings, settings } from '../store.ts';
import { endsOf, factsOf, linesOf } from '../look.ts';
import { unlock } from '../audio/core.ts';
import { openKeys, pianoState } from '../audio/piano.ts';
import { KEYS } from '../../engine/piano.ts';
import { Transport } from '../audio/transport.ts';
import { kitFor, playRhythm, playing, stopRhythm } from './rhythms.tsx';
import { apartOf, setTempo, tempoOf } from '../tempo.ts';
import { go, route } from '../nav.ts';
import { type Iqa, type Region, LIBRARY, REGIONS, baseId, beatName, findRhythms, fromQuarterBpm, meets, meterAt, plain, rhythmById, widthOf, widthsOf } from '../../engine/iqa.ts';
import { courseOf } from '../../engine/drummer.ts';
import { melosIn } from '../../engine/melos.ts';
import { FEELS, type Feel, type Suits, band, suggest, suits } from '../../engine/suits.ts';
import { DressSeg } from '../ui/band.tsx';
import { OUDS, type OudId } from '../../engine/oud.ts';
import { oudNow, own } from '../own.ts';
import type { Manner } from '../../engine/voice.ts';
import type { Phrase } from '../../engine/sayr.ts';
import { type Meter, type Piece, barTicksOf, performance as perform } from '../../engine/score.ts';
import { type ClickId, shapeOf } from '../../engine/pulse.ts';

export const MODES: { id: Mode; ar: string; full: string; sub: string; n: string }[] = [
  { id: 'metro', ar: 'مترونوم', full: 'المترونوم وحده', sub: 'نبضات مسموعة على الشكل الذي تختاره، وأقواها أول المازورة', n: 'metro' },
  { id: 'rhythm', ar: 'إيقاع', full: 'الإيقاع وحده', sub: 'الإيقاع الذي تختاره، بلا نقرات مترونوم', n: 'drum' },
  { id: 'both', ar: 'الاثنان معاً', full: 'الإيقاع والمترونوم معاً', sub: 'الإيقاع، ومعه نقرات تثبّت لك الزمن', n: 'metro' },
  { id: 'none', ar: 'صامت', full: 'تدريب صامت', sub: 'لا يُسمع شيء، والخط الأخضر يسير بزمن المقطوعة', n: 'mute' },
];
/** What can play the melody of a piece. */
export const VOICES: { id: 'oud' | 'piano'; ar: string; the: string; n: string }[] = [{ id: 'oud', ar: 'عود', the: 'العود', n: 'oud' }, { id: 'piano', ar: 'بيانو', the: 'البيانو', n: 'piano' }];
export const voiceNow = () => VOICES.find((v) => v.id === settings.value.inst) || VOICES[0];
const MANNERS: { id: Manner; ar: string; sub: string }[] = [
  { id: 0, ar: 'كما كُتبت', sub: 'النغمات كما هي على الورقة، بلا إضافة.' }, { id: 1, ar: 'بتعبير العود', sub: 'ريشة نازلة وصاعدة، وانزلاق إلى بعض النغمات، واهتزاز في الطويلة منها، ورشّ حين تطول أكثر.' }, { id: 2, ar: 'مع زخارف', sub: 'يزيد ما ليس على الورقة: نقرات زخرفية ورشّاً أكثر وقراراً عند القفلات. النغمات المكتوبة تبقى في مواضعها.' },
];
const PIANIST: { id: Manner; ar: string; sub: string }[] = [{ id: 0, ar: 'كما كُتبت', sub: 'النغمات كما هي على الورقة، بقوة واحدة.' }, { id: 1, ar: 'بتعبير', sub: 'تعلو الجملة وتهدأ، وتتصل النغمات بعضها ببعض.' }];
const Pic = ({ m, s }: { m: (typeof MODES)[number]; s: number }) => (m.id === 'both' ? <span class="two"><Icon n="metro" s={s - 3} /><Icon n="drum" s={s - 3} /></span> : <Icon n={m.n} s={s} />);
const good = new Map<string, { key: string; v: Suits }>();
/** The sheet gives no tempo, or one that was not read with certainty. */
export const unsaid = (p: PieceRec): boolean => !!p.noTempo || !!p.doubts?.some((d) => d.kind === 'tempo');
/** The rhythms that suit the piece, and why. It goes by the tempo written on the sheet, so that it stays the same while the practice tempo moves; without one, by the character that the player gives the piece. */
export function suitsOf(p: PieceRec): Suits { const s = scoreOf(p)!, told = !unsaid(p), prefer = settings.value.regions, key = [prefer, told, p.feel, rhythms.value.map((r) => r.id + r.base + r.slot), endsOf(p), p.text].join('|'), c = good.get(p.id); if (c?.key === key) return c.v; const v = suits(s, { told, feel: p.feel, prefer, ends: endsOf(p) }); good.set(p.id, { key, v }); return v; }
const suited = (p: PieceRec): Iqa => (scoreOf(p) ? suitsOf(p).fits[0].rhythm : plain([4, 4]));
export interface Now { mode: Mode; click: boolean; drums: boolean; rhythm: Iqa; /** where the piece changes its meter: the rhythm under each */ by?: Record<string, Iqa>; /** by the player, not proposed */ chosen: boolean; who: Who; lead: 'oud' | 'turns'; loop: [number, number] | null; again: boolean; ramp: Ramp | null; /** what goes at a speed of its own beside the piece */ apart: { rhythm: boolean; click: boolean } }
const bands = new Map<string, { key: string; v: Now['by'] }>();
function bandOf(p: PieceRec, r: Iqa): Now['by'] { const s = scoreOf(p); if (!s?.measures.some((m) => m.meterChange)) return undefined; const key = [r.id, p.feel, unsaid(p), settings.value.regions, p.text].join('|'), c = bands.get(p.id); if (c?.key === key) return c.v; const v = band(s, r, { told: !unsaid(p), feel: p.feel, prefer: settings.value.regions }); bands.set(p.id, { key, v }); return v; }
/** The other rhythms of a piece whose meter changes, in words. */
export const besideAr = (n: Now, main: Meter): string => Object.entries(n.by || {}).filter(([m]) => m !== main.join('/')).map(([m, r]) => 'وعلى \u2066' + m + '\u2069: ' + r.ar + '.').join(' ');
/** What holds for the practice of a piece. Before version 4.4 the rhythm field also said 'metro' or 'none'. */
export function practiceOf(p: PieceRec): Now {
  const q = p.prac || {}, old = p.rhythm === 'metro' || p.rhythm === 'none' ? p.rhythm : null, mode: Mode = q.mode || old || 'rhythm', own = p.rhythm && !old ? rhythmById(p.rhythm) : null, n = scoreOf(p)?.measures.length || 0;
  const rhythm = own || suited(p); return { mode, click: mode === 'metro' || mode === 'both', drums: mode === 'rhythm' || mode === 'both', rhythm, by: bandOf(p, rhythm), chosen: !!own, who: q.who || 'oud', lead: q.who && q.who !== 'me' ? q.who : q.lead || 'oud', loop: q.loop && n ? [Math.min(q.loop[0], n - 1), Math.min(q.loop[1], n - 1)] : null, again: !!q.again, ramp: q.ramp || null, apart: apartOf(p) };
}
/** A 9/8 that goes with the aqsaq is counted 2+2+2+3. */
export const limpOf = (m: Meter, r: Iqa | null): boolean => m[0] === 9 && m[1] === 8 && !!r && r.meter[0] === 9 && r.beat === 24;
/** The note shape of the clicks: as the player chose, else what the score suggests, and that only when the click is alone: beside a rhythm more clicks would be in the way. */
export const shapeFor = (p: PieceRec, mode: Mode, m: Meter = scoreOf(p)!.meter): ClickId => p.shape === 'mel' ? 'mel' : shapeOf(m, p.shape, p.sub || (mode === 'metro' ? factsOf(p).sub : 1), limpOf(m, mode === 'metro' || mode === 'none' ? null : practiceOf(p).rhythm));
export const barsAr = ([a, b]: [number, number]) => (a === b ? 'المازورة ' + (a + 1) : 'المازورات ' + (a + 1) + ' إلى ' + (b + 1));
export const rampAr = (r: Ramp) => (r.to >= r.from ? 'ترتفع من ' : 'تنخفض من ') + r.from + ' إلى ' + r.to + '، ' + r.step + ' كل ' + (r.unit === 'bars' ? count(r.every, 'مازورة', 'مازورتين', 'مازورات', 'مازورة') : count(r.every, 'دورة', 'دورتين', 'دورات', 'دورة'));

/* ---------- a taste of the instrument: the first phrase of this very piece ---------- */
const sip = new Transport({ perf: null, bpm: 90, rhythm: null, click: false, countIn: false, loop: false, oud: 1 }), sipping = signal(false), /** the rhythm that sounds together with the first bars of the piece, and whether the chooser plays them so */ duet = signal<string | null>(null), along = signal(true);
export const hushAll = () => { stopRhythm(); sip.stop(); sipping.value = false; duet.value = null; };
async function taste(p: PieceRec, hush?: () => void) { const s = scoreOf(p); if (!s) return; hush?.(); hushAll(); const P = linesOf(p, s), f = P[0] || { from: 0, to: 0 }; sip.set({ perf: perform(s, { mode: 'range', from: f.from + 1, to: Math.min(f.to, f.from + 3) + 1 }), bpm: p.bpm || s.bpm, phr: P, inst: settings.value.inst, rhythm: null, loop: false }); sip.onEnd = () => { sipping.value = false; }; sipping.value = true; await sip.play(0); }

/* ---------- the parts ---------- */
type Part = { id: string; /** something else that sounds and has to be quiet while the player listens to a choice */ hush?: () => void };
/** The four ways to practise. The melody is heard in none of them. */
export function ModeSet({ id }: Part) { const now = practiceOf(pieceById(id)!).mode; return <div class="modes" role="radiogroup" aria-label="طريقة التدريب" onKeyDown={arrows}>{MODES.map((m) => <button type="button" role="radio" aria-checked={m.id === now} tabIndex={m.id === now ? 0 : -1} class={cx('mode', m.id === now && 'on')} onClick={() => { if (m.id === 'metro' || m.id === 'none') stopRhythm(); editPractice(id, { mode: m.id }); }}><span class="mico"><Pic m={m} s={26} /></span><span class="mid"><b>{m.full}</b><span class="sub">{m.sub}</span></span>{m.id === now && <Icon n="check" s={20} />}</button>)}</div>; }
/** The same four as buttons that open the practice page: the first thing a new piece offers. */
export const Trio = ({ id }: { id: string }) => <div class="quick trio">{MODES.map((m) => <button type="button" onClick={() => { editPractice(id, { mode: m.id }); go('train/' + id); }}><Pic m={m} s={28} /><span>{m.id === 'both' ? 'معاً' : m.ar}</span></button>)}</div>;

const sounds = (r: Iqa) => playing.value === r.id || duet.value === r.id;
/** Lets a rhythm be heard: alone, or under the first bars of the piece again and again. Another one takes its place where the cycle begins. */
async function hear(r: Iqa, q: number, hush?: () => void, p?: PieceRec) {
  hush?.(); const s = p && along.value ? scoreOf(p) : null, set = { rhythm: r, bpm: q, kit: kitFor(r), dress: settings.value.dress }; if (!s) { sip.stop(); sipping.value = false; duet.value = null; await playRhythm(r, fromQuarterBpm(r, q)); return; }
  stopRhythm(); if (duet.value) { duet.value = r.id; sip.set(set); return; } sip.stop(); sipping.value = false; const full = barTicksOf(s.meter) - 1, a = Math.max(0, s.measures.findIndex((m) => m.ticks >= full && m.notes.some((n) => n.kind === 'n'))), left = Math.min(4, s.measures.length - a), n = left > 1 ? left - (left % 2) : 1;
  sip.set({ ...set, perf: perform(s, { mode: 'range', from: a + 1, to: a + n }), phr: linesOf(p!, s), ends: endsOf(p), inst: settings.value.inst, loop: true }); sip.onEnd = null; duet.value = r.id; await sip.play(0);
}
const tick = (r: Iqa, q: number, hush?: () => void, p?: PieceRec) => { const on = sounds(r); return <Tap n={on ? 'stop' : 'play'} fill label={(on ? 'أوقف ' : 'اسمع ') + r.ar} onClick={(e) => { e.stopPropagation(); if (on) hushAll(); else hear(r, q, hush, p); }} />; };
const face = (r: Iqa, before = '') => <span class="ryt"><span>{before}<bdi dir="ltr">{r.meter.join('/')}</bdi>{r.src === 'draft' ? '، صيغة تعليمية' : ''}</span><Strip r={r} /></span>;
/** The time signature a rhythm is played in: the same strokes in shorter or longer notes. */
export function WidthSeg({ r, on }: { r: Iqa; on: (id: string) => void }) { const b = rhythmById(baseId(r.id)) || r, W = widthsOf(b); return W.length < 2 ? null : <div><p class="small dimt" style={{ marginBottom: '6px' }}>ميزان الإيقاع: ضرباته نفسها أسرع أو أوسع</p><Seg label="ميزان الإيقاع" value={String(widthOf(r.id))} options={W.map((k) => ({ id: String(k), ar: <bdi dir="ltr">{meterAt(b.meter, k).join('/')}</bdi> }))} onChange={(k) => on(b.id + (k === '1' ? '' : '@' + k))} /></div>; }
/** How much the drummer adds to the written strokes. */
/** The character of the piece as the player hears it. A sheet without a tempo does not tell it, and the rhythm depends on it. */
export const FeelSeg = ({ p }: { p: PieceRec }) => <div><p class="small dimt" style={{ marginBottom: '6px' }}>ما طابعها عندك؟ به يتغيّر المقترح.</p><Seg label="طابع المقطوعة" value={p.feel || 'no'} options={[...FEELS, { id: 'no' as Feel | 'no', ar: unsaid(p) ? 'لا أعرف' : 'حسب سرعتها' }]} onChange={(v) => editPiece(p.id, { feel: v === 'no' ? null : v })} /></div>;
/** The speed of what goes beside the piece. It goes with the piece until the player gives it one of its own; from then on neither moves the other. */
export function PaceOf({ id, of }: { id: string; of: 'rhythm' | 'click' }) {
  const p = pieceById(id)!, now = practiceOf(p), own = now.apart[of], r = now.rhythm, s = settings.value, name = of === 'rhythm' ? 'سرعة الإيقاع' : 'سرعة المترونوم', c = s.metro;
  return <div class="stack" style={{ gap: '8px' }}><p class="small dimt">{name}</p><Seg label={name} value={own ? 'own' : 'with'} options={[{ id: 'with', ar: 'سرعة المقطوعة' }, { id: 'own', ar: 'سرعة خاصة' }]} onChange={(v) => editPractice(id, { apart: { ...p.prac?.apart, [of]: v === 'own' } })} />
    {own && <>{of === 'rhythm' ? <Speed beat={r.ar + '، ' + beatName(r.beat) + ' في الدقيقة'} label="سرعة الإيقاع وحده" value={tempoOf(r)} onChange={(v) => setTempo(r, v)} /> : <Speed beat={beatName(192 / c.unit) + ' في الدقيقة'} label="سرعة المترونوم وحده" value={c.bpm} onChange={(bpm) => setSettings({ metro: { ...settings.value.metro, bpm } })} />}<p class="small dimt">{of === 'rhythm' ? 'يبدأ الإيقاع مع أول نغمة ثم يمضي بسرعته.' : 'يبدأ المترونوم مع أول نغمة ثم يمضي بسرعته وميزانه من صفحة المترونوم.'} تغيير سرعة المقطوعة لا يغيّره.</p></>}</div>;
}
/** The three speeds of a practice in one place. */
export function Speeds({ id }: { id: string }) {
  const p = pieceById(id)!, now = practiceOf(p); return <div class="stack"><div><h3 class="big">المقطوعة</h3><TempoSet id={id} /></div>{now.drums && <PaceOf id={id} of="rhythm" />}{now.click && <PaceOf id={id} of="click" />}{!now.drums && !now.click && <p class="small dimt">لا إيقاع ولا مترونوم مع هذا التدريب. حين تختار أحدهما تظهر سرعته هنا.</p>}<Btn kind="main" wide onClick={closeSheet}>تم</Btn></div>;
}
/** The rhythm of a piece: which one, in which time signature, and whether the two meters meet. */
export function RhythmSet({ id, hush }: Part) {
  const p = pieceById(id)!, s = scoreOf(p)!, now = practiceOf(p), r = now.rhythm, m = meets(r, s.meter), q = p.bpm || s.bpm, set = async (v: string) => { const was = playing.value === r.id; await editPiece(id, { rhythm: v }); const n = rhythmById(v); if (was && n) playRhythm(n, fromQuarterBpm(n, q)); };
  return <div class="stack"><Row cls="now pickr" act={tick(r, q, hush)} title={r.ar} sub={face(r, now.chosen ? '' : 'مقترح لها، ')} onClick={() => pickRhythm(id, hush)} end={<Btn small onClick={() => pickRhythm(id, hush)}>كل الإيقاعات</Btn>} />{!now.chosen && <p class="small dimt">{suitsOf(p).basis}</p>}<WidthSeg r={r} on={set} /><PaceOf id={id} of="rhythm" />{!now.apart.rhythm && !m.ok && <Note kind="warn">ميزانه <bdi dir="ltr">{r.meter.join('/')}</bdi> وميزان المقطوعة <bdi dir="ltr">{s.meter.join('/')}</bdi>: يبدآن معاً ثم يفترقان{m.every <= 12 ? '، ويلتقيان من جديد بعد ' + count(m.every, 'مازورة', 'مازورتين', 'مازورات', 'مازورة') : ''}.</Note>}<Slider label="مستوى الإيقاع" value={settings.value.rhythmVol} min={0} max={1.2} show={Math.round(settings.value.rhythmVol * 100) + '%'} onChange={(v) => setSettings({ rhythmVol: v })} /><DressSeg /></div>;
}
export const pickRhythm = (id: string, hush?: () => void) => openSheet('الإيقاعات', () => <Choose id={id} hush={hush} />, { full: true, onClose: hushAll });
/** The whole library: what suits the piece first, then everything, by name, by region and by meter. */
function Choose({ id, hush }: Part) {
  const p = pieceById(id)!, s = scoreOf(p)!, now = practiceOf(p), q = p.bpm || s.bpm, S = suitsOf(p), [find, setFind] = useState(''), [reg, setReg] = useState<Region | ''>(''), [met, setMet] = useState(''), all = [...rhythms.value, ...LIBRARY];
  const asks = asksOf(p).filter((d) => d.kind !== 'tempo').length, cuts = endsOf(p), way = useMemo(() => { const f = perform(s), m = melosIn(f, cuts), d = settings.value.dress; return m && d && meets(now.rhythm, s.meter).ok ? courseOf(now.rhythm, f, m, d) : null; }, [s, now.rhythm.id, cuts?.join(), settings.value.dress]);
  const here = baseId(now.rhythm.id), put = async (r: Iqa) => { await editPiece(id, { rhythm: r.id }); if (!now.drums) await editPractice(id, { mode: now.mode === 'metro' ? 'both' : 'rhythm' }); if ((playing.value || duet.value) && !sounds(r)) hear(r, q, hush, p); };
  const line = (r: Iqa, why?: string) => { const on = now.rhythm.id === r.id || here === r.id; return <Row cls={on ? 'now' : ''} act={tick(r, q, hush, p)} title={r.ar} sub={<>{face(r)}{why && <span class="sub">{why}</span>}</>} onClick={() => put(r)} end={on ? <Icon n="check" s={22} /> : undefined} />; };
  const meters = [...new Set(all.map((r) => r.meter.join('/')))].sort((a, b) => { const [x, y] = [a, b].map((v) => v.split('/').map(Number)); return x[0] * (8 / x[1]) - y[0] * (8 / y[1]); }), list = findRhythms(all, find).filter((r) => find || ((!reg || r.region === reg) && (!met || r.meter.join('/') === met)));
  return <div class="stack"><Find value={find} onInput={setFind} label="ابحث: مقسوم، سماعي، دبكة، 10/8" />
    {!find && <div class="stack">{p.fresh && <Hint p={p} />}{asks > 0 && <div class="stack" style={{ gap: '8px' }}><Note kind="warn">{unsureAr(asks)} في قراءة النوتة. راجعها أولاً، فالمقترح مبني على نغماتها.</Note><Btn small icon="edit" onClick={() => openAsk(id)}>راجعها الآن</Btn></div>}<div><h3 class="big">المقترح لها: {S.few[0].rhythm.ar}</h3><p class="small dimt">{S.basis}</p>{unsaid(p) && Math.abs(q - S.bpm) > 1 && <Btn small icon="metro" onClick={() => editPiece(id, { bpm: S.bpm })}>اجعل سرعتها {S.bpm}</Btn>}</div>{S.read.length > 0 && <ul class="dots small" aria-label="ما سُمع في لحنها">{S.read.map((x) => <li>{x}</li>)}</ul>}<FeelSeg p={p} /><Toggle on={along.value} label="اسمعها مع لحن المقطوعة" sub="أول مازوراتها، ومعها الإيقاع الذي تشغّله" onChange={(v) => { hushAll(); along.value = v; }} /><div class="few">{S.few.map((f) => line(f.rhythm, f.reasons.join('، ')))}</div>{now.chosen && <Btn kind="quiet" icon="refresh" onClick={() => { hushAll(); editPiece(id, { rhythm: '' }); }}>ارجع إلى المقترح: {S.few[0].rhythm.ar}</Btn>}
      {way && <div><h3 class="big">كيف يرافقها {now.rhythm.ar}</h3><CourseView c={way} /></div>}<details class="fold"><summary>لحنها فوق ضربات {now.rhythm.ar}</summary><Over piece={s} r={now.rhythm} /></details></div>}
    <div><h3 class="big">{find ? 'نتيجة البحث' : 'كل الإيقاعات'}</h3>{!find && <div class="stack" style={{ gap: '8px', margin: '6px 0 4px' }}><Seg wrap label="المنطقة" value={reg as any} options={[{ id: '', ar: 'الكل' }, ...REGIONS.filter((r) => r.id !== 'mine' || rhythms.value.length).map((r) => ({ id: r.id, ar: r.ar }))]} onChange={(v: any) => setReg(v)} /><label class="field"><span>الميزان</span><select aria-label="الميزان" value={met} onChange={(e) => setMet(e.currentTarget.value)}><option value="">كل الموازين</option>{meters.map((m) => <option value={m}>{m}</option>)}</select></label></div>}
      {list.length ? list.map((r) => line(r)) : <Empty title="لا إيقاع بهذا الاسم" act={<Btn onClick={() => { closeSheet(); go('makerhythm/new'); }}>أنشئ إيقاعاً</Btn>}>جرّب اسماً آخر، أو اصنعه بنفسك.</Empty>}</div>
    <div class="stickb"><Btn kind="main" wide onClick={closeSheet}>استعمل {now.rhythm.ar}</Btn></div></div>;
}
/** The click: the note shape that says when it falls, and how loud it is. */
export function ClickSet({ id }: Part) { const p = pieceById(id)!, s = scoreOf(p)!, now = practiceOf(p), f = factsOf(p), n = shapeFor(p, now.mode); return <div class="stack"><PaceOf id={id} of="click" />{!now.apart.click && <div><p class="small dimt" style={{ marginBottom: '8px' }}>متى ينقر المترونوم؟ اختر شكل النوتة، وتسمع عدد نبضاته.</p><Shapes mel fold m={s.meter} limp={limpOf(s.meter, now.drums ? now.rhythm : null)} value={n} onChange={(v) => editPiece(id, { shape: v })} />{!p.sub && !p.shape && now.mode === 'metro' && f.sub > 1 && f.l?.subWhy && <p class="small dimt" style={{ marginTop: '8px' }}>المختار الآن مقترح لهذه المقطوعة: {f.l.subWhy}.</p>}</div>}<Slider label="مستوى المترونوم" value={settings.value.clickVol} min={0} max={1.2} show={Math.round(settings.value.clickVol * 100) + '%'} onChange={(v) => setSettings({ clickVol: v })} /></div>; }
/** The piano or the oud. The piano's sounds are opened before it takes over, and the oud stays when they cannot be had. */
export function VoiceSeg({ onPick }: { onPick?: () => void }) {
  const now = voiceNow().id, [want, setWant] = useState<'oud' | 'piano' | null>(null), pick = async (v: 'oud' | 'piano') => { if (v === now && !want) return; if (v === 'oud') { setWant(null); setSettings({ inst: 'oud' }); onPick?.(); return; } setWant(v); unlock(); try { await openKeys(KEYS.filter(([k]) => k >= 48 && k <= 72).map(([k]) => k)); setSettings({ inst: v }); onPick?.(); } catch { toast('لم تُفتح أصوات البيانو. تحتاج مرة واحدة إلى الإنترنت، ثم تبقى على الهاتف.', 6000); } setWant(null); };
  return <Seg label="الآلة التي تعزف" value={want || now} options={VOICES.map((v) => ({ id: v.id, ar: <span class="voice">{want === v.id && pianoState.value === 'open' ? <span class="spin" /> : <Icon n={v.n} s={20} />}{v.ar}</span> }))} onChange={pick} />;
}
/** What plays the melody, how freely, and whether the player has every second round. */
export function VoiceSet({ id, hush }: Part) {
  const p = pieceById(id)!, now = practiceOf(p), st = settings.value, V = voiceNow(), k = OUDS.find((o) => o.id === oudNow()) || OUDS[0], all = V.id === 'oud' ? MANNERS : PIANIST, m = all.find((x) => x.id === st.manner) || all[1], ask = V.id === 'oud' ? 'كيف يعزف العود؟' : 'كيف يعزف البيانو؟';
  return <div class="stack"><VoiceSeg onPick={() => taste(p, hush)} /><div>{V.id === 'oud' && <Seg label="نوع العود" value={oudNow()} options={[...OUDS.map((o) => ({ id: o.id as OudId | 'mine', ar: o.ar.replace('عود ', '') })), { id: 'mine', ar: 'عودي أنا' }]} onChange={(v) => { if (v === 'mine' && !own.value) { hush?.(); hushAll(); closeSheet(); go('myoud'); return; } setSettings({ oud: v }); taste(p, hush); }} />}<div class="cols" style={{ marginTop: '6px' }}><span class="small dimt">{V.id !== 'oud' ? 'بيانو كبير مسجَّل، والأرباع في مواضعها' : oudNow() === 'mine' ? 'نغمات عودك المسجلة' : k.sub}</span><span class="fix"><Btn small kind="quiet" icon={sipping.value ? 'stop' : 'play'} onClick={() => (sipping.value ? hushAll() : taste(p, hush))}>{sipping.value ? 'أوقفه' : 'اسمع أول جملة'}</Btn></span></div></div>
    <div><p class="small dimt" style={{ marginBottom: '6px' }}>{ask}</p><Seg label={ask} value={String(m.id)} options={all.map((x) => ({ id: String(x.id), ar: x.ar }))} onChange={(v) => { setSettings({ manner: +v as Manner }); taste(p, hush); }} /><p class="small dimt" style={{ marginTop: '6px' }}>{m.sub}</p></div>
    <Toggle on={now.lead === 'turns'} label="بالتناوب معك" sub="دورة تسمعها، ثم دورة بلا لحن تعزفها أنت" onChange={(v) => editPractice(id, { who: v ? 'turns' : 'oud', lead: v ? 'turns' : 'oud' })} /></div>;
}
/** The tempo, and how it moves by itself. */
export function TempoSet({ id }: Part) {
  const p = pieceById(id)!, s = scoreOf(p)!, r = practiceOf(p).ramp, bpm = p.bpm || s.bpm, start = factsOf(p).start, up = !r || r.to >= r.from, set = (o: Partial<Ramp>) => { const n = { ...r!, ...o }; editPiece(id, { ...(o.from !== undefined ? { bpm: o.from } : {}), prac: { ...pieceById(id)!.prac, ramp: n } }); }, turn = (d: 'up' | 'down') => { if ((d === 'up') === up) return; set({ to: d === 'up' ? Math.max(s.bpm, r!.from + 20) : Math.max(20, r!.from - 20) }); };
  return <div class="stack">{!r && <><Stepper label="السرعة" value={bpm} min={20} max={260} unit={Math.round((100 * bpm) / s.bpm) + '%'} onChange={(v) => editPiece(id, { bpm: v })} /><div class="tags"><button type="button" class={cx('chip', bpm === s.bpm && 'on')} onClick={() => editPiece(id, { bpm: s.bpm })}>المكتوبة {s.bpm}</button>{start !== s.bpm && <button type="button" class={cx('chip', bpm === start && 'on')} onClick={() => editPiece(id, { bpm: start })}>للبداية {start}</button>}</div></>}
    <Toggle on={!!r} label="غيّر السرعة تدريجياً" sub={r ? rampAr(r) : 'ترتفع أو تنخفض وحدها وأنت تعزف'} onChange={(v) => editPractice(id, { ramp: v ? { from: bpm, to: bpm < s.bpm ? s.bpm : bpm + 20, step: 4, every: 2, unit: 'laps' } : null })} />
    {r && <><Seg label="اتجاه السرعة" value={up ? 'up' : 'down'} options={[{ id: 'up', ar: 'ترتفع' }, { id: 'down', ar: 'تنخفض' }]} onChange={turn} /><div class="cols"><span class="lab0">من</span><Stepper label="من السرعة" value={r.from} min={20} max={260} onChange={(from) => set({ from, to: up ? Math.max(from + 1, r.to) : Math.min(from - 1, r.to) })} /></div><div class="cols"><span class="lab0">إلى</span><Stepper label="إلى السرعة" value={r.to} min={up ? r.from + 1 : 15} max={up ? 280 : r.from - 1} onChange={(to) => set({ to })} /></div><div class="cols"><span class="lab0">{up ? 'تزيد' : 'تنقص'}</span><Stepper label="مقدار التغيير" value={r.step} min={1} max={30} onChange={(step) => set({ step })} /></div><div class="cols"><span class="lab0">كل</span><Stepper label="كل كم؟" value={r.every} min={1} max={32} onChange={(every) => set({ every })} /></div><Seg label="وحدة التغيير" value={r.unit || 'laps'} options={[{ id: 'laps', ar: 'دورات' }, { id: 'bars', ar: 'مازورات' }]} onChange={(unit) => set({ unit })} />{(r.unit || 'laps') === 'laps' && <p class="small dimt">الدورة هي المقطع الذي اخترته، أو المقطوعة كلها.</p>}</>}</div>;
}
/** The bars that are practised: all of them, a phrase, or any passage. */
export function LoopSet({ id, loop, set, touch }: Part & { loop: [number, number] | null; set: (l: [number, number] | null) => void; /** choosing the bars on the sheet itself */ touch?: () => void }) {
  const p = pieceById(id)!, s = scoreOf(p)!, N = s.measures.length, P: Phrase[] = linesOf(p, s), now = practiceOf(p), [a, b] = loop || [0, 0];
  return <div class="stack"><Seg label="ما الذي تتدرب عليه؟" value={loop ? 'part' : 'all'} options={[{ id: 'all', ar: 'المقطوعة كلها' }, { id: 'part', ar: 'مقطع منها' }]} onChange={(v) => set(v === 'all' ? null : [P[0]?.from ?? 0, P[0]?.to ?? 0])} />
    {loop ? <>{P.length > 1 && <div><p class="small dimt" style={{ marginBottom: '8px' }}>جملها الموسيقية:</p><div class="tags" role="group" aria-label="جمل المقطوعة">{P.slice(0, 30).map((x) => { const on = a === x.from && b === x.to; return <button type="button" class={cx('chip', on && 'on')} aria-pressed={on} aria-label={barsAr([x.from, x.to])} onClick={() => set([x.from, x.to])}><span dir="ltr">{x.from === x.to ? x.from + 1 : x.from + 1 + '-' + (x.to + 1)}</span></button>; })}</div></div>}<div class="cols"><Stepper label="من المازورة" value={a + 1} min={1} max={N} unit="من" onChange={(v) => set([v - 1, Math.max(b, v - 1)])} /><Stepper label="إلى المازورة" value={b + 1} min={1} max={N} unit="إلى" onChange={(v) => set([Math.min(a, v - 1), v - 1])} /></div><p class="small dimt">يتكرر المقطع حتى توقفه.</p></> : <Toggle on={now.again} label="تتكرر بلا توقف" sub="تعود إلى أولها كلما انتهت" onChange={(again) => editPractice(id, { again })} />}
    {touch && <Btn icon="hand" onClick={touch}>اختر المازورات باللمس على النوتة</Btn>}</div>;
}

/* ---------- the same ways beside an exercise ---------- */
/** The rhythm of the piece the exercise comes from, when it goes with these bars; else the one that suits them. */
export function besideOf(pid: string | null | undefined, x: Piece): Iqa { const p = pieceById(pid), r = p ? practiceOf(p).rhythm : null; return r && meets(r, x.meter).ok ? r : suggest(x, x.bpm, settings.value.regions)[0]?.rhythm || plain(x.meter); }
export const ModeSeg = ({ mode, on, none = 'بلا', r }: { mode: Mode; on: (m: Mode) => void; none?: string; r: Iqa }) => <div><p class="small dimt" style={{ marginBottom: '6px' }}>ما الذي يرافقك؟</p><Seg label="طريقة التدريب" value={mode} options={MODES.map((m) => ({ id: m.id, ar: m.id === 'none' ? none : m.ar }))} onChange={on} />{(mode === 'rhythm' || mode === 'both') && <p class="small dimt" style={{ marginTop: '6px' }}>الإيقاع: {r.ar} <bdi dir="ltr">{r.meter.join('/')}</bdi></p>}</div>;

/* ---------- the practice page ---------- */
/** What will be heard, in one line. */
export function planAr(p: PieceRec): string { const s = scoreOf(p)!, n = practiceOf(p), bpm = p.bpm || s.bpm; return [n.mode === 'both' ? n.rhythm.ar + ' مع المترونوم' : n.mode === 'rhythm' ? n.rhythm.ar : n.mode === 'metro' ? 'مترونوم' : 'تدريب صامت', n.ramp ? rampAr(n.ramp).split('،')[0] : 'سرعة ' + bpm, n.loop ? barsAr(n.loop) : ''].filter(Boolean).join('، '); }
export function PracticePage() {
  const id = route.value.id, p = pieceById(id), s = scoreOf(p); useEffect(() => { if (p) setCur(p.id); return hushAll; }, [id]);
  if (!p || !s) return <><Head title="التدريب" to="pieces" /><Empty title="هذه المقطوعة غير موجودة" act={<Btn onClick={() => go('pieces', { replace: true })}>المكتبة</Btn>} /></>;
  const now = practiceOf(p), f = factsOf(p), begin = () => { hushAll(); unlock(); go('piece/' + id + '?w=me&go=1'); };
  return <><Head title="وضع التدريب" sub={p.title} to={'card/' + id} /><div class="split even"><div><Sec title="بماذا تتدرّب؟"><p class="small dimt" style={{ marginBottom: '10px' }}>تعزف أنت على عودك وتتبع الخط الأخضر. لحن المقطوعة لا يُسمع في أي وضع من الأربعة.</p><ModeSet id={id} /></Sec>{now.drums && <Sec title="الإيقاع"><RhythmSet id={id} /></Sec>}{now.click && <Sec title="المترونوم"><ClickSet id={id} /></Sec>}</div><div><Sec title="السرعة"><TempoSet id={id} /></Sec><Sec title="المقطع"><LoopSet id={id} loop={now.loop} set={(loop) => editPractice(id, { loop })} /></Sec>
      <Sec title="أو اسمعها أولاً"><div class="stack"><p class="small dimt">يعزفها ميزان على العود أو على البيانو، بالسرعة والمقطع المختارين هنا.</p><Btn icon="vol" onClick={() => { hushAll(); unlock(); go('piece/' + id + '?w=app&go=1'); }}>ميزان يعزف</Btn></div></Sec>
      <Sec title="أو مع مدرّب يسمعك"><div class="stack"><p class="small dimt">يُسمعك ميزان مقطعاً قصيراً، ثم يستمع إليك ويقيس عزفك، ثم يختار السرعة التالية. يستمر وحده حتى تتقن المقطع أو توقفه.</p><Btn icon="ear" onClick={() => { hushAll(); go('trainer/' + id + '?' + (now.loop ? 'a=' + (now.loop[0] + 1) + '&b=' + (now.loop[1] + 1) + '&' : '') + 'm=' + now.mode + '&bpm=' + (now.ramp?.from || p.bpm || f.start)); }}>{now.loop ? 'درّبني على ' + barsAr(now.loop) : 'درّبني على أصعب جملة'}</Btn></div></Sec></div></div>
    <div style={{ height: '130px' }} /><div class="deck"><div class="where">{planAr(p)}</div><div class="btns"><Btn kind="main" icon="play" onClick={begin}>ابدأ التدريب</Btn></div></div></>;
}
