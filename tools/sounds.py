import functools, os, subprocess, sys, tempfile, wave
import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
RAW, OUT = os.path.join(HERE, 'raw'), os.path.join(os.path.dirname(HERE), 'sounds')
CUT = dict(shatter=.34, roar=.5, lunge=1.7, stop=2.75, eyes=4.3, energy=5.4, hollow=8.5, merge=10.5, purple=13.0, fire=15.5, hit=18.05, after=20.2, title=21.5, total=25.6)
TAIL, PERIOD, PAD = 2.5, 8.0, .25

n_ = lambda d: int(round(d * SR))
db = lambda x: 10 ** (x / 20)
lin = lambda t, *p: np.interp(t, [a for a, _ in p], [b for _, b in p])
geo = lambda t, *p: np.exp(np.interp(t, [a for a, _ in p], [np.log(b) for _, b in p]))
T = lambda x: np.arange(len(x)) / SR


@functools.lru_cache(None)
def raw(name):
    f = next(os.path.join(RAW, f) for f in sorted(os.listdir(RAW)) if f.startswith(name))
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(r, '<f4').reshape(-1, 2).astype(float)
    return x - x.mean(0)


def level(x, target=-14.0, win=.3):
    k = min(len(x), n_(win)); p = np.cumsum(np.concatenate([[0], (x ** 2).mean(1)])); p = (p[k:] - p[:-k]) / k
    return x * db(target) / np.sqrt(p.max() + 1e-12)


def speed(x, rate):
    if np.ndim(rate) == 0:
        n = int(len(x) / rate); pos = np.arange(n) * rate
        if rate > 1: x = filt(x, 'lowpass', min(20000, 20000 / rate))
    else: pos = np.cumsum(rate)
    pos = pos[pos < len(x) - 1]; k = np.arange(len(x))
    return np.stack([np.interp(pos, k, x[:, c]) for c in range(2)], 1)


def take(name, rate=1.0, at=0.0, d=None, rev=False, fi=.004, fo=.06, lv=-14.0):
    x = raw(name); x = x[n_(at):]
    if d is not None: x = x[:n_(d * (rate if np.ndim(rate) == 0 else 1)) + 2]
    x = speed(x, rate)
    if rev: x = x[::-1]
    return level(fade(x, fi, fo), lv)


def fade(x, fi=.004, fo=.06):
    x = x.copy(); a, b = min(len(x), n_(fi)), min(len(x), n_(fo))
    if a: x[:a] *= np.linspace(0, 1, a)[:, None]
    if b: x[-b:] *= (np.linspace(1, 0, b) ** 1.5)[:, None]
    return x


def env(x, *p):
    return x * lin(T(x), *p)[:, None]


def filt(x, kind, f, order=2):
    return signal.sosfilt(signal.butter(order, f, kind, fs=SR, output='sos'), x, axis=0)


def drive(x, k):
    y = signal.resample_poly(x, 4, 1, axis=0)
    return signal.resample_poly(np.tanh(y * k) / k ** .55, 1, 4, axis=0)[:len(x)]


def spectral(x, gain):
    f, t, Z = signal.stft(x.T, SR, nperseg=2048, noverlap=1536)
    _, y = signal.istft(Z * gain(np.maximum(f, 10)[:, None], t[None, :]), SR, nperseg=2048, noverlap=1536)
    y = y.T[:len(x)]
    return np.pad(y, ((0, len(x) - len(y)), (0, 0)))


def dark(x, *p, slope=2.2):
    return spectral(x, lambda f, t: 1 / np.sqrt(1 + (f / geo(t, *p)) ** (2 * slope)))


def bandmove(x, w, *p):
    return spectral(x, lambda f, t: np.exp(-(np.log2(f / geo(t, *p)) / w) ** 2))


def pan(x, *p):
    q = lin(T(x), *p) if len(p) > 1 else np.full(len(x), p[0])
    a = (q + 1) * np.pi / 4; m = x.mean(1); s = (x[:, 0] - x[:, 1]) / 2
    return np.stack([(m + s * .6) * np.cos(a), (m - s * .6) * np.sin(a)], 1) * 1.414


