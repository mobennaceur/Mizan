/* The level of the player and the criteria of a film, drawn. Nothing is worked out here: the numbers come from engine/criteria.ts and engine/levels.ts. */
import { useState } from 'preact/hooks';
import { Btn, Icon, Note, Row, count, cx, openSheet, useWidth, when } from './kit.tsx';
import { scoreColor } from './views.tsx';
import { climbNow, films, markNow, waiting } from '../level.ts';
import { counted } from '../store.ts';
import { type Crit, type CritId, type Grade, ruleOf } from '../../engine/criteria.ts';
import { type Climb, NEEDS, RANK_AR, filmsAr, hardAr, lossAr, outOf, ruleAr } from '../../engine/levels.ts';

/** The day without the hour: a date, or yesterday. */
export const dayOf = (ts: number) => { const w = when(ts).split(' '); return /^\d/.test(w[0]) ? w.slice(0, 2).join(' ') : w[0]; };
/** Five steps, lowest first in the reading direction. Filled: reached and shown by films. Outlined: what the player said of himself. The next step fills up with the films that already speak for it. */
export function Stairs({ c }: { c: Climb }) {
  const part = c.next ? Math.min(1, c.next.have.length / c.next.need.n) : 0; return <ol class="stairs" aria-label={'مستواك ' + RANK_AR[c.rank] + '، الدرجة ' + c.rank + ' من 5'}>{NEEDS.map((q) => { const on = q.r < c.rank || (q.r === c.rank && c.proven), said = q.r === c.rank && !c.proven, next = q.r === c.rank + 1; return <li class={cx(on && 'on', said && 'said', q.r === c.rank && 'now')} aria-current={q.r === c.rank ? 'step' : undefined}><i style={{ height: 22 + q.r * 13 + 'px' }}>{next && part > 0 && <u style={{ height: part * 100 + '%' }} />}</i><span>{q.ar}</span></li>; })}</ol>;
}
/** Where the level stands and what it rests on, in a sentence. */
export const levelSay = (c: Climb): string => (!c.n ? (c.declared > 1 ? 'كما اخترته أنت. يثبته الفيديو أو يغيّره.' : 'بداية السلم. يتحرك مع فيديوهاتك.') : c.rank === 1 ? 'محسوب من ' + (c.n === 1 ? 'فيديو واحد' : c.n === 2 ? 'فيديوين' : filmsAr(c.n)) + '.' : c.proven ? 'أثبتته ' + (c.by.length ? count(c.by.length, 'فيديو', 'فيديوان', 'فيديوهات', 'فيديو') + ' في أيام مختلفة.' : 'فيديوهاتك السابقة.') : 'كما اخترته أنت، ولم تثبته الفيديوهات بعد.');
/** What the next level still asks for. */
export function NextUp({ c }: { c: Climb }) {
  const n = c.next; if (!n) return <p class="small dimt">هذا أعلى السلم.</p>; const need = n.need; return <div class="nextup"><div class="cols"><span class="small">للوصول إلى «{need.ar}»</span><span class="fix evid" role="img" aria-label={n.have.length + ' من ' + need.n + ' فيديوهات'}>{Array.from({ length: need.n }, (_, i) => <i class={cx(i < n.have.length && 'on')} />)}</span></div>{n.miss.map((m) => <p class="small dimt">{m}</p>)}{!c.n && <p class="small dimt">{ruleAr(need)}</p>}{c.risk > 1 && <Note kind="warn">{count(c.risk, 'فيديو', 'فيديوان', 'فيديوهات', 'فيديو')} من آخر فيديوهاتك أدنى من مستواك بوضوح. {lossAr}</Note>}</div>;
}
export const openLevel = () => openSheet('كيف يُحسب المستوى؟', () => <Rules />);
/** The rules of the ladder, and which films counted. */
function Rules() {
  const c = climbNow.value, F = films.value, T = counted.value.filter((t) => !t.drill && !F.some((f) => f.id === t.id)).slice(0, 12);
  return <div class="stack"><p>المستوى لا يأتي من فيديو واحد. يُظهر كل فيديو مستوى بثلاثة أشياء: درجته الإجمالية، وصعوبة المقطوعة على السرعة التي عزفتها بها، وألا يكون فيه معيار أساسي ضعيف. ثم تجتمع الفيديوهات.</p><ol class="rules">{NEEDS.slice().reverse().map((q) => <li class={cx(q.r === c.rank && 'now')}><b>{q.ar}</b><span class="small">{ruleAr(q)}</span></li>)}</ol><p class="small dimt">لا يصعد فيديو واحد أكثر من درجة. {lossAr}</p><p class="small dimt">الفيديو نفسه إذا قُيّم أكثر من مرة يُحسب مرة واحدة. ما يسمعه الميكروفون أثناء التدريب لا يدخل هنا.</p>
    {F.length > 0 && <div><h3 class="h3">الفيديوهات المحتسبة</h3>{F.slice().reverse().slice(0, 20).map((f) => <Row title={f.title} sub={when(f.ts) + '، صعوبتها على هذه السرعة «' + hardAr(f.load) + '»'} lead={<b class="num" style={{ fontSize: 'var(--t5)', color: scoreColor(f.total) }}>{f.total}</b>} end={<span class="tag">{RANK_AR[f.shows]}</span>} />)}</div>}
    {T.length > 0 && <div><h3 class="h3">غير محتسبة</h3>{T.map((t) => <Row title={t.title} sub={when(t.ts) + '. ' + (markNow(t) ? outOf(t, markNow(t)) || 'أُعيد تقييم الفيديو نفسه.' : 'يُحسب الآن.')} />)}</div>}</div>;
}
/** The level after every film. The line is the level, the points are what each film showed by itself. */
export function LevelPath({ c, picked, onPick }: { c: Climb; picked?: string; onPick?: (id: string) => void }) {
  const [ref, w] = useWidth(), P = c.path.slice(-40), W = Math.max(240, w || 350), H = 178, L = 56, R = 14, T = 14, B = 24, X = (i: number) => (P.length < 2 ? (L + W - R) / 2 : L + (i / (P.length - 1)) * (W - L - R)), Y = (r: number) => T + ((5 - r) / 4) * (H - T - B); if (!P.length) return null; const d = P.map((p, i) => (i ? 'H' + X(i).toFixed(1) + 'V' + Y(p.rank).toFixed(1) : 'M' + X(0).toFixed(1) + ' ' + Y(p.rank).toFixed(1))).join('');
  return <div ref={ref}><svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={'مستواك عبر ' + filmsAr(P.length) + '، وهو الآن ' + RANK_AR[c.rank]} onClick={(e) => { if (!onPick) return; const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W; onPick(P[P.reduce((a, _, i) => (Math.abs(X(i) - x) < Math.abs(X(a) - x) ? i : a), 0)].id); }}>
    {NEEDS.map((q) => <><line x1={L} x2={W - R} y1={Y(q.r)} y2={Y(q.r)} stroke="var(--line)" /><text x={L - 8} y={Y(q.r) + 4} text-anchor="start" style={{ direction: 'rtl' }}>{q.ar}</text></>)}<path d={d} fill="none" stroke="var(--mark)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />{P.map((p, i) => <circle cx={X(i)} cy={Y(p.shows)} r={p.id === picked ? 6 : 4} fill={p.id === picked ? 'var(--text)' : p.shows >= p.rank ? 'var(--mark)' : 'var(--face2)'} stroke={p.id === picked ? 'var(--face2)' : 'var(--mark)'} stroke-width="2" />)}
    {P.length > 1 && <><text x={L} y={H - 5}>{dayOf(P[0].ts)}</text><text x={W - R} y={H - 5} text-anchor="end">{dayOf(P[P.length - 1].ts)}</text></>}</svg></div>;
}
export const Catching = () => (waiting.value ? <p class="small dimt" role="status">تُحسب تقييماتك السابقة بالمعايير الجديدة. بقي {waiting.value}.</p> : null);

