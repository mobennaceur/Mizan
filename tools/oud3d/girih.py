# The wall behind: the eight-pointed star and the cross, in low relief; one tile that repeats.
import numpy as np, cv2, math
from shapely.geometry import Polygon
from shapely.ops import unary_union
S = 1536; m = np.zeros((3*S, 3*S), np.uint8)
def star(r): q = lambda a0: Polygon([(r*math.cos(a0+i*math.pi/2), r*math.sin(a0+i*math.pi/2)) for i in range(4)]); return unary_union([q(0), q(math.pi/4)])
def put(P, w):
    for i in range(-1, 4):
        for j in range(-1, 4):
            g = P.buffer(w/2, join_style=2).difference(P.buffer(-w/2, join_style=2)); A = np.array(g.exterior.coords); p = lambda A: np.round((A+[i+.5, j+.5])*S*16).astype(np.int32); cv2.fillPoly(m, [p(A)]+[p(np.array(k.coords)) for k in g.interiors], 255, cv2.LINE_AA, 4)
put(star(.5), .034); put(star(.30), .016); put(star(.115), .014)
t = (m > 127).astype(np.uint8); d = cv2.distanceTransform(t, cv2.DIST_L2, 5); h = np.clip(d/15, 0, 1); h = h*h*(3-2*h); h = cv2.GaussianBlur(h, (0, 0), 2.0)
cv2.imwrite('girih.png', (h[S:2*S, S:2*S]*65535).astype(np.uint16)); cv2.imwrite('girih_s.png', cv2.resize((h[:2*S, :2*S]*255).astype(np.uint8), (600, 600), interpolation=cv2.INTER_AREA))
