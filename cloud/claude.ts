/* The talk with the Messages API: a request, its repeats, and an answer that is read while it is being written. The library of the maker is more than ten times as large as the whole service, and the service has to be light enough to start at once. */
export interface Answer { content: { type: string; text?: string }[]; stop_reason: string | null; usage: { input_tokens: number; output_tokens: number } }
export interface Setup { key: string; base?: string; repeats?: number; limit?: number }
const failure = (status: number, message: string) => Object.assign(new Error(message), { status }), STATUS: Record<string, number> = { overloaded_error: 529, rate_limit_error: 429, authentication_error: 401, permission_error: 403, invalid_request_error: 400 };
const pause = (ms: number, signal: AbortSignal) => new Promise<void>((ok, bad) => { if (signal.aborted) return bad(signal.reason); const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); bad(signal.reason); }, { once: true }); });
export class Claude {
  private key: string; private at: string; private repeats: number; private limit: number;
  constructor(o: Setup) { this.key = o.key; this.at = (o.base || 'https://api.anthropic.com').replace(/\/+$/, '') + '/v1/messages'; this.repeats = o.repeats ?? 2; this.limit = o.limit ?? 240000; }
  private until(signal?: AbortSignal): AbortSignal { const t = AbortSignal.timeout(this.limit); return signal ? AbortSignal.any([signal, t]) : t; }
  /** Asked again when the other end is crowded or at fault or was not reached, never when it said no. */
  private async ask(body: object, signal: AbortSignal): Promise<Response> {
    for (let n = 0; ; n++) {
      let r: Response | null = null; try { r = await fetch(this.at, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': this.key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body), signal }); } catch (e) { if (signal.aborted || n >= this.repeats) throw e; }
      if (r?.ok) return r;
      if (r && (n >= this.repeats || !(r.status === 408 || r.status === 409 || r.status === 429 || r.status >= 500))) { let m = ''; try { m = String(((await r.json()) as any)?.error?.message || ''); } catch { /* no words with it */ } throw failure(r.status, m); }
      const s = Number(r?.headers.get('retry-after')); await r?.body?.cancel().catch(() => {}); await pause(s > 0 && s <= 30 ? s * 1000 : 500 * 2 ** n, signal);
    }
  }
  async create(body: object, signal?: AbortSignal): Promise<Answer> { return (await (await this.ask(body, this.until(signal))).json()) as Answer; }
  /** The words are handed on as they come. An answer that breaks off is a fault and not an answer. */
  async stream(body: object, words: (t: string) => void, signal?: AbortSignal): Promise<Answer> {
    const r = await this.ask({ ...body, stream: true }, this.until(signal)), a: Answer = { content: [], stop_reason: null, usage: { input_tokens: 0, output_tokens: 0 } }, rd = r.body!.getReader(), td = new TextDecoder(); let rest = '', whole = false;
    const take = (l: string) => {
      if (!l.startsWith('data:')) return; const e = JSON.parse(l.slice(5));
      if (e.type === 'message_start') Object.assign(a.usage, e.message?.usage); else if (e.type === 'content_block_start') a.content[e.index] = { ...e.content_block }; else if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') { const b = (a.content[e.index] ??= { type: 'text', text: '' }); b.text = (b.text || '') + e.delta.text; words(e.delta.text); }
      else if (e.type === 'message_delta') { Object.assign(a.usage, e.usage); a.stop_reason = e.delta?.stop_reason ?? a.stop_reason; } else if (e.type === 'message_stop') whole = true; else if (e.type === 'error') throw failure(STATUS[e.error?.type] || 502, String(e.error?.message || ''));
    };
    try { for (;;) { const { done, value } = await rd.read(); rest += done ? td.decode() : td.decode(value, { stream: true }); const L = rest.split(/\r?\n/); rest = done ? '' : L.pop()!; L.forEach(take); if (done) break; } } catch (e) { rd.cancel().catch(() => {}); throw e; }
    if (!whole) throw failure(502, 'the answer broke off'); return a;
  }
}
