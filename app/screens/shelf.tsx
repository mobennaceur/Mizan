/* The library that comes with the app: sheets with an open licence, found by instrument, maqam, difficulty, form and name, looked at and heard before they are taken. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Btn, Card, Empty, Find, Head, Icon, Row, Sec, Seg, count, toast } from '../ui/kit.tsx';
import { Mini, ScoreView } from '../ui/views.tsx';
import { counted, pieces, settings } from '../store.ts';
import { suggestSheets } from '../plans.ts';
import { keepSheet, mineOf, openShelf, sheetBy, shelf, shelfErr } from '../shelf.ts';
import { go, route } from '../nav.ts';
import { Transport } from '../audio/transport.ts';
import { unlock } from '../audio/core.ts';
import { curAt } from '../audio/cursor.ts';
import { ALL, INSTR, RANKS, type Instr, type Rank, type Sheet, type Shelf, type Want, choices, find, rankOf } from '../../engine/library.ts';
import { MAQAMS } from '../../engine/maqam.ts';
import { parse, performance as perform } from '../../engine/score.ts';

/** Kept while the app is open: whoever comes back from a sheet finds the list as he left it. */
const want = signal<Want>(ALL), shown = signal(24), set = (p: Partial<Want>) => { want.value = { ...want.value, ...p }; shown.value = 24; };
const RTAG = ['', 'ok', 'mid', 'bad', 'gold'], maqAr = (id: string) => MAQAMS.find((m) => m.id === id)?.ar || id, sec = (s: number) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
export const nameOf = (s: Sheet) => (/[A-Za-z]/.test(s.title) ? <bdi>{s.title}</bdi> : s.title), byOf = (b: Shelf, s: Sheet) => b.people[s.by]?.ar || '';
/** The first bars of a sheet, drawn when they come into view. */
function Thumb({ s }: { s: Sheet }) {
  const ref = useRef<HTMLSpanElement>(null), [seen, setSeen] = useState(false); useEffect(() => { const e = ref.current; if (!e || seen) return; if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; } const o = new IntersectionObserver((L) => { if (L.some((x) => x.isIntersecting)) { setSeen(true); o.disconnect(); } }, { rootMargin: '300px' }); o.observe(e); return () => o.disconnect(); }, [seen]);
  const p = useMemo(() => { if (!seen) return null; const L = s.text.split('\n'), i = L.findIndex((l) => l.startsWith('|')); return parse(L.slice(0, i + 2).join('\n')).piece; }, [seen, s.id]); return <span ref={ref} style={{ flex: 'none', width: '58px', height: '76px' }}>{p && <Mini piece={p} w={58} h={76} />}</span>;
}
function Tile({ b, s }: { b: Shelf; s: Sheet }) {
  const r = rankOf(s.level), mine = mineOf(s.id); return <div class="card tile"><button type="button" class="rowb" onClick={() => go('sheet/' + encodeURIComponent(s.id))}><Thumb s={s} /><span class="mid"><b>{nameOf(s)}</b><span class="sub">{[byOf(b, s), /[A-Za-z]/.test(s.title) ? s.mak : '', count(s.bars, 'مازورة', 'مازورتان', 'مازورات', 'مازورة')].filter(Boolean).join('، ')}</span><span class="tags" style={{ marginTop: '5px' }}><span class={'tag ' + RTAG[r]}>{RANKS[r]}</span><span class="tag">{maqAr(s.maq)}</span>{mine && <span class="tag gold">في مكتبتك</span>}</span></span></button></div>;
}
const pickOf = (label: string, value: string, all: string, L: { id: string; ar: string; n: number }[], on: (v: string) => void) => <label class="field"><span>{label}</span><select value={value} onChange={(e) => on(e.currentTarget.value)}><option value="">{all}</option>{L.map((x) => <option value={x.id}>{x.ar} ({x.n})</option>)}</select></label>;

