/* A recording examined without a score: choose one or record it here, then read its maqam beside its sound. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Bar, Btn, Card, Empty, Head, Icon, NoFilm, Note, Pick, Row, Sec, Tap, Toggle, ask, menu, mmss, openSheet, closeSheet, quote, toast, useFilm, useFrame, useLeaving, when } from '../ui/kit.tsx';
import { ModeView, Sure } from '../ui/mode.tsx';
import { type HearRec, hearById, hears, removeHear, saveHear, videoBlob } from '../store.ts';
import { hearIt, hearing, verdictOf } from '../hear.ts';
import { Mic } from '../audio/mic.ts';
import { awake } from './player.tsx';
import { go, route } from '../nav.ts';
import { clock } from '../../engine/verdict.ts';

const SOUNDS = 'audio/*,video/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,.caf,.mov,.mp4,.m4v,.webm';
export async function examine(f: Blob & { name?: string }, o: Parameters<typeof hearIt>[1] = {}) { if (hearing.value && !hearing.value.err) { toast('ينتهي الفحص الجاري أولاً'); return; } const at = route.value.name, r = await hearIt(f, o); if (!r) return; if (route.value.name === at) go('hear/' + r.id); else toast('اكتمل فحص ' + quote(r.title), 6000, { ar: 'افتحه', go: () => go('hear/' + r.id) }); }
export const Hear = () => (route.value.id ? <One key={route.value.id} id={route.value.id} /> : <Start />);

function Start() {
  const J = hearing.value, L = hears.value;
  return <><Head title="تحليل تسجيل" sub="بلا نوتة: من أي مقام هو، وكيف سار" to="studio" />
    {J && !J.err ? <Sec><Card cls="lift"><h2 style={{ fontSize: 'var(--t5)' }}>{J.title}</h2><p class="lead" role="status">{J.stage}</p><Bar v={J.p} label="تقدم الفحص" /><p class="small dimt">يمكنك التنقل بين الأقسام أثناء الفحص.</p></Card></Sec>
      : <Sec>{J?.err && <div style={{ marginBottom: '12px' }}><Note kind="bad" box>{J.err}</Note><div class="btns tight" style={{ marginTop: '8px' }}><Btn small onClick={() => { hearing.value = null; }}>أغلق التنبيه</Btn></div></div>}
        <div class="btns"><Pick kind="main" icon="up" accept={SOUNDS} onFiles={(f) => examine(f[0])}>اختر تسجيلاً أو فيديو</Pick><Btn icon="studio" onClick={() => openSheet('سجّل عزفك', () => <Recorder />)}>سجّل الآن</Btn></div>
        <p class="small dimt" style={{ marginTop: '12px' }}>أوضح النتائج من عود وحده، من أول اللحن إلى قفلته. الأغاني بفرقة تُفحص أيضاً بثقة أقل. لا يُرفع شيء من جهازك.</p></Sec>}
    {L.length > 0 ? <Sec title="ما فُحص من قبل"><div>{L.map((h) => <Row lead={<Icon n={h.film ? 'video' : 'studio'} />} title={h.title} sub={<>{h.sm.ar} على {h.sm.on}، {mmss(h.dur)}، {when(h.ts)}</>} onClick={() => go('hear/' + h.id)} end={<Sure v={h.sm.level} />} />)}</div></Sec>
      : <Sec title="ماذا تجد في النتيجة؟"><ul class="plus good">{['القرار والجنس الأصل والمقام، ودرجة الثقة في كل منها', 'موضع كل درجة بالسنت كما عُزفت فعلاً', 'مسار الأجناس والتحويلات بتوقيتها، وتسمعها من التسجيل نفسه', 'الاحتمالات الأخرى وما يفرّق بينها، ومواضع الشك'].map((x) => <li><Icon n="check" s={18} /><span>{x}</span></li>)}</ul></Sec>}</>;
}

/** Records with the microphone alone, and hands the sound over. */
function Recorder() {
  const [st, setSt] = useState<'off' | 'on' | 'busy'>('off'), [err, setErr] = useState(''), [sec, setSec] = useState(0), [lev, setLev] = useState(-70), mic = useRef<Mic | null>(null), t0 = useRef(0), free = useRef<() => void>(() => {}), gone = useRef(false);
  const shut = () => { mic.current?.close(); mic.current = null; free.current(); }; useEffect(() => () => { gone.current = true; shut(); }, []);
  const start = async () => { setErr(''); const m = new Mic(); try { await m.open(4096); if (gone.current) { m.close(); return; } m.startRec(); mic.current = m; free.current = await awake(); t0.current = Date.now(); setSec(0); setSt('on'); } catch (e: any) { m.close(); setErr(e.message); } };
  const end = async () => { const m = mic.current; if (!m) return; setSt('busy'); const f: any = await m.stopRec(); shut(); if (f.size < 6000) { setErr('التسجيل فارغ. أعد المحاولة.'); setSt('off'); return; } const d = new Date(), name = 'تسجيل ' + d.getDate() + '-' + (d.getMonth() + 1) + ' ' + String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0'); try { f.name = name + (/mp4/.test(f.type) ? '.m4a' : '.webm'); f.lastModified = Date.now(); } catch { /* fixed name */ } closeSheet(); examine(f, { title: name }); };
  useLeaving(st === 'on', () => { toast('غادرت ميزان، فتوقف التسجيل ويُفحص ما سُجّل.', 5000); end(); });
  useFrame(() => { if (!mic.current) return; const s = Math.floor((Date.now() - t0.current) / 1000); if (s !== sec) setSec(s); const l = Math.round(mic.current.level()); if (Math.abs(l - lev) > 1) setLev(l); }, st === 'on');
  return <div class="stack">{err && <Note kind="bad">{err}</Note>}<p class="dimt">ضع الهاتف على بعد متر تقريباً أمام صدر العود. اعزف اللحن من أوله، واقفله على قراره.</p>{st === 'on' && <><div class="cols"><span class="rec" /><b class="num" style={{ fontSize: 'var(--t7)' }}>{mmss(sec)}</b></div><Bar v={(lev + 70) / 60} label="مستوى الصوت" />{sec > 3 && lev < -58 && <Note kind="warn">الصوت خافت. قرّب الهاتف.</Note>}</>}{st === 'on' ? <Btn kind="main" wide icon="stop" onClick={end}>أنهِ وافحص</Btn> : <Btn kind="main" wide icon="studio" busy={st === 'busy'} onClick={start}>ابدأ التسجيل</Btn>}</div>;
}

function One({ id }: { id: string }) {
  const h = hearById(id), [blob, setBlob] = useState<Blob | null | undefined>(undefined), el = useRef<HTMLVideoElement>(null), { url, bad, again } = useFilm(el, blob), [now, setNow] = useState<number | null>(null), until = useRef(0), [own, setOwn] = useState<HearRec['own']>(h?.own || null), v = useMemo(() => (h ? verdictOf(h, own) : null), [h?.T, JSON.stringify(own)]);
  useEffect(() => { let ok = true; videoBlob(h?.vid).then((b) => ok && setBlob(b)); return () => { ok = false; }; }, [h?.vid]);
  useFrame(() => { const e = el.current; if (!e || e.paused) return; if (until.current && e.currentTime > until.current) { e.pause(); until.current = 0; } if (now == null || Math.abs(e.currentTime - now) > 0.12) setNow(e.currentTime); }, !!url);
  if (!h) return <><Head title="تحليل تسجيل" to="hear" /><Empty title="هذا الفحص غير موجود" act={<Btn onClick={() => go('hear', { replace: true })}>كل التسجيلات</Btn>} /></>;
  if (!v) return <><Head title={h.title} to="hear" /><Empty title="لم يُسمع لحن واضح في هذا التسجيل" /></>;
  const play = (a: number, b: number) => { const e = el.current; if (!e) { toast('التسجيل نفسه غير محفوظ على هذا الجهاز'); return; } const x = h.T[a], y = h.T[b]; until.current = Math.max(x[0] + 1.2, y[0] + y[1] + 0.25); e.currentTime = Math.max(0, x[0] - 0.12); e.play().catch(() => {}); setNow(x[0]); }, at = (a: number, b: number) => { const x = clock(h.T[a][0]), y = clock(h.T[b][0] + h.T[b][1]); return x === y ? x : 'من ' + x + ' إلى ' + y; };
  const keep = async (o: HearRec['own']) => { const w = verdictOf(h, o); await saveHear({ ...h, own: o, sm: w ? { ar: w.ar, on: w.on, p: Math.round(100 * w.p) / 100, level: w.ok ? w.level : 'open' } : h.sm }); };
  const fix = (o: { tau?: number; id?: string } | null) => { if (o && o.tau == null && !o.id) o = null; setOwn(o); if (!o && h.own) keep(null); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  return <><Head title={h.title} sub={mmss(h.dur) + '، ' + when(h.ts)} to="hear"><Tap n="more" label="خيارات" onClick={() => menu(h.title, [{ icon: 'edit', ar: 'غيّر الاسم', go: () => openSheet('اسم التسجيل', () => <Rename h={h} />) }, { icon: 'trash', ar: 'احذف الفحص', bad: true, go: async () => { if (await ask('حذف الفحص', quote(h.title) + '. يُحذف معه التسجيل إن لم يكن في تقييم آخر.', 'احذف', true)) { await removeHear(h.id); go('hear', { replace: true }); } } }])} /></Head>
    {h.vid && blob !== null && <div class="rfilm">{bad ? <NoFilm again={again} /> : url ? <video ref={el} class="film" src={url} controls playsInline style={h.film ? undefined : { height: '64px' }} onSeeked={() => { const e = el.current; if (e) setNow(e.currentTime); }} /> : <div class="film skel" style={{ height: h.film ? '180px' : '64px' }} />}</div>}
    <ModeView v={v} tones={h.T} at={at} play={url ? play : undefined} now={now ?? undefined} dur={h.dur} fix={fix} mine={JSON.stringify(own || null) === JSON.stringify(h.own || null)} keep={async () => { const o = { id: own?.id ? v.id : undefined, tau: own?.tau }; await keep(o); setOwn(o); toast('حُفظ اختيارك مع هذا التسجيل'); }} /></>;
}
function Rename({ h }: { h: HearRec }) { const [t, setT] = useState(h.title); return <div class="stack"><input class="ta" type="text" aria-label="اسم التسجيل" value={t} onInput={(e) => setT(e.currentTarget.value)} /><Btn kind="main" wide onClick={() => { saveHear({ ...h, title: t.trim().slice(0, 80) || h.title }); closeSheet(); }}>احفظ</Btn></div>; }
void Toggle;
