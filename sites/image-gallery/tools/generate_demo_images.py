#!/usr/bin/env python3
"""Generate the gallery's 18 demo images procedurally.

Every image is original: drawn from fixed random seeds with Pillow (no photos,
no downloads), so the output is the same on every run with the same Pillow and
libwebp versions. For each scene the script writes

    img/<id>-large.webp   longest side 1600 px, WebP quality 80
    img/<id>-thumb.webp   longest side 480 px

then rewrites images.json and the static <noscript> grid in index.html.
Alt text, captions and categories live in SCENES below.

Usage:
    python3 tools/generate_demo_images.py              # all scenes
    python3 tools/generate_demo_images.py --only dune-night --only retro-sun
    python3 tools/generate_demo_images.py --site-dir /tmp/copy-of-site

Requires Python 3.9+ and Pillow with WebP support.
"""

from __future__ import annotations

import argparse
import math
import random
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

import gallery_data as gd

SS = 2  # supersampling factor: draw at 2x, then downsample for smooth edges

Color = tuple  # (r, g, b)


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------


def hexc(value: str) -> Color:
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else hi if v > hi else v


def mix(a: Color, b: Color, t: float) -> Color:
    t = clamp(t)
    return tuple(int(round(x + (y - x) * t)) for x, y in zip(a, b))


def smooth(t: float) -> float:
    t = clamp(t)
    return t * t * (3 - 2 * t)


def sample(stops: list[tuple[float, str]], t: float) -> Color:
    """Colour at t (0..1) on a gradient given as [(position, '#hex'), ...]."""
    pts = [(p, hexc(c)) for p, c in stops]
    if t <= pts[0][0]:
        return pts[0][1]
    for (p0, c0), (p1, c1) in zip(pts, pts[1:]):
        if t <= p1:
            return mix(c0, c1, smooth((t - p0) / (p1 - p0)) * 0.5 + (t - p0) / (p1 - p0) * 0.5)
    return pts[-1][1]


def vgradient(size: tuple[int, int], stops, top: float = 0.0, bottom: float = 1.0) -> Image.Image:
    """Vertical gradient; stops are positions between `top` and `bottom` (fractions of height)."""
    w, h = size
    col = Image.new("RGB", (1, h))
    span = max(1e-6, bottom - top)
    col.putdata([sample(stops, (y / (h - 1) - top) / span) for y in range(h)])
    return col.resize((w, h), Image.NEAREST)


def vmask(size: tuple[int, int], y0: float, y1: float, a0: float, a1: float) -> Image.Image:
    """L mask fading from alpha a0 at y0 to a1 at y1 (pixels), constant outside."""
    w, h = size
    col = Image.new("L", (1, h))
    vals = []
    for y in range(h):
        t = clamp((y - y0) / max(1e-6, y1 - y0))
        vals.append(int(round(255 * (a0 + (a1 - a0) * smooth(t)))))
    col.putdata(vals)
    return col.resize((w, h), Image.NEAREST)


def solid(size, color: Color) -> Image.Image:
    return Image.new("RGB", size, color)


def paint(img: Image.Image, color: Color, mask: Image.Image) -> Image.Image:
    """Blend a flat colour over img through mask (normal blending)."""
    return Image.composite(solid(img.size, color), img, mask)


def light(img: Image.Image, color: Color, mask: Image.Image) -> Image.Image:
    """Add light: screen-blend a colour through mask."""
    layer = Image.composite(solid(img.size, color), solid(img.size, (0, 0, 0)), mask)
    return ImageChops.screen(img, layer)


def scale_mask(mask: Image.Image, factor: float) -> Image.Image:
    return mask.point(lambda v: int(clamp(v * factor / 255) * 255))


def glow(size, cx: float, cy: float, radius: float, strength: float = 1.0, falloff: float = 2.0) -> Image.Image:
    """Soft round glow as an L mask."""
    w, h = size
    r = max(2, int(radius))
    # radial_gradient() is 0 at the centre and reaches 255 only in the corners
    # (radius 128 * sqrt(2)), so rescale it to reach zero at the inscribed circle.
    g = Image.radial_gradient("L")
    g = g.point(lambda v: int(255 * strength * max(0.0, 1 - v * math.sqrt(2) / 255) ** falloff))
    g = g.resize((2 * r, 2 * r), Image.BILINEAR)
    mask = Image.new("L", size, 0)
    mask.paste(g, (int(cx - r), int(cy - r)))
    return mask


def disc_mask(size, cx, cy, r) -> Image.Image:
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    return mask


def noise_clouds(size, rng: random.Random, cells: tuple[int, int], octaves: int = 3) -> Image.Image:
    """Smooth value noise (L) by upscaling small random grids."""
    w, h = size
    out = None
    cw, ch = cells
    weight = 1.0
    total = 0.0
    for _ in range(octaves):
        small = Image.frombytes("L", (cw, ch), bytes(rng.randrange(256) for _ in range(cw * ch)))
        layer = small.resize((w, h), Image.BICUBIC)
        out = layer if out is None else Image.blend(out, layer, weight / (total + weight))
        total += weight
        weight *= 0.5
        cw, ch = cw * 2, ch * 2
    return out


def fractal(rng: random.Random, n: int, roughness: float, ends=(None, None)) -> list[float]:
    """Midpoint displacement: n+1 values, normalised to 0..1."""
    size = 1
    while size < n:
        size *= 2
    pts = [0.0] * (size + 1)
    pts[0] = rng.uniform(-1, 1) if ends[0] is None else ends[0]
    pts[size] = rng.uniform(-1, 1) if ends[1] is None else ends[1]
    step, scale = size, 1.0
    while step > 1:
        half = step // 2
        for i in range(half, size, step):
            pts[i] = (pts[i - half] + pts[i + half]) / 2 + rng.uniform(-1, 1) * scale
        scale *= roughness
        step = half
    lo, hi = min(pts), max(pts)
    norm = [(p - lo) / (hi - lo or 1) for p in pts]
    return [norm[round(i * size / n)] for i in range(n + 1)]


def ridge(w: int, h: int, base: float, height: float, profile: list[float], power: float = 1.0):
    """Polygon of a ridge whose top follows the profile, closed at the bottom edge."""
    n = len(profile) - 1
    pts = [(-2, h + 2)]
    for i, p in enumerate(profile):
        pts.append((i * (w + 4) / n - 2, base - height * (p ** power)))
    pts.append((w + 2, h + 2))
    return pts


def stars(img: Image.Image, rng: random.Random, count: int, y_max: float, tint=(235, 240, 255),
          density_power: float = 1.0, size: float = 1.0, glow_share: float = 0.03) -> Image.Image:
    """Scatter stars over the top part of img (draw before the foreground)."""
    w, h = img.size
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    halo = Image.new("L", img.size, 0)
    hd = ImageDraw.Draw(halo)
    for _ in range(count):
        x = rng.uniform(0, w)
        y = y_max * rng.random() ** density_power
        b = rng.random() ** 2.6
        r = SS * size * (0.45 + 1.15 * b)
        warm = rng.random()
        col = mix(tint, (255, 214, 170), 0.6) if warm < 0.12 else mix(tint, (170, 200, 255), 0.5) if warm > 0.85 else tint
        alpha = int(255 * (0.35 + 0.65 * b))
        d.ellipse([x - r, y - r, x + r, y + r], fill=col + (alpha,))
        if b > 1 - glow_share * 6 and rng.random() < 0.5:
            gr = r * 4
            hd.ellipse([x - gr, y - gr, x + gr, y + gr], fill=int(90 * b))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    halo = halo.filter(ImageFilter.GaussianBlur(3 * SS))
    return light(img, tint, halo)


