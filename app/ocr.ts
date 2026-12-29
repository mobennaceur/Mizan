/* Reads the letters over the first staff of a sheet, on the phone itself: Tesseract, compiled for the browser, with its Arabic and its French letters (which are the Latin ones with their accents).
   Its files are fetched when the first sheet is read and stay with the app from then on. Nothing is sent anywhere. */
import { inkOf } from '../engine/stafffind.ts';
import { type Naming, type TextLine, letterLines, namesOn } from '../engine/title.ts';

const base = () => new URL('ocr/', document.baseURI).href; let lib: Promise<any> | null = null;
const open = () => (lib ??= import(/* @vite-ignore */ base() + 'tesseract.js').then((m) => m.default ?? m).catch((e) => { lib = null; throw e; }));
/** Grey picture to a sheet that the reader of letters takes. */
function sheet(g: Uint8Array, w: number, h: number, m: number): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = w + 2 * m; c.height = h + 2 * m; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); const d = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { d.data[4 * i] = d.data[4 * i + 1] = d.data[4 * i + 2] = g[i]; d.data[4 * i + 3] = 255; } x.putImageData(d, m, m); return c; }
/** A box of a grey picture in another size. */
export function boxOf(p: { gray: Uint8Array; w: number; h: number }, b: { x0: number; y0: number; x1: number; y1: number }, H: number): { g: Uint8Array; w: number; h: number } {
  const X0 = Math.max(0, b.x0), Y0 = Math.max(0, b.y0), cw = Math.min(p.w, b.x1) - X0, ch = Math.min(p.h, b.y1) - Y0, q = H / ch, w = Math.max(8, Math.round(cw * q)), h = Math.max(8, Math.round(ch * q)), o = new Uint8Array(w * h), r = Math.max(1, Math.min(6, Math.ceil(1 / q)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let u = 0; u < r; u++) for (let v = 0; v < r; v++) { const fx = Math.max(0, Math.min(p.w - 1.001, X0 + (x + (u + 0.5) / r) / q - 0.5)), fy = Math.max(0, Math.min(p.h - 1.001, Y0 + (y + (v + 0.5) / r) / q - 0.5)), ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy, k = iy * p.w + ix; a += (p.gray[k] * (1 - ax) + p.gray[k + 1] * ax) * (1 - ay) + (p.gray[k + p.w] * (1 - ax) + p.gray[k + p.w + 1] * ax) * ay; } o[y * w + x] = a / (r * r); } return { g: o, w, h };
}
/** The size and the margin a line is shown in: the same letters are read better in one than in another, and the surest reading stays. */
const WAYS: [number, number][] = [[56, 0], [35, 14], [56, 18], [45, 0]];
/** The names over the first staff of a page. top: where the staff begins; s: the space between two of its lines. Null when nothing is written there. */
export async function readNames(p: { gray: Uint8Array; w: number; h: number }, top: number, s: number, stop?: () => void): Promise<Naming | null> {
  const H = Math.min(p.h, Math.max(1, Math.round(top))), b = inkOf(p.gray.subarray(0, p.w * H), p.w, H), B = letterLines(b, p.w, top, s); if (!B.length) return null; const T = await open(), u = base(), L: TextLine[] = B.map((q) => ({ ...q, text: '', conf: 0 }));
  const W = await T.createWorker(['ara'], 1, { workerPath: u + 'worker.js', corePath: u + 'core.js', langPath: u.slice(0, -1), gzip: true, cacheMethod: 'none', workerBlobURL: false, logger() { /* no words about it */ }, errorHandler() { /* told by the promise */ } });
  try {
    for (const lang of ['ara', 'lat'] as const) {
      if (lang === 'lat') { if (L.some((q) => q.lang === 'ara' && q.conf > 80) && !L.some((q) => !q.text)) break; await W.reinitialize(['fra'], 1); } await W.setParameters({ tessedit_pageseg_mode: '7' });
      for (const q of B) { if (lang === 'lat' && L.some((z) => z.x0 === q.x0 && z.y0 === q.y0 && z.lang === 'ara' && z.conf > 84)) continue; stop?.(); const h0 = q.y1 - q.y0, m = 0.28 * h0 + 2, box = { x0: q.x0 - m, y0: q.y0 - m, x1: q.x1 + m, y1: Math.min(top, q.y1 + m) }; let best = { text: '', conf: 0 };
        for (const [H0, mg] of WAYS) { const c = boxOf(p, box, H0 * (1 + 0.56)), cv = sheet(c.g, c.w, c.h, mg), r = await W.recognize(cv, {}, { text: true, blocks: false }); cv.width = cv.height = 0; if (r.data.confidence > best.conf) best = { text: String(r.data.text || '').replace(/\s+/g, ' ').trim(), conf: r.data.confidence }; if (best.conf > 88) break; }
        if (best.text) L.push({ ...q, ...best, lang }); }
    }
  } finally { try { await W.terminate(); } catch { /* gone already */ } }
  return namesOn(L, { w: p.w, h: p.h, top, s });
}
