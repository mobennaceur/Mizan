/* The archive of the person who is signed in: one IndexedDB database for each account, its content encrypted with the key of that account.
   When the browser refuses a database, an in-memory stand-in keeps the app usable until it closes. Inside Claude, where the viewer is already
   signed in and the page has a private place of its own, the database is the plain one of earlier versions.
   Stores: pieces, psrc (the pictures or the file a piece was read from), vmeta and vblob (films and recordings), analyses, hears (recordings
   examined without a score), ouds (instruments examined), voice (the strokes of the player's own oud, which the app plays with), sessions, drills, rhythms, kv. */
import { type Page, Shut, blobOf, isSealed, readText, sealFile, sealText } from './vault.ts';
export type Store = 'pieces' | 'psrc' | 'vmeta' | 'vblob' | 'analyses' | 'hears' | 'ouds' | 'voice' | 'sessions' | 'drills' | 'rhythms' | 'kv';
export const STORES: Store[] = ['pieces', 'psrc', 'vmeta', 'vblob', 'analyses', 'hears', 'ouds', 'voice', 'sessions', 'drills', 'rhythms', 'kv'];
/** Stores that travel to the account. The bytes of a film go with its vmeta record. */
export const SYNCED: Store[] = ['pieces', 'psrc', 'vmeta', 'analyses', 'hears', 'ouds', 'voice', 'sessions', 'drills', 'rhythms', 'kv'];
export const PLAIN = 'mizan-archive'; const VERSION = 5;
type Rec = { id: string; upd?: number; [k: string]: any };
/* Some WebKit sessions keep records but refuse files inside them. There a file is kept as its bytes, and given back as a file. */
type Bytes = { __b: ArrayBuffer; t: string; n?: string };
const isFile = (v: any): v is Page => (typeof Blob !== 'undefined' && v instanceof Blob) || v instanceof Shut, holds = (v: any): boolean => isFile(v) || (Array.isArray(v) && v.some(isFile));
const flat = async (v: any): Promise<any> => (isFile(v) ? (async () => { const b = await blobOf(v); return { __b: await b.arrayBuffer(), t: b.type, n: (b as File).name } as Bytes; })() : Array.isArray(v) && v.some(isFile) ? Promise.all(v.map(flat)) : v);
const full = (v: any): any => (v && v.__b instanceof ArrayBuffer ? (v.n ? new File([v.__b], v.n, { type: v.t }) : new Blob([v.__b], { type: v.t })) : Array.isArray(v) && v.some((x) => x?.__b instanceof ArrayBuffer) ? v.map(full) : v);
const revive = (r: any): any => { if (r && typeof r === 'object') for (const k of Object.keys(r)) { const v = full(r[k]); if (v !== r[k]) r[k] = v; } return r; };
let bytesOnly = false, name = PLAIN, key: CryptoKey | null = null;
const mem = new Map<Store, Map<string, Rec>>(STORES.map((s) => [s, new Map()]));
let idb: IDBDatabase | null = null, opening: Promise<'idb' | 'memory'> | null = null;
/** Opens a database by name. Never rejects. */
export function openDb(n: string, stores: string[], version: number): Promise<{ d: IDBDatabase | null; why: string }> {
  return new Promise((resolve) => {
    let settled = false; const done = (d: IDBDatabase | null, why = '') => { if (settled) return; settled = true; resolve({ d, why }); };
    const attempt = (k: number) => {
      let q: IDBOpenDBRequest; try { if (!globalThis.indexedDB) return done(null, 'unsupported'); q = indexedDB.open(n, version); } catch { return done(null, 'blocked'); }
      q.onupgradeneeded = () => { const d = q.result; stores.forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); }); };
      q.onsuccess = () => { const d = q.result; if (settled) { try { d.close(); } catch { /* late */ } return; } done(d); }; q.onerror = () => { if (settled) return; if (k < 2) setTimeout(() => attempt(k + 1), 400); else done(null, 'error'); }; // the first open can fail on iPhone right after launch
    }; setTimeout(() => done(null, 'timeout'), 9000); attempt(0);
  });
}
/** Removes a database. A browser that is slow to let go of it finishes on its own: the person does not wait for more than some seconds. */
export const dropDb = (n: string) => new Promise<void>((res) => { setTimeout(res, 8000); try { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => res(); } catch { res(); } });
/* Safari can leave a question to its database without any answer. After this long the connection counts as dead: the question is withdrawn and asked again on a new one. Films and pictures may take their time, each by its size: a small one that gets no answer is not waited for as if it were a film. */
const SILENT = 15000, LARGE = 180000, patience = (x: any): number => { let n = 0; const add = (v: any) => { if (v instanceof Blob) n += v.size; else if (v instanceof ArrayBuffer) n += v.byteLength; else if (ArrayBuffer.isView(v)) n += v.byteLength; else if (Array.isArray(v)) v.forEach(add); else if (v && typeof v === 'object' && !(v instanceof CryptoKey)) Object.values(v).forEach(add); }; add(x); return Math.min(LARGE, SILENT + n / 250); };
export function run<T>(d: IDBDatabase, s: string, mode: IDBTransactionMode, fn: (os: IDBObjectStore) => IDBRequest<T> | void, wait = s === 'vblob' || s === 'psrc' || s === 'voice' ? LARGE : SILENT): Promise<T | undefined> {
  return new Promise((res, rej) => {
    let out: IDBRequest<T> | void, t: IDBTransaction, clock: any = 0; const no = (e: any) => { clearTimeout(clock); rej(e); }; try { t = d.transaction(s, mode); } catch (e) { rej(e); return; }
    t.oncomplete = () => { clearTimeout(clock); res(out ? out.result : undefined); }; t.onerror = () => no(t.error || new Error('idb')); t.onabort = () => no(t.error || new Error('idb-abort'));
    clock = setTimeout(() => { t.oncomplete = t.onerror = t.onabort = null; try { t.abort(); } catch { /* it is over already */ } rej(new Error('idb-silent')); }, wait); out = fn(t.objectStore(s));
  });
}

