#!/usr/bin/env python3
"""Checks the model against a second implementation, written from the published formulas with other methods.

The viscosity is summed term by term as in the paper's table, roots are found with Newton or closed forms
instead of halving, the depth of the froth is a fine midpoint sum over pressure, and the game's
probabilities are products instead of sums of logarithms. Only Python's standard library is used.

    python3 sites/volcano-lab/tests/verify-math.py           compare with the page's modules (needs node)
    python3 sites/volcano-lab/tests/verify-math.py --write   and renew fixtures.json for the unit tests
"""
import json
import math
import random
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
R_WATER, G, ROCK, MELT, ATM = 461.5, 9.81, 2700.0, 2500.0, 101325.0
MOLAR = {"SiO2": 60.084, "TiO2": 79.866, "Al2O3": 101.961, "FeO": 71.844, "MnO": 70.937, "MgO": 40.304, "CaO": 56.077, "Na2O": 61.979, "K2O": 94.196, "P2O5": 141.945}
ORDER = ["SiO2", "TiO2", "Al2O3", "Fe2O3", "FeO", "MnO", "MgO", "CaO", "Na2O", "K2O", "P2O5"]
AVERAGES = [  # Le Maitre 1976
    [49.2, 1.84, 15.74, 3.79, 7.13, 0.2, 6.73, 9.47, 2.91, 1.1, 0.35],
    [57.94, 0.87, 17.02, 3.27, 4.04, 0.14, 3.33, 6.79, 3.48, 1.62, 0.21],
    [65.01, 0.58, 15.91, 2.43, 2.3, 0.09, 1.78, 4.32, 3.79, 2.17, 0.15],
    [72.82, 0.28, 13.27, 1.48, 1.11, 0.06, 0.39, 1.14, 3.55, 4.3, 0.07],
]


def rock(silica):
    rows = [dict(zip(ORDER, r)) for r in AVERAGES]
    if silica <= rows[0]["SiO2"]:
        mix = rows[0]
    elif silica >= rows[-1]["SiO2"]:
        mix = rows[-1]
    else:
        for a, b in zip(rows, rows[1:]):
            if a["SiO2"] <= silica <= b["SiO2"]:
                f = (silica - a["SiO2"]) / (b["SiO2"] - a["SiO2"])
                mix = {k: a[k] * (1 - f) + b[k] * f for k in ORDER}
                break
    out = {k: v for k, v in mix.items() if k != "Fe2O3"}
    out["FeO"] = mix["FeO"] + 0.8998 * mix["Fe2O3"]
    return out


def viscosity(oxides, water, celsius):
    """log10 Pa s, Giordano, Russell & Dingwell 2008, equation 1 and table 1."""
    total = sum(oxides.values())
    mol = {k: v / total * (100 - water) / MOLAR[k] for k, v in oxides.items()}
    mol["V"] = water / 18.015
    n = sum(mol.values())
    x = {k: 100 * v / n for k, v in mol.items()}
    V, P = x["V"], x["P2O5"]
    TA, FM, NK = x["TiO2"] + x["Al2O3"], x["FeO"] + x["MnO"] + x["MgO"], x["Na2O"] + x["K2O"]
    b = [(159.6, x["SiO2"] + x["TiO2"]), (-173.3, x["Al2O3"]), (72.1, x["FeO"] + x["MnO"] + P), (75.7, x["MgO"]), (-39.0, x["CaO"]), (-84.1, x["Na2O"] + V), (141.5, V + math.log(1 + V)),
         (-2.43, (x["SiO2"] + x["TiO2"]) * FM), (-0.91, (x["SiO2"] + TA + P) * (NK + V)), (17.6, x["Al2O3"] * NK)]
    c = [(2.75, x["SiO2"]), (15.7, TA), (8.3, FM), (10.2, x["CaO"]), (-12.3, NK), (-99.5, math.log(1 + V)), (0.3, (x["Al2O3"] + FM + x["CaO"] - P) * (NK + V))]
    B, C = (math.fsum(k * m for k, m in table) for table in (b, c))
    T = celsius + 273.15
    return 12.0 if T <= C or -4.55 + B / (T - C) > 12 else -4.55 + B / (T - C)


