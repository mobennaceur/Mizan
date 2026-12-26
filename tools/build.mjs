/* Builds the app from one source into: dist/pwa (installable web app, also served by the server and packed into the iPhone app) and dist/artifact (the copy inside Claude). */
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const root = new URL('..', import.meta.url).pathname, V = JSON.parse(readFileSync(root + 'package.json', 'utf8')).version, dev = process.argv.includes('--dev'); process.chdir(root);
const html = (kind) => `<!DOCTYPE html>
<html lang="ar" dir="rtl" data-app="${kind}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>ميزان</title>
<meta name="description" content="ميزان: مدرب العود. موالف ومترونوم وإيقاعات ومشغل نوتات وتحليل للعزف.">
<meta name="claude:search" content="ميزان: منصة عربية لتعلم العود. حساب خاص، مكتبة نوتات مصنّفة، قارئ نوتة من صورة أو PDF أو MusicXML أو MIDI، خط أخضر يتبع العزف على النوتة، تقييم فيديو العزف مع تعليم الأخطاء، مدرب وخطة أسبوعية وتمارين بمعايير إتقان، نافذة مقامات تفاعلية، موالف ومترونوم وإيقاعات مشرقية ومغاربية.">
<meta name="theme-color" content="#0A2B33">
${kind === 'artifact' ? '<script>' + THEME + '</script>' : '<script src="theme.js"></script>'}
${kind === 'pwa' ? `<link rel="manifest" href="manifest.webmanifest">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="ميزان">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<link rel="icon" href="icons/icon-192.png">
` : ''}<link rel="stylesheet" href="app.css">
<style>#splash{position:fixed;inset:0;display:grid;place-items:center;background:radial-gradient(90% 60% at 50% 42%,rgba(74,188,196,.32),transparent 70%),#0A2B33 url(img/wall.webp) center/118px;z-index:99}#splash>div{display:grid;justify-items:center;gap:26px}#splash img{width:148px;height:148px;border-radius:33px;box-shadow:0 24px 60px -18px rgba(0,0,0,.8)}#splash svg{width:150px}</style>
</head>
<body>
<div id="splash">${splash}</div>
<div id="app"></div>
<script src="app.js" defer></script>
</body>
</html>
`;
/* Chooses day or night before the first picture, so the page does not flash. A file of its own where the server forbids scripts inside the page. */
const THEME = 'try{var t=localStorage.getItem("mizan.theme")||"auto";document.documentElement.dataset.theme=t==="auto"?(matchMedia("(prefers-color-scheme: dark)").matches?"night":"day"):t}catch(e){}';
const brand = readFileSync('app/ui/brand.ts', 'utf8'), get = (n) => JSON.parse(new RegExp('export const ' + n + ' = (".*?");\\n').exec(brand)[1]), splash = `<div><img src="icons/icon-512.png" alt=""><svg viewBox="${get('WORD_VB')}" role="img" aria-label="ميزان"><path fill="#F3C473" d="${get('WORD')}"/></svg></div>`;
const PACKED = ['preact', '@preact/signals', '@preact/signals-core', 'fflate', '@capacitor/core']; // what app.js holds besides our own code
const list = (d, b = '') => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? list(join(d, f), b + f + '/') : [b + f]));
for (const kind of ['pwa', 'artifact', 'ios']) {
  const out = 'dist/' + kind; rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); const common = { bundle: true, minify: !dev, target: ['safari16.4', 'chrome110'], format: 'iife', charset: 'utf8', legalComments: 'none', define: { 'process.env.NODE_ENV': '"production"', __VERSION__: JSON.stringify(V), __KIND__: JSON.stringify(kind) }, jsx: 'automatic', jsxImportSource: 'preact' };
  await build({ ...common, entryPoints: ['app/main.tsx'], outfile: out + '/app.js' }); await build({ ...common, entryPoints: ['app/worker.ts'], outfile: out + '/worker.js' }); await build({ entryPoints: ['app/styles/app.css'], outfile: out + '/app.css', bundle: true, minify: !dev, external: ['*.woff2', '*.webp', '*.svg'], charset: 'utf8' });
  for (const d of ['fonts', 'img', 'icons', 'reader', 'piano', 'drums']) if (existsSync('static/' + d)) cpSync('static/' + d, out + '/' + d, { recursive: true }); for (const d of ['pdf', 'vision']) if (existsSync('static/' + d)) cpSync('static/' + d, out + '/' + d, { recursive: true });
  if (kind !== 'artifact') { cpSync('static/licenses', out + '/licenses', { recursive: true }); writeFileSync(out + '/licenses/packages.txt', PACKED.map((n) => { const d = 'node_modules/' + n + '/', f = readdirSync(d).find((x) => /^licen[sc]e/i.test(x)); return '== ' + n + ' ' + JSON.parse(readFileSync(d + 'package.json', 'utf8')).version + '\n\n' + (f ? readFileSync(d + f, 'utf8') : JSON.parse(readFileSync(d + 'package.json', 'utf8')).license) + '\n'; }).join('\n')); }
  if (kind !== 'artifact') writeFileSync(out + '/theme.js', THEME); writeFileSync(out + '/index.html', html(kind)); if (kind !== 'pwa') continue;
  writeFileSync(out + '/manifest.webmanifest', JSON.stringify({ id: './', name: 'ميزان: مدرب العود', short_name: 'ميزان', description: 'مكتبة نوتات، وخط أخضر يتبع عزفك، وتقييم فيديو العزف، وخطة تدريب، ومقامات وإيقاعات', lang: 'ar', dir: 'rtl', start_url: './#/home', scope: './', display: 'standalone', background_color: '#0A2B33', theme_color: '#0A2B33', categories: ['music', 'education'], icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icons/icon-512-mask.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 1));
  const all = list(out).filter((f) => !/^(vision|licenses)\//.test(f)), KEEP = all.filter((f) => f.startsWith('piano/')), files = all.filter((f) => !KEEP.includes(f)), h = createHash('sha256'); files.forEach((f) => h.update(readFileSync(join(out, f)))); const key = 'mizan-' + V + '-' + h.digest('hex').slice(0, 10);
  writeFileSync(out + '/sw.js', readFileSync('app/sw.js', 'utf8').replace('__KEY__', key).replace('__FILES__', JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')])).replace('__KEEP__', JSON.stringify(KEEP)));
}
console.log('built', V, 'app.js', (statSync('dist/pwa/app.js').size / 1024).toFixed(0) + ' KB', 'worker', (statSync('dist/pwa/worker.js').size / 1024).toFixed(0) + ' KB', 'css', (statSync('dist/pwa/app.css').size / 1024).toFixed(0) + ' KB');
