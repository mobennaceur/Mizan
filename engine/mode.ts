/* Which maqam is it? Works on held notes, from a written piece or from a recording. Nothing is decided from a few pitches: every maqam on every possible resting note
   is weighed by five things a listener uses, and the answer is a list with a probability for each, together with what speaks for it and against it.
   The weights were set on 154 labelled Arabic recordings and checked on others (docs/MAQAM.md). */
import { AJNAS, MAQAMS, type MaqamInfo, type SysId, jinsById, scale } from './maqam.ts';

/** A held note. Times are beats for a score and seconds for a recording; c is in cents above MIDI note 0. */
export interface Tone { t: number; d: number; c: number; /** silence after it */ rest: number; at?: { mi: number; ni: number; /** in the last bar of a part */ end?: boolean } }
export interface Form { m: MaqamInfo; up: number[]; down: number[]; /** every pitch the maqam uses: cents above the tonic, share of the time, degree 1..7 (0 = only visited) */ deg: { c: number; w: number; h: number; i: number; v?: 'u' | 'd' }[]; rest: { c: number; w: number; h: number }[] }
/** Percent of the time spent on each degree, and of the places of rest: measured on the labelled recordings, helped by written pieces where recordings are few. */
export const SHARE: Record<string, number[]> = { rast: [25, 11, 14, 13, 18, 10, 10], suznak: [17, 11, 16, 15, 22, 11, 8], nairuz: [17, 11, 15, 15, 21, 10, 11], mahur: [21, 12, 15, 13, 19, 9, 9], bayati: [20, 14, 19, 20, 11, 8, 9], husayni: [18, 9, 13, 19, 21, 10, 11], muhayyar: [26, 11, 14, 17, 12, 8, 12], shuri: [17, 11, 16, 22, 14, 10, 10], saba: [20, 17, 27, 16, 6, 7, 7], zamzam: [23, 11, 20, 11, 14, 9, 11], hijaz: [24, 12, 14, 19, 12, 9, 10], hijazkar: [26, 10, 10, 13, 18, 13, 10], zanjaran: [29, 12, 11, 15, 9, 11, 13], nahawand: [19, 12, 16, 14, 20, 9, 9], murassa: [27, 14, 14, 17, 11, 8, 8], ushaq: [19, 11, 14, 14, 23, 9, 10], nikriz: [19, 12, 13, 12, 24, 9, 10], nawaathar: [19, 11, 15, 12, 25, 11, 8], atharkurd: [20, 11, 14, 12, 23, 11, 10], ajam: [23, 16, 17, 12, 14, 9, 9], shawqafza: [23, 17, 11, 11, 19, 8, 12], jiharkah: [23, 18, 19, 12, 14, 7, 8], kurd: [25, 13, 14, 16, 13, 10, 10], lami: [15, 14, 19, 33, 9, 6, 4], sikah: [22, 13, 25, 12, 12, 10, 5], huzam: [18, 14, 22, 12, 13, 12, 9], iraq: [23, 14, 23, 14, 11, 10, 6], bastanikar: [12, 11, 21, 16, 22, 12, 6], mustaar: [23, 10, 30, 13, 11, 9, 4] };
export const RESTS: Record<string, number[]> = { rast: [39, 8, 10, 9, 23, 6, 5], suznak: [30, 7, 11, 9, 28, 8, 7], nairuz: [30, 7, 9, 10, 28, 5, 12], mahur: [43, 5, 7, 7, 28, 5, 4], bayati: [32, 9, 16, 24, 6, 5, 8], husayni: [29, 5, 7, 19, 29, 4, 6], muhayyar: [45, 4, 9, 19, 10, 4, 9], shuri: [31, 7, 12, 28, 10, 6, 8], saba: [32, 11, 29, 15, 4, 6, 4], zamzam: [45, 4, 23, 5, 10, 6, 7], hijaz: [34, 8, 10, 24, 9, 6, 9], hijazkar: [35, 7, 7, 12, 24, 9, 6], zanjaran: [49, 8, 7, 15, 7, 5, 8], nahawand: [30, 9, 13, 13, 24, 4, 8], murassa: [55, 7, 7, 21, 5, 3, 3], ushaq: [36, 6, 7, 8, 32, 5, 6], nikriz: [33, 8, 8, 8, 30, 5, 8], nawaathar: [32, 7, 10, 6, 31, 7, 5], atharkurd: [35, 5, 13, 7, 29, 7, 5], ajam: [36, 11, 15, 6, 19, 8, 5], shawqafza: [38, 12, 6, 6, 24, 5, 8], jiharkah: [34, 15, 17, 5, 20, 6, 3], kurd: [41, 7, 12, 17, 11, 5, 7], lami: [24, 5, 13, 46, 6, 5, 2], sikah: [36, 6, 32, 7, 8, 8, 3], huzam: [29, 10, 26, 7, 10, 11, 7], iraq: [39, 8, 27, 7, 7, 10, 2], bastanikar: [20, 9, 25, 12, 22, 9, 3], mustaar: [36, 5, 40, 5, 6, 7, 2] };
const BASE = [21, 12, 15, 13, 13, 9, 9];
export const mod = (x: number) => ((x % 1200) + 1200) % 1200;
/** Signed distance between two pitches with octaves folded, -600..600. */
export const gap = (a: number, b: number) => { const d = mod(a - b); return d > 600 ? d - 1200 : d; };
/** The maqamat that differ by their intervals or by their path; the same intervals on another tonic are one entry. */
export const KINDS = MAQAMS.filter((m) => !['shadd', 'shahnaz', 'rahat', 'kurdc', 'tarz'].includes(m.id)).map((m) => (m.family === 'صبا' ? { ...m, up: m.down!, down: undefined } : m)); // a saba is told by its seven degrees; tarznawin stands under the kurd that visits the same hijaz

