/* Sends heavy work to the background, so that the page always answers. Two threads stand ready: one for what is studied (a sheet, a recording), one for what is heard, so
   that a melody can be prepared while a film is being evaluated. A thread that stops, or says nothing for too long, is replaced, and what it was asked is asked once more.
   Only where the browser allows no thread at all does the same code run on the page itself. */
import { JOBS } from './jobs.ts'; import { mine } from './data/db.ts'; import { fault } from './faults.ts';
type Say = (label: string, p: number) => void; interface Ask { id: number; cmd: string; data: any; ok: (r: any) => void; bad: (e: Error) => void; say?: Say; tries: number }
export const where = { worker: false };
/** The work was called off by the player. */
export class Stopped extends Error { constructor() { super('stopped'); this.name = 'AbortError'; } }
/** So long a thread may say nothing, in seconds during which the app is on show. Work that reports its progress starts the count again with each report. */
const PATIENCE: Record<string, number> = { sounds: 45, answer: 45, metro: 60, loop: 60, track: 240, pattern: 60, sheet: 120, face: 90, mark: 60, read: 150, assess: 150, hear: 150, strokes: 150, ring: 120 }, HELLO = 25;
/** What a thread that makes sounds must be told before its first task: the player's own oud. */
let first: { cmd: string; data: any } | null = null;
const NONE = 'none', LATE = 'لم يكتمل هذا العمل في وقته. أعد المحاولة.'; let serial = 0, forbidden = false;
class Lane {
  private speaks: boolean; constructor(speaks: boolean) { this.speaks = speaks; }
  private w: Worker | null = null; private up: Promise<Worker | null> | null = null; private L: Ask[] = []; private quiet = 0; private clock: any = 0;
  /** Starts a thread. null when this browser does not allow one here. */
  private begin(): Promise<Worker | null> {
    return (this.up ??= new Promise((res) => {
      if (forbidden) return res(null); let w: Worker, done = false, waited = 0; const end = (x: Worker | null) => { if (done) return; done = true; clearInterval(t); res(x); }, refuse = () => { w?.terminate(); forbidden = true; end(null); };
      const t = setInterval(() => { if (!document.hidden && ++waited > HELLO) { w?.terminate(); this.up = null; if (!done) fault('work', new Error('no thread after ' + HELLO + ' s')); refuse(); } }, 1000);
      try { w = new Worker(new URL('worker.js', document.baseURI).href); } catch { return refuse(); }
      w.onmessage = (e) => { const { id, r, err, l, p } = e.data; if (id === 0) { where.worker = true; if (this.speaks && first) w.postMessage({ id: -1, ...first }); end(w); return; } this.quiet = 0; const k = this.L.findIndex((q) => q.id === id), q = this.L[k]; if (!q) return; if (l !== undefined) { q.say?.(l, p); return; } this.L.splice(k, 1); if (!this.L.length) this.rest(); if (err) q.bad(new Error(err)); else q.ok(r); };
      w.onerror = (e) => { e.preventDefault?.(); if (!done) return refuse(); if (this.w === w) this.again('stopped: ' + (e.message || '')); }; w.onmessageerror = () => { if (this.w === w) this.again('unreadable answer'); }; w.postMessage({ id: 0, cmd: 'hello' });
    }));
  }
  private rest() { clearInterval(this.clock); this.clock = 0; this.quiet = 0; }
  private guard() { if (this.clock) return; this.quiet = 0; this.clock = setInterval(() => { if (document.hidden || !this.L.length) return; if (++this.quiet > Math.max(...this.L.map((q) => PATIENCE[q.cmd] || 90))) this.again('silent'); }, 1000); }
  /** A new thread takes over. What the old one had not answered is asked a second time, and then given up. */
  private again(why: string) { const L = this.L; fault('work', new Error(why), L.map((q) => q.cmd).join('+')); this.L = []; this.rest(); this.w?.terminate(); this.w = null; this.up = null; for (const q of L) if (q.tries++) q.bad(new Error(LATE)); else this.send(q); }
  private async send(q: Ask) { this.L.push(q); const w = await this.begin(); if (!this.L.includes(q)) return; if (!w) { this.L.splice(this.L.indexOf(q), 1); q.bad(new Error(NONE)); return; } this.w = w; this.guard(); try { w.postMessage({ id: q.id, cmd: q.cmd, data: q.data }); } catch (e: any) { this.L.splice(this.L.indexOf(q), 1); q.bad(e); } }
  /** Tells the thread that runs now; one that starts later is told at its beginning. */
  tell(m: { cmd: string; data: any }) { this.w?.postMessage({ id: -1, ...m }); }
  ask(cmd: string, data: any, say?: Say, stop?: AbortSignal): Promise<any> { return new Promise((ok, bad) => { const q: Ask = { id: ++serial, cmd, data, ok, bad, say, tries: 0 }; stop?.addEventListener('abort', () => { const k = this.L.indexOf(q); if (k < 0) return; this.L.splice(k, 1); const rest = this.L; /* the thread cannot be spoken to while it works: another one goes on with the rest */ this.L = []; this.rest(); this.w?.terminate(); this.w = null; this.up = null; bad(new Stopped()); for (const x of rest) this.send(x); }, { once: true }); this.send(q); }); }
}
const study = new Lane(false), sound = new Lane(true), HEARD = new Set(['sounds', 'answer', 'metro', 'loop', 'track']);
/** The voice of the player's own oud, for everything that is heard: for the thread that runs, for each that starts later, and for the page itself where there is none. */
export function speakWith(data: any): void { first = { cmd: 'voice', data }; sound.tell(first); JOBS.voice(data, () => {}); }
/** What is worked out from a person's own sheets and recordings is handed on only while his archive is open. */
const OWN = new Set(['strokes', 'assess', 'mark', 'hear', 'ring', 'face', 'read', 'sheet', 'pattern']);
export async function work<T = any>(cmd: string, data: any, say?: Say, stop?: AbortSignal): Promise<T> {
  const still = OWN.has(cmd) ? mine() : null; if (stop?.aborted) throw new Stopped(); let r: T;
  try { r = await (HEARD.has(cmd) ? sound : study).ask(cmd, data, say, stop); } catch (e: any) { if (e.message !== NONE) throw e; await new Promise((q) => setTimeout(q, 30)); r = await JOBS[cmd](data, say || (() => {})); if (stop?.aborted) throw new Stopped(); }
  still?.(); return r;
}
