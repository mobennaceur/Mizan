/* The library that comes with the app: every sheet can be read, played and practised as it stands, its groups follow from its notes, and it is found by the words a player would use.
   With MIZAN_SYMBTR=<folder of the collection> every note is held against the collection itself. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL, INSTR, RANKS, type Shelf, choices, find, fits, instruments, rankOf } from '../engine/library.ts';
import { parse, performance, toText } from '../engine/score.ts';
import { maqamInfo, tonicsFor, tonicKey } from '../engine/maqam.ts';
import { look } from '../engine/look.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
const B = JSON.parse(readFileSync(new URL('../static/library/pieces.json', import.meta.url), 'utf8')) as Shelf, C = coursesOf(TUNINGS[0]);
test('every sheet is whole: read without a word of complaint, written back the same, full bars, known maqam, form and composer', () => {
  assert.ok(B.items.length >= 280); assert.equal(new Set(B.items.map((s) => s.id)).size, B.items.length); assert.equal(new Set(B.items.map((s) => s.text)).size, B.items.length, 'no sheet stands twice');
  for (const s of B.items) { const r = parse(s.text), p = r.piece; assert.deepEqual([r.errors, r.warnings], [[], []], s.id); assert.ok(p.measures.every((m) => !m.warn), s.id); assert.equal(p.measures.length, s.bars, s.id); assert.equal(p.title, s.title); assert.equal(p.bpm, s.bpm); assert.equal(parse(toText(p)).piece.measures.length, s.bars); assert.ok(maqamInfo(s.maq), s.id); assert.ok(tonicsFor(maqamInfo(s.maq)!).some((t) => tonicKey(t) === s.on), s.id + ' rests on ' + s.on); assert.ok(B.forms[s.form], s.form); assert.ok(B.people[s.by], s.by); assert.ok(performance(p).events.length > 20, s.id); }
});
test('the groups follow from the notes: instruments, difficulty, length', () => {
  for (const s of B.items) { const p = parse(s.text).piece, k = look(p, { courses: C, key: s.id }); assert.deepEqual(instruments(p), s.inst, s.id); assert.equal(k.level, s.level, s.id); assert.equal(k.points, s.points, s.id); assert.ok(s.inst.includes('oud'), s.id); const quarter = p.measures.some((m) => m.notes.some((n) => n.kind === 'n' && Math.abs(n.acc || 0) % 2 === 1)); assert.equal(s.inst.includes('piano'), !quarter, s.id); }
  const n = [1, 2, 3, 4].map((r) => B.items.filter((s) => rankOf(s.level) === r).length); assert.ok(n[0] > 80 && n[1] > 80 && n[2] > 30 && n[3] >= 3, n.join()); assert.deepEqual(RANKS.slice(1), ['مبتدئ', 'متوسط', 'متقدم', 'احترافي']);
});
test('no composer who may still be protected: the years say so, or nobody knows who wrote the tune', () => {
  for (const [k, p] of Object.entries(B.people)) { const y = [...p.y.matchAll(/\d{4}/g)].map((m) => +m[0]).pop(), c = /القرن (\d+)/.exec(p.y); if (!k) { assert.equal(p.tr, 'Anonim'); continue; } if (y) assert.ok(y <= 1955, p.tr + ' ' + p.y); else if (c) assert.ok(+c[1] <= 19, p.tr); else assert.ok(['sedat_oztoprak', 'osman_pehlivan'].includes(k) || p.tr === 'Anonim', p.tr + ' has no years'); }
  assert.match(B.source.licence, /^CC BY-NC-SA 4\.0$/); assert.match(B.source.url, /MTG\/SymbTr/); assert.match(readFileSync(new URL('../docs/LICENSES.md', import.meta.url), 'utf8'), /SymbTr[\s\S]*CC BY-NC-SA 4\.0/);
});
test('a sheet is found by its name, its composer and its maqam, in Arabic or Turkish letters, and the choices count what is left', () => {
  const ids = (q: string) => find(B, { ...ALL, q }).map((s) => s.id), has = (q: string, id: string) => assert.ok(ids(q).some((x) => x.startsWith(id)), q + ' → ' + ids(q).slice(0, 4)); has('لونغا شهناز', 'sehnaz--longa'); has('جميل بك', 'sedaraban--sazsemaisi'); has('سماعي شد عربان', 'sedaraban--sazsemaisi'); has('uskudara', 'nihavent--turku'); has('Üsküdar', 'nihavent--turku'); has('بنات اسكندريه', 'nihavent--turku'); has('الحجاز بشرف', 'hicaz--pesrev'); assert.equal(ids('ليس لها اسم').length, 0);
  for (const k of ['inst', 'maq', 'rank', 'form'] as const) for (const c of choices(B, ALL, k)) assert.equal(find(B, { ...ALL, [k]: k === 'rank' ? +c.id : c.id } as any).length, c.n, k + ' ' + c.id);
  const w = { ...ALL, maq: 'hijaz', rank: 2 as const }; for (const c of choices(B, w, 'form')) assert.equal(find(B, { ...w, form: c.id }).length, c.n); assert.ok(choices(B, w, 'maq').length > 5, 'another maqam can still be chosen'); for (const i of INSTR) assert.ok(find(B, { ...ALL, inst: i.id }).length > 5, i.ar);
});
test('what is offered to a player lies near what he can do, takes his weak maqam first, and leaves out what he has', () => {
  for (const can of [12, 20, 30, 40, 50, 65]) { const L = fits(B, { can, maq: 'saba' }); assert.equal(L.length, 3); assert.equal(new Set(L.map((x) => x.s.id)).size, 3); for (const { s, why } of L) { assert.ok(s.points <= can + 14, `${s.points} for ${can}`); assert.ok(Math.abs(s.points - can - 5) <= 15 || can > 60, `${s.points} for ${can}`); if (why === 'maqam') assert.equal(s.maq, 'saba'); } const M = fits(B, { can, maq: 'saba', have: new Set(L.map((x) => x.s.id)) }); assert.ok(M.every((x) => !L.some((y) => y.s.id === x.s.id))); }
  assert.equal(fits(B, { can: 25, maq: 'saba' })[0].why, 'maqam'); assert.ok(fits(B, { can: 25, inst: 'piano' }).every((x) => x.s.inst.includes('piano')));
});
const dir = process.env.MIZAN_SYMBTR; test('every note of every sheet is the note of the collection: place, length and pitch', { skip: !dir || !existsSync(join(dir, 'txt')) }, () => {
  let N = 0; for (const s of B.items) {
    const E = performance(parse(s.text).piece, { strict: true }).events, R = readFileSync(join(dir!, 'txt', s.id + '.txt'), 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t')).filter((r) => +r[1] <= 50 && +r[6] && ![8, 14, 21].includes(+r[1])); let t = 0, i = 0;
    for (const r of R) { const d = (192 * +r[6]) / +r[7]; if (r[2] !== 'Es' && r[4] !== '-1' && r[2]) { const e = E[i++]; assert.ok(e, s.id + ' lost a note'); assert.ok(Math.abs(e.tick - t) < 0.6 && Math.abs(e.dur - d) < 0.6, `${s.id} at ${t}`); assert.ok(Math.abs(e.cents - 4800 - ((+r[4] - 296) * 1200) / 53) < 52, `${s.id} at ${t}: ${r[3]} is ${e.name}`); N++; } t += d; } assert.equal(i, E.length, s.id + ' has a note too many');
  } assert.ok(N > 120000);
});