/** Half the width of the zone a degree is played in, in cents: narrow for the resting note, the fourth and the fifth, wide for the neutral degrees and the hijaz. */
const zone = (c: number) => { const k = ((c % 100) + 100) % 100; return k > 30 && k < 70 ? 16 : Math.abs(c) < 1 || Math.abs(c - 500) < 14 || Math.abs(c - 702) < 14 ? 5 : 11; };
export function formOf(m: MaqamInfo, sys: SysId, share: Record<string, number[]> = SHARE, restShare: Record<string, number[]> = RESTS): Form {
  const up = scale(m, 'up', sys).slice(0, 7).map((x) => x.cents), down = scale(m, 'down', sys).slice(0, 7).map((x) => x.cents), deg: Form['deg'] = [], S = share[m.id] || BASE.map((x, i) => (i === m.ghammaz - 1 ? x + 6 : x)), all = S.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 7; i++) { const w = (0.93 * S[i]) / all; if (Math.abs(up[i] - down[i]) < 12) deg.push({ c: up[i], w, h: zone(up[i]), i: i + 1 }); else deg.push({ c: up[i], w: w / 2, h: zone(up[i]), i: i + 1, v: 'u' }, { c: down[i], w: w / 2, h: zone(down[i]), i: i + 1, v: 'd' }); }
  const extra: number[] = []; for (const [id, d, n] of m.visits) { const j = jinsById(id), b = d >= 8 ? 1200 : up[d - 1]; for (let k = 0; k < n; k++) { const c = mod(b + j.c[sys][k]); if (!deg.some((x) => Math.abs(gap(x.c, c)) < 35) && !extra.some((x) => Math.abs(gap(x, c)) < 35)) extra.push(c); } }
  extra.forEach((c) => deg.push({ c, w: 0.045 / extra.length, h: 14, i: 0 }));
  const Z = restShare[m.id] || [50, 3, 3, 3, 3, 3, 3].map((x, i) => (i === m.ghammaz - 1 ? 22 : i + 1 === m.second ? 8 : x)), zs = Z.reduce((x, y) => x + y, 0), rest = deg.filter((x) => x.i).map((x) => ({ c: x.c, h: x.h, w: ((x.v ? 0.5 : 1) * 0.95 * Z[x.i - 1]) / zs })); return { m, up, down, deg, rest };
}
const S2 = Math.SQRT2, erf = (x: number) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y; };
/** Density of a note around a degree: flat inside the zone, falling off outside it. */
const pdf = (x: number, h: number, s: number) => (erf((x + h) / (s * S2)) - erf((x - h) / (s * S2))) / (4 * h);
/** How much better than chance a set of pitches explains a note, in nats. */
const lift = (c: number, D: { c: number; w: number; h: number }[], s: number, eps: number) => { let p = eps / 1200; for (const x of D) { const z = gap(c, x.c); if (Math.abs(z) < x.h + 4 * s) p += x.w * pdf(z, x.h, s); } return Math.log(p * 1200); };

