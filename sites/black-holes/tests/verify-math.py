#!/usr/bin/env python3
"""Independent reference values for the maths on the page.

The page's own JavaScript (physics.js, constants.js) is never used to produce an expected value
here. This script asks Node only for the *inputs* (the masses of the named objects, the orbit
presets and the test grids, tests/export-inputs.mjs) and computes every quantity with NumPy,
SciPy and Astropy: astropy.constants (CODATA 2018 and IAU 2015 nominal values) and astropy.units
for the formulas, and SciPy's root finders and integrators where a number can be reached by a
different route than the closed formula the page uses:

- Kepler's equation is solved with scipy.optimize.brentq (the page uses Newton's method).
- The innermost stable orbits of a rotating hole come from the root of the stability condition
  r^2 - 6r +/- 8a sqrt(r) - 3a^2 = 0 (the page uses the closed formula of Bardeen et al. 1972).
- The radiated power is the Stefan-Boltzmann law for a sphere with the horizon's area at the
  Hawking temperature (the page uses hbar c^6 / (15360 pi G^2 M^2)).
- The evaporation time is the numerical integral of c^2 dM / P(M) (the page uses
  5120 pi G^2 M^3 / (hbar c^4)).
- The longest fall from the horizon is the numerical integral of the proper time along a radial
  fall that starts at rest at the horizon (the page uses pi G M / c^3).
- The mass with the density of water is found with a root finder.

The results are stored in tests/fixtures.json, which the unit tests (tests/unit.spec.mjs)
compare the JavaScript against. Not run in CI (it needs the scientific Python stack). Run it in a
virtual environment outside the repository:

    python3 -m venv <venv>
    <venv>/bin/pip install numpy scipy astropy
    <venv>/bin/python sites/black-holes/tests/verify-math.py           # compare
    <venv>/bin/python sites/black-holes/tests/verify-math.py --write   # rewrite

Without --write it recomputes everything and fails if the stored fixtures differ.
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

import astropy
import astropy.constants as const
import astropy.units as u
import numpy as np
import scipy
from scipy import integrate, optimize

HERE = Path(__file__).resolve().parent
FIXTURES = HERE / "fixtures.json"

G = const.G
C = const.c
HBAR = const.hbar
K_B = const.k_B
SIGMA = const.sigma_sb
G0 = const.g0
T_CMB = 2.7255 * u.K  # Fixsen 2009
AGE_UNIVERSE = 13.787e9 * u.yr  # Planck 2018 results VI
WATER = 1000 * u.kg / u.m**3


def js_inputs() -> dict:
    out = subprocess.run(["node", str(HERE / "export-inputs.mjs")], check=True, capture_output=True, text=True, timeout=60)
    return json.loads(out.stdout)


def si(quantity, unit) -> float:
    return float(quantity.to(unit).value)


def schwarzschild_radius(mass):
    return (2 * G * mass / C**2).to(u.m)


def mean_density(mass):
    radius = schwarzschild_radius(mass)
    return (mass / (4 / 3 * math.pi * radius**3)).to(u.kg / u.m**3)


def hawking_temperature(mass):
    return (HBAR * C**3 / (8 * math.pi * G * mass * K_B)).to(u.K)


def hawking_power(mass):
    """Stefan-Boltzmann: a black body with the horizon's area at the Hawking temperature."""
    area = 4 * math.pi * schwarzschild_radius(mass) ** 2
    return (SIGMA * area * hawking_temperature(mass) ** 4).to(u.W)


def evaporation_time(mass) -> float:
    """Seconds: the integral of c^2 dM / P(M) from 0 to the mass, done numerically."""
    kg = si(mass, u.kg)
    c2 = si(C**2, u.m**2 / u.s**2)
    # P is proportional to 1/M^2; take the constant from one evaluation of the black-body power.
    k = si(hawking_power(1 * u.kg), u.W)
    value, error = integrate.quad(lambda m: c2 * (m / kg) ** 2 / k, 0, kg, epsabs=0, epsrel=1e-13)
    assert error <= 1e-10 * abs(value) + 1e-300
    return value * kg**2


def longest_fall_time(mass) -> float:
    """Seconds of proper time for a radial fall from rest at the horizon to the centre."""
    rs = si(schwarzschild_radius(mass), u.m)
    c = si(C, u.m / u.s)
    # d(tau) = dr / (c sqrt(rs/r - 1)); with r = rs sin^2(x) this is 2 rs sin^2(x) dx / c.
    value, _ = integrate.quad(lambda x: 2 * math.sin(x) ** 2, 0, math.pi / 2, epsabs=0, epsrel=1e-13)
    # The same integral without the substitution, in units of rs (it has an integrable singularity).
    direct, _ = integrate.quad(lambda s: 1 / math.sqrt(1 / s - 1), 0, 1, limit=400)
    assert math.isclose(direct, value, rel_tol=1e-6), (direct, value)
    return value * rs / c


