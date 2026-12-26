# The bowl: strips of dark and light wood along its length, with a thin bright line between them. u runs across the ribs, v along them.
import numpy as np, cv2
from scipy.ndimage import map_coordinates, gaussian_filter1d
NR = 21; PX = 150; NX, NY = NR*PX, 3600; rng = np.random.default_rng(12)
lin = lambda h: (np.array([int(h[i:i+2], 16) for i in (1, 3, 5)])/255.)**2.2
def noise(ny, nx, sy, sx, seed): r = np.random.default_rng(seed); h, w = max(4, int(ny/sy)+4), max(4, int(nx/sx)+4); g = r.standard_normal((h, w)); Y, X = np.meshgrid(np.linspace(1, h-3, ny), np.linspace(1, w-3, nx), indexing='ij'); return map_coordinates(g, [Y, X], order=3, mode='nearest').astype(np.float32)
A = (lin('#6A3A1E'), lin('#3C1E10'), lin('#8F5630')); B = (lin('#B9702F'), lin('#7E431A'), lin('#D89A52')); col = np.zeros((NY, NX, 3), np.float32); bump = np.full((NY, NX), .5, np.float32)
for i in range(NR):
    m, d, l = B if i % 2 else A; w = noise(NY, PX, 520, 60, 100+i)*7 + noise(NY, PX, 150, 40, 200+i)*2.2; xx = np.arange(PX)[None, :] + w; f = 1/rng.uniform(7, 12); off = rng.uniform(0, 100); g = .5+.5*np.sin(2*np.pi*f*(xx+off) + 1.3*np.sin(2*np.pi*f*.23*(xx+off))); g = g**1.7
    por = noise(NY, PX, 26, 1.5, 300+i); por = np.clip(por-1.15, 0, 1); fig = noise(NY, PX, 34, 90, 400+i)*np.clip(noise(NY, PX, 700, 200, 500+i)*.6+.6, 0, 1.2); t = np.clip(.5+.35*noise(NY, PX, 900, 120, 600+i), 0, 1)[..., None]
    c = m*(1-g[..., None]*.62) + d*g[..., None]*.62; c = c*(1-t*.45) + l*t*.45*(1-.4*g[..., None]); c = c*(1+.16*fig)[..., None]*(1-.6*por)[..., None]*rng.uniform(.9, 1.12); col[:, i*PX:(i+1)*PX] = c; bump[:, i*PX:(i+1)*PX] = .5-.25*por-.05*g
MP, EB = lin('#D9B678'), lin('#140C08')
for i in range(NR+1):
    a = i*PX
    for lo, hi, c in ((-7, -4, EB), (-4, 4, MP), (4, 7, EB)): s, e = max(0, a+lo), max(0, min(NX, a+hi)); col[:, s:e] = c
cv2.imwrite('ribs_col.png', (np.clip(col, 0, 1)**(1/2.2)*255+.5).astype(np.uint8)[..., ::-1]); cv2.imwrite('ribs_bump.png', (bump*255).astype(np.uint8)); cv2.imwrite('ribs_small.jpg', cv2.resize((np.clip(col, 0, 1)**(1/2.2)*255).astype(np.uint8)[..., ::-1], (1050, 800), interpolation=cv2.INTER_AREA))