def newton(f, x):
    for _ in range(200):
        h = abs(x) * 1e-6 + 1e-12
        slope = (f(x + h) - f(x - h)) / (2 * h)
        new = x - f(x) / slope
        if new <= 0:
            new = x / 2
        if abs(new - x) < 1e-13 * abs(x):
            return new
        x = new
    return x


def holds(silica, p):
    f = min(1, max(0, (silica - 50) / 23))
    return (1 - f) * 6.8e-6 * p**0.7 + f * 4.11e-4 * p**0.5


def bubbles(n, p, T):
    return 0 if n <= 0 else 1 / (1 + (1 - n) / MELT * p / (n * R_WATER * T))


def plume_in_wind(mass, wind):
    """Height in m from mass flow: mass = a·H⁴ + b·H³ (Degruyter & Bonadonna 2012, uniform wind)."""
    N, g_reduced = 0.012, G * (1250 * 1300 - 1000 * 268) / (1000 * 268)
    k = math.pi * 1.1 / g_reduced
    a, b = k * 2**2.5 * 0.1**2 * N**3 / 2.8**4, k * 0.25 * N**2 * wind / 6
    return newton(lambda h: a * h**4 + b * h**3 - mass, (mass / a) ** 0.25)


def foam_depth(silica, oxides, gas, celsius, kept, rise, width, crack):
    T = celsius + 273.15

    def share(p):
        return bubbles(max(0, gas - holds(silica, p)) / 100 * kept, p, T)

    if share(ATM) < 0.75:
        return 0.0
    low, high = math.log(ATM), math.log(1e9)
    for _ in range(80):  # false position on the logarithm
        a, b = share(math.exp(low)) - 0.75, share(math.exp(high)) - 0.75
        m = low + (high - low) * min(0.9, max(0.1, a / (a - b)))
        low, high = (m, high) if share(math.exp(m)) >= 0.75 else (low, m)
    bottom = math.exp(low)
    if rise >= 0.1:
        return min(6000, bottom / (ROCK * G))
    total, n = 0.0, 4000
    for i in range(n):
        p0, p1 = (math.exp(math.log(ATM) + (math.log(bottom) - math.log(ATM)) * k / n) for k in (i, i + 1))
        p = (p0 + p1) / 2
        left = min(gas, holds(silica, p))
        s = bubbles((gas - left) / 100 * kept, p, T)
        rho, u = MELT * (1 - s), rise / (1 - s)
        eta = 10 ** viscosity(oxides, max(0.1, left), celsius)
        loss = max((12 if crack else 32) * eta * u / width**2, 0.02 * rho * u * u / width)
        total += (p1 - p0) / (rho * G + loss)
    return min(6000, total)


