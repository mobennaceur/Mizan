/* One account of the service: who may open it, its records, its files. The same code runs beside a database at Cloudflare and beside a file on a server of one's own.
   Every accepted change gets the next number of the account. A device asks for what is newer than the last number it has seen; when it sends a change
   it names the number it had started from, and a change that started from an older one is refused, so that nobody writes over what he has not seen. */
import { BODY, ID, KEY, KINDS, PART, type WrapText, hex, mark, pack, sha, unpack, url64 } from '../shared/cloud.ts';
import { type Ai, aiCoach, aiPlan, aiSheet } from './ai.ts';
export interface Sql { all(q: string, ...p: any[]): any[]; each(q: string, ...p: any[]): Iterable<any>; run(q: string, ...p: any[]): void; atomic<T>(f: () => T): T }
/** Where the parts of files lie: a database holds only so much, so there are several. */
export interface Shelf { put(file: string, n: number, b: Uint8Array): Promise<void>; get(file: string, n: number): Promise<Uint8Array | null>; drop(file: string): Promise<void>; clear(): Promise<void> }
export interface Rules { /** all that one account may hold, its records alone, one file, one shelf, in bytes */ quota: number; recs: number; file: number; shelf: number; shelves: number; /** questions to Claude in a day */ asks: number }
export const RULES: Rules = { quota: 4.5e9, recs: 8e8, file: 8e8, shelf: 9e8, shelves: 5, asks: 80 };
export class Fail extends Error { code: string; status: number; constructor(status: number, code: string) { super(code); this.status = status; this.code = code; } }
export const json = (v: any, status = 200): Response => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
export const failed = (e: any): Response => { const f = e instanceof Fail ? e : /SQLITE_FULL|disk is full/i.test(String(e?.message)) ? new Fail(413, 'space') : new Fail(500, 'server'); if (f.code === 'server') console.error('error', String(e?.message || e).slice(0, 200)); return json({ error: f.code }, f.status); };
const TABLES = `CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(t TEXT PRIMARY KEY, made INTEGER NOT NULL, seen INTEGER NOT NULL, device TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fails(ip TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS recs(c TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, at INTEGER NOT NULL, gone INTEGER NOT NULL, size INTEGER NOT NULL, h TEXT NOT NULL, body BLOB, PRIMARY KEY(c, id));
CREATE UNIQUE INDEX IF NOT EXISTS recs_rev ON recs(rev);
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, shelf INTEGER NOT NULL, size INTEGER NOT NULL, n INTEGER NOT NULL, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS parts(file TEXT NOT NULL, n INTEGER NOT NULL, size INTEGER NOT NULL, h TEXT NOT NULL, PRIMARY KEY(file, n));
CREATE TABLE IF NOT EXISTS uses(day TEXT PRIMARY KEY, asks INTEGER NOT NULL, tin INTEGER NOT NULL, tout INTEGER NOT NULL)`;
const DAY = 86400000, rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n)), same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % Math.max(1, b.length)); return d === 0; };
async function body(q: Request, max: number): Promise<Uint8Array> { if (Number(q.headers.get('content-length') || 0) > max) throw new Fail(413, 'too_large'); const y = new Uint8Array(await q.arrayBuffer()); if (y.length > max) throw new Fail(413, 'too_large'); return y; }
async function ask(q: Request, max = 20000): Promise<any> { try { const j = JSON.parse(new TextDecoder().decode(await body(q, max)) || '{}'); if (!j || typeof j !== 'object' || Array.isArray(j)) throw 0; return j; } catch (e) { throw e instanceof Fail ? e : new Fail(400, 'bad_request'); } }
const wrapOk = (w: any): w is WrapText => !!w && [w.salt, w.iv, w.ct].every((x) => typeof x === 'string' && x.length > 8 && x.length < 400 && /^[A-Za-z0-9+/_=-]+$/.test(x)) && Number.isInteger(w.n) && w.n >= 100000 && w.n <= 5000000, keyOk = (s: any): s is string => typeof s === 'string' && KEY.test(s), short = (s: any, n: number) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);