def tidal(mass, radius, height) -> float | None:
    """The difference in Newtonian acceleration across `height`, exact, in m/s^2."""
    gm = si(G * mass, u.m**3 / u.s**2)
    r = si(radius, u.m)
    if height > r / 10:
        return None  # the estimate is for a body much shorter than its distance; the page refuses this
    linear = 2 * gm * height / r**3
    # The page uses the linear estimate; it must agree with the exact difference for h << r.
    # (Checked only where the subtraction of two nearly equal numbers is still meaningful.)
    if height / r > 1e-5:
        exact = gm / (r - height / 2) ** 2 - gm / (r + height / 2) ** 2
        assert math.isclose(exact, linear, rel_tol=2 * (height / r) ** 2 + 1e-5), (exact, linear)
    return linear


def eccentric_anomaly(mean_anomaly: float, e: float) -> float:
    turns = math.floor(mean_anomaly / (2 * math.pi))
    m = mean_anomaly - turns * 2 * math.pi
    if m == 0:
        return turns * 2 * math.pi
    root = optimize.brentq(lambda big: big - e * math.sin(big) - m, 0, 2 * math.pi, xtol=1e-15, rtol=1e-15, maxiter=500)
    return root + turns * 2 * math.pi


def kerr_isco(spin: float, prograde: bool) -> float:
    """In units of r_s. Root of the marginal-stability condition, in units of GM/c^2 first."""
    sign = 1 if prograde else -1

    def condition(r: float) -> float:
        return r * r - 6 * r + sign * 8 * spin * math.sqrt(r) - 3 * spin * spin

    if spin == 0:
        return 3.0
    if prograde:
        photon = 2 * (1 + math.cos(2 / 3 * math.acos(-spin)))
        root = optimize.brentq(condition, photon, 6, xtol=1e-15, rtol=1e-15)
    else:
        root = optimize.brentq(condition, 6, 9, xtol=1e-15, rtol=1e-15)
    return root / 2


