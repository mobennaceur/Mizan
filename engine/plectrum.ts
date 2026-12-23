/* The plectrum, stroke by stroke. Every stroke that is heard gets its moment, its direction as far as something shows it, how sure that is, and by what.
   Three witnesses: the film, where the hand is seen to move; the sound, because this hand strikes harder downwards; and the hand itself, which has to come back up before it
   can go down again. Only the film or the player's own word makes a direction certain. What nothing shows is called unknown, and stays so. */
import { median } from './dsp.ts';
import type { Pluck } from './listen.ts';

export type Way = 'd' | 'u';
export type Trust = 'sure' | 'likely' | 'none';
export type Witness = 'own' | 'film' | 'sound' | 'speed';
export const WAY_AR: Record<Way, string> = { d: 'هابطة', u: 'صاعدة' }, TRUST_AR: Record<Trust, string> = { sure: 'مؤكد', likely: 'مرجَّح', none: 'غير قابل للتحديد' };
/** A stroke as it is heard. */
export interface Hit { t: number; /** cents above MIDI note 0, null when no pitch stands out */ c: number | null; /** dB of the sound it adds */ lv: number; /** the course it is played on, as far as the pitch says */ course?: number | null; /** place in the beat, 0 = on it, where a beat is known */ beat?: number | null; /** the note of the sheet */ at?: { mi: number; ni: number }; mark?: Way | null }
/** What the film showed at one stroke: the speed of the hand in hand lengths a second, downwards positive, and how far it came back up since the stroke before. */
export interface Glimpse { i: number; v: number; lift?: number | null }
/** Slower than this the film does not show a direction. */
export const SEEN = 0.35;
export interface Stroke extends Hit { i: number; gap: number; way: Way | null; /** 0..1, how likely it goes down */ p: number; trust: Trust; by: Witness | null }

/** The strokes among everything that starts in the sound, and the faint sounds that are none: the plectrum brushing a string on its way back, a finger landing, a click. The weights
    were set on real films in which every note is known, and hold on the film they were not set on (docs/PLECTRUM.md). */
export function hitsOf(P: Pluck[]): { hits: Hit[]; faint: number[] } {
  const K = P.filter((q) => q.harm > 0.3 && q.fresh > -60), A: Pluck[] = [], hits: Hit[] = [], faint: number[] = []; if (!K.length) return { hits, faint };
  for (const q of K) { const l = A[A.length - 1]; if (l && q.t - l.t < 0.095 && (q.t - l.t < 0.07 || Math.abs(q.fresh - l.fresh) > 3)) { if (q.fresh > l.fresh) A[A.length - 1] = q; continue; } A.push(q); }
  A.forEach((q, i) => { const near = A.slice(Math.max(0, i - 8), i + 9).map((x) => x.fresh).sort((x, y) => x - y), top = q.fresh - near[Math.floor(0.8 * (near.length - 1))], z = 0.164 * top + 0.136 * (q.fresh - q.level) + 5.38 * q.harm + 1.38 * q.tone - 3.13; if (z <= 0) { faint.push(Math.round(q.t * 1000) / 1000); return; } hits.push({ t: Math.round(q.t * 1000) / 1000, c: q.conf > 0.12 ? Math.round(q.top) : null, lv: Math.round(q.fresh * 10) / 10 }); });
  return { hits, faint };
}
/** Where the film shows the hand at rest and the sound is faint, nothing was struck: an echo, a finger of the left hand, a click. */
export function quiet(H: Hit[], film: Glimpse[]): Set<number> { const out = new Set<number>(); for (const g of film) { const h = H[g.i]; if (!h || Math.abs(g.v) >= 0.15 || (g.lift != null && Math.abs(g.lift) > 0.06)) continue; const near = H.slice(Math.max(0, g.i - 7), g.i + 8).map((x) => x.lv); if (h.lv < median(near) - 5) out.add(g.i); } return out; }

/** Numbers of the model, measured on films in which the hand is seen (docs/PLECTRUM.md). */
export const FEEL = { /** per dB above the strokes around it */ loud: 0.2, cap: 1.7, /** first stroke after a longer wait */ start: 1.0, /** on the beat, and between beats */ beat: 0.9, off: -0.7, /** strength of the film: per hand length a second */ film: 9, filmCap: 6, /** the hand stayed down and the next string lies below it */ glide: 1.6, base: 0.25 };
/** How likely the hand changes direction from one stroke to the next, by the time between them: at a tenth of a second it cannot do otherwise, after half a second it starts anew. */
const turn = (g: number) => (g < 0.12 ? 0.985 : g < 0.17 ? 0.96 : g < 0.24 ? 0.9 : g < 0.36 ? 0.8 : g < 0.5 ? 0.62 : 0.5), ties = (g: number) => (g < 0.36 ? 1 : g < 0.7 ? 1 - (g - 0.36) / 0.34 : 0);

