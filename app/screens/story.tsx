/* The cumulative report on its own page: for one month, for three, or for everything, to read and to give to a teacher. */
import { useMemo, useState } from 'preact/hooks';
import { Btn, Empty, Head, Sec, Seg, cx } from '../ui/kit.tsx';
import { advice } from '../coach.ts';
import { counted, courses, drills, quiz, sessions, settings } from '../store.ts';
import { saveFile } from '../give.tsx';
import { go } from '../nav.ts';
import { DAY } from '../../engine/progress.ts';
import { type Chapter, storyOf, storyText } from '../../engine/story.ts';
const SPANS = [{ id: '30', ar: 'شهر' }, { id: '90', ar: 'ثلاثة أشهر' }, { id: '0', ar: 'منذ البداية' }] as const, MONTHS = ['جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
/** A day by its date, for a report that is read later. */
export const dateOf = (t: number): string => { const d = new Date(t); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
const WHERE: Partial<Record<Chapter['id'], [string, string]>> = { faults: ['progress?v=err', 'الأخطاء كلها'], next: ['coach', 'افتح المدرب'], work: ['drills', 'التمارين'] };
export function StoryScreen() {
  const [w, setW] = useState<(typeof SPANS)[number]['id']>('30'), end = new Date().setHours(24, 0, 0, 0), T = counted.value, first = Math.min(...T.map((t) => t.ts), ...sessions.value.map((s) => s.ts), end - DAY), from = w === '0' ? new Date(first).setHours(0, 0, 0, 0) : end - +w * DAY;
  const S = useMemo(() => storyOf({ takes: T, sessions: sessions.value, drills: drills.value, ear: quiz.value, courses: courses.value, a4: settings.value.a4, next: advice.value.map((a) => ({ ar: a.unit.ar, why: a.why })) }, from, end), [T, sessions.value, drills.value, quiz.value, w, from]), any = T.length + sessions.value.length > 0;
  if (!any) return <><Head title="التقرير التراكمي" to="progress" /><Empty icon="chart" title="لا شيء يُروى بعد" act={<Btn kind="main" icon="video" onClick={() => go('studio')}>قيّم عزفي</Btn>}>يُكتب التقرير من فيديوهاتك ومن سجل تدريبك وحدهما.</Empty></>;
  return <><Head title="التقرير التراكمي" sub={'من ' + dateOf(from) + ' إلى ' + dateOf(end - 1)} to="progress" /><div class="bandp"><Seg label="المدة" value={w} options={SPANS as any} onChange={setW} /></div>
    <div class="split"><div>{S.chapters.map((c) => <Sec title={c.ar} side={WHERE[c.id] ? <Btn small kind="quiet" onClick={() => go(WHERE[c.id]![0])}>{WHERE[c.id]![1]}</Btn> : undefined}><ul class="story">{c.lines.map((l) => <li><span>{l.ar}</span>{l.tag && <span class={cx('tag', l.tone, 'fix')}>{l.tag}</span>}</li>)}</ul></Sec>)}</div>
      <div><Sec title="لأستاذك أو لك"><p class="small dimt" style={{ marginBottom: '12px' }}>ملف نصي بكل ما في هذه الصفحة، بلا فيديو وبلا صورة.</p><Btn wide icon="share" onClick={() => saveFile('mizan-report-' + new Date().toISOString().slice(0, 10) + '.txt', '\uFEFF' + storyText(S, settings.value.name, dateOf), 'text/plain;charset=utf-8')}>نزّل التقرير</Btn></Sec></div></div></>;
}
