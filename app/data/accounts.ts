/* The accounts that this device knows. The list holds a name, a login and sealed copies of the data key; everything else about a person
   lies encrypted in a database of their own. Nobody can enter another account from here, and nobody can reopen one without its password or
   its recovery code: there is no copy of either anywhere. How an account reaches the other devices of its owner is written in cloud.ts. */
import { signal } from '@preact/signals';
import { type Wrapped, ROUNDS, cleanCode, freshKey, newCode, openKey, sessionKey, strong, wrapKey } from './vault.ts';
import { db, dropDb, isCut, newId, openDb, run } from './db.ts';
export interface Account { id: string; login: string; name: string; made: number; last: number; pw: Wrapped; rec: Wrapped; /** the account at the service, and the key of this device sealed with the key of that account: a password that was changed elsewhere still opens what is here */ acct?: string; cw?: ArrayBuffer }
/** 'wait' while the device is asked; 'in' and 'up' show the entrance; 'open' shows the app. */
export const gate = signal<'wait' | 'in' | 'up' | 'open' | 'closed'>('wait'), me = signal<Account | null>(null), people = signal<Account[]>([]);
const REG = 'mizan-accounts', dbOf = (id: string) => 'mizan-u-' + id;
let reg: IDBDatabase | null = null; const R = async () => { if (reg) return reg; const { d } = await openDb(REG, ['users', 'session'], 1); if (d) { d.onversionchange = () => { d.close(); reg = null; }; } return (reg = d); };
/** One question to the list. When the phone has cut the connection meanwhile, it is opened anew and asked again. */
const ask = async <T>(s: string, mode: IDBTransactionMode, fn: (o: IDBObjectStore) => IDBRequest<T> | void, must = false): Promise<T | undefined> => { for (let k = 0; ; k++) { const d = await R(); if (!d) { if (must) throw new Error(NO_STORE); return undefined; } try { return await run(d, s, mode, fn); } catch (e) { if (k || !isCut(e)) throw e; try { d.close(); } catch { /* it is dead already */ } if (reg === d) reg = null; } } };
const put = async (s: string, r: any) => { await ask(s, 'readwrite', (o) => { o.put(r); }, true); }, all = async (s: string): Promise<any[]> => (await ask<any[]>(s, 'readonly', (o) => o.getAll())) || [], drop = async (s: string, id: string) => { await ask(s, 'readwrite', (o) => { o.delete(id); }); };
export const NO_STORE = 'هذا المتصفح لا يسمح بحفظ حساب على الجهاز. افتح ميزان في Safari أو Chrome خارج وضع التصفح الخاص.', WEAK = 8;
export const cleanLogin = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
export class AccountError extends Error {}