/** The direction of every stroke: evidence of each, joined by what the hand can do between them. */
export function decide(H: Hit[], o: { film?: Glimpse[]; own?: Record<number, Way | 'n'>; feel?: Partial<typeof FEEL>; rank?: (course: number) => number } = {}): Stroke[] {
  const n = H.length, F = { ...FEEL, ...o.feel }, seen = new Map((o.film || []).map((g) => [g.i, g.v])), lift = new Map((o.film || []).map((g) => [g.i, g.lift])), rank = o.rank || ((c: number) => c), own = o.own || {}; if (!n) return [];
  const gap = H.map((h, i) => (i ? h.t - H[i - 1].t : 9)), next = H.map((_, i) => (i + 1 < n ? gap[i + 1] : 9)), snd: number[] = [], L = H.map((h, i) => {
    const near = H.slice(Math.max(0, i - 7), i + 8).map((x) => x.lv), rel = h.lv - median(near), a = Math.max(-F.cap, Math.min(F.cap, F.loud * rel)), s = gap[i] > 1.55 * next[i] && next[i] < 0.6 ? F.start : 0, b = h.beat == null ? 0 : h.beat < 0.12 || h.beat > 0.88 ? F.beat : F.off; snd.push(a + s + b + F.base);
    if (own[i] === 'd') return 40; if (own[i] === 'u') return -40; const v = seen.get(i), f = v == null ? 0 : Math.max(-F.filmCap, Math.min(F.filmCap, F.film * Math.sign(v) * Math.max(0, Math.abs(v) - 0.1))), l = lift.get(i), z = H[i - 1], g = v != null && Math.abs(v) < SEEN && l != null && l < 0.07 && gap[i] < 0.42 && rel > -4 && z?.course != null && h.course != null && rank(h.course) - rank(z.course) === 1 ? F.glide : 0; return snd[i] + f + g; });
  // forward and backward over the two states
  const T = (i: number): [number, number] => { const g = gap[i], a = H[i - 1], b = H[i]; let q = turn(g); if (a.course != null && b.course != null && b.course !== a.course && g > 0.07) q = Math.max(0.5, q - 0.14); /* one stroke may glide over two courses */ return [q, ties(g)]; };
  const f: [number, number][] = [], bk: [number, number][] = new Array(n), nrm = (a: number, b: number): [number, number] => { const s = a + b || 1; return [a / s, b / s]; }, e = (i: number): [number, number] => { const x = 1 / (1 + Math.exp(-L[i])); return [x, 1 - x]; };
  for (let i = 0; i < n; i++) { const [x, y] = e(i); if (!i) { f.push(nrm(x, y)); continue; } const [q, k] = T(i), [a, b] = f[i - 1], d = k * (a * (1 - q) + b * q) + (1 - k) * 0.5, u = k * (a * q + b * (1 - q)) + (1 - k) * 0.5; f.push(nrm(d * x, u * y)); }
  bk[n - 1] = [1, 1]; for (let i = n - 2; i >= 0; i--) { const [x, y] = e(i + 1), [q, k] = T(i + 1), a = bk[i + 1][0] * x, b = bk[i + 1][1] * y; bk[i] = nrm(k * ((1 - q) * a + q * b) + (1 - k) * 0.5 * (a + b), k * (q * a + (1 - q) * b) + (1 - k) * 0.5 * (a + b)); }
  return H.map((h, i) => {
    const [p] = nrm(f[i][0] * bk[i][0], f[i][1] * bk[i][1]), v = seen.get(i), w: Way = p >= 0.5 ? 'd' : 'u', sureness = Math.max(p, 1 - p), s: Stroke = { ...h, i, gap: gap[i], p, way: null, trust: 'none', by: null };
    if (own[i] === 'n') return s; if (own[i]) return { ...s, way: own[i] as Way, trust: 'sure', by: 'own' };
    if (v != null && Math.abs(v) >= SEEN && (v > 0) === (w === 'd') && sureness > 0.9) return { ...s, way: w, trust: 'sure', by: 'film' };
    if (sureness < 0.8) return s; return { ...s, way: w, trust: 'likely', by: v != null && Math.abs(v) >= 0.2 && (v > 0) === (w === 'd') ? 'film' : Math.abs(snd[i]) > 0.8 && (snd[i] > 0) === (w === 'd') ? 'sound' : 'speed' };
  });
}

