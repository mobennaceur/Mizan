/* One account for all devices of a player. His archive lies on the device, as before, and works without a connection; a sealed copy lies at the service, and every device that opens
   the same account holds the same things. The service never sees the password, the name or a single note (service.ts, vault.ts); what goes and what comes is worked out by the engine (engine.ts). */
import { signal } from '@preact/signals';
import { type WrapText, b64, unb64, url64 } from '../../shared/cloud.ts';
import { type Account, AccountError, allowed, cleanLogin, keepMe, keepUser, known, me, open, prove, removeAccount, renamed, seat, strongEnough, tryKey } from './accounts.ts';
import { type Ledger, type Near, Engine, Stop } from './engine.ts';
import { cleanCode, codeProof, freshKey, newCode, openKey, proofOf, readText, seal, sealText, sessionKey, unseal, whoOf, wrapKey, wrapOf, wrapText, blobOf } from './vault.ts';
import { type Ask, address, ask, codeOf, deviceName, farOf } from './service.ts';
import { type Store, db, newId } from './db.ts';
import { DEFAULTS, holdSettings, remote, show, videos } from '../store.ts';

/** How this device reaches the account. It lies in the archive of the player, under his key. */
export interface Link { url: string; acct: string; who: string; token: string; /** the key of the account, as text */ key: string; ai: boolean; /** the original films go along */ films: boolean }
interface Wait { who: string; acct: string; auth: string; code: string; keys: { pw: WrapText; rec: WrapText }; prof: string; key: string }
/** none: this app has no service. alone: the account is on this device only. wait: made without a connection, it is registered when there is one. out: this device has to show the password again. */
export type On = 'none' | 'alone' | 'wait' | 'busy' | 'on' | 'off' | 'out' | 'full';
export interface CloudState { on: On; why: string; last: number; /** changes that have not arrived yet */ left: number; prog: { what: 'in' | 'out' | 'film'; n: number; of: number } | null; /** films that still wait for their turn */ films: number; notes: string[] }
const BLANK: CloudState = { on: 'none', why: '', last: 0, left: 0, prog: null, films: 0, notes: [] }, WRONG = 'كلمة المرور غير صحيحة.', SEAL = 'local key';
export const cloud = signal<CloudState>(BLANK), link = signal<Link | null>(null); let wait: Wait | null = null, E: Engine | null = null;
const put = (p: Partial<CloudState>) => { cloud.value = { ...cloud.value, ...p }; }, keep = () => db.put('kv', { id: 'cloud', v: { link: link.value, wait } }, true), pass = () => ({ acct: link.value!.acct, token: link.value!.token });
/** A question to the service in the name of the open account. */
export const askCloud = (path: string, o: Ask = {}) => ask(path, { ...o, pass: pass(), url: link.value!.url });
const profOf = async (key: CryptoKey, name: string) => b64(new Uint8Array(await sealText(key, { name }, 'prof'))), nameIn = async (key: CryptoKey, s: string): Promise<string> => { try { return String((await readText(key, unb64(s).buffer as ArrayBuffer, 'prof')).name || ''); } catch { return ''; } }, freshId = () => url64(crypto.getRandomValues(new Uint8Array(16)));

