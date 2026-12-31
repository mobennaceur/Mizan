/* A piece enters the app: from pictures and PDF (read by Claude, then checked by the program against the picture), or from note files (read on the phone). */
import { signal } from '@preact/signals';
import { type Called, type SourceRec, type PieceRec, addPiece, madeBy, named, patchSource, pieceById, pieces, removeSource, savePiece, saveSource, scoreOf, sources } from './store.ts';
import { mine, newId } from './data/db.ts';
import { type Page, blobOf } from './data/vault.ts';
import { images, maxImageBytes, readSheet } from './ai/provider.ts';
import { work } from './work.ts';
import { told } from './faults.ts';
import { type FileKind, kindOf, openScore } from '../engine/import/index.ts';
import { type Piece, parse, toText } from '../engine/score.ts';
import { addHairs, addSigns } from '../engine/form.ts';
import type { SheetMap } from '../engine/sheetmap.ts';
import { type PageReading, rekey } from '../engine/reader.ts';
import type { Unsure } from '../engine/unsure.ts';
import { newer } from '../engine/look.ts';
import { type Naming, bestLines, fromFile, nameless, namesOn, tidy } from '../engine/title.ts';
import { Later, lettersHere, readNames, readWords } from './ocr.ts';
import { type PaceWord, paceSeen } from '../engine/pace.ts';
import { ACC_OUT, AR_ACC, AR_STEP } from '../engine/score.ts';
export interface PageMap { from: number; to: number; map: SheetMap; /** which page of the source it belongs to, when not every page has staves */ page?: number }
export interface Reading { stage: string; p: number; bars: number; err: string; sid: string; stop?: AbortController }
/** Readings in progress, by source. */
export const reading = signal<Record<string, Reading>>({}); const say = (sid: string, p: Partial<Reading>) => { reading.value = { ...reading.value, [sid]: { ...(reading.value[sid] || { stage: '', p: 0, bars: 0, err: '', sid }), ...p } }; }, done = (sid: string) => { const r = { ...reading.value }; delete r[sid]; reading.value = r; };

/** A busy phone may leave a question without an answer. After so long it is asked in another way, or the player is told: nobody waits for ever. */
const within = <T,>(p: Promise<T>, ms: number, say: string): Promise<T> => new Promise((ok, bad) => { const t = setTimeout(() => bad(new Error(say)), ms); p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); bad(e); }); }), LATE = 'لم يفتح الهاتف الصورة في وقتها. أعد المحاولة، أو أغلق ميزان وافتحه من جديد.';
type Pic = ImageBitmap | HTMLImageElement; const WAYS: ((b: Blob) => Promise<Pic>)[] = [(b) => within(createImageBitmap(b, { imageOrientation: 'from-image' } as any), 12000, LATE), (b) => within(new Promise<HTMLImageElement>((ok, bad) => { const u = URL.createObjectURL(b), i = new Image(); i.onload = () => ok(i); i.onerror = () => { URL.revokeObjectURL(u); bad(new Error('تعذّر فتح الصورة. جرّب لقطة شاشة أو صورة بصيغة JPG أو PNG.')); }; i.src = u; }), 30000, LATE)];
/** Opens a picture. A phone that is short of memory or time now and then hands back an empty one, and only drawing it tells: each is tried on a small sheet. Then the picture is opened in the other way, and after a breath in both once more. */
async function bitmap(b: Blob): Promise<Pic> { let err: any; for (let k = 0; k < 4; k++) { if (k === 2) await rest(700); let m: Pic | null = null; try { m = await WAYS[k % 2](b); const [w, h] = dims(m); if (!w || !h) throw new Error('empty picture'); letGo(draw(m, 8, 8)); return m; } catch (e: any) { err = e; if (m) letGo(m); if (k % 2 && e?.message === LATE) break; } } throw err; }
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms)), /** whether a sheet still holds what was put on it: it was white to begin with */ kept = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, 1, 1).data[3] > 0;
/** Gives the memory of a picture or a sheet back at once: a phone allows only so much of it, and would wait with that by itself. */
const letGo = (m: any) => { if (m instanceof HTMLCanvasElement) m.width = m.height = 0; else if (m?.close) m.close(); else if (/^blob:/.test(m?.src || '')) URL.revokeObjectURL(m.src); };
const dims = (m: any) => [m.naturalWidth || m.width, m.naturalHeight || m.height] as const;
function draw(m: any, w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); if (!g) throw new Error('ذاكرة الهاتف ممتلئة الآن. أغلق التطبيقات المفتوحة ثم أعد المحاولة.'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(m, 0, 0, w, h); return c; }
/** Straight, moderate JPEG that Claude can read and the phone can keep. */
export async function pageOf(b: Blob | HTMLCanvasElement, max = 2560, bytes = maxImageBytes()): Promise<{ blob: Blob; w: number; h: number }> { const m = b instanceof Blob ? await bitmap(b) : b, [W, H] = dims(m); let k = Math.min(1, max / Math.max(W, H)); for (let i = 0; i < 6; i++) { const w = Math.round(W * k), h = Math.round(H * k), c = draw(m, w, h); if (!kept(c)) { letGo(c); await rest(400); continue; } let any = false; for (const q of [0.9, 0.8, 0.68]) { const o = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q)); any ||= !!o; if (o && o.size <= bytes) { letGo(c); if (m !== b) letGo(m); return { blob: o, w, h }; } } letGo(c); if (!any) await rest(300); /* it could not be written at all: once more, smaller */ k *= 0.78; } throw new Error('لم يستطع الهاتف حفظ هذه الصورة. جرّب صورة أصغر أو لقطة شاشة.'); }
export async function thumbOf(b: Blob, w = 260): Promise<string> { const m = await bitmap(b), [W, H] = dims(m), k = Math.min(1, w / W); const c = draw(m, Math.round(W * k), Math.round(H * k)), u = c.toDataURL('image/jpeg', 0.6); letGo(c); letGo(m); return u; }
async function grayOf(b: Blob, max = 1700, again = 2): Promise<{ gray: Uint8Array; w: number; h: number }> { const m = await bitmap(b), [W, H] = dims(m), k = Math.min(1, max / W), w = Math.round(W * k), h = Math.round(H * k), c = draw(m, w, h), d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); letGo(c); letGo(m); if (!d[3] && again) { await rest(400); return grayOf(b, max, again - 1); } for (let i = 0; i < g.length; i++) g[i] = (d[4 * i] * 77 + d[4 * i + 1] * 150 + d[4 * i + 2] * 29) >> 8; return { gray: g, w, h }; }
export async function pdfPages(f: Blob, onPage: (i: number, n: number) => void, max = 6): Promise<{ pages: { blob: Blob; w: number; h: number }[]; total: number; lines: NonNullable<SourceRec['lines']> }> {
  const lines: NonNullable<SourceRec['lines']> = [];
  let lib: any; try { lib = await import(/* @vite-ignore */ new URL('pdf/pdf.js', document.baseURI).href); lib.GlobalWorkerOptions.workerSrc = new URL('pdf/pdf.worker.js', document.baseURI).href; } catch { throw new Error('تعذّر تحميل قارئ PDF. صوّر الصفحة أو التقط لقطة شاشة لها.'); } let doc: any; try { doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise; } catch { throw new Error('تعذّر فتح ملف PDF. قد يكون محمياً أو تالفاً.'); }
  const n = Math.min(doc.numPages, max), pages: { blob: Blob; w: number; h: number }[] = []; for (let i = 1; i <= n; i++) { onPage(i, n); const p = await doc.getPage(i), v = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: Math.min(4, 2560 / Math.max(v.width, v.height)) }), c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height); const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: g, viewport: vp }).promise; pages.push(await pageOf(c)); letGo(c); if (i === 1) lines.push(...(await lettersOf(p, v).catch(() => []))); p.cleanup?.(); } const total = doc.numPages; doc.destroy?.(); return { pages, total, lines };
}

