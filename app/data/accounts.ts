/* Accounts on this device. The list of accounts holds a name, a login and two sealed copies of the data key; everything else about a person
   lies encrypted in a database of their own. Nobody can enter another account from here, and nobody can reopen one without its password or
   its recovery code: there is no copy of either anywhere. */
import { signal } from '@preact/signals';
import { type Wrapped, ROUNDS, cleanCode, freshKey, newCode, openKey, sessionKey, strong, wrapKey } from './vault.ts';
import { db, dropDb, isCut, newId, openDb, run } from './db.ts';
export interface Account { id: string; login: string; name: string; made: number; last: number; pw: Wrapped; rec: Wrapped }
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
async function enter(u: Account, key: CryptoKey) { db.use(dbOf(u.id), key); me.value = u; const n = { ...u, last: Date.now() }; await put('users', n).catch(() => {}); me.value = n; people.value = [n, ...people.value.filter((x) => x.id !== u.id)]; }
/** Keeps the person signed in on this device: the key is stored in a form that no page can read. Browsers that cannot store a key object keep its bytes. */
async function stay(u: Account, raw: Uint8Array, key: CryptoKey, keep: boolean) { await drop('session', 'now'); if (!keep) return; try { await put('session', { id: 'now', uid: u.id, key }); const back = (await all('session'))[0]; if (!(back?.key instanceof CryptoKey)) throw new Error('key'); } catch { await put('session', { id: 'now', uid: u.id, key: raw }); } }
export async function signUp(o: { name: string; login: string; password: string; keep: boolean }): Promise<string> {
  const name = o.name.replace(/\s+/g, ' ').trim(), login = cleanLogin(o.login); if (!name) throw new AccountError('اكتب اسمك.'); if (login.length < 3) throw new AccountError('اكتب بريدك أو اسم مستخدم من ثلاثة أحرف على الأقل.'); if (o.password.length < WEAK) throw new AccountError('كلمة المرور قصيرة: ' + WEAK + ' أحرف على الأقل.'); if (cleanLogin(o.password) === login) throw new AccountError('لا تجعل كلمة المرور هي اسم المستخدم.');
  if ((await all('users')).some((u) => u.login === login)) throw new AccountError('هذا الحساب موجود على الجهاز. ادخل إليه بكلمة مروره.'); const raw = freshKey(), code = newCode(), [pw, rec] = await Promise.all([wrapKey(raw, o.password), wrapKey(raw, cleanCode(code))]), u: Account = { id: newId('u'), login, name, made: Date.now(), last: Date.now(), pw, rec }; await put('users', u); const key = await sessionKey(raw); await enter(u, key); if ((await db.init()) !== 'idb') { await drop('users', u.id); me.value = null; throw new AccountError(NO_STORE); } await stay(u, raw, key, o.keep); raw.fill(0); return code;
}
let misses = 0; const slow = () => new Promise((r) => setTimeout(r, Math.min(8000, 400 * 2 ** Math.max(0, misses - 3)))); // after a few wrong guesses each one takes longer
const find = async (login: string): Promise<Account> => { const u = (await all('users')).find((x) => x.login === cleanLogin(login)); if (!u) throw new AccountError('لا يوجد حساب بهذا الاسم على هذا الجهاز.'); return u; };
export async function signIn(login: string, password: string, keep: boolean) { const u = await find(login); if (misses > 3) await slow(); const raw = await openKey(u.pw, password); if (!raw) { misses++; throw new AccountError('كلمة المرور غير صحيحة.'); } misses = 0; const key = await sessionKey(raw); await enter(u, key); await stay(u, raw, key, keep); raw.fill(0); }
/** Opens an account with its recovery code and gives it a new password. The code is used once: a new one comes back. */
export async function recover(login: string, code: string, password: string, keep: boolean): Promise<string> { const u = await find(login); if (password.length < WEAK) throw new AccountError('كلمة المرور قصيرة: ' + WEAK + ' أحرف على الأقل.'); if (misses > 3) await slow(); const raw = await openKey(u.rec, cleanCode(code)); if (!raw) { misses++; throw new AccountError('رمز الاستعادة غير صحيح. راجع حروفه وأرقامه.'); } misses = 0; const next = newCode(), n: Account = { ...u, pw: await wrapKey(raw, password), rec: await wrapKey(raw, cleanCode(next)) }; await put('users', n); const key = await sessionKey(raw); await enter(n, key); await stay(n, raw, key, keep); raw.fill(0); return next; }
/** Checks the password of the open account and returns its key bytes for the few actions that need them. */
async function prove(password: string): Promise<Uint8Array> { const u = me.value; if (!u) throw new AccountError('لا حساب مفتوحاً.'); if (misses > 3) await slow(); const raw = await openKey(u.pw, password); if (!raw) { misses++; throw new AccountError('كلمة المرور غير صحيحة.'); } misses = 0; return raw; }
const keepMe = async (n: Account) => { await put('users', n); me.value = n; people.value = people.value.map((x) => (x.id === n.id ? n : x)); };
export async function changePassword(old: string, next: string) { if (next.length < WEAK) throw new AccountError('كلمة المرور الجديدة قصيرة: ' + WEAK + ' أحرف على الأقل.'); const raw = await prove(old); await keepMe({ ...me.value!, pw: await wrapKey(raw, next) }); raw.fill(0); }
export async function freshCode(password: string): Promise<string> { const raw = await prove(password), code = newCode(); await keepMe({ ...me.value!, rec: await wrapKey(raw, cleanCode(code)) }); raw.fill(0); return code; }
export async function rename(name: string, login?: string) { const u = me.value; if (!u) return; const l = login === undefined ? u.login : cleanLogin(login), n = name.replace(/\s+/g, ' ').trim(); if (!n) throw new AccountError('اكتب اسمك.'); if (l.length < 3) throw new AccountError('اسم المستخدم قصير جداً.'); if (l !== u.login && (await all('users')).some((x) => x.login === l && x.id !== u.id)) throw new AccountError('هذا الاسم مستعمل في حساب آخر على الجهاز.'); await keepMe({ ...u, name: n, login: l }); }
export const staysIn = async () => (await all('session').catch(() => [])).length > 0;
export async function setStay(on: boolean, password: string) { if (!on) { await drop('session', 'now'); return; } const raw = await prove(password); await stay(me.value!, raw, await sessionKey(raw), true); raw.fill(0); }
export async function signOut() { await drop('session', 'now').catch(() => {}); db.use('mizan-none', null); me.value = null; }
/** Removes the account and its whole database from this device. */
export async function removeAccount(password: string) { (await prove(password)).fill(0); const u = me.value!; await signOut(); await dropDb(dbOf(u.id)); await drop('users', u.id); try { for (const k of ['mizan.tidy.', 'mizan.dead.']) localStorage.removeItem(k + dbOf(u.id)); } catch { /* nothing was kept there */ } people.value = people.value.filter((x) => x.id !== u.id); }
export { ROUNDS };