def widen(x, amt=.5):
    k = n_(.017); d = np.zeros_like(x[:, 0]); d[k:] = filt(x.mean(1)[:, None], 'highpass', 220)[:-k, 0]
    return np.stack([x[:, 0] + d * amt, x[:, 1] - d * amt], 1)


def shake(x, seed, rate=7.5, depth=.6):
    r = np.random.default_rng(seed); d = len(x) / SR; k = int(d * rate) + 3
    return x * (1 - depth * np.interp(T(x), np.linspace(0, d, k), r.random(k)))[:, None]


@functools.lru_cache(None)
def space(d, low, high, seed):
    r = np.random.default_rng(seed); n = n_(d); x = r.normal(size=(n, 2)); t = np.arange(n) / SR
    x = spectral(x, lambda f, t: np.exp(-t * (6.9 / low + (6.9 / high - 6.9 / low) * np.clip(np.log2(f / 200) / 5.5, 0, 1))) * np.clip(f / 90, 0, 1) * (f / 300) ** -.3)
    for _ in range(18): x[n_(r.uniform(.01, .12)), r.integers(2)] += r.uniform(-1, 1) * 5
    return np.concatenate([np.zeros((n_(.02), 2)), x]) / np.sqrt((x ** 2).sum() / 2)


def verb(x, amt=.3, d=4.5, low=4.2, high=1.1, seed=4, dry=1.0):
    ir = space(d, low, high, seed); y = np.stack([signal.fftconvolve(x[:, c], ir[:, c]) for c in range(2)], 1) * amt
    y[:len(x)] += x * dry
    return y


class Bus:
    def __init__(self, d): self.a = np.zeros((n_(d), 2))

    def add(self, x, at=0.0, g=0.0):
        i = n_(at)
        if i < 0: x = x[-i:]; i = 0
        e = min(len(self.a), i + len(x))
        if e > i: self.a[i:e] += x[:e - i] * db(g)

    def gap(self, at, k, p=2):
        i, k = n_(at), n_(k); self.a[i - k:i] *= (np.linspace(1, 0, k) ** p)[:, None]; self.a[i:] = 0


BANDS = np.array([31, 45, 63, 90, 125, 180, 250, 355, 500, 710, 1000, 1400, 2000, 2800, 4000, 5600, 8000, 11300])
SHAPE = dict(
    bed=[-5, 0, -3, -5, -5, -8, -9, -7, -10, -9, -10, -8, -9, -11, -12, -15, -20, -25],
    merge=[-11, -4, -3, 0, -3, -6, -9, -11, -10, -10, -11, -12, -12, -12, -14, -15, -17, -20],
    release=[-5, -3, 0, 0, -2, -2, -2, -5, -5, -5, -2, -1, -1, -3, -4, -4, -9, -13],
    second=[-7, 0, -1, -1, -1, -4, -6, -7, -8, -9, -8, -8, -8, -8, -7, -9, -12, -16])


