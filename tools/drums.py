"""Makes static/drums/bank.bin, the strokes of the drums, from recordings that belong to everybody.
   Source: Versilian Community Sample Library, https://github.com/sgossner/VCSL, licence CC0 1.0 (static/licenses/VCSL-CC0-1.0.txt).
   python3 tools/drums.py <folder of VCSL> [out.bin]        needs numpy, scipy, numba
   Each stroke is cut at its attack, brought to the pitch and the length that the instrument has in an Arab ensemble, and set to a level at which strokes of one force sound equally strong.
   Four ways of each: two strong ones and two soft ones, for a soft stroke is not a strong one played quietly. Where the library has no such drum the stroke is put together from others,
   as a player's ear knows it: the riqq is a small skin with cymbals, the bendir a wide skin with a snare behind it."""
import json, os, struct, sys
import numpy as np
from scipy.io import wavfile
from scipy import signal
from numba import njit
FS = 44100; SRC = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'static/drums/bank.bin')
M = 'Membranophones/Struck Membranophones/'; I = 'Idiophones/Struck Idiophones/'
DB = lambda n: f'{M}Darbuka/Darbuka_{n}.wav'; FL = lambda n: f'{M}Frame Drum/HDrumL_{n}_Sum.wav'; FD = lambda n: f'{M}Frame Drum/HDrumS_{n}_Sum.wav'; BD = lambda n: f'{M}Bass Drum 1/BDrumNew_hit_{n}_Sum.wav'; BO = lambda n: f'{M}Bongos/Bongo{n}_Mid.wav'
TA = lambda n: f'{I}Tambourine {n[0]}/Tamb{n}_Mid.wav'; CL = lambda n: f'{I}Claps/Clap_rr{n}.wav'; BR = lambda n: f'{I}Brake Drum/BrakeDrum{n}_Mid.wav'; FC = f'{I}Finger Cymbals/Fing_Cymb.wav'
rng = np.random.default_rng(7); have = {}
def load(f):
    """One recording as a single channel, from just before its attack."""
    if f in have: return have[f]
    fs, x = wavfile.read(os.path.join(SRC, f)); x = x.astype(float) / (2.0 ** (8 * x.dtype.itemsize - 1) if x.dtype.kind == 'i' else 1.0)
    if x.ndim == 2: a, b = x[:, 0], x[:, 1]; c = np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12); x = (a + b) / 2 if c > 0.4 else (a if np.dot(a, a) > np.dot(b, b) else b) # two microphones far apart would thin the sound
    if fs != FS: x = signal.resample_poly(x, FS, fs)
    x = signal.sosfilt(signal.butter(2, 28, 'hp', fs=FS, output='sos'), x); e = np.abs(x); on = int(np.argmax(e > 0.03 * e.max())); x = x[max(0, on - 22):]; have[f] = x / e.max(); return have[f]
def rate(x, r):
    if abs(r - 1) < 1e-6: return x
    n = int(len(x) / r); k = np.arange(n) * r; y = signal.resample_poly(x, 2, 1); return np.interp(k * 2, np.arange(len(y)), y) if r <= 1 else np.interp(k, np.arange(len(x)), signal.sosfilt(signal.butter(6, min(0.98, 1 / r) * FS / 2 * 0.95, 'lp', fs=FS, output='sos'), x))
def shelf(x, f, db, hi=True):
    A = 10 ** (db / 40); w = 2 * np.pi * f / FS; c, al = np.cos(w), np.sin(w) / 2 * np.sqrt(2); s = 1 if hi else -1; q = 2 * np.sqrt(A) * al
    b = [A * ((A + 1) + s * (A - 1) * c + q), -2 * s * A * ((A - 1) + s * (A + 1) * c), A * ((A + 1) + s * (A - 1) * c - q)]; a = [(A + 1) - s * (A - 1) * c + q, 2 * s * ((A - 1) - s * (A + 1) * c), (A + 1) - s * (A - 1) * c - q]; return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)
