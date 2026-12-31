/* Smart practice of one passage: the app plays it, listens to the player, and chooses the next tempo. It goes round by itself, so both hands stay on the oud.
   It is practice and not evaluation: what the microphone hears here chooses a tempo and is kept nowhere else. */
import { told } from '../faults.ts';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Bar, Btn, Empty, Head, Icon, Note, Sec, Seg, Stepper, Toggle, cx, useFrame } from '../ui/kit.tsx';
import { type Cur, LEVEL, ScoreView } from '../ui/views.tsx';
import { type Mode, type PieceRec, counted, courses, drills, logSession, pieceById, saveDrill, scoreOf, settings, openCents } from '../store.ts';
import { newId } from '../data/db.ts';
import { factsOf, linesOf } from '../look.ts';
import { Transport } from '../audio/transport.ts';
import { Mic } from '../audio/mic.ts';
import { Live } from '../audio/live.ts';
import { decodeFile } from '../audio/decode.ts';
import { curAt } from '../audio/cursor.ts';
import { BeatLine } from '../ui/beats.tsx';
import { awake } from './player.tsx';
import { ModeSeg, besideOf } from './practice.tsx';
import { band as under } from '../../engine/suits.ts';
import { kitFor } from './rhythms.tsx';
import { work } from '../work.ts';
import { go, route } from '../nav.ts';
import { type Drill, type Round as Heard, excerpt, roundOf } from '../../engine/drills.ts';
import { parse, performance as perform } from '../../engine/score.ts';
import type { Assessment } from '../../engine/assess.ts';
import { findings } from '../../engine/errors.ts';
import type { Phrase } from '../../engine/sayr.ts';
import { spots } from '../../engine/progress.ts';

