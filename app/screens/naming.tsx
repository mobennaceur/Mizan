/* The name of a piece, as it was found, before it goes into the library for good: the letters of the sheet beside what was read of them, and both fields open to the player's own hand. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { madeBy, named, pieceById, savePiece, scoreOf, sources } from '../store.ts';
import { blobOf } from '../data/vault.ts';
import { UNNAMED } from '../intake.ts';
import { Btn, Icon, closeSheet, openSheet, toast } from '../ui/kit.tsx';

const FROM = { sheet: 'قُرئ من أعلى الورقة', pdf: 'مأخوذ من نص ملف PDF', notes: 'مكتوب في ملف النوتة نفسه', file: 'مأخوذ من اسم الملف، فلم يُقرأ اسم على الورقة', none: 'لم يُقرأ اسم على الورقة' };
/** Said while the letters of a sheet wait for a connection. */
export const LATER = 'قراءة الحروف تحتاج إلى الإنترنت أول مرة فقط، والهاتف بلا اتصال. يُقرأ الاسم وحده حين يعود الاتصال';
/** The strip of the sheet where the name stands. */
function Strip({ id, box }: { id: string; box: [number, number, number, number, number] }) {
  const el = useRef<HTMLCanvasElement>(null), [ok, setOk] = useState(false);
  useEffect(() => { let on = true; const s = sources.value.find((x) => x.id === pieceById(id)?.src), pg = s?.pages[box[0]]; if (!pg) return; (async () => { const b = await blobOf(pg), u = URL.createObjectURL(b), i = new Image(); i.src = u; try { await i.decode(); } finally { URL.revokeObjectURL(u); } const c = el.current; if (!on || !c) return; const W = i.naturalWidth, H = i.naturalHeight, h0 = (box[4] - box[2]) * H, x0 = Math.max(0, box[1] * W - h0), x1 = Math.min(W, box[3] * W + h0), y0 = Math.max(0, box[2] * H - 0.5 * h0), y1 = Math.min(H, box[4] * H + 0.6 * h0); c.width = Math.min(1400, Math.round(x1 - x0)); c.height = Math.round(((y1 - y0) * c.width) / (x1 - x0)); c.getContext('2d', { willReadFrequently: true })!.drawImage(i, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height); setOk(true); })().catch(() => { /* without the picture the letters stay */ }); return () => { on = false; }; }, [id]);
  return <canvas ref={el} class="namepic" role="img" aria-label="موضع الاسم على الورقة" style={{ display: ok ? undefined : 'none' }} />;
}
function Naming({ id }: { id: string }) {
  const p = pieceById(id), c = p?.called, [t, setT] = useState(p && p.title !== UNNAMED ? p.title : ''), [w, setW] = useState((p && scoreOf(p)?.composer) || c?.composer || ''), [bad, setBad] = useState(false); if (!p) return null;
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim(), keep = async (e?: Event) => { e?.preventDefault(); const v = clean(t).slice(0, 80); if (!v) { setBad(true); return; } const now = pieceById(id); if (now) await savePiece({ ...now, title: v, text: madeBy(named(now.text, v), clean(w).slice(0, 80)), called: now.called ? { ...now.called, ok: true } : now.called }); closeSheet(); toast('حُفظت «' + v + '»'); };
  const read = c && !c.ok && (c.from === 'sheet' || c.from === 'pdf'), maybe = !!c && !c.ok && !!c.composer && (c.cp ?? 0) < 0.7 && w === c.composer;
  return <form class="stack naming" onSubmit={keep}>{c && !c.ok && c.box && <Strip id={id} box={c.box} />}{c && !c.ok && <p class="small dimt">{c.later ? LATER + '، أو اكتبه الآن.' : <>{FROM[c.from]}{read && c.p < 0.8 && c.title ? '. بعض الحروف غير واضح، فقارن الاسم بالصورة.' : c.from === 'none' ? '. اكتبه هنا.' : '.'}</>}</p>}
    <label class="field"><span>اسم المقطوعة</span><input class="ta" value={t} maxLength={80} enterKeyHint="next" aria-invalid={bad && !clean(t)} placeholder="كما هو مكتوب على الورقة" onInput={(e) => { setT(e.currentTarget.value); setBad(false); }} /></label>{bad && !clean(t) && <p class="small" role="alert" style={{ color: 'var(--bad)' }}><Icon n="warn" s={16} /> اكتب اسماً للمقطوعة.</p>}
    <label class="field"><span>الملحن أو صاحب المقطوعة</span><input class="ta" value={w} maxLength={80} enterKeyHint="done" placeholder="إن كان معروفاً" onInput={(e) => setW(e.currentTarget.value)} /></label>{maybe && <p class="small dimt">هذا السطر مكتوب قرب العنوان. أبقِه إن كان اسم الملحن، وإلا فامسحه.</p>}
    <Btn kind="main" wide onClick={() => keep()}>احفظ المقطوعة</Btn></form>;
}
/** Shows the name that was found, to be looked at and put right. */
export const openNaming = (id: string) => { const p = pieceById(id); if (p) openSheet('اسم المقطوعة', () => <Naming id={id} />); };
