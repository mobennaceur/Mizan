/* The order in which a piece is played: every bar with the signs that stand on it, the way through them step by step, and each sign open to correction. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Btn, Icon, Note, closeSheet, cx, openSheet } from './kit.tsx';
import { pieceById, savePiece } from '../store.ts';
import { unlock } from '../audio/core.ts';
import { go } from '../nav.ts';
import { type Measure, type Piece, parse, toText } from '../../engine/score.ts';
import { type Lack, type Leg, askOf, barsOf, flowOf, lacks, legsOf, passesOf, playOrder } from '../../engine/order.ts';
import { reform } from '../../engine/form.ts';
import { glyphPic } from '../../engine/figures.ts';

const Lat = ({ t }: { t: string }) => <bdi dir="ltr" class="latw">{t}</bdi>, Sign = ({ n }: { n: 'segno' | 'coda' }) => <span class="fig" aria-hidden="true" dangerouslySetInnerHTML={{ __html: glyphPic(n, 19) }} />;
/** A word of return as it stands on paper: the sign of return and the sign of the coda are drawn. */
const wordPic = (a: string): ComponentChildren => (/^segno$/i.test(a) ? <Sign n="segno" /> : /^al segno$/i.test(a) ? <span class="two"><Icon n="first" s={14} /><Sign n="segno" /></span> : /^coda$/i.test(a) ? <Sign n="coda" /> : <Lat t={a} />);
const NEED: Record<string, ComponentChildren> = { Segno: 'علامة المرجع التي يعود إليها', Fine: <>كلمة <Lat t="Fine" /></>, 'To Coda': <>موضع الخروج إلى <Lat t="Coda" /></>, Coda: <>بداية <Lat t="Coda" /></> };
const span = (q: { from: number; to: number }) => (q.from === q.to ? String(q.from + 1) : q.from + 1 + ' إلى ' + (q.to + 1)), often = (n: number) => (n === 1 ? '' : n === 2 ? ' مرتين' : ' ' + n + ' مرات');
/** The way through the piece in one line: 1 to 8 twice, 9 to 16 twice, then from the beginning to 8. */
export function orderAr(p: Piece): string {
  const L = legsOf(p.measures, p.formSegs), out: { k: string; n: number; t: string }[] = []; if (L.length === 1) return 'من أولها إلى آخرها';
  L.forEach((q) => { const k = q.from + '-' + q.to, z = out[out.length - 1], back = q.why === 'dc' || q.why === 'ds' || q.why === 'coda'; if (z && z.k === k && !back) { z.n++; return; } out.push({ k, n: 1, t: q.why === 'dc' ? 'ثم من البداية إلى ' + (q.to + 1) : q.why === 'ds' ? 'ثم من المرجع إلى ' + (q.to + 1) : q.why === 'coda' ? 'ثم الكودا ' + span(q) : (q.why === 'rep' ? 'إعادة ' : '') + span(q) }); });
  return out.slice(0, 6).map((q) => q.t + often(q.n)).join('، ') + (out.length > 6 ? '، وما بعدها' : '');
}
/** What the signs ask for and the sheet does not show. An order that was written by hand needs no word that sends back. */
const missing = (p: Piece): Lack[] => { const s = playOrder(p.measures, flowOf(p.measures)), own = p.hasForm && (!s || barsOf(s).join() !== barsOf(p.formSegs).join()); return lacks(p.measures).filter((l) => l.need !== 'Return' || !own); };
const lackAr = (l: Lack, p: Piece): ComponentChildren => { const at = 'في المازورة ' + (l.bar + 1); if (l.need === 'End') return at + ' تبدأ إعادة، ولم أجد أين تنتهي'; if (l.need === 'Return') return p.measures[l.bar].annot.some((a) => askOf(a).segno) ? <>{at} علامة المرجع، ولم أجد ما يعيد إليها: <Lat t="D.S." /> أو العلامة نفسها مرة ثانية</> : <>{at} كلمة <Lat t="Fine" />، ولم أجد ما ينتهي عندها: <Lat t="D.C." /> أو <Lat t="D.S." /> أو المرجع مرة ثانية</>; return <>{at} كلمة عودة، ولم أجد {NEED[l.need]}{l.took != null && <>، فجعلتها المازورة {l.took + 1}</>}</>; };
/** What the row about the order says under it: what is written on the sheet, or what is missing there. */
export function orderSub(p: Piece): { warn: boolean; t: ComponentChildren } {
  const l = missing(p)[0]; if (l) return { warn: true, t: <>{lackAr(l, p)}{l.took != null ? '. المس لتؤكدها' : '. المس لتحدد موضعها'}</> };
  const rep = p.measures.filter((m) => m.re).length, W = [...new Set(p.measures.flatMap((m) => m.annot.filter((a) => Object.keys(askOf(a)).length > 0)))]; if (!rep && !W.length && !p.measures.some((m) => m.annot.some(passesOf))) return { warn: false, t: 'لا علامة إعادة مقروءة. إن كانت على ورقتك فالمس وأضفها' };
  return { warn: false, t: <>{[rep ? (rep === 1 ? 'إعادة واحدة' : rep === 2 ? 'إعادتان' : rep + ' إعادات') : null, ...W.map((a) => (/^(al )?segno$/i.test(a) ? 'المرجع' : <Lat t={a} />))].filter((x, i, all) => x && all.indexOf(x) === i).map((x, i) => <>{i ? '، ' : ''}{x}</>)}. المس لتراها على المازورات وتصححها</> };
}
/** Signs that were added, in words. */
export const signsAr = (L: string[]): ComponentChildren => { const n = (k: string) => L.filter((x) => x === k).length, rep = Math.max(n('|:'), n(':|')), W = [...new Set(L.filter((x) => x !== '|:' && x !== ':|'))]; return <>{[rep ? (rep === 1 ? 'إعادة' : rep === 2 ? 'إعادتان' : rep + ' إعادات') : null, ...W.map((a) => (passesOf(a) ? 'النهاية ' + a.replace(/\.$/, '') : /segno$/i.test(a) ? 'المرجع' : /^\d+$/.test(a) ? 'سرعة جديدة ' + a : <Lat t={a} />))].filter((x, i, all) => x && all.indexOf(x) === i).map((x, i) => <>{i ? '، ' : ''}{x}</>)}</>; };
const WHY = (q: Leg): ComponentChildren => (q.why === 'rep' ? (q.time > 2 ? 'المرة ' + q.time + ': من ' : 'إعادة: من ') + span(q) : q.why === 'dc' ? <><Lat t="D.C." /> من البداية إلى {q.to + 1}{q.fine && <>، وهناك <Lat t="Fine" /></>}</> : q.why === 'ds' ? <>من المرجع في {q.from + 1} إلى {q.to + 1}{q.fine && <>، وهناك <Lat t="Fine" /></>}</> : q.why === 'coda' ? <><Lat t="Coda" /> {span(q)}</> : q.why === 'end' ? 'النهاية التالية: ' + span(q) : (q.why === 'on' ? 'ثم ' : 'من ') + span(q));
const ICON: Record<Leg['why'], string> = { start: 'play', rep: 'loop', dc: 'first', ds: 'first', coda: 'fwd', end: 'fwd', on: 'fwd' };
const BACK = ['D.C.', 'D.C. al Fine', 'D.C. al Coda', 'al Segno', 'D.S. al Fine', 'D.S. al Coda'], HERE = ['Segno', 'Fine', 'To Coda', 'Coda'], SAY: Record<string, string> = { 'al Segno': 'عُد إلى المرجع', Segno: 'المرجع' };

