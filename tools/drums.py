"""Makes static/drums/bank.bin, the strokes of the drums, from recordings that may be used by everybody.
   python3 tools/drums.py <VCSL> <world-percussion> <strokes under CC BY> [out.bin]        needs numpy, scipy, numba, ffmpeg
   Sources (docs/LICENSES.md):
   - Versilian Community Sample Library, github.com/sgossner/VCSL, CC0 1.0
   - FreePats World Percussion, github.com/freepats/world-percussion, CC0 1.0: the goblet drum, its twelve deep strokes, seven rim strokes and six slaps
   - the riqq of «musicbrain» (freesound.org/s/394882) and the aluminium goblet drum of «pjcohen» (freesound.org/s/413805 and its pack), CC BY 4.0; the bendir of the CompMusic project (freesound.org/s/140291), CC0 1.0
   Every stroke is cut at its attack, brought to the pitch that the instrument has in an Arab ensemble, and set to a level at which strokes of one force sound equally strong. Nothing flattens it: the first
   moment of a stroke stands as far above its body as it did in the room. Strong strokes and soft ones are different recordings, for a soft stroke is not a strong one played quietly."""
import json, os, struct, subprocess, sys
import numpy as np
from scipy import signal
from numba import njit
FS = 44100; VC, FP, BY = sys.argv[1:4]; OUT = sys.argv[4] if len(sys.argv) > 4 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'static/drums/bank.bin')
M = VC + '/Membranophones/Struck Membranophones/'; I = VC + '/Idiophones/Struck Idiophones/'; W = FP + '/samples/'
rng = np.random.default_rng(7); have = {}
def load(f):
    """One recording as a single channel, from just before its attack."""
    if f in have: return have[f]
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ar', str(FS), '-ac', '2', '-'], capture_output=True, check=True).stdout; x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
    a, b = x[:, 0], x[:, 1]; c = np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12); x = (a + b) / 2 if c > 0.4 else (a if np.dot(a, a) > np.dot(b, b) else b) # two microphones far apart would thin the sound
    x = signal.sosfilt(signal.butter(2, 28, 'hp', fs=FS, output='sos'), x); e = np.abs(x); on = int(np.argmax(e > 0.05 * e.max())); x = x[max(0, on - 30):]; have[f] = x / e.max(); return have[f]
def awake(x):
    """A shaken instrument rattles a little before it speaks: it is taken from where it does."""
    e = np.sqrt(signal.lfilter([1 / 90] * 90, [1], x * x)); return x[max(0, int(np.argmax(e > 0.45 * e.max())) - 130):]
def rate(x, r):
    if abs(r - 1) < 1e-6: return x
    y = signal.resample_poly(x, 4, 1); n = int(len(x) / r); k = np.arange(n) * r * 4
    if r > 1: y = signal.sosfilt(signal.butter(8, min(0.98, 1 / r) * FS / 2 * 0.96, 'lp', fs=4 * FS, output='sos'), y)
    return np.interp(k, np.arange(len(y)), y)
def shelf(x, f, db, hi=True):
    A = 10 ** (db / 40); w = 2 * np.pi * f / FS; c, al = np.cos(w), np.sin(w) / 2 * np.sqrt(2); s = 1 if hi else -1; q = 2 * np.sqrt(A) * al
    b = [A * ((A + 1) + s * (A - 1) * c + q), -2 * s * A * ((A - 1) + s * (A + 1) * c), A * ((A + 1) + s * (A - 1) * c - q)]; a = [(A + 1) - s * (A - 1) * c + q, 2 * s * ((A - 1) - s * (A + 1) * c), (A + 1) - s * (A - 1) * c - q]; return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)
def bell(x, f, db, q=1.0):
    A = 10 ** (db / 40); w = 2 * np.pi * f / FS; al = np.sin(w) / (2 * q); b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]; return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)
def cut(x, f, kind, n=2): return signal.sosfilt(signal.butter(n, f, kind, fs=FS, output='sos'), x)
def damp(x, tau, hold=0.0): t = np.maximum(0, np.arange(len(x)) / FS - hold); return x * np.exp(-t / tau)
def snare(x, amount, lo=1500, hi=5200):
    """Gut strings behind the skin: they are thrown against it once in every swing, so their noise follows the skin."""
    s = cut(x, 420, 'lp'); s = np.maximum(0, s) / (np.abs(s).max() + 1e-9); z = cut(rng.standard_normal(len(x)), [lo, hi], 'bp'); return x + amount * z / np.abs(z).max() * signal.lfilter([0.02], [1, -0.98], s) * 9
