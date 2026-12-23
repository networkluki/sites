#!/usr/bin/env python3
"""Checks the model against independent solutions, and writes tests/fixtures.json.

The reference values are made here without looking at the page's own code paths:
  * the equations with SciPy's DOP853 integrator (relative tolerance 1e-12);
  * the final size with Lambert's W function, the growth rate as an eigenvalue;
  * the spread of outcomes of the crowd with the exact final-size distribution of a stochastic
    epidemic (a dynamic program over all states of the jump chain);
  * the course over time of the crowd with a Gillespie simulation written in Python;
  * the test calculator by counting people.
The page's code is run with Node for the comparison. Needs numpy and scipy; not part of CI, where
the unit tests compare with the stored fixtures.

Run from anywhere:  python3 sites/epidemic-sim/tests/verify-model.py [--write]
"""
import json
import math
import pathlib
import subprocess
import sys

import numpy as np
from scipy.integrate import solve_ivp
from scipy.special import lambertw

HERE = pathlib.Path(__file__).resolve().parent
DAYS = [5, 20, 40, 80, 160]


def one_town(n, i0, beta, incubation, infectious, fatality, immune=0.0):
    """S, E, I, R, D at DAYS. Contacts are shared among the living."""
    def f(t, y):
        s, e, i, r, d = y
        new = beta * s * i / (n - d)
        return [-new, new - e / incubation, e / incubation - i / infectious, (1 - fatality) * i / infectious, fatality * i / infectious]
    start = [(n - i0) * (1 - immune), 0, i0, 0, 0]
    return solve_ivp(f, (0, DAYS[-1]), start, method="DOP853", rtol=1e-12, atol=1e-12, t_eval=DAYS).y.T.tolist()


def two_towns(n, i0, beta, incubation, infectious, travel):
    """S, E, I, R in town A and then B; a share `travel` of each town spends the day in the other."""
    m = np.array([[1 - travel, travel], [travel, 1 - travel]])  # m[home, place]
    size = np.array([n / 2, n / 2])

    def f(t, y):
        s, e, i, r = y.reshape(4, 2)
        there = m.T @ size
        prevalence = (m.T @ i) / there
        new = beta * s * (m @ prevalence)
        return np.concatenate([-new, new - e / incubation, e / incubation - i / infectious, i / infectious])
    start = np.array([n / 2 - i0, n / 2, 0, 0, i0, 0, 0, 0], float)
    y = solve_ivp(f, (0, DAYS[-1]), start, method="DOP853", rtol=1e-12, atol=1e-12, t_eval=DAYS).y
    return [[y[k, j] for k in (0, 2, 4, 6, 1, 3, 5, 7)] for j in range(len(DAYS))]


def final_size(r0, s0, i0):
    left = -lambertw(-r0 * s0 * math.exp(-r0 * (s0 + i0)), 0).real / r0
    return s0 + i0 - left


def growth(r, incubation, infectious):
    a, g = 1 / incubation, 1 / infectious
    return max(np.linalg.eigvals(np.array([[-a, r * g], [a, -g]])).real)


def exact_sizes(n, i0, r0, immune=0):
    """P(total infected = k), k = 0…n: exact, for exponential infectious periods and even mixing."""
    s_max = n - i0 - immune
    p = np.zeros((s_max + 1, n + 2))
    p[s_max, i0] = 1
    out = np.zeros(n + 1)
    for s in range(s_max, -1, -1):
        infect = r0 * s / (n - 1)
        up = infect / (infect + 1)
        for i in range(n + 1, 0, -1):
            if p[s, i] == 0:
                continue
            if s:
                p[s - 1, min(i + 1, n + 1)] += p[s, i] * up
            p[s, i - 1] += p[s, i] * (1 - up)
        out[n - immune - s] += p[s, 0]
    return out


def gillespie(n, i0, beta, incubation, infectious, runs, seed, grid):
    rng = np.random.default_rng(seed)
    all_ill = np.zeros((runs, len(grid)))
    for k in range(runs):
        s, e, i, t, g = n - i0, 0, i0, 0.0, 0
        while e + i > 0 and g < len(grid):
            a, b, c = beta * s * i / (n - 1), e / incubation, i / infectious
            total = a + b + c
            t += rng.exponential(1 / total)
            while g < len(grid) and grid[g] < t:
                all_ill[k, g] = i
                g += 1
            u = rng.random() * total
            if u < a:
                s, e = s - 1, e + 1
            elif u < a + b:
                e, i = e - 1, i + 1
            else:
                i -= 1
    return all_ill.mean(0), all_ill.std(0) / math.sqrt(runs)