def erupt(v):
    silica, gas, celsius, vent, fissure, supply, water, wind, hours = (v[k] for k in ("silica", "gas", "temperature", "vent", "fissure", "supply", "water", "wind", "hours"))
    ox, T, crack = rock(silica), celsius + 273.15, fissure > vent
    p_deep = ROCK * G * 6000 + 1e7
    can = holds(silica, p_deep)
    deep, dry = viscosity(ox, max(0.1, min(gas, can)), celsius), viscosity(ox, min(gas, 0.1), celsius)
    first = min(6000, newton(lambda p: holds(silica, p) - gas, 1e8) / (MELT * G))
    push = 1e7 / 6000 + 200 * G
    area = vent * fissure if crack else math.pi / 4 * vent**2
    flow = min(supply, area * min(push * vent**2 / ((12 if crack else 32) * 10**deep), (push * vent / (0.02 * MELT)) ** 0.5))
    rise, runny = flow / area, dry < 5
    stokes = 2 / 9 * MELT * G * 0.015**2 / 10 ** viscosity(ox, max(0.1, min(gas, 0.5)), celsius)
    kept = 1 if runny else rise / (rise + 0.01)
    free = max(0, gas - 0.1) / 100 * kept
    foam = foam_depth(silica, ox, gas, celsius, kept, rise, vent, crack)
    boil = 2.26e6 + 4186 * 90
    most = 1100 * (celsius - 100) / boil
    seconds = hours * 3600
    if water > 3 * most:
        style = "pillow"
    elif water >= 0.02:
        style = "phreatomagmatic"
    elif runny:
        style = ("fissure" if crack else "effusive") if free < 0.001 else "strombolian" if rise < stokes else "plinian" if free >= 0.02 else "fissure" if crack else "hawaiian"
    elif rise < 0.01 or foam == 0 or free < 0.001:
        style = "dome"
    else:
        style = "vulcanian" if rise < 0.1 else "plinian"
    lava_share = {"pillow": 1, "effusive": 1, "dome": 1, "strombolian": 0.9, "hawaiian": 0.95, "fissure": 1 if free < 0.001 else 0.998, "vulcanian": 0.1, "plinian": 0}.get(style)
    if style == "phreatomagmatic":
        lava_share = 1 - max(0.05 if runny else 0.6, 0.95 * math.exp(-0.5 * (math.log(water / 0.2) / 1.1) ** 2))
    mass = (1 - lava_share) * flow * MELT
    steam = min(water, most)
    n_jet, T_jet = free, T
    if style == "phreatomagmatic":
        n_jet = (free + 0.3 * steam) / (1 + 0.3 * steam)
        cooled = 373.15 + (1100 * (celsius - 100) - steam * boil) / (1100 + 2000 * steam)
        T_jet = max(400, (T + cooled) / 2)
    speed = 0 if style in ("dome", "effusive", "pillow") else 1.85 * (n_jet * R_WATER * T_jet) ** 0.5
    plume, stability, collapse = 0.0, 0.0, "none"
    if style == "vulcanian":
        plume, collapse = min(55, 1.37 * (area * min(3000, max(50, foam)) * MELT * 1100 * (T - 280)) ** 0.25 / 1000), "partial"
    elif mass > 0:
        rho = ATM / (n_jet * R_WATER * T_jet)
        if style in ("plinian", "phreatomagmatic"):
            # Air a that makes the mixture as light as air at 280 K:
            # (n Rw + 287 a)(cm T + ca a 280) = 287·280 (1 + a)(cm + ca a), a quadratic in a with cm = 1100, ca = 1000.
            q2 = 287 * 1000 * 280 - 287 * 280 * 1000
            q1 = n_jet * R_WATER * 1000 * 280 + 287 * 1100 * T_jet - 287 * 280 * (1100 + 1000)
            q0 = n_jet * R_WATER * 1100 * T_jet - 287 * 280 * 1100
            assert q2 == 0
            need = max(0, -q0 / q1)
            half = (mass / (math.pi * rho * max(1, speed))) ** 0.5
            stability = half * need / (2 * 0.055 * (1.1 / rho) ** 0.5 * speed**2 / (2 * G)) if need else 0
            collapse = "full" if stability > 2 else "partial" if stability > 0.5 else "none"
        up = mass / MELT * (0.35 if collapse == "full" else 1)
        plume = min(55, 2 * up**0.241 * plume_in_wind(mass, wind) / plume_in_wind(mass, 10))
    if style == "plinian" and mass < 1e7:
        style = "subplinian"
    out = lava_share * flow
    cooling = 1288 * out**0.47
    spread = 0.894 * (MELT * G * out**3 / (3 * min(1e12, 10**dry * (1 if runny else 1000)))) ** 0.125 * seconds**0.5
    tephra = mass * seconds / 1000
    index = 0 if tephra < 1e4 else 1 if tephra < 1e6 else min(8, int(math.log10(tephra) + 1e-9) - 4)
    return {"style": style, "collapse": collapse, "vei": index, "deep": deep, "degassed": dry, "holds": can, "bubblesFrom": first, "flow": flow, "rise": rise, "foamDepth": foam, "speed": speed,
            "plume": plume, "stability": stability, "lava": min(cooling, spread), "tephra": tephra, "steam": most}


