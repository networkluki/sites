#!/usr/bin/env python3
"""Independent reference values for the maths on the page.

The page's own JavaScript (stats.js, normal.js, regression.js, kmeans.js, metrics.js, rng.js) is
never used to produce an expected value here. This script asks Node only for the *inputs* (the
preset and seeded data sets, tests/export-inputs.mjs), adds random data sets of its own, and
computes every quantity with NumPy, SciPy, pandas, scikit-learn and Matplotlib. The results are
stored in tests/fixtures.json, which the unit tests (tests/unit.spec.mjs) compare the JavaScript
against.

Not run in CI (it needs the scientific Python stack). Run it in a virtual environment:

    python3 -m venv /tmp/lds-venv
    /tmp/lds-venv/bin/pip install numpy scipy pandas scikit-learn matplotlib
    /tmp/lds-venv/bin/python sites/learn-data-science/tests/verify-math.py           # compare
    /tmp/lds-venv/bin/python sites/learn-data-science/tests/verify-math.py --write   # rewrite

Without --write it recomputes everything and fails if the stored fixtures differ.
"""
from __future__ import annotations

import json
import math
import statistics
import subprocess
import sys
from pathlib import Path

import matplotlib
import matplotlib.cbook
import numpy as np
import pandas as pd
import scipy
import scipy.special
import scipy.stats
import sklearn
from sklearn.cluster import KMeans
from sklearn.linear_model import LinearRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, mean_squared_error, precision_score, r2_score, recall_score

HERE = Path(__file__).resolve().parent
FIXTURES = HERE / "fixtures.json"


def js_inputs() -> dict:
    out = subprocess.run(["node", str(HERE / "export-inputs.mjs")], check=True, capture_output=True, text=True, timeout=60)
    return json.loads(out.stdout)


def clean(value):
    """NumPy scalars and arrays to plain JSON values; NaN becomes None."""
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, np.ndarray)):
        return [clean(v) for v in value]
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        return None if math.isnan(float(value)) else float(value)
    return value


# --- Descriptive statistics --------------------------------------------------------------------------


def stats_case(name: str, values: list[float]) -> dict:
    x = np.asarray(values, dtype=float)
    series = pd.Series(x)
    n = len(x)
    q1, q2, q3 = np.quantile(x, [0.25, 0.5, 0.75], method="linear")
    # pandas must agree with NumPy on the quartile definition the page uses.
    assert np.allclose(series.quantile([0.25, 0.5, 0.75]).to_numpy(), [q1, q2, q3], rtol=0, atol=1e-12)
    box = matplotlib.cbook.boxplot_stats(x, whis=1.5)[0]
    expect = {
        "n": n,
        "mean": np.mean(x),
        "median": np.median(x),
        "modes": sorted(statistics.multimode(values)),
        "modeCount": int(series.value_counts().max()),
        "min": np.min(x),
        "max": np.max(x),
        "range": np.ptp(x),
        "q1": q1,
        "q3": q3,
        "iqr": scipy.stats.iqr(x),
        "variancePopulation": np.var(x, ddof=0),
        "sdPopulation": np.std(x, ddof=0),
        "varianceSample": np.var(x, ddof=1) if n >= 2 else None,
        "sdSample": series.std(ddof=1) if n >= 2 else None,
        "whiskerLow": box["whislo"],
        "whiskerHigh": box["whishi"],
        "outliers": sorted(float(v) for v in box["fliers"]),
        "quantiles": {str(p): np.quantile(x, p, method="linear") for p in (0, 0.1, 0.33, 0.9, 1)},
        "histograms": {},
    }
    for bins in (1, 5, 10):
        counts, edges = np.histogram(x, bins=bins)
        expect["histograms"][str(bins)] = {"counts": counts, "edges": edges}
    return {"name": name, "values": [float(v) for v in values], "expect": clean(expect)}


