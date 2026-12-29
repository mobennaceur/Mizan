/* The maqamat of the app against the page that its owner chose as the reference: https://www.livefpl.net/maqam, read on 29 December 2026.
   The fixture holds the names, the degrees in cents and, where the page names them, the branch and the degree it stands on. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AJNAS, FIVES, MAQAMS, type Dir, degreesOn, formsOf, jinsById, maqamByName, maqamInfo, partsOf, scale, tonicsFor, withForm } from '../engine/maqam.ts';
import { exampleOf } from '../engine/example.ts';
import { maqamDrill } from '../engine/drills.ts';
import { parse } from '../engine/score.ts';
const SITE = JSON.parse(readFileSync(new URL('./fixtures/livefpl-maqam.json', import.meta.url), 'utf8')) as { ajnas: Record<string, number[]>; maqams: Record<string, { ar: string; c: number[]; join?: number; branch?: string }> };
const HERE: Record<string, string> = { ajam: 'ajam', nahawand: 'nahawand', kurd: 'kurd', bayati: 'bayati', rast: 'rast', sikah: 'sikah', hijaz: 'hijaz', saba: 'saba', zamzam: 'zamzam', huzam: 'huzam', nikriz: 'nikriz', nawaathar: 'nawaathar', kurdhijaz: 'tarz', penta: 'five', pentam: 'fivem' };
const cents = (id: string, d: Dir) => scale(maqamInfo(id)!, d).map((x) => x.cents);
test('every maqam of the site is in the app, under the name the site gives it', () => {
  assert.deepEqual(Object.keys(HERE).sort(), Object.keys(SITE.maqams).sort()); for (const [k, m] of Object.entries(SITE.maqams)) { assert.ok(maqamInfo(HERE[k]), k); assert.equal(maqamByName(m.ar)?.id, HERE[k], m.ar); assert.ok(maqamInfo(HERE[k])!.src.some(([s]) => s === 'fpl'), m.ar + ' names the site as a source'); }
});
test('the ajnas have the distances of the site', () => { for (const [k, c] of Object.entries(SITE.ajnas)) assert.deepEqual(jinsById(k).c.q24.slice(0, c.length), c, k); assert.ok(AJNAS.length >= Object.keys(SITE.ajnas).length); });
test('every degree stands where the site has it, on the way up, on the way down, or in a branch that the page of the maqam offers', () => {
  const seen: Record<string, string> = {};
  for (const [k, m] of Object.entries(SITE.maqams)) {
    const M = maqamInfo(HERE[k])!, ways: [string, number[]][] = [['up', cents(M.id, 'up')], ['down', cents(M.id, 'down')], ...formsOf(M).map((f): [string, number[]] => [f.ar, scale(withForm(M, f), 'up').map((x) => x.cents)])], hit = ways.find(([, c]) => c.join() === m.c.join()); assert.ok(hit, `${m.ar}: the site has ${m.c}, the app ${ways.map((w) => w.join(' ')).join(' | ')}`); seen[k] = hit[0];
    if (m.join && m.branch) { const L = [partsOf(M, 'up'), partsOf(M, 'down'), ...formsOf(M).map((f) => f.parts)]; assert.ok(L.some((p) => p[1] && jinsById(p[1][0]).ar === m.branch && p[1][1] === m.join), `${m.ar}: ${m.branch} on ${m.join}`); }
  }
  // the page has one row for each maqam and says nothing of ways up and down; for three of them the books and MaqamWorld give another way up, and there the row of the site is the way down
  assert.deepEqual(Object.keys(seen).filter((k) => seen[k] === 'down').sort(), ['bayati', 'hijaz', 'nahawand']); assert.equal(Object.values(seen).filter((w) => w === 'up').length, 12);
});
test('saba going up ends half a tone under the octave, and comes down from the octave', () => {
  for (const id of ['saba', 'zamzam']) { const m = maqamInfo(id)!; assert.equal(cents(id, 'up')[7], 1100); assert.equal(cents(id, 'down')[7], 1200); assert.equal(formsOf(m).filter((f) => f.when !== 'visit').length, 1, 'one branch, not two of one name'); const U = degreesOn(m, 'up'), V = degreesOn(m, 'down'); assert.equal(U[7].ar, 'ري بيمول'); assert.equal(U[7].trad, 'شهناز'); assert.equal(V[7].ar, 'ري'); assert.equal(V[7].trad, 'محيّر'); }
  assert.ok(MAQAMS.filter((m) => cents(m.id, 'up')[7] !== 1200).every((m) => m.family === 'صبا'));
});
test('the scales of five notes: six degrees with the octave, written on their letters, heard, and practised', () => {
  for (const m of FIVES) {
    assert.ok(!MAQAMS.includes(m)); for (const t of tonicsFor(m)) { const D = degreesOn(m, 'up', t); assert.equal(D.length, 6); assert.ok(D.every((d) => d.ok)); assert.equal(D[5].role, 'octave'); assert.equal(D[5].step, D[0].step); assert.equal(D[5].oct, D[0].oct + 1); assert.equal(new Set(D.slice(0, 5).map((d) => d.step)).size, 5); const x = maqamDrill(m, t, { bpm: 60 }), p = parse(x.text); assert.deepEqual([p.errors, p.warnings], [[], []]); assert.ok(p.piece.measures.every((q) => !q.warn)); }
  }
  assert.deepEqual(degreesOn(maqamInfo('five')!, 'up').map((d) => d.ar), ['دو', 'ري', 'مي', 'صول', 'لا', 'دو']); assert.deepEqual(degreesOn(maqamInfo('fivem')!, 'up').map((d) => d.ar), ['لا', 'دو', 'ري', 'مي', 'صول', 'لا']);
});
test('the example of saba stays within what its scale has', () => { const e = exampleOf(maqamInfo('saba')!, maqamInfo('saba')!.home); assert.equal(e.cents[e.cents.length - 1], 0); });