/* ---------- coming in ---------- */
/** Writes down, in the archive that is now open, how the account is reached. */
async function settle(j: { acct: string; token: string; ai?: boolean }, dek: Uint8Array, who: string) { const was = link.value; link.value = { url: address.value, acct: j.acct, who, token: j.token, key: b64(dek), ai: !!j.ai, films: was?.films ?? true }; wait = null; await keep(); }
/** A new account: on this device, and at the service at once. Without a connection it is made here and registered later. Gives the recovery code. */
export async function signUp(o: { name: string; login: string; password: string; keep: boolean; invite?: string }): Promise<string> {
  const { name, login } = await allowed(o), raw = freshKey(), code = newCode(), key = await sessionKey(raw), has = !!address.value, [pw, rec, auth, who, proof, prof] = await Promise.all([wrapKey(raw, o.password), wrapKey(raw, cleanCode(code)), has ? proofOf(login, o.password) : '', whoOf(login), codeProof(code), profOf(key, name)]), acct = freshId(), body = { who, acct, auth, code: proof, keys: { pw: wrapText(pw), rec: wrapText(rec) }, prof }; let j: any = null, later: Wait | null = null;
  if (has) try { j = await ask('new', { json: { ...body, device: deviceName(), invite: o.invite } }); } catch (e) { if (!['offline', 'server', 'too_many'].includes(codeOf(e))) throw e; later = { ...body, key: b64(raw) }; }
  await seat({ id: newId('u'), login, name, made: Date.now(), last: Date.now(), pw, rec, ...(has ? { acct, cw: await seal(key, raw, SEAL) } : {}) }, raw, o.keep); link.value = null; wait = later; if (j) await settle({ ...j, acct }, raw, who); else await keep(); raw.fill(0); return code;
}
const newHere = async (j: any, dek: Uint8Array, login: string, keepIn: boolean) => { const key = await sessionKey(dek); await seat({ id: newId('u'), login, name: (await nameIn(key, j.prof)) || login, made: j.made || Date.now(), last: Date.now(), pw: wrapOf(j.keys.pw), rec: wrapOf(j.keys.rec), acct: j.acct, cw: await seal(key, dek, SEAL) }, dek, keepIn); };
/** Opens an account: the one on this device, or one that was made on another. 'came': it is on this device for the first time, and its things are still to come. */
export async function signIn(name: string, password: string, keepIn: boolean): Promise<'here' | 'came'> {
  const login = cleanLogin(name), u = await known(login); link.value = null; wait = null;
  if (u) { const raw = await tryKey(u.pw, password); if (raw) { await open(u, raw, keepIn); raw.fill(0); return 'here'; } if (!u.acct || !address.value) throw new AccountError(WRONG); }
  if (!address.value) throw new AccountError('لا يوجد حساب بهذا الاسم على هذا الجهاز.'); const who = await whoOf(login); let j: any; try { j = await ask('in', { json: { who, auth: await proofOf(login, password), device: deviceName() } }); } catch (e) { if (codeOf(e) === 'offline') throw new AccountError(u ? 'كلمة المرور غير صحيحة. وإن كنت غيّرتها على جهاز آخر فاتصل بالإنترنت ثم أعد المحاولة.' : 'الدخول إلى حسابك على جهاز جديد يحتاج إلى الإنترنت في المرة الأولى.'); throw e; }
  const dek = await openKey(wrapOf(j.keys.pw), password); if (!dek) throw new AccountError(WRONG); if (!u) { await newHere(j, dek, login, keepIn); await settle(j, dek, who); return 'came'; }
  const raw = await inner(u, j.acct, dek); if (!raw) throw new AccountError(WRONG); const n = { ...u, pw: await wrapKey(raw, password) }; await keepUser(n); await open(n, raw, keepIn); await settle(j, dek, who); return 'here'; // the password was changed on another device: it opens this one too
}
/** The key of this device, opened with the key of the account. */
const inner = async (u: Account, acct: string, dek: Uint8Array): Promise<Uint8Array | null> => { if (u.acct !== acct || !u.cw) return null; try { return new Uint8Array(await unseal(await sessionKey(dek), u.cw, SEAL)); } catch { return null; } };
/** Opens an account with its recovery code and gives it a new password, on every device. The code is used once: a new one comes back. */
export async function recover(name: string, code: string, password: string, keepIn: boolean): Promise<{ code: string; came: boolean }> {
  const login = cleanLogin(name), u = await known(login), next = newCode(); strongEnough(password); link.value = null; wait = null;
  if (u && !u.acct) { const raw = await tryKey(u.rec, cleanCode(code)); if (!raw) throw new AccountError('رمز الاستعادة غير صحيح. راجع حروفه وأرقامه.'); const n: Account = { ...u, pw: await wrapKey(raw, password), rec: await wrapKey(raw, cleanCode(next)) }; await keepUser(n); await open(n, raw, keepIn); raw.fill(0); return { code: next, came: false }; }
  if (!address.value) throw new AccountError('لا يوجد حساب بهذا الاسم على هذا الجهاز.'); const who = await whoOf(login), proof = await codeProof(code), j = await ask('code', { json: { who, code: proof } }), dek = await openKey(wrapOf(j.keys.rec), cleanCode(code)); if (!dek) throw new AccountError('رمز الاستعادة غير صحيح. راجع حروفه وأرقامه.');
  const [pw, rec, auth, proof2] = await Promise.all([wrapKey(dek, password), wrapKey(dek, cleanCode(next)), proofOf(login, password), codeProof(next)]), keys = { pw: wrapText(pw), rec: wrapText(rec) }, z = await ask('reset', { json: { who, code: proof, auth, next: proof2, keys, device: deviceName() } }), raw = u && (await inner(u, j.acct, dek));
  if (u && raw) { const n = { ...u, pw: await wrapKey(raw, password), rec: await wrapKey(raw, cleanCode(next)) }; await keepUser(n); await open(n, raw, keepIn); } else await newHere({ ...j, keys }, dek, login, keepIn); await settle({ ...z, acct: j.acct }, dek, who); return { code: next, came: !raw };
}
/** Joins what is on this device to the account of the same name, or registers it when there is none. other: the password of that account, when it is not the one of this device. A code comes back when the account is new. */
export async function connect(password: string, other = '', invite = ''): Promise<{ code?: string }> {
  const u = me.value; if (!u) throw new AccountError('لا حساب مفتوحاً.'); let raw = await tryKey(u.pw, password); const secret = other || password, who = await whoOf(u.login), auth = await proofOf(u.login, secret); let j: any = null; try { j = await ask('in', { json: { who, auth, device: deviceName() } }); } catch (e) { if (codeOf(e) !== 'no_account') { if (codeOf(e) === 'bad_login' && !raw) throw new AccountError(WRONG); throw e; } }
  if (j) { const dek = await openKey(wrapOf(j.keys.pw), secret); if (!dek) throw new AccountError(WRONG); raw ||= await inner(u, j.acct, dek); if (!raw) throw new AccountError('كلمة المرور لا تفتح ما على هذا الجهاز.'); await keepMe({ ...u, pw: await wrapKey(raw, secret), acct: j.acct, cw: await seal(await sessionKey(dek), raw, SEAL) }); await settle(j, dek, who); await arm(); void syncNow(); return {}; }
  if (!raw) throw new AccountError(WRONG); const code = newCode(), key = await sessionKey(raw), acct = freshId(), [pw, rec, proof, prof] = await Promise.all([wrapKey(raw, secret), wrapKey(raw, cleanCode(code)), codeProof(code), profOf(key, u.name)]), z = await ask('new', { json: { who, acct, auth, code: proof, keys: { pw: wrapText(pw), rec: wrapText(rec) }, prof, device: deviceName(), invite } }); await keepMe({ ...u, pw, rec, acct, cw: await seal(key, raw, SEAL) }); await settle({ ...z, acct }, raw, who); await arm(); void syncNow(); return { code };
}