def random_stats_sets(rng: np.random.Generator) -> list[tuple[str, list[float]]]:
    sets = [
        ("random-single", [3.5]),
        ("random-pair", [2.0, -7.25]),
        ("random-identical", [4.0] * 7),
        ("random-integers-with-ties", rng.integers(0, 10, size=31).tolist()),
        ("random-normal", np.round(rng.normal(50, 12, size=40), 3).tolist()),
        ("random-skewed", np.round(rng.exponential(3, size=57), 4).tolist()),
        ("random-negative", np.round(rng.uniform(-1000, 1000, size=12), 2).tolist()),
        ("random-large", np.round(rng.normal(0, 1e5, size=200), 1).tolist()),
        ("random-even", np.round(rng.uniform(0, 1, size=8), 6).tolist()),
        ("random-two-modes", [1, 1, 2, 3, 3, 4]),
    ]
    return [(name, [float(v) for v in values]) for name, values in sets]


# --- Normal distribution ---------------------------------------------------------------------------


def normal_cases() -> dict:
    xs = [-8, -6, -5, -3.5, -2, -1, -0.5, -1e-3, 0, 1e-9, 0.1, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 5.9, 6, 7, 10]
    erf = [{"x": x, "erf": scipy.special.erf(x)} for x in xs]
    dist = []
    for mu, sigma in ((0, 1), (100, 15), (-2.5, 0.3), (170, 7)):
        for z in (-4, -3, -2, -1, -0.25, 0, 0.6, 1, 1.96, 2, 3, 4.5):
            x = mu + z * sigma
            dist.append({"x": x, "mu": mu, "sigma": sigma, "pdf": scipy.stats.norm.pdf(x, mu, sigma), "cdf": scipy.stats.norm.cdf(x, mu, sigma)})
    within = [{"k": k, "share": scipy.stats.norm.cdf(k) - scipy.stats.norm.cdf(-k)} for k in (0, 0.5, 1, 2, 3, 4)]
    return clean({"erf": erf, "dist": dist, "within": within})


# --- Correlation and regression --------------------------------------------------------------------


def regression_case(name: str, points: list[list[float]]) -> dict:
    x = np.asarray([p[0] for p in points], dtype=float)
    y = np.asarray([p[1] for p in points], dtype=float)
    fit = scipy.stats.linregress(x, y)
    model = LinearRegression().fit(x.reshape(-1, 1), y)
    predicted = model.predict(x.reshape(-1, 1))
    # Two independent routes to the same line must agree before the value is stored.
    assert math.isclose(fit.slope, model.coef_[0], rel_tol=1e-9, abs_tol=1e-12)
    assert math.isclose(fit.intercept, model.intercept_, rel_tol=1e-9, abs_tol=1e-9)
    expect = {
        "n": len(x),
        "meanX": np.mean(x),
        "meanY": np.mean(y),
        "varianceX": np.var(x, ddof=1),
        "varianceY": np.var(y, ddof=1),
        "r": np.corrcoef(x, y)[0, 1],
        "rScipy": scipy.stats.pearsonr(x, y).statistic,
        "slope": fit.slope,
        "intercept": fit.intercept,
        "r2": r2_score(y, predicted),
        "residuals": y - predicted,
    }
    return {"name": name, "points": points, "expect": clean(expect)}


def random_regression_sets(rng: np.random.Generator) -> list[tuple[str, list[list[float]]]]:
    sets = []
    for i, (n, slope, noise) in enumerate(((2, 1.0, 0.5), (5, -2.0, 1.0), (25, 0.3, 4.0), (60, 0.0, 1.0), (40, 12.5, 0.01))):
        x = np.round(rng.uniform(-10, 30, size=n), 3)
        y = np.round(1.5 + slope * x + rng.normal(0, noise, size=n), 3)
        sets.append((f"random-{i + 1}", [[float(a), float(b)] for a, b in zip(x, y)]))
    return sets


