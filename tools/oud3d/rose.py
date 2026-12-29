# The carved roses: a star of twelve in a ring of petals, as one connected piece of wood with holes.
import numpy as np, json, sys
from shapely.geometry import LineString, Point, Polygon, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity
def circle(r, n=180): a = np.linspace(0, 2*np.pi, n, endpoint=False); return np.stack([r*np.cos(a), r*np.sin(a)], 1)
def ring(r, w): return Point(0,0).buffer(r+w/2, 64).difference(Point(0,0).buffer(r-w/2, 64))
def star(n, k, r, w, rot=0.0):
    a = rot + np.arange(n)*2*np.pi/n; P = np.stack([r*np.cos(a), r*np.sin(a)], 1); return unary_union([LineString([P[i], P[(i+k)%n]]).buffer(w/2, cap_style=2, join_style=1) for i in range(n)])
def petals(n, r0, r1, wid, w, rot=0.0):
    out = []
    for i in range(n):
        a = rot + i*2*np.pi/n; t = np.linspace(0, 1, 40); x = r0 + (r1-r0)*t; y = wid*np.sin(np.pi*t**0.85); L = np.concatenate([np.stack([x, y], 1), np.stack([x[::-1], -y[::-1]], 1)]); c, s = np.cos(a), np.sin(a); L = L @ np.array([[c, s], [-s, c]]); out.append(LineString(np.concatenate([L, L[:1]])).buffer(w/2, join_style=1))
    return unary_union(out)
def big(R):
    w = 0.028*R; g = [ring(0.965*R, 0.09*R), ring(0.30*R, 0.05*R), ring(0.635*R, 0.032*R), star(12, 5, 0.95*R, w*1.25), star(12, 4, 0.95*R, w*1.1, np.pi/12), petals(12, 0.64*R, 0.94*R, 0.085*R, w*1.1, np.pi/12), petals(12, 0.30*R, 0.63*R, 0.062*R, w, 0), petals(8, 0.05*R, 0.285*R, 0.062*R, w*1.05, 0), Point(0,0).buffer(0.065*R, 32)]
    return unary_union(g).intersection(Point(0,0).buffer(1.012*R, 96)).buffer(0.004*R).buffer(-0.004*R)
def small(R):
    w = 0.055*R; g = [ring(0.95*R, 0.13*R), ring(0.36*R, 0.075*R), star(8, 3, 0.93*R, w*1.1), star(8, 3, 0.93*R, w*0.9, np.pi/8), petals(8, 0.38*R, 0.90*R, 0.13*R, w, np.pi/8), petals(6, 0.05*R, 0.34*R, 0.09*R, w, 0), Point(0,0).buffer(0.09*R, 24)]
    return unary_union(g).intersection(Point(0,0).buffer(1.02*R, 64))
def rings(G):
    out = []; L = [G] if isinstance(G, Polygon) else list(G.geoms)
    for p in L:
        if p.area < 1e-3: continue
        out.append([list(p.exterior.simplify(0.0012).coords)[:-1]] + [list(i.simplify(0.0012).coords)[:-1] for i in p.interiors if Polygon(i).area > 2e-4])
    return out
if __name__ == '__main__':
    from shape import RR, RS
    J = {'big': rings(big(RR*1.02)), 'small': rings(small(RS*1.04))}; json.dump(J, open('roses.json', 'w')); print({k: (len(v), sum(len(r) for r in v)) for k, v in J.items()})
    import cairocffi as c; S = 900; s = c.ImageSurface(c.FORMAT_RGB24, 2*S, S); x = c.Context(s); x.set_source_rgb(.06,.045,.035); x.paint(); x.set_fill_rule(c.FILL_RULE_EVEN_ODD)
    for k, (n, R) in enumerate((('big', RR), ('small', RS))):
        x.save(); x.translate(S*(k+.5), S/2); q = S*.47/R; x.scale(q, q)
        for p in J[n]:
            for r in p:
                x.move_to(*r[0]); [x.line_to(*v) for v in r[1:]]; x.close_path()
        x.set_source_rgb(.72,.52,.30); x.fill(); x.restore()
    s.write_to_png('roses.png')
