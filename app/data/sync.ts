/* A second copy of the archive outside the phone. One engine, two places: the viewer's private space when the app runs inside Claude, or the app's own server. */
import { signal } from '@preact/signals';
import { type Store, SYNCED, db } from './db.ts';
import { blobOf } from './vault.ts';
import { api, server } from './server.ts';
import { cap } from '../ai/provider.ts';
import { reload, remote } from '../store.ts';

export interface SyncState { state: 'none' | 'joining' | 'on' | 'paused'; where: 'claude' | 'server' | ''; why: string; last: number; pending: number; back: number; notes: string[] }
export const sync = signal<SyncState>({ state: 'none', where: '', why: '', last: 0, pending: 0, back: 0, notes: [] });
const put = (p: Partial<SyncState>) => { sync.value = { ...sync.value, ...p }; };
interface Place { where: 'claude' | 'server'; list(c: string): Promise<any[]>; set(c: string, id: string, d: any): Promise<void>; del(c: string, id: string): Promise<void>; upload(b: Blob, type: string): Promise<string>; fetch(id: string): Promise<Blob>; drop(id: string): Promise<void>; film(m: any): string | null; max: number }
/** Names of the collections are those of version 2, so what it saved is found again. */
const COLL: Partial<Record<Store, string>> = { pieces: 'pieces', analyses: 'analyses', hears: 'hears', ouds: 'ouds', psrc: 'sources', vmeta: 'videos', sessions: 'sessions', drills: 'drills', rhythms: 'rhythms', kv: 'kv' };
const OK_ID = /^[A-Za-z0-9_.~:@+-]{1,120}$/, code = (e: any) => String(e?.code || e?.name || ''), nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), size = (o: any) => new TextEncoder().encode(JSON.stringify(o)).length;
const note = (t: string) => { if (!sync.value.notes.includes(t)) put({ notes: [...sync.value.notes, t] }); };

async function claudePlace(): Promise<Place | null> {
  const [d, user, assets] = await Promise.all([cap('db'), cap('user'), cap('assets')]); if (!d || !user) return null; let uid = ''; try { uid = String((await user.id()) || ''); } catch { return null; } if (!OK_ID.test(uid)) return null; const base = d.doc('data/users/' + uid + '/mizan');
  return { where: 'claude', max: 32 * 1048576, film: (m) => (/^video\/(mp4|webm)$/.test(m.type || '') ? m.type : null),
    async list(c) { const q = base.collection(c).limit(1000); let s = await q.get(); if (s.metadata?.fromCache) { await nap(1200); try { s = await q.get(); } catch { /* first answer stands */ } } return s.docs.map((x: any) => x.data()).filter((x: any) => x && typeof x.id === 'string'); },
    async set(c, id, v) { await base.collection(c).doc(id).set(v); }, async del(c, id) { await base.collection(c).doc(id).delete(); },
    async upload(b, type) { if (!assets || b.size > 32 * 1048576) return ''; try { return (await assets.upload(b, { type })).id || ''; } catch (e) { if (['too_large', 'unsupported_type', 'invalid_request', 'quota_or_state'].includes(code(e))) return ''; throw e; } },
    async fetch(id) { const r = await fetch('/_blob/' + id); if (!r.ok) throw new Error('blob'); return r.blob(); }, async drop(id) { try { await assets?.delete(id); } catch { /* an orphan only costs space */ } } };
}
const serverPlace = (): Place => ({ where: 'server', max: 400 * 1048576, film: (m) => m.type || 'application/octet-stream', list: async (c) => (await api.get('/v1/data/' + c)).items, set: async (c, id, v) => { await api.put('/v1/data/' + c + '/' + encodeURIComponent(id), v); }, del: async (c, id) => { await api.del('/v1/data/' + c + '/' + encodeURIComponent(id)); }, upload: async (b, type) => { const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); try { await api.upload(id, b.type ? b : new Blob([b], { type })); return id; } catch (e) { if (['too_large', 'space', 'http_413'].includes(code(e))) return ''; throw e; } }, fetch: (id) => api.file(id), drop: async (id) => { try { await api.del('/v1/files/' + id); } catch { /* gone */ } } });

let P: Place | null = null, running = false; const queue = new Map<string, { s: Store; id: string; op: 'put' | 'del'; files?: string[]; n: number }>();
const dead = (): Record<string, string[]> => { try { return JSON.parse(localStorage.getItem('mizan.dead.' + db.name) || '{}'); } catch { return {}; } }, setDead = (k: string, v: string[] | null) => { const q = dead(); if (v) q[k] = v; else delete q[k]; try { localStorage.setItem('mizan.dead.' + db.name, JSON.stringify(q)); } catch { /* full */ } };
function add(s: Store, id: string, op: 'put' | 'del', files?: string[]) { if (!COLL[s] || !OK_ID.test(id)) return; const k = s + ':' + id; if (op === 'put') setDead(k, null); if (!P) return; queue.set(k, { s, id, op, files, n: 0 }); put({ pending: queue.size }); kick(); }
const img = (b: any) => (b instanceof Blob && /^image\/(jpeg|png|webp|gif)$/.test(b.type) ? b.type : '');
const toBlob = (u: string): Blob | null => { const m = /^data:([^;,]+);base64,(.*)$/s.exec(u || ''); if (!m) return null; try { return new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] }); } catch { return null; } };

