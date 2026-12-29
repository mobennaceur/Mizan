/* How the app reaches Claude: inside Claude through the viewer, elsewhere through the service that keeps the account. The app never holds an API key. */
import { signal } from '@preact/signals';
import { COACH, planAsk, recheckPrompt, sheetPrompt, wrapData } from '../../shared/prompts.ts';
import { link } from '../data/cloud.ts';
import { type Ask, ask, stream } from '../data/service.ts';
const service = (o: Ask): Ask => ({ wait: 240000, ...o, pass: { acct: link.value!.acct, token: link.value!.token }, url: link.value!.url });
export type Way = 'wait' | 'claude' | 'server' | 'none';
export const way = signal<Way>('wait'), images = signal(false);
export interface Msg { role: 'user' | 'assistant'; content: string }
/** claude.use(name), or null when the page does not run inside Claude or the capability is refused. */
const memo: Record<string, Promise<any> | undefined> = {};
export const inClaude = () => { try { return typeof (globalThis as any).claude?.use === 'function'; } catch { return false; } };
export const cap = (name: string): Promise<any> => (memo[name] ??= (async () => { try { return inClaude() ? (await (globalThis as any).claude.use(name)) || null : null; } catch { return null; } })().then((v) => { if (!v) delete memo[name]; return v; }));
let lim: any = null;
export async function probeAi() { const s = await cap('sample'); if (s) { try { lim = await s.limits?.(); } catch { lim = null; } images.value = !!lim?.images; way.value = 'claude'; return; } if (link.value?.ai) { images.value = true; way.value = 'server'; return; } images.value = false; way.value = 'none'; }
link.subscribe((l) => { if (way.value === 'wait' || way.value === 'claude') return; if (l?.ai) { images.value = true; way.value = 'server'; } else { images.value = false; way.value = 'none'; } });
export const AI_OFF = 'المدرب الذكي يحتاج إلى Claude، وله مفتاح يضعه صاحب الخدمة فيها ولا يمر بهاتفك. لم يوضع بعد. كل ما عداه يعمل من دونه.';
const SAY: Record<string, string> = { not_granted: 'لم تتم الموافقة على الاتصال بـ Claude. أعد المحاولة واختر الموافقة.', rate_limited: 'بلغت الحد المؤقت للطلبات. انتظر قليلاً ثم أعد المحاولة.', images_unavailable: 'قراءة الصور غير متاحة في هذه الجلسة.', image_rejected: 'رُفضت الصورة. جرّب صورة أوضح وأصغر.', upstream_error: 'لم يصل جواب من Claude الآن. أعد المحاولة بعد قليل.', budget: 'بلغت حد الأسئلة اليومي.', no_key: 'مفتاح Claude غير موضوع في الخدمة، أو لم يعد صالحاً.', offline: 'لا اتصال بالإنترنت الآن.' };
export class AiError extends Error { code: string; constructor(code: string, msg?: string) { super(SAY[code] || msg || 'تعذّر الحصول على جواب الآن.'); this.code = code; } }
const wrap = (e: any): never => { if (e?.name === 'AbortError') throw e; throw e instanceof AiError ? e : new AiError(e?.code || 'upstream_error', e?.message); };

/** One answer of the coach. data = the student's saved data as text; it is sent with every question. */
export async function coach(msgs: Msg[], data: string, o: { onText?: (t: string) => void; signal?: AbortSignal } = {}): Promise<string> {
  const list = msgs.slice(-14); while (list.length && list[0].role !== 'user') list.shift();
  if (way.value === 'claude') { const s = await cap('sample'); if (!s) throw new AiError('not_granted'); const first = COACH + '\n\n' + wrapData(data) + '\n\n', turns = list.map((m, i) => ({ role: m.role, content: i === 0 ? first + m.content : m.content })); try { const r = await s(turns, { modelTier: 'default', cache: false, signal: o.signal, onText: (t: any) => { const x = typeof t === 'string' ? t : t?.text; if (x && !/^Thinking/.test(x)) o.onText?.(x); } }); return String(r?.text || ''); } catch (e) { return wrap(e); } }
  if (way.value === 'server') { try { return await stream('ai/coach', service({ json: { messages: list, data }, signal: o.signal }), o.onText); } catch (e) { return wrap(e); } } throw new AiError('none', AI_OFF);
}
/** An answer that must be JSON (the daily programme). The caller checks every field. */
export async function planJson(min: number, data: string): Promise<any> {
  if (way.value === 'claude') { const s = await cap('sample'); if (!s) throw new AiError('not_granted'); try { return await s.json(COACH.split('\n\n')[0] + '\n\n' + wrapData(data) + '\n\n' + planAsk(min), { modelTier: 'default', cache: false }); } catch (e) { return wrap(e); } }
  if (way.value === 'server') { try { return (await ask('ai/plan', service({ json: { min, data } }))).value; } catch (e) { return wrap(e); } } throw new AiError('none', AI_OFF);
}
const tidy = (t: string) => { const L = t.replace(/\r/g, '').replace(/```[a-zA-Z]*\n?/g, '').split('\n'); let k = L.findIndex((l) => /^\s*(title|maqam|meter|key|tempo|form|composer|clef|transpose)\s*:/i.test(l) || /^\s*[|(\[]/.test(l) || /^\s*[A-Gr][bk#+n]?-?\d?\s*:\d/.test(l) || /not-a-score/.test(l)); if (k < 0) k = 0; return L.slice(k).join('\n').trim(); };
/** Reads the pictures of a score. With `first` it checks an earlier reading against the same pictures. */
export async function readSheet(pages: Blob[], o: { first?: string; problems?: string[]; onText?: (t: string) => void; signal?: AbortSignal } = {}): Promise<{ text: string; used: number }> {
  if (way.value === 'claude') { const s = await cap('sample'); if (!s || !images.value) throw new AiError('images_unavailable'); const list = pages.slice(0, Math.max(1, lim?.images?.maxCount || 1)), p = o.first ? recheckPrompt(list.length, o.first, o.problems || []) : sheetPrompt(list.length); try { const r = await s(p, { images: list, modelTier: 'complex', cache: false, signal: o.signal, onText: (t: any) => { const x = typeof t === 'string' ? t : t?.text; if (x && !/^Thinking/.test(x)) o.onText?.(tidy(x)); } }); return { text: tidy(String(r?.text || '')), used: list.length }; } catch (e) { return wrap(e); } }
  if (way.value === 'server') { const list = pages.slice(0, 6), f = new FormData(); list.forEach((b, i) => f.append('page' + i, b, 'p' + i + '.jpg')); if (o.first) { f.append('first', o.first); f.append('problems', JSON.stringify(o.problems || [])); } try { const r = await ask('ai/sheet', service({ body: f, signal: o.signal })); return { text: tidy(r.text), used: list.length }; } catch (e) { return wrap(e); } } throw new AiError('none', 'قراءة الصورة بـ Claude تحتاج إلى مفتاح في الخدمة. ميزان يقرأ الصور على الهاتف من دونه، ويقرأ ملفات MusicXML وMIDI وABC مباشرة.');
}
export const maxImageBytes = () => (way.value === 'claude' ? lim?.images?.maxInputBytes || 4500000 : 4500000);
