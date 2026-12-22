#!/usr/bin/env python3
"""Checks the engine against SciPy, and writes tests/fixtures.json.

The reference values come from SciPy's DOP853 integrator (relative tolerance 1e-12) and from
closed formulas, written here without looking at the engine's own code paths. The engine is run
with Node for the comparison. Not part of CI: the unit tests compare with the stored fixtures.

Run from anywhere:  python3 sites/physics-playground/tests/verify-math.py [--write]
"""
import json
import math
import pathlib
import subprocess
import sys

import numpy as np
from scipy import constants as sc
from scipy.integrate import solve_ivp

HERE = pathlib.Path(__file__).resolve().parent
OPTIONS = dict(method="DOP853", rtol=1e-12, atol=1e-13)
STEP = 1 / 240
G, RHO = 9.8, 1.2


def fall(mass, cda, height, air=1.0):
    """Time and speed when something dropped from rest has fallen `height` metres."""
    k = 0.5 * RHO * cda * air / mass
    hit = lambda t, s: s[0] - height
    hit.terminal = True
    r = solve_ivp(lambda t, s: [s[1], G - k * s[1] * abs(s[1])], (0, 60), [0, 0], events=hit, **OPTIONS)
    return {"time": float(r.t_events[0][0]), "speed": float(r.y_events[0][0][1])}


def orbit(n, start, years, strength=1.0):
    """The planet after `years`, for a pull 4π²/rⁿ, and the turn per lap in degrees."""
    gm = 4 * math.pi**2 * strength

    def f(t, s):
        r = math.hypot(s[0], s[1])
        a = gm / r ** (n + 1)
        return [s[2], s[3], -a * s[0], -a * s[1]]

    near = lambda t, s: s[0] * s[2] + s[1] * s[3]
    near.direction = 1  # from inwards to outwards: closest to the star
    state = [1, 0, 0, 2 * math.pi * start]
    r = solve_ivp(f, (0, years), state, events=near, **OPTIONS)
    long = solve_ivp(f, (0, 12), state, events=near, **OPTIONS)
    angles = [math.atan2(s[1], s[0]) for s in long.y_events[0] if math.hypot(s[0], s[1]) < 0.97]
    turn = None
    if len(angles) > 1:
        turn = math.degrees((angles[-1] - angles[-2] + math.pi) % (2 * math.pi) - math.pi)
    return {"n": n, "start": start, "years": years, "state": [float(v) for v in r.y[:, -1]], "turn": turn}


def charges(particles, seconds):
    """Particles [q, m, x, y, vx, vy] after `seconds` of playback (two units of time each)."""
    q = np.array([p[0] for p in particles], float)
    m = np.array([p[1] for p in particles], float)
    N = len(particles)

    def f(t, s):
        x, v = s[: 2 * N].reshape(N, 2), s[2 * N :].reshape(N, 2)
        d = x[:, None, :] - x[None, :, :]
        r = np.linalg.norm(d, axis=2) + np.eye(N)
        size = (np.outer(q, q) / r**2 + 1 / r**9) * (1 - np.eye(N))
        a = (size[:, :, None] * d / r[:, :, None]).sum(axis=1) / m[:, None]
        return np.concatenate([v.ravel(), a.ravel()])

    start = np.concatenate([[c for p in particles for c in p[2:4]], [c for p in particles for c in p[4:6]]])
    r = solve_ivp(f, (0, 2 * seconds), start, **OPTIONS)
    return [[float(v) for v in r.y[2 * i : 2 * i + 2, -1]] for i in range(N)]


ENGINE = r"""
import * as sandbox from "../sandbox.js"; import * as orbit from "../orbit.js"; import * as charges from "../charges.js";
import { defaultLaws, setValue } from "../laws.js"; import * as facts from "./facts.mjs";
const run = (m, w, laws, n) => { for (let i = 0; i < n; i += 1) m.step(w, laws); return w; };
const job = JSON.parse(process.argv[1]);
const out = { falls: [], orbits: [], charges: [], facts: {} };
for (const f of job.falls) {
  const w = sandbox.create("empty"); const o = sandbox.add(w, f.kind); o.y = f.height + o.r; w.base = sandbox.totals(w).total;
  let last = 0; const laws = defaultLaws("sandbox"); if (!f.air) laws.air = { on: false, value: 1 };
  while (o.landed === null && w.t < 60) { last = Math.hypot(o.vx, o.vy); sandbox.step(w, laws); }
  out.falls.push({ time: o.landed, speed: last });
}
for (const o of job.orbits) {
  const w = orbit.create("circle"); w.vy = 2 * Math.PI * o.start;
  let laws = defaultLaws("orbit"); if (o.n !== 2) laws = setValue("orbit", laws, "inverse", o.n);
  run(orbit, w, laws, Math.round(o.years / orbit.DT)); const state = [w.x, w.y, w.vx, w.vy];
  while (w.peri.length < 3 && w.t < 12) orbit.step(w, laws);
  out.orbits.push({ state, turn: orbit.precession(w) });
}
for (const c of job.charges) {
  const w = charges.create("empty");
  for (const [q, m, x, y, vx, vy] of c.particles) w.objects.push({ id: w.nextId++, q, m, x, y, vx, vy });
  run(charges, w, defaultLaws("charges"), Math.round(c.seconds * 240));
  out.charges.push(w.objects.map((p) => [p.x, p.y]));
}
const crystal = charges.create("crystal"); out.crystal = crystal.objects.map((p) => [p.q, p.m, p.x, p.y, p.vx, p.vy]);
out.facts = { groundEquator: facts.groundSpeed(0), drift: facts.driftFirstSecond(0), driftStockholm: facts.driftFirstSecond(59.33), orbit: facts.ORBIT_SPEED, rain: facts.impactSpeed(2000), brake: facts.brakingDistance(50 / 3.6, 0.7), bounce: facts.bounceHeight(1, 1.1, 10), allLeft: facts.allLeft(100), protons: facts.protonRatio(), protonForce: facts.protonForce(2e-15), bohr: facts.bohrSpeed(), tunnel: facts.tunnelTime() };
console.log(JSON.stringify(out));
"""


