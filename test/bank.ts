/* The recorded drums, for the tests: the same file the app loads. */
import { readFileSync } from 'node:fs'; import { setDrums } from '../engine/percussion.ts';
export const drums = (): ArrayBuffer => { const b = readFileSync(new URL('../static/drums/bank.bin', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
setDrums(drums());
