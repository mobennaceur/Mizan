/* The second look of the reader, on small drawings whose every line is known: heads shaped like a cross, the dashes of an octave line and the hook at its end, slides between two heads. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { type Figure, crosses, dashes, lineBetween, octaves } from '../engine/closer.ts'; import { NH, NS, TOP } from '../engine/readnet.ts';
const W = 640, at = (I: Float32Array, u: number, v: number, q: number) => { const x = Math.round(u * NS), y = Math.round((v + TOP) * NS); if (x >= 0 && x < W && y >= 0 && y < NH) I[y * W + x] = Math.max(I[y * W + x], q); };
/** Five lines, and nothing on them yet. Places are in spaces: along the staff, and down from its highest line. */
const staff = (): Float32Array => { const I = new Float32Array(W * NH); for (let l = 0; l < 5; l++) for (let x = 0; x < W; x++) I[(TOP + l) * NS * W + x] = 0.9; return I; };
const line = (I: Float32Array, u0: number, v0: number, u1: number, v1: number, thick = 0.12, q = 1) => { const L = Math.hypot(u1 - u0, v1 - v0), n = Math.ceil(L * 25); for (let i = 0; i <= n; i++) for (let d = -thick / 2; d <= thick / 2 + 1e-6; d += 0.04) at(I, u0 + ((u1 - u0) * i) / n - (d * (v1 - v0)) / L, v0 + ((v1 - v0) * i) / n + (d * (u1 - u0)) / L, q); };
const head = (I: Float32Array, u: number, v: number) => { for (let a = -0.7; a <= 0.7; a += 0.05) for (let b = -0.55; b <= 0.55; b += 0.05) if (((a * 0.93 - b * 0.36) / 0.66) ** 2 + ((a * 0.36 + b * 0.93) / 0.44) ** 2 <= 1) at(I, u + a, v + b, 1); }, cross = (I: Float32Array, u: number, v: number) => { line(I, u - 0.52, v - 0.44, u + 0.52, v + 0.44, 0.16); line(I, u - 0.52, v + 0.44, u + 0.52, v - 0.44, 0.16); };

test('heads shaped like a cross are found on a line and between two, with a stem or without; round heads are not', () => {
  const I = staff(); cross(I, 10, 2); line(I, 10.5, 2, 10.5, -1.4); cross(I, 20, 1.5); cross(I, 30, -1.5); line(I, 29.5, -1.5, 29.5, 2); head(I, 40, 2.5); line(I, 40.6, 2.4, 40.6, -1); head(I, 50, 3);
  const L = crosses(I, W).filter((c) => c.q >= 0.55).sort((a, b) => a.u - b.u); assert.deepEqual(L.map((c) => [Math.round(c.u), c.v]), [[10, 2], [20, 1.5], [30, -1.5]], JSON.stringify(L));
});
const eight = (u: number, v: number): Figure => ({ k: 'num', n: 8, p: 1, u, v, w: 1, h: 1.5 });
test('the dashes of an octave line are followed to their end, pale ones too, and its hook says whose it is', () => {
  for (const q of [1, 0.32]) { const I = staff(); for (let u = 11; u < 40; u += 1) line(I, u, -2.4, u + 0.4, -2.4, 0.1, q); line(I, 40, -2.4, 40, -1.4, 0.12, q); const d = dashes(I, W, 10.55, -2); assert.ok(d && Math.abs(d.end - 39.6) < 0.7 && d.n > 25, JSON.stringify(d)); const [o] = octaves(I, W, [eight(10, -2)], new Set()); assert.equal(o.oct, 1); assert.equal(o.hook, 1); }
  const I = staff(); for (let u = 11; u < 30; u += 1) line(I, u, 7, u + 0.4, 7); line(I, 30, 7, 30, 6); const [low] = octaves(I, W, [eight(10, 7)], new Set()); assert.equal(low.oct, -1); assert.equal(low.hook, -1);
  // an 8 with nothing behind it, or with letters behind it, is no octave line
  assert.deepEqual(octaves(staff(), W, [eight(10, -2)], new Set()), []); const T = staff(); [11.2, 12.4, 13, 14.9, 15.2, 17.1].forEach((u, i) => line(T, u, -2.6 + (i % 3) * 0.2, u + (i % 2 ? 0.2 : 0.9), -2.4)); assert.deepEqual(octaves(T, W, [eight(10, -2)], new Set()), []);
});
test('a slide is a thin line of its own between two heads: not a beam, not a line of the staff, not an empty place', () => {
  const I = staff(); line(I, 11, 2.6, 15, 0.9, 0.12); assert.ok(lineBetween(I, W, 11.1, 2.55, 14.9, 0.95) > 0.8); assert.ok(lineBetween(I, W, 21, 2.6, 25, 0.9) < 0.2); line(I, 31, -1.4, 35, -2.2, 0.5); assert.ok(lineBetween(I, W, 31, -1.4, 35, -2.2) < 0.3);
  // a broken line is one too
  const B = staff(); for (let k = 0; k < 7; k++) line(B, 11 + k * 0.6, 2.7 - k * 0.27, 11.4 + k * 0.6, 2.52 - k * 0.27, 0.12); assert.ok(lineBetween(B, W, 11.1, 2.65, 14.9, 0.94) > 0.6);
});
