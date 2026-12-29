/* Devices for the tests: each has an archive of its own in memory and the real engine; they meet at the real service, over a real line that can break before or after an answer. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../server/app.ts';
import { type Far, type Hooks, type Ledger, type Near, Engine } from '../app/data/engine.ts';
import { ServiceError, ask, farOf } from '../app/data/service.ts';
import { codeProof, freshKey, proofOf, sessionKey, whoOf, wrapKey, wrapText } from '../app/data/vault.ts';
import { url64 } from '../shared/cloud.ts';
import type { Kind } from '../shared/cloud.ts';
export async function service(o: any = {}) { const there = process.env.MIZAN_SERVICE; if (there) return { url: there, dir: '', app: null as any, stop: () => {} }; /* a copy that runs elsewhere, such as the one in the runtime of Cloudflare */ const dir = mkdtempSync(join(tmpdir(), 'mizan-')), app = build({ dir, origins: ['http://x'], perIp: 10000, ...o }), url = await new Promise<string>((r) => app.server.listen(0, '127.0.0.1', () => r('http://127.0.0.1:' + (app.server.address() as any).port))); return { url, dir, app, stop: () => { app.server.closeAllConnections(); app.server.close(); app.close(); rmSync(dir, { recursive: true, force: true }); } }; }
/** An account with proofs of few rounds: what is slow on purpose is tried elsewhere. */
export async function person(url: string, login = 'ben' + Math.random().toString(36).slice(2)) { const raw = freshKey(), acct = url64(crypto.getRandomValues(new Uint8Array(16))), who = await whoOf(login), auth = await codeProof(login + 'pw'), code = await codeProof(login + 'AAAAA'), j = await ask('new', { url, json: { who, acct, auth, code, keys: { pw: wrapText(await wrapKey(raw, 'pw', 100000)), rec: wrapText(await wrapKey(raw, 'AAAAA', 100000)) }, prof: '', device: 'one' } }); return { login, who, acct, auth, code, raw, token: j.token as string, key: await sessionKey(raw), enter: async (device = 'next') => (await ask('in', { url, json: { who, auth, device } })).token as string }; }
export class Shelf implements Near {
  M = new Map<string, any>(); L: Ledger | null = null; line = Promise.resolve() as Promise<any>;
  k = (c: string, id: string) => c + ':' + id; copy = (v: any) => (v && typeof v === 'object' && !(v instanceof Blob) ? (Array.isArray(v) ? v.map(this.copy) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.copy(x)]))) : v);
  async ids(c: Kind) { return [...this.M.keys()].filter((k) => k.startsWith(c + ':')).map((k) => k.slice(c.length + 1)); } async stamps(c: Kind) { return (await this.ids(c)).map((id) => ({ id, upd: this.M.get(this.k(c, id)).upd || 0 })); } async get(c: Kind, id: string) { return this.copy(this.M.get(this.k(c, id))) || null; }
  change(c: Kind, id: string, f: (m: any) => any) { const job = this.line.then(async () => { const n = await f(this.copy(this.M.get(this.k(c, id))) || null); if (n === undefined) return; if (n === null) this.M.delete(this.k(c, id)); else this.M.set(this.k(c, id), this.copy(n)); }); this.line = job.catch(() => {}); return job; }
  async load() { return this.L && structuredClone(this.L); } async save(l: Ledger) { this.L = structuredClone(l); }
}
export interface Weather { /** how often the line breaks before the question arrives, and after it was answered */ before: number; after: number }
export class Device {
  near = new Shelf(); e!: Engine; private clock: () => number; private o: { p: any; url: string; token: string; hooks?: Hooks; w: Weather; rnd: () => number };
  constructor(o: { p: any; url: string; token: string; hooks?: Hooks; w?: Weather; rnd?: () => number; now?: () => number }) { this.o = { w: { before: 0, after: 0 }, rnd: Math.random, ...o }; this.clock = o.now || Date.now; this.open(); }
  /** The app is opened: whatever was only in its head is gone, the archive and the ledger are as they were last written. */
  open() { const o = this.o, F = farOf(() => ({ acct: o.p.acct, token: o.token }), o.url), far = Object.fromEntries(Object.entries(F).map(([k, f]: any) => [k, async (...a: any[]) => { if (o.rnd() < o.w.before) throw new ServiceError('offline'); const v = await f(...a); if (o.rnd() < o.w.after) throw new ServiceError('offline'); return v; }])) as unknown as Far; this.e = new Engine({ near: this.near, far, key: o.p.key, ledger: this.near.L ? structuredClone(this.near.L) : Engine.fresh(o.p.acct), hooks: { now: this.clock, ...o.hooks } }); }
  weather(w: Weather) { this.o.w = w; }
  async put(c: Kind, r: any) { r = { ...r, upd: this.clock() }; await this.near.change(c, r.id, () => r); this.e.touch(c, r.id); } async del(c: Kind, id: string) { await this.near.change(c, id, () => null); this.e.gone(c, id); } get(c: Kind, id: string) { return this.near.get(c, id); }
  /** One whole round, as the app does it. */
  async sync() { await this.e.scan(); await this.e.pull(); await this.e.push(); await this.e.fill(); await this.e.save(); }
}
