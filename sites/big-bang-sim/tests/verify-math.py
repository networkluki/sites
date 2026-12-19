#!/usr/bin/env python3
"""Independent check of the numbers in the Big Bang simulator. Not run in CI.

Computes, with SciPy and Astropy, the state of the universe (temperature, particle energy, scale
factor, redshift) at every time the simulator stops at and at a few times in between, and writes
them to tests/fixtures.json, which the unit and browser tests compare the JavaScript against.

    python3 -m venv ../bb-venv && ../bb-venv/bin/pip install numpy scipy astropy   (outside the repository)
    ../bb-venv/bin/python sites/big-bang-sim/tests/verify-math.py            # check and rewrite fixtures
    ../bb-venv/bin/python sites/big-bang-sim/tests/verify-math.py --check    # only compare with the file

How independent is it?
  * Constants come from astropy.constants, not from the page.
  * The age of the universe and the scale factor at a time are integrated with scipy.integrate.quad
    in ln(a) and inverted with scipy.optimize.brentq (the page integrates in sqrt(a) with its own
    Gauss-Kronrod code and bisects); the age is also compared with astropy's FlatLambdaCDM.
  * The early-universe temperatures re-implement the page's formula from the constants; that part
    checks the arithmetic, and the formula's coefficient against the textbook value (2.42 s MeV^2).
  * The clock's numbers (decades per second, the position of a time on the bar) are recomputed here.

The model and the times are the same as on the sister page (sites/big-bang); the values that both
pages have must agree, which tests/unit.spec.mjs checks when that page's fixtures are present.
"""
import json
import math
import sys
from pathlib import Path

import astropy
import numpy as np
import scipy
from astropy import constants as ac
from astropy import units as u
from astropy.cosmology import FlatLambdaCDM
from scipy.integrate import quad
from scipy.optimize import brentq

FIXTURES = Path(__file__).with_name("fixtures.json")

C = ac.c.value
K = ac.k_B.value
E_CHARGE = ac.e.si.value
G = ac.G.value
HBAR = ac.hbar.value
PC = ac.pc.value
YEAR = (1 * u.yr).to_value(u.s)  # Julian year
MPC = 1e6 * PC
GYR = 1e9 * YEAR
T_CMB = 2.7255
N_EFF = 3.046
NU_FACTOR = (7 / 8) * (4 / 11) ** (4 / 3)

# Planck 2018 (TT,TE,EE+lowE+lensing+BAO), flat, with photons and 3.046 massless neutrino species.
H0 = 67.66
OMEGA_M = 0.3111
critical = 3 * (H0 * 1000 / MPC) ** 2 / (8 * math.pi * G)
photons = (math.pi**2 / 15) * (K * T_CMB) ** 4 / (HBAR**3 * C**5)
OMEGA_R = (1 + NU_FACTOR * N_EFF) * photons / critical
OMEGA_L = 1 - OMEGA_M - OMEGA_R


def e_of(a):
    return math.sqrt(OMEGA_R / a**4 + OMEGA_M / a**3 + OMEGA_L)


def time_gyr(a):
    """Age when the scale factor was a, integrated in x = ln a."""
    hi = math.log(a)
    breaks = [x for x in (-60, -30, -15, -8, -4, -2, -1) if x < hi]
    value, _ = quad(lambda x: 1 / e_of(math.exp(x)), -140.0, hi, epsabs=0, epsrel=1e-13, limit=800, points=breaks)
    return value * (MPC / 1000 / H0) / GYR


def scale_at(t_gyr):
    return math.exp(brentq(lambda x: time_gyr(math.exp(x)) - t_gyr, -60, 1, xtol=1e-14, rtol=1e-14))


AGE_GYR = time_gyr(1.0)
astropy_age = FlatLambdaCDM(H0=H0, Om0=OMEGA_M, Tcmb0=T_CMB, Neff=N_EFF, m_nu=0 * u.eV).age(0).to_value(u.Gyr)
assert math.isclose(AGE_GYR, astropy_age, rel_tol=2e-7), (AGE_GYR, astropy_age)
AGE_S = AGE_GYR * GYR

G_TODAY = 2 * (1 + NU_FACTOR * N_EFF)
GS_TODAY = 2 + (7 / 8) * 2 * N_EFF * (4 / 11)
ANCHORS = [(-11, 106.75, 106.75), (-5, 61.75, 61.75), (-4, 10.75, 10.75), (0, 10.75, 10.75), (2, G_TODAY, GS_TODAY)]


def degrees(log_t):
    if log_t <= ANCHORS[0][0]:
        return ANCHORS[0][1:]
    if log_t >= ANCHORS[-1][0]:
        return ANCHORS[-1][1:]
    for (x0, e0, s0), (x1, e1, s1) in zip(ANCHORS, ANCHORS[1:]):
        if x0 <= log_t <= x1:
            f = (log_t - x0) / (x1 - x0)
            return e0 + f * (e1 - e0), s0 + f * (s1 - s0)
    raise AssertionError(log_t)


def radiation_temperature(seconds, g_star):
    return (45 * HBAR**3 * C**5 / (16 * math.pi**3 * G * g_star)) ** 0.25 / math.sqrt(seconds) / K


# The textbook coefficient: t = 2.42 s / sqrt(g*) at k T = 1 MeV.
t_at_mev = (radiation_temperature(1.0, 1.0) / (1e6 * E_CHARGE / K)) ** 2
assert abs(t_at_mev - 2.42) < 0.01, t_at_mev

