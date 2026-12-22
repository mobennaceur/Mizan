/* From the entrance to the app and back: opening an archive, the work that starts behind it, and closing everything when a person leaves. */
import { boot, failed, forget, paint } from './store.ts';
import { db, PLAIN } from './data/db.ts';
import { gate, resume, signOut } from './data/accounts.ts';
import { inClaude, probeAi } from './ai/provider.ts';
import { join, unjoin } from './data/sync.ts';
import { probeDrive } from './data/backup.ts';
import { checkServer, dropServer, loadServer } from './data/server.ts';
import { fillMaps, lookAgain } from './intake.ts';
import { freshNav } from './nav.ts';

/** Opens the archive that is now chosen, shows the app, then does what can wait. */
export async function openApp() {
  try { await boot(); db.onGone = () => location.reload(); gate.value = 'open'; await loadServer(); await probeAi(); await checkServer(); await probeAi(); probeDrive(); await join(); await fillMaps(); await db.tidy(); lookAgain(); } catch (e: any) { console.error(e); if (gate.value !== 'open') { failed.value = String(e?.message || e).slice(0, 160); gate.value = 'open'; } }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) db.wake(); });
export async function start() {
  paint(true); if (inClaude()) { db.use(PLAIN, null); return openApp(); } // inside Claude the viewer has already signed in, and the page has a place of its own there
  let ok = false; try { ok = await resume(); } catch (e) { console.error(e); gate.value = 'in'; } if (ok) await openApp();
}
export async function leave() { await unjoin(); dropServer(); await signOut(); forget(); freshNav(); gate.value = 'in'; }