def fall_speed(d, density):
    """Newton on the balance of weight and drag for a sphere (Clift & Gauvin's drag law)."""
    def left(v):
        re = 0.9 * v * d / 1.7e-5
        cd = 24 / re * (1 + 0.15 * re**0.687) + 0.42 / (1 + 42500 * re**-1.16)
        return cd * 0.9 * v * v / 2 * math.pi * d * d / 4 - density * G * math.pi * d**3 / 6
    low, high = 1e-6, 1e3
    for _ in range(200):
        m = (low * high) ** 0.5
        low, high = (m, high) if left(m) < 0 else (low, m)
    return low


def ash_at(mass, height, wind, fine, x, y):
    grains = [(fall_speed(mm / 1000, rho), share * (1 - fine)) for mm, rho, share in [(32, 700, 0.06), (8, 900, 0.12), (2, 1200, 0.2), (0.7, 1700, 0.24), (0.25, 2200, 0.22), (0.11, 2400, 0.16)]]
    grains.append((0.35, fine * 0.9))
    total = 0
    for v, share in grains:
        for level, part in [(1, 0.4), (0.85, 0.3), (0.65, 0.2), (0.4, 0.1)]:
            h = height * level * 1000
            t = h / v
            side = math.hypot(0.12 * h, math.sqrt(2 * 3000 * t))
            along = math.hypot(side, 0.25 * wind * t)
            density = math.exp(-0.5 * ((x * 1000 - wind * t) / along) ** 2) / (along * math.sqrt(2 * math.pi)) * math.exp(-0.5 * (y * 1000 / side) ** 2) / (side * math.sqrt(2 * math.pi))
            total += mass * share * part * density
    return total  # kg/m² = mm at 1000 kg/m³


SIGNALS = {"quakes": (4, 4.4, 0.95), "swelling": (1.2, 3.8, 0.85), "gas": (90, 3.4, 0.75), "heat": (70, 1.4, 0.4)}


def forecast(readings):
    """Bayes with plain products of normal densities."""
    cases = [("quiet", 0, 0, 0.3)]
    cases += [("eruption", w, s, 0.7 * 0.47 * share / 7) for w in range(4, 11) for s, share in ((1, 0.8), (0.35, 0.2))]
    cases += [("fades", w, s, 0.7 * 0.53 * share / 6) for w in range(3, 9) for s, share in ((0.9, 0.45), (0.55, 0.55))]
    assert abs(sum(c[3] for c in cases) - 1) < 1e-12
    weights = []
    for kind, week, size, prior in cases:
        w = prior if not (kind == "eruption" and week <= len(readings)) else 0
        for i, r in enumerate(readings, 1):
            restless = 0 if kind == "quiet" else size * math.exp((i + 1 - week) / 2.2) if kind == "eruption" else size * math.exp(-(((i - week) / 1.9) ** 2))
            for name, (base, gain, sd) in SIGNALS.items():
                w *= math.exp(-0.5 * ((math.log(r[name] / base) - gain * restless) / sd) ** 2)
        weights.append(w)
    n, total = len(readings), sum(weights)
    part = lambda ok: sum(w for w, c in zip(weights, cases) if c[0] == "eruption" and ok(c[1])) / total
    return [part(lambda w: w == n + 1), part(lambda w: w <= n + 4), part(lambda w: True)]


