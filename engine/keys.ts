/* Which key holds in which bar. Every line of a sheet says its key at its head, and a change is printed behind a bar line, mostly a double one. All of it is weighed together, so that one sign that is read badly changes nothing, and a new key that is printed is followed from its own bar on. */
import type { Acc } from './score.ts';

export type Key = Record<string, Acc>;
/** One sign of a key as the network sees it: its letter, its place along the line, how sure it is, and the chances of sharp, flat, half-flat and half-sharp. */
export interface KeySign { l: string; u: number; p: number; k: number[] }
export interface KeyLine { /** a clef or a sign stands at its head: the line says something about its key */ says: boolean; head: KeySign[]; /** signs behind a bar line further on. end: no note follows them, they announce the key of the next line */ later: { bar: number; signs: KeySign[]; end: boolean }[] }
const KA: Acc[] = [2, -2, -1, 1], ORDER = ['BEADGCF', 'FCGDAEB'], NIL = 0.03, STAY = 4.2;
const best = (a: number[]) => a.indexOf(Math.max(...a)), cost = (p: number) => -Math.log(Math.max(NIL, p));
export const sameKey = (a: Key, b: Key): boolean => { const L = new Set([...Object.keys(a), ...Object.keys(b)]); return [...L].every((l) => (a[l] ?? 0) === (b[l] ?? 0)); };
/** Signs in the order in which a key is written. */
const sorted = (k: Key): Key => { const L = Object.keys(k), o = ORDER[L.filter((l) => k[l] > 0).length > L.length / 2 ? 1 : 0]; return Object.fromEntries(L.sort((a, b) => o.indexOf(a) - o.indexOf(b)).map((l) => [l, k[l]])); };
/** The key that a group of signs writes. A faint sign counts when the plain ones, by the order in which keys are written, cannot stand without it. */
export function keyOf(S: KeySign[]): Key {
  const k: Key = {}, kind = (s: KeySign) => KA[best(s.k)]; S.filter((s) => s.p > 0.5).forEach((s) => { k[s.l] = kind(s); });
  for (const s of S) if (!(s.l in k) && s.p > 0.2) { const o = ORDER[kind(s) > 0 ? 1 : 0], i = o.indexOf(s.l); if (Object.keys(k).some((l) => k[l] > 0 === kind(s) > 0 && o.indexOf(l) > i)) k[s.l] = kind(s); } return sorted(k);
}
/** How badly signs that are seen fit a key. A flat and a half-flat differ by a small stroke, so one taken for the other weighs less than a sign that is not there, and least behind a bar line, where signs stand close (most: what one letter can cost there). */
const PAIR = [3, 2, 1, 0], misfit = (S: KeySign[], k: Key, most = 99): number => [...'BEADGCF'].reduce((c, l) => { const s = S.find((q) => q.l === l), a = k[l], z = KA.indexOf(a); return c + Math.min(most, a ? cost(s ? s.p * (s.k[z] + (most < 9 ? 0.2 : 0.08) * s.k[PAIR[z]]) : 0) : cost(1 - (s?.p ?? 0))); }, 0);

