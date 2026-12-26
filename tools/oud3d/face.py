# The face: spruce, book-matched, with its inlays. Colour, roughness and height as pictures. 1 cm = Q pixels.
import numpy as np, cairocffi as c, sys
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from shape import *
Q = 86; WX, WY = 39.0, 50.0; NX, NYp = int(WX*Q), int(WY*Q); rng = np.random.default_rng(7)
def noise(ny, nx, sy, sx, seed):  # smooth noise with its own length in each direction (pixels)
    r = np.random.default_rng(seed); h, w = max(4, int(ny/sy)+4), max(4, int(nx/sx)+4); g = r.standard_normal((h, w)); yy, xx = np.linspace(1, h-3, ny), np.linspace(1, w-3, nx); Y, X = np.meshgrid(yy, xx, indexing='ij'); return map_coordinates(g, [Y, X], order=3, mode='nearest').astype(np.float32)
xs = (np.arange(NX)+.5)/Q - WX/2; ys = (np.arange(NYp)+.5)/Q - .5
# one half of the board: year rings, close together at the joint and wider towards the edge
pos, amp, x = [], [], 0.03
while x < 20.5: s = (0.085 + 0.13*(x/18)**1.3) * (1 + 0.28*rng.standard_normal()*.7); s = max(.045, s); pos.append(x); amp.append(np.clip(rng.gamma(3.2, .22), .15, 1.4)); x += s
pos = np.array(pos); amp = np.array(amp); u = np.linspace(-.6, 20.4, 21*1400); prof = np.zeros_like(u)
for i, (p, a) in enumerate(zip(pos, amp)):
    gap = (pos[i]-pos[i-1]) if i else .09; rise = gap*.62; m = (u > p-rise) & (u <= p); prof[m] = np.maximum(prof[m], a*((u[m]-(p-rise))/rise)**2.4); m = (u > p) & (u < p+gap*.16); prof[m] = np.maximum(prof[m], a*(1-(u[m]-p)/(gap*.16)))
prof = gaussian_filter1d(prof, 6)
halfN = NX//2 + 1
warp = .10*noise(NYp, halfN, 16*Q, 12*Q, 3) + .022*noise(NYp, halfN, 4*Q, 6*Q, 4) + .006*noise(NYp, halfN, 1.2*Q, 3*Q, 5)
ax = np.abs(xs[NX-halfN:])[None, :] + warp*np.clip(np.abs(xs[NX-halfN:])/2.5, .12, 1)[None, :]
G = np.interp(ax, u, prof).astype(np.float32); G = G*(1 + .22*noise(NYp, halfN, 7*Q, 1.2*Q, 6))
ray = noise(NYp, halfN, .05*Q, .55*Q, 8)*np.clip(noise(NYp, halfN, 2.6*Q, 3.4*Q, 9)*.7+.35, 0, 1); fib = noise(NYp, halfN, 1.8*Q, .02*Q, 10); tone = noise(NYp, halfN, 9*Q, 5*Q, 11)
def full(a): return np.concatenate([a[:, ::-1][:, :NX-halfN], a], 1)
G, ray, fib, tone = map(full, (G, ray, fib, tone))
lin = lambda h: (np.array([int(h[i:i+2], 16) for i in (1, 3, 5)])/255.)**2.2
early, late, warm = lin('#EDB468'), lin('#8C4714'), lin('#DE8C36')
k = np.clip(G*.62, 0, 1)[..., None]; col = early*(1-k) + late*k; w = np.clip(.5+.42*tone, 0, 1)[..., None]*.42; col = col*(1-w) + (col*warm/early)*w; col *= (1 + .045*ray + .03*fib)[..., None]
# older varnish is darker towards the edge
X, Y = np.meshgrid(xs, ys); hw = half(np.clip(Y, 0.02, LB)); e = np.clip((hw-np.abs(X)), 0, 9); e = np.minimum(e, np.clip(Y, 0, 9)*1.1+.3); shade = .60 + .40*(1-np.exp(-(e/3.1)**1.15)); col = col*shade[..., None]**np.array([.85, 1.05, 1.35])
img = np.clip(col, 0, 1)**(1/2.2); del col
buf = np.zeros((NYp, NX, 4), np.uint8); buf[..., 2], buf[..., 1], buf[..., 0], buf[..., 3] = [np.clip(img[..., i]*255+.5, 0, 255).astype(np.uint8) for i in range(3)] + [255]
buf = buf[::-1].copy()   # the picture has its first line at the top, the tail of the oud is at the bottom
s = c.ImageSurface(c.FORMAT_ARGB32, NX, NYp, memoryview(buf.reshape(-1)), NX*4); x = c.Context(s); x.translate(NX/2, NYp-.5*Q); x.scale(Q, -Q)
hs = c.ImageSurface(c.FORMAT_ARGB32, NX, NYp); h = c.Context(hs); h.set_source_rgb(.5, .5, .5); h.paint(); h.translate(NX/2, NYp-.5*Q); h.scale(Q, -Q)   # height of the inlays
rs = c.ImageSurface(c.FORMAT_ARGB32, NX, NYp); rr = c.Context(rs); rr.set_source_rgb(.42, .42, .42); rr.paint(); rr.translate(NX/2, NYp-.5*Q); rr.scale(Q, -Q)
hexc = lambda v: tuple(int(v[i:i+2], 16)/255 for i in (1, 3, 5)); EB, MP, PE, RW, BR = hexc('#17100C'), hexc('#EAD3A2'), hexc('#EFE8DA'), hexc('#5A2616'), hexc('#7A4522')
def poly(cx, P): cx.move_to(*P[0]); [cx.line_to(*p) for p in P[1:]]; cx.close_path()
def band(off, wid, colr, rough=.3):
    A = line(700, off); B = line(700, off+wid)
    for cx, col_ in ((x, colr), (rr, (rough,)*3)): cx.new_path(); cx.set_fill_rule(c.FILL_RULE_EVEN_ODD); poly(cx, A); poly(cx, B); cx.set_source_rgb(*col_); cx.fill()
