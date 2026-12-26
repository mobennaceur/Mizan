"""Puts the finished pictures where the app takes them from: icons in every size, headings as WebP, and the first screen of the iPhone app."""
import cv2, os, numpy as np
from PIL import Image
# A new name for each new icon: the phone keeps the picture of an address it knows.
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + '/'; I = R + 'static/icons/'; W = R + 'static/img/'; X = R + 'ios/App/App/Assets.xcassets/'
def small(im, n, k): o = cv2.resize(im, (n, n), interpolation=cv2.INTER_AREA); return cv2.addWeighted(o, 1 + k, cv2.GaussianBlur(o, (0, 0), .7), -k, 0)
def png(p, im): cv2.imwrite(p, im, [cv2.IMWRITE_PNG_COMPRESSION, 9])
def webp(n, im, q=84): cv2.imwrite(W + n + '.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q])
big, mask = cv2.imread('icon.png'), cv2.imread('mask.png')
for n, k in ((180, .35), (192, .35), (512, .18)): png(I + f'oud-{n}.png', small(big, n, k))
png(I + 'oud-512-mask.png', small(mask, 512, .18)); png(X + 'AppIcon.appiconset/AppIcon-512@2x.png', small(big, 1024, .1))
webp('oud', small(big, 480, .2), 86); webp('wall', cv2.resize(cv2.imread('tile.png'), (354, 354), interpolation=cv2.INTER_AREA))
for n in ('home', 'home-wide', 'gate-wide'): webp(n, cv2.imread(n + '.png'))
webp('gate', cv2.imread('gate.png')[:1052])
# the opening screen, in the page and in the iPhone app: the light at the edges falls away to a plain wall, so that any shape of screen may cut it
s = cv2.imread('splash.png').astype(np.float32); n = s.shape[0]; y, x = np.mgrid[0:n, 0:n]; a = np.clip((np.hypot(x - n / 2, y - n / 2) / n - .30) / .26, 0, 1); a = (a * a * (3 - 2 * a))[..., None]
s = s * (1 - a) + np.array([0x2C, 0x24, 0x07], np.float32) * a; webp('start', np.clip(s, 0, 255).astype(np.uint8), 80); s = np.clip(cv2.resize(s, (2732, 2732), interpolation=cv2.INTER_CUBIC), 0, 255).astype(np.uint8)
q = Image.fromarray(s[..., ::-1]).quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
for f in ('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'): q.save(X + 'Splash.imageset/' + f, optimize=True)