/* An iPhone can cut an app off from its database while the app sleeps. The connection is then dead, although the data is safe: the next use opens it anew and asks again. */
export const isCut = (e: any) => e?.name === 'InvalidStateError' || /connection|server lost|in-progress transaction|^idb-(abort|silent)$/i.test(String(e?.message || ''));
let healing: Promise<boolean> | null = null;
/** The archive in use. Another window can remove the account: its archive is then gone here too. */
function hold(d: IDBDatabase) { idb = d; db.mode = 'idb'; db.reason = ''; d.onversionchange = (e) => { try { d.close(); } catch { /* closing */ } if (idb === d && e.newVersion === null) { idb = null; db.mode = 'memory'; db.reason = 'closed'; db.onGone?.(); } }; }
/** Opens the archive once more. When that does not work the old connection stays in place, so that the next use tries again: an account never turns into an empty one. */
const heal = (): Promise<boolean> => (healing ??= (async () => { const n = name; try { idb?.close(); } catch { /* it is dead already */ } const { d, why } = await openDb(n, STORES, VERSION); if (name !== n) { d?.close(); return false; } if (!d) { db.reason = why; return false; } hold(d); return true; })().finally(() => { healing = null; }));

const lines = new Map<string, Promise<any>>();
/** Saves of one record wait for one another: the last one asked for is the last one written, however long each takes. What waited while another account was opened is dropped, never written there. */
function inLine<T>(s: Store, id: string, f: () => Promise<T>): Promise<T> { const k = name + '/' + s + '/' + id, whose = name, job = (lines.get(k) || Promise.resolve()).catch(() => {}).then(() => { if (name !== whose) throw new Error('closed'); return f(); }); lines.set(k, job); job.catch(() => {}).then(() => { if (lines.get(k) === job) lines.delete(k); }); return job; }