def bayes(prevalence, sensitivity, specificity, n=1_000_000):
    ill = round(n * prevalence)
    tp = ill * sensitivity
    fp = (n - ill) * (1 - specificity)
    return {"ppv": tp / (tp + fp), "npv": (n - ill) * specificity / ((n - ill) * specificity + ill * (1 - sensitivity))}


def build():
    ode = []
    for args in [(300, 3, 0.5, 3, 6, 0.0, 0.0), (300, 3, 0.5, 3, 6, 0.1, 0.0), (600, 10, 1.5, 6, 8, 0.01, 0.0), (200, 1, 0.32, 2, 5, 0.0, 0.0), (400, 5, 0.5, 14, 1, 0.0, 0.0), (300, 3, 0.5, 3, 6, 0.01, 0.45)]:
        ode.append({"args": args, "y": one_town(*args)})
    two = [{"args": a, "y": two_towns(*a)} for a in [(300, 3, 0.5, 3, 6, 0.02), (600, 10, 0.4, 5, 10, 0.2), (300, 3, 0.5, 3, 6, 0.0)]]
    sizes = [[r, s0, i0, final_size(r, s0, i0)] for r, s0, i0 in [(1.5, 1, 0), (2, 1, 0), (3, 1, 0), (12, 1, 0), (3, 0.55, 0), (3, 0.99, 0.01), (0.8, 0.99, 0.01), (1, 0.95, 0.05), (1.6, 0.6, 0.02)]]
    rates = [[r, a, b, growth(r, a, b)] for r, a, b in [(3, 3, 6), (1.6, 2, 5), (12, 6, 8), (1, 3, 6), (0.5, 3, 6), (2, 14, 1)]]
    chain = []
    for n, i0, r0 in [(200, 1, 2.0), (200, 3, 1.2), (200, 3, 0.8), (300, 3, 3.0)]:
        pmf = exact_sizes(n, i0, r0)
        k = np.arange(n + 1)
        chain.append({"n": n, "i0": i0, "r0": r0, "mean": float(pmf @ k), "sd": float(math.sqrt(pmf @ k**2 - (pmf @ k) ** 2)), "small": float(pmf[: n // 10 + 1].sum()), "cdf": [round(float(c), 6) for c in np.cumsum(pmf)]})
    grid = [10, 20, 30, 40, 60]
    mean, se = gillespie(300, 10, 0.5, 3, 6, 1500, 5, grid)
    tests = [[p, a, b, bayes(p, a, b)] for p, a, b in [(0.01, 0.95, 0.95), (0.2, 0.95, 0.95), (0.001, 0.8, 0.99), (0.5, 0.7, 0.98)]]
    return {"days": DAYS, "ode": ode, "two": two, "sizes": sizes, "rates": rates, "chain": chain, "course": {"n": 300, "i0": 10, "days": grid, "mean": mean.tolist(), "se": se.tolist()}, "tests": tests}


NODE = """
import { defaults } from "./settings.js"; import { runOnce } from "./world.js";
const out = [];
for (const [n, i0, r0] of [[200,1,2],[200,3,1.2],[200,3,0.8],[300,3,3]]) {
  // R0 = 10 contacts × risk × 10 days; the risk may be any number here.
  const s = { ...defaults(), setup: "mixed", people: n, first: i0, chance: r0, contacts: 10, infectious: 10, incubation: 2, deaths: false, seed: 77 };
  out.push(Array.from({ length: 3000 }, (_, i) => runOnce(s, i).total));
}
console.log(JSON.stringify(out));
"""

if __name__ == "__main__":
    fixtures = build()
    runs = json.loads(subprocess.run(["node", "--input-type=module", "-e", NODE], cwd=HERE.parent, capture_output=True, text=True, check=True).stdout)
    ok = True
    for ref, mine in zip(fixtures["chain"], runs):
        cdf = np.array(ref["cdf"])
        mine = np.array(mine)
        own = np.array([(mine <= k).mean() for k in range(ref["n"] + 1)])
        gap = np.abs(own - cdf).max()
        limit = 1.63 / math.sqrt(len(mine))  # Kolmogorov–Smirnov, 1 % level
        ok &= gap < limit
        print(f"N={ref['n']} I0={ref['i0']} R0={ref['r0']}: mean {mine.mean():.1f} (exact {ref['mean']:.1f}), small {np.mean(mine <= ref['n'] // 10):.3f} (exact {ref['small']:.3f}), largest gap {gap:.4f} (limit {limit:.4f}) {'ok' if gap < limit else 'DIFFERS'}")
    if "--write" in sys.argv:
        (HERE / "fixtures.json").write_text(json.dumps(fixtures, indent=1) + "\n")
        print("wrote fixtures.json")
    sys.exit(0 if ok else 1)
