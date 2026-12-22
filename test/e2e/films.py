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
    o = pic.shape[1], pic.shape[0]; i2 = cv2.warpAffine(img, M, o, flags=cv2.INTER_AREA); m = cv2.warpAffine(al, M, o, flags=cv2.INTER_AREA).astype(np.uint16)[..., None]; pic[:] = ((pic.astype(np.uint16) * (255 - m) + i2.astype(np.uint16) * m) // 255).astype(np.uint8)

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
    numbered(fx + 'numbers.mov', turn=90); numbered(fx + 'numbers-hevc.mov', codec=('-c:v', 'libx265', '-crf', '28', '-g', '30', '-tag:v', 'hvc1', '-x265-params', 'log-level=error'))
