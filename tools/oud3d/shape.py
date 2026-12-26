# The measures of the instrument, in centimetres, and the lines that follow from them.
import numpy as np
LB, W, YM = 49.0, 36.6, 18.6          # the face: how long, how wide, and how far from the tail it is widest
NH, NN, LN = 2.95, 1.95, 19.6         # half the neck at the body and at the nut, and its length
YB, YR, RR = 10.6, 31.0, 4.75         # bridge, centre of the large rose and its radius
XS, YS, RS = 8.7, 21.6, 2.25          # the two small roses
YN = LB + LN
def half(y):
    """Half the width of the face at a distance y from the tail."""
    y = np.asarray(y, float); t = np.clip((YM - y) / YM, 0, 1); low = W / 2 * (1 - t ** 2.12) ** (1 / 2.02); u = np.clip((y - YM) / (LB - YM), 0, 1)
    # above the widest place the line bends slowly, then runs almost straight into the neck
    up = NH + (W / 2 - NH) * (1 - u ** 2.02) ** 1.04 * (1 - 0.085 * np.sin(np.pi * u) ** 2 * u); return np.where(y < YM, low, up)
def line(n=400, off=0.0):
    """The outline as points, from the neck round the tail and back; off: how far inside."""
    a = np.linspace(0, 1, n); y = LB * (1 - (1 - np.cos(np.pi * a / 1)) / 2); x = half(y); R = np.stack([x, y], 1); L = np.stack([-x[::-1], y[::-1]], 1)[1:]; P = np.concatenate([R, L])
    if off:
        from shapely.geometry import Polygon; q = Polygon(P).buffer(-off, join_style=1, resolution=32); P = np.array(q.exterior.coords)[:-1]
    return P
