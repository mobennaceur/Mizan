/* The recorded strokes of the drums (tools/drums.py makes the file from recordings that may be used by everybody). Reading it is plain arithmetic, so a thread, the page and the tests hear the same thing. */
export interface DrumBank { rules: [number, number][]; items: Record<string, { fs: number; /** bits of a number */ bits: number; /** where it begins, how many numbers it has, how much faster it is played, and whether it is a strong stroke */ ways: [number, number, number, 0 | 1][] }>; data: Uint8Array }
/** How many recordings there are of the strong stroke and of the soft one. It stands here and not only in the file, so that the drummer chooses the same ones before the file has come. */
export const TAKES: Record<string, [number, number]> = { 'darbuka.D': [8, 6], 'darbuka.T': [7, 5], 'darbuka.K': [6, 4], 'darbuka.S': [6, 3], 'dohola.D': [5, 3], 'dohola.T': [5, 2], 'dohola.S': [4, 1], 'riqq.D': [5, 3], 'riqq.T': [5, 4], 'riqq.K': [4, 3], 'riqq.J': [5, 3], 'riqq.j': [5, 5], 'daff.D': [4, 2], 'daff.T': [4, 2], 'daff.K': [2, 2], 'bendir.D': [4, 2], 'bendir.T': [3, 2], 'bendir.K': [2, 2], 'tar.D': [3, 3], 'tar.T': [3, 3], 'tar.K': [3, 3], 'tar.J': [4, 3], 'tar.j': [4, 3], 'tabl.D': [4, 2], 'tabl.T': [4, 2], 'guellal.D': [4, 2], 'guellal.T': [4, 2], 'taarija.D': [3, 2], 'taarija.T': [3, 2], 'naqqarat.D': [2, 2], 'naqqarat.T': [2, 2], 'sagat.o': [4, 2], 'sagat.x': [4, 2], 'krakeb.x': [3, 2], 'krakeb.o': [3, 2], 'claps.X': [6, 3], 'shaker.x': [6, 6] };

export function openBank(b: ArrayBuffer): DrumBank {
  const v = new DataView(b), n = b.byteLength > 8 && v.getUint32(0, false) === 0x4d444232 ? v.getUint32(4, true) : 0; if (!n || 8 + n > b.byteLength) throw new Error('not a bank of drums');
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))); return { rules: h.rules, items: h.items, data: new Uint8Array(b, 8 + n) };
}
/** One recording. A block is 32 numbers: each is guessed from the two before it by one of sixteen rules, and a few bits say what the guess has missed. */
function unpack(B: DrumBank, at: number, n: number, w: number): Float32Array {
  const y = new Float32Array(n), D = B.data, half = 1 << (w - 1), all = 1 << w; let p = 0, q = 0;
  for (let i = 0, o = at; i < n; i += 32, o += 1 + 4 * w) {
    const sh = D[o] >> 4, [a, b] = B.rules[D[o] & 15]; let bits = 0, have = 0, k = o + 1;
    for (let j = 0; j < 32; j++) { while (have < w) { bits = ((bits << 8) | D[k++]) & 0xffffff; have += 8; } have -= w; let c = (bits >> have) & (all - 1); if (c >= half) c -= all; let x = ((a * p + b * q) >> 13) + (c << sh); x = x < -32768 ? -32768 : x > 32767 ? 32767 : x; q = p; p = x; if (i + j < n) y[i + j] = x / 32000; }
  }
  return y;
}
const W = 12; let table: Float32Array | null = null; const PH = 256;
/** A window around a wave that passes everything a phone can sound: 24 neighbours for every number. */
function kernel(): Float32Array { if (table) return table; const t = new Float32Array((PH + 1) * 2 * W); for (let f = 0; f <= PH; f++) for (let k = 0; k < 2 * W; k++) { const x = k - W + 1 - f / PH, s = Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x), z = x / W; t[f * 2 * W + k] = Math.abs(z) >= 1 ? 0 : s * (0.42 + 0.5 * Math.cos(Math.PI * z) + 0.08 * Math.cos(2 * Math.PI * z)); } return (table = t); }
/** One of the recordings of a stroke, at the rate that is asked for: a strong one below 16, a soft one from there on. Null when the bank does not have it. */
export function recorded(B: DrumBank, key: string, way: number, fs: number): Float32Array | null {
  const it = B.items[key]; if (!it) return null; const L = it.ways.filter((w) => (way < 16) === !!w[3]), M = L.length ? L : it.ways, [at, n, r] = M[(way % 16) % M.length], x = unpack(B, at, n, it.bits), step = (it.fs * r) / fs, m = Math.floor((n - 1) / step), y = new Float32Array(m); if (Math.abs(step - 1) < 1e-9) return x;
  const T = kernel(); for (let i = 0; i < m; i++) { const t = i * step, a = Math.floor(t), f = Math.round((t - a) * PH) * 2 * W; let s = 0; for (let k = 0; k < 2 * W; k++) { const j = a + k - W + 1; if (j >= 0 && j < n) s += x[j] * T[f + k]; } y[i] = s; } return y;
}
