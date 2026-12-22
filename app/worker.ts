import { JOBS } from './jobs.ts';
self.onmessage = async (e: MessageEvent) => { const { id, cmd, data } = e.data; try { const r = await JOBS[cmd](data, (l, p) => (self as any).postMessage({ id, l, p })); const tr = r instanceof Uint8Array ? [r.buffer] : []; (self as any).postMessage({ id, r }, tr); } catch (x: any) { (self as any).postMessage({ id, err: x?.message || String(x) }); } };
