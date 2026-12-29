import { render } from 'preact';
import { useEffect, useErrorBoundary, useState } from 'preact/hooks';
import { effect } from '@preact/signals';
import { failed, ready, removePiece, savePiece, settings } from './store.ts';
import { cloud } from './data/cloud.ts';
import { PLACES, TABS, UNDER, go, here, motion, route, startNav } from './nav.ts';
import { fault, onFault, watch } from './faults.ts';
import { Btn, Empty, Head, Icon, Overlay, cx, toast } from './ui/kit.tsx';
import { Word } from './ui/views.tsx';
import { unveil } from './ui/open.ts';
import { gate, me } from './data/accounts.ts';
import { db } from './data/db.ts';
import { start } from './session.ts';
import { outlet } from './audio/core.ts';
import { keepSize } from './ui/size.ts';
import { Gate } from './screens/gate.tsx';
import { Home } from './screens/home.tsx';
import { Tuner } from './screens/tuner.tsx';
import { Metronome } from './screens/metro.tsx';
import { MakeRhythm, RhythmScreen, Rhythms } from './screens/rhythms.tsx';
import { Pieces } from './screens/pieces.tsx';
import { SheetScreen, ShelfScreen } from './screens/shelf.tsx';
import { StoryScreen } from './screens/story.tsx';
import { PieceCard } from './screens/card.tsx';
import { Reader } from './screens/reader.tsx';
import { PracticePage } from './screens/practice.tsx';
import { Player } from './screens/player.tsx';
import { Studio } from './screens/studio.tsx';
import { Record } from './screens/record.tsx';
import { Report } from './screens/report.tsx';
import { Drills, DrillScreen } from './screens/drills.tsx';
import { FieldScreen, StartTest } from './screens/course.tsx';
import { Quiz } from './screens/quiz.tsx';
import { Trainer } from './screens/trainer.tsx';
import { Plan } from './screens/plan.tsx';
import { Sessions } from './screens/sessions.tsx';
import { Progress, CompareScreen } from './screens/progress.tsx';
import { Chat, Coach } from './screens/coach.tsx';
import { Maqamat, MaqamScreen } from './screens/maqamat.tsx';
import { PieceMode } from './screens/mode.tsx';
import { Hear } from './screens/hear.tsx';
import { Picks } from './screens/picks.tsx';
import { Oud } from './screens/oud.tsx';
import { MyOud } from './screens/myoud.tsx';
import { AccountScreen } from './screens/account.tsx';
import { Files } from './screens/files.tsx';
import { SettingsScreen } from './screens/settings.tsx';