def build() -> dict:
    data = js_inputs()
    out: dict = {
        "meta": {
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "astropy": astropy.__version__,
            "python": sys.version.split()[0],
            "constants": "astropy.constants: CODATA 2018, IAU 2015 nominal values",
            "tolerance": "1e-9 relative for closed formulas; 1e-6 for the two numerical cross-checks noted in verify-math.py",
        },
        "constants": {
            "G": si(G, u.m**3 / u.kg / u.s**2),
            "c": si(C, u.m / u.s),
            "hbar": si(HBAR, u.J * u.s),
            "k_B": si(K_B, u.J / u.K),
            "g0": si(G0, u.m / u.s**2),
            "GM_sun": si(const.GM_sun, u.m**3 / u.s**2),
            "GM_earth": si(const.GM_earth, u.m**3 / u.s**2),
            "M_sun": si(const.M_sun, u.kg),
            "M_earth": si(const.M_earth, u.kg),
            "R_sun": si(const.R_sun, u.m),
            "R_earth": si(const.R_earth, u.m),
            "au": si(const.au, u.m),
            "parsec": si(const.pc, u.m),
            "lightYear": si(1 * u.lyr, u.m),
            "julianYear": si(1 * u.yr, u.s),
        },
    }

    # --- The named objects ---
    objects = {}
    for name, mass_solar in data["objects"].items():
        mass = mass_solar * u.M_sun
        rs = schwarzschild_radius(mass)
        objects[name] = {
            "massSolar": mass_solar,
            "massKg": si(mass, u.kg),
            "rs": si(rs, u.m),
            "photonSphere": 1.5 * si(rs, u.m),
            "isco": 3 * si(rs, u.m),
            "density": si(mean_density(mass), u.kg / u.m**3),
            "temperature": si(hawking_temperature(mass), u.K),
            "power": si(hawking_power(mass), u.W),
            "evaporationSeconds": evaporation_time(mass),
            "fallSeconds": longest_fall_time(mass),
            "tidalAtHorizon": tidal(mass, rs, data["bodyHeight"]),
            "tidalDistance1g": (2 * si(G * mass, u.m**3 / u.s**2) * data["bodyHeight"] / si(G0, u.m / u.s**2)) ** (1 / 3),
        }
    out["objects"] = objects

    # --- A grid of masses in kilograms ---
    grid = []
    for kg in data["massGridKg"]:
        mass = kg * u.kg
        grid.append({
            "massKg": kg,
            "rs": si(schwarzschild_radius(mass), u.m),
            "density": si(mean_density(mass), u.kg / u.m**3),
            "temperature": si(hawking_temperature(mass), u.K),
            "power": si(hawking_power(mass), u.W),
            "evaporationSeconds": evaporation_time(mass),
            "fallSeconds": longest_fall_time(mass),
        })
    out["massGrid"] = grid

    # --- Time dilation and redshift ---
    out["distances"] = [
        {"x": x, "factor": math.sqrt(1 - 1 / x), "redshift": 1 / math.sqrt(1 - 1 / x), "green": data["greenLight"] / math.sqrt(1 - 1 / x), "escape": math.sqrt(1 / x)}
        for x in data["distanceGrid"]
    ]

    # --- Kepler's third law ---
    kepler = []
    for case in data["keplerGrid"]:
        period = case["period"] * u.yr
        axis = case["axis"] * u.au
        mass = (4 * math.pi**2 * axis**3 / (G * period**2)).to(u.kg)
        kepler.append({**case, "massSolar": si(mass, u.M_sun), "massKg": si(mass, u.kg), "periodSeconds": si(period, u.s), "axisMetres": si(axis, u.m)})
    out["kepler"] = kepler
    out["orbitPresets"] = {
        name: {**preset, "massSolar": si((4 * math.pi**2 * (preset["axis"] * u.au) ** 3 / (G * (preset["period"] * u.yr) ** 2)), u.M_sun)}
        for name, preset in data["orbitPresets"].items()
    }

    # --- Kepler's equation and positions on the ellipse ---
    anomalies = []
    for e in data["eccentricityGrid"]:
        for m in data["anomalyGrid"]:
            big = eccentric_anomaly(m, e)
            anomalies.append({"e": e, "meanAnomaly": m, "eccentricAnomaly": big, "x": math.cos(big) - e, "y": math.sqrt(1 - e * e) * math.sin(big), "r": 1 - e * math.cos(big)})
    out["anomalies"] = anomalies

    # --- Rotating holes ---
    out["kerr"] = [
        {
            "spin": a,
            "horizon": (1 + math.sqrt(1 - a * a)) / 2,
            "iscoPrograde": kerr_isco(a, True),
            "iscoRetrograde": kerr_isco(a, False),
            "ergosphere": [{"theta": th, "radius": (1 + math.sqrt(1 - (a * math.cos(th)) ** 2)) / 2} for th in data["thetaGrid"]],
        }
        for a in data["spinGrid"]
    ]

    # --- Tidal stretch away from the horizon ---
    out["tidal"] = []
    for case in data["tidalGrid"]:
        mass = case["massSolar"] * u.M_sun
        radius = case["radiusInRs"] * schwarzschild_radius(mass)
        out["tidal"].append({**case, "massKg": si(mass, u.kg), "radius": si(radius, u.m), "stretch": tidal(mass, radius, case["height"])})

    # --- Single reference numbers ---
    sun, earth = const.M_sun, const.M_earth
    water_mass = optimize.brentq(lambda kg: si(mean_density(kg * u.kg), u.kg / u.m**3) - 1000, 1e36, 1e40, xtol=1e20, rtol=1e-14)
    cmb_mass = optimize.brentq(lambda kg: si(hawking_temperature(kg * u.kg), u.K) - 2.7255, 1e20, 1e25, rtol=1e-14)
    age_seconds = si(AGE_UNIVERSE, u.s)
    age_mass = optimize.brentq(lambda kg: evaporation_time(kg * u.kg) - age_seconds, 1e9, 1e13, rtol=1e-13)
    out["single"] = {
        "escapeEarth": si(np.sqrt(2 * const.GM_earth / const.R_earth), u.m / u.s),
        "escapeSun": si(np.sqrt(2 * const.GM_sun / const.R_sun), u.m / u.s),
        "deflectionSunRadians": si(4 * const.GM_sun / (C**2 * const.R_sun), u.dimensionless_unscaled),
        "deflectionSunArcsec": si((4 * const.GM_sun / (C**2 * const.R_sun)) * u.rad, u.arcsec),
        "massForWaterDensityKg": water_mass,
        "massForCmbTemperatureKg": cmb_mass,
        "massForAgeOfUniverseKg": age_mass,
        "ageOfUniverseSeconds": age_seconds,
        "shadowToHorizon": math.sqrt(27) / 2,
        "rsSunMetres": si(schwarzschild_radius(sun), u.m),
        "rsEarthMetres": si(schwarzschild_radius(earth), u.m),
        "temperatureSun": si(hawking_temperature(sun), u.K),
        "evaporationSunYears": evaporation_time(sun) / si(1 * u.yr, u.s),
        "fallSunSeconds": longest_fall_time(sun),
        "densitySun": si(mean_density(sun), u.kg / u.m**3),
        "sgrADistanceLightYears": si(8.3 * u.kpc, u.lyr),
        "m87DistanceLightYears": si(16.8 * u.Mpc, u.lyr),
        "cygX1DistanceLightYears": si(2.22 * u.kpc, u.lyr),
        "s2AxisAu": si((0.125 * u.arcsec).to(u.rad).value * 8.277 * u.kpc, u.au),
    }

    # --- Anchors that must hold whatever else changes ---
    single = out["single"]
    assert abs(single["rsSunMetres"] - 2953.25) < 0.01, single["rsSunMetres"]
    assert abs(single["rsEarthMetres"] * 1000 - 8.870) < 0.001, single["rsEarthMetres"]
    assert abs(single["temperatureSun"] - 6.17e-8) < 0.01e-8, single["temperatureSun"]
    assert 4.0e6 < out["orbitPresets"]["s2"]["massSolar"] < 4.5e6, out["orbitPresets"]["s2"]
    assert abs(single["evaporationSunYears"] / 2.0955e67 - 1) < 1e-3, single["evaporationSunYears"]
    assert abs(single["deflectionSunArcsec"] - 1.751) < 0.001
    assert abs(out["orbitPresets"]["earth"]["massSolar"] - 1) < 1e-4
    return out