def mix(*parts): n = max(len(p) + int(at * FS) for p, _, at in parts); y = np.zeros(n); [np.add.at(y, np.arange(len(p)) + int(at * FS), g * p / np.abs(p).max()) for p, g, at in parts]; return y
def soft(x, f, db): return shelf(x, f, -db)  # a soft stroke of the same hand: the high parts fall before the low ones
def strength(x):
    """How loud a stroke is to the ear: the energy of its first tenth of a second, weighted as the ear weighs it, and more so what a phone can sound."""
    y = shelf(cut(x, 60, 'hp'), 1500, 4); z = cut(x, 260, 'hp'); n = int(0.11 * FS); return np.sqrt(0.5 * np.sum(y[:n] ** 2) + np.sum(z[:n] ** 2))
S = {}
def put(name, level, secs, hard, weak=()):
    """level: decibels against the strong dum of the goblet drum. hard, weak: the recordings of strong and of soft strokes; a number instead of a recording is the one of that place, a little faster or slower."""
    out = []
    for k, L in ((1, hard), (0, weak)):
        own = []
        for x in L:
            if isinstance(x, tuple): own.append((own[x[0]][0], x[1])); continue
            n = min(len(x), int(secs * FS)); y = x[:n].copy(); f = int(0.4 * n); y[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2; y[:14] *= np.linspace(0, 1, 14); own.append((y / strength(y) * 10 ** (level / 20), 1.0))
        out += [(y, r, k) for y, r in own]
    S[name] = out
dk = lambda n, q: load(f'{M}Darbuka/Darbuka_{n}_hit_{q}.wav'); fd = lambda s, k, q: load(f'{M}Frame Drum/HDrum{s}_{k}_{q}_Sum.wav'); ta = lambda q: awake(load(f'{I}Tambourine {q[0]}/Tamb{q}_Mid.wav'))
doom = [load(f'{W}Darbuka/doom_01_{k:02d}.flac') for k in range(1, 13)]; tak = [load(f'{W}Darbuka/tak_02_{k:02d}.flac') for k in range(1, 8)]; pa = [load(f'{W}Darbuka/pa_03_{k:02d}.flac') for k in (1, 2, 3, 4, 5, 7)]
by = lambda k: [load(os.path.join(BY, f)) for f in sorted(os.listdir(BY)) if f.startswith(k)]
rD, rDs, rT, rTs = by('riqq_D_hard'), by('riqq_D_soft'), by('riqq_T_hard'), by('riqq_T_soft')
# the taks were cut out of a rhythm: what still rang of the deep stroke before them is taken away
rT, rTs = [cut(x, 370, 'hp', 4) for x in rT], [cut(x, 370, 'hp', 4) for x in rTs]
aD, aT, aM = by('alu_D'), by('alu_T'), by('alu_M'); bD, bT = by('bendir_D')[0], by('bendir_T')[0]
TA = ['1_Hit_v2_rr1', '2_Hit_v2_rr2', '1_Hit_v1_rr1', '2_Hit_v1_rr1', '1_Shake_rr1', '1_Shake_rr2', '2_Shake_rr3', '2_Shake_rr4']; jing = [cut(ta(q), 1200, 'hp') for q in TA]
bell_ = lambda x: bell(shelf(x, 8500, 6), 5200, 3)  # the cymbals of a riqq are thicker than those of a tambourine: they speak lower
# ---------- the goblet drum of the takht: a clay body; its rim rings where the player of the East tunes it ----------
put('darbuka.D', 0, .75, [shelf(bell(rate(doom[k], 1.06), 210, 3, .8), 5000, 5) for k in (0, 1, 2, 3, 5, 6, 8, 11)], [soft(bell(rate(doom[k], 1.06), 210, 2, .8), 900, 7) for k in (4, 7, 9, 10)] + [rate(dk(1, 'vl1_' + q), .97) for q in ('rr1', 'rr2')])
put('darbuka.T', 0, .42, [shelf(rate(t, 1.40), 4200, 5) for t in tak], [shelf(rate(dk(2, 'vl1_' + q), 1.0), 4200, 4) for q in ('rr1', 'rr2')] + [soft(rate(tak[k], 1.38), 2600, 5) for k in (1, 3, 5)])
put('darbuka.K', -2, .34, [shelf(rate(dk(3, 'vl2_' + q), 1.02), 4200, 5) for q in ('rr1', 'rr2')] + [soft(rate(tak[k], 1.46), 3000, 1) for k in (0, 2, 4, 6)], [shelf(rate(dk(3, 'vl1_' + q), 1.02), 4200, 5) for q in ('rr1', 'rr2')] + [soft(damp(rate(tak[k], 1.46), .06, .01), 2600, 5) for k in (0, 4)])
put('darbuka.S', 0, .32, [shelf(rate(p, 1.12), 4000, 3) for p in pa], [soft(rate(p, 1.12), 2200, 5) for p in pa[:3]])
# ---------- the big goblet drum: a deep body under the first one ----------
put('dohola.D', 1, .95, [mix((damp(cut(rate(aD[k % 3], .80), 420, 'lp'), .26, .10), 1, 0), (cut(rate(doom[k], .62), 170, 'hp'), .55, 0)) for k in (0, 1, 2, 5, 8)], [mix((damp(cut(rate(aD[k % 3], .80), 300, 'lp'), .20, .06), 1, 0), (soft(cut(rate(doom[k], .62), 170, 'hp'), 700, 8), .4, 0)) for k in (4, 7, 9)])
put('dohola.T', -2, .36, [rate(tak[k], .98) for k in (0, 1, 3, 5, 6)], [soft(rate(tak[k], .98), 2000, 6) for k in (2, 4)])
put('dohola.S', -1, .30, [rate(aM[0], .84), (0, 1.02), rate(pa[3], .72), rate(pa[4], .72)], [soft(rate(aM[0], .84), 900, 6)])
# ---------- the riqq itself ----------
put('riqq.D', -1.5, .34, rD + [rDs[1], rDs[2]], [soft(x, 1500, 5) for x in rDs])
put('riqq.T', -1, .36, rT + [rTs[0], rTs[1]], rTs + [soft(rT[1], 2600, 4)])
put('riqq.K', -2.5, .22, [damp(rate(x, 1.09), .07, .012) for x in rT + rTs[:1]], [damp(soft(rate(x, 1.09), 2400, 3), .05, .01) for x in rTs])
put('riqq.J', -3, .40, [mix((bell_(jing[k]), 1, 0), (damp(rTs[k % 3], .02, .003), .35, 0)) for k in (0, 1, 4, 5, 6)], [bell_(jing[k]) for k in (2, 5, 7)])
put('riqq.j', -5, .20, [damp(mix((bell_(jing[k]), 1, 0), (damp(rTs[k % 3], .012, .002), .3, 0)), .055, .03) for k in (4, 5, 6, 7, 2)], [damp(bell_(jing[k]), .04, .02) for k in (2, 3, 4, 6, 7)])
# ---------- the wide frame drum ----------
put('daff.D', 0, .85, [damp(shelf(fd('L', 'Hit', q), 1800, 3), .30, .10) for q in ('v3_rr1', 'v3_rr2')] + [(0, 1.014), (1, .987)], [damp(fd('L', 'Hit', q), .26, .08) for q in ('v2_rr1', 'v2_rr2')])
put('daff.T', -1, .40, [shelf(cut(fd('L', 'HitMuted', q), 190, 'hp'), 2200, 5) for q in ('v3_rr1', 'v3_rr2')] + [shelf(rate(fd('S', 'HitMuted', q), 1.04), 2200, 5) for q in ('v3_rr1', 'v3_rr2')], [shelf(cut(fd('L', 'HitMuted', q), 170, 'hp'), 2200, 3) for q in ('v2_rr1', 'v2_rr2')])
put('daff.K', -4, .30, [shelf(cut(rate(fd('S', 'HitMuted', q), 1.12), 180, 'hp'), 2200, 5) for q in ('v3_rr1', 'v3_rr2')], [shelf(cut(rate(fd('S', 'HitMuted', q), 1.12), 170, 'hp'), 2200, 4) for q in ('v2_rr1', 'v2_rr2')])
# ---------- the bendir, and the drums of the Maghreb with strings behind the skin ----------
put('bendir.D', 0, 1.0, [snare(bD, .10), snare(rate(bD, .985), .13), snare(damp(shelf(fd('L', 'Hit', 'v3_rr2'), 1800, 3), .32, .10), .22), snare(rate(bD, 1.012), .11)], [soft(snare(bD, .07), 900, 5), (0, 1.012)])
put('bendir.T', -1, .55, [snare(cut(bT, 120, 'hp'), .22, 2200, 6000), snare(cut(rate(bT, 1.03), 120, 'hp'), .26, 2200, 6000), snare(shelf(cut(fd('L', 'HitMuted', 'v3_rr1'), 170, 'hp'), 1900, 5), .4, 2200, 6000)], [snare(soft(cut(bT, 120, 'hp'), 2000, 5), .15, 2200, 6000), (0, 1.02)])
put('bendir.K', -4, .34, [snare(cut(fd('S', 'HitMuted', q), 160, 'hp'), .4, 2200, 6000) for q in ('v3_rr1', 'v3_rr2')], [snare(cut(fd('S', 'HitMuted', q), 160, 'hp'), .3, 2200, 6000) for q in ('v2_rr1', 'v2_rr2')])
put('tar.D', -1, .50, [mix((rate(x, .74), 1, 0), (bell_(rate(jing[2 + k % 2], .9)), .10, .003)) for k, x in enumerate(rD)], [soft(rate(x, .74), 1300, 5) for x in rDs])
put('tar.T', -1, .42, [mix((rate(x, .80), 1, 0), (bell_(rate(jing[k % 2], .9)), .22, .001)) for k, x in enumerate(rT)], [rate(x, .80) for x in rTs])
put('tar.K', -3, .26, [damp(rate(x, .88), .07, .012) for x in rT], [damp(soft(rate(x, .88), 2200, 3), .05, .01) for x in rTs])
put('tar.J', -3, .46, [bell_(rate(jing[k], .86)) for k in (0, 1, 4, 5)], [bell_(rate(jing[k], .86)) for k in (2, 6, 7)])
put('tar.j', -5, .24, [damp(bell_(rate(jing[k], .88)), .06, .03) for k in (4, 5, 6, 7)], [damp(bell_(rate(jing[k], .88)), .045, .02) for k in (2, 3, 6)])
# ---------- the great drum: a heavy stick on one side, a thin one on the other ----------
rs = lambda q: load(f'{M}Snare Drum, Rope Tension/Low/RopeSnare_low_ns_Main_{q}.wav'); bo = lambda q: load(f'{M}Bongos/Bongo{q}_Mid.wav')
put('tabl.D', 1, 1.0, [shelf(damp(rate(load(f'{M}Bass Drum 1/BDrumNew_hit_{q}_Sum.wav'), .84), .32, .06), 700, 6) for q in ('v7_rr1', 'v7_rr2')] + [(0, 1.015), (1, .985)], [damp(rate(load(f'{M}Bass Drum 1/BDrumNew_hit_{q}_Sum.wav'), .84), .26, .05) for q in ('v5_rr1', 'v5_rr2')])
put('tabl.T', -1, .24, [shelf(cut(damp(rate(rs(q), 1.28), .07, .01), 260, 'hp'), 3000, 4) for q in ('vl3_rr1', 'vl3_rr2')] + [(0, 1.02), (1, .98)], [cut(damp(rate(rs(q), 1.28), .06, .008), 240, 'hp') for q in ('vl2_rr1', 'vl2_rr2')])
put('guellal.D', 0, .75, [snare(rate(doom[k], .74), .20) for k in (0, 3, 5, 8)], [soft(snare(rate(doom[k], .74), .12), 900, 6) for k in (4, 9)])
put('guellal.T', -.5, .40, [snare(shelf(rate(tak[k], 1.08), 3500, 4), .35, 2400, 6500) for k in (0, 2, 4, 6)], [snare(soft(rate(tak[k], 1.08), 2400, 4), .2, 2400, 6500) for k in (1, 3)])
put('taarija.D', -2, .34, [snare(damp(rate(doom[k], 1.55), .12, .02), .16, 2400, 6500) for k in (1, 6, 10)], [soft(snare(damp(rate(doom[k], 1.55), .10, .02), .1, 2400, 6500), 1500, 5) for k in (4, 7)])
put('taarija.T', -2, .26, [snare(rate(tak[k], 1.72), .3, 2800, 7000) for k in (1, 3, 5)], [snare(soft(rate(tak[k], 1.72), 3000, 4), .2, 2800, 7000) for k in (0, 2)])
put('naqqarat.D', -1, .45, [shelf(rate(bo(q), .78), 1500, 4) for q in ('L_Hit1_v3_rr1', 'L_Hit1_v3_rr2')], [rate(bo(q), .78) for q in ('L_Hit1_v2_rr1', 'L_Hit1_v2_rr2')])
put('naqqarat.T', -1.5, .36, [shelf(rate(bo(q), .92), 1500, 4) for q in ('H_Hit1_v3_rr1', 'H_Hit1_v3_rr2')], [rate(bo(q), .92) for q in ('H_Hit1_v2_rr1', 'H_Hit1_v2_rr2')])
# ---------- metal, hands, and a shaken gourd ----------
FC = cut(load(I + 'Finger Cymbals/Fing_Cymb.wav'), 1800, 'hp'); BR = lambda q: load(f'{I}Brake Drum/BrakeDrum{q}_Mid.wav')
put('sagat.o', -4, 1.1, [damp(FC, .5, .1), (0, 1.012), (0, .99), (0, 1.006)], [damp(soft(FC, 7000, 4), .4, .06), (0, 1.01)])
put('sagat.x', -6, .11, [damp(FC, .022, .002), (0, 1.012), (0, .99), (0, 1.006)], [damp(soft(FC, 7000, 4), .018, .002), (0, 1.01)])
iron = lambda q, r, tau, gap: mix((damp(rate(BR(q), r), tau), 1, 0), (damp(rate(BR(q), r * 1.05), tau), .7, gap)); KR = (('2_Hammer1_v2_rr1', 1.12), ('1_Hammer_v3_rr1', 1.10), ('2_Hammer3_v3_rr1', 1.1))
put('krakeb.x', -4, .12, [iron(q, r, .016, g) for (q, r), g in zip(KR, (.007, .009, .006))], [soft(iron(q, r, .014, g), 4000, 4) for (q, r), g in zip(KR[:2], (.008, .007))])
put('krakeb.o', -2.5, .30, [iron(q, r, .06, g) for (q, r), g in zip(KR, (.008, .01, .007))], [soft(iron(q, r, .05, g), 4000, 4) for (q, r), g in zip(KR[:2], (.009, .008))])
hc = lambda n: load(f'{W}HandClap/{n}.flac'); put('claps.X', -2, .30, [mix((load(f'{I}Claps/Clap_rr{k}.wav'), 1, 0), (hc(h), .5, .007)) for k, h in ((1, '01_02'), (2, '01_05'), (3, '01_07'), (4, '01_08'), (5, '02_05'), (6, '01_03'))], [soft(load(f'{I}Claps/Clap_rr{k}.wav'), 2500, 3) for k in (2, 4, 6)])
eg = lambda n: load(f'{W}EggShaker/{n}'); put('shaker.x', -3.5, .14, [shelf(eg(f'fast_{k}'), 9000, -3) for k in ('01.flac', '03.flac', '04.flac', '06.flac', '07.flac', '09.flac')], [shelf(eg(f'soft_{k:02d}.wav'), 9000, -3) for k in (1, 2, 3, 5, 6, 8)])
# one factor for all: the highest peak stays under one
top = max(np.abs(y).max() for L in S.values() for y, _, _ in L); print('top', round(20 * np.log10(top), 1), 'seconds', round(sum(len(y) for L in S.values() for y, r, _ in L if r == 1.0) / FS, 1))
Y = {id(y): y / top * 0.97 for L in S.values() for y, _, _ in L}
for k in S: S[k] = [(Y[id(y)], r, h) for y, r, h in S[k]]

# ---------- a few bits for a number ----------
# A block is 32 numbers. Each is guessed from the two before it, by the best of sixteen rules, and only what the guess has missed is written, in steps of a size that is chosen for the block.
# Skins need five or six bits, metal seven: the noise that is left then lies more than forty decibels under the stroke.
N, RULES = 32, 16; BITS = {'sagat': 7, 'krakeb': 7, 'J': 7, 'j': 7, 'shaker': 6, 'riqq': 7, 'tar': 7, 'claps': 6, 'D': 5}
bits = lambda k: BITS.get(k.split('.')[1]) if k.split('.')[1] in 'Jj' else BITS.get(k.split('.')[0]) or BITS.get(k.split('.')[1], 6)
def rules(all_):
    """The sixteen rules that guess these very recordings best (grouped from the best rule of every block)."""
    P, Q = [], []
    for y in all_:
        for k in range(2, len(y) - N, N):
            x, a, b = y[k:k + N], y[k - 1:k + N - 1], y[k - 2:k + N - 2]; E = np.dot(x, x)
            if E < 1e-7: continue
            A = np.array([[a @ a + 1e-9, a @ b], [a @ b, b @ b + 1e-9]]); c = np.linalg.solve(A, [a @ x, b @ x])
            if abs(c[1]) < .999 and abs(c[0]) < 1.98: P.append(c); Q.append(E ** .25)
    P, Q = np.array(P), np.array(Q); C = P[np.random.default_rng(1).choice(len(P), RULES, replace=False)]; C[0] = 0
    for _ in range(60):
        z = ((P[:, None] - C[None]) ** 2).sum(2).argmin(1)
        for j in range(1, RULES):
            if (z == j).any(): C[j] = np.average(P[z == j], axis=0, weights=Q[z == j])
    return np.round(C * 8192).astype(np.int32)
@njit
def pack(x, C, w):
    """x in whole numbers of sixteen bits, w bits for each. Returns the bytes and what they give back."""
    B = (len(x) + 31) // 32; L = 1 + 4 * w; out = np.zeros(B * L, np.uint8); back = np.zeros(B * 32, np.int32); p1 = p2 = 0; lo, hi = -(1 << (w - 1)), (1 << (w - 1)) - 1
    for b in range(B):
        best = 1e300; bs = br = 0; bq = np.zeros(32, np.int32); bv = np.zeros(32, np.int32)
        for r in range(C.shape[0]):
            for sh in range(14):
                a1, a2, err = p1, p2, 0.0; q = np.zeros(32, np.int32); v = np.zeros(32, np.int32)
                for i in range(32):
                    t = x[b * 32 + i] if b * 32 + i < len(x) else 0; g = (C[r, 0] * a1 + C[r, 1] * a2) >> 13; d = t - g; k = (d + (1 << sh >> 1)) >> sh
                    k = lo if k < lo else hi if k > hi else k; u = g + (k << sh); u = -32768 if u < -32768 else 32767 if u > 32767 else u; q[i] = k; v[i] = u; err += float(t - u) ** 2; a2, a1 = a1, u
                    if err >= best: break
                if err < best: best = err; bs, br = sh, r; bq[:] = q; bv[:] = v
        o = b * L; out[o] = (bs << 4) | br; acc = 0; have = 0; at = o + 1
        for i in range(32):
            acc = (acc << w) | (bq[i] & ((1 << w) - 1)); have += w
            while have >= 8: have -= 8; out[at] = (acc >> have) & 255; at += 1; acc &= (1 << have) - 1
        back[b * 32:b * 32 + 32] = bv; p1, p2 = int(bv[31]), int(bv[30])
    return out, back
def ends(y):
    """Where a stroke has sunk sixty-two decibels under its loudest moment, nothing more of it is kept."""
    m = 441; e = np.array([np.sqrt(np.mean(y[i:i + m] ** 2)) for i in range(0, len(y), m)]); k = np.where(e > e.max() * 10 ** (-62 / 20))[0]; n = min(len(y), (int(k[-1]) + 2) * m); z = y[:n].copy(); f = min(n, 400); z[-f:] *= np.linspace(1, 0, f); return z
if __name__ == '__main__':
    raw = {k: [np.round(ends(y) * 32000).astype(np.int32) if r == 1.0 else None for y, r, _ in L] for k, L in S.items()}; C = rules([v / 32000 for L in raw.values() for v in L if v is not None]); blob, items, worst = b'', {}, []
    for k, L in S.items():
        ways, places = [], {}
        for (y, r, h), x in zip(L, raw[k]):
            if x is not None: b, v = pack(x, C, bits(k)); places[id(y)] = [len(blob), len(x)]; blob += b.tobytes(); e = x - v[:len(x)]; worst.append((10 * np.log10((x.astype(float) ** 2).sum() / max(1, (e.astype(float) ** 2).sum())), k))
            ways.append(places[id(y)] + [r, h])
        items[k] = {'fs': FS, 'bits': bits(k), 'ways': ways}
    head = json.dumps({'rules': C.tolist(), 'items': items}, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    os.makedirs(os.path.dirname(OUT), exist_ok=True); open(OUT, 'wb').write(b'MDB2' + struct.pack('<I', len(head)) + head + blob)
    for k, L in S.items(): print(k.ljust(12), 'strong', sum(h for _, _, h in L), 'soft', sum(1 - h for _, _, h in L), '| kept to', ' '.join(f'{w:3.0f}' for w, a in worst if a == k), 'dB')
    print(len(blob) + len(head) + 8, 'bytes,', len(worst), 'recordings,', round(sum(len(v) for L in raw.values() for v in L if v is not None) / FS, 1), 's; least faithful', sorted(worst)[:3])
