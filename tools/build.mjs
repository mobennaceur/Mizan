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
<link rel="apple-touch-icon" href="icons/oud-180.png">
<link rel="icon" href="icons/oud-192.png">
${START}
` : ''}<link rel="stylesheet" href="app.css">
<style>${SPLASH}</style>
</head>
<body>
<div id="splash">${splash}</div>
<div id="app"></div>
<script src="app.js" defer></script>
</body>
</html>
`;
/* The opening screen: the oud on its wall with the name under it. The iPhone shows a photograph of this same screen (static/start, made by tools/start.py) until the page is there, so the one passes into the other unseen. */
const SPLASH = '#splash{--s:min(191vw,150vh);position:fixed;inset:0;z-index:99;background:#07242C url(img/start.webp) center/var(--s) no-repeat;transition:opacity .4s}#splash.off{opacity:0;pointer-events:none}#splash svg{position:absolute;left:50%;top:calc(50% + var(--s)*.255);width:calc(var(--s)*.17);transform:translateX(-50%)}#splash div{position:absolute;inset:auto 24px calc(28px + env(safe-area-inset-bottom,0px));max-width:420px;margin:0 auto;display:grid;gap:12px;text-align:center;color:#F6F0E4}#splash button{min-height:50px;border-radius:14px;background:#E9AC4E;color:#221303;font-weight:600}';
const PHONES = [[440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3], [414, 896, 2], [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2]];
const START = PHONES.map(([w, h, r]) => `<link rel="apple-touch-startup-image" media="(device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:${r}) and (orientation:portrait)" href="start/${w * r}x${h * r}.jpg">`).join('\n');
/* Chooses day or night before the first picture, so the page does not flash. A file of its own where the server forbids scripts inside the page. */
const THEME = 'try{var t=localStorage.getItem("mizan.theme")||"auto";document.documentElement.dataset.theme=t==="auto"?(matchMedia("(prefers-color-scheme: dark)").matches?"night":"day"):t}catch(e){}'
  // whatever keeps the app from coming up, nobody is left before a picture: after twelve seconds it says so, and one touch opens it anew
  + 'setTimeout(function(){var s=document.getElementById("splash");if(!s||s.className)return;var d=document.createElement("div"),p=document.createElement("p"),b=document.createElement("button");p.textContent="لم يفتح ميزان بعد. محفوظاتك في مكانها.";b.type="button";b.textContent="أعد فتح ميزان";b.onclick=function(){location.reload()};d.appendChild(p);d.appendChild(b);s.appendChild(d)},12000)';
const brand = readFileSync('app/ui/brand.ts', 'utf8'), get = (n) => JSON.parse(new RegExp('export const ' + n + ' = (".*?");\\n').exec(brand)[1]), splash = `<svg viewBox="${get('WORD_VB')}" role="img" aria-label="ميزان"><path fill="#F3C473" d="${get('WORD')}"/></svg>`;
const PACKED = ['preact', '@preact/signals', '@preact/signals-core', 'fflate', '@capacitor/core']; // what app.js holds besides our own code
const list = (d, b = '') => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? list(join(d, f), b + f + '/') : [b + f]));
/* Where the accounts live. Written once in cloud/address.json, when the service has been set up; empty means that every account stays on its device. */
const CLOUD = process.env.MIZAN_CLOUD ?? JSON.parse(readFileSync('cloud/address.json', 'utf8')).url;
for (const kind of ['pwa', 'artifact', 'ios']) {
  const out = 'dist/' + kind; rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); const common = { bundle: true, minify: !dev, target: ['safari16.4', 'chrome110'], format: 'iife', charset: 'utf8', legalComments: 'none', define: { 'process.env.NODE_ENV': '"production"', __VERSION__: JSON.stringify(V), __KIND__: JSON.stringify(kind), __CLOUD__: JSON.stringify(kind === 'artifact' ? '' : CLOUD) }, jsx: 'automatic', jsxImportSource: 'preact' };
  await build({ ...common, entryPoints: ['app/main.tsx'], outfile: out + '/app.js' }); await build({ ...common, entryPoints: ['app/worker.ts'], outfile: out + '/worker.js' }); await build({ entryPoints: ['app/styles/app.css'], outfile: out + '/app.css', bundle: true, minify: !dev, external: ['*.woff2', '*.webp', '*.svg'], charset: 'utf8' });
  for (const d of ['fonts', 'img', 'icons', 'reader', 'piano', 'drums', 'library']) if (existsSync('static/' + d)) cpSync('static/' + d, out + '/' + d, { recursive: true }); for (const d of ['pdf', 'vision', 'ocr']) if (existsSync('static/' + d)) cpSync('static/' + d, out + '/' + d, { recursive: true });
  if (kind !== 'artifact') { cpSync('static/licenses', out + '/licenses', { recursive: true }); writeFileSync(out + '/licenses/packages.txt', PACKED.map((n) => { const d = 'node_modules/' + n + '/', f = readdirSync(d).find((x) => /^licen[sc]e/i.test(x)); return '== ' + n + ' ' + JSON.parse(readFileSync(d + 'package.json', 'utf8')).version + '\n\n' + (f ? readFileSync(d + f, 'utf8') : JSON.parse(readFileSync(d + 'package.json', 'utf8')).license) + '\n'; }).join('\n')); }
  if (kind === 'pwa' && existsSync('static/start')) cpSync('static/start', out + '/start', { recursive: true });
  if (kind !== 'artifact') writeFileSync(out + '/theme.js', THEME); writeFileSync(out + '/index.html', html(kind)); if (kind !== 'pwa') continue;
  writeFileSync(out + '/manifest.webmanifest', JSON.stringify({ id: './', name: 'ميزان: مدرب العود', short_name: 'ميزان', description: 'مكتبة نوتات، وخط أخضر يتبع عزفك، وتقييم فيديو العزف، وخطة تدريب، ومقامات وإيقاعات', lang: 'ar', dir: 'rtl', start_url: './#/home', scope: './', display: 'standalone', background_color: '#0A2B33', theme_color: '#0A2B33', categories: ['music', 'education'], icons: [{ src: 'icons/oud-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/oud-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icons/oud-512-mask.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 1));
  const all = list(out).filter((f) => !/^(vision|ocr|licenses|start)\//.test(f)), KEEP = all.filter((f) => f.startsWith('piano/')), files = all.filter((f) => !KEEP.includes(f)), h = createHash('sha256'); files.forEach((f) => h.update(readFileSync(join(out, f)))); const key = 'mizan-' + V + '-' + h.digest('hex').slice(0, 10);
  writeFileSync(out + '/sw.js', readFileSync('app/sw.js', 'utf8').replace('__KEY__', key).replace('__FILES__', JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')])).replace('__KEEP__', JSON.stringify(KEEP)));
}
console.log('built', V, 'app.js', (statSync('dist/pwa/app.js').size / 1024).toFixed(0) + ' KB', 'worker', (statSync('dist/pwa/worker.js').size / 1024).toFixed(0) + ' KB', 'css', (statSync('dist/pwa/app.css').size / 1024).toFixed(0) + ' KB');