/* ---------- its locks ---------- */
const dekNow = () => unb64(link.value!.key);
export async function changePassword(old: string, next: string) { if (next.length < 8) strongEnough(next); const u = me.value!, raw = await prove(old); if (link.value) { const [a, b, w] = await Promise.all([proofOf(u.login, old), proofOf(u.login, next), wrapKey(dekNow(), next)]); await askCloud('keys', { json: { old: a, auth: b, keys: { pw: wrapText(w) } } }); } const pw = await wrapKey(raw, next); if (wait) { wait = { ...wait, auth: await proofOf(u.login, next), keys: { ...wait.keys, pw: wrapText(pw) } }; await keep(); } await keepMe({ ...u, pw }); raw.fill(0); }
export async function freshCode(password: string): Promise<string> { const u = me.value!, raw = await prove(password), code = newCode(), proof = await codeProof(code); if (link.value) await askCloud('rec', { json: { auth: await proofOf(u.login, password), code: proof, keys: { rec: wrapText(await wrapKey(dekNow(), cleanCode(code))) } } }); const rec = await wrapKey(raw, cleanCode(code)); if (wait) { wait = { ...wait, code: proof, keys: { ...wait.keys, rec: wrapText(rec) } }; await keep(); } await keepMe({ ...u, rec }); raw.fill(0); return code; }
/** Another name to call him by, or another name to come in with. The second needs the password, because what the service knows him by is worked out from both. */
export async function rename(name: string, login?: string, password = '') {
  const u = me.value!, n = await renamed(name, login); if (n.login !== u.login && (link.value || wait)) { if (!password) throw new AccountError('اكتب كلمة مرورك لتغيير اسم الدخول.'); (await prove(password)).fill(0); }
  if (link.value) { const key = await sessionKey(dekNow()), prof = await profOf(key, n.name); if (n.login !== u.login) { const next = await whoOf(n.login); await askCloud('move', { json: { who: link.value.who, next, old: await proofOf(u.login, password), auth: await proofOf(n.login, password), keys: { pw: wrapText(await wrapKey(dekNow(), password)) }, prof } }); link.value = { ...link.value, who: next }; await keep(); } else if (n.name !== u.name) await askCloud('prof', { json: { prof } }); }
  else if (wait) { wait = { ...wait, prof: await profOf(await sessionKey(unb64(wait.key)), n.name), ...(n.login !== u.login ? { who: await whoOf(n.login), auth: await proofOf(n.login, password) } : {}) }; await keep(); } await keepMe({ ...u, ...n });
}
/** Removes the account from this device; everywhere: from the service too, with everything in it. */
export async function removeMe(password: string, everywhere: boolean) { const u = me.value!; (await prove(password)).fill(0); if (everywhere && link.value) await askCloud('erase', { json: { who: link.value.who, auth: await proofOf(u.login, password) } }); closeCloud(); await removeAccount(password); }
export interface Device { id: string; made: number; seen: number; device: string; here: boolean }
export const cloudInfo = async (): Promise<{ used: number; quota: number; devices: Device[]; ai: boolean; asks: number; asksMax: number }> => { const j = await askCloud('me'); if (link.value && link.value.ai !== !!j.ai) { link.value = { ...link.value, ai: !!j.ai }; await keep(); } return j; };
export const sendAway = (id: string) => askCloud('out', { json: { id } });

