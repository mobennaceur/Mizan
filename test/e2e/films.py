"""Films for the tests: two drawn hands that play a take (the direction of every stroke is known), and a film whose pictures carry their own number."""
import subprocess, numpy as np, cv2

def _capsule(H, W, p, q, r0, r1):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); d = np.array(q, np.float32) - np.array(p, np.float32); t = np.clip(((x - p[0]) * d[0] + (y - p[1]) * d[1]) / max(1e-6, float((d ** 2).sum())), 0, 1); r = r0 + (r1 - r0) * t; return np.hypot(x - (p[0] + t * d[0]), y - (p[1] + t * d[1])) / r

def hand(s=190, skin=(125, 160, 214)):
    """An open hand, fingers up, as a picture with transparency. Returns it with the place of the wrist."""
    W, H = int(2.4 * s), int(3.4 * s); cx, cy = 1.2 * s, 2.0 * s; P = lambda u, v: (cx + u * s, cy - v * s); img = np.zeros((H, W, 3), np.float32) + np.array(skin, np.float32) * 0.62; al = np.zeros((H, W, 1), np.float32)
    parts = [(P(0.02, -1.3), P(0, 0), .30, .31), (P(-.17, .15), P(-.24, .78), .26, .17), (P(0, .1), P(-.04, .80), .30, .19), (P(.15, .15), P(.24, .70), .27, .17)]
    for k, r in [('t', .112), ('p', .082), ('r', .096), ('m', .102), ('i', .098)]:
        q = {'i': [(-.27, .86), (-.36, 1.22), (-.41, 1.45), (-.44, 1.64)], 'm': [(-.05, .90), (-.07, 1.32), (-.08, 1.60), (-.08, 1.82)], 'r': [(.13, .86), (.20, 1.24), (.24, 1.50), (.26, 1.70)], 'p': [(.30, .72), (.42, 1.0), (.49, 1.18), (.54, 1.34)], 't': [(-.28, .18), (-.56, .46), (-.76, .70), (-.90, .90)]}[k]
        parts += [(P(*q[a]), P(*q[a + 1]), r * (1 - .08 * a), r * (1 - .08 * (a + 1))) for a in range(3)]
    for a, b, r0, r1 in parts:
        d = _capsule(H, W, a, b, r0 * s, r1 * s); m = np.clip((1 - d) * r0 * s / 1.5, 0, 1)[..., None]; img = img * (1 - m) + np.array(skin, np.float32) * (.62 + .42 * np.sqrt(np.clip(1 - np.minimum(d, 1) ** 2, 0, 1)))[..., None] * m; al = np.maximum(al, m)
    return img.astype(np.uint8), (al[..., 0] * 255).astype(np.uint8), (cx, cy)

