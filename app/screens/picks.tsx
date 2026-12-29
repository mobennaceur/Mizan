/* The strokes of an evaluated take: the film, the sheet with the direction that was really played over every note, and the playing passage by passage. */
import { useMemo, useRef, useState } from 'preact/hooks';
import { Btn, Empty, Head, Note, Sec } from '../ui/kit.tsx';
import type { Spot } from '../ui/views.tsx';
import { StrokeView, keyOf } from '../ui/plectrum.tsx';
import { type Reel, Replay } from './replay.tsx';
import { useTake } from './report.tsx';
import { saveTake, takes } from '../store.ts';
import { enough, lookTake, looking, strokesOfTake } from '../strokes.ts';
import { go, route } from '../nav.ts';
import { noteName } from '../../engine/score.ts';
import type { Stroke, Trust, Way } from '../../engine/plectrum.ts';

export function Picks() {
  const t = takes.value.find((x) => x.id === route.value.id) || null, D = useTake(t), R = useMemo(() => { try { return t ? strokesOfTake(t) : null; } catch (e) { console.error(e); return null; } }, [t]), reel = useRef<Reel | null>(null), [on, setOn] = useState(false), [now, setNow] = useState<number | null>(null), clock = useRef<any>(0);
  // a repeat is played with its own directions: the sheet shows those of the time that is heard now
  const round = useMemo(() => { const m = new Map<number, number>(); let k = 0, was = -1; R?.S.forEach((s, i) => { if (s.at) { if (s.at.mi < was) k++; was = s.at.mi; } m.set(i, k); }); return m; }, [R]), turn = now == null || !R ? 0 : round.get(R.S.reduce((a, s, i) => (s.t <= now + 0.05 ? i : a), 0)) || 0;
  const shown = useMemo(() => { const by = new Map<string, { w: Way | null; tr: Trust; d: number }>(); R?.S.forEach((s, i) => { if (!s.at) return; const k = s.at.mi + ':' + s.at.ni, d = Math.abs(round.get(i)! - turn), c = by.get(k); if (!c || d < c.d) by.set(k, { w: s.way, tr: s.trust, d }); }); const piece = D ? { ...D.piece, measures: D.piece.measures.map((m, mi) => ({ ...m, notes: m.notes.map((n, ni) => (n.kind === 'n' ? { ...n, pick: by.get(mi + ':' + ni)?.w ?? null } : n)) })) } : null; return { by, piece }; }, [R, D, turn]);
  if (!t || !D) return <><Head title="الريشة" to="progress" /><Empty title="هذا التقييم غير موجود" act={<Btn onClick={() => go('progress', { replace: true })}>التطور</Btn>} /></>;
  if (!R || !R.S.length || !shown.piece) return <><Head title="الريشة" sub={t.title} to={'take/' + t.id} /><Empty title="لا ضربات مسموعة في هذا التسجيل" /></>;
  const col = (s: Spot) => { const c = shown.by.get(s.mi + ':' + s.ni); return !c ? null : c.tr === 'likely' ? '#8A5A08' : c.tr === 'none' ? '#8B8378' : null; }, run = (x: boolean) => { setOn(x); clearInterval(clock.current); if (x) clock.current = setInterval(() => { const v = reel.current?.time(); if (v != null) setNow(v); }, 150); else setNow(reel.current?.time() ?? null); };
  const fix = (s: Stroke, w: Way | 'n' | null) => { const x = { ...(t.fix || {}) }; if (w) x[keyOf(s.t)] = w; else delete x[keyOf(s.t)]; saveTake({ ...t, fix: x }); }, bar = (i: number) => { for (let k = i; k < R.S.length; k++) if (R.S[k].at) return R.S[k].at!.mi + 1; return 0; }, last = (i: number) => { for (let k = i; k >= 0; k--) if (R.S[k].at) return R.S[k].at!.mi + 1; return 0; };
  return <><Head title="الريشة ضربة ضربة" sub={t.title} to={'take/' + t.id} />{t.vid ? <Replay t={t} piece={shown.piece} perf={D.perf} pages={null} maps={[]} col={col} reel={reel} onRun={run} ver={'p' + turn + R.B.sure + R.B.down + '.' + R.B.up} /> : <Sec><Note box>التسجيل غير محفوظ على هذا الجهاز، والضربات محفوظة بأوقاتها.</Note></Sec>}
    <Sec><p class="small dimt">العلامة فوق النغمة هي ما عُزف فعلاً، لا ما كُتب: المربع المفتوح هابطة، والزاوية صاعدة. النغمة البنية مرجّحة، والرمادية غير قابلة للتحديد.</p></Sec>
    <StrokeView key={t.id} D={R} time={() => reel.current?.time() || 0} running={on} dur={t.duration} now={now} play={t.vid ? (a, b) => reel.current?.play(a, b) : undefined} fix={fix} mine={(s) => !!t.fix?.[keyOf(s.t)]} film={{ n: t.hands?.look?.length || t.hands?.strokes?.length || 0, say: t.hands?.looked, look: t.vid && !looking.value ? () => lookTake(t) : undefined, busy: looking.value?.id === t.id ? looking.value.p : null, stop: enough}} label={(p) => { const a = bar(p.a), b = last(p.b); return !a ? '' : a === b ? 'المازورة ' + a : 'المازورات ' + a + ' إلى ' + b; }} note={(s) => { const e = s.at && D.perf.events.find((x) => x.mi === s.at!.mi && x.ni === s.at!.ni); return e ? noteName(e) + '، المازورة ' + (e.mi + 1) : 'ضربة ليست في النوتة'; }} /></>;
}