/* ---------- what the strokes do together ---------- */
export type RunKind = 'alt' | 'same' | 'roll' | 'open' | 'glide' | 'slur';
export interface Run { kind: RunKind; way: Way | null; a: number; b: number; t0: number; t1: number; trust: Trust }
export type FaultKind = 'uneven' | 'weak' | 'again' | 'cross' | 'touch' | 'mark';
export interface Fault { kind: FaultKind; at: number; ar: string; trust: Trust }
export interface Glide { i: number; way: Way; trust: Trust }
export interface Slur { t: number; c: number }
export interface Passage {
  a: number; b: number; t0: number; t1: number; n: number; down: number; up: number; open: number; seen: number; /** strokes a second */ rate: number; runs: Run[]; glides: Glide[]; slurs: Slur[]; /** strokes at which the hand keeps its direction inside an alternation */ breaks: number[]; /** strokes at which the direction changes */ turns: number[];
  why: string[]; music: string[]; faults: Fault[]; /** the way that costs the hand least, and where the played way costs clearly more */ plan: Way[]; better: { i: number; to: Way; ar: string }[];
}
export interface Ask { /** courses from the lowest pitch to the highest get rising numbers */ rank?: (course: number) => number; name?: (course: number) => string; slurs?: Slur[]; /** how far the hand came back up before a stroke, by stroke */ lift?: Record<number, number | null | undefined>; /** starts of the phrases, as numbers of strokes, where the sheet or the melody says them */ cuts?: number[]; /** the note each of these phrases closes on */ ends?: string[]; note?: (c: number | null) => string }
const worst = (A: Trust[]): Trust => (A.includes('none') ? 'none' : A.includes('likely') ? 'likely' : 'sure'), few = (n: number, one: string, two: string, some: string, many: string) => (n === 1 ? one : n === 2 ? two : n < 11 ? n + ' ' + some : n + ' ' + many), sec = (v: number) => String(Math.round(v * 100) / 100), ms = (v: number) => String(Math.round(v * 200) * 5), onBeat = (s: { beat?: number | null }) => s.beat != null && (s.beat < 0.12 || s.beat > 0.88);
/** A moment to a tenth of a second. */
export const stamp = (s: number) => { const v = Math.floor(Math.max(0, s) * 10 + 1e-6); return Math.floor(v / 600) + ':' + String(Math.floor(v / 10) % 60).padStart(2, '0') + '.' + (v % 10); };

