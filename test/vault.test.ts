/* Accounts, encryption and archives, without a browser. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Shut, blobOf, cleanCode, freshKey, newCode, openKey, readText, sealFile, sealText, sessionKey, wrapKey } from '../app/data/vault.ts';
import { unzip, zip } from '../app/data/zip.ts';
const bytes = (n: number, s = 1) => { const y = new Uint8Array(n); let a = s; for (let i = 0; i < n; i++) { a = (a * 48271) % 2147483647; y[i] = a; } return y; }, same = async (a: Blob, b: Blob) => Buffer.compare(Buffer.from(await a.arrayBuffer()), Buffer.from(await b.arrayBuffer())) === 0;
test('the password and the recovery code open the same key, anything else opens nothing', async () => {
  const raw = freshKey(), code = newCode(), a = await wrapKey(raw, 'كلمة مرور طويلة', 2000), b = await wrapKey(raw, cleanCode(code), 2000); assert.deepEqual(await openKey(a, 'كلمة مرور طويلة'), raw); assert.equal(await openKey(a, 'كلمة مرور طويله'), null); assert.deepEqual(await openKey(b, cleanCode(code.toLowerCase().replace(/-/g, ' '))), raw); assert.match(code, /^([A-Z2-9]{5}-){4}[A-Z2-9]{5}$/); assert.notEqual(newCode(), code);
});
test('a record and its files are readable only with their key and in their own place', async () => {
  const k = await sessionKey(freshKey()), other = await sessionKey(freshKey()), s = await sealText(k, { a: 'سر' }, 'pieces/p1'); assert.deepEqual(await readText(k, s, 'pieces/p1'), { a: 'سر' }); await assert.rejects(readText(other, s, 'pieces/p1')); await assert.rejects(readText(k, s, 'pieces/p2'));
  for (const n of [1000, 17 * 1048576]) { const f = new File([bytes(n)], 'take.mov', { type: 'video/quicktime' }), z = await sealFile(k, f, 't'), sh = new Shut(z, k, 't'); assert.equal(sh.size, n); const back = await blobOf(sh); assert.ok(await same(back, f)); assert.equal(back.type, 'video/quicktime'); await assert.rejects(new Shut(z, other, 't').open()); if (n > 1e6) { const head = new Uint8Array(await new Blob([z.head!]).arrayBuffer()).subarray(12, 60); assert.notDeepEqual(head, bytes(n).subarray(0, 48)); } }
});
test('the exported ZIP is read back byte for byte, and by the system tools', async () => {
  const F = [{ name: 'mizan.json', data: new Blob(['{"app":"mizan"}']) }, { name: 'films/فيديو أول.mov', data: new Blob([bytes(5 * 1048576 + 17, 7)]), ts: Date.UTC(2026, 11, 22) }, { name: 'sheets/empty.txt', data: new Blob([]) }], z = await zip(F), m = await unzip(z); assert.deepEqual([...m.keys()], F.map((f) => f.name)); for (const f of F) assert.ok(await same(m.get(f.name)!, f.data), f.name); await assert.rejects(unzip(new Blob([bytes(4000)])), /أرشيف/);
  const { writeFileSync, mkdtempSync, readFileSync } = await import('node:fs'), { execFileSync } = await import('node:child_process'), dir = mkdtempSync('/tmp/mz-'); writeFileSync(dir + '/a.zip', Buffer.from(await z.arrayBuffer())); let ok = true; try { execFileSync('python3', ['-I', '-c', 'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; z.extractall(sys.argv[2])', dir + '/a.zip', dir + '/out']); } catch (e: any) { if (e.code === 'ENOENT') ok = false; else throw e; } if (ok) assert.equal(readFileSync(dir + '/out/films/فيديو أول.mov').length, 5 * 1048576 + 17);
});
