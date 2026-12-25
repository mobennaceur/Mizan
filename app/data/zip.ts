/* A plain ZIP file, written and read in pieces, so that films of any size pass through without filling the memory. Nothing is compressed:
   films and pictures already are. Any computer opens it. */
const TABLE = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; t[i] = c >>> 0; } return t; })();
const crc = (c: number, y: Uint8Array) => { for (let i = 0; i < y.length; i++) c = TABLE[(c ^ y[i]) & 255] ^ (c >>> 8); return c >>> 0; };
const CHUNK = 4 << 20, enc = new TextEncoder(), dec = new TextDecoder();
async function sum(b: Blob): Promise<number> { let c = 0xffffffff; for (let a = 0; a < b.size; a += CHUNK) c = crc(c, new Uint8Array(await b.slice(a, a + CHUNK).arrayBuffer())); return (c ^ 0xffffffff) >>> 0; }
export interface Entry { name: string; data: Blob; ts?: number }
const LIMIT = 0xffffffff - (1 << 20);
export async function zip(files: Entry[], say: (p: number) => void = () => {}): Promise<Blob> {
  const parts: BlobPart[] = [], dir: Uint8Array[] = []; let at = 0, done = 0; const all = files.reduce((a, f) => a + f.data.size, 0) || 1; if (all > LIMIT) throw new Error('الملفات أكبر من 4 غ.ب. نزّل الفيديوهات منفردة من شاشة الملفات.');
  for (const f of files) {
    const n = enc.encode(f.name), c = await sum(f.data), d = new Date(f.ts || Date.now()), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, c, true); h.setUint32(18, f.data.size, true); h.setUint32(22, f.data.size, true); h.setUint16(26, n.length, true); parts.push(h.buffer, n, f.data);
    const e = new DataView(new ArrayBuffer(46)); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint16(12, time, true); e.setUint16(14, date, true); e.setUint32(16, c, true); e.setUint32(20, f.data.size, true); e.setUint32(24, f.data.size, true); e.setUint16(28, n.length, true); e.setUint32(42, at, true); const q = new Uint8Array(46 + n.length); q.set(new Uint8Array(e.buffer)); q.set(n, 46); dir.push(q); at += 30 + n.length + f.data.size; done += f.data.size; say(done / all);
  }
  const size = dir.reduce((a, x) => a + x.length, 0), z = new DataView(new ArrayBuffer(22)); z.setUint32(0, 0x06054b50, true); z.setUint16(8, dir.length, true); z.setUint16(10, dir.length, true); z.setUint32(12, size, true); z.setUint32(16, at, true); return new Blob([...parts, ...(dir as BlobPart[]), z.buffer], { type: 'application/zip' });
}
/** The files of an archive made here, or by any program that did not compress it. Each one stays a slice of the archive until it is read. */
export async function unzip(b: Blob): Promise<Map<string, Blob>> {
  const tail = new Uint8Array(await b.slice(Math.max(0, b.size - 66000)).arrayBuffer()), v = new DataView(tail.buffer); let k = -1; for (let i = tail.length - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50) { k = i; break; } if (k < 0) throw new Error('هذا الملف ليس أرشيفاً صالحاً.'); const n = v.getUint16(k + 10, true), size = v.getUint32(k + 12, true), at = v.getUint32(k + 16, true), D = new Uint8Array(await b.slice(at, at + size).arrayBuffer()), w = new DataView(D.buffer), out = new Map<string, Blob>(); let p = 0;
  for (let i = 0; i < n; i++) { if (w.getUint32(p, true) !== 0x02014b50) throw new Error('فهرس الأرشيف تالف.'); const how = w.getUint16(p + 10, true), sz = w.getUint32(p + 20, true), nl = w.getUint16(p + 28, true), xl = w.getUint16(p + 30, true), cl = w.getUint16(p + 32, true), off = w.getUint32(p + 42, true), name = dec.decode(D.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl; if (name.endsWith('/')) continue; if (how !== 0) throw new Error('هذا الأرشيف مضغوط بطريقة لا يفتحها ميزان. استعمل الملف كما نزّلته من هنا.'); const h = new DataView(await b.slice(off, off + 30).arrayBuffer()), from = off + 30 + h.getUint16(26, true) + h.getUint16(28, true); out.set(name, b.slice(from, from + sz)); }
  return out;
}