def milky_way(img: Image.Image, rng: random.Random, p0, p1, width: float, strength: float = 0.5) -> Image.Image:
    w, h = img.size
    band = Image.new("L", img.size, 0)
    ImageDraw.Draw(band).line([p0, p1], fill=255, width=int(width))
    band = band.filter(ImageFilter.GaussianBlur(width * 0.45))
    clouds = noise_clouds(img.size, rng, (14, 9), octaves=4)
    clouds = ImageOps.autocontrast(clouds).point(lambda v: int(255 * (v / 255) ** 1.6))
    glow_mask = ImageChops.multiply(band, clouds)
    img = light(img, (196, 186, 230), scale_mask(glow_mask, strength))
    # dark dust lane along the band
    lane = Image.new("L", img.size, 0)
    off = width * 0.12
    ImageDraw.Draw(lane).line([(p0[0] + off, p0[1] + off), (p1[0] + off, p1[1] + off)], fill=255, width=int(width * 0.18))
    lane = ImageChops.multiply(lane.filter(ImageFilter.GaussianBlur(width * 0.12)), clouds)
    img = paint(img, (10, 12, 30), scale_mask(lane, 0.45))
    # many tiny stars concentrated in the band
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    length = math.hypot(dx, dy)
    nx, ny = -dy / length, dx / length
    for _ in range(int(length * 1.1)):
        t = rng.random()
        o = rng.gauss(0, width * 0.28)
        x, y = p0[0] + dx * t + nx * o, p0[1] + dy * t + ny * o
        r = SS * (0.35 + 0.5 * rng.random() ** 3)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(235, 235, 255, int(60 + 120 * rng.random() ** 2)))
    return Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")


def spruce(draw: ImageDraw.ImageDraw, x: float, base: float, height: float, color: Color, rng: random.Random) -> None:
    """A spruce silhouette: a zigzag cone on a short trunk."""
    tiers = rng.randint(6, 9)
    half_w = height * rng.uniform(0.17, 0.22)
    trunk_h = height * 0.06
    top = base - height
    left, right = [], []
    for k in range(tiers):
        f = k / tiers  # 0 at bottom
        y = base - trunk_h - (height - trunk_h) * f
        hw = half_w * (1 - f) ** 0.9
        step = (height - trunk_h) / tiers
        left += [(x - hw, y), (x - hw * 0.35, y - step * 0.55)]
        right += [(x + hw * 0.35, y - step * 0.55), (x + hw, y)]
    poly = [(x - half_w * 0.08, base)] + left + [(x, top)] + right[::-1] + [(x + half_w * 0.08, base)]
    draw.polygon(poly, fill=color)


def treeline(img: Image.Image, rng: random.Random, base_fn: Callable[[float], float], x0: float, x1: float,
             h_min: float, h_max: float, color: Color, spacing: float) -> None:
    d = ImageDraw.Draw(img)
    x = x0
    while x < x1:
        hgt = rng.uniform(h_min, h_max)
        spruce(d, x, base_fn(x) + hgt * 0.02, hgt, color, rng)
        x += spacing * rng.uniform(0.45, 1.2)


def reflect(img: Image.Image, horizon: int, darken: float, blur: tuple[float, float], tint: Color | None = None,
            ripples: random.Random | None = None) -> Image.Image:
    """Mirror everything above the horizon into the area below it."""
    w, h = img.size
    depth = h - horizon
    src_top = max(0, horizon - depth)
    above = img.crop((0, src_top, w, horizon)).transpose(Image.FLIP_TOP_BOTTOM)
    if above.height < depth:
        pad = Image.new("RGB", (w, depth), above.getpixel((0, above.height - 1)))
        pad.paste(above, (0, 0))
        above = pad
    above = above.filter(ImageFilter.GaussianBlur(blur))
    if tint:
        above = Image.blend(above, solid(above.size, tint), 0.25)
    above = ImageChops.multiply(above, solid(above.size, tuple(int(255 * darken) for _ in range(3))))
    if ripples:
        d = ImageDraw.Draw(above)
        for _ in range(int(depth * 0.35)):
            y = depth * ripples.random() ** 1.6
            x = ripples.uniform(-0.1, 1.0) * w
            length = ripples.uniform(0.03, 0.25) * w * (0.3 + y / depth)
            shade = ripples.choice((0.82, 0.88, 1.12))
            px = above.getpixel((int(clamp(x / w, 0, 0.999) * w), int(min(y, depth - 1))))
            d.line([(x, y), (x + length, y)], fill=tuple(min(255, int(c * shade)) for c in px), width=max(1, int(SS * (0.6 + y / depth * 1.4))))
    out = img.copy()
    out.paste(above, (0, horizon))
    return out


def add_grain(img: Image.Image, seed: int, amount: int) -> Image.Image:
    """Tiled, seeded grain: a light dither that hides banding in smooth gradients."""
    if amount <= 0:
        return img
    rng = random.Random(seed)
    tile = Image.frombytes("L", (128, 128), bytes(rng.randrange(256) for _ in range(128 * 128)))
    tile = tile.point(lambda v: int(round(128 + (v - 128) * amount / 128)))
    noise = Image.new("L", img.size)
    for y in range(0, img.height, 128):
        for x in range(0, img.width, 128):
            noise.paste(tile, (x, y))
    return ImageChops.add(img, Image.merge("RGB", (noise, noise, noise)), 1.0, -128)


# ---------------------------------------------------------------------------
# Scenes. Each takes the canvas size (already supersampled) and a seeded RNG.
# ---------------------------------------------------------------------------


def mountain_layers(img, rng, layers, fog_color, fog_height, power=1.15):
    """Draw ridges back to front with fog pooling in front of each one."""
    w, h = img.size
    for i, (base, height, rough, color, fog) in enumerate(layers):
        profile = fractal(rng, 512, rough)
        ImageDraw.Draw(img).polygon(ridge(w, h, base * h, height * h, profile, power), fill=hexc(color))
        if fog > 0:
            mask = vmask(img.size, base * h - fog_height * h, base * h + 0.02 * h, 0.0, fog)
            img = paint(img, hexc(fog_color), mask)
    return img


def scene_alpine_dawn(size, rng):
    w, h = size
    img = vgradient(size, [(0, "#22305a"), (0.3, "#5c4a86"), (0.52, "#c47b93"), (0.7, "#f2a988"), (0.86, "#fcd9a8"), (1, "#fde8c4")], 0, 0.62)
    sun_x, sun_y = 0.63 * w, 0.535 * h
    img = light(img, hexc("#ffb27a"), glow(size, sun_x, sun_y, 0.55 * w, 0.55, 2.2))
    img = light(img, hexc("#ffe2b3"), glow(size, sun_x, sun_y, 0.12 * w, 0.9, 1.6))
    img = paint(img, hexc("#fff4dc"), disc_mask(size, sun_x, sun_y, 0.028 * w))
    layers = [
        (0.585, 0.11, 0.52, "#d99b9b", 0.55),
        (0.64, 0.13, 0.52, "#b57b8e", 0.5),
        (0.71, 0.15, 0.54, "#8d6184", 0.45),
        (0.79, 0.17, 0.55, "#654a72", 0.38),
        (0.88, 0.2, 0.56, "#41325a", 0.28),
        (0.985, 0.22, 0.58, "#251c3b", 0.0),
    ]
    return mountain_layers(img, rng, layers, "#f6c2a0", 0.07)


def scene_violet_dusk(size, rng):
    w, h = size
    img = vgradient(size, [(0, "#140f33"), (0.35, "#3b2266"), (0.62, "#8e3f86"), (0.82, "#e0688a"), (1, "#ffad7a")], 0, 0.66)
    img = stars(img, rng, 260, 0.38 * h, density_power=1.8, size=0.9)
    mx, my, mr = 0.7 * w, 0.17 * h, 0.05 * w
    img = light(img, hexc("#ffd9e8"), glow(size, mx, my, mr * 5, 0.35, 2.5))
    moon = ImageChops.subtract(disc_mask(size, mx, my, mr), disc_mask(size, mx + mr * 0.45, my - mr * 0.2, mr * 0.95))
    img = paint(img, hexc("#fff1e0"), moon)
    layers = [
        (0.63, 0.1, 0.5, "#c0567f", 0.5),
        (0.7, 0.12, 0.52, "#963f78", 0.45),
        (0.78, 0.13, 0.54, "#6c2c69", 0.4),
        (0.87, 0.15, 0.55, "#45204f", 0.3),
        (0.99, 0.17, 0.57, "#22122f", 0.0),
    ]
    return mountain_layers(img, rng, layers, "#f07c8c", 0.06)


