/* The recorded strokes of the drums (tools/drums.py makes the file from recordings that belong to everybody). Reading it is plain arithmetic, so a thread, the page and the tests hear the same thing. */
export interface DrumBank { rules: [number, number][]; items: Record<string, { fs: number; /** where it begins, how many numbers it has, and how much faster it is played */ ways: [number, number, number][] }>; data: Uint8Array }

export function openBank(b: ArrayBuffer): DrumBank {
  const v = new DataView(b), n = b.byteLength > 8 && v.getUint32(0, false) === 0x4d444231 ? v.getUint32(4, true) : 0; if (!n || 8 + n > b.byteLength) throw new Error('not a bank of drums');
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))); return { rules: h.rules, items: h.items, data: new Uint8Array(b, 8 + n) };
}
/** One recording. A block is 28 numbers: each is guessed from the two before it by one of sixteen rules, and four bits say what the guess has missed. */
function unpack(B: DrumBank, at: number, n: number): Float32Array {
  const y = new Float32Array(n), D = B.data; let p = 0, q = 0;
  for (let i = 0, o = at; i < n; i += 28, o += 15) {
    const sh = D[o] >> 4, [a, b] = B.rules[D[o] & 15];
    for (let j = 0; j < 28; j++) { const c = D[o + 1 + (j >> 1)], k = j & 1 ? c & 15 : c >> 4; let w = ((a * p + b * q) >> 13) + ((k > 7 ? k - 16 : k) << sh); w = w < -32768 ? -32768 : w > 32767 ? 32767 : w; q = p; p = w; if (i + j < n) y[i + j] = w / 32000; }
  }
  return y;
}
const W = 12; let table: Float32Array | null = null; const PH = 256;
/** A window around a wave that passes everything a phone can sound: 24 neighbours for every number. */
function kernel(): Float32Array { if (table) return table; const t = new Float32Array((PH + 1) * 2 * W); for (let f = 0; f <= PH; f++) for (let k = 0; k < 2 * W; k++) { const x = k - W + 1 - f / PH, s = Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x), z = x / W; t[f * 2 * W + k] = Math.abs(z) >= 1 ? 0 : s * (0.42 + 0.5 * Math.cos(Math.PI * z) + 0.08 * Math.cos(2 * Math.PI * z)); } return (table = t); }
/** A stroke in one of its four ways, two strong and two soft, at the rate that is asked for. Null when the bank does not have it. */
export function recorded(B: DrumBank, key: string, way: number, fs: number): Float32Array | null {
  const it = B.items[key]; if (!it) return null; const [at, n, r] = it.ways[((way % 4) + 4) % 4], x = unpack(B, at, n), step = (it.fs * r) / fs, m = Math.floor((n - 1) / step), y = new Float32Array(m); if (Math.abs(step - 1) < 1e-9) return x;
  const T = kernel(); for (let i = 0; i < m; i++) { const t = i * step, a = Math.floor(t), f = Math.round((t - a) * PH) * 2 * W; let s = 0; for (let k = 0; k < 2 * W; k++) { const j = a + k - W + 1; if (j >= 0 && j < n) s += x[j] * T[f + k]; } y[i] = s; } return y;
}