export class Core {
  private db: Sql | null = null; private o: { open: () => Sql; shelf: (i: number) => Shelf; rules: Rules; ai: Ai | null; erase: () => Promise<void> };
  constructor(o: { open: () => Sql; shelf: (i: number) => Shelf; rules: Rules; ai: Ai | null; erase: () => Promise<void> }) { this.o = o; }
  private get sql(): Sql { return (this.db ??= this.o.open()); }
  /** An address that nobody has registered costs nothing: no table is made for it. */
  private exists(): boolean { return this.sql.all("SELECT name FROM sqlite_master WHERE type='table' AND name='meta'").length > 0 && !!this.meta('auth'); }
  private meta(k: string): string { return this.sql.all('SELECT v FROM meta WHERE k=?', k)[0]?.v || ''; }
  private set(k: string, v: string) { this.sql.run('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v); }
  /* who comes in */
  private async proof(kind: 'auth' | 'code', v: string): Promise<string> { return hex(await sha(kind + ':' + this.meta('salt') + ':' + v)); }
  /** Each address may guess eight times in a quarter of an hour, all addresses together a hundred times in a day. */
  private guard(ip: string) { const now = Date.now(); this.sql.run('DELETE FROM fails WHERE t<?', now - DAY); const one = this.sql.all('SELECT n,t FROM fails WHERE ip=?', ip)[0], all = Number(this.sql.all('SELECT COALESCE(SUM(n),0) AS n FROM fails')[0].n); if ((one && one.n >= 8 && now - one.t < 900000) || all >= 100) throw new Fail(429, 'too_many'); }
  private miss(ip: string) { const now = Date.now(), one = this.sql.all('SELECT n,t FROM fails WHERE ip=?', ip)[0]; this.sql.run('INSERT INTO fails(ip,n,t) VALUES(?,?,?) ON CONFLICT(ip) DO UPDATE SET n=excluded.n,t=excluded.t', ip, one && now - one.t < 900000 ? one.n + 1 : 1, now); }
  private async check(kind: 'auth' | 'code', v: any, ip: string) { this.guard(ip); if (!keyOk(v) || !same(await this.proof(kind, v), this.meta(kind))) { this.miss(ip); throw new Fail(401, kind === 'auth' ? 'bad_login' : 'bad_code'); } this.sql.run('DELETE FROM fails WHERE ip=?', ip); }
  private async session(device: any): Promise<string> { const t = url64(rnd(32)), n = Date.now(); this.sql.run('INSERT INTO sessions(t,made,seen,device) VALUES(?,?,?,?)', hex(await sha(t)), n, n, short(device, 60)); return t; }
  private async who(q: Request): Promise<string> { const t = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(q.headers.get('authorization') || '')?.[1]; if (!t || !this.exists()) throw new Fail(401, 'signed_out'); const k = hex(await sha(t)), s = this.sql.all('SELECT seen FROM sessions WHERE t=?', k)[0], n = Date.now(); if (!s || n - s.seen > 400 * DAY) throw new Fail(401, 'signed_out'); if (n - s.seen > 600000) this.sql.run('UPDATE sessions SET seen=? WHERE t=?', n, k); return k; }
  private keys() { return JSON.parse(this.meta('keys')); }
  /* how much is kept */
  private used() { const r = this.sql.all('SELECT COALESCE(SUM(size),0) AS n FROM recs')[0], f = this.sql.all('SELECT COALESCE(SUM(size),0) AS n FROM parts')[0]; return { recs: Number(r.n), files: Number(f.n) }; }

  async handle(q: Request, path: string[], ip: string): Promise<Response> { try { return await this.route(q, path, ip); } catch (e) { return failed(e); } }
  private async route(q: Request, p: string[], ip: string): Promise<Response> {
    const m = q.method, op = p[0] + (p.length > 1 ? '/' : ''), now = Date.now(), url = new URL(q.url);
    if (m === 'POST' && p.length === 1) {
      if (op === 'new') { const b = await ask(q); if (![b.auth, b.code].every(keyOk) || !wrapOk(b.keys?.pw) || !wrapOk(b.keys?.rec)) throw new Fail(400, 'bad_request'); if (this.exists()) throw new Fail(409, 'taken'); for (const t of TABLES.split(';')) this.sql.run(t); this.set('salt', hex(rnd(16))); this.set('rev', '0'); this.set('made', String(now)); this.set('keys', JSON.stringify({ pw: b.keys.pw, rec: b.keys.rec })); this.set('prof', short(b.prof, 2000)); this.set('code', await this.proof('code', b.code)); this.set('auth', await this.proof('auth', b.auth)); return json({ token: await this.session(b.device), now, ai: !!this.o.ai }, 201); }
      if (op === 'in') { if (!this.exists()) throw new Fail(404, 'no_account'); const b = await ask(q); await this.check('auth', b.auth, ip); return json({ token: await this.session(b.device), keys: this.keys(), prof: this.meta('prof'), made: +this.meta('made'), now, ai: !!this.o.ai }); }
      if (op === 'code') { if (!this.exists()) throw new Fail(404, 'no_account'); const b = await ask(q); await this.check('code', b.code, ip); return json({ keys: { rec: this.keys().rec }, prof: this.meta('prof'), made: +this.meta('made'), now }); }
      if (op === 'reset') { if (!this.exists()) throw new Fail(404, 'no_account'); const b = await ask(q); if (![b.auth, b.next].every(keyOk) || !wrapOk(b.keys?.pw) || !wrapOk(b.keys?.rec)) throw new Fail(400, 'bad_request'); await this.check('code', b.code, ip); const auth = await this.proof('auth', b.auth), code = await this.proof('code', b.next); this.sql.atomic(() => { this.set('auth', auth); this.set('code', code); this.set('keys', JSON.stringify({ pw: b.keys.pw, rec: b.keys.rec })); this.sql.run('DELETE FROM sessions'); }); return json({ token: await this.session(b.device), now, ai: !!this.o.ai }); }
    }
    const me = await this.who(q);
    if (op === 'me' && m === 'GET') { const u = this.used(); return json({ used: u.recs + u.files, quota: this.o.rules.quota, rev: +this.meta('rev'), now, ai: !!this.o.ai, asks: this.asks(), asksMax: this.o.rules.asks, devices: this.sql.all('SELECT t,made,seen,device FROM sessions ORDER BY seen DESC LIMIT 50').map((s) => ({ id: s.t.slice(0, 16), made: s.made, seen: s.seen, device: s.device, here: s.t === me })) }); }
    if (op === 'out' && m === 'POST') { const b = await ask(q); if (b.all) this.sql.run('DELETE FROM sessions WHERE t<>?', me); else if (typeof b.id === 'string' && /^[0-9a-f]{16}$/.test(b.id)) this.sql.run("DELETE FROM sessions WHERE substr(t,1,16)=?", b.id); else this.sql.run('DELETE FROM sessions WHERE t=?', me); return json({ ok: true }); }
    if (op === 'keys' && m === 'POST') { const b = await ask(q); if (!keyOk(b.auth) || !wrapOk(b.keys?.pw)) throw new Fail(400, 'bad_request'); await this.check('auth', b.old, ip); const auth = await this.proof('auth', b.auth); this.sql.atomic(() => { this.set('auth', auth); this.set('keys', JSON.stringify({ ...this.keys(), pw: b.keys.pw })); if (typeof b.prof === 'string') this.set('prof', short(b.prof, 2000)); this.sql.run('DELETE FROM sessions WHERE t<>?', me); }); return json({ ok: true }); }
    if (op === 'rec' && m === 'POST') { const b = await ask(q); if (!keyOk(b.code) || !wrapOk(b.keys?.rec)) throw new Fail(400, 'bad_request'); await this.check('auth', b.auth, ip); const code = await this.proof('code', b.code); this.sql.atomic(() => { this.set('code', code); this.set('keys', JSON.stringify({ ...this.keys(), rec: b.keys.rec })); }); return json({ ok: true }); }
    if (op === 'prof' && m === 'POST') { this.set('prof', short((await ask(q)).prof, 2000)); return json({ ok: true }); }
    if (op === 'erase' && m === 'POST') { await this.check('auth', (await ask(q)).auth, ip); const S = new Set(this.sql.all('SELECT DISTINCT shelf FROM files').map((f) => +f.shelf)); for (const i of S) await this.o.shelf(i).clear(); await this.o.erase(); this.db = null; return json({ ok: true }); }
    if (op === 'recs' && m === 'GET') return this.newer(Math.max(0, Math.floor(+(url.searchParams.get('since') || 0)) || 0));
    if (op === 'recs' && m === 'POST') return this.take(unpackOr(await body(q, 4e6 + 65536)));
    if (op === 'list' && m === 'GET') return this.audit(Math.max(0, Math.floor(+(url.searchParams.get('since') || 0)) || 0), url.searchParams.get('deep') === '1');
    if (p[0] === 'files') return this.files(q, p, m, url);
    if (p[0] === 'ai' && m === 'POST' && p.length === 2) return this.claude(q, p[1]);
    throw new Fail(404, 'not_found');
  }
  /* records */
  /** What is newer than this number, in order, as much as fits in one message. */
  private newer(since: number): Response { const L: { h: any; b?: Uint8Array }[] = []; let n = 0, last = since, more = false; const top = +this.meta('rev'); for (const r of this.sql.each('SELECT c,id,rev,at,gone,size,h,body FROM recs WHERE rev>? ORDER BY rev', since)) { const b = r.body ? new Uint8Array(r.body) : new Uint8Array(0); if (L.length && (n + b.length > 3e6 || L.length >= 400)) { more = true; break; } L.push({ h: { c: r.c, id: r.id, rev: r.rev, at: r.at, h: r.h, ...(r.gone ? { gone: 1 } : {}) }, b }); n += b.length + 120; last = r.rev; } return new Response(pack([{ h: { now: Date.now(), rev: more ? last : Math.max(last, top), more, top } }, ...L]) as any, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } }); }
  /** Changes of a device. Each is taken or refused by itself, and is read back from the database before it is called kept. */
  private async take(F: { h: any; b: Uint8Array }[]): Promise<Response> {
    if (!F.length || F.length > 500) throw new Fail(400, 'bad_request'); const marks: string[] = []; for (const f of F) { const h = f.h; if (!h || !(KINDS as readonly string[]).includes(h.c) || typeof h.id !== 'string' || !ID.test(h.id) || !Number.isInteger(h.base) || h.base < 0 || f.b.length > BODY || (!h.gone && f.b.length < 13)) throw new Fail(400, 'bad_request'); marks.push(h.gone ? '' : await mark(f.b)); }
    let used = this.used().recs; const now = Date.now(), res = F.map((f, i) => { const { c, id, base, gone } = f.h; return this.sql.atomic(() => {
      const was = this.sql.all('SELECT rev,at,gone,size,h FROM recs WHERE c=? AND id=?', c, id)[0]; if (was && was.rev !== base) return was.h === marks[i] && !!was.gone === !!gone ? { rev: was.rev, h: was.h } : { rev: was.rev, clash: 1 }; if (!was && gone) return { rev: 0, h: '' };
      const grow = f.b.length - (was ? Number(was.size) : 0); if (!gone && grow > 0 && used + grow > this.o.rules.recs) return { rev: was?.rev || 0, no: 'space' }; const rev = +this.meta('rev') + 1; this.set('rev', String(rev)); this.sql.run('INSERT INTO recs(c,id,rev,at,gone,size,h,body) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(c,id) DO UPDATE SET rev=excluded.rev,at=excluded.at,gone=excluded.gone,size=excluded.size,h=excluded.h,body=excluded.body', c, id, rev, Math.min(now + 60000, Math.max(0, Math.floor(+f.h.at) || now)), gone ? 1 : 0, gone ? 0 : f.b.length, marks[i], gone ? null : f.b); used += gone ? -Number(was?.size || 0) : grow; return { rev, h: marks[i] };
    }); });
    for (let i = 0; i < F.length; i++) { const r: any = res[i]; if (r.clash || r.no || F[i].h.gone) continue; const x = this.sql.all('SELECT rev,body FROM recs WHERE c=? AND id=?', F[i].h.c, F[i].h.id)[0]; if (x?.rev === r.rev) r.h = await mark(new Uint8Array(x.body)); } return json({ now: Date.now(), res });
  }
  /** What is kept, without the contents: a device compares it with what it has. deep: every body is read and marked anew. */
  private async audit(since: number, deep: boolean): Promise<Response> { const L: any[] = []; let n = 0, last = since, more = false; for (const r of this.sql.each('SELECT c,id,rev,gone,size,h' + (deep ? ',body' : '') + ' FROM recs WHERE rev>? ORDER BY rev', since)) { if (L.length && (n > 2e7 || L.length >= 4000)) { more = true; break; } L.push([r.c, r.id, r.rev, r.gone ? 1 : 0, r.h, deep && !r.gone ? new Uint8Array(r.body) : null]); n += Number(r.size); last = r.rev; } if (deep) for (const x of L) if (x[5]) x[4] = await mark(x[5]); return json({ now: Date.now(), rev: last, more, list: L.map((x) => x.slice(0, 5)) }); }
  /* files, in parts of a fixed size: what was cut off goes on where it stopped */
  private async files(q: Request, p: string[], m: string, url: URL): Promise<Response> {
    if (p.length === 1 && m === 'GET') return json({ files: this.sql.all('SELECT f.id,f.size,f.n,f.made,COUNT(p.n) AS got FROM files f LEFT JOIN parts p ON p.file=f.id GROUP BY f.id').map((f) => [f.id, f.size, f.n, f.made, f.got]) });
    const id = p[1]; if (!ID.test(id || '')) throw new Fail(400, 'bad_request'); const f = this.sql.all('SELECT shelf,size,n,made FROM files WHERE id=?', id)[0];
    if (p.length === 2 && m === 'GET') { if (!f) return json({ size: 0, n: 0, done: false, parts: [] }); /* a question that a device asks before it sends a file: no is an answer, not a fault */ const P = this.sql.all('SELECT n,h FROM parts WHERE file=? ORDER BY n', id); return json({ size: f.size, n: f.n, done: P.length === f.n, parts: P.map((x) => [x.n, x.h]) }); }
    if (p.length === 2 && m === 'DELETE') { if (f) { await this.o.shelf(f.shelf).drop(id); this.sql.run('DELETE FROM parts WHERE file=?', id); this.sql.run('DELETE FROM files WHERE id=?', id); } return json({ ok: true }); }
    const k = /^\d{1,5}$/.test(p[2] || '') ? +p[2] : -1; if (p.length !== 3 || k < 0) throw new Fail(404, 'not_found');
    if (m === 'GET') { const b = f && k < f.n ? await this.o.shelf(f.shelf).get(id, k) : null; if (!b) throw new Fail(404, 'not_found'); return new Response(b as any, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, no-store' } }); }
    if (m !== 'PUT') throw new Fail(404, 'not_found'); const size = Math.floor(+(url.searchParams.get('size') || 0)), n = Math.floor(+(url.searchParams.get('of') || 0)), R = this.o.rules; if (!(size > 0) || !(n > 0) || n > 10000 || k >= n) throw new Fail(400, 'bad_request'); if (size > R.file) throw new Fail(413, 'too_large'); if (f && (f.size !== size || f.n !== n)) throw new Fail(409, 'other_file');
    const b = await body(q, PART + 1000), h = await mark(b); if (!b.length) throw new Fail(400, 'bad_request'); let shelf = f?.shelf;
    if (!f) { const u = this.used(); if (u.recs + u.files + size > R.quota) throw new Fail(413, 'space'); const full = new Map(this.sql.all('SELECT shelf,SUM(size) AS n FROM files GROUP BY shelf').map((x) => [+x.shelf, Number(x.n)])); for (let i = 0; i < R.shelves && shelf === undefined; i++) if ((full.get(i) || 0) + size <= R.shelf) shelf = i; if (shelf === undefined) throw new Fail(413, 'space'); this.sql.run('INSERT INTO files(id,shelf,size,n,made) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING', id, shelf, size, n, Date.now()); }
    const S = this.o.shelf(shelf); await S.put(id, k, b); const back = await S.get(id, k), got = back ? await mark(back) : ''; if (got !== h) throw new Fail(500, 'server'); this.sql.run('INSERT INTO parts(file,n,size,h) VALUES(?,?,?,?) ON CONFLICT(file,n) DO UPDATE SET size=excluded.size,h=excluded.h', id, k, b.length, got); return json({ h: got, got: Number(this.sql.all('SELECT COUNT(*) AS n FROM parts WHERE file=?', id)[0].n) });
  }
  /* Claude: the key stays with the service */
  private day() { return new Date().toISOString().slice(0, 10); }
  private asks(): number { return Number(this.sql.all('SELECT asks FROM uses WHERE day=?', this.day())[0]?.asks || 0); }
  private count(asks: number, tin: number, tout: number) { this.sql.run('INSERT INTO uses(day,asks,tin,tout) VALUES(?,?,?,?) ON CONFLICT(day) DO UPDATE SET asks=asks+excluded.asks,tin=tin+excluded.tin,tout=tout+excluded.tout', this.day(), asks, tin, tout); }
  private async claude(q: Request, what: string): Promise<Response> { const ai = this.o.ai; if (!ai) throw new Fail(503, 'no_key'); if (!['sheet', 'coach', 'plan'].includes(what)) throw new Fail(404, 'not_found'); if (this.asks() >= this.o.rules.asks) throw new Fail(429, 'budget'); const used = (a: number, b: number) => this.count(0, a, b); if (what === 'sheet') { if (Number(q.headers.get('content-length') || 0) > 48e6) throw new Fail(413, 'too_large'); this.count(1, 0, 0); return json({ text: await aiSheet(ai, await q.formData().catch(() => { throw new Fail(400, 'bad_request'); }), used, q.signal) }); } const b = await ask(q, 400000); this.count(1, 0, 0); return what === 'plan' ? json({ value: await aiPlan(ai, b, used) }) : aiCoach(ai, b, used, q.signal); }
}
const unpackOr = (y: Uint8Array) => { try { return unpack(y); } catch { throw new Fail(400, 'bad_request'); } };
