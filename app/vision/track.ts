/* Finds the hands in chosen instants of a film, on the phone itself. The tracker (13 MB) is loaded only when a film is examined.
   Its data files carry a second ending, .wasm, because some hosts serve only file types they know. */
import type { HandFrame, HandSeen } from '../../engine/hands.ts';
let loading: Promise<any> | null = null;
function load(): Promise<any> { return (loading ??= new Promise((ok, bad) => { const g = globalThis as any; if (g.Hands) return ok(g.Hands); const s = document.createElement('script'), base = new URL('vision/', document.baseURI).href; s.src = base + 'hands.js'; s.onload = () => (g.Hands ? ok(g.Hands) : bad(new Error('hands'))); s.onerror = () => { loading = null; bad(new Error('hands')); }; document.head.appendChild(s); })); }
/** Time for the hands, in ms. A phone that needs more looks at fewer notes (`less` gives the instants for so many pictures) instead of keeping the player waiting. */
const LIMIT = 60000;
export async function trackHands(film: Blob, all: number[], less: (max: number) => number[], onP: (p: number) => void, stop: { on: boolean }): Promise<{ frames: HandFrame[]; aspect: number }> {
  const Hands = await load(), base = new URL('vision/', document.baseURI).href; let got: any = null, h: any = null, spare = 1;
  const start = async () => { h = new Hands({ locateFile: (f: string) => base + (/\.(data|tflite|binarypb)$/.test(f) ? f + '.wasm' : f) }); h.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: 0.45, minTrackingConfidence: 0.45, selfieMode: false }); h.onResults((r: any) => { got = r; }); await cap(Promise.resolve(h.initialize?.()), 120000); }, end = async () => { try { await h?.close?.(); } catch { /* closed */ } h = null; };
  /** The tracker can also stop without a word: no answer in this time counts as a stop. */
  const cap = (p: Promise<any>, ms: number) => new Promise<void>((ok, bad) => { const t = setTimeout(() => bad(new Error('silent')), ms); p.then(() => { clearTimeout(t); ok(); }, (e) => { clearTimeout(t); bad(e); }); });
  /** A phone short of memory can stop the tracker once. A second one then takes over; if that stops too, the film is judged by its sound alone. */
  const twice = async (f: () => Promise<void>) => { try { await f(); } catch (e) { if (!spare--) throw e; await end(); await new Promise((r) => setTimeout(r, 700)); await start(); await f(); } };
  const u = URL.createObjectURL(film), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = u; const once = (n: string, ms: number) => new Promise<boolean>((r) => { const t = setTimeout(() => r(false), ms); v.addEventListener(n, () => { clearTimeout(t); r(true); }, { once: true }); });
  try {
    if (v.readyState < 2 && !(await once('loadeddata', 12000))) throw new Error('film'); if (!v.videoWidth) throw new Error('film'); const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); const g = c.getContext('2d')!, frames: HandFrame[] = []; await twice(async () => { if (!h) await start(); }); const cost: number[] = [], t0 = performance.now(); let times = all, slow = 0;
    for (let i = 0; i < times.length && !stop.on; i++) {
      const a = performance.now(); if (a - t0 > 1.5 * LIMIT) break; const s = once('seeked', 4000); v.currentTime = Math.min(times[i], v.duration - 0.05); if (!(await s)) { if (++slow > 4) break; continue; }
      g.drawImage(v, 0, 0, c.width, c.height); got = null; try { await twice(() => cap(h.send({ image: c }), 30000)); } catch (e) { if (frames.length < 48) throw e; break; } const r = got as any, hands: HandSeen[] = (r?.multiHandLandmarks || []).map((lm: any[], j: number) => ({ side: r.multiHandedness?.[j]?.label === 'Left' ? 'L' : 'R', score: r.multiHandedness?.[j]?.score ?? 0.5, lm: lm.map((p) => [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4] as [number, number]) })); frames.push({ t: times[i], hands }); onP((i + 1) / times.length);
      cost.push(performance.now() - a); if (cost.length === 12) { const one = cost.slice(3).sort((x, y) => x - y)[4], room = Math.floor(LIMIT / one); if (times.length > room) { const next = less(room).filter((t) => t > times[i] + 0.012); if (!next.length) throw new Error('slow'); times = [...times.slice(0, i + 1), ...next]; } } // the first pictures also pay for starting the tracker
      if (i % 6 === 0) await new Promise((q) => setTimeout(q, 0));
    }
    return { frames, aspect: c.width / c.height };
  } finally { await end(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
}
