/* The archive on the device: IndexedDB, with an in-memory stand-in when the browser refuses it. Same database as version 2, upgraded in place:
   pieces, psrc (the picture or PDF a piece was read from), vmeta and vblob (videos), analyses, and the new sessions, drills, rhythms, kv. */
export type Store = 'pieces' | 'psrc' | 'vmeta' | 'vblob' | 'analyses' | 'sessions' | 'drills' | 'rhythms' | 'kv';
export const STORES: Store[] = ['pieces', 'psrc', 'vmeta', 'vblob', 'analyses', 'sessions', 'drills', 'rhythms', 'kv'];
/** Stores that travel to the account or the server. Video bytes go with their vmeta record. */
export const SYNCED: Store[] = ['pieces', 'psrc', 'vmeta', 'analyses', 'sessions', 'drills', 'rhythms', 'kv'];
const NAME = 'mizan-archive', VERSION = 3;
type Rec = { id: string; upd?: number; [k: string]: any };
const mem = new Map<Store, Map<string, Rec>>(STORES.map((s) => [s, new Map()]));
let idb: IDBDatabase | null = null, opening: Promise<'idb' | 'memory'> | null = null;

export const db = {
  mode: 'pending' as 'pending' | 'idb' | 'memory', reason: '',
  onPut: null as null | ((s: Store, r: Rec) => void), onDel: null as null | ((s: Store, id: string, old: Rec) => void),
  /** Opens the database once. Never rejects: resolves to where the data will live. */
  init(): Promise<'idb' | 'memory'> {
    return (opening ??= new Promise((resolve) => {
      let settled = false; const done = (m: 'idb' | 'memory', d: IDBDatabase | null, why = '') => { if (settled) return; settled = true; idb = d; db.mode = m; db.reason = why; resolve(m); };
      const attempt = (n: number) => {
        let q: IDBOpenDBRequest; try { if (!globalThis.indexedDB) return done('memory', null, 'unsupported'); q = indexedDB.open(NAME, VERSION); } catch { return done('memory', null, 'blocked'); }
        q.onupgradeneeded = () => { const d = q.result; STORES.forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); }); };
        q.onsuccess = () => { const d = q.result; if (settled) { try { d.close(); } catch { /* late */ } return; } d.onversionchange = () => { try { d.close(); } catch { /* closing */ } idb = null; db.mode = 'memory'; db.reason = 'closed'; }; done('idb', d); };
        q.onerror = () => { if (settled) return; if (n < 2) setTimeout(() => attempt(n + 1), 400); else done('memory', null, 'error'); }; // the first open can fail on iPhone right after launch
      };
      setTimeout(() => done('memory', null, 'timeout'), 9000); attempt(0);
    }));
  },
  async tx<T>(s: Store, mode: IDBTransactionMode, fn: (os: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    return new Promise((res, rej) => { let out: IDBRequest<T> | void, t: IDBTransaction; try { t = idb!.transaction(s, mode); } catch (e) { rej(e); return; } t.oncomplete = () => res(out ? out.result : undefined); t.onerror = () => rej(t.error || new Error('idb')); t.onabort = () => rej(t.error || new Error('idb-abort')); out = fn(t.objectStore(s)); });
  },
  async put(s: Store, r: any, quiet = false): Promise<void> {
    await db.init(); if (!quiet && SYNCED.includes(s)) r.upd = Date.now();
    if (!idb) mem.get(s)!.set(r.id, r); else await db.tx(s, 'readwrite', (o) => { o.put(r); }); if (!quiet) db.onPut?.(s, r);
  },
  async patch(s: Store, id: string, p: any, quiet = false): Promise<any | null> { const r = await db.get(s, id); if (!r) return null; const q = { ...r, ...p }; await db.put(s, q, quiet); return q; },
  async get(s: Store, id: string): Promise<any | null> { await db.init(); if (!idb) return mem.get(s)!.get(id) || null; return (await db.tx<any>(s, 'readonly', (o) => o.get(id))) ?? null; },
  async all(s: Store): Promise<any[]> { await db.init(); if (!idb) return [...mem.get(s)!.values()]; return (await db.tx<any[]>(s, 'readonly', (o) => o.getAll())) || []; },
  async ids(s: Store): Promise<string[]> { await db.init(); if (!idb) return [...mem.get(s)!.keys()]; return ((await db.tx<any[]>(s, 'readonly', (o) => o.getAllKeys())) || []) as string[]; },
  async del(s: Store, id: string, quiet = false): Promise<void> { await db.init(); const old = !quiet && db.onDel ? await db.get(s, id) : null; if (!idb) mem.get(s)!.delete(id); else await db.tx(s, 'readwrite', (o) => { o.delete(id); }); if (old) db.onDel?.(s, id, old); },
  async wipe(): Promise<void> { await db.init(); for (const s of STORES) { if (!idb) mem.get(s)!.clear(); else await db.tx(s, 'readwrite', (o) => { o.clear(); }); } },
  /** Asks the system not to evict the data when space runs low. */
  async persist(): Promise<boolean> { try { if (await navigator.storage?.persisted?.()) return true; return !!(await navigator.storage?.persist?.()); } catch { return false; } },
  async persisted(): Promise<boolean> { try { return !!(await navigator.storage?.persisted?.()); } catch { return false; } },
  async space(): Promise<{ used: number; quota: number }> { try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0 }; } catch { return { used: 0, quota: 0 }; } },
};
export const newId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
