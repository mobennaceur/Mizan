/* The first page: what to do today, where the player stands, and the short way to everything else. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { go } from '../nav.ts';
import { Bar, Btn, Card, Icon, Ring, Row, Tap, count, cx, minutes, toast, when } from '../ui/kit.tsx';
import { LineChart, Mini, Peek, scoreColor } from '../ui/views.tsx';
import type { Piece } from '../../engine/score.ts';
import { InstallCard, inBrowser } from '../ui/install.tsx';
import { counted, curPiece, goals, pieceById, pieces, scoreOf, sessions, settings, sources, takes, plan } from '../store.ts';
import { me } from '../data/accounts.ts';
import { factsOf } from '../look.ts';
import { unlock } from '../audio/core.ts';
import { Trio, planAr } from './practice.tsx';
import { again, archive, checkGoals, follow, freshPlan, levels, makePlan, proofs, shareOf } from '../plans.ts';
import { AIM_AR, type DayPlan } from '../../engine/plan.ts';
import { GOAL_AR, ratio, reached } from '../../engine/goals.ts';
import { practice, standing, totalOf } from '../../engine/progress.ts';
import { maqamInfo } from '../../engine/maqam.ts';

const STAY = 'mizan.inbrowser', stays = () => { try { return !!localStorage.getItem(STAY); } catch { return false; } };
/** The steps of a day. A step is done when the archive shows it, so the mark is not a button. */
export function Steps({ p, max = 9 }: { p: DayPlan; max?: number }) { const R = proofs(p), first = R.findIndex((r) => !r.done), from = first > 1 && p.steps.length > max ? Math.min(first - 1, p.steps.length - max) : 0; return <div class="steps">{p.steps.map((s, i) => (i < from || i >= from + max ? null : <Row cls={cx(R[i].done && 'done', i === first && 'now')} lead={<span class={cx('chk', R[i].done && 'on')} aria-label={R[i].done ? 'أُنجزت' : s.min + ' دقائق'}>{R[i].done ? <Icon n="check" s={17} w={2.4} /> : s.min + "'"}</span>} title={s.title} sub={R[i].done && !R[i].say ? 'أُنجزت' : R[i].say || s.why} onClick={() => follow(s.go)} end={<Icon n="fwd" s={18} />} />))}</div>; }

