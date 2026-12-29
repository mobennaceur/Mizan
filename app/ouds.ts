/* The examination of an oud: its record, its pictures, what is measured in them, and the sound test. Nothing leaves the device. */
import { type OudRec, type PicSide, courses, oudById, saveOud, settings } from './store.ts';
import { newId } from './data/db.ts';
import { pageOf } from './intake.ts';
import { work } from './work.ts';
import { decodeFile } from './audio/decode.ts';
import { placeOf } from '../engine/errors.ts';
import { type Report, examine } from '../engine/luthier.ts';
import type { Grain, Marks, Pt, Shape } from '../engine/outline.ts';
import { type Rung, heardOf, isTest } from '../engine/ring.ts';
import { nearest } from '../engine/verdict.ts';

export const newOud = async (): Promise<OudRec> => { const o: OudRec = { id: newId('o'), ts: Date.now(), v: 1, name: 'عود ' + new Date().toLocaleDateString('ar-TN-u-nu-latn', { day: 'numeric', month: 'long' }), pics: [] }; await saveOud(o); return o; };
const urlOf = (b: Blob) => new Promise<string>((ok, bad) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => bad(new Error('لم تُقرأ الصورة.')); f.readAsDataURL(b); });
/** Takes a picture in, turned as it was taken. The front one is kept larger: it is measured. */
export async function addPic(id: string, k: PicSide, f: Blob): Promise<void> {
  let p: { blob: Blob; w: number; h: number }; try { p = await pageOf(f, k === 'front' ? 2200 : 1500); } catch { throw new Error('لم يفتح الهاتف هذه الصورة. جرّب صورة JPEG أو PNG.'); } const src = await urlOf(p.blob), o = oudById(id); if (!o) return; const n: OudRec = { ...o, pics: [...o.pics.filter((x) => x.k !== k), { k, src, w: p.w, h: p.h }] }; if (k === 'front') Object.assign(n, { marks: null, shape: null, grain: null, agreed: undefined, why: undefined }); await saveOud(n);
}
export const dropPic = async (id: string, k: PicSide) => { const o = oudById(id); if (o) await saveOud({ ...o, pics: o.pics.filter((x) => x.k !== k), ...(k === 'front' ? { marks: null, shape: null, grain: null, agreed: undefined, why: undefined } : {}) }); };
/** Where the points stand before the player has moved them: an oud that fills its picture, neck up, or neck to one side. */
export function firstMarks(w: number, h: number, turn: 0 | 1 | 2 = h >= w ? 0 : 1): Marks { const at = (along: number, off: number): Pt => { const L = (turn ? w : h) * 0.86, m = (turn ? w : h) * 0.08, a = m + along * L, x = off * L; return turn === 0 ? [w / 2 + x, a] : turn === 1 ? [w - a, h / 2 + x] : [a, h / 2 - x]; }; const s = (p: Pt): Pt => [p[0] / w, p[1] / h]; return { nut: s(at(0.17, 0)), joint: s(at(0.4, 0)), tail: s(at(1, 0)), hole: s(at(0.6, 0)), bl: s(at(0.86, -0.09)), br: s(at(0.86, 0.09)) }; }
const scaled = (m: Marks, w: number, h: number): Marks => { const q = (p?: Pt) => (p ? ([p[0] * w, p[1] * h] as Pt) : undefined); return { nut: q(m.nut), joint: q(m.joint)!, tail: q(m.tail)!, bl: q(m.bl), br: q(m.br), hole: q(m.hole) }; };
async function dots(src: string, w: number, h: number): Promise<{ w: number; h: number; d: Uint8ClampedArray }> { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; c.width = c.height = 0; return { w, h, d }; }
/** Measures the front picture. What was found is shown on it, and counts only once the player agrees. */
export async function measure(id: string, marks: Marks): Promise<void> {
  const o = oudById(id), p = o?.pics.find((x) => x.k === 'front'); if (!o || !p) return; const M = scaled(marks, p.w, p.h), L = Math.hypot(M.tail[0] - M.joint[0], M.tail[1] - M.joint[1]); if (L < 160) throw new Error('المسافة بين ملتقى الزند وأسفل الوجه صغيرة جداً في الصورة. قرّب العود حتى يملأ الصورة، أو صحّح مكان النقاط.');
  const r = await work<{ shape: Shape; grain: Grain | null }>('face', { pic: await dots(p.src, p.w, p.h), marks: M }), n = oudById(id); if (!n) return; const s = r.shape, stand = ' إن كانت النقاط في مكانها، فالصورة مأخوذة من جانب: قف أمام العود تماماً، وعلى بعد مترين.', why = s.clear < 0.8 ? 'لم تظهر حافة الوجه بوضوح أمام ما خلفها. راجع النقاط، أو صوّره أمام خلفية من لون واحد يختلف عن لونه.' : s.bridge != null && Math.abs(s.bridge) > 4 ? 'الخط بين نقطتي الفرس مائل ' + Math.abs(s.bridge).toFixed(1) + '° عن محور الوجه. راجع النقطتين.' + stand : s.oblique ? (Math.max(Math.abs(s.mid[0]), Math.abs(s.mid[1])) > 0.035 ? 'الخط بين نقطتيك لا يمر في منتصف الوجه: يبعد عنه ' + (100 * Math.max(Math.abs(s.mid[0]), Math.abs(s.mid[1]))).toFixed(1) + '% من طوله.' : 'عرض الوجه ' + Math.round(100 * s.width) + '% من طوله، وهذا خارج شكل العود.') + ' راجع نقطة ملتقى الزند ونقطة أسفل الوجه.' + stand : undefined;
  await saveOud({ ...n, marks, shape: s, grain: r.grain ? { angle: r.grain.angle, even: r.grain.even, perCm: null, step: r.grain.step } as any : null, agreed: undefined, why });
}
/** The facts as the engine wants them: the picture counts only when the player has agreed to its line, and the grain is counted in centimetres once the length of the face is known. */
export const factsOf = (o: OudRec) => { const g = o.grain as any, L = o.m?.body; return { ...o, shape: o.shape && (o.shape.oblique || o.agreed) ? o.shape : null, grain: o.agreed && g ? { angle: g.angle, even: g.even, perCm: L && g.step ? Math.round(10 / (g.step * L)) / 10 : null } : null }; };
const made = new Map<string, { o: OudRec; r: Report }>();
export const reportOf = (o: OudRec): Report => { const c = made.get(o.id); if (c?.o === o) return c.r; const r = examine(factsOf(o)); made.set(o.id, { o, r }); return r; };
/** The sound test: a recording of every course, one note after the other, each left to ring. */
export async function soundTest(id: string, f: Blob, say: (p: number) => void): Promise<void> {
  const snd = await decodeFile(f, (_, p) => say(0.2 * p)); if (snd.seconds < 12) throw new Error('التسجيل قصير. اعزف كل الأوتار، واترك كل نغمة ترنّ ثانيتين.'); const R = await work<Rung[]>('ring', { pcm: snd.pcm, sr: snd.sr, a4: settings.value.a4 }, (_, p) => say(0.2 + 0.8 * p)), C = courses.value, a4 = settings.value.a4, low = [...C].sort((a, b) => a.freq - b.freq), called = (k: (typeof C)[number]) => (C.filter((x) => x.ar === k.ar).length < 2 ? k.ar : k.ar + (k === low[0] ? ' القرار' : k === low[low.length - 1] ? ' الجواب' : '')), H = heardOf(R, (c) => { const p = placeOf(c, C, a4), k = p && C.find((x) => x.i === p.course); return p && k ? { i: k.i, ar: called(k), open: p.open, low: k.freq < 95 } : null; }, (c) => nearest(c));
  if (!isTest(H)) { const k = H.courses.filter((c) => c.long).length; throw new Error('هذا ليس الاختبار المطلوب: ' + (H.n ? (H.n === 1 ? 'نغمة واحدة طويلة' : H.n === 2 ? 'نغمتان طويلتان' : H.n + (H.n < 11 ? ' نغمات طويلة' : ' نغمة طويلة')) + (k ? ' على ' + (k === 1 ? 'وتر واحد' : k === 2 ? 'وترين' : k + ' أوتار') : '') : 'لا نغمة طويلة فيه') + '. اعزف كل وتر وحده، واترك كل نغمة ترنّ ثانيتين قبل التي بعدها، بلا كتم.'); } const o = oudById(id); if (o) await saveOud({ ...o, heard: H });
}