def overfit_case(case: dict) -> dict:
    train = np.asarray(case["train"], dtype=float)
    test = np.asarray(case["test"], dtype=float)
    grid = np.linspace(0, 1, 21)
    degrees = []
    for degree in range(0, 10):
        # Polynomial.fit maps x to [-1, 1] and solves the least-squares problem by SVD.
        poly = np.polynomial.Polynomial.fit(train[:, 0], train[:, 1], degree)
        degrees.append(
            {
                "degree": degree,
                "trainMse": mean_squared_error(train[:, 1], poly(train[:, 0])),
                "testMse": mean_squared_error(test[:, 1], poly(test[:, 0])),
                "grid": poly(grid),
            }
        )
    return clean({"seed": case["seed"], "train": case["train"], "test": case["test"], "gridX": grid, "degrees": degrees})


# --- k-means ------------------------------------------------------------------------------------------


def kmeans_cases(cluster: dict) -> dict:
    points = np.asarray(cluster["points"], dtype=float)
    cases = []
    for start in cluster["starts"]:
        init = np.asarray(start["centroids"], dtype=float)
        km = KMeans(n_clusters=start["k"], init=init, n_init=1, algorithm="lloyd", tol=0, max_iter=300).fit(points)
        # scikit-learn moves a centroid that loses all its points; the page keeps it in place. The
        # two only agree when no cluster is empty, so such a case would not be a fair comparison.
        assert len(set(km.labels_.tolist())) == start["k"], "empty cluster: choose another start"
        cases.append({"k": start["k"], "seed": start["seed"], "start": start["centroids"], "centroids": km.cluster_centers_, "labels": km.labels_, "inertia": km.inertia_})
    return clean({"seed": cluster["seed"], "points": cluster["points"], "cases": cases})


# --- Classification metrics -------------------------------------------------------------------------


def metric_cases(classified: dict) -> dict:
    scores = np.asarray(classified["scores"])
    labels = np.asarray(classified["labels"])
    cases = []
    for threshold in list(range(0, 101, 5)) + [38, 39, 86, 87, 101]:
        predicted = (scores >= threshold).astype(int)
        tn, fp, fn, tp = confusion_matrix(labels, predicted, labels=[0, 1]).ravel()
        cases.append(
            {
                "threshold": threshold,
                "tp": tp,
                "fp": fp,
                "tn": tn,
                "fn": fn,
                "accuracy": accuracy_score(labels, predicted),
                "precision": precision_score(labels, predicted, zero_division=np.nan),
                "recall": recall_score(labels, predicted, zero_division=np.nan),
                "f1": f1_score(labels, predicted, zero_division=np.nan) if tp + fp + fn > 0 else None,
            }
        )
    return clean({"scores": classified["scores"], "labels": classified["labels"], "cases": cases})


# --- Seeded generator ---------------------------------------------------------------------------------