def cut(x, f, kind, n=2): return signal.sosfilt(signal.butter(n, f, kind, fs=FS, output='sos'), x)
def damp(x, tau, hold=0.0): t = np.maximum(0, np.arange(len(x)) / FS - hold); return x * np.exp(-t / tau)
def snare(x, amount, lo=1500, hi=5200):
    """Gut strings behind the skin: they are thrown against it once in every swing, so their noise follows the skin."""
    s = cut(x, 420, 'lp'); s = np.maximum(0, s) / (np.abs(s).max() + 1e-9); z = cut(rng.standard_normal(len(x)), [lo, hi], 'bp'); return x + amount * z / np.abs(z).max() * signal.lfilter([0.02], [1, -0.98], s) * 9
def warm(x, k): p = np.abs(x).max(); return np.tanh(x / p * k) / np.tanh(k) * p # a little of the overtones that let a small loudspeaker speak of a low drum
def mix(*parts): n = max(len(p) + int(at * FS) for p, _, at in parts); y = np.zeros(n); [np.add.at(y, np.arange(len(p)) + int(at * FS), g * p / np.abs(p).max()) for p, g, at in parts]; return y
def strength(x):
    """How loud a stroke is to the ear: energy of its first tenth of a second, weighted as the ear weighs it, and more so what a phone can sound."""
    y = shelf(cut(x, 60, 'hp'), 1500, 4); z = cut(x, 260, 'hp'); n = int(0.11 * FS); return np.sqrt(0.5 * np.sum(y[:n] ** 2) + np.sum(z[:n] ** 2))
def round_off(x, top):
    """The first thousandth of a second of a stroke is far higher than it is loud. It is rounded, as a skin close to a microphone does by itself, so that the body of the stroke can be stronger."""
    z = signal.resample_poly(x, 4, 1); a = np.abs(z); k = 0.6 * top; over = a > k; z[over] = np.sign(z[over]) * (k + (top - k) * np.tanh((a[over] - k) / (top - k))); return signal.resample_poly(z, 1, 4)[:len(x)]
