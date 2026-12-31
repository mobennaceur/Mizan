/* From the entrance to the app and back: opening an archive, the work that starts behind it, and closing everything when a person leaves. */
import { type PieceRec, boot, failed, forget, paint } from './store.ts';
import { db, PLAIN, SYNCED } from './data/db.ts';
import { travels } from './data/engine.ts';
import { gate, resume, signOut } from './data/accounts.ts';
import { inClaude, probeAi } from './ai/provider.ts';
import { join, sync, unjoin } from './data/sync.ts';
import { probeDrive } from './data/backup.ts';
import { closeCloud, cloud, flush, openCloud, syncNow } from './data/cloud.ts';
import { fillMaps, lateLetters, lookAgain } from './intake.ts';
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
/** Sheets that an older version had read, looked at once more: the better reading is offered on the piece, and never put in use by itself. */
const better = (L: PieceRec[]) => toast(L.length === 1 ? 'وُجدت قراءة أدق لورقة «' + L[0].title + '»' : 'وُجدت قراءة أدق لهذه الأوراق: ' + L.slice(0, 3).map((p) => p.title).join('، ') + (L.length > 3 ? '، وغيرها' : ''), 14000, { ar: 'راجعها', go: () => go(L.length === 1 ? 'card/' + L[0].id : 'pieces') });
/** Names that waited for a connection. */
const letters = () => lateLetters((p) => toast('قُرئ من الورقة اسم المقطوعة: «' + p.title + '»', 12000, { ar: 'راجعه', go: () => go('card/' + p.id) }));
if (typeof window !== 'undefined') window.addEventListener('online', () => setTimeout(() => { if (gate.value === 'open') void letters(); }, 1200));
/** Opens the archive that is now chosen, shows the app, then does what can wait. */
export async function openApp() {
  try { await boot(); db.onGone = () => location.reload(); gate.value = 'open'; await told().catch((e) => console.error(e)); if (db.locked) { if (cloud.value.on === 'none') await openCloud(); void syncNow(); } else await join(); await probeAi(); probeDrive(); await fillMaps(); await db.tidy(); lookAgain(better).then(letters); } catch (e: any) { console.error(e); if (gate.value !== 'open') { failed.value = String(e?.message || e).slice(0, 160); gate.value = 'open'; } }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) db.wake(); });
export async function start() {
  paint(true); if (inClaude()) { db.use(PLAIN, null); return openApp(); } // inside Claude the viewer has already signed in, and the page has a place of its own there
  let ok = false; try { ok = await resume(); } catch (e) { console.error(e); gate.value = 'in'; } if (ok) await openApp();
}
/** Everything the player has made goes: here, in his account, and on his other devices when they next ask. */
export async function eraseAll() {
  for (const s of SYNCED) for (const id of await db.ids(s)) if (s !== 'kv' || travels('kv', id)) await db.del(s, id); if (db.locked) await flush(60000); else { for (let i = 0; i < 60 && sync.value.pending; i++) await new Promise((r) => setTimeout(r, 500)); await unjoin(); }
  await db.wipe(['cloud', 'ledger']); try { Object.keys(localStorage).filter((k) => k.startsWith('mizan.') && k !== 'mizan.service').forEach((k) => localStorage.removeItem(k)); } catch { /* none */ }
}
export async function leave() { await unjoin(); closeCloud(); await signOut(); forget(); freshNav(); gate.value = 'in'; }
