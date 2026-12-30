/* The small client of the Messages API: what arrives in pieces, what is asked again, what is a fault. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { createServer, type ServerResponse } from 'node:http'; import type { AddressInfo } from 'node:net';
import { Claude } from '../cloud/claude.ts';
let turn = 0, plan: ((s: ServerResponse, n: number, b: any) => void) = () => {}; const heads: any[] = [];
const up = createServer((q, s) => { let t = ''; q.on('data', (d) => (t += d)); q.on('end', () => { heads.push(q.headers); plan(s, turn++, JSON.parse(t)); }); }); await new Promise<void>((ok) => up.listen(0, '127.0.0.1', ok));
const ai = new Claude({ key: 'sk-test', base: `http://127.0.0.1:${(up.address() as AddressInfo).port}/` }), start = (f: typeof plan) => { turn = 0; heads.length = 0; plan = f; }, ev = (o: any) => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
const opening = ev({ type: 'message_start', message: { usage: { input_tokens: 11, output_tokens: 1 } } }) + ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }), said = (t: string) => ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } }), closing = ev({ type: 'content_block_stop', index: 0 }) + ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 7 } }) + ev({ type: 'message_stop' });
test.after(() => { up.closeAllConnections(); up.close(); });
test('an answer that comes byte by byte is whole, in letters of two bytes too', async () => {
  start((s, _n, b) => { assert.equal(b.stream, true); s.writeHead(200, { 'content-type': 'text/event-stream' }); const all = Buffer.from(opening + ev({ type: 'ping' }) + said('ابدأ ') + said('بالمازورة 3') + closing); let i = 0; const step = () => { if (i >= all.length) return s.end(); s.write(all.subarray(i, (i += 3))); setImmediate(step); }; step(); });
  const w: string[] = [], a = await ai.stream({ model: 'm' }, (t) => w.push(t)); assert.deepEqual(w, ['ابدأ ', 'بالمازورة 3']); assert.equal(a.content[0].text, 'ابدأ بالمازورة 3'); assert.deepEqual([a.usage.input_tokens, a.usage.output_tokens, a.stop_reason], [11, 7, 'end_turn']); assert.equal(heads[0]['x-api-key'], 'sk-test'); assert.equal(heads[0]['anthropic-version'], '2023-06-01');
});
test('it asks again when the other end is crowded, three times in all, and never after a no', async () => {
  start((s, n) => { s.writeHead(n < 1 ? 529 : 200, { 'content-type': 'application/json' }); s.end(JSON.stringify(n < 1 ? { error: { type: 'overloaded_error', message: 'busy' } } : { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } })); });
  assert.equal((await ai.create({ model: 'm' })).content[0].text, 'ok'); assert.equal(turn, 2);
  start((s) => { s.writeHead(429, { 'content-type': 'application/json', 'retry-after': '1' }); s.end('{"error":{"message":"slow down"}}'); }); const t = Date.now(); await assert.rejects(ai.create({ model: 'm' }), (e: any) => e.status === 429 && e.message === 'slow down'); assert.equal(turn, 3); assert.ok(Date.now() - t > 1900, 'the time it was told to wait');
  start((s) => { s.writeHead(401, { 'content-type': 'application/json' }); s.end('{"error":{"message":"no"}}'); }); await assert.rejects(ai.create({ model: 'm' }), (e: any) => e.status === 401); assert.equal(turn, 1);
});
test('a fault in the middle, and an answer that breaks off, are faults', async () => {
  start((s) => { s.writeHead(200, { 'content-type': 'text/event-stream' }); s.end(opening + said('نصف') + ev({ type: 'error', error: { type: 'overloaded_error', message: 'busy' } })); }); const w: string[] = []; await assert.rejects(ai.stream({ model: 'm' }, (t) => w.push(t)), (e: any) => e.status === 529); assert.deepEqual(w, ['نصف']);
  start((s) => { s.writeHead(200, { 'content-type': 'text/event-stream' }); s.end(opening + said('نصف')); }); await assert.rejects(ai.stream({ model: 'm' }, () => {}), (e: any) => e.status === 502);
});
test('who stops listening ends the question', async () => {
  let gone = false; start((s) => { s.writeHead(200, { 'content-type': 'text/event-stream' }); s.write(opening + said('كلمة')); s.on('close', () => (gone = true)); }); const c = new AbortController(); await assert.rejects(ai.stream({ model: 'm' }, () => c.abort(), c.signal)); for (let i = 0; i < 50 && !gone; i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(gone);
});