S = {}
def put(name, level, secs, *ways, low=False):
    """level: decibels against the strong dum of the darbuka. A way is a recording, or [which one, how much faster]: the same recording at another pitch, two hundredths apart at most.
    low: the drum has nothing above ten thousand hertz, and half as many numbers a second say it all."""
    own = [None] * 4; out = []
    for i, x in enumerate(ways):
        if isinstance(x, list): own[i] = [x[0], x[1]]; continue
        n = min(len(x), int(secs * FS)); y = x[:n].copy(); f = int(0.35 * n); y[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2; y[:12] *= np.linspace(0, 1, 12); y = y / strength(y); y = round_off(y, 0.036); y = y / strength(y) * 10 ** (level / 20); own[i] = [i, 1.0]; out.append((i, y))
    S[name] = {'ways': own, 'made': dict(out), 'low': low}
d1 = [load(DB(f'1_hit_{q}')) for q in ('vl2_rr1', 'vl2_rr2', 'vl1_rr1', 'vl1_rr2')]; d2 = [load(DB(f'2_hit_{q}')) for q in ('vl2_rr1', 'vl2_rr2', 'vl1_rr1', 'vl1_rr2')]; d3 = [load(DB(f'3_hit_{q}')) for q in ('vl2_rr1', 'vl2_rr2', 'vl1_rr1', 'vl1_rr2')]; d4 = [load(DB(f'4_hit_{q}')) for q in ('vl2_rr1', 'vl2_rr2', 'vl1_rr1', 'vl1_rr2')]
big = [load(FL(f'Hit_{q}')) for q in ('v3_rr1', 'v3_rr2', 'v2_rr1', 'v2_rr2')]; bigm = [load(FL(f'HitMuted_{q}')) for q in ('v3_rr1', 'v3_rr2', 'v2_rr1', 'v2_rr2')]; small = [load(FD(f'Hit_{q}')) for q in ('v3_rr1', 'v3_rr2', 'v2_rr1', 'v2_rr2')]; smallm = [load(FD(f'HitMuted_{q}')) for q in ('v3_rr1', 'v3_rr2', 'v2_rr1', 'v2_rr2')]
jing = [load(TA(q)) for q in ('2_Hit_v2_rr2', '1_Hit_v2_rr1', '2_Hit_v1_rr1', '1_Hit_v1_rr1')]; shake = [load(TA(q)) for q in ('2_Shake_rr3', '1_Shake_rr2', '2_Shake_rr4', '1_Shake_rr1')]
# goblet drum
put('darbuka.D', 0, .72, *[warm(shelf(rate(x, .86), 2600, 5), 1.5) for x in d1], low=True)
put('darbuka.T', 0, .30, *[shelf(rate(x, 1.03), 2300, 9) for x in d2])
put('darbuka.K', -3.5, .24, *[shelf(rate(x, 1.03), 2300, 9) for x in d3])
put('darbuka.S', 0, .22, *[damp(shelf(x, 2300, 7), .05, .012) for x in d4])
# small tambourine: skin of a fish, ten pairs of cymbals
put('riqq.D', -3, .40, *[mix((damp(rate(small[i], 1.62), .075, .01), 1, 0), (cut(jing[2 + i % 2], 3500, 'hp'), .16, .002)) for i in (0, 1)], [0, 1.012], [1, .99])
put('riqq.T', -2, .32, *[mix((damp(shelf(rate(smallm[i], r), 2000, 6), .035, .006), 1, 0), (cut(jing[j], 3500, 'hp'), .5, .001)) for i, r, j in ((0, 1.72, 0), (1, 1.7, 1), (0, 1.76, 2))], [1, 1.015])
put('riqq.K', -5, .24, *[mix((damp(rate(smallm[i], r), .025, .004), 1, 0), (damp(cut(jing[j], 3500, 'hp'), .06), .4, .001)) for i, r, j in ((1, 1.6, 2), (0, 1.6, 3))], [0, 1.02], [1, .985])
put('riqq.J', -4, .38, cut(jing[0], 2500, 'hp'), cut(jing[1], 2500, 'hp'), [0, .985], [1, 1.02])
put('riqq.j', -8, .22, *[damp(cut(x, 2800, 'hp'), .07, .02) for x in (jing[2], jing[3], shake[0])], [1, 1.02])
# wide frame drum
put('daff.D', -.5, .70, *[damp(warm(shelf(x, 1800, 4), 1.3), .20, .05) for x in big[:3]], [2, 1.01], low=True) # the hand that holds it stops the skin
put('daff.T', -1.5, .32, *[damp(shelf(cut(rate(x, 1.06), 210, 'hp'), 1900, 7), .09, .015) for x in bigm[:3]], [2, 1.015])
put('daff.K', -5, .22, *[damp(cut(rate(smallm[i], 1.1), 180, 'hp'), .06, .01) for i in (0, 1)], [0, .985], [1, 1.015])
# the same with a snare, as in the Maghreb
put('bendir.D', 0, .85, *[damp(snare(warm(shelf(rate(x, .94), 1800, 3), 1.3), .30), .30, .06) for x in big[:3]], [2, 1.01], low=True)
put('bendir.T', -1, .40, *[snare(damp(shelf(cut(x, 170, 'hp'), 1900, 6), .11, .015), .5, 2200, 6000) for x in bigm[:3]], [2, 1.015])
put('bendir.K', -5, .28, *[snare(damp(cut(smallm[i], 160, 'hp'), .08, .01), .4, 2200, 6000) for i in (0, 1)], [0, .985], [1, 1.015])
# larger tambourine of the Maghreb
put('tar.D', -1.5, .55, *[mix((damp(rate(small[i], 1.14), .13, .015), 1, 0), (cut(jing[2 + i % 2], 2600, 'hp'), .2, .003)) for i in (0, 1)], [0, 1.012], [1, .99])
put('tar.T', -1.5, .38, *[mix((damp(shelf(rate(smallm[i], r), 2000, 6), .05, .008), 1, 0), (cut(rate(jing[j], .9), 2600, 'hp'), .5, .001)) for i, r, j in ((0, 1.25, 1), (1, 1.22, 0), (0, 1.28, 3))], [1, 1.015])
put('tar.K', -5, .26, *[mix((damp(rate(smallm[i], r), .035, .005), 1, 0), (damp(cut(rate(jing[j], .9), 2600, 'hp'), .07), .4, .001)) for i, r, j in ((1, 1.18, 3), (0, 1.18, 2))], [0, 1.02], [1, .985])
put('tar.J', -4, .45, cut(rate(jing[1], .88), 2200, 'hp'), cut(rate(jing[0], .88), 2200, 'hp'), [0, .985], [1, 1.02])
put('tar.j', -8, .26, *[damp(cut(rate(x, .9), 2200, 'hp'), .08, .02) for x in (jing[3], jing[2], shake[1])], [1, 1.02])
# great drum: a heavy stick on one side, a thin one on the other
put('tabl.D', 1, .85, *[warm(shelf(damp(rate(load(BD(q)), .92), .30, .05), 900, 7), 2.0) for q in ('v7_rr1', 'v7_rr2', 'v5_rr1', 'v5_rr2')], low=True)
put('tabl.T', -1.5, .18, *[damp(shelf(cut(rate(bigm[i], r), 480, 'hp'), 2600, 10), .035, .004) for i, r in ((0, 1.35), (1, 1.4))], [0, 1.02], [1, .985])
# drum of the west of Algeria: a long clay body and snares
put('guellal.D', 0, .60, *[snare(warm(shelf(rate(x, .76), 2400, 4), 1.5), .26) for x in d1[:3]], [2, 1.01], low=True)
put('guellal.T', -.5, .30, *[snare(shelf(rate(x, .84), 2300, 8), .55, 2400, 6500) for x in d2[:3]], [2, 1.015])
# small clay drum
put('taarija.D', -2, .28, *[snare(damp(rate(load(BO(q)), 1.12), .07, .01), .22, 2400, 6500) for q in ('L_Hit1_v3_rr1', 'L_Hit1_v3_rr2', 'L_Hit1_v2_rr2')], [2, 1.015])
put('taarija.T', -2, .20, *[snare(shelf(rate(x, 1.32), 2600, 7), .5, 2800, 7000) for x in d2[:3]], [2, 1.015])
# pair of small kettledrums with two sticks
put('naqqarat.D', -1, .40, *[shelf(rate(load(BO(q)), .78), 1500, 6) for q in ('L_Hit1_v3_rr1', 'L_Hit1_v3_rr2', 'L_Hit1_v2_rr2')], [2, 1.01], low=True)
put('naqqarat.T', -1.5, .32, *[shelf(rate(load(BO(q)), .92), 1500, 6) for q in ('H_Hit1_v3_rr1', 'H_Hit1_v3_rr2', 'H_Hit1_v2_rr1')], [2, 1.01], low=True)
# metal: finger cymbals, and the iron clappers of the Gnawa
put('sagat.o', -4, 1.1, damp(cut(load(FC), 1800, 'hp'), .5, .1), [0, 1.012], [0, .99], [0, 1.006])
put('sagat.x', -6, .11, damp(cut(load(FC), 1800, 'hp'), .022, .002), [0, 1.012], [0, .99], [0, 1.006])
clap2 = lambda q, r, tau, gap: mix((damp(rate(load(BR(q)), r), tau), 1, 0), (damp(rate(load(BR(q)), r * 1.05), tau), .7, gap))
put('krakeb.x', -4, .12, *[clap2(q, r, .016, g) for q, r, g in (('2_Hammer1_v2_rr1', 1.12, .007), ('1_Hammer_v3_rr1', 1.10, .009), ('2_Hammer3_v3_rr1', 1.1, .006))], [0, 1.02])
put('krakeb.o', -2.5, .30, *[clap2(q, r, .06, g) for q, r, g in (('2_Hammer1_v2_rr1', 1.1, .008), ('1_Hammer_v3_rr1', 1.08, .01), ('2_Hammer3_v3_rr1', 1.08, .007))], [0, 1.02])
put('claps.X', -2, .22, *[damp(load(CL(k)), .09, .03) for k in (1, 2, 4, 6)])
# one factor for all: the highest peak stays under one
top = max(np.abs(y).max() for q in S.values() for y in q['made'].values())
for q in S.values():
    for i in q['made']: q['made'][i] = q['made'][i] / top * 0.97

# ---------- four bits for a number ----------
# A block is 28 numbers. Each is guessed from the two before it, by the best of sixteen rules, and only what the guess has missed is written, in sixteen steps of a size that is chosen for the block.
N, RULES = 28, 16
def rules(all_):
    """The sixteen rules that guess these very recordings best (grouped from the best rule of every block)."""
    P, W = [], []
    for y in all_:
        for k in range(2, len(y) - N, N):
            x, a, b = y[k:k + N], y[k - 1:k + N - 1], y[k - 2:k + N - 2]; E = np.dot(x, x)
            if E < 1e-7: continue
            A = np.array([[a @ a + 1e-9, a @ b], [a @ b, b @ b + 1e-9]]); c = np.linalg.solve(A, [a @ x, b @ x])
            if abs(c[1]) < .999 and abs(c[0]) < 1.98: P.append(c); W.append(E ** .25)
    P, W = np.array(P), np.array(W); C = P[np.random.default_rng(1).choice(len(P), RULES, replace=False)]; C[0] = 0
    for _ in range(60):
        z = ((P[:, None] - C[None]) ** 2).sum(2).argmin(1)
        for j in range(1, RULES):
            if (z == j).any(): C[j] = np.average(P[z == j], axis=0, weights=W[z == j])
    return np.round(C * 8192).astype(np.int32)
@njit(cache=True)
def pack(x, C):
    """x in whole numbers of sixteen bits. Returns the bytes and what they give back."""
    B = (len(x) + 27) // 28; out = np.zeros(B * 15, np.uint8); back = np.zeros(B * 28, np.int32); p1 = p2 = 0
    for b in range(B):
        best = 1e300; bs = br = 0; bq = np.zeros(28, np.int32); bv = np.zeros(28, np.int32)
        for r in range(C.shape[0]):
            for sh in range(13):
                a1, a2, err = p1, p2, 0.0; q = np.zeros(28, np.int32); v = np.zeros(28, np.int32)
                for i in range(28):
                    t = x[b * 28 + i] if b * 28 + i < len(x) else 0; g = (C[r, 0] * a1 + C[r, 1] * a2) >> 13; d = t - g; k = (d + (1 << sh >> 1)) >> sh
                    k = -8 if k < -8 else 7 if k > 7 else k; w = g + (k << sh); w = -32768 if w < -32768 else 32767 if w > 32767 else w; q[i] = k; v[i] = w; err += float(t - w) ** 2; a2, a1 = a1, w
                    if err >= best: break
                if err < best: best = err; bs, br = sh, r; bq[:] = q; bv[:] = v
        out[b * 15] = (bs << 4) | br
        for i in range(14): out[b * 15 + 1 + i] = ((bq[2 * i] & 15) << 4) | (bq[2 * i + 1] & 15)
        back[b * 28:b * 28 + 28] = bv; p1, p2 = int(bv[27]), int(bv[26])
    return out, back
raw = {}
for k, q in S.items():
    for i, y in q['made'].items(): z = signal.resample_poly(y, 1, 2) if q['low'] else y; raw[k, i] = np.round(z * 32000).astype(np.int32)
C = rules([v / 32000 for v in raw.values()]); blob, items, worst = b'', {}, []
for k, q in S.items():
    at = {}
    for i in q['made']:
        x = raw[k, i]; b, v = pack(x, C); at[i] = [len(blob), len(x)]; blob += b.tobytes(); e = x - v[:len(x)]; worst.append((10 * np.log10((x.astype(float) ** 2).sum() / max(1, (e.astype(float) ** 2).sum())), k, i))
    items[k] = {'fs': FS // 2 if q['low'] else FS, 'ways': [at[j] + [r] for j, r in q['ways']]}
head = json.dumps({'rules': C.tolist(), 'items': items}, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
if __name__ == '__main__':
    os.makedirs(os.path.dirname(OUT), exist_ok=True); open(OUT, 'wb').write(b'MDB1' + struct.pack('<I', len(head)) + head + blob)
    for k, q in S.items(): print(k.ljust(12), 'peaks', ' '.join(f'{20 * np.log10(np.abs(y).max()):6.1f}' for y in q['made'].values()), '| kept to', ' '.join(f'{w:4.0f}' for w, a, _ in worst if a == k), 'dB')
    print(len(blob) + len(head) + 8, 'bytes,', len(raw), 'recordings,', round(sum(len(v) for v in raw.values()) / FS, 1), 's; least faithful', sorted(worst)[:3])