def make():
    keys = ("silica", "gas", "temperature", "vent", "fissure", "supply", "water", "wind", "hours")
    rng = random.Random(18151991)
    inputs = [
        (50, 0.5, 1170, 20, 0, 340, 0, 8, 12), (50, 0.4, 1130, 10, 0, 0.3, 0, 8, 720), (60, 4, 850, 30, 0, 8.8, 0, 8, 168), (64, 4.6, 930, 90, 0, 8000, 0, 10, 9),
        (48, 0.8, 1140, 40, 0, 200, 0.2, 12, 48), (50, 0.4, 1175, 1.5, 1500, 90, 0, 12, 4320), (77, 4, 820, 250, 0, 60200, 0, 10, 60), (65, 3, 900, 600, 0, 900000, 0, 10, 9),
        (50, 0.4, 1160, 20, 0, 20, 3, 10, 9), (65, 4, 900, 40, 0, 0.6, 0, 10, 9000), (50, 3, 1150, 60, 0, 4000, 0, 10, 5), (48, 0.1, 1180, 20, 0, 50, 0, 10, 100),
    ]
    for _ in range(40):
        silica = round(rng.uniform(46, 77), 1)
        inputs.append((silica, round(rng.uniform(0.1, 7), 2), round(1280 - 15 * (silica - 48) + rng.uniform(-80, 60)), float(f"{10 ** rng.uniform(0, 2.77):.3g}"), rng.choice([0, 0, 0, 800, 5000]),
                       float(f"{10 ** rng.uniform(-2, 6):.3g}"), rng.choice([0, 0, 0, 0.1, 0.5, 2.5]), rng.randrange(51), float(f"{10 ** rng.uniform(-1, 4):.3g}")))
    limits = {"temperature": (700, 1250)}
    eruptions = []
    for row in inputs:
        v = dict(zip(keys, row))
        v["temperature"] = min(limits["temperature"][1], max(limits["temperature"][0], v["temperature"]))
        eruptions.append({"input": v, "out": erupt(v)})
    tutorial = {"SiO2": 62.40, "TiO2": 0.55, "Al2O3": 20.01, "FeO": 0.03, "MnO": 0.02, "MgO": 3.22, "CaO": 9.08, "Na2O": 3.52, "K2O": 0.93, "P2O5": 0.12}
    sample = [{"rock": r, "water": w, "celsius": c, "log": viscosity(rock(r), w, c)} for r in (49.2, 57.94, 65.01, 72.82) for w in (0.1, 2, 5) for c in (750, 950, 1150)]
    ash = [{"mass": m, "height": h, "wind": u, "style": s, "x": x, "y": y, "mm": ash_at(m, h, u, f, x, y)} for m, h, u, s, f in ((6.5e11, 17.5, 10, "plinian", 0.5), (3e9, 6, 20, "phreatomagmatic", 0.6)) for x, y in ((0, 0), (20, 0), (60, 12), (325, 0))]
    readings = [[{"quakes": 3, "swelling": 1, "gas": 100, "heat": 60}, {"quakes": 9, "swelling": 4, "gas": 120, "heat": 90}, {"quakes": 60, "swelling": 9, "gas": 700, "heat": 120}, {"quakes": 300, "swelling": 60, "gas": 2100, "heat": 200}],
                [{"quakes": 4, "swelling": 1.2, "gas": 90, "heat": 70}] * 8, [{"quakes": 30, "swelling": 5, "gas": 500, "heat": 100}]]
    return {"tutorial": tutorial, "viscosity": sample, "eruptions": eruptions, "falls": [{"mm": mm, "density": d, "v": fall_speed(mm / 1000, d)} for mm, d in ((32, 700), (2, 1200), (0.25, 2200), (0.063, 2500))],
            "ash": ash, "forecasts": [{"readings": r, "p": forecast(r)} for r in readings]}


