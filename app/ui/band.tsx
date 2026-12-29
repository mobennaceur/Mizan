import { Toggle, cx, toast } from './kit.tsx';
import { setSettings, settings } from '../store.ts';
import type { Cue, Transport } from '../audio/transport.ts';
import { DRESS, type Dress, fixed } from '../../engine/drummer.ts';
import { CUES, VARS } from '../../engine/takht.ts';

const move = (e: KeyboardEvent) => { const b = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')], i = b.indexOf(document.activeElement as HTMLElement), d = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? -1 : 0; if (d && i >= 0) { e.preventDefault(); const n = b[(i + d + b.length) % b.length]; n.focus(); n.click(); } };
/** How the section plays: the written strokes alone, growing by itself with the phrases, or one of its four variations that stays. T: the player that sounds; a lamp then stands on the variation that is heard at this moment. */
export function DressSeg({ T, bare }: { T?: Transport; /** the page has its own place for the choice of a rich beginning */ bare?: boolean }) {
  const d = settings.value.dress, v = fixed(d), now = T?.playing.value ? T.plays.value : null, put = (x: Dress) => setSettings({ dress: x }), opt = (id: string, on: boolean, lit: boolean, ar: any, label: string, f: () => void) => <button key={id} type="button" role="radio" aria-checked={on} aria-label={label} tabIndex={on ? 0 : -1} class={cx(on && 'on', lit && 'lit')} onClick={f}>{ar}</button>;
  return <div><p class="small dimt" style={{ marginBottom: '6px' }}>كيف تعزف الفرقة؟</p><div class="vars" role="radiogroup" aria-label="عزف الفرقة" onKeyDown={move}>{opt('0', d === 0, d === 0 && !!T?.playing.value, 'الهيكل', 'الهيكل', () => put(0))}{opt('a', d === 1 || d === 2, false, 'يتدرّج', 'يتدرّج', () => put(d === 2 ? 2 : 1))}{VARS.map((x) => opt('v' + x.id, v === x.id, !!now && now.part !== 'end' && now.v === x.id, x.id, x.ar, () => put((10 + x.id) as Dress)))}</div>
    <p class="small dimt" style={{ marginTop: '6px' }}>{v ? VARS[v - 1].ar + '، ' + VARS[v - 1].sub : DRESS.find((x) => x.id === d)!.sub}.</p>{!bare && <Rich />}</div>;
}
/** Growing by itself: from the calm variation, or from the rich ones at once. */
export const Rich = () => { const d = settings.value.dress; return d === 1 || d === 2 ? <Toggle on={d === 2} label="غني من البداية" onChange={(x) => setSettings({ dress: x ? 2 : 1 })} /> : null; };
/** What is asked of the section once: it is played in its place, and the word says whether it waits or sounds. begin: starts the rhythm. */
export function Cues({ T, begin }: { T: Transport; begin: () => void }) {
  const on = T.playing.value, want = T.asked.value, now = on ? T.plays.value : null, ask = (c: Cue) => { if (on) { T.cue(c); return; } if (c !== 'intro') { toast('شغّل الإيقاع أولاً، ثم اطلبها.'); return; } T.cue('intro'); begin(); };
  return <div><div class="cues" role="group" aria-label="اطلب من الفرقة">{CUES.map((c) => <button key={c.id} type="button" aria-pressed={want === c.id} aria-label={c.ar} aria-disabled={(!on && c.id !== 'intro') || undefined} class={cx(want === c.id && 'wait', now?.part === c.id && 'lit')} onClick={() => ask(c.id)}>{c.ar}</button>)}</div><p class="small dimt" aria-live="polite" style={{ marginTop: '6px', minHeight: '1.6em' }}>{want ? CUES.find((c) => c.id === want)!.ar + ' تنتظر مكانها في الدورة. المسها ثانية لتلغيها.' : now && now.part !== 'go' ? CUES.find((c) => c.id === now.part)!.ar + ': ' + CUES.find((c) => c.id === now.part)!.sub + '.' : on ? 'اطلب قفلة أو سكتة أو ختاماً، فتأتي في مكانها من الدورة.' : 'المقدمة تبدأ بالإيقاع. القفلة والسكتة والختام وهو يعزف.'}</p></div>;
}
