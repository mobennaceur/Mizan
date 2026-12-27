/* Filming a take inside the app: the sheet in front of the player, the camera in a corner, and the green line that follows what is played. */
import { told } from '../faults.ts';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Bar, Btn, Empty, Head, Icon, Note, Tap, Toggle, mmss, toast, useFrame, useLeaving } from '../ui/kit.tsx';
import { type Cur, PictureView, ScoreView } from '../ui/views.tsx';
import { pieceById, scoreOf, setSettings, settings, sources } from '../store.ts';
import { type PageMap, leavesOf } from '../intake.ts';
import { Mic } from '../audio/mic.ts';
import { Live } from '../audio/live.ts';
import { Transport } from '../audio/transport.ts';
import { practiceOf } from './practice.tsx';
import { kitFor } from './rhythms.tsx';
import { form } from './studio.tsx';
import { awake } from './player.tsx';
import { back, go, route } from '../nav.ts';
import { type PlanOpt, performance as perform } from '../../engine/score.ts';
import { notesBy } from '../ui/size.ts';

export function Record() {
  const id = route.value.id, q = route.value.q, rec = pieceById(id), piece = scoreOf(rec), st = settings.value, src = sources.value.find((s) => s.id === rec?.src), maps: PageMap[] = Array.isArray(rec?.map) ? rec!.map : [], bpm = +q.bpm || piece?.bpm || 90, plan: PlanOpt = q.part === 'range' ? { mode: 'range', from: Math.min(+q.a, +q.b) || 1, to: Math.max(+q.a, +q.b) || 1, times: 1 } : { mode: q.part === 'once' ? 'once' : 'full' }, perf = useMemo(() => (piece ? perform(piece, plan) : null), [piece, q.part, q.a, q.b]);
  const [cam, setCam] = useState<'user' | 'environment'>('user'), [state, setState] = useState<'off' | 'ready' | 'count' | 'on' | 'busy'>('off'), [left, setLeft] = useState(3), [err, setErr] = useState(''), [sec, setSec] = useState(0), [lev, setLev] = useState(-60), [guide, setGuide] = useState(false), [page, setPage] = useState(0), mic = useRef<Mic | null>(null), live = useRef<Live | null>(null), view = useRef<HTMLVideoElement>(null), t0 = useRef(0), tr = useRef<Transport | null>(null), off = useRef<() => void>(() => {}), dead = useRef(false);
  const shut = () => { tr.current?.stop(); mic.current?.close(); mic.current = null; live.current = null; off.current(); };
  const open = async (c = cam) => { setErr(''); shut(); const m = new Mic(); try { await m.open(16384, c); if (dead.current) { m.close(); return; } mic.current = m; setCam(c); setState('ready'); const v = view.current; if (v) { v.srcObject = m.stream; v.play().catch(() => {}); } } catch (e: any) { m.close(); setState('off'); setErr(told(e)); } };
  useEffect(() => { open(); return () => { dead.current = true; shut(); }; }, []);
  const start = async () => { if (!mic.current || !perf || !rec) return; off.current = await awake(); setState('count'); for (let i = 3; i > 0; i--) { setLeft(i); await new Promise((r) => setTimeout(r, 900)); if (dead.current || !mic.current) return; } try { mic.current.startRec(); } catch (e: any) { setErr(told(e)); setState('ready'); return; } t0.current = Date.now(); setSec(0); live.current = await Live.open(perf, { bpm, a4: st.a4, mic: mic.current }); setState('on'); if (guide) { const a = practiceOf(rec), T = (tr.current = new Transport({ perf, bpm, rhythm: a.drums ? a.rhythm : null, kit: kitFor(a.rhythm), dress: st.dress, click: !a.drums || a.click, countIn: true, loop: false, oud: 0 })); await T.play(0); } };
  const end = async () => { const m = mic.current; if (!m) return; setState('busy'); tr.current?.stop(); const f: any = await m.stopRec(); shut(); if (f.size < 20000) { setErr('التسجيل فارغ. أعد المحاولة.'); setState('off'); return; } try { f.name = 'تسجيل ' + (rec?.title || '') + (/mp4/.test(f.type) ? '.mp4' : '.webm'); f.lastModified = Date.now(); } catch { /* fixed name */ } form.value = { ...form.value, pid: id, file: f }; back('studio'); };
  useLeaving(state !== 'off' && state !== 'busy', () => { if (state === 'on') { toast('غادرت ميزان، فتوقف التصوير. ما صُوّر قبل ذلك محفوظ هنا.', 6000); end(); } else if (state === 'count') { shut(); setState('off'); setErr('غادرت ميزان قبل أن يبدأ التصوير.'); } }, () => { if (state === 'ready' && !mic.current?.alive) open(); });
  const cursor = (): Cur | null => live.current?.cur() || null;
  useFrame((t) => { const m = mic.current; if (!m) return; const c = live.current?.step(); if (c) { const k = maps.findIndex((x) => c.mi >= x.from && c.mi <= x.to); if (k >= 0 && k !== page) setPage(k); } if (state === 'on') { const s = Math.floor((Date.now() - t0.current) / 1000); if (s !== sec) setSec(s); } if (Math.floor(t / 100) % 2 === 0) setLev(Math.round(m.level())); }, state === 'ready' || state === 'on');
  if (!rec || !piece || !perf) return <><Head title="تصوير العزف" to="studio" /><Empty title="اختر مقطوعة أولاً" act={<Btn onClick={() => go('studio', { replace: true })}>التقييم</Btn>} /></>;
  const pic = st.show === 'photo' && src && maps[page]?.map.ok, weak = lev < -52 && sec > 3;
  return <><Head title={rec.title} sub={'سرعة ' + bpm} to="studio">{state === 'ready' && <Tap n="swap" label="بدّل الكاميرا" onClick={() => open(cam === 'user' ? 'environment' : 'user')} />}</Head>
    {err && <div style={{ padding: '0 var(--pad) 12px' }}><Note kind="bad">{err}</Note><div class="btns tight" style={{ marginTop: '10px' }}><Btn small icon="refresh" onClick={() => open()}>حاول من جديد</Btn></div></div>}
    <div class="camrow"><video ref={view} class={'cam' + (cam === 'user' ? ' flip' : '')} muted playsInline autoPlay /><div class="stack" style={{ gap: '8px' }}>{state === 'ready' ? <><p><b>ضع الهاتف أمام العود.</b> الزند ويد الريشة داخل الإطار، والضوء عليهما.</p><Toggle on={guide} label="مرافقة في السماعة" sub="حتى لا يسمعها التسجيل مع العود" onChange={setGuide} /></> : state === 'count' ? <b class="num" style={{ fontSize: 'var(--t8)', lineHeight: 1.1 }}>{left}</b> : state === 'on' ? <><span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}><span class="rec" /><b class="num" style={{ fontSize: 'var(--t6)' }}>{mmss(sec)}</b></span><p class="small dimt">{weak ? 'الصوت خافت جداً. قرّب الهاتف من العود.' : live.current && live.current.bar >= 0 ? 'المازورة ' + (perf.order[live.current.bar] + 1) : 'اعزف، والخط يتبعك'}</p></> : state === 'busy' ? <p class="dimt">يُحفظ الفيديو…</p> : <p class="dimt">تُفتح الكاميرا…</p>}{(state === 'ready' || state === 'on') && <Bar v={(lev + 65) / 55} label="مستوى الصوت" />}</div></div>
    {pic ? <PictureView page={leavesOf(src!.pages, maps)[page].page} map={maps[page].map} perf={perf} piece={piece} free cursor={cursor} running={state === 'on'} /> : <div class="paper"><ScoreView piece={piece} perf={perf} sp={st.staff} onSize={(k) => setSettings({ staff: notesBy(st.staff, k) })} cursor={cursor} running={state === 'on'} /></div>}<div style={{ height: '130px' }} />
    <div class="deck"><div class="btns">{state === 'on' ? <Btn kind="main" icon="stop" onClick={end}>أنهِ التسجيل</Btn> : <Btn kind="main" icon="camera" disabled={state !== 'ready'} busy={state === 'busy' || state === 'count'} onClick={start}>ابدأ التسجيل</Btn>}</div></div></>;
}
void Icon;