def scene_starry_peaks(size, rng):
    w, h = size
    img = vgradient(size, [(0, "#04061a"), (0.55, "#0d1840"), (0.85, "#1b3363"), (1, "#2f5878")], 0, 0.7)
    img = milky_way(img, rng, (0.05 * w, 0.85 * h), (0.85 * w, -0.1 * h), 0.2 * h, strength=0.55)
    img = stars(img, rng, 2600, 0.75 * h, size=1.0)
    img = light(img, hexc("#3c6e8a"), glow(size, 0.3 * w, 0.72 * h, 0.5 * w, 0.4, 2.0))
    layers = [
        (0.7, 0.16, 0.53, "#1d2c4d", 0.25),
        (0.8, 0.2, 0.55, "#141f39", 0.18),
        (0.9, 0.18, 0.56, "#0c1428", 0.1),
        (1.0, 0.16, 0.58, "#060a16", 0.0),
    ]
    return mountain_layers(img, rng, layers, "#2c4a6e", 0.05, power=1.3)


def scene_misty_valley(size, rng):
    w, h = size
    img = vgradient(size, [(0, "#8ea7c2"), (0.6, "#c4d2df"), (1, "#e3e9ee")], 0, 0.55)
    img = light(img, hexc("#fff6e4"), glow(size, 0.3 * w, 0.42 * h, 0.35 * w, 0.4, 2.0))
    colors = ["#b9c8d6", "#a3b5c6", "#8ca1b5", "#7389a1", "#5b718b", "#435a74", "#2d415a", "#1b2b3f"]
    layers = []
    for i, c in enumerate(colors):
        base = 0.42 + i * 0.075
        layers.append((base, 0.07 + i * 0.012, 0.48 + i * 0.012, c, 0.6 - i * 0.06 if i < 7 else 0.0))
    img = mountain_layers(img, rng, layers, "#dfe6ec", 0.06)
    # spruces on the nearest slope
    profile = fractal(rng, 256, 0.45)
    base_fn = lambda x: h * 1.0 - h * 0.06 * profile[int(clamp(x / w, 0, 1) * 256)]  # noqa: E731
    treeline(img, rng, base_fn, -0.02 * w, 1.02 * w, 0.06 * h, 0.13 * h, hexc("#121e2d"), 0.028 * w)
    d = ImageDraw.Draw(img)
    for _ in range(5):  # a few birds
        bx, by, s = rng.uniform(0.45, 0.8) * w, rng.uniform(0.18, 0.32) * h, rng.uniform(0.006, 0.011) * w
        d.line([(bx - s, by - s * 0.4), (bx, by), (bx + s, by - s * 0.5)], fill=hexc("#3a4a5e"), width=max(2, int(s * 0.18)), joint="curve")
    return img


def sea_glitter(img, rng, cx, horizon, color: Color, spread: float, rows: int, strength: float = 1.0):
    """Sun or moon reflection: short bright dashes in a column widening towards the viewer."""
    w, h = img.size
    mask = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(mask)
    for _ in range(rows):
        t = rng.random() ** 1.4
        y = horizon + 2 + t * (h - horizon)
        half = spread * (0.15 + t * 1.2)
        x = cx + rng.gauss(0, half * 0.45)
        length = (0.004 + 0.03 * t) * w * rng.uniform(0.4, 1.4)
        falloff = math.exp(-((x - cx) / (half + 1)) ** 2)
        d.line([(x - length / 2, y), (x + length / 2, y)], fill=int(255 * strength * falloff * (0.5 + 0.5 * rng.random())), width=max(1, int(SS * (0.6 + 2.2 * t))))
    mask = mask.filter(ImageFilter.GaussianBlur(0.6 * SS))
    return light(img, color, mask)


def waves(img, rng, horizon, count, light_c: Color, dark_c: Color, alpha: float = 0.25):
    w, h = img.size
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    for _ in range(count):
        t = rng.random() ** 1.7
        y = horizon + 3 + t * (h - horizon)
        x = rng.uniform(-0.1, 1) * w
        length = (0.01 + 0.08 * t) * w * rng.uniform(0.4, 1.3)
        col = light_c if rng.random() < 0.5 else dark_c
        d.line([(x, y), (x + length, y)], fill=col + (int(255 * alpha * rng.uniform(0.4, 1)),), width=max(1, int(SS * (0.5 + 2 * t))))
    return Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")


def islands(img, rng, horizon, specs):
    """Low island silhouettes sitting on the horizon. specs: (x0, x1, height, roughness, colour)."""
    w, h = img.size
    d = ImageDraw.Draw(img)
    for x0, x1, height, rough, color in specs:
        n = 128
        prof = fractal(rng, n, rough, ends=(-1.6, -1.6))
        pts = [(x0 * w, horizon + 1)]
        for i, p in enumerate(prof):
            env = math.sin(math.pi * i / n) ** 0.6
            pts.append((x0 * w + (x1 - x0) * w * i / n, horizon - height * h * p * env))
        pts.append((x1 * w, horizon + 1))
        d.polygon(pts, fill=hexc(color))


def scene_island_sunset(size, rng):
    w, h = size
    hz = int(0.6 * h)
    img = vgradient(size, [(0, "#25366b"), (0.35, "#7a4f8a"), (0.65, "#e07a63"), (0.88, "#fbb978"), (1, "#ffe0a3")], 0, 0.6)
    sx, sy = 0.44 * w, hz - 0.012 * h
    img = light(img, hexc("#ff9e66"), glow(size, sx, sy, 0.6 * w, 0.6, 2.3))
    img = light(img, hexc("#ffd99a"), glow(size, sx, sy, 0.12 * w, 0.9, 1.5))
    img = paint(img, hexc("#fff2cf"), disc_mask(size, sx, sy, 0.045 * w))
    islands(img, rng, hz, [
        (0.62, 0.9, 0.045, 0.55, "#b96a6e"),
        (-0.05, 0.3, 0.11, 0.5, "#3b2440"),
        (0.74, 0.98, 0.07, 0.52, "#4a2a46"),
    ])
    img = reflect(img, hz, 0.78, (1.5 * SS, 5 * SS), tint=hexc("#41305c"))
    sea = vmask(size, hz, h, 0.0, 0.75)
    img = paint(img, hexc("#1d2146"), sea)
    img = sea_glitter(img, rng, sx, hz, hexc("#ffd59a"), 0.09 * w, 2400)
    img = waves(img, rng, hz, 900, hexc("#f7b38a"), hexc("#151935"), 0.22)
    return img