def mulberry32(seed: int):
    """An independent Python version of the generator in rng.js (32-bit integer arithmetic)."""
    mask = 0xFFFFFFFF
    state = seed & mask

    def imul(a: int, b: int) -> int:
        return (a * b) & mask

    def nxt() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & mask
        t = state
        t = imul(t ^ (t >> 15), t | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & mask
        return ((t ^ (t >> 14)) & mask) / 4294967296

    return nxt


def rng_cases(inputs: dict) -> dict:
    streams = []
    for item in inputs["rng"]:
        nxt = mulberry32(item["seed"])
        streams.append({"seed": item["seed"], "first": [nxt() for _ in range(10)]})
    clt = []
    for case in inputs["clt"]:
        nxt = mulberry32(case["seed"])
        means = [sum(-math.log(1 - nxt()) for _ in range(case["size"])) / case["size"] for _ in range(case["count"])]
        arr = np.asarray(means)
        clt.append({"seed": case["seed"], "size": case["size"], "count": case["count"], "first": means[:5], "mean": arr.mean(), "sdSample": arr.std(ddof=1), "min": arr.min(), "max": arr.max()})
    return clean({"streams": streams, "clt": clt})


# --- Main ---------------------------------------------------------------------------------------------


def build() -> dict:
    inputs = js_inputs()
    rng = np.random.default_rng(20261218)
    stats = [stats_case(name, list(values)) for name, values in inputs["statsPresets"].items()]
    stats += [stats_case(name, values) for name, values in random_stats_sets(rng)]
    regression = [regression_case(name, points) for name, points in inputs["regressionPresets"].items()]
    regression += [regression_case(name, points) for name, points in random_regression_sets(rng)]
    return {
        "note": "Reference values computed by tests/verify-math.py with the libraries below. Do not edit by hand.",
        "versions": {
            "python": ".".join(str(v) for v in sys.version_info[:3]),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "pandas": pd.__version__,
            "scikit-learn": sklearn.__version__,
            "matplotlib": matplotlib.__version__,
        },
        "stats": stats,
        "normal": normal_cases(),
        "regression": regression,
        "overfit": [overfit_case(case) for case in inputs["overfit"]],
        "kmeans": kmeans_cases(inputs["cluster"]),
        "metrics": metric_cases(inputs["classified"]),
        "rng": rng_cases(inputs),
    }


def count_numbers(value) -> int:
    if isinstance(value, dict):
        return sum(count_numbers(v) for v in value.values())
    if isinstance(value, list):
        return sum(count_numbers(v) for v in value)
    return 1 if isinstance(value, (int, float)) and not isinstance(value, bool) else 0


def differences(a, b, path="") -> list[str]:
    if isinstance(a, dict) and isinstance(b, dict):
        out = []
        for key in sorted(set(a) | set(b)):
            if key not in a or key not in b:
                out.append(f"{path}/{key}: only in one")
            else:
                out += differences(a[key], b[key], f"{path}/{key}")
        return out
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return [f"{path}: length {len(a)} != {len(b)}"]
        return [d for i, (x, y) in enumerate(zip(a, b)) for d in differences(x, y, f"{path}[{i}]")]
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        # Recomputing on another machine may differ in the last bits (BLAS, libm).
        return [] if math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9) else [f"{path}: {a!r} != {b!r}"]
    return [] if a == b else [f"{path}: {a!r} != {b!r}"]


def main() -> int:
    data = build()
    expected_numbers = sum(count_numbers(case["expect"]) for case in data["stats"] + data["regression"])
    expected_numbers += count_numbers(data["normal"]) + count_numbers(data["metrics"]["cases"]) + count_numbers(data["rng"])
    expected_numbers += sum(count_numbers(case["degrees"]) for case in data["overfit"]) + count_numbers(data["kmeans"]["cases"])
    print("versions:", ", ".join(f"{k} {v}" for k, v in data["versions"].items()))
    print(f"reference numbers: about {expected_numbers}")
    # Anscombe's quartet: the published summary (Anscombe 1973) to the precision it is quoted at.
    for case in data["regression"]:
        if case["name"].startswith("anscombe"):
            e = case["expect"]
            assert e["n"] == 11 and round(e["meanX"], 6) == 9 and round(e["varianceX"], 6) == 11, case["name"]
            assert round(e["meanY"], 2) == 7.50 and abs(e["varianceY"] - 4.125) < 0.003, case["name"]
            assert abs(e["r"] - 0.8164) < 0.0003 and round(e["slope"], 3) == 0.500 and round(e["intercept"], 2) == 3.00, case["name"]
            assert round(e["r2"], 2) == 0.67, case["name"]
    print("Anscombe's quartet matches the published summary (mean x 9, variance x 11, mean y 7.50, variance y 4.125 ± 0.003, r 0.816 (0.817 for the fourth set), y = 3.00 + 0.500x, R² 0.67)")
    text = json.dumps(data, indent=1, ensure_ascii=False) + "\n"
    if "--write" in sys.argv:
        FIXTURES.write_text(text, encoding="utf-8")
        print(f"wrote {FIXTURES.name}")
        return 0
    if not FIXTURES.exists():
        print("fixtures.json is missing; run with --write")
        return 1
    stored = json.loads(FIXTURES.read_text(encoding="utf-8"))
    stored.pop("versions", None)
    fresh = json.loads(text)
    fresh.pop("versions", None)
    diffs = differences(stored, fresh)
    for d in diffs[:20]:
        print("DIFF", d)
    print("fixtures.json is up to date" if not diffs else f"{len(diffs)} difference(s): fixtures.json is stale")
    return 1 if diffs else 0


if __name__ == "__main__":
    sys.exit(main())