/* what a record looks like in an encrypted database: { id, e: its fields and the names of its files, f: its files } */
const nameOf = (v: any): string => (typeof v?.name === 'string' ? v.name : '');
async function lock(s: Store, r: Rec, asBytes: boolean): Promise<any> {
  const f: Record<string, any> = {}, e: any = {}, names: Record<string, string> = {}, tag = s + '/' + r.id; const put = async (v: Page, at: string) => { if (nameOf(v)) names[at] = nameOf(v); return sealFile(key!, await blobOf(v), tag + '/' + at, asBytes); };
  for (const k of Object.keys(r)) { const v = r[k]; if (isFile(v)) f[k] = await put(v, k); else if (Array.isArray(v) && v.some(isFile)) f[k] = await Promise.all(v.map(async (x, i) => (isFile(x) ? put(x, k + i) : null))); else e[k] = v; }
  if (Object.keys(names).length) e.__n = names; return { id: r.id, e: await sealText(key!, e, tag), ...(Object.keys(f).length ? { f } : {}) };
}
async function unlock(s: Store, x: any): Promise<any> {
  if (!x) return null; if (!x.e) return revive(x); const { __n: names = {}, ...r } = await readText(key!, x.e, s + '/' + x.id);
  for (const k of Object.keys(x.f || {})) { const v = x.f[k], t = s + '/' + x.id + '/'; r[k] = isSealed(v) ? new Shut(v, key!, t + k, names[k]) : (v as any[]).map((q, i) => (isSealed(q) ? new Shut(q, key!, t + k + i, names[k + i]) : null)).filter(Boolean); } return r;
}

/** Work that began in one archive ends there: nothing of it is read from, or written into, the one that was opened meanwhile. */
const stay = (whose: string) => { if (name !== whose) throw new Error('closed'); };
/** For long work: the archive it began in. The answer is called before anything is kept, and stops the work when another person has come in meanwhile. */
export const mine = (): (() => void) => { const n = name; return () => stay(n); };

