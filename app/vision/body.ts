/* Looks at a film a second time, once a second, for the way the player sits: the points of the body, and the line of the strings. On the phone itself, after the hands have been found.
   The tracker of the body (18 MB) is fetched when the first film is examined and stays with the app from then on. Its data files carry a second ending, .wasm, like those of the hands (track.ts).
   Where it does not start, or is too slow, the strings are measured all the same. */
import type { BodyFrame } from '../../engine/body.ts';
import { type HandFrame, sidesOf } from '../../engine/hands.ts';
import { neckLine } from '../../engine/neck.ts';
import { guest } from '../faults.ts';
import { Film } from './frames.ts';
let loading: Promise<any> | null = null;
function load(): Promise<any> { return (loading ??= new Promise((ok, bad) => { const g = globalThis as any; if (g.Pose) return ok(g.Pose); const s = document.createElement('script'); s.src = new URL('vision/', document.baseURI).href + 'pose.js'; s.onload = () => (g.Pose ? ok(g.Pose) : bad(new Error('pose'))); s.onerror = () => { loading = null; bad(new Error('pose')); }; document.head.appendChild(s); })); }
const cap = <X,>(p: Promise<X>, ms: number) => new Promise<X>((ok, bad) => { const t = setTimeout(() => bad(new Error('silent')), ms); p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); bad(e); }); });
/** The points of the body in one picture. */
async function seer(): Promise<{ look: (c: HTMLCanvasElement) => Promise<[number, number, number][] | null>; close: () => Promise<void> }> {
  const Pose = await cap(load(), 60000), base = new URL('vision/', document.baseURI).href, h = new Pose({ locateFile: (f: string) => base + (/\.(data|tflite|binarypb)$/.test(f) ? f + '.wasm' : f) }); let got: any = null; h.setOptions({ modelComplexity: 1, smoothLandmarks: false, enableSegmentation: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5, selfieMode: false }); h.onResults((r: any) => { got = r; }); await cap(Promise.resolve(h.initialize?.()), 120000);
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4; return { look: async (c) => { got = null; await cap(h.send({ image: c }), 30000); const L = got?.poseLandmarks; return L?.length >= 25 ? L.slice(0, 25).map((p: any) => [r4(p.x), r4(p.y), r4(p.visibility ?? 0)] as [number, number, number]) : null; }, close: async () => { try { await h.close(); } catch { /* closed */ } } };
}
/** Time for the body, in ms: a slow phone looks at fewer pictures. */
const LIMIT = 40000;
/** `blind`: the tracker of the body did not work here, and why; the strings were measured nevertheless. */
export async function trackBody(film: Blob, duration: number, hands: HandFrame[], onP: (p: number) => void, stop: { on: boolean; off?: AbortSignal }, limit = LIMIT): Promise<{ frames: BodyFrame[]; aspect: number; blind?: string }> {
  const v = new Film(film), out: BodyFrame[] = [], off = () => stop.on || stop.off?.aborted; let eye: Awaited<ReturnType<typeof seer>> | null = null, blind: string | undefined; const S = sidesOf(hands); guest.comes();
  try {
    if (!(await v.open())) throw new Error('film'); const k = Math.min(1, 640 / Math.max(v.w, v.h)), c = document.createElement('canvas'); c.width = Math.round(v.w * k); c.height = Math.round(v.h * k); const g = c.getContext('2d', { willReadFrequently: true })!, w = c.width, h = c.height, grey = new Uint8Array(w * h), n = Math.max(6, Math.min(90, Math.floor(duration - 0.6))), t0 = performance.now(); let times = Array.from({ length: n }, (_, i) => 0.4 + (i * (duration - 0.8)) / Math.max(1, n - 1)), none = 0; const cost: number[] = [];
    try { eye = await seer(); } catch (e: any) { blind = e?.message || 'pose'; }
    for (let i = 0; i < times.length && !off(); i++) {
      const a = performance.now(), t = times[i]; if (a - t0 > 1.6 * limit) break; if (!(await v.at(t)) || !(await v.draw(g, w, h))) continue; const D = g.getImageData(0, 0, w, h).data; for (let q = 0, z = 0; q < grey.length; q++, z += 4) grey[q] = (D[z] * 77 + D[z + 1] * 150 + D[z + 2] * 29) >> 8;
      // where both hands were at that moment, or a little before or after it
      const at = ([0, 1] as const).map((s) => { let b: { d: number; x: number; y: number; n: number } | null = null; for (const f of hands) { const d = Math.abs(f.t - t); if (d > 1.6 || (b && b.d <= d)) continue; for (const q of f.hands) { const x = (q.lm[0][0] + q.lm[9][0]) / 2; if ((S.two && x > S.split ? 1 : 0) !== s) continue; let X = 0, Y = 0; for (const j of [0, 5, 9, 13, 17]) { X += (q.lm[j][0] * w) / 5; Y += (q.lm[j][1] * h) / 5; } b = { d, x: X, y: Y, n: Math.hypot((q.lm[0][0] - q.lm[9][0]) * w, (q.lm[0][1] - q.lm[9][1]) * h) }; } } return b; }), [L, R] = at as ({ x: number; y: number; n: number } | null)[];
      const neck = S.two && L && R ? neckLine(grey, w, h, [L.x, L.y], [R.x, R.y], (L.n + R.n) / 2) : null; let p: BodyFrame['p'] = null; if (eye) try { p = await eye.look(c); } catch (e: any) { blind = e?.message || 'lost'; await eye.close(); eye = null; }
      // a film without a face in it shows no body to this tracker: after a dozen pictures it is no longer asked, and the strings alone are followed
      if (p) none = 0; else if (eye && ++none >= 12 && !out.some((f) => f.p)) { await eye.close(); eye = null; } out.push({ t, p, neck }); onP((i + 1) / times.length);
      cost.push(performance.now() - a); if (cost.length === 8) { const one = [...cost.slice(2)].sort((x, y) => x - y)[3], room = Math.floor(limit / one); if (times.length > room) { const m = Math.max(12, room), from = times[i], left = Array.from({ length: Math.max(1, m - i - 1) }, (_, q) => from + ((q + 1) * (duration - 0.4 - from)) / Math.max(1, m - i - 1)); times = [...times.slice(0, i + 1), ...left]; } }
      await new Promise((q) => setTimeout(q, 6));
    }
    return { frames: out, aspect: w / h, ...(blind ? { blind } : {}) };
  } finally { await eye?.close(); v.close(); guest.goes(); }
}