/** The letters that a PDF file carries itself, put together into lines. Arabic is often kept in the forms its letters have inside a word: they are turned back into letters. */
async function lettersOf(p: any, v: { width: number; height: number; transform: number[] }): Promise<NonNullable<SourceRec['lines']>> {
  const T = await p.getTextContent(), I = (T.items as any[]).filter((t) => String(t.str || '').trim()).map((t) => { const m = t.transform, h = Math.hypot(m[2], m[3]) || t.height || 10, x = m[4], y = v.height - m[5]; return { s: String(t.str).normalize('NFKC'), rtl: t.dir === 'rtl', x0: x, x1: x + (t.width || h * t.str.length * 0.5), y0: y - h * 0.85, y1: y + h * 0.2, h }; }).sort((a, b) => a.y1 - b.y1 || a.x0 - b.x0), out: (typeof I)[] = [];
  for (const t of I) { const g = out.find((q) => { const z = q[q.length - 1]; return Math.abs(z.y1 - t.y1) < 0.35 * Math.min(z.h, t.h) && q.some((c) => t.x0 - c.x1 < 1.4 * t.h && c.x0 - t.x1 < 1.4 * t.h); }); if (g) g.push(t); else out.push([t]); }
  return out.slice(0, 60).map((g) => { const ar = g.some((t) => /[\u0600-\u06FF]/.test(t.s)); g.sort((a, b) => (ar ? b.x0 - a.x0 : a.x0 - b.x0)); let s = g[0].s; for (let i = 1; i < g.length; i++) { const gap = ar ? g[i - 1].x0 - g[i].x1 : g[i].x0 - g[i - 1].x1; s += (gap > 0.16 * g[i].h ? ' ' : '') + g[i].s; } return { text: s.replace(/\s+/g, ' ').trim(), x0: Math.min(...g.map((t) => t.x0)) / v.width, x1: Math.max(...g.map((t) => t.x1)) / v.width, y0: Math.min(...g.map((t) => t.y0)) / v.height, y1: Math.max(...g.map((t) => t.y1)) / v.height }; });
}
/** The name of a piece from the first page of its sheet: the letters of the file where it carries them, or read from the picture. Without either, the name of the file, when a person gave it. */
export async function nameOf(s: SourceRec, P: Blob[], maps: PageMap[], stop: () => void = () => {}): Promise<Called> {
  const page = maps[0]?.page ?? 0, m = maps[0]?.map, first = m?.systems[0], file = fromFile(s.name), other: Called = file ? { from: 'file', title: file, p: 0.6 } : { from: 'none', title: '', p: 0 }, who = (n: Naming | null, from: 'sheet' | 'pdf', w: number, h: number): Called | null => (n && (n.title || n.composer) ? { from, title: n.title, p: n.p, ...(n.composer ? { composer: n.composer, cp: n.cp } : {}), ...(n.box ? { box: [page, n.box[0] / w, n.box[1] / h, n.box[2] / w, n.box[3] / h] } : {}) } : null); if (!m || !first || page) return other;
  if (s.lines?.length) { const n = namesOn(s.lines.map((l) => ({ text: l.text, conf: 97, x0: l.x0 * m.w, x1: l.x1 * m.w, y0: l.y0 * m.h, y1: l.y1 * m.h })), { w: m.w, h: m.h, top: first.top, s: first.s }), q = who(n, 'pdf', m.w, m.h); if (q?.title) return q; }
  try { const g = await grayOf(P[page], 2200), k = g.w / m.w, n = await within(readNames(g, first.top * k, first.s * k, stop), 60000, 'letters'), q = who(n, 'sheet', g.w, g.h); return q ? (q.title ? q : { ...q, title: '', ...(file ? { title: file, from: 'file' as const, p: 0.6 } : {}) }) : other; } catch (e: any) { if (e?.name === 'AbortError') throw e; if (e instanceof Later) return { ...other, later: true }; console.warn('letters', e?.message || e); return other; }
}
/** What a piece is called until its name is known. */
export const UNNAMED = 'بلا اسم بعد';
void bestLines; void tidy;

