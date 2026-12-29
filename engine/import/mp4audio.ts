/* Takes only the sound track out of an MP4 or MOV file, reading a few slices instead of the whole video.
   A one-minute iPhone film weighs about 100 MB and its AAC track less than 2 MB, so long films stay usable on a phone. */
export type Reader = (offset: number, length: number) => Promise<Uint8Array>;
export interface SoundTrack { bytes: Uint8Array; mime: string; rate: number; channels: number; seconds: number; offset: number; pcm?: { bits: number; le: boolean } }

const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
interface Box { type: string; start: number; end: number; body: number }
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const str = (b: Uint8Array, o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
function* boxes(b: Uint8Array, a: number, z: number): Generator<Box> { let o = a; while (o + 8 <= z) { let n = u32(b, o), h = 8; const t = str(b, o + 4); if (n === 1) { n = u32(b, o + 8) * 4294967296 + u32(b, o + 12); h = 16; } else if (n === 0) n = z - o; if (n < h) return; yield { type: t, start: o, end: Math.min(z, o + n), body: o + h }; o += n; } }
const find = (b: Uint8Array, p: Box | null, ...path: string[]): Box | null => { let c = p; for (const t of path) { if (!c) return null; let f: Box | null = null; for (const x of boxes(b, c.body, c.end)) if (x.type === t) { f = x; break; } c = f; } return c; };

export async function soundTrack(read: Reader, size: number): Promise<SoundTrack | null> {
  let o = 0, moov: Uint8Array | null = null;
  for (let n = 0; n < 200 && o + 8 <= size; n++) { const h = await read(o, 16); if (h.length < 8) break; let s = u32(h, 0); if (s === 1) s = u32(h, 8) * 4294967296 + u32(h, 12); else if (s === 0) s = size - o; if (s < 8) return null; if (str(h, 4) === 'moov') { if (s > 80e6) return null; moov = await read(o, s); break; } o += s; }
  if (!moov) return null; const b = moov, root: Box = { type: 'moov', start: 0, end: b.length, body: u32(b, 0) === 1 ? 16 : 8 }; let best: SoundTrack | null = null;
  for (const tr of boxes(b, root.body, root.end)) {
    if (tr.type !== 'trak') continue; const mdia = find(b, tr, 'mdia'), hd = find(b, mdia, 'hdlr'); if (!hd || str(b, hd.body + 8) !== 'soun') continue; const stbl = find(b, mdia, 'minf', 'stbl'), stsd = find(b, stbl, 'stsd'), stsz = find(b, stbl, 'stsz'), stsc = find(b, stbl, 'stsc'), co = find(b, stbl, 'stco') || find(b, stbl, 'co64'), md = find(b, mdia, 'mdhd'); if (!stsd || !stsz || !stsc || !co || !md) continue;
    const e = stsd.body + 8, fmt = str(b, e + 4), end = e + u32(b, e), scale = b[md.body] === 1 ? u32(b, md.body + 20) : u32(b, md.body + 12), dur = b[md.body] === 1 ? u32(b, md.body + 28) : u32(b, md.body + 16);
    let rate = u32(b, e + 32) >>> 16 || scale, ch = (b[e + 24] << 8) | b[e + 25], aot = 2, pcm: SoundTrack['pcm'];
    if (fmt === 'mp4a') { let q = -1; for (let i = e + 8; i + 4 < end; i++) if (str(b, i) === 'esds') { q = i + 8; break; } if (q < 0) continue; const len = () => { let v = 0; for (let i = 0; i < 4; i++) { const x = b[q++]; v = (v << 7) | (x & 127); if (!(x & 128)) break; } return v; }; let asc = -1; while (q < end) { const tag = b[q++], n = len(); if (tag === 3) q += 3; else if (tag === 4) q += 13; else if (tag === 5) { asc = q; break; } else q += n; } if (asc < 0) continue; aot = b[asc] >> 3; const fi = ((b[asc] & 7) << 1) | (b[asc + 1] >> 7); if (fi < 13) rate = RATES[fi]; ch = (b[asc + 1] >> 3) & 15 || ch; if (aot === 5 || aot === 29) aot = 2; }
    else if (fmt === 'lpcm' || fmt === 'sowt' || fmt === 'twos') pcm = { bits: (b[e + 26] << 8) | b[e + 27] || 16, le: fmt !== 'twos' }; else continue; // spatial audio (apac) comes with an AAC twin
    // chunk by chunk: offset and number of samples
    const fixed = u32(b, stsz.body + 4), n = u32(b, stsz.body + 8), sz = (i: number) => fixed || u32(b, stsz.body + 12 + 4 * i), nc = u32(b, co.body + 4), big = co.type === 'co64', off = (i: number) => (big ? u32(b, co.body + 8 + 8 * i) * 4294967296 + u32(b, co.body + 12 + 8 * i) : u32(b, co.body + 8 + 4 * i)), ns = u32(b, stsc.body + 4), first = (i: number) => u32(b, stsc.body + 8 + 12 * i), per = (i: number) => u32(b, stsc.body + 12 + 12 * i);
    const bytesPer = pcm ? (pcm.bits / 8) * ch : 0, chunks: { at: number; len: number; sizes: number[] }[] = []; let s = 0, k = 0;
    for (let c = 0; c < nc && s < n; c++) { while (k + 1 < ns && first(k + 1) <= c + 1) k++; const m = Math.min(per(k), n - s), sizes: number[] = []; let l = 0; if (pcm) { l = m * bytesPer; s += m; } else for (let i = 0; i < m; i++) { const v = sz(s++); sizes.push(v); l += v; } chunks.push({ at: off(c), len: l, sizes }); }
    const data: Uint8Array[] = new Array(chunks.length); for (let i = 0; i < chunks.length; i += 24) await Promise.all(chunks.slice(i, i + 24).map(async (c, j) => { data[i + j] = await read(c.at, c.len); }));
    let out: Uint8Array;
    if (pcm) { out = new Uint8Array(chunks.reduce((a, c) => a + c.len, 0)); let p = 0; data.forEach((d) => { out.set(d, p); p += d.length; }); }
    else {
      const total = chunks.reduce((a, c) => a + c.len + 7 * c.sizes.length, 0), fi = Math.max(0, RATES.indexOf(rate)); out = new Uint8Array(total); let p = 0;
      chunks.forEach((c, i) => { let q = 0; for (const v of c.sizes) { const L = v + 7; out[p] = 0xff; out[p + 1] = 0xf1; out[p + 2] = ((aot - 1) << 6) | (fi << 2) | (ch >> 2); out[p + 3] = ((ch & 3) << 6) | (L >> 11); out[p + 4] = (L >> 3) & 255; out[p + 5] = ((L & 7) << 5) | 31; out[p + 6] = 0xfc; out.set(data[i].subarray(q, q + v), p + 7); p += L; q += v; } });
    }
    // start of the presentation inside the track, from the edit list
    const elst = find(b, tr, 'edts', 'elst'); let start = 0; if (elst && u32(b, elst.body + 4)) { const v1 = b[elst.body] === 1, mt = v1 ? u32(b, elst.body + 20) : u32(b, elst.body + 12); if (mt < 0x7fffffff) start = mt / scale; }
    const t: SoundTrack = { bytes: out, mime: pcm ? 'pcm' : 'audio/aac', rate, channels: ch, seconds: dur / scale, offset: start, pcm }; if (!best || (t.mime === 'audio/aac' && best.mime !== 'audio/aac')) best = t;
  }
  return best;
}
/** Raw PCM tracks are turned to mono floats here; AAC goes to the browser's decoder. */
export function pcmToMono(t: SoundTrack): Float32Array { const { bits, le } = t.pcm!, B = bits / 8, ch = t.channels, n = Math.floor(t.bytes.length / B / ch), y = new Float32Array(n), v = new DataView(t.bytes.buffer, t.bytes.byteOffset, t.bytes.byteLength); for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) { const p = (i * ch + c) * B; s += bits === 16 ? v.getInt16(p, le) / 32768 : bits === 32 ? v.getInt32(p, le) / 2147483648 : bits === 24 ? (((le ? v.getInt8(p + 2) << 16 | v.getUint8(p + 1) << 8 | v.getUint8(p) : v.getInt8(p) << 16 | v.getUint8(p + 1) << 8 | v.getUint8(p + 2))) / 8388608) : 0; } y[i] = s / ch; } return y; }
