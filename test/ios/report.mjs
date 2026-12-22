/* Prints what the app measured on the simulated iPhone, for the log, the summary page and the annotations of the build. node test/ios/report.mjs first.json second.json */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
let bad = 0; const lines = [];
for (const [i, f] of process.argv.slice(2).entries()) {
  const R = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : [{ what: 'no answer from the app', ok: false, value: f }]; lines.push(i ? 'Second start' : 'First start');
  for (const r of R) { if (!r.ok) bad++; lines.push((r.ok ? 'ok    ' : 'FAIL  ') + r.what + (r.value == null ? '' : ': ' + (typeof r.value === 'string' ? r.value : JSON.stringify(r.value))) + (r.ms > 1500 ? ' (' + (r.ms / 1000).toFixed(1) + ' s)' : '')); }
}
const text = lines.join('\n'); console.log(text); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, '```\n' + text + '\n```\n');
if (process.env.GITHUB_ACTIONS) console.log(`::${bad ? 'error' : 'notice'} title=Simulated iPhone::` + text.replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A'));
process.exit(bad ? 1 : 0);