def scene_moonlit_bay(size, rng):
    w, h = size
    hz = int(0.56 * h)
    img = vgradient(size, [(0, "#050817"), (0.6, "#101c3c"), (1, "#22385e")], 0, 0.56)
    img = stars(img, rng, 900, 0.5 * h, density_power=1.2, size=0.9)
    mx, my, mr = 0.5 * w, 0.25 * h, 0.065 * w
    img = light(img, hexc("#9db4dc"), glow(size, mx, my, 0.7 * w, 0.45, 2.4))
    img = light(img, hexc("#e8eefc"), glow(size, mx, my, mr * 2.2, 0.8, 1.8))
    img = paint(img, hexc("#f4f1e6"), disc_mask(size, mx, my, mr))
    craters = Image.new("L", size, 0)
    cd = ImageDraw.Draw(craters)
    for _ in range(9):
        a, rr = rng.uniform(0, 2 * math.pi), rng.uniform(0, 0.7) * mr
        cr = rng.uniform(0.08, 0.22) * mr
        cx, cy = mx + math.cos(a) * rr, my + math.sin(a) * rr
        cd.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=40)
    img = paint(img, hexc("#b8b4a8"), ImageChops.multiply(craters.filter(ImageFilter.GaussianBlur(mr * 0.08)), disc_mask(size, mx, my, mr)))
    d = ImageDraw.Draw(img)
    # headlands framing the bay
    left = fractal(rng, 128, 0.5)
    pts = [(-2, hz + 1)] + [(-2 + 0.36 * w * i / 128, hz - 0.2 * h * (1 - i / 128) ** 0.7 * (0.75 + 0.25 * p)) for i, p in enumerate(left)] + [(0.36 * w, hz + 1)]
    d.polygon(pts, fill=hexc("#070b18"))
    right = fractal(rng, 128, 0.5)
    pts = [(0.66 * w, hz + 1)] + [(0.66 * w + 0.36 * w * i / 128, hz - 0.14 * h * (i / 128) ** 0.6 * (0.8 + 0.2 * p)) for i, p in enumerate(right)] + [(w + 2, hz + 1)]
    d.polygon(pts, fill=hexc("#080c1a"))
    # lighthouse on the right headland
    lx = 0.86 * w
    ly = hz - 0.14 * h * ((lx - 0.66 * w) / (0.36 * w)) ** 0.6 * 0.9
    d.polygon([(lx - 0.012 * w, ly + 0.01 * h), (lx + 0.012 * w, ly + 0.01 * h), (lx + 0.007 * w, ly - 0.075 * h), (lx - 0.007 * w, ly - 0.075 * h)], fill=hexc("#0c1122"))
    img = light(img, hexc("#ffd27a"), glow(size, lx, ly - 0.08 * h, 0.05 * w, 0.9, 1.6))
    img = paint(img, hexc("#fff0c4"), disc_mask(size, lx, ly - 0.08 * h, 0.006 * w))
    img = reflect(img, hz, 0.55, (1.5 * SS, 4 * SS))
    img = paint(img, hexc("#060b1c"), vmask(size, hz, h, 0.1, 0.7))
    img = sea_glitter(img, rng, mx, hz, hexc("#dfe6f5"), 0.12 * w, 3000, 0.9)
    img = waves(img, rng, hz, 700, hexc("#5e7398"), hexc("#03060f"), 0.2)
    return img


def scene_archipelago(size, rng):
    w, h = size
    hz = int(0.52 * h)
    img = vgradient(size, [(0, "#4f8fc9"), (0.6, "#9cc7e6"), (1, "#e4f0f4")], 0, 0.52)
    for _ in range(7):  # puffy clouds: clusters of circles with a flat base
        cx, base_y = rng.uniform(-0.05, 1.05) * w, rng.uniform(0.12, 0.36) * h
        cw = rng.uniform(0.12, 0.26) * w * (0.6 + base_y / h)
        cloud = Image.new("L", size, 0)
        cd = ImageDraw.Draw(cloud)
        for _ in range(14):
            dx = rng.uniform(-0.5, 0.5) * cw
            r = cw * rng.uniform(0.08, 0.18) * (1.25 - abs(dx) / cw * 1.6)
            cd.ellipse([cx + dx - r, base_y - r * 1.5, cx + dx + r, base_y + r * 0.5], fill=255)
        cd.rectangle([0, base_y, w, h], fill=0)
        cloud = cloud.filter(ImageFilter.GaussianBlur(0.004 * w))
        img = paint(img, hexc("#c7d6e6"), scale_mask(cloud, 0.85))
        lifted = Image.new("L", size, 0)
        lifted.paste(cloud, (0, -int(0.012 * h)))
        img = paint(img, hexc("#fbfdff"), scale_mask(lifted, 0.9))
    islands(img, rng, hz, [
        (0.1, 0.4, 0.035, 0.5, "#8fb0bf"),
        (0.55, 0.95, 0.04, 0.5, "#86a8b8"),
        (0.35, 0.62, 0.06, 0.52, "#6a8f97"),
        (-0.05, 0.22, 0.08, 0.52, "#4f7a72"),
        (0.7, 1.05, 0.1, 0.55, "#36614f"),
    ])
    img = reflect(img, hz, 0.85, (1.2 * SS, 3 * SS), tint=hexc("#2a8fa6"))
    img = paint(img, hexc("#13657a"), vmask(size, hz, h, 0.35, 0.85))
    img = waves(img, rng, hz, 1400, hexc("#d8f3f5"), hexc("#0b4a5c"), 0.25)
    return img