def mosaic(P, wid, step, light=PE, dark=EB):
    """A strip of small lozenges of mother-of-pearl on dark wood along a closed path of points."""
    P = np.asarray(P); d = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[P, P[:1]], axis=0).T))]; n = int(round(d[-1]/step)); t = np.arange(n)*d[-1]/n; Pc = np.r_[P, P[:1]]; px = np.interp(t, d, Pc[:, 0]); py = np.interp(t, d, Pc[:, 1]); qx = np.interp((t+.02) % d[-1], d, Pc[:, 0]); qy = np.interp((t+.02) % d[-1], d, Pc[:, 1]); r = np.random.default_rng(3)
    for i in range(n):
        tx, ty = qx[i]-px[i], qy[i]-py[i]; L = np.hypot(tx, ty) or 1; tx, ty = tx/L, ty/L; nx_, ny_ = -ty, tx; a, b = step*.47, wid*.46; pts = [(px[i]+tx*a, py[i]+ty*a), (px[i]+nx_*b, py[i]+ny_*b), (px[i]-tx*a, py[i]-ty*a), (px[i]-nx_*b, py[i]-ny_*b)]; v = .86+.16*r.random(); hue = r.random()*.06-.03
        x.new_path(); poly(x, pts); x.set_source_rgb(min(1, light[0]*v+hue*.5), min(1, light[1]*v), min(1, light[2]*v-hue)); x.fill(); rr.new_path(); poly(rr, pts); rr.set_source_rgb(.16, .16, .16); rr.fill()
band(-.05, .30, EB); band(.25, .07, MP); band(.32, .06, EB); band(.38, .40, RW); mosaic(line(1500, .58), .36, .42); band(.78, .06, EB); band(.84, .07, MP); band(.91, .05, EB)
def disc(cx_, cy_, r0, r1, colr, rough=.3):
    for cx, col_ in ((x, colr), (rr, (rough,)*3)): cx.new_path(); cx.arc(cx_, cy_, r1, 0, 2*np.pi); cx.new_sub_path(); cx.arc_negative(cx_, cy_, r0, 2*np.pi, 0); cx.set_source_rgb(*col_); cx.fill()
def roseinlay(cx_, cy_, R, k):
    disc(cx_, cy_, R*.99, R+.14*k, EB); disc(cx_, cy_, R+.14*k, R+.21*k, MP); disc(cx_, cy_, R+.21*k, R+.27*k, EB); disc(cx_, cy_, R+.27*k, R+.75*k, RW); a = np.linspace(0, 2*np.pi, 720, endpoint=False); rm = R+.51*k; mosaic(np.stack([cx_+rm*np.cos(a), cy_+rm*np.sin(a)], 1), .43*k, .50*k); disc(cx_, cy_, R+.75*k, R+.81*k, EB); disc(cx_, cy_, R+.81*k, R+.88*k, MP); disc(cx_, cy_, R+.88*k, R+1.02*k, EB)
roseinlay(0, YR, RR, 1.0); [roseinlay(v*XS, YS, RS, .72) for v in (-1, 1)]
# the guard under the stroke: a leaf of dark wood with a thin light edge
def leaf(cx, k, yc=20.1, L=6.6, wd=2.3):
    cx.new_path(); top, bot = yc+L*.56*k, yc-L*.44*k; w_ = wd*k; cx.move_to(0, top); cx.curve_to(w_*.35, top-1.0, w_*1.18, yc+.9, w_*1.0, yc-.3); cx.curve_to(w_*.85, yc-1.7, w_*.28, bot+.55, 0, bot); cx.curve_to(-w_*.28, bot+.55, -w_*.85, yc-1.7, -w_*1.0, yc-.3); cx.curve_to(-w_*1.18, yc+.9, -w_*.35, top-1.0, 0, top); cx.close_path()
for kk, colr in ((1.0, EB), (.955, MP), (.925, EB)): leaf(x, kk); x.set_source_rgb(*colr); x.fill()
leaf(x, .90); g = c.LinearGradient(-2, 0, 2, 0); [g.add_color_stop_rgb(p, *hexc(v)) for p, v in ((0, '#4A2012'), (.3, '#7A3A1E'), (.52, '#5B2917'), (.75, '#84431F'), (1, '#4A2012'))]; x.set_source(g); x.fill(); leaf(rr, 1.0); rr.set_source_rgb(.22, .22, .22); rr.fill()
s.flush(); hs.flush(); rs.flush()
out = np.frombuffer(s.get_data(), np.uint8).reshape(NYp, NX, 4)[..., :3][..., ::-1]; R_ = np.frombuffer(rs.get_data(), np.uint8).reshape(NYp, NX, 4)[..., 0]
import cv2; cv2.imwrite('face_col.png', out[..., ::-1]); wood = (R_ > 95) & (R_ < 120); g2 = G[::-1]; ruf = R_.astype(np.float32); ruf[wood] += np.clip(g2[wood], 0, 1)*-22; cv2.imwrite('face_rough.png', np.clip(ruf, 0, 255).astype(np.uint8)); bump = 128 + np.where(wood, g2*26 + ray[::-1]*3, 20); cv2.imwrite('face_bump.png', np.clip(bump, 0, 255).astype(np.uint8)); cv2.imwrite('face_small.jpg', cv2.resize(out[..., ::-1], None, fx=.27, fy=.27, interpolation=cv2.INTER_AREA)); print(out.shape)