/** Who is still signed in on this device. */
export async function resume(): Promise<boolean> {
  if (!strong()) { gate.value = 'closed'; return false; } people.value = (await all('users')).sort((a, b) => b.last - a.last); if (!(await R())) { gate.value = 'closed'; return false; }
  const s = (await all('session').catch(() => []))[0], u = s && people.value.find((x) => x.id === s.uid); if (!u || !s.key) { gate.value = people.value.length ? 'in' : 'up'; return false; }
  await enter(u, s.key instanceof CryptoKey ? s.key : await sessionKey(s.key)); return true;
}
export async function enter(u: Account, key: CryptoKey) { db.use(dbOf(u.id), key); me.value = u; const n = { ...u, last: Date.now() }; await put('users', n).catch(() => {}); me.value = n; people.value = [n, ...people.value.filter((x) => x.id !== u.id)]; }
/** Keeps the person signed in on this device: the key is stored in a form that no page can read. Browsers that cannot store a key object keep its bytes. */
export async function stay(u: Account, raw: Uint8Array, key: CryptoKey, keep: boolean) { await drop('session', 'now'); if (!keep) return; try { await put('session', { id: 'now', uid: u.id, key }); const back = (await all('session'))[0]; if (!(back?.key instanceof CryptoKey)) throw new Error('key'); } catch { await put('session', { id: 'now', uid: u.id, key: raw }); } }
/** What a new account must have. Gives the name and the login as they are kept. */
export async function allowed(o: { name: string; login: string; password: string }): Promise<{ name: string; login: string }> {
  const name = o.name.replace(/\s+/g, ' ').trim(), login = cleanLogin(o.login); if (!name) throw new AccountError('اكتب اسمك.'); if (login.length < 3) throw new AccountError('اكتب بريدك أو اسم مستخدم من ثلاثة أحرف على الأقل.'); strongEnough(o.password); if (cleanLogin(o.password) === login) throw new AccountError('لا تجعل كلمة المرور هي اسم المستخدم.'); if ((await all('users')).some((u) => u.login === login)) throw new AccountError('هذا الحساب موجود على الجهاز. ادخل إليه بكلمة مروره.'); return { name, login };
}
export const strongEnough = (p: string) => { if (p.length < WEAK) throw new AccountError('كلمة المرور قصيرة: ' + WEAK + ' أحرف على الأقل.'); };
/** Gives an account its place on this device and opens it. When the device refuses to keep anything, nothing is left behind. */
export async function seat(u: Account, raw: Uint8Array, keep: boolean): Promise<void> { await put('users', u); const key = await sessionKey(raw); await enter(u, key); if ((await db.init()) !== 'idb') { await drop('users', u.id); me.value = null; throw new AccountError(NO_STORE); } await stay(u, raw, key, keep); }
let misses = 0; const slow = () => (misses > 3 ? new Promise((r) => setTimeout(r, Math.min(8000, 400 * 2 ** Math.max(0, misses - 3)))) : Promise.resolve()); // after a few wrong guesses each one takes longer
/** Tries a secret on a sealed key. Wrong ones are counted. */
export async function tryKey(w: Wrapped, secret: string): Promise<Uint8Array | null> { await slow(); const raw = await openKey(w, secret); if (raw) misses = 0; else misses++; return raw; }
export const known = async (login: string): Promise<Account | null> => (await all('users')).find((x) => x.login === cleanLogin(login)) || null;
export async function open(u: Account, raw: Uint8Array, keep: boolean) { const key = await sessionKey(raw); await enter(u, key); await stay(u, raw, key, keep); }
/** Checks the password of the open account and returns its key bytes for the few actions that need them. */
export async function prove(password: string): Promise<Uint8Array> { const u = me.value; if (!u) throw new AccountError('لا حساب مفتوحاً.'); const raw = await tryKey(u.pw, password); if (!raw) throw new AccountError('كلمة المرور غير صحيحة.'); return raw; }
export const keepMe = async (n: Account) => { await put('users', n); me.value = n; people.value = people.value.map((x) => (x.id === n.id ? n : x)); }, keepUser = (n: Account) => put('users', n);
/** Another name or login, on this device. */
export async function renamed(name: string, login?: string): Promise<{ name: string; login: string }> { const u = me.value!, l = login === undefined ? u.login : cleanLogin(login), n = name.replace(/\s+/g, ' ').trim(); if (!n) throw new AccountError('اكتب اسمك.'); if (l.length < 3) throw new AccountError('اسم المستخدم قصير جداً.'); if (l !== u.login && (await all('users')).some((x) => x.login === l && x.id !== u.id)) throw new AccountError('هذا الاسم مستعمل في حساب آخر على الجهاز.'); return { name: n, login: l }; }
export const staysIn = async () => (await all('session').catch(() => [])).length > 0;
export async function setStay(on: boolean, password: string) { if (!on) { await drop('session', 'now'); return; } const raw = await prove(password); await stay(me.value!, raw, await sessionKey(raw), true); raw.fill(0); }
export async function signOut() { await drop('session', 'now').catch(() => {}); db.use('mizan-none', null); me.value = null; }
/** Removes the account and its whole database from this device. */
export async function removeAccount(password: string) { (await prove(password)).fill(0); const u = me.value!; await signOut(); await dropDb(dbOf(u.id)); await drop('users', u.id); try { for (const k of ['mizan.tidy.', 'mizan.dead.']) localStorage.removeItem(k + dbOf(u.id)); } catch { /* nothing was kept there */ } people.value = people.value.filter((x) => x.id !== u.id); }
export { ROUNDS };
