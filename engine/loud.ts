/* How loud every written note is. A sign counts from where it is printed on: whoever comes back to a bar plays it as loud as the sheet says there, not as loud as he was before the jump.
   A hairpin leads somewhere: to the sign of loudness at its end, or, without one, a step up or down. */
import { type Dyn, type Hair, type Measure, barTicksOf } from './score.ts';
import { passesOf } from './order.ts';

export const LEVEL: Partial<Record<Dyn, number>> = { pp: 0.42, p: 0.6, mp: 0.78, mf: 0.95, f: 1.2, ff: 1.45 };
const STEP = 1.35, SOFT = 0.42, HARD = 1.45, FAR = 4;
interface At { mi: number; ni: number; t: number; dyn?: Dyn; hair?: Hair }
function flat(ms: Measure[]): At[] { const L: At[] = []; let t = 0; ms.forEach((m, mi) => { let x = t; m.notes.forEach((n, ni) => { if (n.kind === 'n') L.push({ mi, ni, t: x, dyn: n.dyn, hair: n.hair }); x += n.ticks; }); t += m.ticks || barTicksOf(m.meter); }); return L; }
/** The note a hairpin leads to: the next sign, or its written end. One that has neither, as in what was read before the ends were, ends with its bar. */
function endOf(L: At[], i: number): number {
  const said = (q: At) => !!q.dyn || !!q.hair; let j = i + 1; while (j < L.length && !said(L[j]) && L[j].mi - L[i].mi <= FAR) j++; if (j < L.length && said(L[j]) && (L[j].dyn || L[j].hair !== L[i].hair)) return L[j].hair === 'eh' && !L[j].dyn && L[j + 1]?.dyn ? j + 1 : j; // a sign right behind the end is what it leads to
  let e = i; while (e + 1 < Math.min(j, L.length) && L[e + 1].mi === L[i].mi) e++; return e > i ? e : Math.min(i + 1, L.length - 1);
}

export interface Hairpin { k: 'cr' | 'de'; from: [number, number]; to: [number, number]; /** something stands under its last note, so it stops before that note */ short: boolean }
/** The hairpins of a sheet with both their ends, for the hand that draws them. */
export function hairpins(ms: Measure[]): Hairpin[] { const L = flat(ms); return L.flatMap((q, i): Hairpin[] => { if (!q.hair || q.hair === 'eh') return []; const z = L[endOf(L, i)]; return [{ k: q.hair, from: [q.mi, q.ni], to: [z.mi, z.ni], short: z !== q && (!!z.dyn || z.hair === 'cr' || z.hair === 'de') }]; }); }

/** The loudness of each note, bar by bar, against the ordinary one, which is 1. */
export function loudness(ms: Measure[]): number[][] {
  const L = flat(ms), out = ms.map((m) => m.notes.map(() => 1)), part = (mi: number) => mi > 0 && (ms[mi].rs || ms[mi - 1].re || ms[mi - 1].dbl || ms[mi - 1].fin);
  // base: what the sheet says. now: what hairpins made of it. back: the note at which a wave is over. open: a hairpin made it so, and the next part begins as the sheet says
  let base = 1, now = 1, back = -1, open = false, bar = -1, first: [number, number, number, boolean] = [1, 1, -1, false];
  for (let i = 0; i < L.length; i++) {
    const { mi, ni, dyn, hair } = L[i], set = dyn === 'fp' ? LEVEL.p : dyn && LEVEL[dyn];
    // a second ending goes on from where the first one did
    for (; bar < mi; bar++) { const n = ms[bar + 1].annot.map(passesOf).find(Boolean); if (n?.includes(1)) first = [base, now, back, open]; else if (n) [base, now, back, open] = first; if (open && part(bar + 1)) { now = base; open = false; } }
    if (i === back) { now = base; back = -1; } if (set) { base = now = set; back = -1; open = false; }
    if (hair === 'cr' || hair === 'de') {
      const up = hair === 'cr', j = endOf(L, i), z = L[j], own = i !== j && z.dyn ? LEVEL[z.dyn] : undefined; back = -1; open = false; if (up ? now > base : now < base) now = base; // a second one of its kind starts from what the sheet says
      const v0 = now, to = own && (up ? own > now : own < now) ? own : up ? Math.min(HARD, Math.max(now, now * STEP)) : Math.max(SOFT, now / STEP), T = Math.max(1, z.t - L[i].t); for (let k = i; k < Math.max(j, i + 1); k++) out[L[k].mi][L[k].ni] = v0 * (to / v0) ** ((L[k].t - L[i].t) / T);
      now = to; if (j === i) continue; const more = !!z.dyn || z.hair === 'cr' || z.hair === 'de'; if (!more) out[z.mi][z.ni] = now;
      if (!own) { // what was reached stays until the next sign or the next part. When the next sign is a hairpin of the same kind, each of them is a wave of its own, and the bar it leads into is the last to keep it
        let k = more ? j : j + 1; while (k < L.length && !L[k].dyn && (!L[k].hair || L[k].hair === 'eh')) k++; const goal = L[j + 1]?.mi === z.mi ? j : Math.min(j + 1, L.length - 1);
        open = true; if (k < L.length && !L[k].dyn && L[k].hair === hair) { let r = goal; while (r < k && L[r].mi === L[goal].mi) r++; back = r; } }
      i = more ? j - 1 : j; continue;
    }
    out[mi][ni] = now;
  }
  return out;
}