def engine(data):
    code = """
import * as m from %s; import { erupt } from %s; import { fallSpeed, makeHeaps, thickness } from %s; import { forecast } from %s;
let text = ""; for await (const part of process.stdin) text += part;
const d = JSON.parse(text);
const flat = (e) => ({ style: e.style, collapse: e.collapse, vei: e.vei, deep: e.viscosity.deep, degassed: e.viscosity.degassed, holds: e.holds, bubblesFrom: e.bubblesFrom, flow: e.flow, rise: e.rise, foamDepth: e.foamDepth, speed: e.speed.mid, plume: e.plume.mid, stability: e.stability, lava: e.lava?.mid ?? null, tephra: e.tephraVolume, steam: e.contact.most });
console.log(JSON.stringify({
  viscosity: d.viscosity.map((s) => m.logViscosity(m.composition(s.rock), s.water, s.celsius)),
  eruptions: d.eruptions.map((e) => ({ kept: erupt(e.input).input, out: flat(erupt(e.input)) })),
  falls: d.falls.map((f) => fallSpeed(f.mm / 1000, f.density)),
  ash: d.ash.map((a) => thickness(makeHeaps(a), a.x, a.y)),
  forecasts: d.forecasts.map((f) => { const p = forecast(f.readings); return [p.next, p.soon, p.ever]; }),
}));
""" % tuple(json.dumps((HERE.parent / name).as_uri()) for name in ("magma.js", "eruption.js", "ash.js", "monitor.js"))
    done = subprocess.run(["node", "--input-type=module", "-e", code], input=json.dumps(data), capture_output=True, text=True, check=False)
    if done.returncode:
        sys.exit(done.stderr)
    return json.loads(done.stdout)


def main():
    data = make()
    mine = engine(data)
    bad = 0

    def check(name, error, limit):
        nonlocal bad
        bad += not error <= limit
        print(f"{'ok  ' if error <= limit else 'FAIL'} {name:52s} largest error {error:.1e} (limit {limit:g})")

    rel = lambda a, b: abs(a - b) / max(1e-12, abs(a)) if a or b else 0
    check("viscosity, powers of ten", max(abs(s["log"] - v) for s, v in zip(data["viscosity"], mine["viscosity"])), 1e-9)
    for key in ("deep", "degassed", "holds", "bubblesFrom", "flow", "rise", "foamDepth", "speed", "plume", "stability", "tephra", "steam", "lava"):
        pairs = [(a["out"][key], b["out"][key]) for a, b in zip(data["eruptions"], mine["eruptions"]) if b["out"][key] is not None]
        check(f"eruptions: {key}", max(rel(a, b) for a, b in pairs), 3e-3 if key in ("foamDepth", "plume") else 1e-6)
    for key in ("style", "collapse", "vei"):
        wrong = [(a["input"], a["out"][key], b["out"][key]) for a, b in zip(data["eruptions"], mine["eruptions"]) if a["out"][key] != b["out"][key]]
        check(f"eruptions: {key}, number that differ", len(wrong), 0)
        for one in wrong:
            print("    ", one)
    check("eruptions: inputs changed by the page", sum(any(a["input"][k] != b["kept"][k] for k in a["input"]) for a, b in zip(data["eruptions"], mine["eruptions"])), 0)
    check("fall speeds", max(rel(a["v"], b) for a, b in zip(data["falls"], mine["falls"])), 1e-6)
    check("ash thickness", max(rel(a["mm"], b) for a, b in zip(data["ash"], mine["ash"])), 1e-6)
    check("probabilities", max(abs(x - y) for a, b in zip(data["forecasts"], mine["forecasts"]) for x, y in zip(a["p"], b)), 1e-9)
    styles = sorted({e["out"]["style"] for e in data["eruptions"]})
    print(f"{len(data['eruptions'])} eruptions, styles: {', '.join(styles)}")
    if "--write" in sys.argv:
        (HERE / "fixtures.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
        print("fixtures written")
    print("all checks passed" if not bad else f"{bad} checks FAILED")
    return bool(bad)


if __name__ == "__main__":
    sys.exit(main())
