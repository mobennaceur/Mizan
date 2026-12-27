/* The four pages that follow the player, side by side: the coach, the exercises, the plan and the progress. One touch leads from one to the other; the one that is open is a sign and not a button. On a wide screen the menu at the side does all this already. */
import { Icon } from './kit.tsx';
import { go } from '../nav.ts';
const L: [string, string, string][] = [['coach', 'coach', 'المدرب'], ['drills', 'dumbbell', 'التمارين'], ['plan', 'calendar', 'الخطة'], ['progress', 'chart', 'التطور']];
export const Track = ({ at }: { at: string }) => <nav class="track" aria-label="متابعتك">{L.map(([id, n, ar]) => (at === id ? <span class="on" aria-current="page"><Icon n={n} s={21} />{ar}</span> : <button type="button" onClick={() => go(id, { replace: true })}><Icon n={n} s={21} />{ar}</button>))}</nav>;