/** Where the playing breathes: after a long wait, and never more than some six seconds in one piece. */
function phrasesOf(S: Stroke[]): [number, number][] {
  const n = S.length, out: [number, number][] = [], G = S.slice(1).map((s) => s.gap), mid = G.length ? median(G) : 1; let a = 0;
  const cut = (x: number, y: number) => { if (y - x < 18 && S[y].t - S[x].t < 6.5) { out.push([x, y]); return; } const at = (S[x].t + S[y].t) / 2, half = (S[y].t - S[x].t) / 2; let k = -1, w = -1; for (let i = x + 3; i <= y - 2; i++) { const v = Math.min(3, S[i].gap / mid) * (1 - 0.75 * (Math.abs(S[i].t - at) / half)) * (onBeat(S[i]) ? 1.25 : 1); if (v > w) { w = v; k = i; } } if (k < 0) { out.push([x, y]); return; } cut(x, k - 1); cut(k, y); };
  for (let i = 1; i <= n; i++) if (i === n || S[i].gap > Math.max(0.85, 2.4 * mid)) { cut(a, i - 1); a = i; }
  const J: [number, number][] = []; for (const p of out) { const l = J[J.length - 1]; if (l && (p[1] - p[0] < 2 || l[1] - l[0] < 2) && S[p[0]].gap < 2 && S[p[1]].t - S[l[0]].t < 8) l[1] = p[1]; else J.push(p); } return J;
}
function runsOf(S: Stroke[], a: number, b: number): Run[] {
  const R: Run[] = [], end = (i: number) => (i < b ? S[i + 1].t : S[i].t + Math.min(0.6, i > a ? S[i].gap : 0.4)), add = (kind: RunKind, way: Way | null, x: number, y: number) => R.push({ kind, way, a: x, b: y, t0: S[x].t, t1: end(y), trust: kind === 'open' ? 'none' : kind === 'roll' ? 'likely' : worst(S.slice(x, y + 1).filter((s) => s.way).map((s) => s.trust)) }); let i = a;
  while (i <= b) {
    let j = i; while (j < b && S[j + 1].gap < 0.14 && (S[j + 1].c == null || S[i].c == null || Math.abs(S[j + 1].c! - S[i].c!) < 70)) j++; if (j - i >= 4) { add('roll', S[i].way, i, j); i = j + 1; continue; }
    if (!S[i].way) { j = i; while (j < b && !S[j + 1].way) j++; add('open', null, i, j); i = j + 1; continue; }
    // a stroke that is not known ends an alternation: between two downstrokes it may just as well be the second half of a glide
    let s = i, t = i; while (s < b && S[s + 1].way === S[i].way && !(S[s + 1].gap < 0.14)) s++; while (t < b && S[t + 1].way && S[t + 1].way !== S[t].way) t++;
    if (t > i && t >= s) { add('alt', S[i].way, i, t); i = t + 1; } else { add('same', S[i].way, i, s); i = s + 1; }
  }
  return R;
}
/** What a direction costs the hand: up on the beat, after a wait or on a long note; the same way twice in haste; a plectrum shut in between two strings. */
function costs(S: Stroke[], b: number, rank: (c: number) => number) {
  const own = (i: number, q: Way) => { const s = S[i], long = i < b ? S[i + 1].gap : 1; let c = 0; if (q === 'u') { if (onBeat(s)) c += 0.7; if (s.gap > 0.5) c += 0.8; if (long > 0.45) c += 0.5; } else if (s.beat != null && s.beat > 0.35 && s.beat < 0.65 && s.gap < 0.36) c += 0.3; if (s.mark && s.mark !== q) c += 5; return c; };
  const step = (i: number, p: Way, q: Way) => { const g = S[i].gap, x = S[i - 1].course, y = S[i].course, d = x != null && y != null ? rank(y) - rank(x) : 0, haste = Math.max(0, Math.min(1.5, (0.34 - g) / 0.16)); if (p === q) return Math.abs(d) === 1 && d > 0 === (q === 'd') && g > 0.09 ? 0.2 * haste : 2.4 * haste; return d && d > 0 === (p === 'u') ? 0.35 * haste : 0; };
  return { own, step };
}
export function planOf(S: Stroke[], a: number, b: number, rank: (c: number) => number = (c) => c): Way[] {
  const W: Way[] = ['d', 'u'], { own, step } = costs(S, b, rank); let C = W.map((q) => own(a, q)); const B: number[][] = []; for (let i = a + 1; i <= b; i++) { const N: number[] = [], k: number[] = []; W.forEach((q, j) => { const v = W.map((p, m) => C[m] + step(i, p, q)), z = v[0] <= v[1] ? 0 : 1; N[j] = v[z] + own(i, q); k[j] = z; }); C = N; B.push(k); }
  let j = C[0] <= C[1] ? 0 : 1; const out: Way[] = [W[j]]; for (let i = B.length - 1; i >= 0; i--) { j = B[i][j]; out.unshift(W[j]); } return out;
}
export function passages(S: Stroke[], o: Ask = {}): Passage[] {
  if (!S.length) return []; const rank = o.rank || ((c: number) => c), name = o.name || (() => ''), say = o.note || (() => ''), P = o.cuts?.length ? o.cuts.map((a, i, A): [number, number] => [a, (A[i + 1] ?? S.length) - 1]).filter(([a, b]) => b >= a) : phrasesOf(S);
  return P.map(([a, b], nth): Passage => {
    const Q = S.slice(a, b + 1), n = Q.length, G = Q.slice(1).map((s) => s.gap), runs = runsOf(S, a, b), down = Q.filter((s) => s.way === 'd').length, up = Q.filter((s) => s.way === 'u').length, end = b + 1 < S.length ? Math.min(S[b + 1].t, S[b].t + 1.2) : S[b].t + 0.8, next = (i: number) => (i < S.length - 1 ? S[i + 1].gap : 1), slurs = (o.slurs || []).filter((x) => x.t > S[a].t && x.t < end), dc = (i: number) => (S[i - 1].course != null && S[i].course != null ? rank(S[i].course!) - rank(S[i - 1].course!) : 0);
    // one stroke over two courses: the same direction, towards the next string, with no way back in between
    const glides: Glide[] = []; for (let i = a + 1; i <= b; i++) { const x = S[i - 1], y = S[i], d = dc(i); if (!y.way || x.way !== y.way || Math.abs(d) !== 1 || d > 0 !== (y.way === 'd')) continue; const lift = o.lift?.[i]; if (lift != null ? Math.abs(lift) < 0.07 && y.gap < 0.42 : y.gap < 0.17) glides.push({ i, way: y.way, trust: lift != null && x.trust === 'sure' && y.trust === 'sure' ? 'sure' : 'likely' }); }
    const breaks: number[] = []; for (let i = a + 1; i <= b; i++) if (S[i].way && S[i - 1].way === S[i].way && S[i].gap < 0.36 && !glides.some((g) => g.i === i)) breaks.push(i); const turns: number[] = []; for (let i = a + 1; i <= b; i++) if (S[i].way && S[i - 1].way && S[i].way !== S[i - 1].way) turns.push(i);
    const quick = G.filter((g) => g < 0.5), rate = quick.length >= 3 ? 1 / median(quick) : n > 1 ? (n - 1) / Math.max(0.2, S[b].t - S[a].t) : 0, plan = planOf(S, a, b, rank), known = Q.map((s, i) => ({ s, i: a + i })).filter((x) => x.s.way), why: string[] = [], music: string[] = [], faults: Fault[] = [], better: Passage['better'] = [];
    // a glide and a slur stand in the list at their own time. Two strokes that are nothing but a glide are not told twice
    const tale: Run[] = runs.filter((r) => !(r.kind === 'same' && r.b === r.a + 1 && glides.some((g) => g.i === r.b))); for (const g of glides) tale.push({ kind: 'glide', way: g.way, a: g.i - 1, b: g.i, t0: S[g.i - 1].t, t1: g.i < b ? S[g.i + 1].t : S[g.i].t + Math.min(0.6, S[g.i].gap), trust: g.trust });
    for (const x of slurs) { let k = a; while (k < b && S[k + 1].t < x.t) k++; tale.push({ kind: 'slur', way: null, a: k, b: k, t0: S[k].t, t1: k < b ? S[k + 1].t : Math.min(end, x.t + 0.5), trust: 'likely' }); } tale.sort((x, y) => x.t0 - y.t0 || x.a - y.a);
    const long = (k: RunKind, m: number) => runs.filter((r) => r.kind === k && r.b - r.a >= m).sort((x, y) => y.b - y.a - (x.b - x.a))[0], alt = long('alt', 2), same = long('same', 1), roll = long('roll', 3), pace = (r: Run) => median(S.slice(r.a + 1, r.b + 1).map((s) => s.gap));
    // why this way
    if (roll) { const r = (roll.b - roll.a) / Math.max(0.05, S[roll.b].t - S[roll.a].t); why.push('رش من ' + stamp(roll.t0) + ' بنحو ' + Math.round(r) + ' ضربة في الثانية على ' + (say(S[roll.a].c) || 'نغمة واحدة') + ': صوت العود يخفت سريعاً، والرش يبقي النغمة حيّة.'); }
    if (alt) { const g = pace(alt); why.push(g < 0.2 ? 'الضربات كل ' + sec(g) + ' من الثانية. لا وقت لرجوع الريشة في الهواء، فالتناوب هنا ضرورة.' : g < 0.36 ? 'الضربات كل ' + sec(g) + ' من الثانية. بالتناوب يصير رجوع اليد ضربةً، فتنتصف الحركة.' : 'الضربات كل ' + sec(g) + ' من الثانية. التناوب هنا اختيار لا ضرورة.'); }
    if (same && !glides.some((g) => g.i > same.a && g.i <= same.b)) { const g = pace(same), w = same.way === 'd' ? 'الهابطة' : 'الصاعدة'; why.push('تتابعت ' + w + ' من ' + stamp(same.t0) + (g > 0.36 ? ' وبينها ' + sec(g) + ' من الثانية: اليد تعود في الهواء، فتأخذ كل نغمة الوزن نفسه.' : ' وبينها ' + sec(g) + ' من الثانية فقط: قوة متساوية، بثمن رجوع سريع.')); }
    if (glides.length) { const g = glides[0]; why.push('ريشة منزلقة عند ' + glides.slice(0, 3).map((q) => stamp(S[q.i].t)).join(' و') + ': من ' + (name(S[g.i - 1].course!) || 'وتر') + ' إلى ' + (name(S[g.i].course!) || 'الوتر المجاور') + ' في اتجاه واحد، والوتر الثاني في طريقها.'); }
    // rhythm, tempo and expression
    const on = known.filter((x) => onBeat(x.s)), off = known.filter((x) => x.s.beat != null && x.s.beat > 0.2 && x.s.beat < 0.8), od = on.filter((x) => x.s.way === 'd').length, ou = off.filter((x) => x.s.way === 'u').length;
    if (on.length >= 3) music.push(od / on.length >= 0.7 ? 'الهابطة تقع على النبضة في ' + od + ' من ' + on.length + (off.length >= 3 ? '، والصاعدة بين النبضات في ' + ou + ' من ' + off.length : '') + '.' : 'الهابطة على النبضة في ' + od + ' من ' + on.length + ' فقط، فالاتجاه هنا لا يتبع النبض.');
    if (o.ends?.[nth] && S[b].way) music.push('تقفل الجملة على ' + o.ends[nth] + ' بضربة ' + WAY_AR[S[b].way!] + (S[b].trust === 'likely' ? ' على الأرجح' : '') + '.');
    if (rate > 0 && n > 3) music.push((Math.round(rate * 10) / 10) + ' ضربات في الثانية.'); { const lv = Q.map((s) => s.lv), k = Math.floor(n / 3); if (k >= 3) { const d = median(lv.slice(-k)) - median(lv.slice(0, k)); if (Math.abs(d) > 4) music.push((d > 0 ? 'الصوت يشتد نحو آخر المقطع بنحو ' : 'الصوت يخفت نحو آخر المقطع بنحو ') + Math.round(Math.abs(d)) + ' ديسيبل.'); } const m = median(lv), hot = Q.filter((s) => s.lv > m + 7).slice(0, 2); if (hot.length && n > 5) music.push('نبر واضح عند ' + hot.map((x) => stamp(x.t)).join(' و') + '.'); }
    if (slurs.length) music.push(few(slurs.length, 'نغمة متصلة بلا ضربة', 'نغمتان متصلتان بلا ضربة', 'نغمات متصلة بلا ضربة', 'نغمة متصلة بلا ضربة') + ' عند ' + slurs.slice(0, 4).map((x) => stamp(x.t)).join('، ') + ': اليد اليسرى وحدها غيّرت النغمة.');
    // what may be wrong. Without the film a direction is itself a guess from loudness and haste, so nothing about directions is held against the player then
    const film = Q.filter((s) => s.trust === 'sure').length >= 0.5 * n;
    for (let x = a + 1; x <= b; ) { // even strokes: every second one compared with the others
      let y = x; const g0 = S[x].gap; while (y < b && S[y + 1].gap > 0.62 * S[y].gap && S[y + 1].gap < 1.6 * S[y].gap && S[y + 1].gap < 0.45) y++; if (g0 < 0.45 && y - x >= 6) { const A: number[] = [], B: number[] = [], la: number[] = [], lb: number[] = []; for (let i = x; i <= y; i++) { ((i - x) % 2 ? B : A).push(S[i].gap); ((i - x) % 2 ? lb : la).push(S[i].lv); } const dir = film && S.slice(x, y + 1).every((s, i, R) => !i || !s.way || !R[i - 1].way || s.way !== R[i - 1].way) ? S.slice(x, y + 1).find((s) => s.way) : null, first: Way | null = dir ? ((dir.i - x) % 2 === 0 ? dir.way! : dir.way === 'd' ? 'u' : 'd') : null, p = median(A), q = median(B), z = median(la) - median(lb), nm = (even: boolean) => (first ? (even === (first === 'd') ? 'الهابطة' : 'الصاعدة') : null);
        if (Math.abs(Math.log(p / q)) > 0.17) faults.push({ kind: 'uneven', at: x, trust: 'sure', ar: first ? 'التناوب غير متساوٍ: قبل ' + nm(true) + ' ' + ms(p) + ' جزءاً من ألف من الثانية، وقبل ' + nm(false) + ' ' + ms(q) + '. ' + (p > q ? nm(true) : nm(false)) + ' تتأخر.' : 'الضربات تتعاقب بفاصلين مختلفين: ' + ms(p) + ' ثم ' + ms(q) + ' جزءاً من ألف من الثانية. كل ضربة ثانية تتأخر.' });
        if (Math.abs(z) > 7) faults.push({ kind: 'weak', at: x, trust: 'sure', ar: (first ? (z > 0 ? nm(false) : nm(true)) + ' أضعف بنحو ' : 'كل ضربة ثانية أضعف من جارتها بنحو ') + Math.round(Math.abs(z)) + ' ديسيبل، فتغيب نغماتها حين تسرع.' }); } x = y + 1; }
    if (film) for (const i of breaks) if (S[i].gap < 0.21 && dc(i) === 0) faults.push({ kind: 'again', at: i, trust: worst([S[i].trust, S[i - 1].trust]), ar: (S[i].way === 'd' ? 'هابطتان' : 'صاعدتان') + ' على وتر واحد بينهما ' + sec(S[i].gap) + ' من الثانية: رجوع سريع في الهواء يشد الرسغ.' });
    for (let i = a; i <= b; i++) {
      const s = S[i], z = i > a ? S[i - 1] : null, d = z ? dc(i) : 0, g1 = next(i);
      // a faint one right before a strong one: the plectrum brushes a string on its way back, or a grace note. Only the film tells which
      if (z && i < b && g1 < 0.17 && s.gap < 0.32 && s.lv < S[i + 1].lv - 5 && s.way !== 'd' && S[i + 1].way !== 'u' && !(s.beat != null && (onBeat(s) || Math.abs(s.beat - 0.5) < 0.12))) { faults.push(s.trust === 'sure' ? { kind: 'touch', at: i, trust: 'likely', ar: 'صوت خافت واليد صاعدة، قبل الضربة التالية بـ ' + ms(g1) + ' جزءاً من ألف من الثانية: الريشة تمس الوتر في رجوعها.' } : { kind: 'touch', at: i, trust: 'none', ar: 'ضربة خافتة قبل ضربة قوية: زخرفة مقصودة، أو لمسة في الرجوع. الصوت وحده لا يفرّق بينهما.' }); continue; }
      if (film && z && s.gap < 0.19 && s.way && z.way && s.way !== z.way && d && d > 0 === (z.way === 'u')) faults.push({ kind: 'cross', at: i, trust: 'likely', ar: 'انتقال من ' + (name(z.course!) || 'وتر') + ' إلى ' + (name(s.course!) || 'وتر آخر') + ' والريشة محصورة بين الوترين: أصعب انتقال في السرعة.' });
      if (s.mark && s.way && s.mark !== s.way && s.trust === 'sure') faults.push({ kind: 'mark', at: i, trust: 'sure', ar: 'النوتة تطلب ' + WAY_AR[s.mark] + '، وعُزفت ' + WAY_AR[s.way] + '.' });
    }
    // a better way: only where the played way is known and turning one stroke round spares the hand something
    const { own, step } = costs(S, b, rank), touched = new Set(faults.filter((f) => f.kind === 'touch').map((f) => f.at)), price = (i: number, q: Way) => own(i, q) + (i > a && S[i - 1].way ? step(i, S[i - 1].way!, q) : 0) + (i < b && S[i + 1].way ? step(i + 1, q, S[i + 1].way!) : 0);
    for (const { s, i } of known) { if (touched.has(i) || (!film && !s.mark)) continue; const q: Way = s.way === 'd' ? 'u' : 'd', gain = price(i, s.way!) - price(i, q); if (gain < 0.9) continue; better.push({ i, to: q, ar: s.mark === q ? 'كما تطلب النوتة.' : q === 'd' ? (onBeat(s) ? 'هي على النبضة، والهابطة أثقل.' : s.gap > 0.5 ? 'هي بداية بعد وقفة، والهابطة أوضح.' : next(i) > 0.45 ? 'هي نغمة طويلة، والهابطة أملأ.' : 'فيستمر التناوب بلا رجوع في الهواء.') : 'فيصير الرجوع نفسه ضربة، ويستمر التناوب.' }); }
    return { a, b, t0: S[a].t, t1: end, n, down, up, open: n - down - up, seen: Q.filter((s) => s.trust === 'sure').length, rate, runs: tale, glides, slurs, breaks, turns, why, music, faults: faults.sort((x, y) => x.at - y.at), plan, better };
  });
}
/** The whole recording in a few numbers. Where most directions are guesses from the sound, what follows from them alone is left out. */
export interface Habit { n: number; sure: number; likely: number; none: number; down: number; up: number; alt: number | null; on: [number, number]; off: [number, number]; /** how much stronger the downstroke is, dB */ weight: number | null; /** time after a downstroke against the time after an upstroke, in quick alternation */ even: number | null; glides: number; slurs: number; touches: number; fastest: number }
export function habitOf(S: Stroke[], P: Passage[]): Habit {
  const W = S.filter((s) => s.way), D = W.filter((s) => s.way === 'd'), U = W.filter((s) => s.way === 'u'), on = W.filter(onBeat), off = W.filter((s) => s.beat != null && s.beat > 0.2 && s.beat < 0.8), after = (w: Way) => S.filter((s, i) => i > 0 && S[i - 1].way === w && s.way && s.way !== w && s.gap < 0.45).map((s) => s.gap), a = after('d'), b = after('u'), quick = S.filter((s, i) => i > 0 && s.way && S[i - 1].way && s.gap < 0.36);
  const film = S.filter((s) => s.trust === 'sure').length >= 0.5 * S.length;
  return { n: S.length, sure: S.filter((s) => s.trust === 'sure').length, likely: S.filter((s) => s.trust === 'likely').length, none: S.length - W.length, down: D.length, up: U.length, alt: film && quick.length ? quick.filter((s) => S[s.i - 1].way !== s.way).length / quick.length : null, on: [on.filter((s) => s.way === 'd').length, on.length], off: [off.filter((s) => s.way === 'u').length, off.length], weight: film && D.length > 7 && U.length > 7 ? median(D.map((s) => s.lv)) - median(U.map((s) => s.lv)) : null, even: film && a.length > 7 && b.length > 7 ? median(a) / median(b) : null, glides: P.reduce((x, p) => x + p.glides.length, 0), slurs: P.reduce((x, p) => x + p.slurs.length, 0), touches: P.reduce((x, p) => x + p.faults.filter((f) => f.kind === 'touch' && f.trust !== 'none').length, 0), fastest: Math.max(0, ...P.filter((p) => p.n > 4).map((p) => p.rate)) };
}
/** Notes that change their pitch without a stroke: the left hand alone. A finger that lands just before its own stroke, or a stroke whose pitch is made out late, does not count. */
export function slursOf(T: { t: number; d: number; c: number }[], H: Hit[]): Slur[] {
  const out: Slur[] = []; for (let i = 1; i < T.length; i++) {
    const x = T[i - 1], y = T[i], step = Math.abs(y.c - x.c); if (y.t - (x.t + x.d) > 0.09 || y.d < 0.11 || step < 70 || step > 420) continue;
    if (H.some((h) => h.t > y.t - 0.09 && h.t < y.t + 0.07) || H.some((h) => h.c != null && Math.abs(h.c - y.c) < 90 && h.t > y.t - 0.4 && h.t < y.t + 0.28) || !H.some((h) => h.t > x.t - 0.12 && h.t < x.t + x.d)) continue; out.push({ t: y.t, c: y.c });
  } return out;
}