/** Three sheets for this player, on the page of the coach. */
export function FromShelf() {
  useEffect(() => { openShelf(); }, []); const b = shelf.value, L = useMemo(() => (b ? suggestSheets(b) : []), [b, pieces.value, counted.value]); if (!b || !L.length) return null;
  return <Card title="من المكتبة الجاهزة" cls="w3" side={<Btn small kind="quiet" onClick={() => go('shelf')}>كلها</Btn>}><div>{L.map(({ s, why }) => <Row lead={<Icon n="note" />} title={nameOf(s)} sub={[byOf(b, s), maqAr(s.maq), RANKS[rankOf(s.level)]].join('، ') + '. ' + (why === 'maqam' ? 'من المقام الذي يحتاج إلى عمل أكثر عندك.' : 'قريبة من مستواك الآن.')} onClick={() => go('sheet/' + encodeURIComponent(s.id))} end={<Icon n="fwd" s={18} />} />)}</div></Card>;
}
export function ShelfScreen() {
  useEffect(() => { openShelf(); const q = route.value.q; if (q.maq || q.inst || q.rank || q.form) { want.value = { ...ALL, maq: q.maq || '', inst: (q.inst || '') as Instr | '', rank: (+(q.rank || 0) || 0) as 0 | Rank, form: q.form || '' }; shown.value = 24; go('shelf', { replace: true }); } }, []);
  const b = shelf.value, W = want.value; if (!b) return <><Head title="المكتبة الجاهزة" to="pieces" />{shelfErr.value ? <Empty icon="note" title="المكتبة غير متاحة الآن" act={<Btn icon="refresh" onClick={() => openShelf()}>حاول من جديد</Btn>}>{shelfErr.value}</Empty> : <p class="dimt center" role="status" style={{ padding: '30px' }}>تُفتح المكتبة…</p>}</>;
  const L = find(b, W), rk = choices(b, W, 'rank'), mq = choices(b, W, 'maq'), is = choices(b, W, 'inst'), fm = choices(b, W, 'form'), order = MAQAMS.map((m) => m.id), any = W.q || W.inst || W.maq || W.rank || W.form;
  return <><Head title="المكتبة الجاهزة" sub={count(b.items.length, 'مقطوعة واحدة', 'مقطوعتان', 'مقطوعات', 'مقطوعة') + ' برخصة مفتوحة'} to="pieces" />
    <div class="stack" style={{ padding: '4px var(--pad)', gap: '10px' }}><Find value={W.q} onInput={(q) => set({ q })} label="ابحث بالاسم أو الملحن أو المقام" />
      <Seg label="المستوى" value={String(W.rank)} options={[{ id: '0', ar: 'الكل' }, ...[1, 2, 3, 4].map((r) => ({ id: String(r), ar: RANKS[r] }))]} onChange={(v) => set({ rank: +v as 0 | Rank })} />
      <div class="three">{pickOf('الآلة', W.inst, 'كل الآلات', INSTR.map((x) => ({ id: x.id, ar: x.ar, n: is.find((q) => q.id === x.id)?.n || 0 })).filter((x) => x.n || x.id === W.inst), (v) => set({ inst: v as Instr | '' }))}{pickOf('المقام', W.maq, 'كل المقامات', mq.map((x) => ({ ...x, ar: maqAr(x.id) })).sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id)), (maq) => set({ maq }))}{pickOf('القالب', W.form, 'كل القوالب', Object.keys(b.forms).map((id) => ({ id, ar: b.forms[id], n: fm.find((q) => q.id === id)?.n || 0 })).filter((x) => x.n || x.id === W.form), (form) => set({ form }))}</div>
      <div class="cols"><span class="small dimt" role="status">{any ? count(L.length, 'مقطوعة واحدة', 'مقطوعتان', 'مقطوعات', 'مقطوعة') + ' بهذه الشروط' : [1, 2, 3, 4].map((r) => (rk.find((q) => q.id === String(r))?.n || 0) + ' ' + RANKS[r]).join('، ')}</span>{any && <span class="fix"><Btn small kind="quiet" onClick={() => { want.value = ALL; shown.value = 24; }}>امسح الشروط</Btn></span>}</div></div>
    {L.length ? <><div class="libg">{L.slice(0, shown.value).map((s) => <Tile key={s.id} b={b} s={s} />)}</div>{L.length > shown.value && <div class="btns" style={{ padding: '6px var(--pad) 14px' }}><Btn wide onClick={() => { shown.value += 36; }}>أظهر المزيد، بقي {L.length - shown.value}</Btn></div>}</> : <Empty icon="search" title="لا مقطوعة بهذه الشروط" act={<Btn onClick={() => { want.value = ALL; }}>أظهر كل المكتبة</Btn>}>غيّر كلمة البحث أو وسّع الشروط.</Empty>}
    <Sec><p class="small dimt">نوتات هذه المكتبة من {b.source.ar}، برخصة {b.source.licence}: تُستعمل وتُنشر لغير التجارة، مع ذكر المصدر. فيها ما توفي ملحنه قبل سبعين سنة أو أكثر، والمأثور الذي لا يُعرف ملحنه. نقلها ميزان إلى الكتابة العربية.</p></Sec></>;
}