def differences(old, new, path="", tol=1e-12):
    if isinstance(new, dict) and isinstance(old, dict):
        for key in sorted(set(new) | set(old)):
            if key not in old or key not in new:
                yield f"{path}/{key}: only in {'new' if key in new else 'stored'}"
            else:
                yield from differences(old[key], new[key], f"{path}/{key}", tol)
    elif isinstance(new, list) and isinstance(old, list):
        if len(new) != len(old):
            yield f"{path}: length {len(old)} -> {len(new)}"
        for i, (a, b) in enumerate(zip(old, new)):
            yield from differences(a, b, f"{path}[{i}]", tol)
    elif isinstance(new, float) or isinstance(old, float):
        if not math.isclose(float(old), float(new), rel_tol=tol, abs_tol=1e-300):
            yield f"{path}: {old} -> {new}"
    elif old != new:
        yield f"{path}: {old!r} -> {new!r}"


def count_numbers(value) -> int:
    if isinstance(value, dict):
        return sum(count_numbers(v) for v in value.values())
    if isinstance(value, list):
        return sum(count_numbers(v) for v in value)
    return 1 if isinstance(value, (int, float)) and not isinstance(value, bool) else 0


def main() -> int:
    fresh = build()
    text = json.dumps(fresh, indent=1, ensure_ascii=False) + "\n"
    numbers = count_numbers({k: v for k, v in fresh.items() if k != "meta"})
    versions = ", ".join(f"{k} {fresh['meta'][k]}" for k in ("python", "numpy", "scipy", "astropy"))
    if "--write" in sys.argv:
        FIXTURES.write_text(text, encoding="utf-8")
        print(f"wrote {FIXTURES.name}: {numbers} numbers ({versions})")
        return 0
    stored = json.loads(FIXTURES.read_text(encoding="utf-8"))
    stored_values = {k: v for k, v in stored.items() if k != "meta"}
    fresh_values = {k: v for k, v in fresh.items() if k != "meta"}
    problems = list(differences(stored_values, fresh_values))
    if problems:
        print(f"{len(problems)} difference(s) from the stored fixtures:")
        for line in problems[:20]:
            print("  " + line)
        return 1
    print(f"fixtures match: {numbers} numbers ({versions})")
    s = fresh["single"]
    print(f"r_s(Sun) = {s['rsSunMetres']:.3f} m, r_s(Earth) = {s['rsEarthMetres'] * 1000:.4f} mm, T_H(Sun) = {s['temperatureSun']:.4e} K")
    print(f"S2 preset = {fresh['orbitPresets']['s2']['massSolar']:.4e} solar masses, evaporation(Sun) = {s['evaporationSunYears']:.4e} years")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