const FROM: Record<Crit['from'], [string, string]> = { sound: ['ear', 'من صوت الفيديو'], film: ['video', 'من صورة الفيديو'], both: ['video', 'من الصوت والصورة'] };
/** The criteria that were measured, each with its value, its weight, and on a touch what it rests on. */
export function Criteria({ g, was, open: first, drill }: { g: Grade; /** the values of the take before */ was?: Partial<Record<CritId, number | null>> | null; open?: CritId; /** opens the exercise of a criterion, where there is one */ drill?: (id: CritId) => (() => void) | null }) {
  const [at, setAt] = useState<CritId | ''>(first || ''); return <div class="crits">{g.items.filter((c) => c.v != null).map((c) => { const on = at === c.id, w = was?.[c.id], r = ruleOf(c.id), d = w == null ? 0 : c.v! - w, ex = drill?.(c.id); return <div class="crit"><button type="button" class="skill" aria-expanded={on} onClick={() => setAt(on ? '' : c.id)}><span>{c.ar}</span><span class="t"><i style={{ width: Math.max(2, c.v!) + '%', background: scoreColor(c.v!) }} />{w != null && <u style={{ insetInlineStart: `calc(${w}% - 1px)` }} />}</span><b>{c.v}</b></button>
    {on && <div class="b"><p class="small"><span class="tag"><Icon n={FROM[c.from][0]} s={14} /> {FROM[c.from][1]}</span> <span class="tag">وزنه {c.w}%</span>{d !== 0 && <> <span class={cx('tag', d > 0 ? 'ok' : 'mid')}><bdi dir="ltr">{(d > 0 ? '+' : '') + d}</bdi> عن السابق</span></>}</p>{c.ev.map((e) => <p>{e}</p>)}<p class="small dimt">{r.how}{r.cannot ? ' ' + r.cannot : ''}</p>{ex && <Btn small icon="dumbbell" onClick={ex}>تمرينه</Btn>}</div>}</div>; })}</div>;
}
/** What this film could not show, with the reason. */
export const Unmeasured = ({ g, more = [] }: { g: Grade; more?: string[] }) => { const L = [...g.items.filter((c) => c.v == null).map((c) => ({ ar: c.ar, why: c.why || '' })), ...more.map((why) => ({ ar: '', why }))]; return L.length ? <ul class="plus">{L.map((x) => <li><Icon n="eyeoff" s={18} /><span class="small dimt">{x.ar && <b style={{ fontWeight: 600 }}>{x.ar}: </b>}{x.why}</span></li>)}</ul> : null; };
/** The stages of an exercise as steps. */
export function StageDots({ n, at, done, onPick }: { n: number; at: number; done: (k: number) => boolean; onPick?: (k: number) => void }) { return <span class="stages" role="img" aria-label={'المرحلة ' + at + ' من ' + n}>{Array.from({ length: n }, (_, i) => <i class={cx(done(i + 1) && 'on', i + 1 === at && 'now')} onClick={onPick ? () => onPick(i + 1) : undefined} />)}</span>; }
