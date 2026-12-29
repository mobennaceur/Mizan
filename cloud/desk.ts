/* The door of the service: which name belongs to which account, and how many may come in. A name arrives as a fingerprint; the service does not learn it. */
import { KEY } from '../shared/cloud.ts';
import { Core, Fail, failed, json } from './core.ts';
export interface Names { /** gives the account of a name, or an empty text */ find(who: string): Promise<string>; /** false when the name is taken */ claim(who: string, acct: string): Promise<boolean>; free(who: string, acct: string): Promise<void>; /** one more account from this address: false when there are too many */ room(ip: string): Promise<boolean>; /** an account was made, or erased */ count(d: number): Promise<void> }
export interface House { names: Names; account(acct: string): (q: Request, path: string[], ip: string) => Promise<Response>; origins: string[]; /** with a word, only those who know it make an account */ invite?: string; closed?: boolean; ai: boolean }
const ok = (s: any): s is string => typeof s === 'string' && KEY.test(s);
/** Every address of the service begins with /v2/. The account is named in a header, the name of its owner in the message that opens it. */
export async function serve(q: Request, H: House, ip: string): Promise<Response> {
  const url = new URL(q.url), org = q.headers.get('origin') || '', fair = H.origins.includes(org) || (H.origins.includes('*') && !!org), cors = (r: Response) => { const h = new Headers(r.headers); h.set('x-content-type-options', 'nosniff'); h.set('referrer-policy', 'no-referrer'); if (fair) { h.set('access-control-allow-origin', org); h.append('vary', 'origin'); } return new Response(r.body, { status: r.status, headers: h }); };
  if (q.method === 'OPTIONS') return cors(new Response(null, { status: 204, headers: fair ? { 'access-control-allow-methods': 'GET,PUT,POST,DELETE', 'access-control-allow-headers': 'authorization,content-type,x-mizan', 'access-control-max-age': '86400' } : {} }));
  try { return cors(await door(q, H, ip, url)); } catch (e) { return cors(failed(e)); }
}
async function door(q: Request, H: House, ip: string, url: URL): Promise<Response> {
  const p = url.pathname.split('/').filter(Boolean).slice(1).map((x) => { try { return decodeURIComponent(x); } catch { throw new Fail(400, 'bad_request'); } }), op = p[0] || '', m = q.method;
  if (op === 'health') return json({ ok: true, v: 2, now: Date.now(), ai: H.ai, signup: H.closed ? 'closed' : H.invite ? 'invite' : 'open' });
  if (m === 'POST' && p.length === 1 && ['new', 'in', 'code', 'reset', 'move', 'erase'].includes(op)) {
    const raw = await q.text(); if (raw.length > 20000) throw new Fail(413, 'too_large'); let b: any; try { b = JSON.parse(raw); } catch { throw new Fail(400, 'bad_request'); } if (!b || !ok(b.who)) throw new Fail(400, 'bad_request'); const pass = (acct: string, path = op) => H.account(acct)(new Request(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(q.headers.get('authorization') ? { authorization: q.headers.get('authorization')! } : {}) }, body: raw }), [path], ip);
    if (op === 'new') { if (H.closed) throw new Fail(403, 'closed'); if (H.invite && String(b.invite || '').trim() !== H.invite) throw new Fail(403, 'invite'); if (!ok(b.acct)) throw new Fail(400, 'bad_request'); if (await H.names.find(b.who)) throw new Fail(409, 'taken'); if (!(await H.names.room(ip))) throw new Fail(429, 'too_many'); if (!(await H.names.claim(b.who, b.acct))) throw new Fail(409, 'taken'); const r = await pass(b.acct); if (r.status !== 201) await H.names.free(b.who, b.acct); else await H.names.count(1); return r; }
    const acct = await H.names.find(b.who); if (!acct) throw new Fail(404, 'no_account');
    if (op === 'in' || op === 'code' || op === 'reset') { const r = await pass(acct); if (!r.ok) return r; return json({ ...((await r.json()) as any), acct }); }
    if (q.headers.get('x-mizan') !== acct) throw new Fail(401, 'signed_out');
    /** Another name for the same account. The new password proof comes with it, because the name is part of what it is worked out from. */
    if (op === 'move') { if (!ok(b.next)) throw new Fail(400, 'bad_request'); if (b.next !== b.who && !(await H.names.claim(b.next, acct))) throw new Fail(409, 'taken'); const r = await pass(acct, 'keys'); if (b.next !== b.who) await H.names.free(r.ok ? b.who : b.next, acct); return r; }
    const r = await pass(acct); if (r.ok) { await H.names.free(b.who, acct); await H.names.count(-1); } return r;
  }
  const acct = q.headers.get('x-mizan') || ''; if (!ok(acct)) throw new Fail(401, 'signed_out'); return H.account(acct)(q, p, ip);
}
export { Core };
