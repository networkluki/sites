"""Procedurally generate original space backgrounds (no copyrighted material)."""
import sys, os
import numpy as np
import cv2

W, H = 1920, 1080
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)


def fbm(h, w, rng, octaves=7, base=3, persistence=0.55):
    acc = np.zeros((h, w), np.float32)
    amp, total = 1.0, 0.0
    for o in range(octaves):
        s = base * (2 ** o)
        g = rng.random((max(2, int(s * h / w)) + 1, s + 1)).astype(np.float32)
        acc += amp * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)
        total += amp
        amp *= persistence
    acc /= total
    acc -= acc.min(); acc /= acc.max() + 1e-6
    return acc


def ridged(h, w, rng, **kw):
    n = fbm(h, w, rng, **kw)
    return 1.0 - np.abs(n * 2 - 1)


def stars(img, rng, n=2600, bright=40, tint=True):
    h, w, _ = img.shape
    ys = rng.integers(0, h, n); xs = rng.integers(0, w, n)
    mag = rng.pareto(2.2, n).astype(np.float32) * 0.25 + 0.05
    cols = np.ones((n, 3), np.float32)
    if tint:
        t = rng.random(n)
        cols[t < 0.25] = [0.75, 0.85, 1.0]   # blue-white (BGR later flipped)
        cols[t > 0.85] = [1.0, 0.85, 0.65]
    layer = np.zeros_like(img)
    np.add.at(layer, (ys, xs), cols * np.minimum(mag, 3)[:, None])
    img += cv2.GaussianBlur(layer, (0, 0), 0.6) * 1.6
    # bright stars with glow + diffraction spikes
    idx = rng.choice(n, bright, replace=False)
    glow = np.zeros_like(img)
    for j, i in enumerate(idx):
        y, x = int(ys[i]), int(xs[i])
        b = float(rng.uniform(0.5, 1.4))
        cv2.circle(glow, (x, y), 1, (cols[i] * b * 3).tolist(), -1, cv2.LINE_AA)
        if j % 4: continue
        L = int(rng.uniform(6, 18) * b)
        c = (cols[i] * b * 0.18).tolist()
        cv2.line(glow, (x - L, y), (x + L, y), c, 1, cv2.LINE_AA)
        cv2.line(glow, (x, y - L), (x, y + L), c, 1, cv2.LINE_AA)
    img += cv2.GaussianBlur(glow, (0, 0), 1.2) + cv2.GaussianBlur(glow, (0, 0), 6) * 0.8
    return img


def colorize(n, stops):
    """Map scalar field [0,1] through RGB colour stops [(pos,(r,g,b)),...]."""
    pos = np.array([s[0] for s in stops], np.float32)
    cols = np.array([s[1] for s in stops], np.float32)
    out = np.empty(n.shape + (3,), np.float32)
    for c in range(3):
        out[..., c] = np.interp(n, pos, cols[:, c])
    return out


def tonemap(img, exposure=1.0):
    x = 1.0 - np.exp(-np.maximum(img, 0) * exposure)
    x = np.power(x, 1 / 1.15)
    return np.clip(x * 255, 0, 255).astype(np.uint8)


