/* Hands a file to the phone. It never costs the player his place: the app stays where it is, whatever the phone does with the file. */
import { Btn, Icon, closeSheet, mb, openSheet, toast } from './ui/kit.tsx';
import { cap } from './ai/provider.ts';
import { native } from './audio/core.ts';
const base64 = (b: Blob) => new Promise<string>((ok, bad) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = bad; f.readAsDataURL(b); });
/** A phone, or a tablet that calls itself a computer. */
const handheld = () => /iP(hone|ad|od)|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** The app that stands on the Home Screen of an iPhone. There a link to a file takes the place of the whole app: the screen shows the name of the file and nothing of Mizan. So no file is given that way there. */
const installed = () => handheld() && !/Android/.test(navigator.userAgent) && ((navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches);
type Given = 'saved' | 'declined' | 'late' | 'unavailable';
const byShare = async (f: File): Promise<Given> => { try { await navigator.share({ files: [f], title: f.name }); return 'saved'; } catch (e: any) { return e?.name === 'AbortError' ? 'declined' : e?.name === 'NotAllowedError' || e?.name === 'InvalidStateError' ? 'late' : 'unavailable'; } };
/** The phone opens its own sheet for a file only right after a touch. A file that took longer to prepare waits here for a second one. */
const whenAsked = (f: File): Promise<Given> => new Promise((res) => { let r: Given = 'declined'; const give = async () => { const x = await byShare(f); if (x === 'late') return; r = x; closeSheet(); }; openSheet('الملف جاهز', () => <div class="stack"><div class="cols"><span class="fix"><Icon n="file" s={26} /></span><span><b><bdi>{f.name}</bdi></b><span class="sub">{mb(f.size)}</span></span></div><Btn kind="main" wide icon="down" onClick={give}>احفظه أو أرسله</Btn></div>, { onClose: () => res(r) }); });
/** Must run inside a tap, or it asks for one. */
export async function saveFile(name: string, data: string | Uint8Array | Blob, type: string): Promise<string> {
  const blob = data instanceof Blob ? data : new Blob([data as any], { type }), dl = await cap('downloads'); if (dl) { try { const r = await dl.save({ filename: name, data: blob }); return r?.status || 'saved'; } catch (e: any) { return e?.code || 'unavailable'; } }
  const N = native(); if (N?.Filesystem && N?.Share) { try { const w = await N.Filesystem.writeFile({ path: name, data: await base64(blob), directory: 'CACHE' }); await N.Share.share({ title: name, files: [w.uri] }); return 'saved'; } catch (e: any) { return /cancel/i.test(String(e?.message)) ? 'declined' : 'unavailable'; } }
  if (handheld()) {
    let f: File | null = null; try { f = new File([blob], name, { type }); if (!navigator.canShare?.({ files: [f] })) f = null; } catch { f = null; } if (f) { let r = await byShare(f); if (r === 'late') r = await whenAsked(f); if (r !== 'unavailable') return r; }
    if (installed()) { toast('لم يقبل الهاتف هذا الملف من التطبيق المثبت. افتح ميزان في Safari لتنزيله.', 6000); return 'unavailable'; }
  }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); return 'saved';
}
