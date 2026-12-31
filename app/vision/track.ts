/* Finds the hands in chosen instants of a film, on the phone itself. The tracker (13 MB) is loaded only when a film is examined.
   Its data files carry a second ending, .wasm, because some hosts serve only file types they know. */
import { type HandFrame, type HandSeen, bends } from '../../engine/hands.ts';
import { guest } from '../faults.ts';
import { Film } from './frames.ts';
let loading: Promise<any> | null = null;
function load(): Promise<any> { return (loading ??= new Promise((ok, bad) => { const g = globalThis as any; if (g.Hands) return ok(g.Hands); const s = document.createElement('script'), base = new URL('vision/', document.baseURI).href; s.src = base + 'hands.js'; s.onload = () => (g.Hands ? ok(g.Hands) : bad(new Error('hands'))); s.onerror = () => { loading = null; bad(new Error('hands')); }; document.head.appendChild(s); })); }
/** Does the phone's graphics part answer? The place it takes for the question is given back at once. */
function draws(): boolean { try { const c = document.createElement('canvas'), g = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null, ok = !!g && !g.isContextLost() && !!g.getContextAttributes(); if (ok) g!.getExtension('WEBGL_lose_context')?.loseContext(); return ok; } catch { return false; } }
/** A drawing context and how much was drawn with it. The tracker also tries the phone's graphics out on contexts that it then leaves to be lost: the one in use is the one that draws. */
interface Drawn { g: WebGLRenderingContext; n: number }
/** Notes the drawing contexts that are made from now on, until the answer is called. */
function watchDrawing(gl: Drawn[]): () => void { const undo: (() => void)[] = []; for (const C of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas] as any[]) { const P = C?.prototype, f = P?.getContext; if (!f) continue; P.getContext = function (k: string, ...a: any[]) { const g = f.call(this, k, ...a); if (g && /webgl/.test(k) && !gl.some((q) => q.g === g)) { const q: Drawn = { g, n: 0 }; gl.push(q); for (const m of ['drawArrays', 'drawElements']) { const d = g[m]; try { g[m] = function (...x: any[]) { q.n++; return d.apply(g, x); }; } catch { /* not counted */ } } } return g; }; undo.push(() => { P.getContext = f; }); } return () => undo.forEach((u) => u()); }
/** Time for the hands, in ms. A phone that needs more looks at fewer notes (`less` gives the instants for so many pictures) instead of keeping the player waiting. */
const LIMIT = 60000;
export async function trackHands(film: Blob, all: number[], less: (max: number) => number[], onP: (p: number) => void, stop: { on: boolean; off?: AbortSignal }, limit = LIMIT): Promise<{ frames: HandFrame[]; aspect: number }> {
  const Hands = await load(), base = new URL('vision/', document.baseURI).href; let got: any = null, h: any = null, spare = 2, born = 0; const gl: Drawn[] = [], gone = () => { const u = gl.reduce((a, b) => (b.n > a.n ? b : a), { g: null as any, n: 0 }); return u.n > 0 && u.g.isContextLost(); };
  const start = async () => { born++; gl.length = 0; const back = watchDrawing(gl); try { h = new Hands({ locateFile: (f: string) => base + (/\.(data|tflite|binarypb)$/.test(f) ? f + '.wasm' : f) }); h.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: 0.45, minTrackingConfidence: 0.45, selfieMode: false }); h.onResults((r: any) => { got = r; }); await cap(Promise.resolve(h.initialize?.()), 120000); } finally { back(); } }, end = async () => { try { await h?.close?.(); } catch { /* closed */ } h = null; };
  /** The tracker can also stop without a word: no answer in this time counts as a stop. */
  const cap = (p: Promise<any>, ms: number) => new Promise<void>((ok, bad) => { const t = setTimeout(() => bad(new Error('silent')), ms); p.then(() => { clearTimeout(t); ok(); }, (e) => { clearTimeout(t); bad(e); }); });
  /** A phone short of memory can stop the tracker, and restart its graphics part with it. Once that is back, a new tracker takes over, twice at most; if that one stops too, the film is judged by its sound alone. */
  const sure = async (f: () => Promise<void>) => { for (;;) { try { if (!h) await start(); return await f(); } catch (e) { if (!spare--) throw e; await end(); for (let k = 0; k < 12; k++) { await new Promise((r) => setTimeout(r, 700)); if (draws()) break; } } } };
  const v = new Film(film); guest.comes();
  try {
    if (!(await v.open())) throw new Error('film'); const k = Math.min(1, 640 / Math.max(v.w, v.h)), c = document.createElement('canvas'); c.width = Math.round(v.w * k); c.height = Math.round(v.h * k); const g = c.getContext('2d', { willReadFrequently: true })!, frames: HandFrame[] = []; await sure(async () => {}); const cost: number[] = [], t0 = performance.now(); let times = all, slow = 0, vague = 0, age = born;
    /** A tracker whose graphics part is gone sees no hands and does not say so. The pictures at the end without hands are therefore not believed, and looked at again. */
    const blind = () => { while (frames.length && !frames[frames.length - 1].hands.length) frames.pop(); };
    for (let i = 0; i < times.length && !stop.on && !stop.off?.aborted; i++) {
      const a = performance.now(); if (a - t0 > 1.5 * limit) break; if (!(await v.at(times[i]))) { if (++slow > 4) break; continue; }
      if (!(await v.draw(g, c.width, c.height))) { if (++vague > 8) break; continue; } got = null; try { await sure(() => cap(h.send({ image: c }), 30000).then(() => { if (gone()) throw new Error('lost'); })); } catch (e) { blind(); if (frames.length < 48) throw e; break; }
      if (born !== age) { age = born; if (frames.length && !frames[frames.length - 1].hands.length) { blind(); const last = frames.length ? frames[frames.length - 1].t : -1; for (i = -1; i + 1 < times.length && times[i + 1] <= last; ) i++; continue; } } const r = got as any, hands: HandSeen[] = (r?.multiHandLandmarks || []).map((lm: any[], j: number) => ({ side: r.multiHandedness?.[j]?.label === 'Left' ? 'L' : 'R', score: r.multiHandedness?.[j]?.score ?? 0.5, lm: lm.map((p) => [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4] as [number, number]), ...(r.multiHandWorldLandmarks?.[j]?.length === 21 ? { fx: bends(r.multiHandWorldLandmarks[j]) } : {}) })); frames.push({ t: times[i], hands }); onP((i + 1) / times.length);
      cost.push(performance.now() - a); if (cost.length === 12) { const one = cost.slice(3).sort((x, y) => x - y)[4], room = Math.floor(limit / one); if (times.length > room) { const next = less(room).filter((t) => t > times[i] + 0.012); if (!next.length) throw new Error('slow'); times = [...times.slice(0, i + 1), ...next]; } } // the first pictures also pay for starting the tracker
      await new Promise((q) => setTimeout(q, 6)); // the tracker works on the page itself: after every picture the page draws and answers what was touched
    }
    if (!frames.length && !stop.on && !stop.off?.aborted) throw new Error('film'); return { frames, aspect: c.width / c.height };
  } finally { await end(); v.close(); guest.goes(); }
}