export function SheetScreen() {
  useEffect(() => { openShelf(); }, []); const b = shelf.value, s = b && sheetBy(route.value.id), piece = useMemo(() => (s ? parse(s.text).piece : null), [s?.id]), perf = useMemo(() => (piece ? perform(piece) : null), [piece]), [all, setAll] = useState(false), [busy, setBusy] = useState(false);
  const tr = useRef<Transport | null>(null); if (!tr.current && perf && piece) tr.current = new Transport({ perf, bpm: piece.bpm, rhythm: null, click: false, countIn: false, loop: false, oud: 1 }); const T = tr.current, on = !!T?.playing.value; useEffect(() => { if (T && perf && T.s.perf !== perf) { T.stop(); T.set({ perf, bpm: piece!.bpm }); } }, [perf]); useEffect(() => () => tr.current?.stop(), []);
  if (!b) return <><Head title="المكتبة الجاهزة" to="shelf" /><p class="dimt center" role="status" style={{ padding: '30px' }}>{shelfErr.value || 'تُفتح النوتة…'}</p></>; if (!s || !piece || !perf) return <><Head title="المكتبة الجاهزة" to="shelf" /><Empty title="هذه النوتة غير موجودة" act={<Btn onClick={() => go('shelf', { replace: true })}>المكتبة الجاهزة</Btn>} /></>;
  const r = rankOf(s.level), who = b.people[s.by], mine = mineOf(s.id), short = !all && s.bars > 10, part = short ? { ...piece, measures: piece.measures.slice(0, 8) } : piece, take = async (then: (id: string) => void) => { if (busy) return; setBusy(true); try { T?.stop(); then((await keepSheet(s)).id); } finally { setBusy(false); } };
  const fact = (k: string, v: any, sub?: any) => <span><b style={{ fontSize: 'var(--t3)' }}>{v}</b>{k}{sub && <small class="dimt"> {sub}</small>}</span>;
  return <><Head title={nameOf(s)} sub={[who?.ar, who?.y].filter(Boolean).join('، ')} to="shelf" />
    <Sec><div class="btns"><Btn kind="main" icon="play" busy={busy} onClick={() => take((id) => { unlock(); go('piece/' + id + '?w=me&go=1'); })}>{mine ? 'تدرّب عليها' : 'أضفها وتدرّب عليها'}</Btn>{mine ? <Btn icon="note" onClick={() => go('card/' + mine.id)}>هي في مكتبتك</Btn> : <Btn icon="plus" onClick={() => take((id) => toast('«' + s.title + '» في مكتبتك', 5000, { ar: 'افتحها', go: () => go('card/' + id) }))}>أضفها إلى مكتبتي</Btn>}<Btn icon="video" onClick={() => take((id) => go('studio?pid=' + id))}>قيّم عزفي لها</Btn></div></Sec>
    <div class="split"><div><Sec title="النوتة" side={<Btn small icon={on ? 'stop' : 'play'} onClick={() => { unlock(); if (on) T!.stop(); else { setAll(true); T!.play(0); } }}>{on ? 'أوقفها' : 'اسمعها'}</Btn>}><div class="paper"><ScoreView piece={part} perf={perf} sp={Math.min(9, settings.value.staff)} tempo running={on} cursor={() => (T!.playing.value ? curAt(perf, T!.now()) : null)} /></div>{short && <Btn wide kind="quiet" onClick={() => setAll(true)}>أظهر المازورات الباقية، {s.bars - 8}</Btn>}</Sec></div>
      <div>
        <Sec title="عنها"><Card>{s.tr && s.tr !== s.title && <p class="small dimt"><bdi>{s.tr}</bdi></p>}{s.also && <p class="small">{s.also}.</p>}<div class="mqfacts">{fact('الصعوبة ' + s.points + ' من 100', <span class={'tag ' + RTAG[r]}>{RANKS[r]}</span>)}{fact('القالب', b.forms[s.form])}{fact('إيقاعها في الأصل', s.usul)}{fact('الميزان المكتوب', <bdi dir="ltr">{piece.meter.join('/')}</bdi>)}{fact('السرعة المكتوبة', <bdi class="num">{s.bpm}</bdi>)}{fact('المدة مع الإعادات', <bdi class="num">{sec(s.secs)}</bdi>)}</div></Card>
          <Row lead={<Icon n="maqam" />} title={'المقام: ' + s.mak + (maqAr(s.maq) !== s.mak ? '، أبعاده أبعاد ' + maqAr(s.maq) : '')} sub="المس لترى درجاته وتسمعها" onClick={() => go('maqam/' + s.maq + '?t=' + encodeURIComponent(s.on))} end={<Icon n="fwd" s={18} />} /></Sec>
        <Sec title="على أي آلة"><div class="tags">{INSTR.filter((x) => s.inst.includes(x.id)).map((x) => <span class="chip">{x.ar}</span>)}</div><p class="small dimt" style={{ marginTop: '8px' }}>محسوبة من مدى نغماتها وأرباعها.{s.inst.includes('piano') ? '' : ' فيها أرباع، فلا تُعزف كاملة على بيانو أو كيتار معتاد.'}</p></Sec>
        <Sec title="المصدر والرخصة"><p class="small">{b.source.ar}. الرخصة <a class="link" href={b.source.licenceUrl} target="_blank" rel="noopener">{b.source.licence}</a>: لغير التجارة، مع ذكر المصدر، وبالرخصة نفسها. <a class="link" href={b.source.url} target="_blank" rel="noopener">صفحة المجموعة</a></p><p class="small dimt" style={{ marginTop: '6px' }}>ما غيّره ميزان: نقلها من الكتابة التركية إلى العربية (الراست على دو، والأرباع بدل الكوما)، وكتب المعاد مرة واحدة بإشارات الإعادة. {who?.tr && who.tr !== 'Anonim' ? <>الملحن: <bdi>{who.tr}</bdi>.</> : 'لا يُعرف ملحنها.'}</p></Sec></div></div></>;
}