export function Order({ id, at }: { id: string; at?: number }) {
  const r = pieceById(id), p = r ? parse(r.text).piece : null, [sel, setSel] = useState<number | null>(at ?? null), [lit, setLit] = useState<Leg | null>(null); if (!r || !p) return null;
  const M = p.measures, L = legsOf(M, p.formSegs), lack = missing(p), m = sel == null ? null : M[sel], has = (a: string) => !!m?.annot.includes(a), end = m?.annot.map(passesOf).find(Boolean)?.join('.') || '';
  const change = (f: (m: Measure) => void) => { const now = pieceById(id)!, q = parse(now.text).piece, b = q.measures[sel!]; if (!b) return; f(b); reform(q); setLit(null); savePiece({ ...now, text: toText(q), doubts: (now.doubts || []).filter((d) => !(d.kind === 'word' && d.bar === sel)) }); };
  const word = (a: string, of: string[]) => change((b) => { const on = b.annot.includes(a); b.annot = b.annot.filter((x) => !of.includes(x)); if (!on) b.annot.push(a); }), chip = (a: string, of: string[]) => <button type="button" class={cx('chip', has(a) && 'on')} aria-pressed={has(a)} aria-label={(SAY[a] || '') + ' ' + a} onClick={() => word(a, of)}>{SAY[a] ? <>{wordPic(a)}{SAY[a]}</> : wordPic(a)}</button>;
  return <div class="stack order"><p class="small dimt">هكذا قرأ ميزان علامات الإعادة والعودة، وهكذا يعزفها ويقيّم عليها. المس مازورة لتضيف علامة أو تزيلها.</p>
    {lack.length > 0 && <Note kind="warn" box>{lack.map((l) => <span class="ln">{lackAr(l, p)}{l.took != null && '. إن كانت في غيرها فحددها'}.</span>)}<span class="ln">المس المازورة التي فيها الناقص، ثم اختره من الأسفل.{lack.some((l) => l.need === 'End' || l.need === 'Return') && ' وإن كان في صفحة أخرى فأضف المقطوعة من جديد، واختر صور صفحاتها معاً.'}</span></Note>}
    <div class="omap" role="group" aria-label="المازورات وعلاماتها">{M.map((b, i) => { const W = b.annot.filter((a) => passesOf(a) || Object.keys(askOf(a)).length); return <button type="button" class={cx('ob', sel === i && 'on', lit && i >= lit.from && i <= lit.to && 'lit', b.rs && 'rs', b.re && 're', (b.dbl || b.fin) && !b.re && 'dbl')} aria-pressed={sel === i} aria-label={'المازورة ' + (i + 1) + [b.rs ? '، بداية إعادة' : '', b.re ? '، نهاية إعادة' : '', ...W.map((a) => '، ' + (SAY[a] || a))].join('')} onClick={() => { unlock(); setSel(sel === i ? null : i); }}><span class="w">{W.map(wordPic)}</span><b>{i + 1}</b></button>; })}</div>
    {m && <div class="opick"><b>المازورة {sel! + 1}</b><div class="tags"><button type="button" class={cx('chip', m.rs && 'on')} aria-pressed={m.rs} onClick={() => change((b) => { b.rs = !b.rs; })}><i class="rsign open" aria-hidden="true" />بداية إعادة</button><button type="button" class={cx('chip', m.re && 'on')} aria-pressed={m.re} onClick={() => change((b) => { b.re = !b.re; })}><i class="rsign shut" aria-hidden="true" />نهاية إعادة</button></div>
      <div class="tags">{HERE.map((a) => chip(a, [a]))}</div><div class="tags">{BACK.map((a) => chip(a, [...BACK, 'D.S.']))}</div>
      <div class="tags">{['1', '2', '3'].map((k) => <button type="button" class={cx('chip', end === k && 'on')} aria-pressed={end === k} onClick={() => change((b) => { b.annot = b.annot.filter((x) => !passesOf(x)); if (end !== k) b.annot.unshift(k + '.'); })}>النهاية {k}</button>)}</div></div>}
    <div><h3 class="big">يُعزف هكذا</h3><ol class="way">{L.map((q) => <li><button type="button" class={cx(lit === q && 'on')} onClick={() => setLit(q)}><Icon n={ICON[q.why]} s={18} /><span>{WHY(q)}</span></button></li>)}</ol></div>
    <div class="btns"><Btn kind="main" icon="play" onClick={() => { unlock(); closeSheet(); go('piece/' + id + '?w=app&go=1'); }}>اسمعها بهذا الترتيب</Btn><Btn kind="quiet" onClick={closeSheet}>تم</Btn></div></div>;
}
export const openOrder = (id: string, at?: number) => openSheet('ترتيب العزف', () => <Order id={id} at={at} />, { full: true });
