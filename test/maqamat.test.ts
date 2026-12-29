/* The window of the maqamat: true distances, ajnas that agree with the scale, any tonic, several tunings. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, MAQAMS, ORD, SYSTEMS, degreesOn, distance, formsOf, hzOf, jinsById, kinOf, maqamByName, maqamInfo, marksAr, moveOf, onOud, partsOf, scale, scaleText, seat, tonicKey, tonicsFor, tradName, withForm } from '../engine/maqam.ts';
import { renderPluck } from '../engine/oud.ts';
import { TUNINGS, coursesOf } from '../engine/tuner.ts';
import { parse, performance } from '../engine/score.ts';
import { exampleOf, wayOf } from '../engine/example.ts';
import { judgePiece } from '../engine/verdict.ts';
const DIRS = ['up', 'down'] as const;
test('every maqam closes on the octave, but a saba that goes up, and its ajnas agree with its degrees, up and down', () => {
  assert.ok(MAQAMS.length >= 30); for (const m of MAQAMS) { assert.ok(FAMILIES.includes(m.family), m.ar); for (const d of DIRS) { const s = scale(m, d); assert.equal(s.length, 8); assert.equal(s[7].q - s[0].q, m.family === 'صبا' && d === 'up' ? 22 : 24, m.ar + ' ' + d); for (const [j, g, n] of partsOf(m, d)) { let q = s[g - 1].q; for (let k = 1; k < n; k++) { q += jinsById(j).q[k - 1]; assert.equal(s[g - 1 + k].q, q, m.ar + ': ' + jinsById(j).ar + ' on ' + g); } } } assert.ok(m.sign && m.sayr && m.ghammaz >= 3 && m.ghammaz <= 6); }
});
test('distances are not flattened to twelve semitones', () => {
  const steps = (id: string) => { const s = scale(maqamInfo(id)!, 'up'); return s.slice(1).map((x, i) => x.q - s[i].q); }; assert.deepEqual(steps('rast'), [4, 3, 3, 4, 4, 3, 3]); assert.deepEqual(steps('bayati').slice(0, 3), [3, 3, 4]); assert.deepEqual(steps('hijaz').slice(0, 3), [2, 6, 2]); assert.deepEqual(steps('saba').slice(0, 4), [3, 3, 2, 6]);
  assert.equal(distance(3).ar, 'ثلاثة أرباع الصوت'); assert.equal(distance(2).ar, 'نصف صوت'); assert.equal(distance(4).ar, 'صوت كامل'); assert.ok(MAQAMS.filter((m) => scale(m, 'up').some((x) => x.q % 2)).length >= 12, 'many have quarter tones');
});
test('each degree is spelled on its own letter, and the tonic can be changed by hand', () => {
  for (const m of MAQAMS) { const T = tonicsFor(m); assert.ok(T.length >= 5, m.ar + ' has only ' + T.length); for (const t of T) { const D = degreesOn(m, 'up', seat(t)); assert.equal(new Set(D.slice(0, 7).map((d) => d.step)).size, 7, m.ar + ' on ' + tonicKey(t)); assert.ok(D.every((d) => d.ok), m.ar + ' on ' + tonicKey(t)); assert.equal(D[7].step, D[0].step); assert.equal(D[7].oct, D[0].oct + 1); } }
  const r = maqamInfo('rast')!, onG = degreesOn(r, 'up', { step: 'G', acc: 0, oct: 3 }); assert.deepEqual(onG.map((d) => d.ar), ['صول', 'لا', 'سي نصف بيمول', 'دو', 'ري', 'مي', 'فا نصف دييز', 'صول']);
});
test('tuning systems move the neutral degrees and nothing else falls out of place', () => {
  const r = maqamInfo('rast')!, third = SYSTEMS.map((s) => scale(r, 'up', s.id)[2].cents); assert.equal(third[0], 350); assert.ok(new Set(third.map(Math.round)).size >= 3, third.join()); for (const s of SYSTEMS) for (const m of MAQAMS) { const c = scale(m, 'up', s.id).map((x) => x.cents); assert.equal(c[0], 0); assert.ok(m.family === 'صبا' ? c[7] > 1080 && c[7] < 1130 : Math.abs(c[7] - 1200) < 0.01, m.ar + ' ' + c[7]); for (let i = 1; i < 8; i++) assert.ok(c[i] > c[i - 1] + 40, m.ar + ' ' + s.id); }
  assert.equal(Math.round(scale(r, 'up', 'q24', [0, 0, -12])[2].cents), 338); // set by hand
  assert.ok(Math.abs(hzOf({ step: 'D', acc: 0, oct: 4 }, 0) - 146.83) < 0.1); // written an octave above where the oud sounds
});
test('names lead to the right maqam, traditional names are right, relations make sense', () => {
  for (const [n, id] of [['مقام البياتي', 'bayati'], ['بياتي على ري', 'bayati'], ['راست', 'rast'], ['نهاوند', 'nahawand'], ['هزام', 'huzam'], ['صبا', 'saba']]) assert.equal(maqamByName(n)?.id, id, n); assert.equal(maqamByName('أغنية جميلة'), null); assert.equal(tradName(24 * 4), 'راست'); assert.equal(tradName(24 * 4 + 4), 'دوكاه'); assert.equal(tradName(24 * 4 + 7), 'سيكاه'); assert.equal(tradName(24 * 4 + 14), 'نوى'); assert.equal(tradName(24 * 5), 'كردان');
  for (const m of MAQAMS) { const K = kinOf(m); assert.ok(K.length >= 2, m.ar); assert.ok(K.every((k) => k.m.id !== m.id && k.why)); assert.ok(m.moves.every((x) => maqamInfo(x.to)), m.ar); }
});
test('the scale on the staff and the place on the oud follow the tonic', () => {
  const m = maqamInfo('bayati')!, t = seat({ step: 'A', acc: 0, oct: 4 }), p = parse(scaleText(m, 'up', t)).piece, N = p.measures.flatMap((x) => x.notes).filter((n) => n.kind === 'n'); assert.equal(N.length, 8); assert.equal(N[0].step, 'A'); assert.equal(N[1].acc, -1); const D = degreesOn(m, 'up', t), C = coursesOf(TUNINGS[0]); const at = onOud(hzOf(t, D[0].cents), C)!; assert.ok(at && at.cents >= 0 && at.along >= 0 && at.along < 0.6);
});
test('every maqam has an example that rests on its ghammaz, comes down to its tonic, and moves with the tonic and the tuning', () => {
  const root = (id?: string) => jinsById(partsOf(maqamInfo(id || '')!, 'up')[0][0]).id; let known = 0;
  for (const m of MAQAMS) {
    for (const t of tonicsFor(m)) { const T = seat(t), e = exampleOf(m, T), r = parse(e.text), p = r.piece, E = performance(p).events; assert.deepEqual([r.errors, r.warnings], [[], []], m.ar); assert.equal(p.measures.length, 8); assert.ok(p.measures.every((x) => !x.warn)); assert.equal(E.length, e.cents.length); E.forEach((x, i) => assert.ok(Math.abs(1200 * Math.log2(x.freq / hzOf(T, e.cents[i], 'q24'))) < 1.5, m.ar + ' ' + tonicKey(t) + ' ' + i)); assert.equal(e.cents[e.cents.length - 1], 0, 'it ends on the tonic'); }
    const e = exampleOf(m, m.home), g = scale(m, 'up')[m.ghammaz - 1].cents, rests = parse(e.text).piece.measures.map((x) => x.notes).reduce((a, n) => [...a, ...n.map((y) => y.ticks)], [] as number[]).flatMap((k, i) => (k >= 96 ? [e.cents[i]] : [])); assert.ok(rests.filter((c) => c === g).length >= 2, m.ar + ' rests on ' + rests);
    const v = judgePiece(parse(e.text).piece); if (v && root(v.id) === root(m.id) && tonicKey(v.tonic) === tonicKey(m.home)) known++;
  }
  assert.ok(known >= MAQAMS.length - 2, known + ' of ' + MAQAMS.length + ' are heard as their own family'); assert.equal(wayOf(maqamInfo('muhayyar')!), 'high4');
  const rast = maqamInfo('rast')!, third = (s: any, own?: number[]) => exampleOf(rast, rast.home, s, own).cents[3]; assert.equal(third('q24'), 350); assert.notEqual(third('turk'), 350); assert.equal(third('q24', [0, 0, 10, 0, 0, 0, 0]), 360);
});
/* What the books and MaqamWorld write for every maqam on its usual tonic, typed here by hand and not taken from the table of the app: letters with b, k (half-flat), + (half-sharp), #. The second row is the way down where it is another one. */
const WRITTEN: Record<string, string[]> = {
  rast: ['C D Ek F G A Bk', 'C D Ek F G A Bb'], suznak: ['C D Ek F G Ab B'], nairuz: ['C D Ek F G Ak Bb'], mahur: ['C D Ek F G A B', 'C D Ek F G A Bb'], bayati: ['D Ek F G A Bk C', 'D Ek F G A Bb C'], husayni: ['D Ek F G A Bk C', 'D Ek F G A Bb C'], muhayyar: ['D Ek F G A Bk C', 'D Ek F G A Bb C'], shuri: ['D Ek F G Ab B C'],
  saba: ['D Ek F Gb A Bb C'], zamzam: ['D Eb F Gb A Bb C'], hijaz: ['D Eb F# G A Bk C', 'D Eb F# G A Bb C'], hijazkar: ['C Db E F G Ab B'], shadd: ['G Ab B C D Eb F#', 'G Ab B C D Eb F'], shahnaz: ['D Eb F# G A Bb C#'], zanjaran: ['C Db E F G A Bb'], nahawand: ['C D Eb F G Ab B', 'C D Eb F G Ab Bb'], murassa: ['C D Eb F Gb A Bb'], ushaq: ['D E F G A Bk C', 'D E F G A Bb C'],
  nikriz: ['C D Eb F# G A Bb'], nawaathar: ['C D Eb F# G Ab B'], atharkurd: ['C Db Eb F# G Ab B', 'C Db Eb F# G Ab Bb'], ajam: ['Bb C D Eb F G A'], shawqafza: ['Bb C D Eb F Gb A'], jiharkah: ['F G A Bb C D Ek', 'F G A Bb C D Eb'], kurd: ['D Eb F G A Bb C'], kurdc: ['C Db Eb F G Ab Bb'], lami: ['D Eb F G Ab Bb C'], tarz: ['C Db Eb F Gb A Bb'],
  sikah: ['Ek F G A Bk C D', 'Ek F G A Bb C D'], huzam: ['Ek F G Ab B C D'], rahat: ['Bk C D Eb F# G A'], iraq: ['Bk C D Ek F G A'], bastanikar: ['Bk C D Ek F Gb A'], mustaar: ['Ek F# G A Bb C D', 'Ek F# G Ab B C D'],
};
/** The same maqam on other tonics, again typed by hand. */
const MOVED: [string, string, string, string?][] = [
  ['nahawand', 'D', 'D E F G A Bb C#', 'D E F G A Bb C'], ['nahawand', 'G', 'G A Bb C D Eb F#', 'G A Bb C D Eb F'], ['nahawand', 'A', 'A B C D E F G#', 'A B C D E F G'], ['nahawand', 'E', 'E F# G A B C D#', 'E F# G A B C D'], ['nahawand', 'F', 'F G Ab Bb C Db E', 'F G Ab Bb C Db Eb'], ['rast', 'D', 'D E F+ G A B C+', 'D E F+ G A B C'], ['rast', 'G', 'G A Bk C D E F+', 'G A Bk C D E F'], ['rast', 'F', 'F G Ak Bb C D Ek', 'F G Ak Bb C D Eb'],
  ['bayati', 'G', 'G Ak Bb C D Ek F', 'G Ak Bb C D Eb F'], ['bayati', 'A', 'A Bk C D E F+ G', 'A Bk C D E F G'], ['bayati', 'E', 'E F+ G A B C+ D', 'E F+ G A B C D'], ['hijaz', 'G', 'G Ab B C D Ek F', 'G Ab B C D Eb F'], ['hijaz', 'A', 'A Bb C# D E F+ G', 'A Bb C# D E F G'], ['hijaz', 'E', 'E F G# A B C+ D', 'E F G# A B C D'], ['saba', 'G', 'G Ak Bb Cb D Eb F'], ['saba', 'A', 'A Bk C Db E F G'], ['kurd', 'E', 'E F G A B C D'], ['kurd', 'A', 'A Bb C D E F G'], ['kurd', 'G', 'G Ab Bb C D Eb F'],
  ['ajam', 'C', 'C D E F G A B'], ['ajam', 'G', 'G A B C D E F#'], ['ajam', 'F', 'F G A Bb C D E'], ['sikah', 'Ak', 'Ak Bb C D Ek F G', 'Ak Bb C D Eb F G'], ['huzam', 'Bk', 'Bk C D Eb F# G A'], ['nikriz', 'G', 'G A Bb C# D E F'], ['nawaathar', 'D', 'D E F G# A Bb C#'], ['suznak', 'G', 'G A Bk C D Eb F#'], ['hijazkar', 'D', 'D Eb F# G A Bb C#'], ['jiharkah', 'Bb', 'Bb C D Eb F G Ak', 'Bb C D Eb F G Ab'],
];
const MK: Record<string, number> = { b: -2, k: -1, '': 0, '+': 1, '#': 2 }, SEMI: Record<string, number> = { C: 0, D: 4, E: 8, F: 10, G: 14, A: 18, B: 22 }, qOf = (n: string) => SEMI[n[0]] + MK[n.slice(1)], row = (D: any[]) => D.slice(0, 7).map((x) => x.step + ({ '-2': 'b', '-1': 'k', '0': '', '1': '+', '2': '#' } as any)[String(x.acc)]).join(' '), ton = (k: string) => ({ step: k[0] as any, acc: MK[k.slice(1)] as any, oct: 4 });
test('every maqam is written as the books write it, on its own tonic and on others; D Nahawand above all', () => {
  assert.deepEqual(Object.keys(WRITTEN).sort(), MAQAMS.map((m) => m.id).sort(), 'every maqam of the app is in the hand-typed table');
  for (const m of MAQAMS) { const [a, b = a] = WRITTEN[m.id]; assert.equal(row(degreesOn(m, 'up')), a, m.ar + ' up'); assert.equal(row(degreesOn(m, 'down')), b, m.ar + ' down'); }
  for (const [id, k, a, b = a] of MOVED) { const m = maqamInfo(id)!; assert.ok(tonicsFor(m).some((t) => tonicKey(t) === k), id + ' on ' + k + ' is not offered'); assert.equal(row(degreesOn(m, 'up', ton(k))), a, id + ' on ' + k + ' up'); assert.equal(row(degreesOn(m, 'down', ton(k))), b, id + ' on ' + k + ' down'); }
  // on every tonic that is offered: one letter for each degree, and the distances of the usual tonic
  let n = 0; for (const m of MAQAMS) for (const t of tonicsFor(m)) for (const d of DIRS) { const D = degreesOn(m, d, t), H = degreesOn(m, d); n++; assert.equal(new Set(D.slice(0, 7).map((x) => x.step)).size, 7); D.forEach((x, i) => { assert.ok(x.ok); assert.equal(x.q - D[0].q, H[i].q - H[0].q, m.ar + ' on ' + tonicKey(t)); }); assert.equal(D[7].q - D[0].q, m.family === 'صبا' && d === 'up' ? 22 : 24); } assert.ok(n > 1000, String(n));
  assert.equal(marksAr(maqamInfo('nahawand')!, ton('D')), 'الثالثة فا، والسادسة سي بيمول، والسابعة دو دييز صعوداً ودو هبوطاً'); assert.equal(marksAr(maqamInfo('nahawand')!), 'الثالثة مي بيمول، والسادسة لا بيمول، والسابعة سي صعوداً وسي بيمول هبوطاً');
});
test('no text about a maqam names a sign that holds on one tonic only', () => {
  for (const m of MAQAMS) for (const x of [m.sign, m.sayr, ...m.moves.flatMap((v) => [v.way || '', v.plus || ''])]) assert.doesNotMatch(x, /بيمول|دييز|بيكار|طبيعي|نصف مخفوض/, m.ar + ': ' + x);
});
test('what is said about a way from one maqam to another, done to the notes, gives the other maqam as the books write it, on several tonics', () => {
  const AR: Record<string, string> = { دو: 'C', ري: 'D', مي: 'E', فا: 'F', صول: 'G', لا: 'A', سي: 'B' }, SG: Record<string, string> = { بيمول: 'b', 'نصف بيمول': 'k', 'نصف دييز': '+', دييز: '#' }, read = (w: string) => { const [a, ...r] = w.trim().split(' '); return AR[a] + (r.length ? SG[r.join(' ')] : ''); }, note = '((?:دو|ري|مي|فا|صول|لا|سي)(?: نصف بيمول| نصف دييز| بيمول| دييز)?)', AMOUNT: Record<string, number> = { 'ربع صوت': 1, 'نصف صوت': 2, 'ثلاثة أرباع الصوت': 3 }; let n = 0, noted = 0;
  // the hand-typed scales of a maqam on any tonic, as pitches of the octave
  const typed = (id: string, q0: number) => WRITTEN[id].map((r) => { const q = r.split(' ').map(qOf), base = q[0]; return q.map((x) => (((x - base + q0) % 24) + 24) % 24); });
  for (const m of MAQAMS) for (const v of m.moves) for (const t of [m.home, ...tonicsFor(m).filter((x) => ['D', 'G', 'A', 'C', 'Ak'].includes(tonicKey(x)))]) {
    const w = moveOf(m, v, t), at = `${m.ar} على ${tonicKey(t)} إلى ${maqamInfo(v.to)!.ar}: ${w.ar}`; assert.ok(w.ar.length > 6, at); n++; if (v.way || v.seat) { if (v.seat) assert.deepEqual(typed(v.to, 0).some((a) => typed(m.id, 0).some((b) => a.join() === b.join())), true, at); continue; }
    const q0 = qOf(tonicKey(t)), lead = w.ar.match(new RegExp('^اقفل (?:على|تحت)[^،]*، (?:على )?' + note)), end = lead ? qOf(read(lead[1])) : q0; if (!v.rest && v.rest !== 0) assert.ok(!lead, at); else assert.ok(lead, at);
    const said = [...w.ar.matchAll(new RegExp('(ارفع|أنزل|(?:^|، )و) ?(ال\\S+) (ربع صوت|نصف صوت|ثلاثة أرباع الصوت)(?: إلى ' + note + ')?', 'g'))].reduce((L, x) => { const verb = /ارفع|أنزل/.test(x[1]) ? (x[1].includes('ارفع') ? 1 : -1) : L[L.length - 1].s; return [...L, { d: ORD.indexOf(x[2]), s: verb, by: AMOUNT[x[3]], to: x[4] ? read(x[4]) : null }]; }, [] as { d: number; s: number; by: number; to: string | null }[]), swaps = [...w.ar.matchAll(new RegExp('(ارفع|أنزل) ' + note + ' إلى ' + note, 'g'))].map((x) => [read(x[2]), read(x[3])]);
    const done = typed(m.id, q0).map((r) => { const x = r.slice(); said.forEach((c) => { x[c.d] = (((c.to ? qOf(c.to) : r[c.d] + c.s * c.by) % 24) + 24) % 24; }); swaps.forEach(([a, b]) => { const i = x.indexOf(((qOf(a) % 24) + 24) % 24); if (i >= 0) x[i] = ((qOf(b) % 24) + 24) % 24; }); return x; }), want = typed(v.to, end), set = (x: number[]) => [...x].sort((a, b) => a - b).join();
    assert.ok(lead ? done.some((a) => want.some((b) => set(a) === set(b))) : done.some((a) => want.some((b) => a.join() === b.join())), at); noted += said.length + swaps.length;
    said.forEach((c) => { if (!c.to) return; const was = typed(m.id, q0).map((r) => r[c.d]), now = ((qOf(c.to) % 24) + 24) % 24; assert.ok(was.some((x) => { const g = Math.abs((((now - x + 36) % 24) + 24) % 24 - 12); return g === c.by; }), at + ' — the amount'); });
  } assert.ok(n > 300 && noted > 200, n + ' ' + noted);
});
test('maqamat that stand close are compared on the way up and on the way down, each for itself', () => {
  const why = (a: string, b: string) => kinOf(maqamInfo(a)!).find((k) => k.m.id === b)?.why || ''; assert.match(why('nahawand', 'ushaq'), /يطابقه هبوطاً، ويختلف صعوداً في السادسة والسابعة/); assert.match(why('nahawand', 'bayati'), /صعوداً في الثانية والسادسة والسابعة، وهبوطاً في الثانية/); assert.match(why('bayati', 'muhayyar'), /الأبعاد نفسها صعوداً وهبوطاً/);
  for (const m of MAQAMS) for (const k of kinOf(m)) if (/الأبعاد نفسها/.test(k.why)) { const iv = (id: string) => WRITTEN[id].map((r) => { const q = r.split(' ').map(qOf); return q.map((x) => (((x - q[0]) % 24) + 24) % 24).join(); }).join('|'), a = iv(m.id), b = iv(k.m.id); assert.equal(a.includes('|') ? a : a + '|' + a, b.includes('|') ? b : b + '|' + b, m.ar + ' ' + k.m.ar); }
});
test('the branches that a maqam may take stand on its root, close on the octave, and carry the name of the maqam they make', () => {
  const F = formsOf(maqamInfo('nahawand')!); assert.deepEqual(F.map((f) => [f.ar, f.when, f.is || '']), [['حجاز على الخامسة', 'up', ''], ['كرد على الخامسة', 'down', ''], ['بياتي على الخامسة', 'visit', 'ushaq']]); assert.deepEqual(F.map((f) => row(degreesOn(withForm(maqamInfo('nahawand')!, f), 'up', ton('D')))), ['D E F G A Bb C#', 'D E F G A Bb C', 'D E F G A Bk C']);
  for (const m of MAQAMS) { const L = formsOf(m); assert.ok(L.length >= 1); const Q = L.map((f) => { const s = scale(withForm(m, f), 'up'); assert.equal(s.length, 8, m.ar + ' ' + f.ar); assert.ok(s.every((x, i) => !i || x.q > s[i - 1].q), m.ar + ' ' + f.ar); assert.deepEqual(scale(withForm(m, f), 'down'), s); if (f.is) assert.equal(s.map((x) => x.q).join(), scale(maqamInfo(f.is)!, 'up').map((x) => x.q).join()); return s.map((x) => x.q).join(); }); assert.equal(new Set(Q).size, Q.length, m.ar + ' offers one branch twice'); }
});
/** The pitch of a sound, measured without any part of the app: the middle of what its first partials say. */
function heardHz(y: Float32Array, fs: number, near: number): number {
  const a = Math.round(0.08 * fs), n = Math.min(y.length - a, Math.round(0.5 * fs)), out: [number, number][] = []; for (let h = 1; h <= 6; h++) { const f0 = near * h; if (f0 > fs * 0.42) break; let best = [0, 0]; const mag = (f: number) => { let c = 0, s = 0; const w = (2 * Math.PI * f) / fs; for (let i = 0; i < n; i++) { const v = y[a + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); c += v * Math.cos(w * i); s += v * Math.sin(w * i); } return Math.hypot(c, s); };
    for (let c = -40; c <= 40; c += 5) { const m = mag(f0 * 2 ** (c / 1200)); if (m > best[0]) best = [m, c]; } const c0 = best[1], A = mag(f0 * 2 ** ((c0 - 5) / 1200)), B = best[0], C = mag(f0 * 2 ** ((c0 + 5) / 1200)); out.push([c0 + (5 * (A - C)) / (2 * (A - 2 * B + C) || 1), B]); }
  const top = Math.max(...out.map((x) => x[1])), good = out.filter((x) => x[1] > top * 0.05), W = good.reduce((s, x) => s + x[1], 0); return near * 2 ** (good.reduce((s, x) => s + x[0] * x[1], 0) / W / 1200);
}
test('what the oud sounds is what the page shows: every degree of every maqam, up and down, on three tonics and more, in three tunings', () => {
  const seen = new Map<number, number>(); let n = 0, worst = 0, where = ''; const DE = (h: number) => 8.6e-7 * 0 * h;
  for (const m of MAQAMS) for (const t of [m.home, ...tonicsFor(m).filter((x) => ['D', 'G', 'A', 'Ak', 'C'].includes(tonicKey(x)))].map(seat)) for (const sys of ['q24', 'mashriq', 'mw'] as const) for (const d of DIRS) for (const x of degreesOn(m, d, t, sys)) {
    const hz = hzOf(t, x.cents, sys), k = Math.round(1200 * Math.log2(hz / 55) * 10); n++; let e = seen.get(k); if (e === undefined) { e = 1200 * Math.log2(heardHz(renderPluck(hz, 16000, 0.7, { seed: k % 5 }), 16000, hz) / hz) + DE(hz); seen.set(k, e); } if (Math.abs(e) > Math.abs(worst)) { worst = e; where = `${m.ar} على ${tonicKey(t)}، ${x.ar}، ${sys}`; }
    // and the number is the one that theory gives: from A = 440 by the letters and the cents alone
    if (sys === 'q24') { const want = 440 * 2 ** ((x.q - (24 * 4 + 18)) / 24 - 1); assert.ok(Math.abs(1200 * Math.log2(hz / want)) < 0.01, `${m.ar} ${x.ar}: ${hz} ${want}`); }
  } assert.ok(n > 5000, String(n)); assert.ok(Math.abs(worst) < 4, `${n} degrees, ${seen.size} pitches; the farthest is ${worst.toFixed(1)} cents off: ${where}`);
});
