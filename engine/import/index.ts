/* Opens a score file whatever its format. Pictures and PDF pages are not handled here: they go through the reader. */
import { unzipSync, strFromU8 } from 'fflate';
import { parse, toText } from '../score.ts';
import { importMusicXml } from './musicxml.ts';
import { importMidi } from './midi.ts';
import { importAbc } from './abc.ts';
import type { ImportResult } from './build.ts';
export type { ImportResult } from './build.ts';
export { writeMidi } from './midi.ts';

export type FileKind = 'image' | 'pdf' | 'musicxml' | 'mxl' | 'midi' | 'abc' | 'text' | 'video' | 'audio' | 'unknown';
export function kindOf(name: string, type: string, head: Uint8Array): FileKind {
  const n = name.toLowerCase(), t = (type || '').toLowerCase(), at = (s: string, o = 0) => [...s].every((c, i) => head[o + i] === c.charCodeAt(0));
  if (at('%PDF')) return 'pdf'; if (at('MThd') || (at('RIFF') && at('RMID', 8))) return 'midi';
  if (at('PK')) return /\.mxl$/.test(n) || /mxl|musicxml/.test(t) || !/\./.test(n) ? 'mxl' : 'unknown';
  if (head[0] === 0xff && head[1] === 0xd8 || at('\x89PNG') || at('GIF8') || (at('RIFF') && at('WEBP', 8)) || (at('ftyp', 4) && /hei|mif/.test(String.fromCharCode(...head.subarray(8, 12))))) return 'image';
  if (at('ftyp', 4) || at('\x1aE\xdf\xa3')) return t.startsWith('audio') || /\.(m4a|weba)$/.test(n) ? 'audio' : 'video';
  if ((at('RIFF') && at('WAVE', 8)) || at('ID3') || at('OggS') || at('fLaC') || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) || t.startsWith('audio')) return 'audio';
  const s = strFromU8(head.subarray(0, Math.min(head.length, 2000))).replace(/^\uFEFF/, '');
  if (/<score-partwise|<score-timewise|<!DOCTYPE score/.test(s) || (/^\s*<\?xml/.test(s) && /\.(musicxml|xml)$/.test(n))) return 'musicxml';
  if (/\.abc$/.test(n) || (/^X:\s*\d/m.test(s) && /^K:/m.test(s))) return 'abc';
  if (t.startsWith('image')) return 'image'; if (t.startsWith('video')) return 'video';
  if (/^\s*(title|meter|key|tempo|maqam|form)\s*:/im.test(s) || /\|\s*[A-Gr][bk#+n]?\d?:\d/.test(s)) return 'text';
  return 'unknown';
}
export interface Opened extends ImportResult { text: string; warnings: string[] }
/** Reads a note file (not a picture). part selects another voice or track of the same file. */
export function openScore(bytes: Uint8Array, name: string, type = '', part?: string): Opened {
  const kind = kindOf(name, type, bytes.subarray(0, 4096)); let r: ImportResult;
  if (kind === 'musicxml') r = importMusicXml(decode(bytes), part);
  else if (kind === 'mxl') {
    const z = unzipSync(bytes), c = z['META-INF/container.xml'], root = c && /full-path="([^"]+)"/.exec(strFromU8(c))?.[1];
    const file = (root && z[root] && root) || Object.keys(z).find((k) => /\.(musicxml|xml)$/i.test(k) && !k.startsWith('META-INF'));
    if (!file) throw new Error('الملف المضغوط لا يحتوي نوطة MusicXML'); r = importMusicXml(decode(z[file]), part);
  } else if (kind === 'midi') r = importMidi(bytes, part);
  else if (kind === 'abc') r = importAbc(decode(bytes));
  else if (kind === 'text') { const p = parse(decode(bytes)); if (p.errors.length) throw new Error(p.errors[0]); r = { piece: p.piece, info: { kind: 'text', parts: [], part: '', notes: [] } }; }
  else throw new Error('صيغة غير مدعومة. الصيغ المقبولة: صورة، PDF، MusicXML، MXL، MIDI، ABC.');
  if (!r.piece.title || r.piece.title === 'مقطوعة') r.piece.title = name.replace(/\.[^.]+$/, '') || 'مقطوعة';
  const text = toText(r.piece), back = parse(text);
  return { ...r, text, piece: back.piece, warnings: back.warnings };
}
function decode(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  return new TextDecoder().decode(b).replace(/^\uFEFF/, '');
}