/** The pictures of a piece in the order of its music, each with the places of its notes; a picture without a staff, like the cover of a book, comes last. */
export function leavesOf(pages: Page[] | null | undefined, maps: PageMap[]): { page: Page; m: PageMap | null }[] { if (!pages?.length) return []; const at = maps.map((m, i) => Math.min(m.page ?? i, pages.length - 1)); return [...maps.map((m, i) => ({ page: pages[at[i]], m: m as PageMap | null })), ...pages.flatMap((page, i) => (at.includes(i) ? [] : [{ page, m: null }]))]; }
/** Pictures that were chosen in another order than the music has are put in its order, and stay so. */
async function putInOrder(sid: string, r: PageReading): Promise<PageReading> {
  const s = sources.value.find((x) => x.id === sid), n = s?.pages.length || 0, held = r.maps.map((m) => m.page ?? 0); if (n < 2 || held.every((p, i) => !i || p > held[i - 1])) return r;
  const order: number[] = []; let next = 0; for (let i = 0; i < n; i++) order.push(held.includes(i) ? held[next++] : i); /* one without a staff keeps its place */ const to = (p: number) => order.indexOf(p), first = await blobOf(s!.pages[order[0]]), g = await bitmap(first), [w, h] = dims(g); (g as any).close?.(); await patchSource(sid, { pages: order.map((i) => s!.pages[i]), w, h, thumb: await thumbOf(first) });
  return { ...r, maps: r.maps.map((m) => ({ ...m, page: to(m.page ?? 0) })), doubts: r.doubts.map((d) => (d.at ? { ...d, at: [to(d.at[0]), d.at[1], d.at[2]] as [number, number, number] } : d)), ...(r.texts ? { texts: r.texts.map((t) => ({ ...t, page: to(t.page) })) } : {}) };
}
/** The words that change the tempo on the way, as they are written into a piece. */
const PACE: Record<PaceWord, string> = { slow: 'rit.', fast: 'accel.', back: 'a tempo', first: 'Tempo I', more: 'più mosso', less: 'meno mosso', double: 'doppio movimento', half: 'rit.' };
/** Words over the lines: their letters are read, and those that say something about the tempo go into their bars. The others (a name, a chord, a finger) are left alone. */
async function pacesIn(P: Blob[], T: NonNullable<PageReading['texts']>, text: string, stop: () => void): Promise<{ text: string; add: string[] }> {
  const q = parse(text).piece, add: string[] = []; for (const page of new Set(T.map((t) => t.page))) { if (!P[page]) continue; const B = T.filter((t) => t.page === page).slice(0, 18), g = await grayOf(P[page], 2200), W = await within(readWords(g, B.map(({ box: b }) => [b[0] * g.w, b[1] * g.h, b[2] * g.w, b[3] * g.h]), (w) => !!paceSeen(w), stop), 45000, 'letters');
    W.forEach((w, i) => { const k = paceSeen(w), m = q.measures[B[i].mi]; if (!k || !m || m.annot.some((a) => paceSeen(a) === k)) return; const s = (/\bpoco\b/i.test(w) ? 'poco ' : /\bmolto\b/i.test(w) ? 'molto ' : '') + PACE[k]; m.annot.push(s); add.push(s); }); } return { text: add.length ? toText(q) : text, add };
}
/** Which bars stand on which page, from the page marks Claude writes. */
export function pageBars(text: string, pages: number): [number, number][] { const all = parse(text).piece.measures.length; if (pages < 2) return [[0, all - 1]]; const cut: number[] = [0]; for (let k = 2; k <= pages; k++) { const i = text.search(new RegExp('^\\s*//\\s*page\\s*' + k + '\\b', 'im')); if (i < 0) return []; cut.push(parse(text.slice(0, i)).piece.measures.length); } return cut.map((c, i) => [c, (cut[i + 1] ?? all) - 1] as [number, number]).filter(([a, b]) => b >= a); }
/** Finds every note of the reading in the picture itself: the proof that the reading and the sheet agree. */
export async function mapPages(pages: Blob[], text: string): Promise<PageMap[]> { const R = pageBars(text, pages.length), out: PageMap[] = []; for (let i = 0; i < R.length; i++) { try { const g = await grayOf(pages[i]), map = await work<SheetMap>('sheet', { ...g, text, from: R[i][0], to: R[i][1] }); out.push({ from: R[i][0], to: R[i][1], map: { ...map, notes: map.notes.map((n) => ({ ...n, x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10 })) } }); } catch { /* this page stays without marks */ } } return out; }
export interface Checked { bars: number; bad: number[]; printed: number; found: number; ratio: number; problems: string[] }
/** Bars that the sheet writes with a repeat sign: no head of their own, same notes as one or two bars before. */
function repeats(p: ReturnType<typeof parse>['piece'], maps: PageMap[]): Set<number> { const seen = new Map<number, boolean>(), txt = (i: number) => (p.measures[i]?.notes || []).map((n) => [n.kind, n.step, n.acc, n.oct, n.ticks].join()).join('|'), out = new Set<number>(); maps.forEach((m) => m.map.notes.forEach((n) => seen.set(n.mi, (seen.get(n.mi) || false) || n.sure))); seen.forEach((s, mi) => { if (!s && [1, 2, 4].some((d) => mi - d >= 0 && txt(mi) === txt(mi - d))) out.add(mi); }); return out; }
export function check(text: string, maps: PageMap[]): Checked {
  const p = parse(text).piece, bad = p.measures.map((m, i) => (m.warn ? i : -1)).filter((i) => i >= 0), rep = repeats(p, maps), n = p.measures.reduce((a, m, i) => a + (rep.has(i) ? 0 : m.notes.filter((x) => x.kind === 'n').length), 0), found = maps.reduce((a, m) => a + m.map.notes.filter((x) => x.sure).length, 0), problems = bad.slice(0, 14).map((i) => 'measure ' + (i + 1) + ' is too ' + p.measures[i].warn + ' for ' + p.measures[i].meter.join('/'));
  const lost = [...new Set(maps.flatMap((m) => m.map.notes.filter((x) => !x.sure && !rep.has(x.mi)).map((x) => x.mi + 1)))]; if (maps.length && n && found / n < 0.9 && lost.length) problems.push('the notes written for measures ' + lost.slice(0, 16).join(', ') + ' were not found at that height in the picture'); return { bars: p.measures.length, bad, printed: n, found, ratio: n ? found / n : 0, problems };
}

