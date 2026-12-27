/* The second look at a sheet: which pieces of text are words of return. What a single place looks like is not enough; the sheet is weighed as a whole. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { WORD, type WordKind } from '../engine/readnet.ts'; import { FIRM, type Hit, type Place, linesOf, pieces, weigh } from '../engine/words.ts';
/** A place where the small network says k with the chance p, and nothing else for the rest. */
const at = (k: WordKind, p: number, o: Partial<Hit> & Partial<Place> = {}): Place => { const a = WORD.map((z) => (z === k ? p : z === 'no' ? 1 - p : 0)), { line = 0, top = false, shut = true, ...h } = o; return { h: { k: p > 0.5 ? k : 'no', p, a, u0: 40, u1: 44, v: 2, h: 1.6, x: 0, y: 0, staff: line, near: 1, far: 9, row: 0, long: 1, ...h }, line, top, shut }; };
const said = (P: Place[]) => weigh(P).map((q) => q.k + (q.p >= FIRM ? '' : '?')).join(' ');
test('what is plain is taken, and what it asks for is taken sooner', () => {
  assert.equal(said([at('fine', 0.95), at('dcf', 0.95, { line: 2 })]), 'fine dcf'); assert.equal(said([at('fine', 0.3), at('dcf', 0.95, { line: 2 })]), 'fine dcf'); assert.equal(said([at('fine', 0.9), at('dcf', 0.45, { line: 2 })]), 'fine dcf'); assert.equal(said([at('fine', 0.95), at('fine', 0.6, { line: 1 }), at('dcf', 0.95, { line: 2 })]), 'fine fine? dcf'); assert.equal(said([at('fine', 0.95), at('dcf', 0.15, { line: 2 })]), 'fine dcf?', 'a Fine asks for what sends back to it');
});
test('the sign of return standing twice sends back; beside D.S. it belongs to the word', () => {
  assert.equal(said([at('sg', 0.95), at('sg', 0.95, { line: 3 })]), 'sg as'); assert.equal(said([at('sg', 0.95), at('ds', 0.95, { line: 3 }), at('sg', 0.95, { line: 3, u0: 46, u1: 48 })]), 'sg ds'); assert.equal(said([at('sg', 0.95), at('ds', 0.95, { line: 2 }), at('sg', 0.95, { line: 4 })]), 'sg ds as');
});
test('finger numbers, chords, headings and lines of a song are no words of return', () => {
  assert.equal(said([at('cd', 0.6), at('cd', 0.65, { line: 1 }), at('cd', 0.6, { line: 2 })]), '', 'a finger number'); assert.equal(said([at('sg', 0.6)]), '', 'the letter of a chord');
  assert.equal(said(Array.from({ length: 9 }, (_, i) => at('fine', 0.5, { line: i, row: 1 }))), '', 'chords that begin with F, all over the sheet'); assert.ok(!/dc(?!\?)/.test(said([at('dc', 0.7, { top: true, long: 3, v: 5 })])), 'a heading that begins with these letters and goes on');
  assert.equal(said([at('dcf', 0.9, { v: -7, row: 6 }), at('fine', 0.9, { v: -7, row: 6 })]), '', 'syllables under the notes');
});
test('a word that asks for a coda is asked about where no coda is to be seen, and a D.S. where no sign is', () => { assert.equal(said([at('dcc', 0.6), at('fine', 0.3), at('fine', 0.3), at('fine', 0.3)]), 'dcc?'); assert.equal(said([at('dcf', 0.95, { line: 4 }), at('fine', 0.95), at('ds', 0.6, { line: 1 })]), 'fine dcf'); });
test('letters are put together into lines, and a tall sign stands for itself', () => {
  const w = 400, h = 100, b = new Uint8Array(w * h), box = (x: number, y: number, W: number, H: number) => { for (let j = y; j < y + H; j++) for (let i = x; i < x + W; i++) if (i < x + 2 || j < y + 2 || i > x + W - 3 || j > y + H - 3) b[j * w + i] = 1; };
  for (const x of [20, 34, 48, 70, 84]) box(x, 40, 11, 18); box(200, 30, 24, 40); box(228, 40, 11, 18); const L = linesOf(pieces(b, w, h), 12).sort((p, q) => p.x0 - q.x0); assert.deepEqual(L.map((q) => [q.x0, q.x1]), [[20, 95], [200, 224], [228, 239]]);
});