def match(x, shape, amt=.75, lim=9):
    m = x.mean(1); q = np.abs(np.fft.rfft(m)) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR)
    have = np.array([10 * np.log10(q[(f >= c / 2 ** .25) & (f < c * 2 ** .25)].sum() + 1e-12) for c in BANDS])
    want = np.array(SHAPE[shape], float); g = want - have; g -= np.average(g, weights=10 ** (want / 20)); g = np.convolve(np.pad(np.clip(g * amt, -lim, lim), 1, 'edge'), [.25, .5, .25], 'valid')
    k = 2 ** int(np.ceil(np.log2(len(x) + SR // 2))); F = np.maximum(np.fft.rfftfreq(k, 1 / SR), 5)
    return np.fft.irfft(np.fft.rfft(x, k, axis=0) * db(np.interp(np.log2(F), np.log2(BANDS), g))[:, None], k, axis=0)[:len(x)]


def scatter(names, d, count, rates, seed, dens=lambda q: q, g=(-14, 0), wide=.9):
    r, b = np.random.default_rng(seed), Bus(d + 1.5)
    for _ in range(count):
        x = take(names[r.integers(len(names))], r.uniform(*rates)); b.add(pan(x, r.uniform(-wide, wide)), dens(r.random()) * d, r.uniform(*g))
    return b.a


ROCKS = ['bfh1_rock_falling_0%d' % i for i in range(1, 10)] + ['bfh1_rock_breaking_0%d' % i for i in range(1, 4)]
PANES = ['bfh1_glass_breaking_0%d' % i for i in range(1, 7)] + ['bfh1_glass_falling_0%d' % i for i in range(1, 5)]


def blast(d, size=1.0, lv=-9):
    b = Bus(d)
    b.add(take('explosion_01', .62 / size), 0, 0)
    b.add(take('explosionCrunch_004', .7 / size), 0, -3)
    b.add(take('explosion_02', .55 / size), .004, -3)
    b.add(take('fs-347561', .9, at=1.9), 0, -1)
    b.add(take('lowFrequency_explosion_000', .8), 0, -4)
    b.add(take('explosionCrunch_002', .8), 0, -7)
    b.add(take('sfx100v2_thunder_01', .6, at=.85), .02, -4)
    return level(drive(level(b.a, -10), 1.7), lv)


def swell(d, rise=.4, lv=-9):
    b = Bus(d); r = .52
    b.add(take('sfx100v2_thunder_01', r, at=max(0, 1.02 - rise * r), fi=.02), 0, 0)
    b.add(take('CREAHmn_GiantDeathScream', .3, at=2.55, d=d), 0, -10)
    b.add(take('lowFrequency_explosion_000', .55), 0, -3)
    b.add(take('fs-177242', .8, at=2.93), .01, -5)
    b.add(take('explosion_01', .5), 0, -5)
    b.add(take('TRNElec', .55, at=9.6, d=d, fi=.15), 0, -5)
    b.add(take('explosionCrunch_002', .6), 0, -9)
    return level(drive(level(b.a, -10), 1.8), lv)


def torrent(d, lv=-9):
    b = Bus(d)
    b.add(take('WATRFall', .62, at=20, d=d), 0, -1)
    b.add(take('TRNElec', .85, at=9.4, d=d), 0, -1)
    b.add(take('thrusterFire_003', .8, at=.4, d=d), 0, -4)
    b.add(take('sfx100v2_thunder_01', .7, at=.6, d=d), 0, -4)
    b.add(take('engineCircular_000', .8, d=d), 0, -8)
    return level(widen(shake(b.a, 9, 11, .35), .35), lv)


def finale():
    c = CUT; D = c['total'] + TAIL; b, bed = Bus(D), Bus(D); f0, pr, cl = c['fire'], c['hit'], c['merge']

    b.add(verb(take('FGHTImpt_PunchHardest', .7), .12), 0, -4); b.add(take('metal_slam_01', .55), 0, -9); b.add(take('explosionCrunch_000', .9), 0, -8)
    b.add(take('wood_cracking_01', .8), .12, -14); b.add(take('bfh1_glass_breaking_01', .8), .24, -12)
    for name, r, at, g in [('GLASBrk_Window', .82, 0, 0), ('GLASBrk_GlassBottle', .7, .01, -3), ('bfh1_glass_breaking_03', .62, 0, -3), ('bfh1_glass_breaking_04', .8, .05, -5), ('bfh1_glass_breaking_06', .55, .09, -5)]: b.add(widen(take(name, r), .4), c['shatter'] + at, g - 4)
    b.add(verb(scatter(PANES, 1.0, 16, (.6, 1.25), 11, lambda q: q ** 1.8, (-20, -8)), .25), c['shatter'] + .08, -6)

    d = c['energy'] - .4
    bed.add(env(shake(take('war_distant', .8, at=8, d=d, fi=.5), 1, 5, .4), (0, .6), (1.2, 1), (2.6, .7), (4, .4), (d, .3)), .4, -9)
    bed.add(env(take('eerie_wind', .85, at=22, d=d, fi=.5), (0, .5), (d, 1)), .4, -22)

    e = c['roar']
    b.add(env(filt(take('monster_20', .42), 'lowpass', 900), (0, .3), (.4, 1), (.7, 0)), e, -10)
    ro = Bus(1.6); ro.add(take('CREAHmn_GiantDeathScream', .74, at=1.75, d=1.5, fi=.04, fo=.3), 0, 0); ro.add(take('roar_05', .55), .03, -4); ro.add(take('creature_roar_03', .6), .08, -6); ro.add(take('monster_20', .6), .1, -7); ro.add(take('DOORMetl_GarageDoorClose', .7, at=3.6, d=1.2), .02, -13)
    b.gap(e + .42, .07); b.add(verb(env(level(drive(level(ro.a, -10), 1.8), -10), (0, 1), (.8, 1), (1.05, .5), (1.6, 0)), .4), e + .42, 0)

    lu = c['lunge']
    for at, g in [(.10, -9), (.34, -6), (.58, -3), (.82, 0)]: b.add(blast(1.0, .9, -11), lu + at, g); b.add(take('bfh1_rock_breaking_01', .4), lu + at, g - 9)
    b.add(env(dark(torrent(1.05, -10), (0, 200), (.6, 700), (1.05, 6000)), (0, .1), (.6, .35), (1.05, 1)), lu, -5)
    b.add(take('WHSH_WhooshMedium_OS_02', .22), c['stop'] - .75, -2)
    b.gap(c['stop'], .09); bed.a[n_(c['stop']):n_(c['eyes'])] *= .5
    halt = np.geomspace(1.3, .05, n_(1.8)); b.add(verb(env(dark(level(speed(raw('TRNElec')[n_(9.9):], halt), -12), (0, 6000), (.5, 1200), (1.8, 140)), (0, 1), (1.2, .5), (1.8, 0)), .6), c['stop'], -2)
    b.add(blast(1.4, .7, -10), c['stop'], -3); b.add(take('fs745291', .6), c['stop'], -9); b.add(verb(take('DSGNImpt_ImpactCreepyReverb_OS_02', .7), .2), c['stop'] + .02, -8)
    b.add(verb(env(shake(filt(take('DOORMetl_GarageDoorClose', .3, at=2.2, d=1.5), 'lowpass', 1400), 91, 14, .8), (0, 0), (.3, 1), (1.5, .2)), .3), c['stop'] + .12, -8)
    b.add(scatter(['wood_cracking_01', 'wood_cracking_02', 'wood_cracking_03', 'wood_cracking_04'], 1.2, 9, (.35, .6), 92, lambda q: q, (-16, -6)), c['stop'] + .2, -9)
    b.add(env(filt(take('roar_05', .42), 'lowpass', 700), (0, .6), (1.4, 0)), c['stop'] + .25, -12)

    e = c['eyes']; b.gap(e, .12); bed.a[n_(e):n_(c['energy'])] *= .35
    b.add(verb(blast(1.0, .8, -13), .2), e + .16, -1); b.add(verb(take('METLImpt_HammerAnvilAmbient', .42, d=1.4), .5), e + .16, -17)
    for at, g in [(.45, -7), (.66, -12)]: b.add(filt(take('fs524817', .6), 'lowpass', 240), e + at, g)
    b.add(env(take('sfx100v2_thunder_01', 1.2, at=.9, d=.55, rev=True, fi=.3, fo=.01), (0, .1), (.55, 1)), c['energy'] - .5, -10)

    e = c['energy']; ch = cl - e; t = np.arange(n_(ch)) / SR
    p = Bus(ch); p.add(shake(take('war_distant', .9, at=12, d=ch), 21, 7.5, .65), 0, -1); p.add(shake(take('TRNElec', .6, at=7.5, d=ch), 22, 8, .5), 0, -4); p.add(env(tile2('engineCircular_002', .55, ch), (0, .2), (3, .6), (ch, 1)), 0, -8)
    bed.add(level(match(p.a[:n_(ch)], 'bed', .6), -13) * lin(t, (0, .25), (.4, .55), (3, .7), (ch - .3, 1.15), (ch, 1.2))[:, None], e, 0)
    suck = bandmove(take('WATRWave', .8, at=5, d=3.0, rev=True), .8, (0, 260), (.9, 1500), (1.0, 500), (1.6, 1800), (3, 900))
    b.add(pan(env(suck, (0, .1), (.35, 1), (.9, .7), (1.05, 1.5), (1.62, 1.5), (1.7, .5), (3, .35)), (0, -.6), (1.05, 0), (1.65, -.6)), e + .1, -4); b.add(pan(swell(1.4, .2, -11), -.5), e + .12, -2)
    b.add(blast(1.2, .85, -10), e + 1.68, -1); b.add(pan(take('spell_fire_03', .7), .5), e + 1.66, -4)
    fire = env(tile2('thrusterFire_004', .9, 3.4), (0, 1), (.4, .5), (.9, .55), (.95, 1.5), (1.42, 1.5), (1.5, .5), (3.4, .7)); b.add(pan(fire, (0, .6), (.92, 0), (1.45, .6)), e + 1.7, -6); b.add(pan(tile('fire_loop', 1.4, 3.4), .4), e + 1.7, -14)

    h = c['hollow']; d = cl - h; t = np.arange(n_(d)) / SR; a = 2 * np.pi * np.cumsum(.6 + 6.5 * (t / d) ** 2) / SR
    for name, r0, r1, s, g in [('engineCircular_002', .5, 1.1, 1, -8), ('thrusterFire_004', .6, 1.25, -1, -6)]:
        x = level(speed(tile2(name, 1.0, 5.0), np.linspace(r0, r1, n_(d))), -12); m = min(len(x), len(t)); q = (s * .85 * np.sin(a[:m]) + 1) * np.pi / 4; mm = x[:m].mean(1); b.add(env(np.stack([mm * np.cos(q), mm * np.sin(q)], 1) * 1.4, (0, .25), (d, 1)), h, g)
    b.add(env(bandmove(take('WATRFall', .9, at=5, d=d), .6, (0, 260), (d, 4200)), (0, .1), (1, .3), (d, 1.5)), h, -4); b.add(env(take('fs-396160', 1.0, at=3.2 - d, d=d), (0, .2), (d, 1)), h, -7)
    b.gap(cl, .15, 1.5); bed.gap(cl, .15, 1.5)

    b.add(level(match(swell(2.9, .4, -8), 'merge', .7), -8), cl, 3); b.add(take('fs745291', .45), cl, -8); b.add(blast(2.2, 1.25, -8), cl, -1); b.add(verb(scatter(PANES, .8, 8, (.4, .8), 71, lambda q: q, (-22, -12)), .5), cl + .05, -8)
    d = f0 - cl; m = Bus(d); m.add(shake(take('war_distant', .8, at=16, d=d), 31, 8, .6), 0, 0); m.add(shake(take('TRNElec', .5, at=8.5, d=d), 32, 9.5, .6), 0, -2); m.add(tile2('engineCircular_001', .6, d), 0, -8)
    bed.add(level(match(m.a[:n_(d)], 'bed', .6), -12) * lin(np.arange(n_(d)) / SR, (0, .3), (1, 1), (2.6, .9), (4.1, .55), (4.75, .06), (d, .03))[:, None], cl, 1)
    b.add(verb(blast(1.2, 1.1, -13), .4), c['purple'], -3)
    for at, g in [(3.95, -8), (4.18, -13), (4.55, -9)]: b.add(filt(take('fs524817', .5), 'lowpass', 200), cl + at, g)
    b.add(verb(take('bfh1_rock_hit_01', .8), .1, .9, .7, .3, 6), f0 - .07, -9); b.gap(f0, .008, 1)

    d = pr - f0; x = torrent(d, -9); x = dark(x, (0, 15000), (.8, 9000), (1.4, 3600), (2.2, 700), (d - .1, 170), (d, 150), slope=1.7); x = drive(level(x, -10), 1.5); x = env(level(x, -7.5), (0, 1), (1.0, 1), (1.8, .8), (d, .45))
    cut = n_(1.0); head = match(x[:cut], 'release', .7); fx = np.linspace(0, 1, n_(.3))[:, None]; j = cut - n_(.3); y = x.copy(); y[:j] = head[:j]; y[j:cut] = head[j:cut] * (1 - fx) + x[j:cut] * fx
    b.add(pan(y, (0, 0), (.4, -.1), (.95, .6), (1.6, 0), (d, .2)), f0, 0); b.add(env(blast(2.4, 1.25, -7), (0, 1), (.7, .8), (2.0, .25), (2.4, 0)), f0, 1); b.add(take('rocket_01', .6), f0, -7); b.add(take('explosion_02', .8), f0, -4)
    b.add(dark(scatter(ROCKS, 1.9, 60, (.25, .65), 33, lambda q: q ** 1.1, (-18, -4)), (0, 9000), (1.2, 5000), (2.0, 500), (3.4, 200)), f0 + .3, -6)
    b.gap(pr, .07)

    z = blast(3.0, 1.45, -6); z = level(match(z, 'second', .45), -6); b.add(env(z, (0, 1), (.5, .8), (1.2, .3), (3, .05)), pr, 3); b.add(env(dark(torrent(1.5, -10), (0, 16000), (.3, 6000), (1.5, 260)), (0, 1), (.3, .6), (1.1, .15), (1.5, 0)), pr, -1)
    b.add(verb(take('DSGNImpt_ImpactCreepyReverb_OS_03', .6, at=.4), .2), pr, -6); b.add(take('fs745291', .6), pr, -6); b.add(verb(env(take('CREAHmn_GiantDeathScream', .85, at=2.2, d=1.4), (0, 1), (.9, .6), (1.4, 0)), .8, dry=.6), pr + .12, -8)
    b.add(verb(scatter(ROCKS + ['wood_cracking_03', 'wood_cracking_04'], 1.7, 60, (.2, .55), 51, lambda q: q ** 1.1, (-15, -1)), .25), pr + .35, -5); b.add(env(bandmove(take('WATRFall', 1.1, at=14, d=2.0), 1.0, (0, 2200), (2, 5200)), (0, 0), (.8, 1), (2, 0)), pr + .6, -15)
    b.add(env(shake(take('war_distant', .7, at=20, d=2.8), 52, 9, .5), (0, .6), (.5, 1), (2.8, 0)), pr + .3, -5)

    e = c['after']; L = c['total'] + TAIL - e
    bed.add(env(take('eerie_wind', .8, at=3, d=L, fi=1.0), (0, .4), (1.5, 1), (L - 2.5, .8), (L, 0)), e, -18); bed.add(env(take('eerie_ambience', .8, at=6, d=L, fi=1.0), (0, .5), (2, 1), (L, 0)), e, -7)
    b.add(verb(scatter(ROCKS, 3.0, 14, (.3, .7), 61, lambda q: q ** 1.5, (-24, -10)), .45), e, -8)
    b.add(verb(take('DSGNImpt_ImpactCreepyReverb_OS_02', .72, at=.28), .35), c['title'], -3); b.add(verb(blast(2.0, 1.3, -15), .35), c['title'], -2); b.add(verb(dark(take('sfx100v2_thunder_01', .5), (0, 420), (8, 260)), .6), 23.0, -17)
    return b.a + bed.a


def tone(x, low, high):
    k = 2 ** int(np.ceil(np.log2(len(x) + SR))); f = np.maximum(np.fft.rfftfreq(k, 1 / SR), 5)
    g = low * np.clip(np.log2(110 / f) / 1.3, 0, 1) + high * np.clip(np.log2(f / 900) / 2.2, 0, 1)
    return np.fft.irfft(np.fft.rfft(x, k, axis=0) * db(g)[:, None], k, axis=0)[:len(x)]


def limit(x, ceil=-1.2, look=.004, rel=.09):
    c = db(ceil); up = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(1); pk = up[:len(x) * 4].reshape(-1, 4).max(1)
    k = n_(look); hold = minimum_filter1d(np.minimum(1, c / np.maximum(pk, 1e-9)), 2 * k + 1); b, cur = 32, 1.0
    h = hold[:len(hold) // b * b].reshape(-1, b).min(1); o = np.empty(len(h)); ab = np.exp(-b / (rel * SR))
    for i, v in enumerate(h): cur = min(v, 1 - (1 - cur) * ab); o[i] = cur
    g = np.interp(np.arange(len(hold)), np.arange(len(o)) * b + b / 2, o)
    return np.clip(x * np.minimum(uniform_filter1d(np.minimum(g, hold), k), 1)[:, None], -c, c)


def lufs(x):
    y = signal.lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], signal.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x, axis=0), axis=0)
    w, h = n_(.4), n_(.1); y = np.pad(y, ((0, max(0, w - len(y))), (0, 0)))
    p = np.array([(y[i:i + w] ** 2).mean(0).sum() for i in range(0, len(y) - w + 1, h)]); l = -.691 + 10 * np.log10(p + 1e-12); p = p[l > -70]
    return -.691 + 10 * np.log10(p[-.691 + 10 * np.log10(p) > -10.691 + 10 * np.log10(p.mean())].mean())


def master(x, target, low=-3.0, high=3.5, ceil=-1.2):
    x = filt(x, 'highpass', 28); m = filt(x, 'lowpass', 110); x = tone(x - m + m.mean(1, keepdims=True), low, high)
    for _ in range(4): x = limit(x * db(target - lufs(x)), ceil)
    return x


def seamless(x, d=PERIOD, k=.8):
    n, k = n_(d), n_(k); y = x[:n].copy(); w = np.linspace(0, 1, k)[:, None]
    y[:k] = x[:k] * np.sqrt(w) + x[n:n + k] * np.sqrt(1 - w)
    return y


def pulses(d, rate, shape):
    n = round(d * rate); return shape((np.arange(n_(d)) / n_(d) * n) % 1)[:, None]


def loops():
    P, X = PERIOD, PERIOD + 1.0
    suck = pulses(P, 1.5, lambda p: .22 + .9 * p ** 2.4 * np.clip((1 - p) / .07, 0, 1))
    rise = lambda f, t: np.exp(-(np.log2(f / (240 * 6 ** ((t * 1.5) % 1))) / .8) ** 2) + .16
    b = seamless(take('WATRWave', .8, at=5, d=X, rev=True), P); b = level(spectral(b, rise), -14) * suck
    b = b + db(-3) * seamless(shake(filt(take('war_distant', .75, at=4, d=X), 'lowpass', 300), 71, 5, .4), P) + db(-9) * seamless(take('engineCircular_002', .55, d=X), P) * (.5 + .5 * suck)
    hit = Bus(P + 1)
    for i in range(16): hit.add(take('lowFrequency_explosion_001', 1.2 + .1 * (i % 2)), i * .5, -4 - 3 * (i % 2)); hit.add(take(['spell_fire_06', 'spell_fire_01', 'spell_fire_02'][i % 3], .8), i * .5, -7)
    h = hit.a[:n_(P)].copy(); h[:n_(1)] += hit.a[n_(P):n_(P) + n_(1)]
    push = pulses(P, 2, lambda p: .35 + .75 * np.exp(-p * 4.5) * np.clip(p / .02, 0, 1))
    r = h * db(-4) + level(seamless(take('fire_loop', .8), P) if len(take('fire_loop', .8)) > n_(X) else tile('fire_loop', .8, P), -14) * db(-5) + seamless(tile2('thrusterFire_004', .9, X), P) * push * db(-1) + tile('fire_loop', 1.7, P) * push * db(-10)
    q = seamless(shake(take('war_distant', .85, at=14, d=X), 73, 8, .65), P) + db(-3) * seamless(shake(take('TRNElec', .5, at=8.5, d=X), 74, 9, .55), P) + db(-7) * seamless(tile2('engineCircular_001', .6, X), P) + db(-15) * seamless(bandmove(take('DSGNDron_DroneCreepy_OS_01', .5, at=8, d=X), .9, (0, 700), (X, 700)), P)
    a = seamless(bandmove(take('WATRFall', 1.2, at=10, d=X), 1.3, (0, 800), (X, 800)), P)
    return dict(blue=(b, -20), red=(r, -20.5), purple=(match(q, 'bed', .5), -18.5), air=(a, -20))


def tile(name, rate, P):
    x = take(name, rate, fi=0, fo=0); k = n_(.25); out, i = np.zeros((n_(P), 2)), 0; w = np.linspace(0, 1, k)[:, None]
    y = x.copy(); y[:k] *= np.sqrt(w); y[-k:] *= np.sqrt(1 - w); m = max(1, round(n_(P) / (len(x) - k))); step = n_(P) / m
    for j in range(m): 
        idx = (np.arange(len(y)) + int(j * step)) % len(out); np.add.at(out, idx, y)
    return level(out, -14)


def tile2(name, rate, d):
    x = take(name, rate, at=.8 if 'thruster' in name else 0, fi=0, fo=0); k = n_(.6); out = Bus(d); i = 0; w = np.linspace(0, 1, k)[:, None]; y = x.copy(); y[:k] *= np.sqrt(w); y[-k:] *= np.sqrt(1 - w)
    while i < d: out.add(y, i - .6); i += (len(x) - k) / SR
    return level(out.a, -14)


def shots():
    s = {}
    b = Bus(1.5); b.add(env(take('WATRWave', .9, at=6, d=.6, rev=True, fi=.4, fo=.02), (0, .1), (.6, 1)), 0, -3); b.add(take('WHSH_WhooshMedium_OS_02', .4), .1, -3); b.add(verb(take('fs524817', .7), .2), .5, -5); s['blue-start'] = (b.a, -21, -3, 3)
    b = Bus(3.0); b.add(env(take('sfx100v2_thunder_01', 1.6, at=.7, d=.16, rev=True), (0, .2), (.16, 1)), 0, -6); b.add(swell(2.6, .22, -9), .03, 0); b.add(verb(take('DSGNImpt_ImpactCreepyReverb_OS_01', .7), .2), .03, -4); b.add(env(bandmove(take('WATRFall', .8, at=12, d=1.6), .9, (0, 2600), (1.6, 180)), (0, 1), (1.6, 0)), .03, -4); s['blue-lock'] = (b.a, -16.5, -3, 3)
    b = Bus(1.4); b.add(take('spell_fire_03', .75), 0, -3); b.add(take('WHSH_WhooshMedium_OS_01', .45), 0, -4); b.add(take('explosionCrunch_002', 1.0), .02, -7); b.add(take('lowFrequency_explosion_001', 1.2), .02, -5); s['red-start'] = (b.a, -20.5, -3, 3)
    b = Bus(3.0); b.add(blast(2.8, .85, -8), 0, 0); b.add(env(take('thrusterFire_004', 1.0, at=.9, d=1.7), (0, 1), (.4, .7), (1.7, 0)), 0, -3); b.add(env(dark(torrent(1.3, -10), (0, 14000), (1.3, 600)), (0, 1), (1.3, 0)), 0, -4); b.add(scatter(['spell_fire_06', 'spell_fire_05', 'bfh1_rock_falling_01', 'bfh1_rock_falling_03'], 1.0, 12, (.6, 1.1), 81, lambda q: q, (-14, -4)), .05, -6); s['red-lock'] = (b.a, -15, -3, 3.5)
    b = Bus(4.0); b.add(level(match(swell(3.6, .38, -8), 'merge', .6), -8), .02, 1); b.add(blast(3.0, 1.2, -10), .02, -4); b.add(verb(scatter(PANES, .7, 7, (.45, .8), 82, lambda q: q, (-20, -10)), .5), .05, -9); s['merge'] = (b.a, -14, -2.5, 3)
    b = Bus(2.0); b.add(verb(take('DOORMetl_HatchClose', .5), .2), 0, -4); b.add(take('fs524817', .8), 0, -4); b.add(verb(take('METLImpt_HammerAnvilAmbient', .42, d=1.2), .4), .02, -14); s['ready'] = (b.a, -20, -3, 3)
    return s


def save(name, x, rate):
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f: tmp = f.name
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
    if '--wav' in sys.argv: os.replace(tmp, os.path.join(OUT, name + '.wav')); return
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', tmp, '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libmp3lame', '-b:a', rate, os.path.join(OUT, name + '.mp3')], check=True); os.remove(tmp)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); only = [a for a in sys.argv[1:] if not a.startswith('--')]; want = lambda k: not only or k in only
    if want('finale'): x = master(finale(), -13.5); x = fade(x, 0, .5); save('finale', x, '256k'); print('finale', round(lufs(x), 1))
    if want('loops'):
        for k, (x, lv) in loops().items():
            y = np.concatenate([x, x, x]); y = master(y, lv, -3, 2.5, -2); n = n_(PERIOD); p = n_(PAD); save('loop-' + k, y[n - p:2 * n + p], '128k'); print(k, round(lufs(y), 1))
    if want('shots'):
        for k, (x, lv, lo, hi) in shots().items(): x = fade(master(x, lv, lo, hi, -1.5), 0, .15); save(k, x, '160k'); print(k, round(lufs(x), 1))