def aurora(img, rng, base_y: float, amp: float, height: float, low: Color, high: Color, intensity: float = 1.0,
           x_range=(0.0, 1.0)) -> Image.Image:
    """Aurora curtain: thin vertical rays rising from a folded lower edge, green below, violet above."""
    w, h = img.size
    low_mask = Image.new("L", img.size, 0)
    high_mask = Image.new("L", img.size, 0)
    dl, dh = ImageDraw.Draw(low_mask), ImageDraw.Draw(high_mask)
    folds = [(amp * 0.6, rng.uniform(0.6, 1.0), rng.uniform(0, 6.3)),
             (amp * 0.5, rng.uniform(1.8, 2.6), rng.uniform(0, 6.3)),
             (amp * 0.3, rng.uniform(4.0, 6.0), rng.uniform(0, 6.3)),
             (amp * 0.12, rng.uniform(9.0, 12.0), rng.uniform(0, 6.3))]
    gaps = [(rng.uniform(1.5, 4.0), rng.uniform(0, 6.3)) for _ in range(2)]
    n = w // SS + 3
    raw = [rng.random() for _ in range(n)]
    slow = [rng.random() for _ in range(n // 12 + 3)]
    rays = []
    for i in range(n):  # fine rays modulated by broader bright bundles
        fine = (raw[i - 1] + 2 * raw[i] + raw[(i + 1) % n]) / 4
        j, fr = divmod(i / 12, 1)
        bundle = slow[int(j)] * (1 - fr) + slow[int(j) + 1] * fr
        rays.append(clamp(0.25 * fine + 0.85 * bundle * bundle + 0.1))
    segments = 30
    x0, x1 = x_range
    for x in range(int(x0 * w), int(x1 * w), SS):
        t = x / w
        ray = rays[x // SS] ** 1.5
        y0 = base_y + sum(a * math.sin(2 * math.pi * f * t + p) for a, f, p in folds) + (ray - 0.3) * 0.012 * h
        env = clamp(0.55 + 0.7 * sum(math.sin(2 * math.pi * f * t + p) for f, p in gaps) / 2)
        edge = smooth((t - x0) / 0.1) * smooth((x1 - t) / 0.1)
        inten = clamp(intensity * edge * env * (0.3 + 1.0 * ray * ray))
        tall = height * (0.4 + 0.6 * ray) * (0.7 + 0.3 * env)
        for k in range(segments):
            f0, f1 = k / segments, (k + 1) / segments
            ya, yb = y0 - tall * f0, y0 - tall * f1
            fade = (1 - f0) ** 1.8
            if f0 < 0.35:
                dl.line([(x, ya), (x, yb)], fill=int(255 * inten * fade), width=SS)
            else:
                dh.line([(x, ya), (x, yb)], fill=int(255 * inten * fade * 1.5), width=SS)
        dl.line([(x, y0 - 0.006 * h), (x, y0)], fill=int(255 * min(1.0, inten * 1.3)), width=SS)
        for k in range(6):  # light leaking a little below the lower edge
            ya = y0 + k * 0.004 * h
            dl.line([(x, ya), (x, ya + 0.004 * h)], fill=int(255 * inten * 0.3 * (1 - k / 6) ** 2), width=SS)
    low_mask = low_mask.filter(ImageFilter.GaussianBlur((1.0 * SS, 1.5 * SS)))
    high_mask = high_mask.filter(ImageFilter.GaussianBlur((1.5 * SS, 5 * SS)))
    img = light(img, high, scale_mask(high_mask, 0.85))
    img = light(img, low, low_mask)
    # diffuse glow around the whole curtain, spreading below the lower edge as well
    haze = ImageChops.lighter(low_mask, high_mask).filter(ImageFilter.GaussianBlur(0.045 * w))
    img = light(img, mix(low, high, 0.3), scale_mask(haze, 0.45))
    # mostly vertical glow so the sky under the lower edge is lit too (no hard "hill" outline)
    drop = low_mask.filter(ImageFilter.GaussianBlur((0.004 * w, 0.06 * h)))
    return light(img, low, scale_mask(drop, 0.9))


def scene_aurora_lake(size, rng):
    w, h = size
    hz = int(0.63 * h)
    img = vgradient(size, [(0, "#03060f"), (0.6, "#08182a"), (1, "#0f2c3d")], 0, 0.63)
    img = stars(img, rng, 1500, 0.62 * h, size=0.95)
    img = aurora(img, rng, 0.33 * h, 0.04 * h, 0.2 * h, hexc("#38e0b0"), hexc("#ff5ca8"), 0.55, (0.1, 0.8))
    img = aurora(img, rng, 0.47 * h, 0.07 * h, 0.34 * h, hexc("#4dffa0"), hexc("#b05cff"), 1.0)
    d = ImageDraw.Draw(img)
    prof = fractal(rng, 256, 0.55)
    d.polygon(ridge(w, h, hz + 2, 0.12 * h, prof, 1.3), fill=hexc("#07101a"))
    base_fn = lambda x: hz + 2  # noqa: E731
    treeline(img, rng, base_fn, -0.02 * w, 0.18 * w, 0.06 * h, 0.16 * h, hexc("#030609"), 0.02 * w)
    treeline(img, rng, base_fn, 0.82 * w, 1.02 * w, 0.05 * h, 0.14 * h, hexc("#030609"), 0.02 * w)
    img = reflect(img, hz + 2, 0.6, (1.5 * SS, 3 * SS), ripples=rng)
    img = paint(img, hexc("#02060c"), vmask(size, hz, h, 0.1, 0.6))
    # dark shoreline strip
    ImageDraw.Draw(img).rectangle([0, hz, w, hz + 0.006 * h], fill=hexc("#03070c"))
    return img


def scene_aurora_forest(size, rng):
    w, h = size
    img = vgradient(size, [(0, "#040713"), (0.6, "#0a1a2e"), (1, "#10303e")], 0, 0.85)
    img = stars(img, rng, 1500, 0.85 * h, size=0.95)
    img = aurora(img, rng, 0.32 * h, 0.05 * h, 0.24 * h, hexc("#5cf3d4"), hexc("#ff6fb5"), 0.6, (0.0, 0.75))
    img = aurora(img, rng, 0.47 * h, 0.1 * h, 0.34 * h, hexc("#57ff9a"), hexc("#a65cff"), 1.0)
    # snowy ground lit faintly green
    ground = fractal(rng, 256, 0.4)
    gfn = lambda x: 0.86 * h - 0.04 * h * ground[int(clamp(x / w, 0, 1) * 256)]  # noqa: E731
    d = ImageDraw.Draw(img)
    d.polygon([(-2, h + 2)] + [(x, gfn(x)) for x in range(0, w + 8, 8)] + [(w + 2, h + 2)], fill=hexc("#1c3440"))
    img = paint(img, hexc("#0b1820"), vmask(size, 0.84 * h, h, 0.0, 0.85))
    treeline(img, rng, lambda x: gfn(x) + 0.03 * h, -0.02 * w, 1.02 * w, 0.12 * h, 0.3 * h, hexc("#03070b"), 0.07 * w)
    treeline(img, rng, lambda x: gfn(x) + 0.06 * h, -0.02 * w, 1.02 * w, 0.18 * h, 0.4 * h, hexc("#010305"), 0.11 * w)
    # snowbank in front, hiding the tree bases
    bank = fractal(rng, 256, 0.35)
    bfn = lambda x: 0.92 * h - 0.025 * h * bank[int(clamp(x / w, 0, 1) * 256)]  # noqa: E731
    front = Image.new("L", size, 0)
    ImageDraw.Draw(front).polygon([(-2, h + 2)] + [(x, bfn(x)) for x in range(0, w + 8, 8)] + [(w + 2, h + 2)], fill=255)
    snow = vgradient(size, [(0, "#2a4a55"), (1, "#0b161c")], 0.88, 1.0)
    return Image.composite(snow, img, front)


def scene_star_trails(size, rng):
    w, h = size
    img = vgradient(size, [(0, "#03050f"), (0.55, "#0a1430"), (0.85, "#173058"), (1, "#2b4c6e")], 0, 0.78)
    cx, cy = 0.62 * w, 0.27 * h
    overlay = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    span = 38
    for _ in range(900):
        r = (rng.random() ** 0.8) * 1.25 * w
        start = rng.uniform(0, 360)
        b = rng.random() ** 2.2
        tint = rng.random()
        col = (255, 226, 190) if tint < 0.2 else (190, 214, 255) if tint > 0.75 else (240, 244, 255)
        d.arc([cx - r, cy - r, cx + r, cy + r], start, start + span, fill=col + (int(60 + 195 * b),), width=max(1, int(SS * (0.5 + 1.3 * b))))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    img = paint(img, hexc("#ffffff"), disc_mask(size, cx, cy, 0.003 * w))
    img = light(img, hexc("#3a5d86"), glow(size, 0.4 * w, 0.85 * h, 0.6 * w, 0.4, 2.0))
    # hill, lone spruce and a cabin with a lit window
    prof = fractal(rng, 256, 0.35)
    hill = lambda x: 0.8 * h - 0.09 * h * math.sin(math.pi * clamp(x / w)) - 0.02 * h * prof[int(clamp(x / w) * 256)]  # noqa: E731
    dd = ImageDraw.Draw(img)
    dd.polygon([(-2, h + 2)] + [(x, hill(x)) for x in range(0, w + 8, 8)] + [(w + 2, h + 2)], fill=hexc("#05080f"))
    spruce(dd, 0.24 * w, hill(0.24 * w) + 0.005 * h, 0.2 * h, hexc("#05080f"), rng)
    spruce(dd, 0.29 * w, hill(0.29 * w) + 0.005 * h, 0.13 * h, hexc("#05080f"), rng)
    bx, by = 0.68 * w, hill(0.68 * w) + 0.01 * h
    bw, bh = 0.07 * w, 0.045 * h
    dd.rectangle([bx - bw / 2, by - bh, bx + bw / 2, by], fill=hexc("#06090f"))
    dd.polygon([(bx - bw * 0.62, by - bh), (bx + bw * 0.62, by - bh), (bx, by - bh * 1.9)], fill=hexc("#06090f"))
    win = (bx + bw * 0.15, by - bh * 0.7, bx + bw * 0.32, by - bh * 0.35)
    img = light(img, hexc("#ffb35c"), glow(size, (win[0] + win[2]) / 2, (win[1] + win[3]) / 2, 0.06 * w, 0.6, 2.0))
    ImageDraw.Draw(img).rectangle(win, fill=hexc("#ffcf7a"))
    return img


def dunes(img, rng, layers, light_from_left: bool = True):
    """Dune ridges with sharp crests.

    The faces are shaded by the slope of the crest line above them; deeper below
    the crest the shading is taken from further along the ridge, so the lit and
    shadowed faces meet in a slanted ridge line instead of a vertical edge. The
    shading is computed at quarter resolution and scaled up (it is smooth anyway),
    while the crest outline is drawn at full resolution.
    """
    w, h = img.size
    q = 4
    sw, sh = w // q + 1, h // q + 1
    for base, amp, freq, lit, shade, haze, haze_amt in layers:
        lit_c, shade_c, haze_c = hexc(lit), hexc(shade), hexc(haze)
        phase, warp_f, warp_p = rng.uniform(0, 6.3), rng.uniform(0.5, 1.3), rng.uniform(0, 6.3)
        swell_f, swell_p = rng.uniform(0.3, 0.8), rng.uniform(0, 6.3)
        lean = rng.uniform(0.8, 1.4) * (1 if light_from_left else -1)
        k = 2 * math.pi * freq / w

        def top(x: float) -> float:
            u = k * x + phase + 0.9 * math.sin(2 * math.pi * warp_f * x / w + warp_p)
            v = (1 - abs(math.sin(u))) ** 1.6
            swell = 0.5 + 0.5 * math.sin(2 * math.pi * swell_f * x / w + swell_p)
            return base * h - amp * h * (0.35 + 0.65 * swell) * v - 0.03 * h * swell

        lit_s, top_s = [], []
        for xs in range(sw + 1):
            x = xs * q
            slope = (top(x + q) - top(x - q)) / (2 * q)
            facing = -slope if light_from_left else slope
            lit_s.append(smooth(clamp(0.5 + facing * 1.5)))
            top_s.append(top(x) / q)
        depth_px = 0.25 * h / q
        tmap = bytearray(sw * sh)
        dmap = bytearray(sw * sh)
        for y in range(max(0, int(min(top_s))), sh):
            row = y * sw
            for xs in range(sw):
                d = y - top_s[xs]
                if d < 0:
                    d = 0.0
                src = xs + lean * d
                i = int(src)
                if i < 0:
                    v = lit_s[0]
                elif i >= sw:
                    v = lit_s[sw]
                else:
                    fr = src - i
                    v = lit_s[i] * (1 - fr) + lit_s[i + 1] * fr
                tmap[row + xs] = int(255 * v)
                dmap[row + xs] = int(255 * (1 - 0.3 * min(1.0, d / depth_px)))
        t_mask = Image.frombytes("L", (sw, sh), bytes(tmap)).resize((w, h), Image.BILINEAR)
        d_mask = Image.frombytes("L", (sw, sh), bytes(dmap)).resize((w, h), Image.BILINEAR)
        layer = Image.composite(solid(img.size, lit_c), solid(img.size, shade_c), t_mask)
        layer = ImageChops.multiply(layer, Image.merge("RGB", (d_mask, d_mask, d_mask)))
        if haze_amt:
            layer = Image.blend(layer, solid(img.size, haze_c), haze_amt)
        mask = Image.new("L", img.size, 0)
        outline = [(-2, h + 2)] + [(x, top(x)) for x in range(-2, w + 4, 2)] + [(w + 2, h + 2)]
        ImageDraw.Draw(mask).polygon(outline, fill=255)
        img = Image.composite(layer, img, mask)
    return img


def scene_dune_sunrise(size, rng):
    w, h = size
    img = vgradient(size, [(0, "#7ea6d0"), (0.45, "#c4c8d6"), (0.8, "#f6cfa3"), (1, "#fde6c4")], 0, 0.55)
    sx, sy = 0.2 * w, 0.43 * h
    img = light(img, hexc("#ffc98a"), glow(size, sx, sy, 0.55 * w, 0.6, 2.2))
    img = paint(img, hexc("#fff6e2"), disc_mask(size, sx, sy, 0.03 * w))
    return dunes(img, rng, [
        (0.55, 0.07, 1.6, "#f2c79e", "#c89a8a", "#f4d4b4", 0.45),
        (0.64, 0.1, 1.3, "#f0b07a", "#a86a5c", "#f4d4b4", 0.25),
        (0.76, 0.14, 1.0, "#ee9f5f", "#8a4a3c", "#f4d4b4", 0.1),
        (0.92, 0.2, 0.8, "#eb9250", "#6e3428", "#f4d4b4", 0.0),
    ])


def scene_dune_night(size, rng):
    w, h = size
    img = vgradient(size, [(0, "#03061a"), (0.6, "#0f1d44"), (1, "#2a3f6e")], 0, 0.6)
    img = stars(img, rng, 1400, 0.6 * h, size=0.95)
    mx, my, mr = 0.74 * w, 0.16 * h, 0.07 * w
    img = light(img, hexc("#a9bde6"), glow(size, mx, my, 0.8 * w, 0.4, 2.5))
    img = paint(img, hexc("#f3efe3"), disc_mask(size, mx, my, mr))
    return dunes(img, rng, [
        (0.64, 0.07, 1.1, "#7385b4", "#26315c", "#34477a", 0.35),
        (0.77, 0.12, 0.8, "#8496c2", "#1b2450", "#34477a", 0.15),
        (0.96, 0.2, 0.6, "#94a5cc", "#121a3a", "#34477a", 0.0),
    ], light_from_left=False)


def scene_dune_noon(size, rng):
    w, h = size
    img = vgradient(size, [(0, "#1a55ad"), (0.6, "#5a9ad6"), (1, "#bfe0f2")], 0, 0.5)
    img = dunes(img, rng, [
        (0.5, 0.06, 1.8, "#f0a868", "#b8664a", "#e8c3a8", 0.35),
        (0.6, 0.1, 1.4, "#f39a52", "#9a4428", "#e8c3a8", 0.15),
        (0.75, 0.15, 1.1, "#f28a3c", "#7c2f18", "#e8c3a8", 0.0),
        (0.95, 0.22, 0.85, "#f07e30", "#6a2612", "#e8c3a8", 0.0),
    ])
    # wind ripples on the nearest dune
    overlay = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    for i in range(46):
        y = 0.86 * h + i * 0.0035 * h * (1 + i * 0.05)
        pts = [(x, y + 0.006 * h * math.sin(x / w * 18 + i * 0.7)) for x in range(0, w + 16, 16)]
        d.line(pts, fill=(90, 30, 12, 50), width=SS)
    return Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")


def scene_low_poly(size, rng):
    w, h = size
    cols, rows = 18, 12
    cw, ch = w / cols, h / rows
    pts = {}
    for j in range(rows + 1):
        for i in range(cols + 1):
            jx = 0 if i in (0, cols) else rng.uniform(-0.38, 0.38) * cw
            jy = 0 if j in (0, rows) else rng.uniform(-0.38, 0.38) * ch
            pts[i, j] = (i * cw + jx, j * ch + jy)
    stops = [(0, "#1b1f4b"), (0.3, "#3a4fa3"), (0.58, "#2fa6a9"), (0.82, "#8fd694"), (1, "#f4e285")]
    d = ImageDraw.Draw(img := Image.new("RGB", size))
    for j in range(rows):
        for i in range(cols):
            a, b, c, e = pts[i, j], pts[i + 1, j], pts[i + 1, j + 1], pts[i, j + 1]
            tris = [(a, b, c), (a, c, e)] if (i + j) % 2 else [(a, b, e), (b, c, e)]
            for tri in tris:
                mx = sum(p[0] for p in tri) / 3 / w
                my = sum(p[1] for p in tri) / 3 / h
                col = sample(stops, clamp(0.62 * mx + 0.38 * my + rng.uniform(-0.03, 0.03)))
                lift = 1 + rng.uniform(-0.08, 0.08) + 0.1 * math.exp(-((mx - 0.8) ** 2 + (my - 0.2) ** 2) * 6)
                col = tuple(int(clamp(c * lift / 255) * 255) for c in col)
                d.polygon(tri, fill=col, outline=col)
    return img


def scene_retro_sun(size, rng):
    w, h = size
    hz = int(0.66 * h)
    img = vgradient(size, [(0, "#0a0524"), (0.5, "#2b0b4f"), (0.85, "#7a1b6e"), (1, "#ff4f8b")], 0, 0.66)
    img = stars(img, rng, 300, 0.4 * h, density_power=1.5, size=0.8)
    cx, cy, r = 0.5 * w, 0.47 * h, 0.36 * w
    img = light(img, hexc("#ff3f8e"), glow(size, cx, cy, r * 2.0, 0.55, 2.2))
    sun = vgradient(size, [(0, "#ffe873"), (0.55, "#ff9a4a"), (1, "#ff2f8a")], (cy - r) / h, (cy + r) / h)
    mask = disc_mask(size, cx, cy, r)
    cut = ImageDraw.Draw(mask)
    y = cy - r * 0.05
    gap = r * 0.02
    while y < cy + r:
        cut.rectangle([0, y, w, y + gap], fill=0)
        y += gap + r * 0.09
        gap *= 1.35
    img = Image.composite(sun, img, mask)
    # ground with a perspective grid
    img.paste(vgradient((w, h - hz), [(0, "#2a0838"), (1, "#0a0216")]), (0, hz))
    lines = Image.new("L", size, 0)
    d = ImageDraw.Draw(lines)
    vx = cx
    for i in range(-14, 15):
        d.line([(vx + i * 0.012 * w, hz), (vx + i * 0.16 * w, h)], fill=255, width=SS * 2)
    t = 0.0
    step = 0.018
    while True:
        yy = hz + (h - hz) * t
        if yy > h:
            break
        d.line([(0, yy), (w, yy)], fill=255, width=SS * 2)
        t += step
        step *= 1.28
    img = light(img, hexc("#ff3fb0"), scale_mask(lines.filter(ImageFilter.GaussianBlur(4 * SS)), 0.9))
    img = light(img, hexc("#ff8ad8"), lines)
    img = light(img, hexc("#ff4f9a"), glow(size, cx, hz, 0.7 * w, 0.5, 3.0))
    return img


def scene_paper_waves(size, rng):
    w, h = size
    palette = ["#f8efe2", "#f6d2ae", "#f1ae8b", "#e48c80", "#cc6f80", "#a45a80", "#76507e", "#4b4874", "#2c3c63", "#1a2c4c"]
    img = solid(size, hexc(palette[0]))
    img = light(img, hexc("#fff8ee"), glow(size, 0.75 * w, 0.05 * h, 0.5 * w, 0.6, 2.0))
    n = len(palette) - 1
    for i in range(1, len(palette)):
        base = h * (0.08 + 0.9 * (i - 0.5) / n)
        a1, f1, p1 = h * rng.uniform(0.025, 0.05), rng.uniform(0.8, 1.6), rng.uniform(0, 6.3)
        a2, f2, p2 = h * rng.uniform(0.01, 0.02), rng.uniform(2, 3.5), rng.uniform(0, 6.3)
        top = [(x, base + a1 * math.sin(2 * math.pi * f1 * x / w + p1) + a2 * math.sin(2 * math.pi * f2 * x / w + p2)) for x in range(-8, w + 16, 8)]
        poly = [(-8, h + 2)] + top + [(w + 16, h + 2)]
        shadow = Image.new("L", size, 0)
        ImageDraw.Draw(shadow).polygon([(x, y - 0.012 * h) for x, y in poly], fill=255)
        img = paint(img, (40, 20, 40), scale_mask(shadow.filter(ImageFilter.GaussianBlur(0.012 * h)), 0.35))
        ImageDraw.Draw(img).polygon(poly, fill=hexc(palette[i]))
        # soft highlight along the top edge of each layer
        edge = Image.new("L", size, 0)
        ImageDraw.Draw(edge).line(top, fill=255, width=int(0.006 * h))
        img = light(img, (255, 240, 225), scale_mask(edge.filter(ImageFilter.GaussianBlur(0.004 * h)), 0.25))
    return img


def scene_bauhaus_tiles(size, rng):
    """Render each tile separately so shapes never spill into neighbouring tiles."""
    w, h = size
    n = 6
    cell = w // n
    palette = [hexc(c) for c in ("#f1e6d2", "#e3a72f", "#c8553d", "#1f3a5f", "#2a9d8f", "#2b2b2b")]
    img = Image.new("RGB", (cell * n, cell * n), palette[0])
    for j in range(n):
        for i in range(n):
            bg = rng.choice(palette)
            fg = rng.choice([c for c in palette if c != bg])
            tile = Image.new("RGB", (cell, cell), bg)
            d = ImageDraw.Draw(tile)
            c = cell
            kind = rng.choice(["quarter", "quarter", "half", "circle", "triangle", "stripes", "ring"])
            if kind == "quarter":
                cx, cy = rng.choice([(0, 0), (c, 0), (0, c), (c, c)])
                d.ellipse([cx - c, cy - c, cx + c, cy + c], fill=fg)
            elif kind == "half":
                side = rng.randrange(4)
                boxes = [[0, -c / 2, c, c / 2], [0, c / 2, c, c * 1.5], [-c / 2, 0, c / 2, c], [c / 2, 0, c * 1.5, c]]
                d.ellipse(boxes[side], fill=fg)
            elif kind == "circle":
                m = c * 0.16
                d.ellipse([m, m, c - m, c - m], fill=fg)
            elif kind == "ring":
                m, m2 = c * 0.14, c * 0.33
                d.ellipse([m, m, c - m, c - m], fill=fg)
                d.ellipse([m2, m2, c - m2, c - m2], fill=bg)
            elif kind == "triangle":
                corners = [(0, 0), (c, 0), (c, c), (0, c)]
                k = rng.randrange(4)
                d.polygon([corners[k], corners[(k + 1) % 4], corners[(k + 2) % 4]], fill=fg)
            else:
                stripes = 7
                vertical = rng.random() < 0.5
                for s in range(0, stripes, 2):
                    a, b = s * c / stripes, (s + 1) * c / stripes
                    d.rectangle([a, 0, b, c] if vertical else [0, a, c, b], fill=fg)
            img.paste(tile, (i * cell, j * cell))
    return img.resize(size, Image.LANCZOS)


def scene_color_fields(size, rng):
    w, h = size
    small = (w // 8, h // 8)  # blur at low resolution: the same look, much faster
    img = vgradient(small, [(0, "#1d1840"), (1, "#2c1650")])
    d = ImageDraw.Draw(img)
    colors = ["#ff7a59", "#ffc15e", "#7b5cff", "#00b4d8", "#f72585", "#90e0ef", "#ff9e9e", "#4361ee", "#ffd6a5"]
    rng.shuffle(colors)
    for idx, c in enumerate(colors):
        gx, gy = idx % 3, idx // 3
        cx = (gx + rng.uniform(0.15, 0.85)) / 3 * small[0]
        cy = (gy + rng.uniform(0.15, 0.85)) / 3 * small[1]
        r = rng.uniform(0.11, 0.19) * small[0]
        d.ellipse([cx - r, cy - r * rng.uniform(0.7, 1.3), cx + r, cy + r * rng.uniform(0.7, 1.3)], fill=hexc(c))
    img = img.filter(ImageFilter.GaussianBlur(small[0] * 0.075))
    return img.resize(size, Image.BICUBIC)


# ---------------------------------------------------------------------------
# Catalogue
# ---------------------------------------------------------------------------

LANDSCAPE, PORTRAIT, SQUARE = (3, 2), (2, 3), (1, 1)


@dataclass(frozen=True)
class Scene:
    id: str
    category: str
    ratio: tuple[int, int]
    seed: int
    render: Callable
    alt: str
    caption: str
    grain: int = 2


SCENES = [
    Scene("alpine-dawn", "mountains", LANDSCAPE, 101, scene_alpine_dawn,
          "Six layers of jagged mountain ridges, pale pink in the distance and deep violet in front, "
          "with mist pooling between them and a small white sun rising in a peach-coloured sky.",
          "Alpine dawn: ridges fade into the morning haze."),
    Scene("paper-waves", "abstract", LANDSCAPE, 202, scene_paper_waves,
          "Abstract stacked waves like layered paper cut-outs, shading from cream at the top through "
          "peach, coral and plum to deep navy at the bottom, each layer casting a soft shadow.",
          "Paper waves: ten layers from cream to navy."),
    Scene("island-sunset", "sea", LANDSCAPE, 303, scene_island_sunset,
          "A sun setting into a calm sea, its glittering orange reflection running towards the viewer, "
          "with dark island silhouettes on both sides of the horizon under a violet and orange sky.",
          "Island sunset: the last light on a calm sea."),
    Scene("dune-sunrise", "desert", LANDSCAPE, 404, scene_dune_sunrise,
          "Rows of sand dunes with sharp crests under a hazy morning sky with a pale sun low on the left; "
          "the slopes facing the sun glow orange and the far sides fall into reddish shadow.",
          "Dune sunrise: low light carves the crests."),
    Scene("aurora-lake", "night-sky", LANDSCAPE, 505, scene_aurora_lake,
          "Streaks of green and violet aurora above a dark mountain ridge in a starry sky, mirrored in a "
          "still lake, with spruce silhouettes at both ends of the shore.",
          "Aurora over the lake: the sky lights up twice."),
    Scene("violet-dusk", "mountains", PORTRAIT, 606, scene_violet_dusk,
          "A tall view of layered mountain ridges in shades of magenta and purple under a dusk sky that "
          "turns from orange at the horizon to deep indigo, with a thin crescent moon and the first stars.",
          "Violet dusk: a crescent moon above the ridges."),
    Scene("bauhaus-tiles", "abstract", SQUARE, 707, scene_bauhaus_tiles,
          "A six by six grid of square tiles in cream, mustard, terracotta, navy, teal and charcoal, each "
          "with one bold shape: quarter circles, half circles, rings, triangles or stripes.",
          "Bauhaus tiles: thirty-six squares, one shape each."),
    Scene("moonlit-bay", "sea", PORTRAIT, 808, scene_moonlit_bay,
          "A full moon above a dark bay framed by two headlands, a lit lighthouse on the right, and a "
          "silver path of moonlight shimmering across the water.",
          "Moonlit bay: a lighthouse keeps watch."),
    Scene("dune-night", "desert", PORTRAIT, 909, scene_dune_night,
          "Three rows of blue-grey sand dunes at night under a bright full moon and a sky full of stars; "
          "the slopes facing the moon on the right are pale, the far sides lie in deep blue shadow.",
          "Dunes by moonlight: cool light on soft sand."),
    Scene("star-trails", "night-sky", SQUARE, 1010, scene_star_trails,
          "Hundreds of curved star trails circling a point high in a deep blue sky above a dark hill with "
          "two spruce silhouettes and a small cabin with one warmly lit window.",
          "Star trails: the sky turns around the cabin."),
    Scene("starry-peaks", "mountains", LANDSCAPE, 1111, scene_starry_peaks,
          "A band of the Milky Way crossing a star-filled night sky diagonally above four layers of dark "
          "blue mountain silhouettes.",
          "Starry peaks: the Milky Way over the range."),
    Scene("low-poly", "abstract", LANDSCAPE, 1212, scene_low_poly,
          "An abstract mosaic of irregular triangles shading diagonally from deep indigo in the top left "
          "through blue and teal to mint green and pale yellow in the bottom right.",
          "Low poly: a gradient cut into triangles."),
    Scene("archipelago", "sea", SQUARE, 1313, scene_archipelago,
          "Green and blue-grey islands receding into haze on a calm turquoise sea, faintly reflected in "
          "the water, under a blue sky with a few puffy white clouds.",
          "Archipelago: islands fade into the morning haze."),
    Scene("dune-noon", "desert", SQUARE, 1414, scene_dune_noon,
          "Bright orange sand dunes at midday with sharp crests and dark rust-coloured shadows under a "
          "deep blue sky, fine wind ripples across the nearest dune.",
          "Dunes at noon: hard light and wind ripples."),
    Scene("aurora-forest", "night-sky", PORTRAIT, 1515, scene_aurora_forest,
          "Green and violet aurora rays rising high into a starry sky above a dense row of black spruce "
          "silhouettes and a snowy foreground.",
          "Aurora forest: green light above the spruces."),
    Scene("misty-valley", "mountains", SQUARE, 1616, scene_misty_valley,
          "Eight layers of blue-grey hills fading into pale mist under a soft morning sky, with a row of "
          "dark spruces along the nearest slope and a few birds in flight.",
          "Misty valley: blue hour in eight layers."),
    Scene("retro-sun", "abstract", PORTRAIT, 1717, scene_retro_sun,
          "A retro-style striped sun fading from yellow to pink, setting behind a glowing magenta "
          "perspective grid on a dark purple plain under a starry violet sky.",
          "Retro sun: an eighties-style sunset grid."),
    Scene("color-fields", "abstract", SQUARE, 1818, scene_color_fields,
          "Soft, blurred patches of coral, gold, violet, cyan, pink and blue blending into each other "
          "on a deep indigo background.",
          "Colour fields: blurred light without a subject.", grain=3),
]


def large_size(ratio: tuple[int, int]) -> tuple[int, int]:
    rw, rh = ratio
    if rw >= rh:
        return gd.LARGE_MAX, round(gd.LARGE_MAX * rh / rw)
    return round(gd.LARGE_MAX * rw / rh), gd.LARGE_MAX


def render_scene(scene: Scene) -> Image.Image:
    lw, lh = large_size(scene.ratio)
    rng = random.Random(scene.seed)
    big = scene.render((lw * SS, lh * SS), rng).convert("RGB")
    img = big.resize((lw, lh), Image.LANCZOS)
    img = add_grain(img, scene.seed, scene.grain)
    # Fresh image without any .info, so nothing can leak into the file.
    return Image.frombytes("RGB", img.size, img.tobytes())


def write_scene(scene: Scene, site_dir: Path) -> tuple[dict, int]:
    large = render_scene(scene)
    thumb_size = gd.fit_within(large.size, gd.THUMB_MAX)
    thumb = large.resize(thumb_size, Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=0.8, percent=35, threshold=2))
    thumb = Image.frombytes("RGB", thumb.size, thumb.tobytes())
    large_src, thumb_src = gd.file_names(scene.id)
    n = gd.save_webp(large, site_dir / large_src, gd.LARGE_QUALITY)
    n += gd.save_webp(thumb, site_dir / thumb_src, gd.THUMB_QUALITY)
    entry = gd.make_entry(scene.id, scene.category, scene.alt, scene.caption, large.size, thumb.size, gd.average_color(thumb))
    return entry, n


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate the gallery's demo images (deterministic).")
    parser.add_argument("--site-dir", type=Path, default=gd.SITE_DIR, help="site folder (default: the folder above tools/)")
    parser.add_argument("--only", action="append", metavar="ID", help="render only this scene (repeatable); other entries are kept")
    args = parser.parse_args(argv)

    site_dir = args.site_dir.resolve()
    known = {s.id for s in SCENES}
    if args.only and not set(args.only) <= known:
        parser.error(f"unknown scene(s): {', '.join(sorted(set(args.only) - known))}")
    data_path = site_dir / gd.DATA_NAME
    try:
        existing = gd.load_gallery(data_path, missing_ok=True)
    except gd.GalleryError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    by_id = {e["id"]: e for e in existing["images"]}

    total = 0
    for scene in SCENES:
        if args.only and scene.id not in args.only:
            continue
        started = time.perf_counter()
        entry, n = write_scene(scene, site_dir)
        by_id[scene.id] = entry
        total += n
        print(f"{scene.id:<16} {entry['large']['width']}x{entry['large']['height']}  {n / 1024:6.1f} KiB  {time.perf_counter() - started:5.1f} s")

    # Demo scenes first, in catalogue order, then any other entries (for example your own photos).
    scene_ids = [s.id for s in SCENES]
    ordered = [by_id[i] for i in scene_ids if i in by_id] + [e for e in existing["images"] if e["id"] not in scene_ids]
    data = {"version": gd.DATA_VERSION, "images": ordered}
    errors = gd.validate_gallery(data)
    if errors:
        print("error: generated data is invalid:\n  " + "\n  ".join(errors), file=sys.stderr)
        return 1
    gd.write_atomic(data_path, gd.dumps_gallery(data).encode("utf-8"))
    if not gd.update_static_html(site_dir / gd.INDEX_NAME, ordered):
        print("note: no static grid markers in index.html; skipped the no-JS fallback", file=sys.stderr)
    print(f"wrote {len(ordered)} entries to {data_path}; image bytes written this run: {total / 1024:.1f} KiB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