export const db = {
  mode: 'pending' as 'pending' | 'idb' | 'memory', reason: '', get name() { return name; }, get locked() { return !!key; },
  onPut: null as null | ((s: Store, r: Rec) => void), onDel: null as null | ((s: Store, id: string, old: Rec) => void), onGone: null as null | (() => void), heal,
  /** Chooses whose archive is open. */
  use(n: string, k: CryptoKey | null) { try { idb?.close(); } catch { /* closing */ } idb = null; opening = null; name = n; key = k; db.mode = 'pending'; mem.forEach((m) => m.clear()); db.onPut = null; db.onDel = null; db.onGone = null; },
  init(): Promise<'idb' | 'memory'> {
    if (opening) return opening; const job: Promise<'idb' | 'memory'> = openDb(name, STORES, VERSION).then(({ d, why }) => {
      if (opening !== job) { try { d?.close(); } catch { /* closing */ } return db.init(); } // another archive was chosen while this one was opening: a late answer must not take the place of the right one
      if (d) hold(d); else { idb = null; db.mode = 'memory'; db.reason = why; } return db.mode as 'idb' | 'memory'; }); return (opening = job);
  },
  async tx<T>(s: Store, mode: IDBTransactionMode, fn: (os: IDBObjectStore) => IDBRequest<T> | void, wait?: number): Promise<T | undefined> {
    for (let k = 0; ; k++) { const n = name, was = idb!; try { const v = await run(was, s, mode, fn, wait); if (mode === 'readonly') stay(n); return v; } catch (e) { if (k > 1 || !isCut(e) || name !== n || (idb === was && !(await heal())) || name !== n) throw e; } }
  },
  /** After the app has slept: does the database still answer? Asked at once, so that the player's next step does not find out. */
  async wake(): Promise<void> { const was = idb; if (!was) return; const ok = await Promise.race([run<number>(was, 'kv', 'readonly', (o) => o.count()).then(() => true, (e) => !isCut(e)), new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]); if (!ok && idb === was) await heal(); },
  put(s: Store, r: any, quiet = false): Promise<void> { if (!quiet && SYNCED.includes(s)) { const n = Date.now(); r.upd = r.upd === n ? n + 1 : n; } return inLine(s, r.id, () => db.write(s, r, quiet)); },
  async write(s: Store, r: any, quiet: boolean): Promise<void> {
    const whose = name; await db.init(); stay(whose); const write = async (x: any) => { stay(whose); await db.tx(s, 'readwrite', (o) => { o.put(x); }, patience(x)); };
    if (!idb) mem.get(s)!.set(r.id, r); else if (key) { try { await write(await lock(s, r, bytesOnly)); } catch (e: any) { if (bytesOnly || /quota/i.test(e?.name || '')) throw e; await write(await lock(s, r, true)); bytesOnly = true; } }
    else { const F = Object.keys(r).filter((k) => holds(r[k])), asBytes = async () => { const x = { ...r }; for (const k of F) x[k] = await flat(r[k]); await write(x); }; if (!F.length) await write(r); else if (bytesOnly) await asBytes(); else try { await write(r); } catch (e: any) { if (/quota/i.test(e?.name || '')) throw e; await asBytes(); bytesOnly = true; } }
    if (!quiet) db.onPut?.(s, r);
  },
  patch(s: Store, id: string, p: any, quiet = false): Promise<any | null> { return inLine(s, id, async () => { const r = await db.get(s, id); if (!r) return null; const q = { ...r, ...p }; if (!quiet && SYNCED.includes(s)) q.upd = Date.now(); await db.write(s, q, quiet); return q; }); },
  /** Reads a record and writes what becomes of it, without another save coming in between. undefined: it stays as it is; null: it goes. Nobody is told. */
  change(s: Store, id: string, f: (r: any | null) => any): Promise<void> { return inLine(s, id, async () => { const n = await f(await db.get(s, id)); if (n === undefined) return; if (n === null) await db.erase(s, id, true); else await db.write(s, n, true); }); },
  async get(s: Store, id: string): Promise<any | null> { const whose = name; await db.init(); stay(whose); if (!idb) return mem.get(s)!.get(id) || null; const r = (await unlock(s, await db.tx<any>(s, 'readonly', (o) => o.get(id)))) ?? null; stay(whose); return r; },
  /** Every record of a store. One that cannot be opened is left out and named in the console, so that it does not hide the others. */
  async all(s: Store): Promise<any[]> { const whose = name; await db.init(); stay(whose); if (!idb) return [...mem.get(s)!.values()]; const L = (await db.tx<any[]>(s, 'readonly', (o) => o.getAll())) || [], out = await Promise.all(L.map((x) => unlock(s, x).catch((e) => { console.warn('unreadable', s, x?.id, String(e?.name || e)); return null; }))); stay(whose); return out.filter(Boolean); },
  async ids(s: Store): Promise<string[]> { const whose = name; await db.init(); stay(whose); if (!idb) return [...mem.get(s)!.keys()]; return ((await db.tx<any[]>(s, 'readonly', (o) => o.getAllKeys())) || []) as string[]; },
  del(s: Store, id: string, quiet = false): Promise<void> { return inLine(s, id, () => db.erase(s, id, quiet)); },
  async erase(s: Store, id: string, quiet: boolean): Promise<void> { const whose = name; await db.init(); stay(whose); const old = !quiet && db.onDel ? await db.get(s, id) : null; stay(whose); if (!idb) mem.get(s)!.delete(id); else await db.tx(s, 'readwrite', (o) => { o.delete(id); }); if (old) db.onDel?.(s, id, old); },
  /** Versions 4.0 and 4.1 left the names of files beside the sealed bytes. Once on each device they are put under the key; a record that changed meanwhile is left for the next time. */
  async tidy(): Promise<number> {
    const mark = 'mizan.tidy.' + name; try { if (localStorage.getItem(mark)) return 0; } catch { /* asked again next time */ } await db.init(); if (!idb || !key) return 0; let n = 0, left = 0; const mine = idb;
    for (const s of ['psrc', 'vblob'] as Store[]) for (const id of await db.ids(s)) {
      if (idb !== mine) return n; try {
        const x = await db.tx<any>(s, 'readonly', (o) => o.get(id)); if (!x?.e || !x.f) continue; const names: Record<string, string> = {}; let any = false;
        for (const k of Object.keys(x.f)) { const v = x.f[k], L = Array.isArray(v) ? v : [v]; L.forEach((q: any, i: number) => { if (q?.n) { names[Array.isArray(v) ? k + i : k] = q.n; delete q.n; any = true; } }); } if (!any) continue;
        const was = new Uint8Array(x.e, 0, 12), e = await readText(key!, x.e, s + '/' + id); e.__n = { ...names, ...e.__n }; const y = { ...x, e: await sealText(key!, e, s + '/' + id) }; let ok = false;
        await db.tx(s, 'readwrite', (o) => { const g = o.get(id); g.onsuccess = () => { const c = g.result?.e; if (c && new Uint8Array(c, 0, 12).every((b, i) => b === was[i])) { o.put(y); ok = true; } }; }); if (ok) n++; else left++;
      } catch (e: any) { left++; console.warn('a file name stays', s, id, String(e?.name || e)); }
    }
    if (!left) try { localStorage.setItem(mark, '1'); } catch { /* asked again next time */ } return n;
  },
  /** Empties the archive. keep: records of the kv store that stay. */
  async wipe(keep: string[] = []): Promise<void> { const whose = name; await db.init(); for (const s of STORES) { stay(whose); if (s === 'kv' && keep.length) { for (const id of await db.ids(s)) if (!keep.includes(id)) await db.del(s, id, true); } else if (!idb) mem.get(s)!.clear(); else await db.tx(s, 'readwrite', (o) => { o.clear(); }); } },
  /** Asks the system not to evict the data when space runs low. */
  async persist(): Promise<boolean> { try { if (await navigator.storage?.persisted?.()) return true; return !!(await navigator.storage?.persist?.()); } catch { return false; } },
  async persisted(): Promise<boolean> { try { return !!(await navigator.storage?.persisted?.()); } catch { return false; } },
  async space(): Promise<{ used: number; quota: number }> { try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0 }; } catch { return { used: 0, quota: 0 }; } },
};
/** What an earlier version of Mizan, without accounts, left on this device. */
export async function leftBehind(): Promise<{ pieces: number; takes: number; films: number } | null> {
  try { const L = await (indexedDB as any).databases?.(); if (L && !L.some((d: any) => d.name === PLAIN)) return null; } catch { /* no list of databases: look inside */ }
  const { d } = await openDb(PLAIN, STORES, VERSION); if (!d) return null; try { const n = async (s: Store) => (await run<number>(d, s, 'readonly', (o) => o.count())) || 0, r = { pieces: await n('pieces'), takes: await n('analyses'), films: await n('vmeta') }, rest = (await n('psrc')) + (await n('hears')) + (await n('ouds')) + (await n('drills')) + (await n('sessions')) + (await n('rhythms')); d.close(); if (!r.pieces && !r.takes && !r.films && !rest) { await dropDb(PLAIN); return null; } return r; } catch { d.close(); return null; }
}
/** Moves that archive into the open account, record by record: each is written, read back, compared, and only then removed from the old place.
    When something stops it half way, nothing is lost: what has not moved yet is still in the old place and moves the next time. */
