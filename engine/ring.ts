/* How the plucked notes of an oud die away, and how even its courses are: the sound test of the examination. Only what lies in the recording is told: nothing about beauty. */
import { median } from './dsp.ts';
import type { Pluck } from './listen.ts';
import type { Heard } from './luthier.ts';

export interface Rung { t: number; /** cents above MIDI note 0 */ c: number; /** dB of the partials at their strongest */ lv: number; /** seconds until they have fallen by twenty decibels; null where the note was cut too early to tell */ ring: number | null; /** the twenty were reached inside the recording, and not reckoned from the slope */ whole: boolean }
const FS = 16000, N = 1280, HOP = 320, HANN = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
/** Energy of the first partials of a note in a window that starts at a sample, in dB. */
function partials(x: Float32Array, s: number, f: number): number { let e = 1e-12; for (let h = 1; h <= 6 && f * h < 6500; h++) { const w = (2 * Math.PI * f * h) / FS, k = 2 * Math.cos(w); let a = 0, b = 0; for (let i = 0; i < N; i++) { const z = (s + i >= 0 && s + i < x.length ? x[s + i] : 0) * HANN[i] + k * a - b; b = a; a = z; } e += a * a + b * b - k * a * b; } return 10 * Math.log10(e); }
/** `x` at 16 kHz with the plucks found in it. The lowest strings are hardly heard by their first part, so they are never quite certain: a whole row of parts is enough for them. */
export function ringsOf(x: Float32Array, P: Pick<Pluck, 't' | 'top' | 'conf' | 'harm'>[], a4 = 440): Rung[] {
  const K = P.filter((p) => (p.conf > 0.12 && p.harm > 0.35) || (p.conf > 0.05 && p.harm > 0.9 && p.top < 4200)), out: Rung[] = []; K.forEach((p) => {
    const next = P.find((q) => q.t > p.t + 0.12 && q.harm > 0.3), f = a4 * 2 ** ((p.top - 6900) / 1200), s0 = Math.round((p.t + 0.015) * FS), stop = Math.min(x.length - N, next ? Math.round((next.t - 0.02) * FS) - N : x.length, s0 + 6 * FS), L: number[] = []; for (let s = s0; s <= stop; s += HOP) L.push(partials(x, s, f)); if (L.length < 12) return;
    const before = partials(x, Math.round((p.t - 0.1) * FS), f), top = Math.max(...L.slice(0, 5)), floor = Math.max(before + 3, Math.min(...L) - 0.01), T = (k: number) => 0.015 + (k * HOP) / FS; let end = L.findIndex((v, k) => k > 5 && v < floor); if (end < 0) end = L.length; const hit = L.findIndex((v, k) => k > 2 && k < end && v <= top - 20 && (L[k + 1] ?? -999) <= top - 19); let ring: number | null = null, whole = false;
    if (hit > 0) { const a = L[hit - 1], b = L[hit]; ring = T(hit - 1) + ((a - (top - 20)) / Math.max(1e-3, a - b)) * (HOP / FS); whole = true; }
    else { const k0 = Math.max(6, Math.floor(end * 0.35)), n = end - k0; if (n >= 10) { let sx = 0, sy = 0, sxx = 0, sxy = 0; for (let k = k0; k < end; k++) { sx += T(k); sy += L[k]; sxx += T(k) ** 2; sxy += T(k) * L[k]; } const m = (n * sxy - sx * sy) / (n * sxx - sx * sx), c = (sy - m * sx) / n; if (m < -2.5 && (T(end - 1) > 0.7 || top - L[end - 1] > 8)) ring = Math.min(8, (top - 20 - c) / m); } }
    out.push({ t: Math.round(p.t * 1000) / 1000, c: Math.round(p.top), lv: Math.round(top * 10) / 10, ring: ring == null ? null : Math.round(ring * 100) / 100, whole });
  }); return out;
}
/** Whether a recording is the test at all: four courses with three long notes each. Ordinary playing hardly ever lets a note ring. */
export const isTest = (h: Heard) => h.n >= 12 && h.courses.filter((c) => (c.long || 0) >= 3).length >= 4;
/** What a run over all courses says. `course` names the course a pitch is played on and whether it is the open string, which rings much longer than a stopped one. */
export function heardOf(R: Rung[], course: (c: number) => { i: number; ar: string; open: boolean; low: boolean } | null, name: (c: number) => string): Heard {
  const G = R.filter((r) => r.ring != null) as (Rung & { ring: number })[], by = new Map<number, { ar: string; low: boolean; lv: number[]; ring: number[] }>(); for (const r of R) { const k = course(r.c); if (!k) continue; const g = by.get(k.i) || { ar: k.ar, low: k.low, lv: [], ring: [] }; g.lv.push(r.lv); if (r.ring != null) g.ring.push(r.ring); by.set(k.i, g); }
  const C = [...by.values()].filter((g) => g.lv.length >= 2).map((g) => ({ ar: g.ar, lv: Math.round(10 * median(g.lv)) / 10, ring: Math.round(100 * (median(g.ring) || 0)) / 100, n: g.lv.length, long: g.ring.length })), even = [...by.values()].filter((g) => g.lv.length >= 2 && !g.low).map((g) => ({ ar: g.ar, v: median(g.lv) })).sort((a, b) => b.v - a.v), last = even[even.length - 1]; // the microphone of a phone takes the lowest course down by itself
  // a note is called dead when every pluck of it dies in less than half the time of the notes around it
  const F = G.filter((r) => !course(r.c)?.open), pitch = new Map<number, (Rung & { ring: number })[]>(); for (const r of F) { const k = [...pitch.keys()].find((q) => Math.abs(q - r.c) < 28); if (k == null) pitch.set(r.c, [r]); else pitch.get(k)!.push(r); }
  const dead: Heard['dead'] = []; for (const [c, A] of pitch) { const near = F.filter((r) => Math.abs(r.c - c) >= 28 && Math.abs(r.c - c) < 520).map((r) => r.ring); if (near.length < 4) continue; const m = median(near); if (A.every((r) => r.ring < 0.5 * m)) dead.push({ t: A[0].t, c, ar: name(c), on: course(c)?.ar, ring: Math.max(...A.map((r) => r.ring)) }); }
  return { n: G.length, ring: Math.round(100 * (median(G.map((r) => r.ring)) || 0)) / 100, spread: even.length > 1 ? Math.round(10 * (even[0].v - last.v)) / 10 : 0, ...(even.length > 1 ? { loud: even[0].ar, faint: last.ar } : {}), courses: C, dead: dead.sort((a, b) => a.c - b.c) };
}