/** How far a note is a place of rest: held longer than its neighbours, followed by silence, or the last one. 0..1 */
export function restOf(T: Tone[]): number[] {
  const n = T.length; return T.map((x, i) => { const near = T.slice(Math.max(0, i - 12), i + 13).map((y) => y.d).sort((a, b) => a - b), med = near[near.length >> 1] || x.d, long = Math.min(1, Math.max(0, (x.d + 0.7 * Math.min(x.rest, 2 * med)) / med - 1.4) / 2.6); return i === n - 1 ? Math.max(0.8, long) : long; });
}
export interface Cand { form: Form; tau: number; f: number[]; z: number; p: number }
export const FEATURES = ['fit', 'rest', 'last', 'home', 'open', 'prior', 'root', 'parts', 'close', 'alien', 'absent'];
/** Weights of the features: for a recording (set on Arabic recordings) and for a written piece (set on every third of 1700 written pieces, the others kept for the test). */
const HEARD = [6.9, 2, 2.5, 0.22, 0.3, 0.6, 0, 0.6, 0.85, 1, 0.42], WRITTEN = [6, 1.9, 8.2, 0.46, 0.35, 1, 0.8, 2.1, 1.25, 0.46, 0.4];
export let WEIGHTS = HEARD;
export const setWeights = (w: number[]) => { WEIGHTS = w; };
const PRIOR: Record<string, number> = { bayati: 1, rast: 1, hijaz: 1, nahawand: 1, kurd: 1, saba: 0.8, ajam: 0.9, huzam: 0.8, sikah: 0.4, hijazkar: 0.6, suznak: 0.5, shuri: 0.5, husayni: 0.5, nikriz: 0.5, nawaathar: 0.5, jiharkah: 0.35, mahur: 0.3, zanjaran: 0.3, shawqafza: 0.3, lami: 0.3, iraq: 0.2, bastanikar: 0.25, nairuz: 0.2, mustaar: 0.15, murassa: 0.2, zamzam: 0.2, ushaq: 0.2, atharkurd: 0.15, muhayyar: 0.3 };

/** Places the notes may rest on: the strong pitches of the piece, folded into one octave. */
export function tonics(T: Tone[], R: number[], exact: boolean): number[] {
  const h = new Float64Array(240), add = (c: number, w: number) => { const b = mod(c) / 5; for (let j = -5; j <= 5; j++) h[(((Math.round(b) + j) % 240) + 240) % 240] += w * Math.exp(-0.5 * ((j * 5) / 11) ** 2); };
  const cap = T.map((x) => x.d).sort((a, b) => a - b)[Math.floor(T.length * 0.9)] || 1; T.forEach((x, i) => add(x.c, Math.min(x.d, cap) * (1 + 2 * R[i]))); const mx = Math.max(...h), P: [number, number][] = [];
  for (let i = 0; i < 240; i++) { const a = h[(i + 239) % 240], b = h[(i + 1) % 240]; if (h[i] > a && h[i] >= b && h[i] > 0.05 * mx) { const den = a - 2 * h[i] + b, off = exact ? 0 : den < 0 ? (0.5 * (a - b)) / den : 0; P.push([mod(5 * (i + off)), h[i]]); } }
  return P.sort((a, b) => b[1] - a[1]).slice(0, 14).map((x) => x[0]);
}
const FORMS = new Map<string, Form[]>(); export const formsFor = (sys: SysId): Form[] => { let F = FORMS.get(sys); if (!F) FORMS.set(sys, (F = KINDS.map((m) => formOf(m, sys)))); return F; };