export async function adopt(say: (p: number) => void = () => {}): Promise<{ moved: number; left: number }> {
  const { d } = await openDb(PLAIN, STORES, VERSION); if (!d) return { moved: 0, left: 0 }; await db.init(); if (!idb || !key) { d.close(); return { moved: 0, left: 0 }; }
  const plan: [Store, string][] = []; for (const s of STORES) for (const id of ((await run<any[]>(d, s, 'readonly', (o) => o.getAllKeys())) || []) as string[]) plan.push([s, id]); let moved = 0, left = 0;
  for (const [s, id] of plan) {
    try {
      const r = revive(await run<any>(d, s, 'readonly', (o) => o.get(id))); if (!r) continue; const here = await db.get(s, id);
      if (!here) { await db.put(s, r, true); const b = await db.get(s, id), sizes = (x: any) => Object.keys(x || {}).filter((k) => holds(x[k])).sort().map((k) => k + ':' + [].concat(x[k]).map((f: any) => f.size).join()).join('|'), rest = (x: any) => JSON.stringify(Object.keys(x || {}).filter((k) => !holds(x[k])).sort().map((k) => [k, x[k]])); if (!b || sizes(b) !== sizes(r) || rest(b) !== rest(JSON.parse(JSON.stringify({ ...r, ...Object.fromEntries(Object.keys(r).filter((k) => holds(r[k])).map((k) => [k, undefined])) })))) throw new Error('not the same'); }
      await run(d, s, 'readwrite', (o) => { o.delete(id); }); moved++;
    } catch (e: any) { left++; console.warn('not moved', s, id, String(e?.name || e)); if (/quota/i.test(e?.name || '')) break; }
    say(moved / Math.max(1, plan.length));
  }
  left = plan.length - moved; d.close(); if (!left) await dropDb(PLAIN); return { moved, left };
}
export const newId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
