/* Signal processing helpers: FFT, windows, resampling, biquad filters, peak picking. No DOM. */
export interface Biquad { b0: number; b1: number; b2: number; a1: number; a2: number }
const tw = new Map<number, { c: Float64Array; s: Float64Array; rev: Uint32Array }>();

function twiddles(n: number) {
  let t = tw.get(n);
  if (t) return t;
  const c = new Float64Array(n >> 1), s = new Float64Array(n >> 1);
  for (let i = 0; i < n >> 1; i++) { const a = (-2 * Math.PI * i) / n; c[i] = Math.cos(a); s[i] = Math.sin(a); }
  const bits = Math.round(Math.log2(n));
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) { let r = 0, x = i; for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
  t = { c, s, rev };
  tw.set(n, t);
  return t;
}

/** In-place complex FFT, length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  const { c, s, rev } = twiddles(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = i + j, b = a + half;
        const tr = re[b] * c[k] - im[b] * s[k];
        const ti = re[b] * s[k] + im[b] * c[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

const winCache = new Map<number, Float64Array>();
export function hann(n: number): Float64Array {
  let w = winCache.get(n);
  if (!w) {
    w = new Float64Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    winCache.set(n, w);
  }
  return w;
}

/** Magnitude spectrum (bins 0..nfft/2) of x[start..start+len) with a Hann window, zero padded to nfft. */
export function magnitude(x: Float32Array, start: number, len: number, nfft: number, work?: any): Float64Array {
  const re = work && work.re && work.re.length === nfft ? work.re : new Float64Array(nfft);
  const im = work && work.im && work.im.length === nfft ? work.im : new Float64Array(nfft);
  re.fill(0); im.fill(0);
  const w = hann(len);
  for (let i = 0; i < len; i++) {
    const k = start + i;
    re[i] = k >= 0 && k < x.length ? x[k] * w[i] : 0;
  }
  fft(re, im);
  const out = work && work.mag && work.mag.length === (nfft >> 1) + 1 ? work.mag : new Float64Array((nfft >> 1) + 1);
  for (let i = 0; i <= nfft >> 1; i++) out[i] = Math.hypot(re[i], im[i]);
  if (work) { work.re = re; work.im = im; work.mag = out; }
  return out;
}

/** Windowed-sinc resampler (polyphase table), good enough for analysis. */
export function resample(x: Float32Array, sr1: number, sr2: number): Float32Array {
  if (sr1 === sr2) return x;
  const ratio = sr1 / sr2;
  const n = Math.floor(x.length / ratio);
  const out = new Float32Array(n);
  const fc = (0.45 * Math.min(sr1, sr2)) / sr1; // cycles per input sample
  const hw = Math.ceil(9 * Math.max(1, ratio));
  const P = 64;
  const taps = 2 * hw;
  const table = new Float32Array((P + 1) * taps);
  for (let p = 0; p <= P; p++) {
    let sum = 0;
    for (let k = 0; k < taps; k++) {
      const d = k - hw + 1 - p / P;
      const sinc = d === 0 ? 1 : Math.sin(2 * Math.PI * fc * d) / (2 * Math.PI * fc * d);
      const wv = 0.42 + 0.5 * Math.cos((Math.PI * d) / hw) + 0.08 * Math.cos((2 * Math.PI * d) / hw);
      const v = 2 * fc * sinc * (Math.abs(d) < hw ? wv : 0);
      table[p * taps + k] = v; sum += v;
    }
    for (let k = 0; k < taps; k++) table[p * taps + k] /= sum;
  }
  for (let i = 0; i < n; i++) {
    const c = i * ratio;
    const base = Math.floor(c);
    const p = Math.round((c - base) * P);
    const t0 = base - hw + 1;
    const off = p * taps;
    let acc = 0;
    const lo = Math.max(0, -t0), hi = Math.min(taps, x.length - t0);
    for (let k = lo; k < hi; k++) acc += x[t0 + k] * table[off + k];
    out[i] = acc;
  }
  return out;
}

/** RBJ biquad coefficients. type: 'lp' | 'hp' | 'bp' */
export function biquad(type: 'lp' | 'hp' | 'bp', f0: number, q: number, fs: number): Biquad {
  const w0 = (2 * Math.PI * f0) / fs, cw = Math.cos(w0), sw = Math.sin(w0), al = sw / (2 * q);
  let b0, b1, b2;
  if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; }
  else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; }
  else { b0 = al; b1 = 0; b2 = -al; }
  const a0 = 1 + al;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * cw) / a0, a2: (1 - al) / a0 };
}

export function runBiquad(x: Float32Array, c: Biquad, reverse = false): Float32Array {
  const n = x.length, y = new Float32Array(n);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  if (!reverse) {
    for (let i = 0; i < n; i++) {
      const v = c.b0 * x[i] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
  } else {
    for (let i = n - 1; i >= 0; i--) {
      const v = c.b0 * x[i] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
  }
  return y;
}

/** Zero-phase filtering with a cascade of biquads (forward then backward). */
export function filtfilt(x: Float32Array, coefs: Biquad[]): Float32Array {
  let y = x;
  for (const c of coefs) { y = runBiquad(y, c, false); y = runBiquad(y, c, true); }
  return y;
}

/** Moving average of width w (odd/even ok), centred, via cumulative sums. */
export function movingAverage(x: ArrayLike<number>, w: number): Float32Array {
  const n = x.length, out = new Float32Array(n);
  const cs = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cs[i + 1] = cs[i] + x[i];
  const h = w >> 1;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - h), b = Math.min(n, i - h + w);
    out[i] = (cs[b] - cs[a]) / (b - a);
  }
  return out;
}

/** Peaks like scipy.signal.find_peaks(height, distance). */
export function findPeaks(y: ArrayLike<number>, height: number, distance = 0): number[] {
  const cand: number[] = [];
  for (let i = 1; i < y.length - 1; i++) {
    if (y[i] > y[i - 1] && y[i] >= y[i + 1] && y[i] >= height) cand.push(i);
  }
  if (!distance || cand.length < 2) return cand;
  const order = cand.slice().sort((a, b) => y[b] - y[a]);
  const keep = new Uint8Array(cand.length).fill(1);
  const pos = new Map(cand.map((v, i) => [v, i]));
  for (const p of order) {
    const ip = pos.get(p)!;
    if (!keep[ip]) continue;
    for (let k = ip - 1; k >= 0 && p - cand[k] < distance; k--) keep[k] = 0;
    for (let k = ip + 1; k < cand.length && cand[k] - p < distance; k++) keep[k] = 0;
  }
  return cand.filter((_, i) => keep[i]);
}

export function median(a: ArrayLike<number>): number {
  const b = Array.from(a).filter(Number.isFinite).sort((x, y) => x - y);
  if (!b.length) return NaN;
  const m = b.length >> 1;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
}
export function medfilt(x: ArrayLike<number>, k: number): Float32Array {
  const n = x.length, h = k >> 1, out = new Float32Array(n), buf = new Array(k);
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = -h; j <= h; j++) { const q = Math.min(n - 1, Math.max(0, i + j)); buf[c++] = x[q]; }
    buf.sort((a, b) => a - b);
    out[i] = buf[h];
  }
  return out;
}
export function mean(a: ArrayLike<number>): number { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : NaN; }
export function std(a: ArrayLike<number>): number { const m = mean(a); let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return a.length ? Math.sqrt(s / a.length) : NaN; }
