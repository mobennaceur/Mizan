/* A small wooden room around the instruments: a few reflections from near walls, then a short soft tail that loses its high parts first. */
import { fft } from './dsp.ts';
import { rng } from './percussion.ts';
export function roomOf(fs: number, seconds = 0.9): [Float32Array, Float32Array] {
  const n = Math.round(fs * seconds), out: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)];
  out.forEach((d, k) => {
    const r = rng(91 + k), near = [6.1, 9.7, 13.9, 17.3, 23.1, 28.7, 34.9, 43.3, 52.6]; near.forEach((ms, i) => { const at = Math.round(((ms * (k ? 1.07 : 0.96) + r() * 1.5) / 1000) * fs), g = 0.42 * Math.pow(0.84, i) * (r() < 0.5 ? -1 : 1) * (i % 2 === k ? 1 : 0.6), w = Math.max(2, Math.round(fs * 0.00009 * (1 + i * 0.5))); for (let j = -2 * w; j <= 2 * w; j++) if (at + j > 0 && at + j < n) d[at + j] += (g / w) * Math.exp(-0.5 * (j / (w * 0.7)) ** 2); });
    let lp = 0; for (let i = Math.round(fs * 0.012); i < n; i++) { const t = i / fs, a = Math.min(0.9, 0.35 + 1.1 * t); lp += (1 - a) * (r() * 2 - 1 - lp); d[i] += lp * 0.16 * Math.exp(-t * 11.5) * Math.min(1, (t - 0.012) / 0.03) * 1.6; }
  }); return out;
}
/** Adds the room to a finished track, in place. */
export function inRoom(y: Float32Array, fs: number, amount: number): void { const [L, R] = roomOf(fs), ir = L.map((v, i) => (v + R[i]) / 2); let e = 0; for (const v of ir) e += v * v; behind(y, ir, amount / Math.sqrt(e || 1)); }
/** Adds to a track what something else answers to it: a room, or the open strings of an oud. In place. */
export function behind(y: Float32Array, ir: Float32Array, g = 1): void {
  const size = 1 << Math.ceil(Math.log2(ir.length * 2)), hop = size - ir.length, A = new Float64Array(size), B = new Float64Array(size); for (let i = 0; i < ir.length; i++) A[i] = ir[i] * g; fft(A, B);
  const dry = y.slice(); for (let at = 0; at < y.length; at += hop) { const re = new Float64Array(size), im = new Float64Array(size), n = Math.min(hop, y.length - at); for (let i = 0; i < n; i++) re[i] = dry[at + i]; fft(re, im); for (let k = 0; k < size; k++) { const a = re[k] * A[k] - im[k] * B[k]; im[k] = -(re[k] * B[k] + im[k] * A[k]); re[k] = a; } fft(re, im); for (let i = 0; i < size && at + i < y.length; i++) y[at + i] += re[i] / size; }
}
