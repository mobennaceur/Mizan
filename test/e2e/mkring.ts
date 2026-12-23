/* The sound test of an oud, made by the app's own voice: from the lowest course to the highest, the open string twice, then four notes going up, each left to ring.
   Its faults are known: node test/e2e/mkring.ts out.wav '{"dead": 5300, "faint": "G3", "drop": 12}'   dead: cents of the note that dies at once; faint: the course that is weaker, by so many dB */
import { writeFileSync } from 'node:fs';
import { renderPluck } from '../../engine/oud.ts';
import { TUNINGS, coursesOf } from '../../engine/tuner.ts';
import { toWav } from '../../engine/metronome.ts';
const [out, opt] = process.argv.slice(2), O: { dead?: number; faint?: string; drop?: number } = JSON.parse(opt || '{}'), FS = 32000, C = coursesOf(TUNINGS[0]).sort((a, b) => a.freq - b.freq), N: { t: number; c: number; course: string }[] = [], y = new Float32Array(Math.round((1.3 + 2 * 6 * C.length) * FS));
let t = 0.8, s = 7; for (const c of C) for (const up of [0, 0, 200, 300, 350, 400]) {
  const k = 6900 + 1200 * Math.log2(c.freq / 440) + up, x = renderPluck(440 * 2 ** ((k - 6900) / 1200), FS, 1.9, { open: up === 0, seed: N.length }), g = O.faint === c.id ? 10 ** (-(O.drop || 12) / 20) : 1, dead = O.dead != null && Math.abs(k - O.dead) < 20, a = Math.round(t * FS);
  for (let i = 0; i < x.length && a + i < y.length; i++) y[a + i] += x[i] * g * (dead ? Math.exp((-i / FS) * 14) : 1); N.push({ t, c: Math.round(k), course: c.id }); t += 2;
}
for (let i = 0; i < y.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; y[i] = y[i] * 0.7 + 0.0012 * (s / 0x7fffffff - 0.5); } writeFileSync(out, toWav(y, FS)); console.log(JSON.stringify(N));
