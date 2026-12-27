/* The curriculum: its ten fields, the units of each, the maqam they are written in, and the first test that says where to begin. */
import { told } from '../faults.ts';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Bar, Btn, Card, Empty, Head, Icon, Note, Pick, Row, Sec, Seg, Tap, closeSheet, cx, openSheet, toast, when } from '../ui/kit.tsx';
import { ScoreView, Skills } from '../ui/views.tsx';
import { Transport } from '../audio/transport.ts';
import { curAt } from '../audio/cursor.ts';
import { type PieceRec, courses, drills, quiz, setSettings, settings } from '../store.ts';
import { advice, cannot, exAt, exName, openUnit, profile, real, startFilm, ways, writeUnit } from '../coach.ts';
import { analyse } from '../analyze.ts';
import { Stopped } from '../work.ts';
import { isFilm, job } from './studio.tsx';
import { go, route } from '../nav.ts';
import { type FieldWay, startLevel, startParts, wordOf } from '../../engine/coach.ts';
import { type FieldId, type Unit, FIELDS, LVL_AR, START, START_BPM, fieldOf, startText } from '../../engine/course.ts';
import { masteryOf } from '../../engine/drills.ts';
import { cents } from '../../engine/errors.ts';
import { ROUNDS } from '../../engine/quiz.ts';
import { FAMILIES, MAQAMS, degreesOn, seat, tonicKey, tonicsFor } from '../../engine/maqam.ts';
import { parse, performance as perform } from '../../engine/score.ts';

/* ---------- the maqam of the exercises ---------- */
/** Shows in which maqam the exercises are written, and opens the choice of another. */
export function InMaqam() { const x = exAt.value; return <button type="button" class="chip on exmq" onClick={() => openSheet('مقام التمارين', () => <ChooseMaqam />)}><Icon n="maqam" s={20} /><span>{exName(x)}</span><span class="dimt small">{x.own ? 'غيّره' : x.from ? 'مقام «' + x.from + '»' : 'غيّره'}</span></button>; }
function ChooseMaqam() {
  const x = exAt.value, set = (m: string, t: string) => setSettings({ exMaq: m, exTon: t }); return <div class="stack"><p class="small dimt">تُكتب به وحدات المقام والانتقال والسرعة والجملة. ما بدأته في مقام آخر يبقى كما هو.</p>
    <div><p class="small dimt" style={{ marginBottom: '6px' }}>القرار</p><div class="tags">{tonicsFor(x.m).map((t) => { const k = tonicKey(t), on = k === tonicKey(x.t); return <button type="button" class={cx('chip', on && 'on')} aria-pressed={on} onClick={() => set(x.m.id, k)}>{degreesOn(x.m, 'up', seat(t))[0].ar}</button>; })}</div></div>
    {FAMILIES.map((f) => <div><p class="small dimt" style={{ marginBottom: '6px' }}>عائلة {f}</p><div class="tags">{MAQAMS.filter((m) => m.family === f).map((m) => <button type="button" class={cx('chip', m.id === x.m.id && 'on')} aria-pressed={m.id === x.m.id} onClick={() => set(m.id, tonicKey(m.home))}>{m.ar}</button>)}</div></div>)}
    <div class="btns stickb"><Btn kind="main" onClick={closeSheet}>تم</Btn>{x.own && <Btn kind="quiet" onClick={() => { set('', ''); closeSheet(); }}>اتبع مقطوعتي الحالية</Btn>}</div></div>;
}

