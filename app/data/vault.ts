/* Locks. Every account has one random data key; the password and the recovery code each open a sealed copy of it.
   Records, pictures, sheets and sound are encrypted whole. A long film keeps its middle as it is and has its two ends encrypted: they hold
   its index and the settings of its picture, so it does not open without the key, and the phone can still play it without loading it all. */
import { type WrapText, b64, unb64, url64 } from '../../shared/cloud.ts';
const te = new TextEncoder(), td = new TextDecoder(), S = () => globalThis.crypto.subtle;
export const ROUNDS = 600000, LONG = 16 * 1048576, END = 4 * 1048576;
export interface Wrapped { salt: Uint8Array; iv: Uint8Array; ct: ArrayBuffer; n: number }
export const strong = () => { try { return !!globalThis.crypto?.subtle; } catch { return false; } };
const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));
async function lockOf(secret: string, salt: Uint8Array, n: number): Promise<CryptoKey> { const k = await S().importKey('raw', te.encode(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']); return S().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as any, iterations: n }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
export async function wrapKey(raw: Uint8Array, secret: string, n = ROUNDS): Promise<Wrapped> { const salt = rnd(16), iv = rnd(12); return { salt, iv, n, ct: await S().encrypt({ name: 'AES-GCM', iv: iv as any }, await lockOf(secret, salt, n), raw as any) }; }
/** The data key, or null when the secret is not the right one. */
export async function openKey(w: Wrapped, secret: string): Promise<Uint8Array | null> { try { return new Uint8Array(await S().decrypt({ name: 'AES-GCM', iv: w.iv as any }, await lockOf(secret, w.salt, w.n), w.ct)); } catch { return null; } }
export const freshKey = () => rnd(32);
/** The key used while a person is signed in. It cannot be read back by the page. */
export const sessionKey = (raw: Uint8Array): Promise<CryptoKey> => S().importKey('raw', raw as any, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
/* The recovery code: 25 letters and digits that cannot be mistaken for one another, in five groups. About 125 bits. */
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => { const b = rnd(25); return Array.from({ length: 5 }, (_, g) => Array.from({ length: 5 }, (_, i) => ABC[b[g * 5 + i] % 32]).join('')).join('-'); };
/** The same code however it was typed: spaces, dashes and small letters do not matter. */
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/* What the service is told instead of a name and a password. Each is worked out here, and neither can be turned back: the service cannot open anything with them. */
const word = (s: string) => S().digest('SHA-256', te.encode(s)).then((b) => new Uint8Array(b));
export const whoOf = async (login: string): Promise<string> => url64(await word('mizan/name/1:' + login));
export async function proofOf(login: string, password: string): Promise<string> { const salt = (await word('mizan/proof/1:' + login)).subarray(0, 16), k = await S().importKey('raw', te.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']); return url64(new Uint8Array(await S().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as any, iterations: ROUNDS }, k, 256))); }
export const codeProof = async (code: string): Promise<string> => url64(await word('mizan/code/1:' + cleanCode(code)));
export const wrapText = (w: Wrapped): WrapText => ({ salt: b64(w.salt), iv: b64(w.iv), ct: b64(new Uint8Array(w.ct)), n: w.n }), wrapOf = (w: WrapText): Wrapped => ({ salt: unb64(w.salt), iv: unb64(w.iv), ct: unb64(w.ct).buffer as ArrayBuffer, n: w.n });

const tied = (tag: string) => te.encode(tag);
/** 12 bytes of nonce, then the sealed bytes. The tag ties them to their place, so one record cannot be passed off as another. */
export async function seal(k: CryptoKey, data: ArrayBuffer | Uint8Array, tag: string): Promise<ArrayBuffer> { const iv = rnd(12), ct = new Uint8Array(await S().encrypt({ name: 'AES-GCM', iv: iv as any, additionalData: tied(tag) as any }, k, data as any)), o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12); return o.buffer; }
export async function unseal(k: CryptoKey, b: ArrayBuffer, tag: string): Promise<ArrayBuffer> { return S().decrypt({ name: 'AES-GCM', iv: new Uint8Array(b, 0, 12) as any, additionalData: tied(tag) as any }, k, new Uint8Array(b, 12) as any); }
export const sealText = (k: CryptoKey, v: any, tag: string) => seal(k, te.encode(JSON.stringify(v)), tag);
export const readText = async (k: CryptoKey, b: ArrayBuffer, tag: string) => JSON.parse(td.decode(await unseal(k, b, tag)));

export interface SealedFile { __s: 1; t: string; /** a name beside the sealed bytes: only in what 4.0 and 4.1 wrote */ n?: string; size: number; all?: ArrayBuffer; head?: ArrayBuffer; mid?: Blob | ArrayBuffer; tail?: ArrayBuffer }
/** The name of a file says what is in it, so it is not kept here: it goes with the fields of its record, under the same key. */
export async function sealFile(k: CryptoKey, f: Blob, tag: string, plainBytes = false): Promise<SealedFile> {
  const o: SealedFile = { __s: 1, t: f.type, size: f.size }; if (f.size <= LONG) { o.all = await seal(k, await f.arrayBuffer(), tag); return o; }
  o.head = await seal(k, await f.slice(0, END).arrayBuffer(), tag + '<'); o.tail = await seal(k, await f.slice(f.size - END).arrayBuffer(), tag + '>'); const mid = f.slice(END, f.size - END); o.mid = plainBytes ? await mid.arrayBuffer() : mid; return o;
}
/** A stored file that is opened only when somebody looks at it. */
export class Shut { size: number; type: string; name: string; private got: Promise<Blob> | null = null; private s: SealedFile; private k: CryptoKey; private tag: string;
  constructor(s: SealedFile, k: CryptoKey, tag: string, name = '') { this.s = s; this.k = k; this.tag = tag; this.size = s.size; this.type = s.t; this.name = name || s.n || ''; }
  open(): Promise<Blob> { return (this.got ??= (async () => { const s = this.s, o = { type: s.t }; const parts: BlobPart[] = s.all ? [await unseal(this.k, s.all, this.tag)] : [await unseal(this.k, s.head!, this.tag + '<'), s.mid as BlobPart, await unseal(this.k, s.tail!, this.tag + '>')]; return this.name ? new File(parts, this.name, o) : new Blob(parts, o); })().catch((e) => { this.got = null; throw e; })); }
}
export type Page = Blob | Shut;
export const blobOf = async (p: Page): Promise<Blob> => (p instanceof Blob ? p : p.open());
export const isSealed = (v: any): v is SealedFile => !!v && v.__s === 1;