async function send(s: Store, id: string) {
  const r = await db.get(s, id), p = P!; if (!r) return; let d: any = { ...r };
  if (s === 'kv') { if (id === 'v3' || id === 'server') return; d = { id, v: r.v, upd: r.upd || 0 }; }
  if (s === 'psrc') { let pages: string[] = r.cloud?.pages || []; if ((!pages.length || r.cloud?.at !== p.where) && r.pages?.length) { pages = []; for (const q of r.pages) { const b = await blobOf(q); pages.push(img(b) ? await p.upload(b, img(b)) : ''); } await db.patch('psrc', id, { cloud: { pages, at: p.where } }, true); } d = { ...r, pages }; delete d.thumb; delete d.cloud; delete d.orig; }
  if (s === 'vmeta') { const c = r.cloud?.at === p.where || (p.where === 'claude' && r.cloud && !r.cloud.at) ? { ...r.cloud } : {}; if (c.asset === undefined) { const t = p.film(r); let a = ''; if (t && r.size <= p.max) { const b = await db.get('vblob', id); if (b?.blob) a = await p.upload(await blobOf(b.blob), t); } c.asset = a; if (!a) note(p.where === 'claude' ? 'الفيديو بصيغة mov أو الأكبر من 32 م.ب يبقى على الهاتف، ويُحفظ تحليله كاملاً في حسابك.' : 'فيديو أكبر من حد الخادم بقي على الهاتف، وحُفظ تحليله.'); } if (c.poster === undefined) { const b = toBlob(r.poster); c.poster = b ? await p.upload(b, b.type) : ''; } c.at = p.where; await db.patch('vmeta', id, { cloud: c }, true); d = { ...r, poster: c.poster, asset: c.asset }; delete d.cloud; }
  if (s === 'analyses' && size(d) > 240000) { delete d.heard; delete d.ex; } if (s === 'ouds' && size(d) > 240000) { d.pics = []; note('صور فحص العود بقيت على الهاتف، وحُفظ التقرير نفسه.'); } if (size(d) > 250000) { note('عنصر كبير بقي على الهاتف ولم يُرسل.'); return; } await p.set(COLL[s]!, id, JSON.parse(JSON.stringify(d)));
}
async function kick() {
  if (running || !P) return; running = true;
  try { while (queue.size && P) { const [k, j] = queue.entries().next().value!; queue.delete(k); try { if (j.op === 'put') await send(j.s, j.id); else { await P.del(COLL[j.s]!, j.id); await P.set('gone', (j.s + '.' + j.id).slice(0, 120), { id: (j.s + '.' + j.id).slice(0, 120), s: j.s, r: j.id, ts: Date.now() }); for (const f of j.files || []) if (f) await P.drop(f); setDead(k, null); } put({ last: Date.now(), pending: queue.size, ...(sync.value.state === 'paused' ? { state: 'on' as const, why: '' } : {}) }); } catch (e) { const c = code(e); if (/quota|space/.test(c)) { put({ state: 'paused', why: 'امتلأت مساحة الحفظ هناك. بياناتك باقية على الهاتف.' }); queue.clear(); break; } if (['revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'http_401'].includes(c)) { leave('توقف الاتصال بالحساب.'); break; } if (j.n < 4 && c !== 'offline') { j.n++; if (!queue.has(k)) queue.set(k, j); await nap(900 * j.n + Math.random() * 900); } else { put({ state: 'paused', why: 'لا اتصال الآن. تُرسل التغييرات عند عودة الاتصال.' }); if (c === 'offline') { queue.clear(); break; } } } await nap(P?.where === 'claude' ? 90 : 0); } } finally { running = false; put({ pending: queue.size }); }
}
function leave(why = '') { P = null; queue.clear(); db.onPut = null; db.onDel = null; remote.fetchFile = null; put({ state: 'none', where: '', why, pending: 0 }); }
const files = (s: Store, r: any): string[] => (s === 'psrc' ? r?.cloud?.pages || [] : s === 'vmeta' ? [r?.cloud?.asset, r?.cloud?.poster].filter(Boolean) : []);
const urlOf = (b: Blob) => new Promise<string>((ok, bad) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = bad; f.readAsDataURL(b); });
async function thumb(b: Blob): Promise<string> { try { const m = await createImageBitmap(b), w = Math.min(260, m.width), h = Math.round((m.height * w) / m.width), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(m, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.6); } catch { return ''; } }

/** Makes both sides equal: the newer copy of each item wins, and what was deleted stays deleted. */
async function level(p: Place): Promise<number> {
  const q = dead(); for (const k of Object.keys(q)) { const i = k.indexOf(':'); queue.set(k, { s: k.slice(0, i) as Store, id: k.slice(i + 1), op: 'del', files: q[k], n: 0 }); } await kick(); let back = 0; const gone = new Map<string, number>(); for (const g of await p.list('gone').catch(() => [])) if (g.s && g.r) gone.set(g.s + ':' + g.r, g.ts || 0);
  for (const s of SYNCED) {
    const [far, near] = await Promise.all([p.list(COLL[s]!), db.all(s)]), mine = new Map(near.map((r) => [r.id, r])), theirs = new Set(far.map((d) => d.id));
    for (const d of far) {
      if (dead()[s + ':' + d.id]) continue; const l = mine.get(d.id); if (l && (d.upd || 0) <= (l.upd || 0) + 1000) { if ((l.upd || 0) > (d.upd || 0) + 1000) add(s, d.id, 'put'); else if (s === 'psrc' && !l.pages?.length && d.pages?.length) fill.push({ id: d.id, pages: d.pages }); continue; }
      if (s === 'analyses' && (!Array.isArray(d.n) || !d.sm || typeof d.text !== 'string')) continue; if (s === 'pieces' && typeof d.text !== 'string') continue; if (s === 'hears' && !Array.isArray(d.T)) continue; const r = { ...d }; if (s === 'ouds' && !r.pics?.length && l?.pics?.length) r.pics = l.pics;
      if (s === 'psrc') { r.cloud = { pages: d.pages || [], at: p.where }; r.pages = l?.pages || []; r.orig = l?.orig || null; r.thumb = l?.thumb || ''; if (!r.pages.length && d.pages?.length) fill.push({ id: d.id, pages: d.pages }); } if (s === 'vmeta') { r.cloud = { asset: d.asset || '', poster: d.poster || '', at: p.where }; r.poster = l?.poster || ''; delete r.asset; if (!r.poster && d.poster) try { r.poster = await urlOf(await p.fetch(d.poster)); } catch { /* list without a still */ } } await db.put(s, r, true); if (!l && s !== 'kv') back++;
    }
    for (const l of near) if (!theirs.has(l.id) && !(s === 'kv' && (l.id === 'v3' || l.id === 'server'))) { const g = gone.get(s + ':' + l.id); if (g && g > (l.upd || 0)) { await db.del(s, l.id, true); if (s === 'vmeta') await db.del('vblob', l.id, true); } else add(s, l.id, 'put'); }
  }
  await reload(); refill(p); return back;
}
const fill: { id: string; pages: string[] }[] = [];
async function refill(p: Place) { while (fill.length) { const j = fill.shift()!; try { const b: Blob[] = []; for (const a of j.pages) if (a) b.push(await p.fetch(a)); if (b.length) await db.patch('psrc', j.id, { pages: b, thumb: await thumb(b[0]) }, true); } catch { /* next start */ } } await reload(['psrc']); }
/** Version 2 kept the settings in one document of its own. They are taken over once. */
async function oldPrefs(p: Place) { if (p.where !== 'claude' || (await db.get('kv', 'settings'))) return; try { const d = await cap('db'), u = await cap('user'), s = await d.doc('data/users/' + (await u.id()) + '/mizan').get(); if (s.exists && s.data()?.settings) { await db.put('kv', { id: 'settings', v: s.data().settings }); if (s.data().cur) await db.put('kv', { id: 'cur', v: s.data().cur }); } } catch { /* none */ } }

export async function join(force = false): Promise<void> {
  if (P && !force) return; put({ state: 'joining', why: '' }); db.onDel = (s, id, r) => { if (!COLL[s]) return; const f = files(s, r); setDead(s + ':' + id, f); add(s, id, 'del', f); };
  let p: Place | null = null; try { p = server.value.token ? serverPlace() : await claudePlace(); } catch { p = null; } if (!p) { leave(); return; } P = p; db.onPut = (s, r) => add(s, r.id, 'put'); remote.fetchFile = (id) => p!.fetch(id); put({ where: p.where });
  try { await oldPrefs(p); const back = await level(p); put({ state: 'on', last: Date.now(), back }); } catch (e) { put({ state: 'paused', why: /quota/.test(code(e)) ? 'امتلأت مساحة الحفظ هناك.' : 'تعذّر الاتصال الآن. بياناتك محفوظة على الهاتف.' }); }
}
export async function unjoin() { leave(); }
export const idle = () => !running && !queue.size;
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (sync.value.state === 'paused') join(true); });