def engine(job):
    done = subprocess.run(["node", "--input-type=module", "-e", ENGINE, json.dumps(job)], cwd=HERE, capture_output=True, text=True, check=True)
    return json.loads(done.stdout)


def main():
    R, day = 6378137.0, 86164.1
    ground = 2 * math.pi * R / day
    ke = 1 / (4 * math.pi * sc.epsilon_0)
    fixtures = {
        "about": "Written by tests/verify-math.py (SciPy DOP853, rtol 1e-12, and closed formulas).",
        "falls": [
            {"kind": "hammer", "height": 6, "air": True, **fall(1.32, 0.01, 6)},
            {"kind": "feather", "height": 6, "air": True, **fall(0.003, 0.02, 6)},
            {"kind": "beach", "height": 5, "air": True, **fall(0.12, 0.059, 5)},
            {"kind": "feather", "height": 6, "air": False, "time": math.sqrt(12 / G), "speed": math.sqrt(12 * G)},
        ],
        "orbits": [orbit(2, 0.8, 1), orbit(2, 1.0, 1), orbit(2, 1.2, 2), orbit(2.2, 0.8, 1), orbit(1.8, 0.8, 1), orbit(1.5, 0.8, 1), orbit(1.0, 0.8, 1), orbit(2.5, 0.8, 0.5)],
        "charges": [],
        "facts": {
            "groundEquator": ground,
            "drift": 0.5 * ground**2 / R,
            "driftStockholm": 0.5 * (ground * math.cos(math.radians(59.33))) ** 2 / R,
            "orbit": 2 * math.pi * sc.au / (365.256 * 86400),
            "rain": math.sqrt(2 * sc.g * 2000),
            "brake": (50 / 3.6) ** 2 / (2 * 0.7 * sc.g),
            "bounce": 1.1**10,
            "allLeft": 2.0**-100,
            "protons": ke * sc.e**2 / (sc.G * sc.m_p**2),
            "protonForce": ke * sc.e**2 / (2e-15) ** 2,
            "bohr": sc.alpha * sc.c,
            "tunnel": math.pi * math.sqrt(R / sc.g),
        },
    }
    crystal = engine({"falls": [], "orbits": [], "charges": []})["crystal"]
    m, r = 12, 2
    v = math.sqrt((1 / r**2 - 1 / r**9) * r * m / (m + 1))
    atom = [[1, m, 12, 7.5, 0, -v / (m + 1)], [-1, 1, 14, 7.5, 0, v * m / (m + 1)]]
    for name, particles, seconds in [("atom", atom, 4), ("crystal", crystal, 1), ("pair", [[1, 1, 11, 7.5, 0, 0.3], [-1, 1, 13, 7.5, 0, -0.3]], 3)]:
        fixtures["charges"].append({"name": name, "seconds": seconds, "particles": particles, "end": charges(particles, seconds)})

    mine = engine({k: fixtures[k] for k in ("falls", "orbits", "charges")})
    bad = 0

    def check(name, error, limit, unit=""):
        nonlocal bad
        ok = error <= limit
        bad += not ok
        print(f"{'ok  ' if ok else 'FAIL'} {name:44s} error {error:.2e}{unit} (limit {limit:g})")

    for a, b in zip(fixtures["falls"], mine["falls"]):
        label = f"fall {a['kind']} {a['height']} m{'' if a['air'] else ' no air'}"
        check(f"{label}: time", abs(a["time"] - b["time"]), 1.01 * STEP, " s")
        check(f"{label}: speed", abs(a["speed"] - b["speed"]) / a["speed"], 0.006)
    for a, b in zip(fixtures["orbits"], mine["orbits"]):
        label = f"orbit n={a['n']} start {a['start']} after {a['years']} yr"
        check(f"{label}: place", math.dist(a["state"][:2], b["state"][:2]), 2e-3, " AU")
        if a["turn"] is not None and a["start"] < 1:
            # With n = 2.5 the planet passes the star at 0.27 AU, fast for the fixed step.
            check(f"{label}: turn", abs((a["turn"] - b["turn"] + 180) % 360 - 180), 0.05 if a["n"] < 2.5 else 0.2, "°")
    for a, b in zip(fixtures["charges"], mine["charges"]):
        check(f"charges {a['name']} after {a['seconds']} s", max(math.dist(p, q) for p, q in zip(a["end"], b)), 2e-3)
    for key, value in fixtures["facts"].items():
        check(f"fact {key}", abs(value - mine["facts"][key]) / abs(value), 1e-6)

    if "--write" in sys.argv:
        (HERE / "fixtures.json").write_text(json.dumps(fixtures, indent=1) + "\n")
        print("fixtures written")
    print("all checks passed" if not bad else f"{bad} checks FAILED")
    return bool(bad)


if __name__ == "__main__":
    sys.exit(main())