/* ---------- the beat, where there is one ---------- */
export interface Pulse { bpm: number; /** share of the stretches in which a beat holds */ held: number; beat: (number | null)[] }
/** Finds the smallest step that the strokes share, stretch by stretch, then the beat above it: the place of the long and the loud notes. A free taqsim has none, and gets none. */
export function pulseOf(H: Hit[]): Pulse | null {
  const n = H.length; if (n < 12) return null; const mid = median(H.map((h) => h.lv)), w = H.map((h, i) => Math.min(2.5, Math.max(0.4, 10 ** ((h.lv - mid) / 20))) * Math.min(2, Math.max(0.5, (i + 1 < n ? H[i + 1].t - h.t : 0.5) / 0.3))), end = H[n - 1].t, V: { a: number; b: number; p: number; f: number; r: number }[] = [], fold = (I: number[], p: number): [number, number] => { let x = 0, y = 0, s = 0; for (const i of I) { const q = (2 * Math.PI * H[i].t) / p; x += Math.cos(q); y += Math.sin(q); s++; } return [Math.hypot(x, y) / s, Math.atan2(y, x)]; };
  for (let a = H[0].t; a < end - 3; a += 3) { const I = H.map((_, i) => i).filter((i) => H[i].t >= a && H[i].t < a + 7); if (I.length < 7) continue; const R: [number, number, number][] = []; for (let p = 0.13; p < 0.95; p *= 1.006) { const [r, f] = fold(I, p); R.push([p, r, f]); } const top = Math.max(...R.map((x) => x[1])); /* among so many steps chance alone reaches far with few strokes */ if (top < Math.max(0.72, Math.sqrt(8.5 / I.length))) continue; let best = R.filter((x) => x[1] > 0.93 * top).pop()!; const k = R.indexOf(best); for (let j = k; j >= 0 && R[j][0] > best[0] * 0.95; j--) if (R[j][1] > best[1]) best = R[j]; V.push({ a, b: a + 7, p: best[0], f: best[2], r: best[1] }); }
  if (V.length < 2) return null; const m = median(V.map((v) => v.p)), step = (v: number) => { for (const k of [1, 2, 3, 0.5, 1 / 3, 1.5, 2 / 3, 4, 0.25]) if (Math.abs(v / (m * k) - 1) < 0.07) return k; return 0; }, held = V.filter((v) => step(v.p) > 0).length / V.length; if (held < 0.6) return null;
  // steps in a beat: the beat stands between 0.42 and 1.05 seconds, nearest to 0.65
  let q = 1, d = 9; for (const k of [1, 2, 3, 4]) { const x = Math.abs(Math.log((m * k) / 0.65)); if (m * k >= 0.42 && m * k <= 1.05 && x < d) { d = x; q = k; } } if (d === 9) return null; const beat: (number | null)[] = new Array(n).fill(null), sum: [number, number][] = H.map(() => [0, 0]); let bp: number[] = [], prev: { t0: number; P: number } | null = null;
  for (const v of V) { const k = step(v.p); if (!k) continue; const s = v.p / k, P = s * q, f0 = ((v.f / (2 * Math.PI)) * v.p) % v.p; let j = 0, bw = -1; for (let c = 0; c < q * 6; c++) { const t0 = f0 + (c * s) / (k < 1 ? 1 : 1); if (c >= q) break; let x = 0; H.forEach((h, i) => { if (h.t < v.a || h.t >= v.b) return; const z = (((h.t - t0) / P) % 1 + 1) % 1; if (z < 0.13 || z > 0.87) x += w[i]; }); if (prev) { const z = ((((v.a + 3 - t0) / P) % 1) + 1) % 1, y = ((((v.a + 3 - prev.t0) / prev.P) % 1) + 1) % 1, g = Math.abs(((z - y + 1.5) % 1) - 0.5); x *= g < 0.18 ? 1.35 : 1; } if (x > bw) { bw = x; j = c; } } const t0 = f0 + j * s; prev = { t0, P }; bp.push(60 / P); H.forEach((h, i) => { if (h.t < v.a || h.t >= v.b) return; const z = (2 * Math.PI * (h.t - t0)) / P, y = 1 - Math.abs(h.t - v.a - 3.5) / 4; sum[i][0] += y * Math.cos(z); sum[i][1] += y * Math.sin(z); }); }
  sum.forEach(([x, y], i) => { if (Math.hypot(x, y) > 0.2) beat[i] = Math.round((((Math.atan2(y, x) / (2 * Math.PI)) % 1) + 1) % 1 * 100) / 100; }); bp = bp.sort((a, b) => a - b); return { bpm: Math.round(median(bp)), held, beat };
}
