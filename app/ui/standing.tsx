/* How the player stands, drawn the same way on the page of the coach, on that of his progress and at the end of the first test. */
import { Bar, Btn, Icon, Row, cx } from './kit.tsx';
import { scoreColor } from './views.tsx';
import { go } from '../nav.ts';
import { type Change, type Kinds, type Profile, type Side, type Skill, CHANGE_AR, wordOf } from '../../engine/coach.ts';

/** Better, worse or the same: said only when the films are enough to say it. */
export const Trend = ({ ch, quiet }: { ch: Change; /** nothing is shown while it cannot be told */ quiet?: boolean }) => (ch.state === 'few' && quiet ? null : <span class={cx('tag', ch.state === 'up' ? 'ok' : ch.state === 'down' ? 'bad' : '')} title={ch.was != null ? 'من ' + ch.was + ' إلى ' + ch.now : undefined}>{CHANGE_AR[ch.state]}{(ch.state === 'up' || ch.state === 'down') && ch.d != null ? <> <bdi dir="ltr">{(ch.d > 0 ? '+' : '−') + Math.abs(ch.d)}</bdi></> : ''}</span>);
const One = ({ ar, s }: { ar: string; s: Side }) => <div class="side1"><span class="dimt small">{ar}</span>{s.v == null ? <span class="dimt">لم يظهر بعد</span> : <><span class="cols"><b class="num" style={{ color: scoreColor(s.v) }}>{s.v}</b><span class="fix">{wordOf(s.v)}</span></span><Bar v={s.v / 100} label={ar} /><Trend ch={s.ch} quiet /></>}</div>;
export const Sides = ({ p }: { p: Profile }) => <div class="sides"><One ar="الجانب التقني" s={p.tech} /><One ar="الجانب الموسيقي" s={p.music} /></div>;
const names = (L: Skill[], n = 2) => L.slice(0, n).map((s) => s.ar + ' ' + s.v).join('، ');
/** What is strong, what is weak and what has not been seen: each with its number, and nothing called strong that is not. */
export function StrongWeak({ p }: { p: Profile }) {
  const low = p.skills.filter((s) => s.v != null && !p.weak.includes(s) && !p.strong.includes(s)).sort((a, b) => a.v! - b.v!)[0]; return <ul class="pts"><li class="good"><Icon n="check" s={18} w={2.4} /><span>{p.strong.length ? <><b>أقوى ما عندك: </b>{names(p.strong)}.</> : 'لا جانب يبلغ 88 من 100 بعد، فلا أسمّي شيئاً نقطة قوة.'}</span></li>
    <li class="weak"><Icon n="target" s={18} /><span>{p.weak.length ? <><b>أضعف ما عندك: </b>{names(p.weak)}.</> : low ? <>لا جانب ضعيف. أدناها {low.ar}، {low.v}.</> : 'لا جانب ضعيف في ما ظهر.'}</span></li>
    {p.unknown.length > 0 && <li class="dimt"><Icon n="eyeoff" s={18} /><span>لم يظهر بعد: {p.unknown.map((s) => s.ar).join('، ')}.</span></li>}</ul>;
}
/** The four kinds of mistakes, each with how often it came and the heaviest example. */
export function KindRows({ k }: { k: Kinds }) { const mx = Math.max(1, ...k.L.map((x) => x.n)); return <div class="kinds">{k.L.slice().sort((a, b) => b.n - a.n).map((x) => <Row title={<span class="cols"><span>{x.ar}</span><b class="fix num">{x.n}</b></span>} sub={<><span class="kbar" aria-hidden="true"><i style={{ width: (100 * x.n) / mx + '%' }} class={x.id} /></span>{x.n ? x.say : 'لا خطأ من هذا النوع.'}</>} onClick={x.n ? () => go('field/' + x.field) : undefined} end={x.n ? <Icon n="fwd" s={18} /> : undefined} />)}</div>; }
/** Every skill with its number, where it stood before, and its direction. */
export const SkillRows = ({ L }: { L: Skill[] }) => <div>{L.map((s) => <div class="skill3"><span><b>{s.ar}</b><span class="sub">{s.v == null ? (s.id === 'ear' ? 'أجب عن جولة من أسئلة الأذن ليظهر' : 'لم يظهر في فيديوهاتك بعد') : s.what}</span></span><span class="fix num" style={{ color: s.v == null ? undefined : scoreColor(s.v) }}>{s.v ?? '؟'}</span><span class="fix"><Trend ch={s.ch} quiet={s.v == null} /></span></div>)}</div>;
void Btn;
