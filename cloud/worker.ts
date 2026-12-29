/* The service at Cloudflare. Three kinds of small databases: one for every account, up to five shelves for the files of each, and one for every name. Nothing here sleeps or has to be renewed. */
import { Core, RULES, type Shelf, type Sql } from './core.ts';
import { openAi } from './ai.ts';
import { type House, type Names, serve } from './desk.ts';
interface Stub { fetch(q: Request | string, o?: any): Promise<Response> }
interface Space { idFromName(n: string): any; get(id: any): Stub }
interface Env { ACCOUNT: Space; FILES: Space; DESK: Space; ORIGINS?: string; INVITE?: string; SIGNUP?: string; QUOTA_MB?: string; ASKS_PER_DAY?: string; PER_IP?: string; ANTHROPIC_API_KEY?: string; ANTHROPIC_BASE_URL?: string; MODEL_READ?: string; MODEL_COACH?: string }
interface State { storage: { sql: { exec(q: string, ...p: any[]): Iterable<any> & { toArray(): any[] } }; transactionSync<T>(f: () => T): T; deleteAll(): Promise<void> } }
const sqlOf = (s: State): Sql => ({ all: (q, ...p) => s.storage.sql.exec(q, ...p).toArray(), each: (q, ...p) => s.storage.sql.exec(q, ...p), run: (q, ...p) => { s.storage.sql.exec(q, ...p); }, atomic: (f) => s.storage.transactionSync(f) }), num = (v: string | undefined, d: number) => (v && isFinite(+v) ? +v : d), at = 'https://in.side/';
export class Account {
  private s: State; private env: Env; private core: Core | null = null; constructor(s: State, env: Env) { this.s = s; this.env = env; }
  /** The name comes with every question, because an object is not told what it was called by. */
  private open(name: string): Core {
    const s = this.s, env = this.env, shelf = (i: number): Shelf => { const t = env.FILES.get(env.FILES.idFromName(name + '/' + i)), u = (f: string, n?: number) => at + encodeURIComponent(f) + (n === undefined ? '' : '/' + n), must = (r: Response) => { if (!r.ok && r.status !== 404) throw new Error('shelf ' + r.status); return r; };
      return { put: async (f, n, b) => { const r = await t.fetch(u(f, n), { method: 'PUT', body: b }); if (r.status === 507) throw new Error('SQLITE_FULL'); must(r); }, get: async (f, n) => { const r = must(await t.fetch(u(f, n))); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; }, drop: async (f) => { must(await t.fetch(u(f), { method: 'DELETE' })); }, clear: async () => { must(await t.fetch(at, { method: 'DELETE' })); } }; };
    return new Core({ open: () => sqlOf(s), shelf, rules: { ...RULES, quota: num(env.QUOTA_MB, RULES.quota / 1e6) * 1e6, asks: num(env.ASKS_PER_DAY, RULES.asks) }, ai: openAi({ key: env.ANTHROPIC_API_KEY, base: env.ANTHROPIC_BASE_URL, read: env.MODEL_READ, coach: env.MODEL_COACH }), erase: () => s.storage.deleteAll() });
  }
  fetch(q: Request): Promise<Response> { const h = (k: string) => q.headers.get(k) || ''; return (this.core ??= this.open(h('x-acct'))).handle(q, JSON.parse(h('x-path') || '[]'), h('x-ip')); }
}
export class Files {
  private s: State; constructor(s: State) { this.s = s; }
  async fetch(q: Request): Promise<Response> {
    const p = new URL(q.url).pathname.split('/').filter(Boolean).map(decodeURIComponent), sql = this.s.storage.sql, there = sql.exec("SELECT name FROM sqlite_master WHERE name='bits'").toArray().length > 0;
    try {
      if (q.method === 'PUT') { if (!there) sql.exec('CREATE TABLE IF NOT EXISTS bits(file TEXT NOT NULL, n INTEGER NOT NULL, b BLOB NOT NULL, PRIMARY KEY(file, n))'); const b = await q.arrayBuffer(); sql.exec('INSERT INTO bits(file,n,b) VALUES(?,?,?) ON CONFLICT(file,n) DO UPDATE SET b=excluded.b', p[0], +p[1], b); return new Response('ok'); }
      if (q.method === 'DELETE') { if (!p.length) await this.s.storage.deleteAll(); else if (there) sql.exec('DELETE FROM bits WHERE file=?', p[0]); return new Response('ok'); }
      const r = there ? sql.exec('SELECT b FROM bits WHERE file=? AND n=?', p[0], +p[1]).toArray()[0] : null; return r ? new Response(r.b) : new Response('', { status: 404 });
    } catch (e: any) { return new Response('', { status: /FULL|full/.test(String(e?.message)) ? 507 : 500 }); }
  }
}
/** One of these stands behind every name; one more counts the accounts. */
export class Desk {
  private s: State; private env: Env; constructor(s: State, env: Env) { this.s = s; this.env = env; }
  async fetch(q: Request): Promise<Response> {
    const b = (await q.json()) as any, sql = this.s.storage.sql, there = sql.exec("SELECT name FROM sqlite_master WHERE name='kv'").toArray().length > 0, get = (k: string): string => (there ? sql.exec('SELECT v FROM kv WHERE k=?', k).toArray()[0]?.v || '' : ''), set = (k: string, v: string) => { sql.exec('CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL)'); sql.exec('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v); }, say = (v: any) => new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } });
    if (b.op === 'find') return say(get('acct')); if (b.op === 'claim') { if (get('acct')) return say(false); set('acct', b.acct); return say(true); } if (b.op === 'free') { if (get('acct') === b.acct) await this.s.storage.deleteAll(); return say(true); }
    if (b.op === 'count') { set('n', String(Math.max(0, +get('n') + b.d))); return say(true); }
    if (b.op === 'room') { const now = Date.now(), k = 'ip:' + b.ip, L: number[] = JSON.parse(get(k) || '[]').filter((t: number) => now - t < 86400000); if (L.length >= num(this.env.PER_IP, 6) || +get('n') >= 200) return say(false); set(k, JSON.stringify([...L, now])); return say(true); }
    return say(null);
  }
}
const namesOf = (env: Env): Names => { const say = async (n: string, b: any) => (await env.DESK.get(env.DESK.idFromName(n)).fetch(at, { method: 'POST', body: JSON.stringify(b) })).json() as any; return { find: (w) => say('name:' + w, { op: 'find' }), claim: (w, acct) => say('name:' + w, { op: 'claim', acct }), free: (w, acct) => say('name:' + w, { op: 'free', acct }), room: (ip) => say('desk', { op: 'room', ip }), count: (d) => say('desk', { op: 'count', d }) }; };
export default {
  async fetch(q: Request, env: Env): Promise<Response> {
    const url = new URL(q.url); if (!url.pathname.startsWith('/v2/')) return new Response('Mizan', { status: url.pathname === '/' ? 200 : 404 });
    const H: House = { names: namesOf(env), origins: (env.ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean), invite: env.INVITE || undefined, closed: env.SIGNUP === 'closed', ai: !!env.ANTHROPIC_API_KEY, account: (acct) => (r, path, ip) => { const h = new Headers(r.headers); h.set('x-acct', acct); h.set('x-path', JSON.stringify(path)); h.set('x-ip', ip); return env.ACCOUNT.get(env.ACCOUNT.idFromName(acct)).fetch(new Request(r, { headers: h })); } };
    return serve(q, H, q.headers.get('cf-connecting-ip') || '');
  },
};
