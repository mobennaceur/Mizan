/* The maqam of a written piece: the verdict beside the sheet, whose notes take the colour of the jins they belong to. */
import { useMemo, useState } from 'preact/hooks';
import { Btn, Empty, Head, Sec, toast } from '../ui/kit.tsx';
import { ScoreView } from '../ui/views.tsx';
import { ModeView, legColor } from '../ui/mode.tsx';
import { editPiece, pieceById, scoreOf, settings } from '../store.ts';
import { go, route } from '../nav.ts';
import { judgePiece, tonesOfPiece } from '../../engine/verdict.ts';
import { sayrOfPiece } from '../../engine/sayr.ts';

export function PieceMode() {
  const p = pieceById(route.value.id), s = scoreOf(p), [own, setOwn] = useState<{ tau?: number; id?: string } | null>(p?.maq || p?.mtau != null ? { id: p?.maq || undefined, tau: p?.mtau ?? undefined } : null), mine = !!p && (p.maq || undefined) === own?.id && (p.mtau ?? undefined) === own?.tau && !!own;
  const T = useMemo(() => (s ? tonesOfPiece(s) : []), [s]), v = useMemo(() => (s ? judgePiece(s, own || {}) : null), [s, own?.tau, own?.id]), S = useMemo(() => (s && v ? sayrOfPiece(s, v, p?.cuts?.of === p?.text.length ? p?.cuts?.e : null) : null), [s, v, p?.cuts]);
  if (!p || !s) return <><Head title="المقام" to="pieces" /><Empty title="هذه المقطوعة غير موجودة" act={<Btn onClick={() => go('pieces', { replace: true })}>المكتبة</Btn>} /></>;
  /* A repeat or a return takes the melody back: such a stretch is told in the order in which it is played. */
  const bars = (a: number, b: number, L = T) => { const R: [number, number][] = []; for (let i = a; i <= b; i++) { const m = L[i]?.at?.mi, l = R[R.length - 1]; if (m == null) continue; if (l && (m === l[1] || m === l[1] + 1)) l[1] = m; else R.push([m, m]); } return R.slice(0, 3).map(([x, y], i) => (x === y ? 'المازورة ' + (x + 1) : (i ? 'من ' : 'من المازورة ') + (x + 1) + ' إلى ' + (y + 1))).join('، ثم ') + (R.length > 3 ? '، وما بعدها' : ''); };
  if (!v) return <><Head title="مقام المقطوعة" sub={p.title} to={'card/' + p.id} /><Empty icon="maqam" title="النغمات أقل من أن يُعرف منها مقام" act={<Btn onClick={() => go('read/' + p.id)}>افتح النوتة</Btn>} /></>;
  const col = new Map<string, string>(); v.path.forEach((g) => { for (let i = g.a; i <= g.b; i++) { const q = T[i].at; if (q && !col.has(q.mi + '/' + q.ni)) col.set(q.mi + '/' + q.ni, legColor(g)); } });
  const fix = (o: { tau?: number; id?: string } | null) => { if (o && o.tau == null && !o.id) o = null; setOwn(o); if (!o && (p.maq || p.mtau != null)) editPiece(p.id, { maq: null, mtau: null }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  return <><Head title="مقام المقطوعة" sub={p.title} to={'card/' + p.id} /><ModeView v={v} at={bars} told={S && { T: S.T, s: S.s, legs: S.legs, order: S.order, at: (a, b) => bars(a, b, S.T), playAr: 'افتح في المشغّل', play: (a, b) => go('piece/' + p.id + '?a=' + (S.T[a].at!.mi + 1) + '&b=' + (S.T[b].at!.mi + 1)), cut: (e) => { editPiece(p.id, { cuts: e ? { of: p.text.length, e } : null }); toast(e ? 'حُفظ تقسيمك' : 'عاد تقسيم ميزان'); } }} fix={fix} mine={mine} keep={async () => { await editPiece(p.id, { maq: own?.id ? v.id : null, mtau: own?.tau ?? null }); setOwn({ id: own?.id ? v.id : undefined, tau: own?.tau }); toast('حُفظ اختيارك، وبه تُقاس درجات عزفك'); }}><Sec title="على النوتة"><div class="paper" style={{ borderRadius: 'var(--r2)', margin: 0 }}><ScoreView piece={s} sp={Math.min(9, settings.value.staff)} follow={false} ver={v.path.map((g) => g.jins + g.a).join()} colors={(_i, mi, ni) => { const c = col.get(mi + '/' + ni); return c && c !== 'var(--fill)' ? (c === 'var(--info)' ? '#25648F' : c === 'var(--l3)' ? '#C5341F' : c === 'var(--ok)' ? '#1D6932' : null) : c ? '#8A5A08' : null; }} onTap={(q) => go('piece/' + p.id + '?a=' + (q.mi + 1) + '&b=' + (q.mi + 1))} /></div><p class="small dimt" style={{ marginTop: '6px' }}>لون النغمة هو لون جنسها في المسار أسفل النوتة. المس مازورة لتسمعها.</p></Sec></ModeView></>;
}
