import { render } from 'preact';
import { useEffect, useErrorBoundary } from 'preact/hooks';
import { effect } from '@preact/signals';
import { boot, failed, ready } from './store.ts';
import { TABS, go, here, motion, route, startNav } from './nav.ts';
import { Btn, Empty, Icon, Overlay, cx, toast } from './ui/kit.tsx';
import { Rosette } from './ui/views.tsx';
import { probeAi } from './ai/provider.ts';
import { join } from './data/sync.ts';
import { probeDrive } from './data/backup.ts';
import { checkServer } from './data/server.ts';
import { fillMaps, seeKeys } from './intake.ts';
import { Home } from './screens/home.tsx';
import { Tuner } from './screens/tuner.tsx';
import { Metronome } from './screens/metro.tsx';
import { MakeRhythm, RhythmScreen, Rhythms } from './screens/rhythms.tsx';
import { Pieces } from './screens/pieces.tsx';
import { Reader } from './screens/reader.tsx';
import { Player } from './screens/player.tsx';
import { Studio } from './screens/studio.tsx';
import { Report } from './screens/report.tsx';
import { Drills, DrillScreen } from './screens/drills.tsx';
import { Sessions } from './screens/sessions.tsx';
import { Progress, CompareScreen } from './screens/progress.tsx';
import { Coach } from './screens/coach.tsx';
import { SettingsScreen } from './screens/settings.tsx';

const SCREENS: Record<string, () => any> = { home: Home, tuner: Tuner, metro: Metronome, rhythms: Rhythms, rhythm: RhythmScreen, makerhythm: MakeRhythm, pieces: Pieces, read: Reader, piece: Player, studio: Studio, take: Report, drills: Drills, drill: DrillScreen, sessions: Sessions, progress: Progress, compare: CompareScreen, coach: Coach, settings: SettingsScreen };
const TAB = [{ id: 'home', ar: 'الرئيسية', n: 'home' }, { id: 'pieces', ar: 'المقطوعات', n: 'sheet' }, { id: 'studio', ar: 'الاستوديو', n: 'studio' }, { id: 'progress', ar: 'التطور', n: 'chart' }, { id: 'coach', ar: 'المدرب', n: 'coach' }];
const UNDER: Record<string, string> = { read: 'pieces', piece: 'pieces', take: 'progress', compare: 'progress', sessions: 'progress', drills: 'progress', drill: 'progress' };
/** Screens with their own controls at the bottom do without the main navigation. */
const BARE = new Set(['piece', 'read', 'drill', 'makerhythm']);
function Bridge({ at }: { at: string }) { const cur = TABS.includes(at) ? at : UNDER[at] || 'home'; return <nav class="bridge" aria-label="الأقسام"><svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30C14 30 20 18 40 18C62 18 74 27 104 27C138 27 150 24 158 17C168 6 182 1 200 1C218 1 232 6 242 17C250 24 262 27 296 27C326 27 338 18 360 18C380 18 386 30 400 30V100H0Z" fill="#150C07" /><path d="M0 30C14 30 20 18 40 18C62 18 74 27 104 27C138 27 150 24 158 17C168 6 182 1 200 1C218 1 232 6 242 17C250 24 262 27 296 27C326 27 338 18 360 18C380 18 386 30 400 30" fill="none" stroke="#C08F35" stroke-opacity=".6" stroke-width="1.2" vector-effect="non-scaling-stroke" /></svg><div class="items">{TAB.map((t) => t.id === 'studio' ? <button type="button" class={cx('mid0', cur === t.id && 'on')} aria-current={cur === t.id ? 'page' : undefined} onClick={() => go(t.id)}><span class="ros"><Rosette size={66} /><span class="hub"><Icon n={t.n} s={25} w={1.9} /></span></span><em>{t.ar}</em></button> : <button type="button" class={cx(cur === t.id && 'on')} aria-current={cur === t.id ? 'page' : undefined} onClick={() => go(t.id)}><Icon n={t.n} s={25} />{t.ar}</button>)}</div></nav>; }
function Broken({ err, reset }: { err: any; reset: () => void }) { return <Empty icon="warn" title="توقفت هذه الشاشة" act={<><Btn kind="main" onClick={() => { reset(); go('home', { replace: true }); }}>الرئيسية</Btn><Btn onClick={() => location.reload()}>أعد فتح التطبيق</Btn></>}>بياناتك محفوظة. التفصيل: {String(err?.message || err).slice(0, 160)}</Empty>; }
function View({ name }: { name: string }) { const [err, reset] = useErrorBoundary((e) => console.error(e)); const S = SCREENS[name] || Home; if (err) return <Broken err={err} reset={reset} />; return <S />; }
function App() { const r = route.value, key = r.name + '/' + r.id, up = ready.value, bad = failed.value; useEffect(() => { if (up || bad) document.getElementById('splash')?.remove(); }, [up, bad]); if (!up) return bad ? <main class="screen"><Empty icon="warn" title="لم تُفتح المحفوظات" act={<Btn kind="main" onClick={() => location.reload()}>أعد المحاولة</Btn>}>لم يُحذف منها شيء. أغلق ميزان وافتحه من جديد. التفصيل: {bad}</Empty></main> : null; return <><main class={cx('screen', motion.value, BARE.has(r.name) && 'bare')} key={key}><View name={r.name} key={key} /></main>{!BARE.has(r.name) && <Bridge at={r.name} />}<Overlay /></>; }

/* inside Claude a new version reloads the page: the open screen is put back */
const hot = (globalThis as any).claude?.hot; try { hot?.snapshot?.(() => ({ at: here() })); if (hot?.data?.at && !location.hash.startsWith('#/')) history.replaceState(null, '', hot.data.at); } catch { /* not in Claude */ }
startNav(); const root = document.getElementById('app')!; render(<App />, root);
boot().then(async () => { await Promise.all([probeAi(), checkServer()]); await probeAi(); probeDrive(); await join(); await fillMaps(); seeKeys(); }).catch((e) => { console.error(e); if (!ready.value) failed.value = String(e?.message || e).slice(0, 160); });
effect(() => { document.title = 'ميزان'; });
if ('serviceWorker' in navigator && (document.documentElement.dataset.app === 'pwa')) window.addEventListener('load', () => {
  // the installed copy opens from the phone itself. When a newer one has been fetched behind it, the player decides when to change over
  const sw = navigator.serviceWorker; if (sw.controller) sw.addEventListener('controllerchange', () => toast('وصلت نسخة جديدة من ميزان', 15000, { ar: 'افتحها', go: () => location.reload() }));
  sw.register('sw.js').then((r) => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
});
(globalThis as any).__mizan = { go, film: async (f: Blob) => new (await import('./vision/frames.ts')).Film(f) }; // the second one for the tests on the iPhone