const SCREENS: Record<string, () => any> = { home: Home, tuner: Tuner, metro: Metronome, rhythms: Rhythms, rhythm: RhythmScreen, makerhythm: MakeRhythm, pieces: Pieces, shelf: ShelfScreen, sheet: SheetScreen, story: StoryScreen, card: PieceCard, read: Reader, train: PracticePage, piece: Player, studio: Studio, record: Record, take: Report, plan: Plan, drills: Drills, drill: DrillScreen, field: FieldScreen, quiz: Quiz, start: StartTest, trainer: Trainer, sessions: Sessions, progress: Progress, compare: CompareScreen, coach: Coach, chat: Chat, maqamat: Maqamat, myoud: MyOud, maqam: MaqamScreen, mode: PieceMode, hear: Hear, pick: Picks, oud: Oud, account: AccountScreen, files: Files, settings: SettingsScreen };
/** Screens with their own controls at the bottom do without the bar of sections on a phone. */
const BARE = new Set(['piece', 'train', 'read', 'record', 'drill', 'trainer', 'quiz', 'makerhythm']), NARROW = new Set(['settings', 'myoud', 'account', 'tuner', 'metro', 'rhythm', 'makerhythm', 'sessions', 'drill', 'trainer', 'quiz', 'start', 'compare', 'chat', 'files']);
/** On a phone these pages are reached from the coach: his place stays lit while one of them is open. */
const follows = new Set(PLACES.filter((p) => p.group === 'track').map((p) => p.id));
function Navi({ at, bare }: { at: string; bare: boolean }) {
  const cur = PLACES.some((p) => p.id === at) ? at : UNDER[at] || '', u = me.value, item = (p: { id: string; ar: string; n: string }, x = false) => <li class={cx(x && 'x')}><button type="button" class={cx(cur === p.id && 'on', p.id === 'coach' && follows.has(cur) && 'kin')} aria-current={cur === p.id ? 'page' : undefined} onClick={() => go(p.id)}><Icon n={p.n} s={24} /><span>{p.ar}</span></button></li>;
  return <nav class={cx('navi', bare && 'bareb')} aria-label="الأقسام"><button type="button" class="brand" aria-label="الرئيسية" onClick={() => go('home')}><Word cls="word" /></button><ul>{PLACES.filter((p) => p.group === 'main').map((p) => item(p))}</ul><h2>متابعتك</h2><ul class="x">{PLACES.filter((p) => p.group === 'track').map((p) => item(p, true))}</ul><h2>الأدوات</h2><ul class="x">{PLACES.filter((p) => p.group === 'tools').map((p) => item(p, true))}</ul><span class="grow x" />
    {u && <button type="button" class="who" onClick={() => go('account')}><span class="ava">{[...u.name][0]}</span><span class="mid"><b>{u.name}</b><span class="sub">الحساب والملفات</span></span></button>}<ul class="x">{u && <li class="me x"><button type="button" class={cx(at === 'account' && 'on')} onClick={() => go('account')}><Icon n="user" s={24} /><span>الحساب</span></button></li>}{item({ id: 'settings', ar: 'الإعدادات', n: 'gear' }, true)}</ul></nav>;
}
/* A page that fails gives way to a plain one with the arrow back. What fails outside every page gives way to a plain page as well: there is always something that answers. */
const said = (err: any) => String(err?.message || err).slice(0, 160);
function Broken({ err, reset }: { err: any; reset: () => void }) { return <><Head title="توقفت هذه الصفحة" /><Empty icon="warn" title="لم تُفتح كما يجب" act={<><Btn kind="main" onClick={reset}>أعد فتحها</Btn><Btn onClick={() => go('home')}>الرئيسية</Btn></>}>بياناتك محفوظة كما هي. التفصيل: {said(err)}</Empty></>; }
function View({ name }: { name: string }) { const [err, reset] = useErrorBoundary((e) => fault('page', e)); const S = SCREENS[name] || Home; if (err) return <Broken err={err} reset={reset} />; return <S />; }
function Whole() { const [err, reset] = useErrorBoundary((e) => fault('app', e)); if (!err) return <App />; return <main class="screen"><Empty icon="warn" title="توقف ميزان عند هذه الخطوة" act={<><Btn kind="main" onClick={() => { go('home', { replace: true }); reset(); }}>الرئيسية</Btn><Btn onClick={() => location.reload()}>أعد فتح التطبيق</Btn></>}>بياناتك محفوظة كما هي. التفصيل: {said(err)}</Empty></main>; }
function App() {
  const r = route.value, key = r.name + '/' + r.id, g = gate.value, up = ready.value, bad = failed.value, [greet, setGreet] = useState(false); // the entrance stays on top until its last step is done, even though the archive is already open behind it
  useEffect(() => { if (g === 'in' || g === 'up') setGreet(true); }, [g]); useEffect(() => { if ((up || bad) && !greet) unveil(); }, [up, bad, greet]);
  if (g === 'wait') return null; if (g !== 'open' || greet) return <><Gate onDone={() => { setGreet(false); window.scrollTo(0, 0); }} /><Overlay /></>;
  if (!up) return bad ? <main class="screen"><Empty icon="warn" title="لم تُفتح المحفوظات" act={<Btn kind="main" onClick={() => location.reload()}>أعد المحاولة</Btn>}>لم يُحذف منها شيء. أغلق ميزان وافتحه من جديد. التفصيل: {bad}</Empty></main> : null;
  return <><Navi at={r.name} bare={BARE.has(r.name)} /><main class={cx('screen', motion.value, BARE.has(r.name) && 'bare', NARROW.has(r.name) && 'narrow')} key={key}><View name={r.name} key={key} /></main><Overlay /></>;
}