export function Home() {
  const [ask, setAsk] = useState(() => inBrowser() && !stays()), stay = () => { try { localStorage.setItem(STAY, '1'); } catch { /* only for this time */ } setAsk(false); };
  useEffect(() => { freshPlan(); const g = checkGoals()[0]; if (g) toast('بلغت هدفك: ' + g.title, 6000, { ar: 'أهدافك', go: () => go('plan') }); }, []);
  const u = me.value, h = new Date().getHours(), name = u?.name || settings.value.name, p = pieceById(curPiece.value) || pieces.value[0] || null, T = plan.value, real = counted.value.filter((t) => !t.drill), last = real[0] || null, R0 = T ? proofs(T) : [], left = T ? T.steps.filter((_, i) => !R0[i]?.done).length : 0, said = !p && !last ? 'مدرّب العود' : T && T.aim !== 'rest' ? (left ? 'بقي من برنامج اليوم ' + count(left, 'خطوة واحدة', 'خطوتان', 'خطوات', 'خطوة') : 'أنهيت برنامج اليوم') : 'مدرّب العود';
  return <><header class="head root hero"><div class="ttl"><h1>{(h >= 4 && h < 12 ? 'صباح الخير' : 'مساء الخير') + (name ? '، ' + name.split(' ')[0] : '')}</h1><p class="hi">{said}</p></div><div class="acts"><Tap n="gear" label="الإعدادات" onClick={() => go('settings')} />{u && <button type="button" class="ava" aria-label="حسابك" onClick={() => go('account')}>{[...u.name][0]}</button>}</div></header>
    <nav class="quick tools" aria-label="الأدوات">{([['tuner', 'fork', 'الموالف'], ['metro', 'metro', 'المترونوم'], ['rhythms', 'drum', 'الإيقاعات'], ['hear', 'studio', 'تحليل تسجيل'], ['oud', 'oud', 'فحص العود'], ['progress', 'chart', 'التطور']] as const).map(([to, n, ar]) => <button type="button" onClick={() => go(to)}><span class="starb"><Icon n={n} s={25} /></span>{ar}</button>)}</nav>
    <div class="deckg">{ask && !p && <Card cls="lift"><InstallCard onSkip={stay} /></Card>}{!p && !last ? <Begin /> : <><Today p={T} />{p && <Now id={p.id} />}</>}</div>
    <div class="deckg">{last && <Level />}<Goals />{again.value.length > 0 && <Card title="يتكرر في عزفك" cls="w3"><div>{again.value.slice(0, 3).map((r) => <Row title={r.ar} sub={(r.pieces.length > 1 ? 'في ' + count(r.pieces.length, 'مقطوعة', 'مقطوعتين', 'مقطوعات', 'مقطوعة') : 'في ' + count(r.n, 'تقييم', 'تقييمين', 'تقييمات', 'تقييماً')) + '. ' + r.tip} onClick={() => go('coach')} end={<Icon n="fwd" s={18} />} />)}</div></Card>}{levels.value.length > 0 && <Card title="إتقانك للمقامات" cls="w3" side={<Btn small kind="quiet" onClick={() => go('maqamat')}>كلها</Btn>}><div>{levels.value.slice(0, 4).map((l) => <button type="button" class="skill" style={{ width: '100%', textAlign: 'start' }} onClick={() => go('maqam/' + l.id)}><span>{maqamInfo(l.id)?.ar}</span><span class="t"><i style={{ width: l.score + '%', background: scoreColor(l.score) }} /></span><b>{l.score}</b></button>)}</div></Card>}</div></>;
}
function Today({ p }: { p: DayPlan | null }) {
  if (!p) return null; const v = shareOf(p), R = proofs(p), nx = p.steps.findIndex((_, i) => !R[i].done), rest = p.aim === 'rest' && v === 0, done = nx < 0;
  if (rest) return <Card title="اليوم راحة" cls="w4" side={<Btn small kind="quiet" onClick={() => go('plan')}>الخطة</Btn>}><p class="dimt">لا تدريب في خطتك اليوم. إن أردت العزف فعندك برنامج خفيف من {p.min} دقيقة.</p><div class="btns tight"><Btn icon="play" onClick={() => makePlan({ aim: 'light' })}>أعطني البرنامج الخفيف</Btn></div></Card>;
  return <Card cls="w4 lift"><div class="cols"><span class="fix"><Ring v={v} ok={done} label={'أُنجز ' + Math.round(v * 100) + '% من برنامج اليوم'}>{done ? <Icon n="check" s={26} w={2.4} /> : <b class="num">{Math.round(v * 100)}%</b>}</Ring></span><span><h2>{done ? 'أنهيت برنامج اليوم' : 'برنامج اليوم: ' + AIM_AR[p.aim || 'repair'].ar}</h2><span class="sub">{done ? 'تدرّبت ' + minutes(practice(sessions.value).week.slice(-1)[0]?.sec || 0) + ' اليوم' : p.min + ' دقيقة. ' + (p.note || AIM_AR[p.aim || 'repair'].say)}</span></span></div><div class="btns">{!done && <Btn kind="main" icon="play" onClick={() => follow(p.steps[nx].go)}>{R.some((r) => r.p > 0) ? 'أكمل' : 'ابدأ'}</Btn>}<Btn onClick={() => go('plan')}>خطة الأسبوع</Btn></div><Steps p={p} max={4} /></Card>;
}
function Now({ id }: { id: string }) {
  const p = pieceById(id)!, f = factsOf(p), src = sources.value.find((s) => s.id === p.src), T = counted.value.filter((t) => t.pid === id && !t.drill), best = T.length ? Math.max(...T.map((t) => totalOf(t))) : null, score = scoreOf(p);
  return <Card title="مقطوعتك الحالية" cls="w2" side={pieces.value.length > 1 ? <Btn small kind="quiet" onClick={() => go('pieces')}>غيّرها</Btn> : undefined}><button type="button" class="rowb" onClick={() => go('card/' + id)}><Cover src={src} piece={score} /><span class="mid"><b>{p.title}</b><span class="sub">{[f.maqam?.ar, best != null ? 'أفضل نتيجة ' + best : 'لم تُقيَّم بعد'].filter(Boolean).join('، ')}</span></span></button>{score && score.measures.length > 0 && <><Peek piece={score} /><Trio id={id} /><p class="small dimt">{planAr(p)}</p></>}<div class="btns" style={{ marginTop: 'auto' }}>{score && score.measures.length > 0 && <Btn icon="play" onClick={() => { unlock(); go('piece/' + id + '?w=me&go=1'); }}>ابدأ التدريب</Btn>}<Btn icon="video" onClick={() => go('studio?pid=' + id)}>قيّم عزفي</Btn></div></Card>;
}
/** The first page of the sheet, small; a drawn sheet when the piece came from a file. */
export const Cover = ({ src, piece, w = 48, h = 60 }: { src?: { thumb: string } | null; piece?: Piece | null; w?: number; h?: number }) => (src?.thumb ? <img class="cov" src={src.thumb} alt="" width={w} height={h} style={{ objectFit: 'cover', objectPosition: 'top', background: 'var(--page)', borderRadius: '6px', flex: 'none' }} /> : piece?.measures.length ? <Mini piece={piece} w={w} h={h} /> : <span style={{ width: w + 'px', height: h + 'px', flex: 'none', display: 'grid', placeItems: 'center', background: 'var(--well)', color: 'var(--gold)', borderRadius: '6px' }}><Icon n="note" s={Math.min(30, w * 0.52)} /></span>);
function Level() {
  const T = counted.value.filter((t) => !t.drill), last = T[0], mine = T.filter((t) => t.pid === last.pid).slice(0, 12).reverse(), st = useMemo(() => standing(T.filter((t) => t.pid === last.pid), last.id), [counted.value]);
  return <Card title="آخر تقييم" cls="w3" side={<Btn small kind="quiet" onClick={() => go('take/' + last.id)}>التقرير</Btn>}><div class="cols"><span class="fix stat"><b style={{ color: scoreColor(totalOf(last)), fontSize: 'var(--t7)' }}>{totalOf(last)}</b></span><span><b>{last.title}</b><span class="sub">{when(last.ts)}، سرعة {Math.round(last.bpm)}{st?.vsPrev != null && mine.length > 1 ? (st.vsPrev > 0 ? '. أعلى من سابقه بـ ' + st.vsPrev : st.vsPrev < 0 ? '. أدنى من سابقه بـ ' + -st.vsPrev : '. مثل سابقه') : ''}</span></span></div>{mine.length > 1 && <LineChart pts={mine.map((t) => ({ x: t.ts, y: totalOf(t), id: t.id }))} lo={0} hi={100} height={132} onPick={(q) => go('take/' + q.id)} />}</Card>;
}
function Goals() {
  const a = archive(), now = Date.now(), G = goals.value.filter((g) => !g.doneAt && g.until > now).slice(0, 3);
  return <Card title="أهدافك" cls="w3" side={<Btn small kind="quiet" onClick={() => go('plan?goals=1')}>{G.length ? 'كلها' : 'أضف هدفاً'}</Btn>}>{G.length ? G.map((g) => <div><div class="cols"><span class="small">{g.title}</span><span class="fix small num dimt">{reached(g, a)} / {g.want}</span></div><Bar v={ratio(g, a)} label={g.title} /></div>) : <p class="dimt small">{Object.values(GOAL_AR).slice(0, 4).map((x) => x.ar).join('، ')}: اختر ما يُقاس لك من سجلك وتقييماتك.</p>}</Card>;
}
/** Nothing here yet: the three things to do first, each one ticked by the archive itself. */
function Begin() {
  const S = [{ on: sessions.value.some((s) => s.kind === 'tuner'), n: 'fork', ar: 'وازن العود', sub: 'دقيقة واحدة مع الموالف', go: () => go('tuner') }, { on: pieces.value.length > 0, n: 'note', ar: 'أضف أول مقطوعة', sub: 'صورة نوتة، أو PDF، أو ملف موسيقي', go: () => go('pieces?add=1') }, { on: takes.value.length > 0, n: 'video', ar: 'سجّل أول تقييم', sub: 'فيديو لعزفك مع نوتة المقطوعة', go: () => go('studio') }], nx = S.findIndex((s) => !s.on);
  return <Card cls="lift"><h2 style={{ fontSize: 'var(--t5)' }}>ثلاث خطوات لتبدأ</h2><p class="dimt">بعدها يكتب لك ميزان خطة أسبوعك وتمارينك من عزفك أنت.</p><div class="steps">{S.map((s, i) => <Row cls={cx(s.on && 'done', i === nx && 'now')} lead={<span class={cx('chk', s.on && 'on')}>{s.on ? <Icon n="check" s={17} w={2.4} /> : i + 1}</span>} title={s.ar} sub={s.sub} onClick={s.go} end={<Icon n="fwd" s={18} />} />)}</div><div class="btns tight"><Btn kind="main" icon={S[Math.max(0, nx)].n} onClick={S[Math.max(0, nx)].go}>{S[Math.max(0, nx)].ar}</Btn></div></Card>;
}
