/* From the entrance to the app and back: opening an archive, the work that starts behind it, and closing everything when a person leaves. */
import { boot, failed, forget, paint } from './store.ts';
import { db, PLAIN } from './data/db.ts';
import { gate, resume, signOut } from './data/accounts.ts';
import { inClaude, probeAi } from './ai/provider.ts';
import { join, unjoin } from './data/sync.ts';
import { probeDrive } from './data/backup.ts';
import { checkServer, dropServer, loadServer } from './data/server.ts';
import { fillMaps, lookAgain } from './intake.ts';
import { freshNav, go } from './nav.ts';
import { mend } from './analyze.ts';
import { toast } from './ui/kit.tsx';

/** An evaluation that was cut off is completed as far as it had come, and the person is told what became of it. */
async function told() {
  const m = await mend(); if (!m) return; const off = m.off ? ' تكرر ذلك، فأطفأ ميزان فحص اليدين على هذا الهاتف. تشغّله من صفحة التقييم.' : '';
  if (m.take) toast('اكتمل تقييم «' + m.title + '» من الصوت وحده، لأن التطبيق توقف أثناء فحص اليدين.' + off, 16000, { ar: 'افتحه', go: () => go('take/' + m.take!.id) });
  else if (m.again) toast('توقف التطبيق أثناء إعادة تقييم «' + m.title + '». التقييم السابق باقٍ كما كان.' + off, 16000, { ar: 'افتحه', go: () => go('take/' + m.again) });
  else toast('توقف التطبيق قبل أن يكتمل تقييم «' + m.title + '». أضف الفيديو مرة أخرى.', 16000, { ar: 'التقييم', go: () => go('studio') });
}
/** Opens the archive that is now chosen, shows the app, then does what can wait. */
export async function openApp() {
  try { await boot(); db.onGone = () => location.reload(); gate.value = 'open'; await told().catch((e) => console.error(e)); await loadServer(); await probeAi(); await checkServer(); await probeAi(); probeDrive(); await join(); await fillMaps(); await db.tidy(); lookAgain(); } catch (e: any) { console.error(e); if (gate.value !== 'open') { failed.value = String(e?.message || e).slice(0, 160); gate.value = 'open'; } }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) db.wake(); });
export async function start() {
  paint(true); if (inClaude()) { db.use(PLAIN, null); return openApp(); } // inside Claude the viewer has already signed in, and the page has a place of its own there
  let ok = false; try { ok = await resume(); } catch (e) { console.error(e); gate.value = 'in'; } if (ok) await openApp();
}
export async function leave() { await unjoin(); dropServer(); await signOut(); forget(); freshNav(); gate.value = 'in'; }