/** The pages of a stored source, opened. */
export const pagesOf = (s: { pages: any[] }): Promise<Blob[]> => Promise.all(s.pages.map(blobOf));
const sig = (f: File[]) => f.map((x) => [x.name, x.size, x.lastModified].join('|')).join('+');
export const SHEETS = 'image/*,application/pdf,.pdf', NOTES = '.musicxml,.xml,.mxl,.mid,.midi,.abc,.txt,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml,audio/midi,audio/x-midi,text/plain,application/octet-stream';
/** Takes the chosen files. Pictures chosen together are the pages of one piece. Resolves to where to go next. */
export async function take(files: File[], choose: (parts: { id: string; name: string; notes: number }[]) => Promise<string | null>): Promise<{ sid?: string; pid?: string }> {
  const kinds: FileKind[] = await Promise.all(files.map(async (f) => kindOf(f.name, f.type, new Uint8Array(await f.slice(0, 64).arrayBuffer())))), pics = files.filter((_, i) => kinds[i] === 'image' || kinds[i] === 'pdf'); if (kinds.every((k) => k === 'unknown' || k === 'video' || k === 'audio')) throw new Error('هذا الملف ليس نوتة. المقبول: صورة، PDF، MusicXML، MIDI، ABC.');
  if (pics.length) { const S = sig(pics), old = sources.value.find((s) => s.sig === S); if (old) { if (old.pid && pieceById(old.pid)) return { pid: old.pid, sid: old.id }; if (old.pages.length) { read(old.id); return { sid: old.id }; } await removeSource(old.id); /* it was never opened: this one takes its place */ } const id = newId('i'), rec: SourceRec = { id, sig: S, name: pics[0].name || 'صورة نوتة', size: pics.reduce((a, f) => a + f.size, 0), type: pics[0].type, kind: pics[0].type === 'application/pdf' || /\.pdf$/i.test(pics[0].name) ? 'pdf' : 'image', pages: [], thumb: '', w: 0, h: 0, pid: null, status: 'pending', err: '', ts: Date.now() }; say(id, { stage: 'تجهيز الصفحات', p: 0.04, err: '' }); await saveSource(rec); given.set(id, pics); prepare(id, pics).catch((e) => fail(id, e)); return { sid: id }; }
  const f = files[kinds.findIndex((k) => k !== 'unknown')], bytes = new Uint8Array(await f.arrayBuffer()); let o = openScore(bytes, f.name, f.type); if (o.info.parts.length > 1) { const p = await choose(o.info.parts); if (p == null) return {}; if (p !== o.info.part) o = openScore(bytes, f.name, f.type, p); } if (!o.piece.measures.some((m) => m.notes.some((n) => n.kind === 'n'))) throw new Error('لا توجد نوتات في هذا الملف.'); const S = sig([f]), had = sources.value.find((x) => x.sig === S); if (had?.pid && pieceById(had.pid)) return { pid: had.pid, sid: had.id };
  const inFile = o.piece.title && !nameless(o.piece.title) ? o.piece.title : '', own = fromFile(f.name), called: Called = { from: inFile ? 'notes' : own ? 'file' : 'none', title: inFile || own, p: inFile ? 1 : own ? 0.6 : 0, ...(o.piece.composer ? { composer: o.piece.composer, cp: 1 } : {}) };
  const src: SourceRec = { id: newId('i'), sig: S, name: f.name || 'ملف نوتة', size: f.size, type: f.type || 'application/octet-stream', kind: 'notes', pages: [], orig: f, thumb: '', w: 0, h: 0, pid: null, status: 'read', err: '', ts: Date.now() }; await saveSource(src); const p = await addPiece(called.title || UNNAMED, named(o.text, called.title || UNNAMED), { kind: o.info.kind, src: src.id, called }); return { pid: p.id };
}
/** Notes in an answer. Ordinary sentences hold letters that look like notes, so an answer counts only when it is written as notation: bars, durations, and few words the parser cannot read. */
const notesIn = (t: string) => { const { piece, errors } = parse(t), n = piece.measures.reduce((a, m) => a + m.notes.filter((x) => x.kind === 'n').length, 0); return /\|/.test(t) && /[A-G][b#k+n]?\d?:\d/.test(t) && errors.length <= Math.max(2, n * 0.2) ? n : 0; };
const fail = async (sid: string, e: any) => { if (e?.name === 'AbortError') { await patchSource(sid, { status: 'pending', err: '' }); done(sid); return; } const m = told(e, 'لم يفتح الهاتف هذه الصورة الآن. أعد المحاولة، أو أغلق ميزان وافتحه من جديد.'); await patchSource(sid, { status: 'error', err: m }); say(sid, { err: m, stage: '' }); };
/** What was given and could not be opened yet, until the app is closed: it can be tried again without choosing it once more. */
const given = new Map<string, File[]>();
async function prepare(sid: string, files: File[]) { const pages: { blob: Blob; w: number; h: number }[] = []; let lines: SourceRec['lines']; for (let i = 0; i < files.length && pages.length < 6; i++) { const f = files[i]; if (/pdf/i.test(f.type) || /\.pdf$/i.test(f.name)) { const r = await pdfPages(f, (a, n) => say(sid, { stage: 'فتح الصفحة ' + a + ' من ' + n, p: 0.05 + 0.1 * (a / n) }), 6 - pages.length); if (!pages.length && r.lines.length) lines = r.lines; pages.push(...r.pages); } else pages.push(await pageOf(f)); } const pdf = files.length === 1 && (/pdf/i.test(files[0].type) || /\.pdf$/i.test(files[0].name)) && files[0].size < 40e6 ? files[0] : null; await patchSource(sid, { pages: pages.map((p) => p.blob), orig: pdf, ...(lines ? { lines } : {}), w: pages[0].w, h: pages[0].h, thumb: await thumbOf(pages[0].blob) }); given.delete(sid); await read(sid); }
let netFile: Promise<Uint8Array> | null = null;
/** What the phone needs to read a picture: a file of 270 KB that is kept with the app. */
const net = () => (netFile ??= within(fetch(new URL('reader/net.wasm', document.baseURI)), 40000, 'net').then(async (r) => { if (!r.ok) throw new Error('net'); return new Uint8Array(await r.arrayBuffer()); }).catch(() => { netFile = null; throw new Error('تعذّر فتح قارئ الصور. افتح ميزان مرة واحدة مع اتصال بالإنترنت ثم أعد المحاولة.'); }));
/** Reads the pages on the phone itself. Null when there is no printed staff in them. */
export async function phoneRead(pages: Blob[], title: string, onP: (p: number) => void = () => {}, stop?: AbortSignal): Promise<PageReading | null> { const n = await net(), g: { gray: Uint8Array; w: number; h: number }[] = []; for (const b of pages) g.push(await grayOf(b, 2200)); return work<PageReading | null>('read', { net: n, pages: g, title }, (_l, p) => onP(p), stop); }
/** Signs of the key where a reading and the phone's own look at the picture differ, and the phone is sure. */
export function keyDiff(text: string, r: PageReading | null): Record<string, any> { const k = parse(text).piece.key, out: Record<string, any> = {}; if (!r || Object.keys(k).length > Object.keys(r.key).length + 1) return out; for (const [l, a] of Object.entries(r.key)) if ((k[l] ?? 0) !== a && r.keyP[l] > 0.72 && (k[l] !== undefined || r.keyP[l] > 0.85)) out[l] = a; return out; }
export const keyWords = (d: Record<string, any>) => Object.entries(d).map(([l, a]) => 'علامة ' + (AR_STEP as any)[l] + ' في الصورة ' + AR_ACC[String(a)]).join('، ');
void ACC_OUT;

/** Reading of a picture, on the phone alone. Nothing is sent anywhere unless the player asks for Claude by name. */
export async function read(sid: string, how: 'phone' | 'claude' = 'phone'): Promise<void> {
  const s = sources.value.find((x) => x.id === sid); if (!s) return; if (!s.pages.length) { const f = given.get(sid); if (f) { say(sid, { stage: 'تجهيز الصفحات', p: 0.04, err: '' }); await prepare(sid, f).catch((e) => fail(sid, e)); } else await patchSource(sid, { status: 'error', err: 'لم تُفتح هذه الصورة قبل أن يُغلق ميزان. احذفها وأضفها من جديد.' }); return; } const stop = new AbortController(); say(sid, { stage: 'يقرأ ميزان النوتة على الهاتف', p: 0.16, err: '', bars: 0, stop }); await patchSource(sid, { status: 'reading', err: '' }); const name = s.name.replace(/\.[^.]+$/, ''), still = mine(), stopped = () => { still(); if (stop.signal.aborted) throw new DOMException('stopped', 'AbortError'); };
  try {
    let own: PageReading | null = null, text = '', due = false, maps: PageMap[] = [], doubts: PieceRec['doubts'] = [], c: Checked | null = null; let P = await pagesOf(s); try { own = await phoneRead(P, 'مقطوعة', (p) => say(sid, { p: 0.18 + 0.4 * p }), stop.signal); } catch (e: any) { if (e?.name === 'AbortError' || how !== 'claude' || !images.value) throw e; } stopped();
    if (own) { own = await putInOrder(sid, own); P = await pagesOf(sources.value.find((x) => x.id === sid) || s); text = own.text; maps = own.maps; doubts = own.doubts; c = check(text, maps); } else if (how !== 'claude' || !images.value) throw new Error('لم أجد مدرجاً موسيقياً مطبوعاً في هذه الصورة. صوّر الصفحة كاملة ومستقيمة وبإضاءة جيدة.');
    if (how === 'claude' && images.value) {
      const first = own && how !== 'claude' ? { first: text, problems: [...doubts!.map((d) => 'measure ' + (d.bar + 1) + ' was unclear to the program'), ...c!.problems].slice(0, 20) } : {}; say(sid, { stage: own && how !== 'claude' ? 'يراجع Claude المازورات غير الواضحة' : 'يقرأ Claude النوتة', p: 0.6, bars: 0 }); const onText = (t: string) => { const bars = (t.match(/\|/g) || []).length; say(sid, { bars: Math.max(0, bars - 1), p: Math.min(0.92, 0.6 + bars * 0.012) }); };
      try {
        let r = await readSheet(P, { ...first, onText, signal: stop.signal }); if (/not-a-score/i.test(r.text) && !own) throw new Error('لم أجد نوتة في هذه الصورة. صوّر الصفحة كاملة ومستقيمة وبإضاءة جيدة.'); if (!notesIn(r.text)) { if (!own) throw new Error('لم تصل قراءة صالحة لهذه الصفحة. أعد المحاولة، أو صوّرها كاملة ومستقيمة وبإضاءة جيدة.'); } else {
          say(sid, { stage: 'مطابقة القراءة مع الصورة', p: 0.93 }); let m2 = await mapPages(P, r.text), c2 = check(r.text, m2);
          if (!own && c2.problems.length) { try { const again = await readSheet(P, { first: r.text, problems: c2.problems, onText, signal: stop.signal }), m3 = await mapPages(P, again.text), c3 = check(again.text, m3); if (notesIn(again.text) && (c3.bad.length < c2.bad.length || (c3.bad.length === c2.bad.length && c3.ratio >= c2.ratio))) { r = again; m2 = m3; c2 = c3; } } catch (e: any) { if (e?.name === 'AbortError') throw e; /* the first reading stands */ } }
          if (how === 'claude' || !own || (c2.bad.length <= c!.bad.length && c2.ratio >= 0.85)) { const d = keyDiff(r.text, own); text = Object.keys(d).length ? rekey(r.text, d) : r.text; maps = m2.some((x) => x.map.ok) || !own ? m2 : maps; doubts = []; } }
      } catch (e: any) { if (e?.name === 'AbortError' || !own) throw e; /* the phone's reading stands */ }
    }
    if (own?.texts && text === own.text) { say(sid, { stage: 'يقرأ الكلمات فوق السطور', p: 0.93 }); try { text = (await pacesIn(P, own.texts, text, stopped)).text; } catch (e: any) { if (e?.name === 'AbortError') throw e; if (e instanceof Later) due = true; else console.warn('letters', e?.message || e); /* the notes are read; only these words are missing */ } }
    stopped(); const p = parse(text).piece, told0 = p.title && !nameless(p.title) ? p.title : '', old = s.pid && pieceById(s.pid), o = { map: maps, doubts, keySeen: READER, keyHint: null, fresh: null, noTempo: !!own && !own.tempo && /^tempo:\s*80\s*$/m.test(text) }; if (old) { await savePiece({ ...old, text: named(text, old.title), ...o, ...(due ? { letters: true } : {}) }); await patchSource(sid, { status: 'read', err: '' }); } else { say(sid, { stage: 'يقرأ اسم المقطوعة', p: 0.95 }); let called = await nameOf(sources.value.find((x) => x.id === sid) || s, P, maps, stopped); if (told0 && called.from !== 'sheet' && called.from !== 'pdf') called = { from: 'sheet', title: told0, p: 0.8, ...(p.composer ? { composer: p.composer, cp: 0.8 } : {}) }; stopped(); const title = called.title || UNNAMED; await addPiece(title, madeBy(named(text, title), called.composer && (called.cp ?? 0) >= 0.7 ? called.composer : ''), { src: sid, kind: s.kind, called, ...o, ...(due || called.later ? { letters: true } : {}) }); } done(sid);
  } catch (e) { await fail(sid, e); }
}
/** The marks of an edited piece. The places that the reading gave have moved along with every edit and stay as they are; a note that has none yet is looked for in the picture. When the text was written anew, all of them are. */
export async function remap(p: PieceRec, anew = false): Promise<PieceRec> {
  const s = sources.value.find((x) => x.id === p.src), was: PageMap[] = Array.isArray(p.map) ? p.map : []; if (!s?.pages.length) return p; let map: PageMap[];
  if (anew || !was.length) map = await mapPages(await pagesOf(s), p.text);
  else { const M = parse(p.text).piece.measures; map = []; for (const [i, m] of was.entries()) {
      const has = new Set(m.map.notes.map((n) => n.mi + ':' + n.ni)), lack = new Set<string>(); for (let mi = m.from; mi <= m.to; mi++) M[mi]?.notes.forEach((n, ni) => { if (n.kind === 'n' && !has.has(mi + ':' + ni)) lack.add(mi + ':' + ni); }); if (!lack.size) { map.push(m); continue; }
      const f = await work<SheetMap>('sheet', { ...(await grayOf((await pagesOf(s))[m.page ?? i])), text: p.text, from: m.from, to: m.to }), S = m.map.systems, k = m.map.w / f.w, near = (y: number) => S.map((_, q) => q).reduce((a, b) => (Math.abs((S[a].top + S[a].bottom) / 2 - y) <= Math.abs((S[b].top + S[b].bottom) / 2 - y) ? a : b), 0);
      const add = S.length ? f.notes.filter((n) => n.sure && lack.has(n.mi + ':' + n.ni)).map((n) => ({ ...n, x: Math.round(n.x * k * 10) / 10, y: Math.round(n.y * k * 10) / 10, sys: near(n.y * k) })) : []; map.push(add.length ? { ...m, map: { ...m.map, notes: [...m.map.notes, ...add].sort((a, b) => a.mi - b.mi || a.ni - b.ni) } } : m); } }
  const now = pieceById(p.id); if (!now || now.text !== p.text) return now || p; // edited again meanwhile, or gone: these marks are not for that text
  if (was.length === map.length && map.every((m, i) => m === was[i])) return now; const q = { ...now, map }; await savePiece(q); return q;
}
/** Pieces kept by version 2, or restored from a copy, get their marks on the sheet once. */
export async function fillMaps() { for (const p of pieces.value.slice()) { const c = pieces.value.find((x) => x.id === p.id), s = c && sources.value.find((x) => x.id === c.src); if (c && c.map === undefined && s?.pages.length) { try { await remap(c); } catch { await savePiece({ ...c, map: [] }); } await new Promise((r) => setTimeout(r, 200)); } } }
/** The reader of this version. A picture read by an older one, or by Claude, is looked at once more: a half-flat is easily taken for a flat, and then every such note is judged wrong; and older readers left out triplets and most signs.
    It goes up with every change of what the reader finds. A sheet that the version before misread would otherwise stay wrong on the phone for good; test/look.test.ts holds this number to the reader. */
const READER = 8;
/** What the old doubts come to after another look. Where both readings write the same notes, the newer reader knows better what is sure; it raises none in a bar that the player has already looked at. */
function eased(was: Unsure[], a: Piece, b: Piece, now: Unsure[]): Unsure[] {
  if (a.measures.length !== b.measures.length) return was; const of = (p: Piece, i: number) => p.measures[i]?.notes.map((n) => [n.kind, n.step, n.oct, n.acc ?? 0, n.ticks].join()).join(' '), same = (i: number) => of(a, i) === of(b, i), open = new Set(was.map((d) => d.bar)); return [...was.filter((d) => !same(d.bar)), ...now.filter((d) => open.has(d.bar) && same(d.bar))].sort((x, y) => x.bar - y.bar);
}
/** What the text in use says about the whole piece stays: a new reading knows only what stands on the staves. */
const carry = (was: string, now: string) => ['tempo', 'maqam', 'composer'].reduce((t, k) => { const r = new RegExp('^' + k + ':.*$', 'im'), o = was.match(r)?.[0]; return !o ? t : r.test(t) ? t.replace(r, () => o) : t.replace(/^title:.*$/im, (x) => x + '\n' + o); }, now);
/** Words over the lines go into a piece that is in use already, while its bars are still the ones that were read. The player is told which, and can take them back. older: its reader knew no change of tempo inside a sheet, so the numbers go in as well. */
async function addWords(id: string, P: Blob[], r: PageReading, older = false) {
  const c = pieceById(id), q = c && parse(c.text).piece, seen = parse(r.text).piece; if (!c || !q || q.measures.length !== seen.measures.length) return; const marks: string[] = [];
  if (older) seen.measures.forEach((m, i) => { if (i && m.bpm && !q.measures[i].bpm) { q.measures[i].bpm = m.bpm; marks.push(String(m.bpm)); } }); const own = marks.length ? toText(q) : c.text, put = async (text: string, add: string[]) => { const n = pieceById(id); if (n && add.length && n.text === c.text) await savePiece({ ...n, text, order: { was: n.order?.was ?? n.text, add: [...(n.order?.add || []), ...add] } }); };
  try { const w = await pacesIn(P, r.texts || [], own, () => {}); await put(w.text, [...marks, ...w.add]); }
  catch (e) { await put(own, marks); const n = pieceById(id); if (e instanceof Later && n) await savePiece({ ...n, letters: true }); }
}
let late = false;
/** Sheets that came in without a connection, before the letters were ever read on this device. Once there is one, the name over the first staff is read and so are the words over the lines. What the player has written in the meantime stays. Hands over each piece whose name was found. */
export async function lateLetters(said: (p: PieceRec) => void = () => {}) {
  if (late) return; late = true;
  try {
    for (const { id } of pieces.value.filter((x) => x.letters)) {
      const c = pieceById(id), s = c && sources.value.find((x) => x.id === c.src); if (!c) continue; if (!s?.pages.length) { await savePiece({ ...c, letters: false }); continue; } if (!(await lettersHere())) return;
      const P = await pagesOf(s), r = await phoneRead(P, c.title), waits = () => { const n = pieceById(id); return n?.called?.later && !n.called.ok ? n : null; }; if (r) await addWords(id, P, r);
      const q = r && waits() ? await nameOf(s, P, r.maps) : null; if (q?.later) return; const z = pieceById(id), found = !!q?.title && (q.from === 'sheet' || q.from === 'pdf') && !!waits(); if (!z) continue;
      const own = found && (z.title === UNNAMED || z.title === z.called!.title) ? { title: q!.title, text: madeBy(named(z.text, q!.title), q!.composer && (q!.cp ?? 0) >= 0.7 ? q!.composer : '') } : {};
      await savePiece({ ...z, letters: false, ...own, ...(z.called ? { called: found ? q! : { ...z.called, later: false } } : {}) }); if (found) said(pieceById(id)!);
    }
  } catch (e: any) { console.warn('letters', e?.message || e); /* at the next connection */ } finally { late = false; }
}
/** Looks once more at every picture that an older reader has read. What comes out better is kept beside the reading in use and offered; said gets those pieces when all are done. */
export async function lookAgain(said: (p: PieceRec[]) => void = () => {}) {
  const better: string[] = []; for (const p of pieces.value.slice()) {
    const find = () => pieces.value.find((x) => x.id === p.id), c = find(), s = c && sources.value.find((x) => x.id === c.src); if (!c || (c.keySeen || 0) >= READER || !s?.pages.length) continue;
    try {
      const k = c.keySeen || 0; await savePiece({ ...c, keySeen: k < READER - 0.5 ? READER - 0.5 : k < READER - 0.25 ? READER - 0.25 : READER }); // before the work: an app that is closed in the middle of it looks again at the next start, but not at every start when it is the work that closes it: the third time is the last
      const r = await phoneRead(await pagesOf(s), c.title), now = find(); if (!now) continue; const d = keyDiff(now.text, r), key = Object.keys(d).length > 0, text = r ? carry(now.text, named(r.text, now.title)) : '', bad = (t: string) => parse(t).piece.measures.filter((m) => m.warn).length, mine = parse(now.text).piece, added = r ? addSigns(mine, parse(text).piece) : null, hairs = r ? addHairs(mine, parse(text).piece) : 0, base = added || hairs ? toText(mine) : now.text;
      const diff = r && bad(text) <= bad(now.text) ? newer(parse(key ? rekey(base, d) : base).piece, parse(text).piece) : null, twice = !!r?.twice && !!diff?.gone, worth = diff && (diff.bars.length > 0 || diff.more.length > 0 || twice);
      const P = parse(base).piece, Q = r && parse(text).piece, whole = Q && P.measures.length === Q.measures.length && !newer(P, Q)?.bars.length; // the same notes: their places on the picture are taken from the newer look
      // older readers did not read the tempo and wrote 80: the printed one takes its place
      const said = r && /^tempo:\s*80\s*$/m.test(now.text) ? r.text.match(/^tempo:.*$/m)?.[0] : undefined, spoken = said && !/^tempo:\s*80\s*$/.test(said) ? base.replace(/^tempo:.*$/m, said) : base;
      await savePiece({ ...now, text: spoken, keySeen: READER, keyHint: key ? d : now.keyHint || null, ...(r ? { noTempo: !r.tempo && /^tempo:\s*80\s*$/m.test(now.text) } : {}), ...(whole ? { map: r!.maps } : {}), ...(Q ? { doubts: [...(/^tempo:\s*80\s*$/m.test(now.text) ? r!.doubts.filter((d) => d.kind === 'tempo') : []), ...eased((now.doubts || []).filter((d) => d.kind !== 'tempo'), P, Q, r!.doubts.filter((d) => d.kind !== 'tempo')), ...(P.measures.length === Q.measures.length ? r!.doubts.filter((d) => d.kind === 'word' && !(now.doubts || []).some((x) => x.bar === d.bar)) : [])].sort((x, y) => x.bar - y.bar) } : {}), ...(added ? { order: { was: now.text, add: added } } : {}), fresh: worth ? { text, map: r!.maps, doubts: r!.doubts, diff, ...(twice ? { twice } : {}) } : null }); if (worth) better.push(p.id);
      if (r && whole) await addWords(p.id, await pagesOf(s), r, true);
      // a piece that was given no name of its own: what stands over its first staff is offered, and put in use only when the player says so
      const z = find(); if (z && !z.called && (nameless(z.title) || /^مقطوعة(?:\s+[\d٠-٩]+)?$/.test(z.title.trim())) && r) { const q = await nameOf(s, await pagesOf(s), r.maps), n = find(); if (n && q.title && (q.from === 'sheet' || q.from === 'pdf')) await savePiece({ ...n, called: q }); else if (n && q.later) await savePiece({ ...n, letters: true, called: { from: 'none', title: '', p: 0, later: true } }); }
    } catch { break; } await new Promise((q) => setTimeout(q, 400));
  }
  const L = better.map((id) => pieceById(id)).filter((x): x is PieceRec => !!x?.fresh); if (L.length) said(L);
}
/** The offered reading takes the place of the one in use. */
export const useFresh = (p: PieceRec) => savePiece({ ...p, text: carry(p.text, named(p.fresh!.text, p.title)), map: p.fresh!.map, doubts: p.fresh!.doubts, fresh: null, keyHint: null });
export const stopReading = (sid: string) => { reading.value[sid]?.stop?.abort(); done(sid); };
export { scoreOf };