/* ---------- keeping both the same ---------- */
const near: Near = { ids: (c) => db.ids(c), stamps: async (c) => (await db.all(c)).map((r) => ({ id: r.id, upd: r.upd || 0 })), get: (c, id) => db.get(c, id), change: async (c, id, f) => { if (c === 'kv' && id === 'settings') await holdSettings(); await db.change(c, id, f); }, load: async () => (await db.get('kv', 'ledger'))?.v || null, save: (l) => db.put('kv', { id: 'ledger', v: l }, true) };
let quiet = false, scanned = false, timer: any = 0, beat: any = 0, tries = 0, running: Promise<void> | null = null, again = false, wire: BroadcastChannel | null = null, stop: AbortController | null = null;
const shown = (c: Store, id: string, r: any | null) => { if (c === 'vmeta' && !r) void db.del('vblob', id, true).catch(() => {}); if (quiet) return; show(c, id, r); wire?.postMessage({ c, id }); };
async function arm() {
  const l = link.value; if (!l) return; hush(); const had = await near.load(), ledger: Ledger = had && had.acct === l.acct ? { ...Engine.fresh(l.acct), ...had } : Engine.fresh(l.acct); E = new Engine({ near, far: farOf(pass, l.url), key: await sessionKey(unb64(l.key)), ledger, hooks: { shown, defaults: DEFAULTS, newId, say: (what, n, of) => put({ prog: of > 8 ? { what, n, of } : null }) } }); scanned = false; stop = new AbortController();
  db.onPut = (s, r) => { if (!E) return; E.touch(s as any, r.id); put({ left: E.left }); soon(2200); }; db.onDel = (s, id, old) => { if (!E) return; E.gone(s as any, id, s === 'vmeta' ? [old?.cloud?.asset, old?.cloud?.up].filter(Boolean) : []); put({ left: E.left }); soon(1200); };
  remote.fetchFile = async (id, say) => { const v = videos.value.find((x) => x.cloud?.asset === id), e = E; if (!e || !v?.cloud?.n) throw new Stop('not_found'); return new Blob((await e.fetch({ __f: id, size: v.cloud.size!, n: v.cloud.n, t: v.type }, say)) as any, { type: v.type }); };
  try { wire = new BroadcastChannel('mizan:' + db.name); wire.onmessage = (m) => { const { c, id, led } = m.data || {}; if (led) foreign = true; else if (c && id) void db.get(c, id).then((r) => show(c, id, r)).catch(() => {}); }; } catch { wire = null; } beat = setInterval(() => { if (!document.hidden && cloud.value.on !== 'out') soon(0); }, 75000);
}
let foreign = false;
function hush() { clearTimeout(timer); clearInterval(beat); stop?.abort(); stop = null; wire?.close(); wire = null; E = null; db.onPut = null; db.onDel = null; remote.fetchFile = null; tries = 0; }
const soon = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => void syncNow(), ms); };
/** Only one window of the app speaks with the service at a time. */
const alone = async (f: () => Promise<void>) => { const L = (globalThis.navigator as any)?.locks; if (!L) return f(); await L.request('mizan-sync:' + db.name, f); };
export const syncNow = (): Promise<void> => { if (running) { again = true; return running; } return (running = (async () => { do { again = false; await once(); } while (again && E); })().finally(() => { running = null; })); };
async function register() { const w = wait!; try { const { key, ...body } = w, j = await ask('new', { json: { ...body, device: deviceName() } }); await settle({ ...j, acct: w.acct }, unb64(key), w.who); await arm(); } catch (e) { if (codeOf(e) !== 'taken') throw e; wait = null; await keep(); put({ on: 'alone', why: 'اسم الدخول هذا مستعمل في حساب آخر. إن كان حسابك فاربط هذا الجهاز به، وإلا فاختر اسماً آخر من صفحة الحساب.' }); } }
async function once(): Promise<void> {
  const name = db.name; if (!link.value && !wait) return; put({ on: 'busy', why: '' });
  try {
    if (wait) { await register(); if (!link.value) return; } const e = E; if (!e) return;
    await alone(async () => { if (foreign) { foreign = false; const l = await near.load(); if (l && l.acct === e.L.acct) e.L = { ...l, t: { ...l.t, ...e.L.t } }; } if (!scanned) { await e.scan(); scanned = true; } put({ left: e.left }); await e.pull(); await e.push(); put({ left: e.left, prog: null }); await films(e); if (e.left) await e.push(); await e.fill(); await e.sweep(new Set(videos.value.flatMap((v) => [v.cloud?.asset, v.cloud?.up]).filter(Boolean) as string[])).catch((x) => { if (codeOf(x) === 'offline') throw x; }); await e.save(); wire?.postMessage({ led: 1 }); });
    if (db.name === name && E === e) { tries = 0; put({ on: 'on', why: '', last: Date.now(), left: e.left, prog: null }); }
  } catch (x: any) {
    if (db.name !== name || x?.message === 'closed' || x?.name === 'AbortError') return; const c = codeOf(x), n = ++tries, again_ = (ms: number) => soon(Math.min(300000, ms * 2 ** Math.min(6, n - 1))); put({ prog: null, left: E?.left || 0 });
    if (c === 'signed_out') put({ on: 'out', why: 'كلمة المرور تغيّرت على جهاز آخر، أو أُخرج هذا الجهاز. اكتب كلمة مرورك ليعود الاتصال بحسابك. ما على هذا الجهاز باقٍ كما هو.' }); else if (c === 'space') { put({ on: 'full', why: 'امتلأت مساحة حسابك. ما على هذا الجهاز محفوظ فيه، ولا يصل الجديد إلى بقية أجهزتك حتى تحذف ما لا تحتاج إليه.' }); again_(60000); } else if (c === 'stopped') put({ on: 'on' });
    else { if (!c) console.error('sync', x); put({ on: wait ? 'wait' : 'off', why: c === 'offline' ? 'لا اتصال الآن. كل ما تعمله محفوظ على هذا الجهاز، ويصل إلى حسابك حين يعود الاتصال.' : c === 'differs' ? 'ما وصل إلى الخدمة لا يطابق ما أُرسل. يُعاد الإرسال وحده.' : 'تعذّرت المزامنة الآن (' + (c || String(x?.message || x).slice(0, 60)) + '). تُعاد وحدها.' }); again_(8000); }
  }
}
const FILM = 780e6;
/** The films, one after the other, the newest first. One that was cut off goes on from the part where it stopped. */
async function films(e: Engine): Promise<void> {
  if (!link.value?.films) { put({ films: 0 }); return; } const L = videos.value.filter((v) => !(v.cloud?.at === 'cloud' && v.cloud.asset)), notes: string[] = []; let left = L.length;
  for (const v of L) { if (!link.value?.films || E !== e) break; put({ films: left-- }); const r = await db.get('vblob', v.id); if (!r?.blob) continue; const b = await blobOf(r.blob); if (b.size > FILM) { notes.push('«' + v.name + '» أكبر من أن يُنسخ إلى حسابك. بقي على هذا الجهاز، وتقييمه محفوظ.'); continue; } const id = (v.cloud?.at === 'cloud' && v.cloud.up) || 'v' + freshId(); if (v.cloud?.up !== id) await db.patch('vmeta', v.id, { cloud: { at: 'cloud', up: id } }, true);
    const n = await e.send(id, b.size, async (a, z) => new Uint8Array(await b.slice(a, z).arrayBuffer()), (p) => put({ prog: { what: 'film', n: Math.round(p * 100), of: 100 } }), stop?.signal), q = await db.patch('vmeta', v.id, { cloud: { at: 'cloud', asset: id, n, size: b.size } }); if (q) show('vmeta', v.id, q); else await farOf(pass, link.value.url).drop(id); }
  put({ films: 0, prog: null, notes });
}
export async function setFilms(on: boolean) { if (!link.value) return; link.value = { ...link.value, films: on }; await keep(); if (on) void syncNow(); else stop?.abort(); if (!on) stop = new AbortController(); }