/* inside Claude a new version reloads the page: the open screen is put back */
const hot = (globalThis as any).claude?.hot; try { hot?.snapshot?.(() => ({ at: here() })); if (hot?.data?.at && !location.hash.startsWith('#/')) history.replaceState(null, '', hot.data.at); } catch { /* not in Claude */ }
watch(); onFault.f = () => toast('حدث خطأ غير متوقع. بياناتك محفوظة، ويمكنك أن تكمل.', 5200);
outlet.lost = (how) => { fault('sound', new Error(how === 'anew' ? 'made anew' : how === 'silent' ? 'silent, also when made anew' : 'stopped while something was playing')); if (how === 'stopped') toast('توقف صوت الهاتف. المس التشغيل لتكمل من حيث وقفت.', 7000); else if (how === 'silent') toast('لا يخرج الصوت من الهاتف الآن. أعد اللمس، وإن بقي صامتاً فأغلق ميزان وافتحه من جديد.', 9000); };
/* at the head of a page the wall runs on under the clock of the phone; scrolled, a plain strip keeps the clock readable */ const atTop = () => { const e = document.documentElement, v = window.visualViewport, y = v ? Math.round(Math.max(0, Math.min(v.offsetTop, e.clientHeight - v.height * (v.scale || 1)))) : 0; e.classList.toggle('attop', scrollY + y < 6); e.style.setProperty('--vv', y + 'px'); }, settle = () => [0, 120, 450, 1100].forEach((ms) => setTimeout(atTop, ms)); addEventListener('scroll', atTop, { passive: true }); addEventListener('focusin', settle); addEventListener('focusout', settle); window.visualViewport?.addEventListener('scroll', atTop); window.visualViewport?.addEventListener('resize', settle); atTop(); // while something is typed the phone moves the page under the glass to make room for the keyboard, and the strip behind the clock goes along. The iPhone still names that way after the keyboard has gone: it can never be longer than what the keyboard covers
startNav(); keepSize(); render(<Whole />, document.getElementById('app')!); start();
effect(() => { document.title = 'ميزان'; }); void TABS; void settings;
if ('serviceWorker' in navigator && (document.documentElement.dataset.app === 'pwa')) window.addEventListener('load', () => {
  // the installed copy opens from the phone itself. When a newer one has been fetched behind it, the player decides when to change over
  const sw = navigator.serviceWorker; if (sw.controller) sw.addEventListener('controllerchange', () => toast('وصلت نسخة جديدة من ميزان', 15000, { ar: 'افتحها', go: () => location.reload() }));
  const sounds = () => setTimeout(() => sw.ready.then((r) => r.active?.postMessage('sounds')).catch(() => {}), 9000); sounds(); sw.addEventListener('controllerchange', sounds); // the piano is fetched in a quiet moment, so that it is there without a connection too
  sw.register('sw.js').then((r) => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
});
const opened = async () => { for (let k = 0; k < 600 && gate.value === 'wait'; k++) await new Promise((r) => setTimeout(r, 50)); }; // while the account opens there is nothing to ask
(globalThis as any).__mizan = { go, all: (s: any) => opened().then(() => db.all(s)), put: (s: any, r: any) => opened().then(() => db.put(s, r)), save: (p: any) => opened().then(() => savePiece(p)), drop: (id: string) => opened().then(() => removePiece(id)), cloud: () => cloud.value, file: async (f: any) => (await import('./data/vault.ts')).blobOf(f), film: async (f: Blob) => new (await import('./vision/frames.ts')).Film(f) }; // for the tests: what the signed-in person can see anyway
