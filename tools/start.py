"""Photographs the opening screen of the built app at the size of every iPhone, for static/start. Run it after npm run build, then build once more.
   python3 tools/start.py        needs playwright"""
import os, re
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'; H = open(R + 'dist/pwa/index.html', encoding='utf8').read(); os.makedirs(R + 'static/start', exist_ok=True)
P = R + 'dist/pwa/start-only.html'; open(P, 'w', encoding='utf8').write(H.replace('<script src="app.js" defer></script>', '').replace('<link rel="manifest" href="manifest.webmanifest">', ''))
S = sorted(set(tuple(map(int, m)) for m in re.findall(r'device-width:(\d+)px\) and \(device-height:(\d+)px\) and \(-webkit-device-pixel-ratio:(\d)\)', H)))
with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--allow-file-access-from-files'])
    for w, h, r in S:
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=r); g = c.new_page(); g.goto('file://' + P); g.wait_for_timeout(400); g.screenshot(path=f'{R}static/start/{w * r}x{h * r}.jpg', type='jpeg', quality=80); c.close()
    b.close()
os.remove(P); print(len(S), 'pictures')