export interface KeyPlan { /** for every line: from which place along it which key holds, the first from its beginning */ parts: { u: number; key: Key }[][]; /** how sure each letter of the first key is */ sure: Record<string, number>; /** lines whose own signs plainly say something else than the key that was given to them; and lines with which a new key begins that differs from the old one only by a stroke, flat or half-flat, and that no sign on the line before announces. key: the other reading. whole: it is meant for all that follows, not for this line alone */ odd: { line: number; key: Key; sign: KeySign | null; whole?: boolean }[] }
/** bare: whether signs that take others away, naturals, stand behind a bar line of a line. The network does not name them, so they are looked for only where a key loses signs and gains none. */
export function planKeys(L: KeyLine[], bare: (line: number) => number[]): KeyPlan {
  const n = L.length, C: Key[] = []; for (const q of L) if (q.says) { const k = keyOf(q.head); if (!C.some((c) => sameKey(c, k))) C.push(k); } if (!C.length) C.push({});
  // what a change from w to k costs after line i: little when the signs behind its last bar line write k, or when naturals stand there and k only has fewer signs than w
  const fewer = (k: Key, w: Key) => Object.keys(k).length < Object.keys(w).length && Object.keys(k).every((l) => k[l] === w[l]), cleared = L.map((_, i) => { let b: number[] | null = null; return () => (b ??= bare(i)); }), turn = (i: number, w: Key, k: Key) => { const g = L[i].later[L[i].later.length - 1]; return g ? Math.min(STAY, 0.5 + misfit(g.signs, k, 1.6)) : /* a sign close behind a bar line is overlooked more easily than one at the head of a line */ fewer(k, w) && cleared[i]().length ? 1 : STAY; };
  // the cheapest way through the lines: a change costs more than one sign read badly, unless the line before announces it
  let at = C.map((k) => (L[0].says ? misfit(L[0].head, k) : 0)); const from: number[][] = []; for (let i = 1; i < n; i++) { const nx: number[] = [], bk: number[] = []; C.forEach((k, j) => { const [v, b] = C.reduce<[number, number]>((m, _, z) => { const c = at[z] + (z === j ? 0 : turn(i - 1, C[z], k)); return c < m[0] - 1e-9 ? [c, z] : m; }, [1e9, 0]); nx.push(v + (L[i].says ? misfit(L[i].head, k) : 0)); bk.push(b); }); from.push(bk); at = nx; }
  const way: number[] = []; let j = at.indexOf(Math.min(...at)); for (let i = n - 1; i >= 0; i--) { way[i] = j; if (i) j = from[i - 1][j]; }
  // the lines of one stretch say together what kind each sign is
  const keys: Key[] = [], sure: Record<string, number> = {}; for (let a = 0; a < n; ) { let b = a; while (b + 1 < n && way[b + 1] === way[a]) b++; const own = C[way[a]], k: Key = {}; for (const l of Object.keys(own)) { const v = [0, 0, 0, 0]; for (let i = a; i <= b; i++) { const s = L[i].head.find((q) => q.l === l); if (s) s.k.forEach((p, z) => { v[z] += p * s.p; }); } const t = v.reduce((x, y) => x + y, 0), z = best(v); k[l] = t ? KA[z] : own[l]; if (!a) sure[l] = t ? v[z] / t : 0.5; } for (let i = a; i <= b; i++) keys[i] = sorted(k); a = b + 1; }
  const parts = L.map((q, i) => { const P = [{ u: -1e9, key: keys[i] }], next = keys[i + 1], mid = q.later.filter((g) => !g.end); mid.forEach((g, z) => { const own = keyOf(g.signs), k = z === mid.length - 1 && next && !sameKey(next, keys[i]) && (Object.keys(own).every((l) => next[l] && next[l] > 0 === own[l] > 0) || misfit(g.signs, next, 1.6) < misfit(g.signs, own, 1.6) + 1.6) ? next : own; /* the head of the next line is read more surely */ if (Object.keys(k).length || g.signs.length) P.push({ u: g.bar, key: k }); });
    // signs that are only taken away
    if (!mid.length && next && fewer(next, keys[i])) { const b = cleared[i](); if (b.length) P.push({ u: b[b.length - 1], key: next }); } return P; });
  const stroke = (a: Key, b: Key) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((l) => b[l] && a[l] > 0 === b[l] > 0);
  const odd = L.flatMap((q, i): KeyPlan['odd'] => { if (!q.says) return []; if (i && !sameKey(keys[i], keys[i - 1]) && stroke(keys[i], keys[i - 1]) && !L[i - 1].later.length) return [{ line: i, key: keys[i - 1], sign: q.head.find((s) => keys[i][s.l] !== keys[i - 1][s.l]) || null, whole: true }]; const own = keyOf(q.head); if (sameKey(own, keys[i]) || misfit(q.head, keys[i]) - misfit(q.head, own) < 1.2) return []; return [{ line: i, key: own, sign: q.head.find((s) => own[s.l] !== keys[i][s.l]) || null }]; }); return { parts, sure, odd };
}