/** Reads how the account of the open archive is reached. first: its things are fetched now, before the app shows anything. */
export async function openCloud(first = false): Promise<void> {
  if (!db.locked) { cloud.value = BLANK; return; } const k = (await db.get('kv', 'cloud'))?.v; link.value = k?.link || null; wait = k?.wait || null; cloud.value = { ...BLANK, on: link.value ? 'busy' : wait ? 'wait' : address.value ? 'alone' : 'none' }; if (link.value) await arm();
  if (first && E) { quiet = true; try { await E.pull(); await E.save(); } finally { quiet = false; put({ prog: null }); } }
}
/** Everything is compared, record by record, with what really lies at the service. */
export async function verify(): Promise<Awaited<ReturnType<Engine['verify']>>> { const e = E; if (!e) throw new AccountError('لا اتصال بحسابك الآن.'); if (running) await running; let v: any; await alone(async () => { v = await e.verify(); }); put({ on: 'on', last: Date.now(), left: e.left, why: '' }); return v; }
export function closeCloud() { hush(); link.value = null; wait = null; cloud.value = BLANK; }
/** Before he leaves: what is still here goes first. Gives what could not be sent. */
export async function flush(ms = 9000): Promise<number> { if (!E && !wait) return 0; await Promise.race([syncNow(), new Promise((r) => setTimeout(r, ms))]).catch(() => {}); return E ? E.left : wait ? 1 : 0; }
if (typeof window !== 'undefined' && typeof document !== 'undefined') { window.addEventListener('online', () => { if (E || wait) soon(300); }); document.addEventListener?.('visibilitychange', () => { if (!E && !wait) return; if (!document.hidden) { if (Date.now() - cloud.value.last > 15000) soon(200); } else if (cloud.value.left) void syncNow(); }); }