def _put(pic, h, at, turn, size, mirror=False):
    """Lays the hand on the picture: wrist at `at`, turned clockwise by `turn` degrees, `size` picture dots per hand unit."""
    img, al, (cx, cy) = h; k = size / 190; a = np.deg2rad(turn); c, s, f = np.cos(a) * k, np.sin(a) * k, -1 if mirror else 1; M = np.float32([[c * f, -s, at[0] - c * f * cx + s * cy], [s * f, c, at[1] - s * f * cx - c * cy]])
    K = np.array([M @ (x, y, 1) for x in (0, img.shape[1]) for y in (0, img.shape[0])]); x0, y0 = np.maximum(0, np.floor(K.min(0)).astype(int)); x1, y1 = np.minimum((pic.shape[1], pic.shape[0]), np.ceil(K.max(0)).astype(int)) # only the part of the picture where the hand is
    if x1 <= x0 or y1 <= y0: return
    M[:, 2] -= (x0, y0); o = int(x1 - x0), int(y1 - y0); i2 = cv2.warpAffine(img, M, o, flags=cv2.INTER_AREA); m = cv2.warpAffine(al, M, o, flags=cv2.INTER_AREA).astype(np.uint16)[..., None]; r = pic[y0:y1, x0:x1]; r[:] = ((r.astype(np.uint16) * (255 - m) + i2.astype(np.uint16) * m) // 255).astype(np.uint8)

def strokes_of(at):
    """Down and up in turn, with three strokes down in a row, so that a tracker that only alternates is caught."""
    return ['d' if i % 2 == 0 or i == 21 else 'u' for i in range(len(at))]

def height(t, strokes, A=9.0):
    """Turn of the plectrum hand at a moment, in degrees: each stroke crosses its note's moment, and the hand waits between two strokes."""
    k = int(np.searchsorted([s[0] for s in strokes], t)); near = min((s for s in strokes[max(0, k - 1):k + 1]), key=lambda s: abs(s[0] - t)); u = (t - near[0]) / .09; sg = lambda s: 1 if s[1] == 'd' else -1
    if abs(u) <= 1: return A * sg(near) * np.sin(u * np.pi / 2)
    a = strokes[k - 1] if k else None; b = strokes[k] if k < len(strokes) else None
    if not a or not b: return A * (sg(a) if a else -sg(b))
    w = np.clip((t - a[0] - .09) / max(.01, b[0] - a[0] - .18), 0, 1); return A * (sg(a) * (1 - w) - sg(b) * w)

def player(out, strokes, seconds, sound, fps=30, size=(480, 360), codec=('-c:v', 'libx264', '-crf', '30', '-preset', 'slow', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart')):
    """Film of the drawn player. strokes: [(second, 'd' or 'u')], in order."""
    W, H = size; y, x = np.mgrid[0:H, 0:W].astype(np.float32); bg = np.zeros((H, W, 3), np.float32) + (92, 84, 70); bg += ((y / H - .5) * -22)[..., None]
    cv2.ellipse(bg, (int(W * .30), int(H * .70)), (int(W * .33), int(H * .30)), 0, 0, 360, (54, 78, 112), -1, cv2.LINE_AA); cv2.line(bg, (int(W * .55), int(H * .62)), (W, int(H * .34)), (30, 44, 66), 20, cv2.LINE_AA); cv2.circle(bg, (int(W * .40), int(H * .67)), int(H * .09), (24, 30, 40), -1, cv2.LINE_AA); bg = np.clip(bg, 0, 255).astype(np.uint8); h = hand()
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-i', sound, '-shortest', '-pix_fmt', 'yuv420p', *codec, out], stdin=subprocess.PIPE)
    for n in range(int(seconds * fps)):
        t = n / fps; f = bg.copy(); _put(f, h, (W * .15, H * .52), 96 + height(t, strokes), H * .20, True); _put(f, h, (W * .80, H * .78 + 2 * np.sin(t * .7)), -8, H * .20); p.stdin.write(f.tobytes())
    p.stdin.close(); assert p.wait() == 0; return out

def _soft(img, mask, colour):
    m = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.0)[..., None] / 255.0; img[:] = img * (1 - m) + np.array(colour, np.float32) * m
def person(W=640, H=480, turn=0.0, bow=0.0, lift=0.0, cx=0.5, top=0.05, skin=(125, 160, 214)):
    """A drawn person, head and shoulders, seen from the front. turn: -1 to 1, the head turned to the left or the right of the picture; bow: the head bent down; lift: how far the shoulder on the right of the picture is raised, in head heights."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); img = np.zeros((H, W, 3), np.float32) + (196, 200, 204); img += ((y / H - .5) * -26)[..., None]; h = H * .34; X, Y = W * cx, H * top + h * .5; ell = lambda c, a, ang=0: cv2.ellipse(np.zeros((H, W), np.uint8), (int(c[0]), int(c[1])), (max(1, int(a[0])), max(1, int(a[1]))), ang, 0, 360, 255, -1, cv2.LINE_AA)
    # the chest and the shoulders
    s = h * 1.32; neck = Y + h * .62; P = np.array([[X - h * .2, neck], [X - s * .62, neck + h * .22], [X - s, neck + h * .5], [X - s * 1.12, H + 40], [X + s * 1.12, H + 40], [X + s, neck + h * (.5 - lift)], [X + s * .62, neck + h * (.22 - .7 * lift)], [X + h * .2, neck]], np.int32); m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [P], 255, cv2.LINE_AA); m = cv2.GaussianBlur(m, (0, 0), h * .05); m = np.where(m > 127, 255, 0).astype(np.uint8); shade = 1 - .35 * np.abs((x - X) / (s * 1.3)) ** 1.5 - .12 * (y - neck) / h; t = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1)[..., None] / 255; img[:] = img * (1 - t) + (np.array((96, 62, 44), np.float32) * np.clip(shade, .3, 1.2)[..., None]) * t
    k = np.array(skin, np.float32); _soft(img, ell((X, neck + h * .02), (h * .2, h * .26)), k * .74)
    # the head: an egg that is lit from the upper left, its parts moved by the turn and the bend
    a, b = h * .37, h * .5; cy = Y + bow * h * .08; e = np.sqrt(((x - X) / a) ** 2 + ((y - cy) / b) ** 2); light = np.sqrt(np.clip(1 - np.minimum(e, 1) ** 2, 0, 1)); m = np.clip((1 - e) * a / 1.5, 0, 1)[..., None]
    for sd in (-1, 1): _soft(img, ell((X + sd * a * 1.0 - turn * a * .12, cy + h * .02), (h * .06, h * .11)), k * .8)
    img[:] = img * (1 - m) + (k * (.62 + .42 * light)[..., None]) * m; hair = ((e < 1.04) & (y < cy - b * (.5 - .12 * bow) + .10 * h * np.cos((x - X - turn * a * .4) / a * 2.2))).astype(np.uint8) * 255; _soft(img, hair, (28, 30, 40))
    ox = X + turn * a * .55; oy = cy + bow * h * .13; w = a * .42 * (1 - .22 * abs(turn))
    for sd in (-1, 1):
        ex = ox + sd * w * (1 - .15 * turn * sd); ey = oy - h * .03; _soft(img, ell((ex, ey - h * .075), (h * .075, h * .016), sd * 6), (34, 40, 54)); _soft(img, ell((ex, ey), (h * .062, h * .034)), (236, 238, 240)); _soft(img, ell((ex + turn * h * .012, ey), (h * .028, h * .031)), (44, 52, 70)); _soft(img, ell((ex + turn * h * .012, ey), (h * .012, h * .013)), (12, 12, 14)); _soft(img, ell((ex, ey - h * .034), (h * .068, h * .009)), (50, 60, 84))
    nx = ox + turn * a * .2; ny = oy + h * .115 + bow * h * .035; _soft(img, ell((nx - h * .012, ny - h * .06), (h * .018, h * .085)), k * 1.06); _soft(img, ell((nx + h * .022, ny - h * .04), (h * .012, h * .07)), k * .78); _soft(img, ell((nx, ny), (h * .05, h * .03)), k * .96)
    for sd in (-1, 1): _soft(img, ell((nx + sd * h * .028, ny + h * .012), (h * .012, h * .008)), (50, 60, 90))
    my = oy + h * .235; _soft(img, ell((ox + turn * a * .06, my), (h * .092, h * .022)), (92, 92, 168)); _soft(img, ell((ox + turn * a * .06, my - h * .002), (h * .09, h * .005)), (50, 46, 86)); _soft(img, ell((ox, my + h * .075), (h * .05, h * .012)), k * .82); return np.clip(img, 0, 255).astype(np.uint8)

def seat(t, moves, sink=(20, 32, 12), turned=(8, 42)):
    """What the drawn player does at a moment: how far the neck of his oud has sunk, in degrees; whether his head is turned to it; how far his hand has gone along it, in hand lengths. moves: [(second of a pluck, second of the next)]: there the hand is still on its way."""
    a, b, d = sink; f = lambda x: min(1.0, max(0.0, x / .2)); return -d * min(1.0, max(0.0, (t - a) / (b - a))), turned[0] <= t < turned[1], sum(f(t - p + .1) - f(t - max(q - .35, p + .15)) for p, q in moves)

def sitter(out, strokes, moves, seconds, sound, fps=30, size=(640, 480), codec=('-c:v', 'libx264', '-crf', '28', '-preset', 'slow', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart'), **how):
    """Film of a player who does not exist, with his head, his shoulders and his oud. Everything he does is known (seat)."""
    W, H = size; P = [person(W, H, turn=u, top=.0, cx=.53) for u in (0, .8)]; h = hand(); cx, cy = W * .30, H * .62
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-i', sound, '-shortest', '-pix_fmt', 'yuv420p', *codec, out], stdin=subprocess.PIPE)
    for n in range(int(seconds * fps)):
        t = n / fps; deg, turned, gone = seat(t, moves, **how); f = P[1 if turned else 0].copy(); a = np.deg2rad(-deg); c, s = np.cos(a), np.sin(a); at = lambda u, v: (cx + u * c - v * s, cy + u * s + v * c); q = lambda u, v: tuple(int(round(z * 16)) for z in at(u, v)); o = at(34, 0)
        cv2.ellipse(f, (int(o[0]), int(o[1])), (196, 112), float(-deg), 0, 360, (96, 150, 196), -1, cv2.LINE_AA); cv2.ellipse(f, (int(o[0]), int(o[1])), (196, 112), float(-deg), 0, 360, (30, 44, 66), 3, cv2.LINE_AA); cv2.circle(f, (int(at(96, 0)[0]), int(at(96, 0)[1])), 40, (34, 44, 60), -1, cv2.LINE_AA)
        cv2.fillPoly(f, [np.array([q(190, -13), q(400, -10), q(400, 10), q(190, 13)], np.int32)], (26, 34, 48), cv2.LINE_AA, 4)
        for k in range(-2, 3): cv2.line(f, q(-4, k * 5.0), q(398, k * 3.6), (226, 228, 230), 1, cv2.LINE_AA, 4)
        size1 = H * .16; N = at(330 - gone * size1 * .9, 0); _put(f, h, (cx - 132, cy - 18), 96 + height(t, strokes), size1, True); _put(f, h, (N[0] + 8, N[1] + 92), -8, H * .145); p.stdin.write(f.tobytes())
    p.stdin.close(); assert p.wait() == 0; return out

def numbered(out, seconds=8, fps=30, size=(320, 240), codec=('-c:v', 'libx264', '-crf', '26', '-g', '30'), turn=0):
    """Every picture shows its own number as ten black or white squares, so that a test can tell which picture it was given."""
    W, H = size; first = out + '.t.mov' if turn else out; p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-pix_fmt', 'yuv420p', *codec, first], stdin=subprocess.PIPE)
    for n in range(int(seconds * fps)):
        f = np.full((H, W), 128, np.uint8)
        for b in range(10): x0, y0 = 10 + (b % 5) * 60, 40 + (b // 5) * 90; f[y0:y0 + 60, x0:x0 + 50] = 235 if n >> b & 1 else 20
        p.stdin.write(f.tobytes())
    p.stdin.close(); assert p.wait() == 0
    if turn: subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-display_rotation', str(turn), '-i', first, '-c', 'copy', out]); subprocess.check_call(['rm', first])
    return out

if __name__ == '__main__': # the films the tests on Safari and on the iPhone use: python3 test/e2e/films.py
    import json, os, sys, tempfile
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); fx = os.path.join(root, 'test/e2e/fixtures/'); w = os.path.join(tempfile.mkdtemp(), 'take.wav')
    I = json.loads(subprocess.check_output(['node', 'test/e2e/mktake.ts', w, fx + 'walk.txt', '90', json.dumps({'wrong': {'14': 2}, 'miss': [27], 'late': {'40': 0.16}, 'extra': [8], 'flat': {'33': -38}}), 'click'], cwd=root)); dirs = strokes_of(I['at'])
    player(fx + 'take.mov', [(t, d) for t, d in zip(I['at'], dirs) if t is not None], I['seconds'], w); json.dump({'at': I['at'], 'dirs': dirs}, open(fx + 'take.json', 'w'))
    # the drawn player whose body is looked at: his late notes, and the ends of the ways of his hand
    late = [9, 19, 33, 45, 54, 67]; w2 = w.replace('take.wav', 'sit.wav'); J = json.loads(subprocess.check_output(['node', 'test/e2e/mktake.ts', w2, fx + 'walk.txt', '90', json.dumps({'late': {str(i): 0.17 for i in late}}), 'click'], cwd=root)); at = J['at']
    sitter(fx + 'sit.mov', [(t, d) for t, d in zip(at, strokes_of(at)) if t is not None], [(at[i], next(t for t in at[i + 1:] if t is not None)) for i in late], J['seconds'], w2)
    numbered(fx + 'numbers.mov', turn=90); numbered(fx + 'numbers-hevc.mov', codec=('-c:v', 'libx265', '-crf', '28', '-g', '30', '-tag:v', 'hvc1', '-x265-params', 'log-level=error'))
