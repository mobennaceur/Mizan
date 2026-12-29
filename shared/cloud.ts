/* What the phone and the service say to each other. The service keeps the account of a player in one place for all of his devices.
   It never receives a password, a name or a piece: the phone sends a proof that is worked out from the password, and records that are sealed before they leave.
   Several sealed records travel in one message: for each of them four bytes with the length of its label, four with the length of its body, the label as JSON, the body as it is. */
export interface Frame<H = any> { h: H; b: Uint8Array }
const te = new TextEncoder(), td = new TextDecoder(), NONE = new Uint8Array(0);
export function pack(L: { h: any; b?: Uint8Array | null }[]): Uint8Array {
  const heads = L.map((x) => te.encode(JSON.stringify(x.h))), n = L.reduce((a, x, i) => a + 8 + heads[i].length + (x.b?.length || 0), 0), o = new Uint8Array(n), v = new DataView(o.buffer); let p = 0;
  L.forEach((x, i) => { const b = x.b || NONE; v.setUint32(p, heads[i].length); v.setUint32(p + 4, b.length); o.set(heads[i], p + 8); o.set(b, p + 8 + heads[i].length); p += 8 + heads[i].length + b.length; }); return o;
}
/** Throws when the message was cut off or is not one of ours. */
export function unpack(y: Uint8Array): Frame[] {
  const v = new DataView(y.buffer, y.byteOffset, y.byteLength), L: Frame[] = []; let p = 0;
  while (p < y.length) { if (p + 8 > y.length) throw new Error('cut'); const h = v.getUint32(p), b = v.getUint32(p + 4); if (h > 65536 || p + 8 + h + b > y.length) throw new Error('cut'); L.push({ h: JSON.parse(td.decode(y.subarray(p + 8, p + 8 + h))), b: y.slice(p + 8 + h, p + 8 + h + b) }); p += 8 + h + b; } return L;
}
/** The kinds of records. A name that is not here is refused. */
export const KINDS = ['pieces', 'psrc', 'vmeta', 'analyses', 'hears', 'ouds', 'voice', 'sessions', 'drills', 'rhythms', 'kv'] as const;
export type Kind = (typeof KINDS)[number];
/** One part of a file, one sealed record, one message of records, in bytes. A row of the service's database holds two million at most. */
export const PART = 1500000, BODY = 1400000, BATCH = 3000000;
export const ID = /^[A-Za-z0-9_.~:@+-]{1,120}$/, KEY = /^[A-Za-z0-9_-]{22,86}$/;
/** A sealed copy of the data key, as text. */
export interface WrapText { salt: string; iv: string; ct: string; n: number }
export const b64 = (y: Uint8Array): string => { let s = ''; for (let i = 0; i < y.length; i += 8192) s += String.fromCharCode(...y.subarray(i, i + 8192)); return btoa(s); };
export const unb64 = (s: string): Uint8Array => { const t = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const y = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) y[i] = t.charCodeAt(i); return y; };
export const url64 = (y: Uint8Array): string => b64(y).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const hex = (y: Uint8Array): string => Array.from(y, (x) => x.toString(16).padStart(2, '0')).join('');
export const sha = async (y: Uint8Array | string): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', (typeof y === 'string' ? te.encode(y) : y) as any));
/** The mark of a body: both sides work it out by themselves, and what is stored is only called stored when the two are the same. */
export const mark = async (y: Uint8Array): Promise<string> => hex((await sha(y)).subarray(0, 12));