/* ---------- the ten fields ---------- */
const Dots = ({ w }: { w: FieldWay }) => <span class="udots" aria-label={w.done + ' من ' + w.units.length}>{w.units.map((x) => <i class={x.state} />)}</span>;
export function Curriculum() {
  const W = ways.value, A = advice.value[0], all = W.reduce((s, w) => s + w.units.length, 0), done = W.reduce((s, w) => s + w.done, 0), none = profile.value.from === 'none';
  return <>{none && <div class="deckg"><Card cls="w4 lift"><h2>من أين تبدأ؟</h2><p>اعزف ورقة واحدة أمام الكاميرا، من السهل إلى الصعب. منها يعرف المدرب ما تتقنه، فلا تبدأ مما تجاوزته.</p><div class="btns tight"><Btn kind="main" icon="video" onClick={() => go('start')}>اختبار البداية</Btn></div></Card></div>}
    {A && <div class="deckg"><Card cls={cx('w4', !none && 'lift')}><div class="cols"><span class="fix starb"><Icon n={fieldOf(A.field).n} s={25} /></span><span><h2>{A.unit.ar}</h2><span class="sub">{none ? 'أول وحدة في المنهج' : 'وحدتك التالية'}، {fieldOf(A.field).ar}</span></span></div>{!none && <p>{A.why}</p>}<div class="btns tight"><Btn kind={none ? 'plain' : 'main'} icon="play" onClick={() => openUnit(A.unit)}>ابدأ الوحدة</Btn></div></Card></div>}
    <Sec title="مجالات المنهج" side={<span class="small dimt num">{done} من {all}</span>}><div>{W.map((w) => { const f = fieldOf(w.id); return <Row lead={<span class="starb s"><Icon n={f.n} s={22} /></span>} title={f.ar} sub={<>{w.next ? w.next.ar : 'أتممت وحداته'}<Dots w={w} /></>} onClick={() => go('field/' + w.id)} end={<Icon n="fwd" s={18} />} />; })}</div></Sec></>;
}
const SAY: Record<string, [string, string]> = { done: ['أُتقنت', 'ok'], open: ['بدأتها', 'mid'], skip: ['يمكنك تجاوزها', ''], new: ['', ''] };
/** What one unit is for, how hard it is, when it is passed and how far it has come. */
function UnitRow({ u, state, now }: { u: Unit; state: string; now: boolean }) {
  const d = useMemo(() => (u.quiz ? null : writeUnit(u)), [u.id, exAt.value, courses.value, drills.value]), R = u.quiz ? quiz.value.filter((r) => r.unit === u.id) : [], best = R.length ? Math.max(...R.map((r) => r.right)) : 0, fine = R.filter((r) => r.v != null).map((r) => r.v!), last = d?.tries[d.tries.length - 1], [say, tone] = SAY[state] || SAY.new, no = !u.quiz && !d;
  const how = u.quiz ? (R.length ? (u.quiz === 'tune' ? 'أقرب ما بلغته: ' + cents(Math.min(...fine)) : 'أفضل جولة: ' + best + ' من ' + R[R.length - 1].n) : '') : last ? 'آخر فيديو على سرعة ' + last.bpm + ': ' + (last.pass ? 'نجح' : last.value + ', والمطلوب ' + d!.goal.min) : '';
  return <Card cls={cx('ucard', now && 'lift', state)}><div class="cols"><span class={cx('fix chk', state === 'done' && 'on')}>{state === 'done' ? <Icon n="check" s={17} w={2.4} /> : u.lvl}</span><span><h2>{u.ar}</h2><span class="sub">{LVL_AR[u.lvl]}</span></span>{say && <span class={cx('fix tag', tone)}>{say}</span>}</div><p>{u.aim}.</p><p class="small dimt">{no ? cannot(u) : 'المعيار: ' + (u.quiz ? ROUNDS[u.quiz].ar : masteryOf(d!)) + '.'}</p>{how && <p class="small">{how.replace(', ', '، ')}.</p>}{d && state === 'open' && <Bar v={Math.max(0.04, (d.bpm - d.start) / Math.max(1, d.target - d.start))} label="السرعة التي ثبتت" />}<div class="btns tight"><Btn small kind={now ? 'main' : 'plain'} icon={u.quiz ? 'ear' : 'play'} disabled={no} onClick={() => openUnit(u)}>{state === 'done' ? 'أعدها' : state === 'open' ? 'أكمل' : 'ابدأ'}</Btn></div></Card>;
}
export function FieldScreen() {
  const f = FIELDS.find((x) => x.id === route.value.id) || FIELDS[0], w = ways.value.find((x) => x.id === f.id)!;
  return <><Head title={f.ar} sub={w.done ? 'أتقنت ' + w.done + ' من ' + w.units.length : w.units.length + ' وحدات من السهل إلى الصعب'} to="drills" /><Sec><p class="lead">{f.aim}.</p><p class="small dimt" style={{ marginTop: '6px' }}>يُقاس فيها: {f.by}.</p>{f.inMaqam && <div style={{ marginTop: '12px' }}><InMaqam /></div>}</Sec><div class="deckg units">{w.units.map((x) => <UnitRow key={x.u.id} u={x.u} state={x.state} now={w.next?.id === x.u.id} />)}</div></>;
}