/** Every maqam on every likely resting note, best first. */
export function weigh(T: Tone[], o: { sys?: SysId; exact?: boolean; forms?: Form[]; taus?: number[]; written?: boolean } = {}): Cand[] {
  if (!T.length) return []; const sys = o.sys || 'mashriq', F = o.forms || formsFor(sys), s = o.exact ? 8 : 18, R = restOf(T), taus = o.taus || tonics(T, R, !!o.exact), cap = 4 * (T.map((x) => x.d).sort((a, b) => a - b)[T.length >> 1] || 1), W = T.map((x) => Math.min(x.d, cap)), all = W.reduce((a, b) => a + b, 0), Rs = R.reduce((a, b) => a + b, 0) || 1, last = T[T.length - 1], med = cap / 4, sureEnd = Math.min(1, Math.max(0.25, (last.d + Math.min(last.rest, med)) / (2 * med))), out: Cand[] = [];
  const end = T[0].t + (last.t + last.d - T[0].t) * 0.2, first = T.filter((x) => x.t <= end), fw = first.reduce((a, x) => a + Math.min(x.d, cap), 0) || 1, enough = Math.min(1, T.length / 60);
  const legs = pathOf(T, { sys, exact: o.exact, taus }), LD = legs.map((g) => { let d = 0; for (let i = g.a; i <= g.b; i++) d += W[i] / all; return d; }), like = (a: string, b: string) => a === b || (a === 'ajam' && b === 'jiharkah') || (a === 'jiharkah' && b === 'ajam');
  for (const tau of taus) {
    // the octave of the resting note: the one the long notes near it stand in
    let oct = 0, ow = 0; const O = new Map<number, number>(); T.forEach((x, i) => { if (Math.abs(gap(x.c, tau)) < 60) { const k = Math.round((x.c - tau) / 1200); O.set(k, (O.get(k) || 0) + W[i] * (1 + 2 * R[i])); } }); O.forEach((w, k) => { if (w > ow * (k < oct ? 0.5 : 1.6)) { ow = w; oct = k; } }); const base = tau + 1200 * oct, height = first.reduce((a, x) => a + ((x.c - base) / 1200) * (Math.min(x.d, cap) / fw), 0);
    const home = T.reduce((a, x, i) => a + (Math.abs(gap(x.c, tau)) < 45 ? R[i] : 0), 0) / Rs;
    for (const form of F) {
      let fit = 0, rest = 0; T.forEach((x, i) => { const c = x.c - tau; fit += (W[i] / all) * lift(c, form.deg, s, 0.03); if (R[i] > 0.02) rest += (R[i] / Rs) * lift(c, form.rest, s, 0.08); });
      const want = form.m.open === 'low' ? 0.2 : form.m.open === 'mid' ? 0.42 : 0.85, open = -Math.min(2, ((height - want) / 0.3) ** 2 / 2);
      const P = [...form.m.up, ...(form.m.down || [])].map(([j, d]) => [j, d >= 8 ? 0 : form.up[d - 1]] as const), V = form.m.visits.map(([j, d]) => [j, d >= 8 ? 0 : form.up[d - 1]] as const), r0 = form.m.up[0][0]; let root = 0, parts = 0; legs.forEach((g, i) => { if (Math.abs(gap(g.tau, tau)) < 45 && like(g.jins, r0)) { root += LD[i]; parts += LD[i]; } else if (P.some(([j, c]) => like(g.jins, j) && Math.abs(gap(g.tau - tau, c)) < 45)) parts += LD[i]; else if (V.some(([j, c]) => like(g.jins, j) && Math.abs(gap(g.tau - tau, c)) < 45)) parts += 0.5 * LD[i]; });
      // notes that the maqam does not have count one by one, however short; so do the degrees of its first jins that never come
      let alien = 0; const got = new Uint8Array(8); T.forEach((x) => { let b = 99, bi = 0; for (const q of form.deg) if (q.i) { const z = Math.abs(gap(x.c - tau, q.c)) - q.h; if (z < b) { b = z; bi = q.i; } } if (b < (o.exact ? 14 : 30)) { if (got[bi] < 9) got[bi]++; } else alien += Math.min(1, x.d / med) * (V.length && form.deg.some((q) => !q.i && Math.abs(gap(x.c - tau, q.c)) < 34) ? 0.5 : 1); }); let absent = 0; const g0 = form.m.up[0][2]; for (let i = 2; i <= Math.min(g0, 5); i++) if (got[i] < 2) absent += got[i] ? 0.5 : 1;
      const e = legs[legs.length - 1], close = e && Math.abs(gap(e.tau, tau)) < 45 && like(e.jins, r0) ? 1 : 0;
      out.push({ form, tau, f: [fit * enough, rest * enough, Math.abs(gap(last.c, tau)) < 45 ? sureEnd : 0, home, open, Math.log(PRIOR[form.m.id] ?? 0.3), root, parts, close, -Math.log2(1 + alien), -absent], z: 0, p: 0 });
    }
  }
  return grade(out, o.written ? WRITTEN : WEIGHTS);
}
export function grade(C: Cand[], w = WEIGHTS): Cand[] { let m = -1e9; for (const c of C) { c.z = c.f.reduce((a, x, i) => a + x * w[i], 0); if (c.z > m) m = c.z; } let s = 0; for (const c of C) { c.p = Math.exp(c.z - m); s += c.p; } for (const c of C) c.p /= s; return C.sort((a, b) => b.p - a.p); }

