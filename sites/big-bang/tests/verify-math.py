#!/usr/bin/env python3
"""Independent check of the maths on the Big Bang page. Not run in CI.

Computes the same quantities as the page's pure JavaScript modules with NumPy, SciPy and Astropy
and writes them to tests/fixtures.json, which the unit tests compare the JavaScript against.

    python3 -m venv ../bb-venv && ../bb-venv/bin/pip install numpy scipy astropy   (outside the repository)
    ../bb-venv/bin/python sites/big-bang/tests/verify-math.py            # check and rewrite fixtures
    ../bb-venv/bin/python sites/big-bang/tests/verify-math.py --check    # only compare with the file

How independent is it?
  * Constants come from astropy.constants and scipy.constants, not from the page.
  * Wien's law is checked by maximising Planck's law numerically (scipy.optimize), and Planck's
    law itself against astropy.modeling's BlackBody.
  * Ages, lookback times and distances are integrated with scipy.integrate.quad in the variable
    ln(a) (the page integrates in sqrt(a) with its own Gauss-Kronrod code), and compared with
    astropy.cosmology.FlatLambdaCDM, which integrates in redshift.
  * The preset parameters are compared with Astropy's built-in Planck18 and WMAP9 realisations.
  * The early-universe temperatures re-implement the page's formula from the constants; that part
    checks the arithmetic, and the formula's coefficient against the textbook value (2.42 s MeV^2).

Tolerances used by the unit tests (relative): 1e-12 for closed formulas, 1e-8 for integrals and
their inverses. This script asserts that SciPy and Astropy agree to 2e-7 where both apply.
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
from astropy.cosmology import FlatLambdaCDM, Planck18, WMAP9
from astropy.modeling.physical_models import BlackBody
from scipy import constants as sc
from scipy.integrate import quad
from scipy.optimize import brentq, minimize_scalar
from scipy.special import zeta

FIXTURES = Path(__file__).with_name("fixtures.json")

# --- Constants -------------------------------------------------------------------------------------

H = ac.h.value
C = ac.c.value
K = ac.k_B.value
E_CHARGE = ac.e.si.value
G = ac.G.value
HBAR = ac.hbar.value
SIGMA = ac.sigma_sb.value
AU = ac.au.value
PC = ac.pc.value
YEAR = (1 * u.yr).to_value(u.s)  # Julian year
LY = (1 * u.lyr).to_value(u.m)
MPC = 1e6 * PC
GYR = 1e9 * YEAR
T_CMB = 2.7255
N_EFF = 3.046
NU_FACTOR = (7 / 8) * (4 / 11) ** (4 / 3)

for mine, theirs in ((H, sc.h), (C, sc.c), (K, sc.k), (E_CHARGE, sc.e), (G, sc.G), (PC, sc.parsec), (LY, sc.light_year), (YEAR, sc.Julian_year), (AU, sc.au)):
    assert math.isclose(mine, theirs, rel_tol=1e-12), (mine, theirs)
assert PC == (648000 / math.pi) * AU or math.isclose(PC, (648000 / math.pi) * AU, rel_tol=1e-15)

constants = {
    "planck_h": H,
    "light_speed": C,
    "boltzmann_k": K,
    "elementary_charge": E_CHARGE,
    "gravitation_g": G,
    "stefan_boltzmann": SIGMA,
    "wien_b": ac.b_wien.value,
    "wien_nu": sc.physical_constants["Wien frequency displacement law constant"][0],
    "astronomical_unit": AU,
    "parsec": PC,
    "julian_year": YEAR,
    "light_year": LY,
    "km_per_mpc": MPC / 1000,
    "mpc_in_mly": MPC / (1e6 * LY),
    "zeta_3": float(zeta(3)),
    "hubble_time_gyr_h100": (1 / (100 * u.km / u.s / u.Mpc)).to_value(u.Gyr),
    "hubble_distance_mpc_h100": (ac.c / (100 * u.km / u.s / u.Mpc)).to_value(u.Mpc),
}

# --- Black body -------------------------------------------------------------------------------------


def planck_lambda(wavelength, temperature):
    x = H * C / (wavelength * K * temperature)
    return 2 * H * C**2 / wavelength**5 / np.expm1(x)


def planck_nu(frequency, temperature):
    return 2 * H * frequency**3 / C**2 / np.expm1(H * frequency / (K * temperature))


blackbody = []
for temperature in (1.0, 2.725, 2.7255, 77.0, 300.0, 3000.0, 5772.0, 10000.0):
    # The peak, found by maximising the curve rather than from Wien's constant.
    guess = 2.9e-3 / temperature
    best = minimize_scalar(lambda w: -planck_lambda(w, temperature) / planck_lambda(guess, temperature), bounds=(guess / 3, guess * 3), method="bounded", options={"xatol": guess * 1e-13})
    assert math.isclose(best.x, ac.b_wien.value / temperature, rel_tol=1e-7), (best.x, temperature)
    guess_nu = 5.88e10 * temperature
    best_nu = minimize_scalar(lambda f: -planck_nu(f, temperature) / planck_nu(guess_nu, temperature), bounds=(guess_nu / 3, guess_nu * 3), method="bounded", options={"xatol": guess_nu * 1e-13})
    assert math.isclose(best_nu.x, constants["wien_nu"] * temperature, rel_tol=1e-7)
    peak = ac.b_wien.value / temperature
    model = BlackBody(temperature=temperature * u.K)
    samples = []
    for factor in (0.2, 0.5, 1.0, 2.0, 10.0, 1000.0):
        wavelength = peak * factor
        mine = float(planck_lambda(wavelength, temperature))
        # Astropy gives B_nu in erg / (cm2 Hz s sr); B_lambda = B_nu c / lambda^2.
        theirs = (model(wavelength * u.m).to(u.W / (u.m**2 * u.Hz * u.sr)).value) * C / wavelength**2
        assert math.isclose(mine, theirs, rel_tol=1e-9), (mine, theirs)
        samples.append({"wavelength": wavelength, "radiance": mine, "relative": mine / float(planck_lambda(peak, temperature)), "radiance_nu": float(planck_nu(C / wavelength, temperature))})
    blackbody.append(
        {
            "temperature": temperature,
            "peak_wavelength": peak,
            "peak_wavelength_numeric": float(best.x),
            "peak_frequency": constants["wien_nu"] * temperature,
            "peak_radiance": float(planck_lambda(peak, temperature)),
            "exitance": SIGMA * temperature**4,
            "photon_density": 16 * math.pi * float(zeta(3)) * (K * temperature / (H * C)) ** 3,
            "samples": samples,
        }
    )
# The Stefan-Boltzmann law as the integral of Planck's law over all wavelengths and directions.
total, _ = quad(lambda x: planck_lambda(math.exp(x), 300.0) * math.exp(x), math.log(1e-7), math.log(1e-1), epsrel=1e-12, limit=400)
assert math.isclose(math.pi * total, SIGMA * 300.0**4, rel_tol=1e-9)

# --- Redshift ---------------------------------------------------------------------------------------

redshift = [{"z": z, "scale": 1 / (1 + z), "temperature": T_CMB * (1 + z), "lyman_alpha_nm": 121.567 * (1 + z)} for z in (0, 0.5, 1, 2.5, 7.7, 14.44, 1089.8, 1100, 3400, 10000)]

# --- Flat LCDM --------------------------------------------------------------------------------------


def radiation_omega(h0):
    critical = 3 * (h0 * 1000 / MPC) ** 2 / (8 * math.pi * G)
    photons = (math.pi**2 / 15) * (K * T_CMB) ** 4 / (HBAR**3 * C**5)
    gamma = photons / critical
    return gamma, NU_FACTOR * N_EFF * gamma


def e_of(a, om, orad, ol):
    return math.sqrt(orad / a**4 + om / a**3 + ol)


def time_gyr(h0, om, orad, a1, a2):
    """Time for the scale factor to go from a1 to a2, integrated in x = ln a."""
    ol = 1 - om - orad
    lo = -140.0 if a1 == 0 else math.log(a1)
    hi = math.log(a2)
    breaks = [x for x in (-60, -30, -15, -8, -4, -2, -1) if lo < x < hi]
    value, _ = quad(lambda x: 1 / e_of(math.exp(x), om, orad, ol), lo, hi, epsabs=0, epsrel=1e-13, limit=800, points=breaks)
    return value * (MPC / 1000 / h0) / GYR


def distance_mpc(h0, om, orad, a1, a2=1.0):
    """Comoving distance light crosses while the scale factor goes from a1 to a2, in ln a."""
    ol = 1 - om - orad
    lo = -140.0 if a1 == 0 else math.log(a1)
    hi = math.log(a2)
    breaks = [x for x in (-60, -30, -15, -8, -4, -2, -1) if lo < x < hi]
    value, _ = quad(lambda x: math.exp(-x) / e_of(math.exp(x), om, orad, ol), lo, hi, epsabs=0, epsrel=1e-13, limit=800, points=breaks)
    return value * (C / 1000 / h0)


def astropy_model(h0, om, radiation):
    return FlatLambdaCDM(H0=h0, Om0=om, Tcmb0=T_CMB, Neff=N_EFF) if radiation else FlatLambdaCDM(H0=h0, Om0=om)


REDSHIFTS = (0, 0.1, 0.5, 1, 2, 3, 6, 10, 20, 100, 1100, 10000)
worst = 0.0
compared = 0


def model_case(h0, om, radiation):
    global worst, compared
    gamma, nu = radiation_omega(h0) if radiation else (0.0, 0.0)
    orad = gamma + nu
    ol = 1 - om - orad
    cosmo = astropy_model(h0, om, radiation)
    if radiation:
        assert math.isclose(cosmo.Ogamma0, gamma, rel_tol=1e-9) and math.isclose(cosmo.Onu0, nu, rel_tol=1e-6), (cosmo.Ogamma0, gamma, cosmo.Onu0, nu)
        assert math.isclose(cosmo.Ode0, ol, rel_tol=1e-9)
    age = time_gyr(h0, om, orad, 0, 1)
    points = []
    for z in REDSHIFTS:
        a = 1 / (1 + z)
        age_z = time_gyr(h0, om, orad, 0, a)
        lookback = time_gyr(h0, om, orad, a, 1)
        dist = distance_mpc(h0, om, orad, a)
        assert math.isclose(age_z + lookback, age, rel_tol=1e-10)
        # Astropy integrates in z. Its lookback times and distances are compared up to z = 1100. Its
        # age(z) is an integral from z to infinity that loses accuracy at high z (5e-7 at z = 1100,
        # where age + lookback no longer add up to the age today), so ages are compared up to z = 100.
        if z <= 1100:
            pairs = [(lookback, cosmo.lookback_time(z).to_value(u.Gyr)), (dist, cosmo.comoving_distance(z).to_value(u.Mpc))]
            if z <= 100:
                pairs.append((age_z, cosmo.age(z).to_value(u.Gyr)))
            for mine, theirs in pairs:
                if theirs != 0:
                    worst = max(worst, abs(mine / theirs - 1))
                    compared += 1
        points.append({"z": z, "age_gyr": age_z, "lookback_gyr": lookback, "comoving_mpc": dist})
    return {
        "h0": h0,
        "omega_m": om,
        "radiation": radiation,
        "omega_gamma": gamma,
        "omega_nu": nu,
        "omega_r": orad,
        "omega_l": ol,
        "age_gyr": age,
        "age_gyr_astropy": cosmo.age(0).to_value(u.Gyr),
        "horizon_mpc": distance_mpc(h0, om, orad, 0),
        "points": points,
    }


cases = []
for h0 in (50, 67.4, 67.66, 70, 73.04, 90):
    for om in (0.05, 0.2865, 0.3, 0.3111, 0.5, 0.9):
        for radiation in (True, False):
            cases.append(model_case(h0, om, radiation))
cases.append(model_case(70, 1.0, False))
rng = np.random.default_rng(20261218)
for _ in range(24):
    cases.append(model_case(round(float(rng.uniform(50, 90)), 2), round(float(rng.uniform(0.05, 0.99)), 4), bool(rng.integers(0, 2))))
assert worst < 2e-7, worst

# The matter-only universe has a closed form: t = 2 / (3 H0).
eds = cases[-25]
assert eds["omega_m"] == 1.0 and math.isclose(eds["age_gyr"], (2 / 3) * (MPC / 1000 / 70) / GYR, rel_tol=1e-12)
# So has matter plus a cosmological constant: t = 2 asinh(sqrt(OL / Om)) / (3 H0 sqrt(OL)).
for case in cases:
    if not case["radiation"] and case["omega_m"] < 1:
        ol = case["omega_l"]
        exact = (2 / (3 * math.sqrt(ol))) * math.asinh(math.sqrt(ol / case["omega_m"])) * (MPC / 1000 / case["h0"]) / GYR
        assert math.isclose(case["age_gyr"], exact, rel_tol=1e-11), (case["age_gyr"], exact)

presets = {}
for name, h0, om, radiation in (("planck2018", 67.66, 0.3111, True), ("wmap9", 69.32, 0.2865, True), ("local", 73.04, 0.3111, True), ("matterOnly", 70, 1.0, False)):
    presets[name] = model_case(h0, om, radiation)

# The preset values against Astropy's own realisations of the same papers. Astropy keeps the
# neutrinos out of Om0, so the paper's Omega_m is Om0 plus the neutrino density for Planck 2018.
planck_total_matter = Planck18.Om0 + (Planck18.Onu0 - NU_FACTOR * N_EFF * Planck18.Ogamma0 * 2 / 3)
library = {
    "planck18": {"H0": Planck18.H0.value, "Om0": Planck18.Om0, "Ob0": Planck18.Ob0, "Onu0": Planck18.Onu0, "Ogamma0": Planck18.Ogamma0, "Ode0": Planck18.Ode0, "Tcmb0": Planck18.Tcmb0.value, "Neff": Planck18.Neff, "age_gyr": Planck18.age(0).to_value(u.Gyr)},
    "wmap9": {"H0": WMAP9.H0.value, "Om0": WMAP9.Om0, "age_gyr": WMAP9.age(0).to_value(u.Gyr)},
}
assert Planck18.H0.value == 67.66 and Planck18.Tcmb0.value == T_CMB and Planck18.Neff == N_EFF
assert abs(planck_total_matter - 0.3111) < 3e-4, planck_total_matter
assert WMAP9.H0.value == 69.32 and abs(WMAP9.Om0 - 0.2865) < 1e-4
assert abs(Planck18.age(0).to_value(u.Gyr) - 13.787) < 0.0005

# What the universe consists of, in percent, from Astropy's Planck18 (the page shows 4.9, 26.1, 68.9, 0.1).
composition = {
    "ordinary": 100 * Planck18.Ob0,
    "darkMatter": 100 * (Planck18.Om0 - Planck18.Ob0),
    "darkEnergy": 100 * Planck18.Ode0,
    "other": 100 * (Planck18.Onu0 + Planck18.Ogamma0),
}
assert abs(sum(composition.values()) - 100) < 1e-9

# --- The inverse: scale factor at a given time, and special redshifts ----------------------------------

ref = presets["planck2018"]
REF = (ref["h0"], ref["omega_m"], ref["omega_r"])


def scale_at(t_gyr):
    return math.exp(brentq(lambda x: time_gyr(*REF, 0, math.exp(x)) - t_gyr, -60, 1, xtol=1e-14, rtol=1e-14))


inverse = [{"t_gyr": t, "scale": scale_at(t)} for t in (1e-12, 1e-9, 1e-6, 5e-5, 3.8e-4, 1e-3, 0.01, 0.2, 1.0, 5.0, 9.2, 13.0, ref["age_gyr"] * 0.999999)]
special = {
    "equality_redshift": ref["omega_m"] / ref["omega_r"] - 1,
    "equality_age_years": time_gyr(*REF, 0, ref["omega_r"] / ref["omega_m"]) * 1e9,
    "acceleration_redshift": (2 * ref["omega_l"] / ref["omega_m"]) ** (1 / 3) - 1,
    "acceleration_age_gyr": time_gyr(*REF, 0, (ref["omega_m"] / (2 * ref["omega_l"])) ** (1 / 3)),
    "hubble_distance_gly": (C / 1000 / ref["h0"]) * MPC / LY / 1e9,
    "hubble_time_gyr": (MPC / 1000 / ref["h0"]) / GYR,
    "horizon_gly": ref["horizon_mpc"] * MPC / LY / 1e9,
    "age_z_14_44_myr": time_gyr(*REF, 0, 1 / 15.44) * 1000,
    "age_z_7_7_myr": time_gyr(*REF, 0, 1 / 8.7) * 1000,
    "age_z_1089_8_years": time_gyr(*REF, 0, 1 / 1090.8) * 1e9,
}

# --- The timeline -------------------------------------------------------------------------------------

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
mev_kelvin = 1e6 * E_CHARGE / K
t_at_mev = (radiation_temperature(1.0, 1.0) / mev_kelvin) ** 2
assert abs(t_at_mev - 2.42) < 0.01, t_at_mev

AGE_S = ref["age_gyr"] * GYR
HORIZON_M = ref["horizon_mpc"] * MPC


def state_at(log_t):
    seconds = 10.0**log_t
    if log_t >= 3:
        scale = scale_at(seconds / GYR)
        temperature = T_CMB / scale
    else:
        g, gs = degrees(log_t)
        temperature = radiation_temperature(seconds, g)
        scale = (T_CMB / temperature) * (GS_TODAY / gs) ** (1 / 3)
    return {"log_seconds": log_t, "seconds": seconds, "temperature": temperature, "energy_ev": K * temperature / E_CHARGE, "scale": scale, "radius_m": scale * HORIZON_M}


LOG_YEAR = math.log10(YEAR)
timeline = [state_at(x) for x in (-32, -20, -12, -11, -8, -5, -4.5, -4, -2, 0, 1, math.log10(180), 2, 2.5, 2.999, 3, 3.001, 6, 9, math.log10(1000 * YEAR), math.log10(51000 * YEAR), math.log10(380000 * YEAR), math.log10(1e7 * YEAR), math.log10(2e8 * YEAR), math.log10(6.7e8 * YEAR), math.log10(3e9 * YEAR), math.log10(7.6e9 * YEAR), math.log10(9.2e9 * YEAR), 17.6)]
# The two regimes meet at 1000 s.
below, above = state_at(3 - 1e-9), state_at(3)
assert math.isclose(below["temperature"], above["temperature"], rel_tol=2e-5) and math.isclose(below["scale"], above["scale"], rel_tol=2e-5)
recombination = state_at(math.log10(380000 * YEAR))
today = {"log_seconds": math.log10(AGE_S), "seconds": AGE_S, "temperature": T_CMB, "energy_ev": K * T_CMB / E_CHARGE, "scale": 1.0, "radius_m": HORIZON_M}
# Known landmarks, as orders of magnitude: 1 MeV at about a second, 0.1 MeV at about three minutes,
# the quark transition (about 150-170 MeV) near 1e-5 s, the electroweak scale (about 160 GeV) near 1e-11 s.
assert 0.5 < state_at(0)["energy_ev"] / 1e6 < 1.5
assert 0.05 < state_at(math.log10(180))["energy_ev"] / 1e6 < 0.15
assert 100 < state_at(-5)["energy_ev"] / 1e6 < 250
assert 100 < state_at(-11)["energy_ev"] / 1e9 < 250

fixtures = {
    "about": "Reference values for tests/unit.spec.mjs and tests/math.spec.mjs, written by tests/verify-math.py. Do not edit by hand.",
    "versions": {"python": ".".join(map(str, sys.version_info[:3])), "numpy": np.__version__, "scipy": scipy.__version__, "astropy": astropy.__version__},
    "tolerance": {"closed_form": 1e-12, "integral": 1e-8, "scipy_vs_astropy_max": worst, "scipy_vs_astropy_values": compared},
    "constants": constants,
    "blackbody": blackbody,
    "redshift": redshift,
    "cases": cases,
    "presets": presets,
    "library": library,
    "composition": composition,
    "inverse": inverse,
    "special": special,
    "timeline": timeline,
    "recombination": recombination,
    "today": today,
}


def count(value):
    if isinstance(value, dict):
        return sum(count(v) for v in value.values())
    if isinstance(value, list):
        return sum(count(v) for v in value)
    return 1 if isinstance(value, (int, float)) and not isinstance(value, bool) else 0


def differences(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        for key in sorted(set(a) | set(b)):
            if key not in a or key not in b:
                yield f"{path}/{key}: only in one"
            else:
                yield from differences(a[key], b[key], f"{path}/{key}")
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            yield f"{path}: length {len(a)} != {len(b)}"
        for i, (x, y) in enumerate(zip(a, b)):
            yield from differences(x, y, f"{path}/{i}")
    elif isinstance(a, float) or isinstance(b, float):
        if not math.isclose(a, b, rel_tol=1e-10, abs_tol=1e-300):
            yield f"{path}: {a} != {b}"
    elif a != b:
        yield f"{path}: {a!r} != {b!r}"


if __name__ == "__main__":
    print(f"numpy {np.__version__}, scipy {scipy.__version__}, astropy {astropy.__version__}")
    print(f"{count(fixtures)} numbers; {len(cases)} models; SciPy and Astropy agree to {worst:.1e} over {compared} values")
    print(f"Planck 2018 preset: age {presets['planck2018']['age_gyr']:.6f} Gyr (Astropy Planck18 with massive neutrinos: {library['planck18']['age_gyr']:.6f}); horizon {special['horizon_gly']:.3f} Gly")
    print(f"recombination stop (380,000 yr): z = {1 / recombination['scale'] - 1:.2f}, T = {recombination['temperature']:.2f} K, kT = {recombination['energy_ev']:.4f} eV")
    if "--check" in sys.argv:
        stored = json.loads(FIXTURES.read_text(encoding="utf-8"))
        ignore = ("versions", "tolerance")
        problems = list(differences({k: v for k, v in stored.items() if k not in ignore}, {k: v for k, v in json.loads(json.dumps(fixtures)).items() if k not in ignore}))
        print("fixtures match" if not problems else "\n".join(problems[:20]))
        sys.exit(1 if problems else 0)
    # One top-level key per line keeps the file small and its diffs readable.
    lines = [f"{json.dumps(key)}: {json.dumps(value, separators=(',', ':'))}" for key, value in fixtures.items()]
    FIXTURES.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")
    print(f"wrote {FIXTURES.name}")