/* ---------- the first test ---------- */
export function StartTest() {
  const x = exAt.value, text = useMemo(() => startText({ courses: courses.value, a4: settings.value.a4, maqam: x.m, tonic: x.t }), [x, courses.value]), piece = useMemo(() => parse(text).piece, [text]), perf = useMemo(() => perform(piece, { mode: 'full', strict: true }), [piece]), tr = useRef<Transport | null>(null), [busy, setBusy] = useState<{ say: string; p: number } | null>(null), [err, setErr] = useState(''), off = useRef<AbortController | null>(null), here = useRef(true), t = startFilm.value;
  if (!tr.current) tr.current = new Transport({ perf: null, bpm: START_BPM, rhythm: null, click: true, countIn: true, loop: false, oud: 1, rest: 0 }); const T = tr.current, on = T.playing.value;
  useEffect(() => { T.set({ perf, bpm: START_BPM, click: true, oud: 1 }); }, [perf]); useEffect(() => () => { here.current = false; T.stop(); }, []);
  const check = async (f: File) => {
    if (!f) return; if (!isFilm(f)) { setErr('هذا ملف صوتي. يُقيَّم الاختبار من الفيديو وحده.'); return; } T.stop(); setErr(''); setBusy({ say: 'فتح الفيديو', p: 0.02 }); job.value = null; const P: PieceRec = { id: 'start', title: 'اختبار البداية', text, ts: Date.now() }, stop = new AbortController(); off.current = stop;
    try { await analyse({ file: f, piece: P, bpm: START_BPM, plan: { mode: 'full', strict: true }, click: null, hands: settings.value.handCheck, drill: 'start', acc: 'auto' }, (say, p) => here.current && setBusy({ say, p }), { on: false, off: stop.signal }); if (here.current) window.scrollTo(0, 0); } catch (e: any) { if (!(e instanceof Stopped)) setErr(told(e, 'تعذّر التقييم. أعد المحاولة.')); } off.current = null; if (here.current) setBusy(null);
  };
  return <><Head title="اختبار البداية" to="drills" />{t && !busy && <StartResult />}
    <Sec title={t ? 'أعد الاختبار' : undefined}>{!t && <p class="lead">ورقة واحدة من السهل إلى الصعب، تعزفها مرة أمام الكاميرا. منها يعرف المدرب من أين تبدأ في كل مجال.</p>}<ol class="parts">{START.map((s, i) => <li><span class="chk">{i + 1}</span>{s.ar}</li>)}</ol></Sec>
    <div class="paper"><ScoreView piece={piece} perf={perf} sp={8} numbers={false} running={on} follow={false} cursor={() => curAt(perf, T.now(), T.waiting)} /></div>
    <div class="ctl"><span><b class="num">سرعة {START_BPM}</b><span class="sub">{exName(x)}</span></span><button type="button" class="go s" aria-label={on ? 'إيقاف' : 'اسمع الورقة'} disabled={!!busy} onClick={() => (on ? T.stop() : T.play(0))}><Icon n={on ? 'stop' : 'play'} s={29} fill /></button><span class="fix"><Tap n="maqam" label="غيّر المقام" onClick={() => openSheet('مقام التمارين', () => <ChooseMaqam />)} /></span></div>
    <Sec title="صوّر عزفك"><Card><p>اعزف حتى آخر ما تستطيع، ثم توقف. ما بعد توقفك لا يُحسب عليك.</p>{err && <Note kind="bad">{err}</Note>}{busy ? <div class="stack"><p class="lead" role="status">{busy.say}</p><Bar v={busy.p} label="تقدم التقييم" /><Btn small kind="quiet" icon="close" onClick={() => off.current?.abort()}>ألغِ</Btn></div> : <div class="btns"><Pick kind={t ? 'plain' : 'main'} icon="camera" accept="video/*" capture="user" onFiles={(f) => check(f[0])}>صوّره الآن</Pick><Pick icon="video" accept="video/*,.mov,.mp4,.m4v,.webm" onFiles={(f) => check(f[0])}>اختر فيديو</Pick></div>}</Card>{!t && real.value.length > 0 && <p class="small dimt" style={{ marginTop: '10px' }}>عندك تقييمات سابقة، والمدرب يعتمد عليها. هذا الاختبار اختياري.</p>}</Sec></>;
}
/** What the first test showed: part by part, side by side, and where to begin. */
function StartResult() {
  const t = startFilm.value!, P = startParts(t), L = startLevel(P), p = profile.value, A = advice.value[0], same = settings.value.level === L.id, old = p.from === 'films';
  return <><Sec title="نتيجتك" side={<span class="small dimt">{when(t.ts)}</span>}><div>{P.map((x) => <Row lead={<span class={cx('chk', x.ok && 'on')}>{x.ok ? <Icon n="check" s={17} w={2.4} /> : x.on ? '' : <Icon n="minus" s={16} />}</span>} title={x.ar} sub={x.n ? x.good + ' من ' + x.n + ' كما ينبغي' + (x.on ? '' : '، ولم تكمله') : 'لم تصل إليه'} />)}</div></Sec>
    {!old && <div class="deckg"><Card cls="w3" title="الجانب التقني" side={p.tech.v != null ? <b class="num">{p.tech.v}، {wordOf(p.tech.v)}</b> : undefined}><Skills rows={p.skills.filter((s) => s.side === 'tech').map((s) => ({ ar: s.ar, v: s.v }))} /></Card><Card cls="w3" title="الجانب الموسيقي" side={p.music.v != null ? <b class="num">{p.music.v}، {wordOf(p.music.v)}</b> : undefined}><Skills rows={p.skills.filter((s) => s.side === 'music').map((s) => ({ ar: s.ar, v: s.v }))} /></Card></div>}
    <Sec title="من أين تبدأ"><Card cls="lift"><p><b>{L.ar}</b>. {L.why}</p>{!same && !old && <div class="btns tight"><Btn small onClick={() => { setSettings({ level: L.id }); toast('تبدأ من مستوى ' + L.ar); }}>اعتمد هذا المستوى</Btn></div>}{A && <><p>{A.why}</p><div class="btns tight"><Btn kind="main" icon="play" onClick={() => openUnit(A.unit)}>{A.unit.ar}</Btn><Btn kind="quiet" onClick={() => go('coach')}>صفحة المدرب</Btn></div></>}</Card></Sec></>;
}
void Empty; void Seg; export type { FieldId };