def save(name, rgb, exposure=1.0, grain=0.012, rng=None):
    if rng is not None and grain:
        rgb = rgb + rng.normal(0, grain, rgb.shape).astype(np.float32)
    out = tonemap(rgb, exposure)
    cv2.imwrite(os.path.join(OUT, name), cv2.cvtColor(out, cv2.COLOR_RGB2BGR),
                [cv2.IMWRITE_JPEG_QUALITY, 84, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
    print('saved', name)


yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def nebula(seed, stops, gain=1.6, dust=0.6, cx=0.55, cy=0.45, spread=0.55):
    rng = np.random.default_rng(seed)
    n = fbm(H, W, rng, octaves=8, base=2)
    r = ridged(H, W, rng, octaves=7, base=3)
    d = fbm(H, W, rng, octaves=7, base=4)
    fall = np.exp(-(((xx / W - cx) / spread) ** 2 + ((yy / H - cy) / (spread * 0.8)) ** 2))
    rs = cv2.GaussianBlur(r, (0, 0), 3)
    field = np.clip((n * 0.85 + rs ** 4 * 0.35) * fall, 0, 1)
    img = colorize(np.clip(field * 1.25, 0, 1), stops) * gain * field[..., None]
    img *= (1 - dust * np.clip((d - 0.45) * 2.5, 0, 1))[..., None]     # dark dust lanes
    img += colorize(np.clip(rs ** 10 * fall, 0, 1), stops) * 0.22     # soft filaments
    img = stars(img, rng)
    return img, rng


def sphere(img, cx, cy, R, tex_fn, light=(-0.6, -0.35, 0.72), atmo=(0.35, 0.6, 1.0), atmo_w=0.06, rot=0.0):
    lx, ly, lz = np.array(light) / np.linalg.norm(light)
    dx = (xx - cx) / R; dy = (yy - cy) / R
    rr = dx * dx + dy * dy
    inside = rr <= 1
    dz = np.sqrt(np.clip(1 - rr, 0, 1))
    lam = np.clip(dx * lx + dy * ly + dz * lz, 0, 1)
    lat = np.arcsin(np.clip(dy, -1, 1)); lon = np.arctan2(dx, dz) + rot
    tex = tex_fn(lat, lon)
    shade = (0.03 + lam[..., None] ** 0.9) * tex
    img[inside] = shade[inside]
    # atmosphere rim
    d = np.sqrt(rr)
    rim = np.exp(-((d - 1) / atmo_w) ** 2) * np.clip(dx * lx + dy * ly + 0.35, 0, 1)
    halo = np.where(d > 1, np.exp(-(d - 1) / (atmo_w * 1.6)), rim * 0.8)
    img += np.array(atmo, np.float32) * (halo * np.clip(dx * lx + dy * ly + 0.5, 0, 1.2))[..., None] * 1.4
    return img


# 1 — violet/blue nebula
img, rng = nebula(11, [(0, (0.02, 0.0, 0.08)), (0.35, (0.25, 0.08, 0.55)), (0.65, (0.15, 0.4, 0.95)), (1, (0.9, 0.85, 1.0))])
save('space-01.jpg', img, 1.4, rng=rng)

# 2 — planet horizon at sunrise
rng = np.random.default_rng(22)
img = np.zeros((H, W, 3), np.float32)
img = stars(img, rng, n=1800, bright=20)
tx = fbm(1024, 2048, rng, octaves=8, base=10); cl = fbm(1024, 2048, rng, octaves=8, base=14)
def earth(lat, lon):
    u = (((lon + np.pi) / (2 * np.pi)) % 1 * 2047).astype(np.int32); v = ((lat / np.pi + 0.5) * 1023).astype(np.int32)
    land = tx[v, u]; cloud = np.clip((cl[v, u] - 0.5) * 2.2, 0, 0.9)
    lm = np.clip((land - 0.56) * 25, 0, 1)[..., None]
    base = lm * (np.array([0.2, 0.26, 0.12]) + land[..., None] * 0.15) + (1 - lm) * np.array([0.02, 0.08, 0.26])
    return base * (1 - cloud[..., None]) + cloud[..., None] * 0.95
img = sphere(img, W * 0.5, H * 2.35, H * 1.75, earth, light=(0.25, -0.9, 0.3), atmo=(0.3, 0.6, 1.0), atmo_w=0.012)
sun = np.exp(-(((xx - W * 0.62) ** 2 + (yy - H * 0.6) ** 2) / (2 * 18 ** 2)))
sun_g = np.exp(-np.sqrt((xx - W * 0.62) ** 2 + (yy - H * 0.6) ** 2) / 140)
img += np.array([1.0, 0.85, 0.6], np.float32) * (sun * 8 + sun_g * 0.9)[..., None]
img += np.array([1.0, 0.8, 0.6], np.float32) * (np.exp(-((yy - H * 0.6) / 2) ** 2) * np.exp(-np.abs(xx - W * 0.62) / 220) * 0.35)[..., None]
save('space-02.jpg', img, 1.2, rng=rng)

# 3 — spiral galaxy
rng = np.random.default_rng(33)
img = np.zeros((H, W, 3), np.float32)
gx, gy = (xx - W * 0.5) / H, (yy - H * 0.5) / H
ang = 0.5; c, s = np.cos(ang), np.sin(ang)
X = gx * c - gy * s; Y = (gx * s + gy * c) / 0.45
r = np.sqrt(X ** 2 + Y ** 2) + 1e-4; th = np.arctan2(Y, X)
arms = (0.5 + 0.5 * np.cos(2 * (th - 3.2 * np.log(r)))) ** 3
nz = fbm(H, W, rng, octaves=8, base=6)
disk = np.exp(-r / 0.16)
dens = disk * (0.25 + arms * (0.5 + nz))
img += np.array([0.55, 0.7, 1.0], np.float32) * (dens * 2.2)[..., None]
img += np.array([1.0, 0.8, 0.55], np.float32) * (np.exp(-r / 0.035) * 6 + np.exp(-r / 0.08) * 1.2)[..., None]
dust = np.clip((np.cos(2 * (th - 3.2 * np.log(r)) + 0.9) - 0.6) * 2.5, 0, 1) * np.clip(nz * 1.5, 0, 1) * (r > 0.04)
img *= (1 - 0.65 * dust * disk / (disk.max()))[..., None]
pink = (rng.random((H, W)) > 0.9995) * arms * disk * 30
img += np.array([1.0, 0.35, 0.6], np.float32) * cv2.GaussianBlur(pink.astype(np.float32), (0, 0), 1.5)[..., None]
img = stars(img, rng, n=3000)
save('space-03.jpg', img, 1.3, rng=rng)

# 4 — emission nebula, red/orange with dust
img, rng = nebula(44, [(0, (0.06, 0.0, 0.0)), (0.35, (0.6, 0.1, 0.05)), (0.7, (1.0, 0.45, 0.15)), (1, (1.0, 0.9, 0.7))], dust=0.85, cx=0.45, cy=0.5, spread=0.6)
save('space-04.jpg', img, 1.35, rng=rng)

# 5 — ringed gas giant
rng = np.random.default_rng(55)
img = np.zeros((H, W, 3), np.float32)
img = stars(img, rng, n=2200, bright=25)
bands = fbm(256, 1024, rng, octaves=6, base=3)
def giant(lat, lon):
    v = ((lat / np.pi + 0.5) * 255).astype(np.int32); u = (((lon + np.pi) / (2 * np.pi)) % 1 * 1023).astype(np.int32)
    b = 0.5 + 0.5 * np.sin(lat * 18 + bands[v, u] * 4)
    return colorize(b, [(0, (0.55, 0.38, 0.25)), (0.5, (0.85, 0.72, 0.52)), (1, (0.95, 0.9, 0.8))])
pcx, pcy, R = W * 0.66, H * 0.52, H * 0.3
tilt = -0.32; ct, st = np.cos(tilt), np.sin(tilt)
RX = (xx - pcx) * ct - (yy - pcy) * st; RY = ((xx - pcx) * st + (yy - pcy) * ct) / 0.22
rd = np.sqrt(RX ** 2 + RY ** 2) / R
ring_tex = np.clip(cv2.resize(rng.random((1, 70)).astype(np.float32), (2000, 1), interpolation=cv2.INTER_CUBIC)[0] * 0.8 + 0.3, 0, 1)
ring = np.where((rd > 1.35) & (rd < 2.25), ring_tex[np.clip(((rd - 1.35) / 0.9 * 1999).astype(int), 0, 1999)], 0) * ((rd < 1.82) | (rd > 1.9))
ring = cv2.GaussianBlur(ring.astype(np.float32), (0, 0), 1.2)
front = ((xx - pcx) * st + (yy - pcy) * ct) > 0
ring_col = np.array([0.85, 0.75, 0.6], np.float32) * (ring * 0.75)[..., None]
img += ring_col * (~front)[..., None]
img = sphere(img, pcx, pcy, R, giant, light=(-0.75, -0.25, 0.6), atmo=(0.9, 0.7, 0.45), atmo_w=0.03, rot=0.4)
shadow = np.clip(((xx - pcx) * 0.75 / R + (yy - pcy) * 0.25 / R + 0.15) * 3, 0, 1)
img += ring_col * front[..., None] * (1 - 0.8 * shadow * (rd < 2.3))[..., None]
img = sphere(img, W * 0.22, H * 0.3, H * 0.035, lambda a, b: np.full(a.shape + (3,), 0.7, np.float32), light=(-0.75, -0.25, 0.6), atmo=(0, 0, 0), atmo_w=0.01)
save('space-05.jpg', img, 1.25, rng=rng)

# 6 — Milky Way band
rng = np.random.default_rng(66)
img = np.zeros((H, W, 3), np.float32)
band_y = H * 0.55 + (xx - W / 2) * -0.35
bd = np.exp(-((yy - band_y) / (H * 0.18)) ** 2)
nz = fbm(H, W, rng, octaves=8, base=5); dd = fbm(H, W, rng, octaves=8, base=7)
img += colorize(nz, [(0, (0.05, 0.15, 0.25)), (0.5, (0.3, 0.45, 0.6)), (1, (1.0, 0.85, 0.65))]) * (bd * (0.4 + nz) * 1.1)[..., None]
img *= (1 - 0.8 * np.clip((dd - 0.5) * 3, 0, 1) * np.exp(-((yy - band_y) / (H * 0.07)) ** 2))[..., None]
img = stars(img, rng, n=5000, bright=30)
dense = np.zeros((H, W, 3), np.float32)
k = 14000; sy = (band_y.mean() + rng.normal(0, H * 0.12, k)); sx = rng.integers(0, W, k)
sy = np.clip(sy + (sx - W / 2) * -0.35 - (band_y.mean() - H * 0.55), 0, H - 1).astype(int)
np.add.at(dense, (sy, sx), 0.25)
img += cv2.GaussianBlur(dense, (0, 0), 0.5)
save('space-06.jpg', img, 1.3, rng=rng)

# 7 — eclipse / ring of light
rng = np.random.default_rng(77)
img = np.zeros((H, W, 3), np.float32)
img = stars(img, rng, n=2500, bright=25)
img, _ = img + nebula(78, [(0, (0, 0, 0.02)), (0.5, (0.05, 0.2, 0.35)), (1, (0.3, 0.7, 0.9))], gain=0.5, dust=0.7, cx=0.3, cy=0.3)[0] * 0.6, None
ex, ey, ER = W * 0.5, H * 0.45, H * 0.22
dist = np.sqrt((xx - ex) ** 2 + (yy - ey) ** 2) / ER
corona = np.where(dist > 1, np.exp(-(dist - 1) * 9) * 3 + np.exp(-(dist - 1) * 2) * 0.5, 0)
angn = fbm(H, W, rng, octaves=6, base=8)
img += np.array([1.0, 0.75, 0.45], np.float32) * (corona * (0.6 + angn))[..., None]
img[dist <= 1] = 0.004
bead = np.exp(-(((xx - (ex + ER * 0.72)) ** 2 + (yy - (ey - ER * 0.69)) ** 2) / (2 * 10 ** 2)))
img += np.array([1.0, 0.95, 0.85], np.float32) * (bead * 12)[..., None]
img += np.array([1.0, 0.9, 0.7], np.float32) * cv2.GaussianBlur((bead * 4).astype(np.float32), (0, 0), 40)[..., None]
save('space-07.jpg', img, 1.2, rng=rng)

# 8 — teal/green nebula
img, rng = nebula(88, [(0, (0.0, 0.03, 0.04)), (0.4, (0.02, 0.35, 0.4)), (0.75, (0.35, 0.85, 0.7)), (1, (0.95, 1.0, 0.9))], cx=0.6, cy=0.55, spread=0.6)
save('space-08.jpg', img, 1.35, rng=rng)