/** How much of a recording falls between its own degrees: next to nothing for one oud, a tenth and more for a band. The path trusts a foreign note accordingly. */
export function stray(T: Tone[]): number {
  const h = new Float64Array(240), W = T.map((x) => Math.min(x.d, 0.8)); T.forEach((x, i) => { const b = Math.round(mod(x.c) / 5); for (let j = -5; j <= 5; j++) h[(((b + j) % 240) + 240) % 240] += W[i] * Math.exp(-0.5 * ((j * 5) / 11) ** 2); }); const mx = Math.max(...h), P: number[] = []; for (let i = 0; i < 240; i++) if (h[i] > h[(i + 239) % 240] && h[i] >= h[(i + 1) % 240] && h[i] > 0.06 * mx) P.push(i * 5);
  let far = 0, all = 0; T.forEach((x, i) => { all += W[i]; if (P.every((p) => Math.abs(gap(x.c, p)) > 25)) far += W[i]; }); return far / (all || 1);
}

/* ---------- the path through the ajnas ---------- */
/** How often each jins turns up in the maqamat of the table, common maqamat counting more. A change goes to a common jins sooner than to a rare one. */
export const COMMON: Record<string, number> = (() => { const W: Record<string, number> = {}; for (const m of KINDS) { const p = PRIOR[m.id] ?? 0.3; [...m.up, ...(m.down || [])].forEach(([j]) => { W[j] = (W[j] || 0) + p; }); m.visits.forEach(([j]) => { W[j] = (W[j] || 0) + 0.6 * p; }); } const t = Object.values(W).reduce((a, b) => a + b, 0); for (const j of AJNAS) W[j.id] = Math.max(0.004, (W[j.id] || 0) / t); return W; })();
export interface Leg { jins: string; tau: number; a: number; b: number; /** 0..1, how sure this jins is against every other reading of the same notes */ p: number; /** the second reading */ or?: { jins: string; tau: number; p: number } }
interface St { j: string; tau: number; D: { c: number; w: number; h: number }[]; bias: number }
const BELOW = [-200, -150, -100];
function statesFor(taus: number[], sys: SysId, bias: (j: string, tau: number) => number): St[] {
  const out: St[] = []; for (const j of AJNAS) { const c = j.c[sys], g = j.id === 'sikah' || j.id === 'mustaar' || j.id === 'saba' || j.id === 'zamzam' ? 2 : ['bayati', 'hijaz', 'kurd'].includes(j.id) ? 3 : 4, top = Math.min(c.length - 1, g); for (const tau of taus) { const D = c.slice(0, top + 1).map((x, i) => ({ c: x, h: zone(x), w: i === 0 ? 0.27 : i === top ? 0.2 : 0.4 / Math.max(1, top - 1) })); if (c.length - 1 > top) D.push({ c: c[top + 1], h: zone(c[top + 1]), w: 0.04 }); if (j.id === 'saba' || j.id === 'zamzam') D[1].w = 0.2, D[2].w = 0.24, D.push({ c: c[3], h: 12, w: 0.18 }); BELOW.forEach((x) => D.push({ c: x, h: 10, w: 0.02 })); out.push({ j: j.id, tau, D, bias: bias(j.id, tau) }); } } return out;
}
/** Follows the melody from jins to jins. A change costs something, less after a rest; bias favours the ajnas that belong to the maqam already found. */
export function pathOf(T: Tone[], o: { sys?: SysId; exact?: boolean; taus?: number[]; bias?: (j: string, tau: number) => number; cost?: number; /** how often a note may be foreign to every jins: high for a band, low for one oud */ floor?: number; /** how likely a change goes to this jins on this note, any scale */ enter?: (j: string, tau: number) => number } = {}): Leg[] {
  const n = T.length; if (n < 3) return []; const sys = o.sys || 'mashriq', s = o.exact ? 8 : 18, R = restOf(T), taus = o.taus || tonics(T, R, !!o.exact), S = statesFor(taus, sys, o.bias || (() => 0)), K = S.length, med = T.map((x) => x.d).sort((a, b) => a - b)[n >> 1] || 1, E: Float64Array[] = [];
  for (const [i, x] of T.entries()) { const w = Math.min(2.2, Math.max(0.4, x.d / med)) * 0.75; E.push(Float64Array.from(S, (q) => w * lift(x.c - q.tau, q.D, s, o.floor ?? 0.04) + q.bias * 0.12 + (R[i] > 0.4 && Math.abs(gap(x.c, q.tau)) < 45 ? 0.9 * R[i] : 0))); }
  const go = S.map((q) => (o.enter ? o.enter(q.j, q.tau) : 1)), gs = go.reduce((a, b) => a + b, 0), pri = go.map((x) => Math.log(x / gs + 1e-9)), plus = (A: Float64Array) => { const q = new Float64Array(K); for (let k = 0; k < K; k++) q[k] = A[k] + pri[k]; return q; };
  const cost = (i: number) => (o.cost ?? 7) - 3.2 * Math.max(R[i - 1], 0), lse = (A: Float64Array) => { let m = -1e18; for (const v of A) if (v > m) m = v; let t = 0; for (const v of A) t += Math.exp(v - m); return m + Math.log(t); };
  const F: Float64Array[] = [E[0].slice()]; for (let i = 1; i < n; i++) { const p = F[i - 1], from = lse(p) - cost(i), f = new Float64Array(K); for (let k = 0; k < K; k++) { const a = p[k], any = from + pri[k], m = Math.max(a, any); f[k] = m + Math.log1p(Math.exp(Math.min(a, any) - m)) + E[i][k]; } F.push(f); }
  const B: Float64Array[] = new Array(n); B[n - 1] = new Float64Array(K); for (let i = n - 2; i >= 0; i--) { const q = new Float64Array(K); for (let k = 0; k < K; k++) q[k] = B[i + 1][k] + E[i + 1][k]; const any = lse(plus(q)) - cost(i + 1); for (let k = 0; k < K; k++) { const m = Math.max(q[k], any); q[k] = m + Math.log1p(Math.exp(Math.min(q[k], any) - m)); } B[i] = q; }
  // the most likely single path
  let V = E[0].slice(); const P: Int32Array[] = []; for (let i = 1; i < n; i++) { let bm = 0; for (let k = 1; k < K; k++) if (V[k] > V[bm]) bm = k; const from = V[bm] - cost(i), W = new Float64Array(K), q = new Int32Array(K); for (let k = 0; k < K; k++) { const any = from + pri[k]; if (V[k] >= any) { W[k] = V[k] + E[i][k]; q[k] = k; } else { W[k] = any + E[i][k]; q[k] = bm; } } P.push(q); V = W; }
  let k = 0; for (let q = 1; q < K; q++) if (V[q] > V[k]) k = q; const path = new Array<number>(n); path[n - 1] = k; for (let i = n - 1; i > 0; i--) path[i - 1] = P[i - 1][path[i]];
  const out: Leg[] = []; let a = 0; for (let i = 1; i <= n; i++) if (i === n || path[i] !== path[a]) { const st = S[path[a]], g = new Float64Array(K); let ws = 0; for (let q = a; q < i; q++) { const z = new Float64Array(K); for (let y = 0; y < K; y++) z[y] = F[q][y] + B[q][y]; const L = lse(z), w = Math.min(T[q].d, 3 * med); ws += w; for (let y = 0; y < K; y++) g[y] += w * Math.exp(z[y] - L); } let or = -1; for (let y = 0; y < K; y++) if (y !== path[a] && (or < 0 || g[y] > g[or])) or = y; out.push({ jins: st.j, tau: st.tau, a, b: i - 1, p: g[path[a]] / ws, or: or >= 0 ? { jins: S[or].j, tau: S[or].tau, p: g[or] / ws } : undefined }); a = i; }
  return out;
}
