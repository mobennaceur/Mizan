/* What runs by itself after every publication: no journey is left out, and none is asked for that is not there. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const all = /^ALL = \[([\s\S]*?)\]/m.exec(readFileSync('test/e2e/accept.py', 'utf8'))![1].split(',').map((x) => x.trim()).filter(Boolean), runs = [...readFileSync('.github/workflows/tests.yml', 'utf8').matchAll(/browser: (\w+), tests: ([a-z ]+) \}/g)].map((m) => ({ browser: m[1], tests: m[2].trim().split(/\s+/) }));
test('every journey runs once in Chromium, in one of the halves', () => { const got = runs.filter((r) => r.browser === 'chromium').flatMap((r) => r.tests); assert.deepEqual([...got].sort(), [...all].sort()); });
test('what is asked of the engine of Safari is there', () => { for (const r of runs.filter((x) => x.browser === 'webkit')) assert.deepEqual(r.tests.filter((t) => !all.includes(t)), []); });