type Step = 'idle' | 'listen' | 'mine' | 'measure' | 'say';
interface Round { n: number; bpm: number; v: Heard; res: Assessment; tip: string }
/** An exercise made of bars of the piece as they are written. The same bars keep the same exercise, so its history goes on. */
export function passage(p: PieceRec, a: number, b: number, bpm: number): Drill {
  const s = scoreOf(p)!, bars = Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i), old = drills.value.find((d) => d.pid === p.id && d.kind === 'loop' && d.from === 'trainer' && d.bars.join() === bars.join()); if (old) return old; const start = Math.max(40, Math.min(bpm, s.bpm)), title = a === b ? 'المازورة ' + a : 'المازورات ' + a + ' إلى ' + b;
  return { id: newId('d'), pid: p.id, aid: null, ts: Date.now(), kind: 'loop', from: 'trainer', bars, title, why: 'مقطع من «' + p.title + '» يتكرر حتى يثبت على سرعته.', text: excerpt(s, a - 1, b - 1, title, start), how: ['اسمعه مرة كما كُتب.', 'اعزفه بعد العدّ، ثم انتظر القياس.', 'لا ترفع السرعة بيدك: يرفعها ميزان حين ينجح.'], bpm: start, start, target: Math.max(start, s.bpm), step: 5, reps: 4, goal: { metric: 'score', min: 85, ar: 'تبلغ النتيجة 85 من 100 بلا نغمة ناقصة' }, status: 'open', tries: [] } as Drill;
}
/** The phrase to begin with when none was asked for: the one that holds the weakest bar of the last takes, else the hardest bar of the score, else the first. */
function begin(p: PieceRec | null, P: Phrase[]): { a: number; b: number; why: string } {
  const w = p ? spots(counted.value, p.id).find((x) => x.state === 'rep' || x.state === 'new')?.mi : undefined, h = w ?? (p ? factsOf(p).l?.hard[0]?.from : undefined), x = (h === undefined ? null : P.find((q) => h >= q.from && h <= q.to)) || P[0]; return x ? { a: x.from + 1, b: x.to + 1, why: h === undefined ? '' : w !== undefined ? 'اختيرت هذه الجملة لأن فيها أضعف موضع في تقييماتك.' : 'اختيرت هذه الجملة لأن فيها أصعب موضع في النوتة.' } : { a: 1, b: 2, why: '' };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Trainer() {
  const q = route.value.q, rec = pieceById(route.value.id), given = q.drill ? drills.value.find((d) => d.id === q.drill) || null : null, N = scoreOf(rec)?.measures.length || 0, P = rec ? linesOf(rec, scoreOf(rec)) : [], pick = useMemo(() => begin(rec, P), []), lim = (v: number) => Math.max(1, Math.min(N || 1, v)), [a, setA] = useState(lim(+q.a || pick.a)), [b, setB] = useState(lim(+q.b || +q.a || pick.b)), mk = () => given || (rec && N ? passage(rec, Math.min(a, b), Math.max(a, b), +q.bpm || factsOf(rec).start) : null), [d, setD] = useState<Drill | null>(mk);
  const piece = useMemo(() => (d ? parse(d.text).piece : null), [d?.text]), perf = useMemo(() => (piece ? perform(piece, { mode: 'full', strict: true }) : null), [piece]), [bpm, setBpm] = useState(d?.bpm || 60), [step, setStep] = useState<Step>('idle'), [R, setR] = useState<Round[]>([]), [err, setErr] = useState(''), [show, setShow] = useState(true), [mode, setMode] = useState<Mode>((['rhythm', 'both', 'none'].includes(q.m) ? q.m : 'metro') as Mode), beat = useMemo(() => (piece ? besideOf(rec?.id, piece) : null), [piece]), [auto, setAuto] = useState(true), [say, setSay] = useState(''), [ready, setReady] = useState(false), run = useRef(0), mic = useRef<Mic | null>(null), live = useRef<Live | null>(null), tr = useRef<Transport | null>(null), used = useRef(0), off = useRef<() => void>(() => {}), O = useRef({ show, mode, auto }); O.current = { show, mode, auto };
  if (!tr.current) tr.current = new Transport({ perf: null, bpm: 60, rhythm: null, click: true, countIn: true, loop: false, oud: 1 }); const T = tr.current, busy = step !== 'idle', last = R[R.length - 1];
  const halt = () => { run.current++; T.stop(); mic.current?.close(); mic.current = null; live.current = null; off.current(); if (used.current) { const s = (Date.now() - used.current) / 1000; used.current = 0; if (d) logSession('train', s, d.title + (rec ? '، ' + rec.title : ''), { pid: d.pid, bpm, ref: d.id }); } setStep('idle'); setSay(''); };
  useEffect(() => { const h = () => document.hidden && run.current && halt(); document.addEventListener('visibilitychange', h); return () => { document.removeEventListener('visibilitychange', h); halt(); }; }, []);
  useEffect(() => { if (!busy && !given && rec) { const x = passage(rec, Math.min(a, b), Math.max(a, b), +q.bpm || factsOf(rec).start); if (x.bars.join() !== d?.bars.join()) { setD(x); setBpm(x.bpm); setR([]); } } }, [a, b]);
  const cursor = (): Cur | null => (!perf ? null : step === 'mine' && live.current ? live.current.cur() : step === 'listen' ? curAt(perf, T.now(), T.waiting) : null);
  useFrame(() => { live.current?.step(); }, step === 'mine');
  /** One round: hear, play, measure. Goes on until it is stopped or the passage is mastered. */
  const go1 = async () => {
    if (!d || !perf || !piece) return; setErr(''); setReady(false); const k = ++run.current, on = () => run.current === k, spb = (x: number) => 60 / x, len = perf.totalTicks / 48; let cur = drills.value.find((x) => x.id === d.id) || d, tempo = bpm, n = R.length, good = 0; const m = new Mic(); try { await m.open(16384); } catch (e: any) { m.close(); setErr(told(e)); return; } mic.current = m; used.current = Date.now(); off.current = await awake(); T.set({ perf, rhythm: null, loop: false, countIn: true, countBars: 1, phr: rec ? linesOf(rec, piece) : [] });
    while (on()) {
      const o = O.current, click = o.mode !== 'rhythm', band = o.mode === 'rhythm' || o.mode === 'both' ? beat : null; T.set({ rhythm: band, by: beat ? under(piece, beat) : undefined, kit: beat ? kitFor(beat) : undefined, dress: settings.value.dress }); if (o.show && (n === R.length || (n - R.length) % 3 === 0)) { setStep('listen'); setSay('اسمع المقطع على سرعة ' + tempo); T.set({ bpm: tempo, oud: 1, click }); await T.play(0); await done(T, on); if (!on()) return; await wait(350); }
      setStep('mine'); setSay('دورك بعد العدّ، على سرعة ' + tempo); T.set({ bpm: tempo, oud: 0, click }); m.startRec(); const beats = piece.meter[0] * (4 / piece.meter[1]); await T.play(0); live.current = await Live.open(perf, { bpm: tempo, a4: settings.value.a4, mic: m }); if (o.mode === 'none') { await wait(beats * spb(tempo) * 1000 + 160); T.set({ click: false }); } await done(T, on); if (!on()) return; await wait(700); const f = await m.stopRec(); live.current = null; if (!on()) return;
      setStep('measure'); setSay('يُقاس عزفك'); let res: Assessment; try { const p = await decodeFile(f as any); res = await work<Assessment>('assess', { pcm: p.pcm, sr: p.sr, text: cur.text, plan: { mode: 'full', strict: true }, bpm: tempo, click: null, a4: settings.value.a4, kor: settings.value.kor, open: openCents() }); } catch (e: any) { setErr(told(e, 'لم يُسمع عزف واضح. قرّب الهاتف من العود.')); halt(); return; } if (!on()) return;
      const v = roundOf(cur, res, tempo), F = findings(res, courses.value, settings.value.a4)[0]; cur = { ...cur, status: cur.status === 'new' ? 'open' : cur.status, bpm: v.next, ...(cur.stages ? { stages: cur.stages.map((x, i) => (i === (cur.lvl || 1) - 1 ? { ...x, bpm: v.next } : x)) } : {}) }; await saveDrill(cur); setD(cur); n++; good = v.top ? good + 1 : 0; const at = tempo; setR((x) => [...x, { n, bpm: at, v, res, tip: F && !v.ok ? F.title + '. ' + (F.cause || '') : '' }].slice(-12)); setStep('say'); setSay(v.text); tempo = v.next; setBpm(tempo); if (good > 1) { halt(); setSay('مرتان نظيفتان على ' + cur.target + '. صوّره الآن وقيّم الفيديو ليدخل في تطورك.'); setReady(true); return; } if (!O.current.auto) { halt(); setSay(v.text); return; } await wait(v.ok ? 2200 : 4200); void len;
    }
  };
  if (!d || !piece || !perf) return <><Head title="تكرار ذكي" to="drills" /><Empty icon="loop" title="اختر مقطعاً من مقطوعة" act={<Btn kind="main" onClick={() => go('pieces')}>المكتبة</Btn>}>افتح بطاقة مقطوعة، واضغط «درّبني» عند أحد مواضعها الصعبة.</Empty></>;
  const cols = last ? new Map(last.res.notes.map((x: any) => [x.mi + ':' + x.ni, x.unplayed ? null : LEVEL[x.level ?? 0]])) : null, prog = d.status === 'done' ? 1 : (d.bpm - d.start) / Math.max(1, d.target - d.start);
  return <><Head title={d.title} sub={rec ? 'تكرار ذكي، من ' + rec.title : 'تكرار ذكي'} to={rec ? 'card/' + rec.id : 'drills'} />
    <Sec><div class="cols"><span><b>السرعة {bpm}</b><span class="sub">{d.status === 'done' ? 'متقن على ' + d.target : 'من ' + d.start + ' حتى ' + d.target}</span></span><span style={{ flex: 1.4 }}><Bar v={prog} ok={d.status === 'done'} label="التقدم في المقطع" /></span></div></Sec>
    <div class="paper"><ScoreView piece={piece} perf={perf} sp={11} numbers={false} follow={false} ver={String(R.length) + step} colors={cols && (step === 'say' || step === 'idle') ? (_s, mi, ni) => (cols.get(mi + ':' + ni) as string) || null : undefined} running={step === 'listen' || step === 'mine'} cursor={cursor} /></div><BeatLine pos={() => T.pulse()} meter={piece.meter} running={step === 'listen' || step === 'mine'} heard={mode !== 'rhythm'} />
    <Sec><div class={cx('tcue', step)} role="status" aria-live="polite">{step === 'mine' ? <span class="rec" /> : <Icon n={step === 'listen' ? 'ear' : step === 'measure' ? 'chart' : step === 'say' || say ? (last?.v.ok ? 'check' : 'refresh') : 'loop'} s={26} />}<b>{say || 'يسمعك المقطع، ثم يستمع إليك، ثم يختار السرعة التالية.'}</b></div>{last?.tip && (step === 'say' || step === 'idle') && <p class="dimt small" style={{ marginTop: '8px' }}>{last.tip}</p>}{ready && <div class="btns" style={{ marginTop: '12px' }}><Btn kind="main" icon="video" onClick={() => go(given ? 'drill/' + d.id : 'studio?pid=' + (d.pid || '') + '&a=' + Math.min(a, b) + '&b=' + Math.max(a, b))}>قيّمه بالفيديو</Btn></div>}{err && <Note kind="bad">{err}</Note>}<p class="small dimt" style={{ marginTop: '10px' }}>الميكروفون هنا يختار لك سرعة التدريب. ما يسمعه لا يدخل في التقييم ولا في مستواك.</p></Sec>
    <div class="ctl"><span class="center"><b class="num" style={{ fontSize: 'var(--t5)' }}>{R.length}</b><span class="sub">جولات</span></span><button type="button" class="go fol" aria-label={busy ? 'أوقف التدريب' : 'ابدأ التدريب'} onClick={() => (busy ? halt() : go1())}><Icon n={busy ? 'stop' : 'play'} s={34} fill /></button><span class="center"><b class="num" style={{ fontSize: 'var(--t5)' }}>{R.filter((r) => r.v.ok).length}</b><span class="sub">نظيفة</span></span></div>
    {!busy && <Sec><div class="stack">{!given && P.length > 1 && <div><p class="small dimt" style={{ marginBottom: '8px' }}>{!q.a && pick.why && a === pick.a && b === pick.b ? pick.why : 'جمل المقطوعة، أو اختر المازورات بنفسك:'}</p><div class="tags" role="group" aria-label="جمل المقطوعة">{P.slice(0, 24).map((x) => { const on = a === x.from + 1 && b === x.to + 1; return <button type="button" class={cx('chip', on && 'on')} aria-pressed={on} aria-label={'المازورات ' + (x.from + 1) + ' إلى ' + (x.to + 1)} onClick={() => { setA(x.from + 1); setB(x.to + 1); }}><span dir="ltr">{x.from === x.to ? x.from + 1 : x.from + 1 + '-' + (x.to + 1)}</span></button>; })}</div></div>}{!given && N > 1 && <div class="cols"><Stepper label="من المازورة" value={a} min={1} max={N} unit="من" onChange={(v) => { setA(v); if (v > b) setB(v); }} /><Stepper label="إلى المازورة" value={b} min={1} max={N} unit="إلى" onChange={(v) => { setB(v); if (v < a) setA(v); }} /></div>}<div class="cols"><span>السرعة الآن</span><Stepper label="السرعة" value={bpm} min={30} max={260} onChange={setBpm} /></div>{beat && <ModeSeg mode={mode} on={setMode} none="العدّ وحده" r={beat} />}<div><Toggle on={show} label="أسمعني المقطع" sub="قبل أول جولة، ثم كل ثلاث جولات" onChange={setShow} /><Toggle on={auto} label="تابع الجولات وحدك" sub="ويداي على العود، حتى أوقفك" onChange={setAuto} /></div></div></Sec>}
    {R.length > 0 && <Sec title="جولات هذه الجلسة"><div>{R.slice().reverse().map((r) => <div class="cols" style={{ minHeight: '40px' }}><span class="small">الجولة {r.n}</span><span class="small num">سرعة {r.bpm}</span><span class={'fix tag ' + (r.v.ok ? 'ok' : 'mid')}>{r.v.ok ? 'نظيفة' : 'لم تثبت'}</span></div>)}</div></Sec>}</>;
}
/** Waits until the transport has finished one round. */
const done = async (T: Transport, on: () => boolean) => { while (T.playing.value && on()) await wait(40); };
export { Seg };