MIN_LOG = -44
MAX_LOG = math.log10(AGE_S)
ESTABLISHED = -32


def state_at(log_t):
    today = log_t >= MAX_LOG
    log_t = min(log_t, MAX_LOG)
    seconds = AGE_S if today else 10.0**log_t
    base = {"log_seconds": log_t, "seconds": seconds, "position": (log_t - MIN_LOG) / (MAX_LOG - MIN_LOG)}
    if log_t < ESTABLISHED:
        return {**base, "established": False, "precision": "none", "temperature": None, "energy_ev": None, "scale": None, "redshift": None}
    if log_t >= 3:
        scale = 1.0 if today else scale_at(seconds / GYR)
        temperature = T_CMB / scale
    else:
        g, gs = degrees(log_t)
        temperature = radiation_temperature(seconds, g)
        scale = (T_CMB / temperature) * (GS_TODAY / gs) ** (1 / 3)
    return {**base, "established": True, "precision": "two" if log_t >= 3 else "order", "temperature": temperature, "energy_ev": K * temperature / E_CHARGE, "scale": scale, "redshift": 1 / scale - 1}


def years(n):
    return math.log10(n * YEAR)


# [id, start, stop]: the simulator's epochs (the same list as epochs.js; the unit tests compare them).
EPOCHS = [
    ("planck", -44, -44),
    ("gut", -43, -40),
    ("inflation", -36, -34),
    ("soup", -32, -20),
    ("quark", -12, -11),
    ("hadron", -5, -4),
    ("bbn", 1, math.log10(180)),
    ("plasma", math.log10(1200), years(1000)),
    ("recombination", years(380000), years(380000)),
    ("darkAges", years(1e6), years(1e7)),
    ("firstStars", years(1e8), years(2e8)),
    ("galaxies", years(1e9), years(3e9)),
    ("today", years(13.78e9), 18),
]
epochs = [{"id": name, "from": start, "stop": state_at(stop)} for name, start, stop in EPOCHS]
assert all(a["from"] < b["from"] for a, b in zip(epochs, epochs[1:]))
assert EPOCHS[-1][1] < MAX_LOG

samples = [state_at(x) for x in (-44, -33, -32, -12, -8, -5, -2, 0, 1, 2, 2.999, 3, 3.001, 6, 9, 12, 13.5, 15, 16.5, 17, 17.6, MAX_LOG, 18)]
# The two regimes meet at 1000 s.
below, above = state_at(3 - 1e-9), state_at(3)
assert math.isclose(below["temperature"], above["temperature"], rel_tol=2e-5) and math.isclose(below["scale"], above["scale"], rel_tol=2e-5)
# Known landmarks, as orders of magnitude.
assert 0.5 < state_at(0)["energy_ev"] / 1e6 < 1.5
assert 0.05 < state_at(math.log10(180))["energy_ev"] / 1e6 < 0.15
assert 2500 < state_at(years(380000))["temperature"] < 3500
assert 1000 < state_at(years(380000))["redshift"] < 1200

FULL_RUN_SECONDS = 90
clock = {
    "min": MIN_LOG,
    "max": MAX_LOG,
    "age_gyr": AGE_GYR,
    "age_gyr_astropy": astropy_age,
    "decades_per_second": (MAX_LOG - MIN_LOG) / FULL_RUN_SECONDS,
    "factor_per_second": 10 ** ((MAX_LOG - MIN_LOG) / FULL_RUN_SECONDS),
}

fixtures = {
    "about": "Reference values for tests/unit.spec.mjs and tests/e2e.spec.mjs, written by tests/verify-math.py. Do not edit by hand.",
    "versions": {"python": ".".join(map(str, sys.version_info[:3])), "numpy": np.__version__, "scipy": scipy.__version__, "astropy": astropy.__version__},
    "tolerance": {"closed_form": 1e-12, "integral": 1e-8},
    "model": {"h0": H0, "omega_m": OMEGA_M, "omega_r": OMEGA_R, "omega_l": OMEGA_L, "t_cmb": T_CMB, "n_eff": N_EFF},
    "clock": clock,
    "epochs": epochs,
    "samples": samples,
}


def differences(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        out = [f"{path}: keys differ"] if a.keys() != b.keys() else []
        for key in a.keys() & b.keys():
            out += differences(a[key], b[key], f"{path}.{key}")
        return out
    if isinstance(a, list) and isinstance(b, list):
        out = [f"{path}: lengths differ"] if len(a) != len(b) else []
        for i, (x, y) in enumerate(zip(a, b)):
            out += differences(x, y, f"{path}[{i}]")
        return out
    if isinstance(a, float) and isinstance(b, (int, float)) and not isinstance(b, bool):
        return [] if math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-300) else [f"{path}: {a} != {b}"]
    return [] if a == b else [f"{path}: {a!r} != {b!r}"]


if "--check" in sys.argv:
    stored = json.loads(FIXTURES.read_text())
    stored.pop("versions", None)
    fresh = json.loads(json.dumps(fixtures))
    fresh.pop("versions", None)
    found = differences(fresh, stored)
    print("\n".join(found[:20]) or "fixtures.json matches")
    sys.exit(1 if found else 0)

FIXTURES.write_text(json.dumps(fixtures, indent=1) + "\n")
print(f"wrote {FIXTURES} ({len(epochs)} epochs, {len(samples)} samples); age {AGE_GYR:.6f} Gyr (astropy {astropy_age:.6f})")
