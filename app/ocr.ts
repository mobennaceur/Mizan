/* Reads the letters over the first staff of a sheet, on the phone itself: Tesseract, compiled for the browser, with its Arabic and its French letters (which are the Latin ones with their accents).
   Its files are fetched when the first sheet is read and stay with the app from then on. Nothing is sent anywhere. */
import { inkOf } from '../engine/stafffind.ts';
import { type Naming, type TextLine, letterLines, namesOn } from '../engine/title.ts';

const base = () => new URL('ocr/', document.baseURI).href, FILES = ['tesseract.js', 'worker.js', 'core.js', 'ara.traineddata.gz', 'fra.traineddata.gz']; let lib: Promise<any> | null = null;
/** The letters cannot be read now: their files are not with the app yet, and there is no connection to fetch them. */
export class Later extends Error {}
const kept = async (f: string) => { try { return !!(await caches.match(base() + f)); } catch { return false; } };
/** Whether the letters can be read now. Asked before anything is fetched: a phone without a connection is not sent for files that it cannot reach. The app from the store carries them itself. */
export async function lettersHere(): Promise<boolean> { if (navigator.onLine !== false || (globalThis as any).Capacitor?.isNativePlatform?.()) return true; for (const f of FILES) if (!(await kept(f))) return false; return true; }
/** The letters of both scripts stay with the app from the first sheet on, whichever that sheet needed. */
async function keepAll() { if (navigator.onLine === false || !navigator.serviceWorker?.controller) return; for (const f of FILES) if (!(await kept(f))) await fetch(base() + f).then((r) => r.arrayBuffer()).catch(() => { /* another time */ }); }
const open = () => (lib ??= lettersHere().then((ok) => { if (!ok) throw new Later('letters'); return import(/* @vite-ignore */ base() + 'tesseract.js'); }).then((m) => m.default ?? m).catch((e) => { lib = null; throw e; }));
/** Grey picture to a sheet that the reader of letters takes. */
function sheet(g: Uint8Array, w: number, h: number, m: number): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = w + 2 * m; c.height = h + 2 * m; const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); const d = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { d.data[4 * i] = d.data[4 * i + 1] = d.data[4 * i + 2] = g[i]; d.data[4 * i + 3] = 255; } x.putImageData(d, m, m); return c; }
/** A box of a grey picture in another size. */
export function boxOf(p: { gray: Uint8Array; w: number; h: number }, b: { x0: number; y0: number; x1: number; y1: number }, H: number): { g: Uint8Array; w: number; h: number } {
  const X0 = Math.max(0, b.x0), Y0 = Math.max(0, b.y0), cw = Math.min(p.w, b.x1) - X0, ch = Math.min(p.h, b.y1) - Y0, q = H / ch, w = Math.max(8, Math.round(cw * q)), h = Math.max(8, Math.round(ch * q)), o = new Uint8Array(w * h), r = Math.max(1, Math.min(6, Math.ceil(1 / q)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let u = 0; u < r; u++) for (let v = 0; v < r; v++) { const fx = Math.max(0, Math.min(p.w - 1.001, X0 + (x + (u + 0.5) / r) / q - 0.5)), fy = Math.max(0, Math.min(p.h - 1.001, Y0 + (y + (v + 0.5) / r) / q - 0.5)), ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy, k = iy * p.w + ix; a += (p.gray[k] * (1 - ax) + p.gray[k + 1] * ax) * (1 - ay) + (p.gray[k + p.w] * (1 - ax) + p.gray[k + p.w + 1] * ax) * ay; } o[y * w + x] = a / (r * r); } return { g: o, w, h };
}
/** The size and the margin a line is shown in: the same letters are read better in one than in another, and the surest reading stays. */
const WAYS: [number, number][] = [[56, 0], [35, 14], [56, 18], [45, 0]];
/** The same for a word over a line: the height of its letters in dots, the white around it, and how much of the paper is shown with it, in heights. */
const WORDS: [number, number, number][] = [[24, 14, 0.6], [27, 14, 0.3], [29, 24, 0.12]];
/** Words that stand over or under a line, in Latin letters: rit., a tempo, accel. What each box says; it is shown in other sizes until known says that this is a word it looks for. */
export async function readWords(p: { gray: Uint8Array; w: number; h: number }, B: [number, number, number, number][], known: (w: string) => boolean, stop?: () => void): Promise<string[]> {
  const T = await open(), u = base(), W = await T.createWorker(['fra'], 1, { workerPath: u + 'worker.js', corePath: u + 'core.js', langPath: u.slice(0, -1), gzip: true, cacheMethod: 'none', workerBlobURL: false, logger() { /* no words about it */ }, errorHandler() { /* told by the promise */ } }), out: string[] = [];
  /** a row of the picture that is one line across: the staff itself, which is no part of a word */
  const line = (y: number, x0: number, x1: number, mid: number) => { let n = 0; for (let x = x0; x < x1; x++) if (p.gray[y * p.w + x] < mid) n++; return n > 0.6 * (x1 - x0); };
  try { await W.setParameters({ tessedit_pageseg_mode: '7' });
    for (const b of B) { stop?.(); const [x0, y0, x1, y1] = [Math.max(0, Math.floor(b[0])), Math.max(0, Math.floor(b[1])), Math.min(p.w, Math.ceil(b[2])), Math.min(p.h, Math.ceil(b[3]))]; let lo = 255, hi = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = p.gray[y * p.w + x]; if (v < lo) lo = v; if (v > hi) hi = v; }
      let best = '', conf = 0; for (const [H, mg, pad] of WORDS) { const m = pad * (y1 - y0) + 2; let up = y0, low = y1; while (up > 0 && y0 - up < m && !line(up - 1, x0, x1, (lo + hi) / 2)) up--; while (low < p.h && low - y1 < m && !line(low, x0, x1, (lo + hi) / 2)) low++; if (up > y0 - m) up = Math.min(y0, up + 1); if (low < y1 + m) low = Math.max(y1, low - 1);
        const c = boxOf(p, { x0: x0 - m, y0: up, x1: x1 + m, y1: low }, (H * (low - up)) / (y1 - y0)), cv = sheet(c.g, c.w, c.h, mg), r = await W.recognize(cv, {}, { text: true, blocks: false }), w = String(r.data.text || '').replace(/\s+/g, ' ').trim(); cv.width = cv.height = 0; if (known(w)) { best = w; conf = 100; break; } if (r.data.confidence > conf) { conf = r.data.confidence; best = w; } }
      out.push(best); } }
  finally { try { await W.terminate(); } catch { /* gone already */ } void keepAll(); } return out;
}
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
  } finally { try { await W.terminate(); } catch { /* gone already */ } void keepAll(); }
  return namesOn(L, { w: p.w, h: p.h, top, s });
}
