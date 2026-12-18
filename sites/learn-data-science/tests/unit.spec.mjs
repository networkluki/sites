// Unit tests of the pure modules, run in Node without a browser. Every maths function is compared
// with tests/fixtures.json: reference values computed independently with NumPy, SciPy, pandas,
// scikit-learn and Matplotlib by tests/verify-math.py (never with this page's own code).
//
// Tolerances: values with a closed form (means, variances, quartiles, the regression line, r, R²,
// k-means centroids, classification metrics, the generator's output) must agree to 1e-9 (relative,
// or absolute near zero). Two things are documented exceptions:
// - erf / normal pdf / cdf: absolute 1e-12 (the function values are below 1).
// - polynomial fits: relative 1e-6. The reference solves the least-squares problem by SVD and the
//   page by Householder QR; for degree 9 on 12 points the problem is ill-conditioned enough that
//   the two agree to about 9 digits, not 12.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CONTENT_EN } from "../content-en.js";
import { CONTENT_SV } from "../content-sv.js";
import { ANSCOMBE, CLASSIFIED, KMEANS_DATA_SEED, OVERFIT_DEFAULT_SEED, OVERFIT_MAX_DEGREE, REGRESSION_PRESETS, STATS_PRESETS, makeClusterData, makeOverfitData } from "../datasets.js";
import { parseCoordinate } from "../demo-regression.js";
import { overfitErrors } from "../demo-overfit.js";
import { EXAMPLES, VERIFIED } from "../examples.js";
import { GLOSSARY, normalise, searchGlossary } from "../glossary.js";
import { UI, formatNumber, pickUiLang } from "../i18n.js";
import { MAX_ITERATIONS, assign, inertia, initCentroids, run, update } from "../kmeans.js";
import { confusion, metrics } from "../metrics.js";
import { LINKS, LINK_HOSTS, MODULES, MODULE_IDS, QUESTIONS, ROADMAP_IDS, VIEW_IDS } from "../modules.js";
import { erf, normalCdf, normalPdf, withinSd } from "../normal.js";
import { linearFit, meanSquaredError, pearson, polyFit } from "../regression.js";
import { makeRng, mulberry32, sampleMeans } from "../rng.js";
import { boxStats, describe, histogram, mean, median, modes, parseNumberList, quantile, quartiles, range, standardDeviation, variance } from "../stats.js";
import { KEYS, emptyProgress, parseProgress, serialiseProgress, summarise, summariseModule, toggle } from "../storage.js";
import { KINDS, MAX_TOKENIZE, tokenize } from "../tokenizer.js";
import { MAX_HASH, PARAMS, defaultState, formatHash, parseHash } from "../urlstate.js";
import { inputs } from "./export-inputs.mjs";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const readSite = (name) => readFileSync(new URL(name, SITE), "utf8");
const FIX = JSON.parse(readSite("tests/fixtures.json"));

/** a and b agree to `tol`, relative to their size (absolute near zero). */
function close(actual, expected, label, tol = 1e-9) {
  expect(typeof actual, label).toBe("number");
  expect(Number.isFinite(actual), `${label}: ${actual}`).toBe(true);
  const allowed = tol * Math.max(1, Math.abs(expected));
  expect(Math.abs(actual - expected), `${label}: got ${actual}, reference ${expected}`).toBeLessThanOrEqual(allowed);
}

/** The DataError code a call throws ("" if it does not throw). Modules loaded with and without a version token are different instances, so the code is compared, not the class. */
function code(fn) {
  try {
    fn();
  } catch (e) {
    return e?.name === "DataError" ? e.code : `other: ${e}`;
  }
  return "";
}

let compared = 0;
const count = (n = 1) => {
  compared += n;
};

// --- Fixtures -------------------------------------------------------------------------------------

test.describe("fixtures", () => {
  test("were computed for exactly the data the page uses today", () => {
    const now = JSON.parse(JSON.stringify(inputs()));
    for (const [name, values] of Object.entries(now.statsPresets)) expect(FIX.stats.find((c) => c.name === name).values, name).toEqual(values);
    for (const [name, points] of Object.entries(now.regressionPresets)) expect(FIX.regression.find((c) => c.name === name).points, name).toEqual(points);
    expect(FIX.overfit.map((c) => ({ seed: c.seed, train: c.train, test: c.test }))).toEqual(now.overfit);
    expect(FIX.overfit[0].seed).toBe(OVERFIT_DEFAULT_SEED);
    expect({ scores: FIX.metrics.scores, labels: FIX.metrics.labels }).toEqual(now.classified);
    expect(FIX.kmeans.points).toEqual(now.cluster.points);
    expect(FIX.kmeans.cases.map((c) => ({ k: c.k, seed: c.seed, centroids: c.start }))).toEqual(now.cluster.starts);
    expect(FIX.kmeans.seed).toBe(KMEANS_DATA_SEED);
  });

  test("name the libraries and versions that produced them", () => {
    for (const lib of ["python", "numpy", "scipy", "pandas", "scikit-learn", "matplotlib"]) expect(FIX.versions[lib], lib).toMatch(/^\d+\.\d+/);
    expect(FIX.stats.length).toBeGreaterThanOrEqual(14);
    expect(FIX.regression.length).toBeGreaterThanOrEqual(11);
  });
});

// --- Descriptive statistics -----------------------------------------------------------------------

test.describe("descriptive statistics", () => {
  for (const c of FIX.stats) {
    test(`${c.name} (n = ${c.values.length}) matches NumPy, SciPy, pandas and Matplotlib`, () => {
      const e = c.expect;
      const d = describe(c.values);
      expect(d.n).toBe(e.n);
      close(mean(c.values), e.mean, "mean");
      close(median(c.values), e.median, "median");
      expect(modes(c.values).values).toEqual(e.modes);
      expect(modes(c.values).count).toBe(e.modeCount);
      close(d.min, e.min, "min");
      close(d.max, e.max, "max");
      close(range(c.values), e.range, "range");
      close(d.q1, e.q1, "q1");
      close(d.q3, e.q3, "q3");
      close(d.iqr, e.iqr, "iqr");
      close(quartiles(c.values).q2, e.median, "q2");
      close(variance(c.values, false), e.variancePopulation, "population variance");
      close(standardDeviation(c.values, false), e.sdPopulation, "population sd");
      close(d.variancePopulation, e.variancePopulation, "describe population variance");
      count(13);
      if (e.n >= 2) {
        close(variance(c.values, true), e.varianceSample, "sample variance");
        close(standardDeviation(c.values, true), e.sdSample, "sample sd");
        close(d.sdSample, e.sdSample, "describe sample sd");
        count(3);
      } else {
        expect(d.varianceSample).toBeNull();
        expect(d.sdSample).toBeNull();
        expect(code(() => variance(c.values, true))).toBe("too-few");
      }
      const box = boxStats(c.values);
      close(box.whiskerLow, e.whiskerLow, "lower whisker");
      close(box.whiskerHigh, e.whiskerHigh, "upper whisker");
      expect(box.outliers).toEqual(e.outliers);
      count(2 + e.outliers.length);
      for (const [p, value] of Object.entries(e.quantiles)) {
        close(quantile(c.values, Number(p)), value, `quantile ${p}`);
        count();
      }
      for (const [bins, h] of Object.entries(e.histograms)) {
        const got = histogram(c.values, Number(bins));
        expect(got.counts, `histogram ${bins}`).toEqual(h.counts);
        got.edges.forEach((edge, i) => close(edge, h.edges[i], `edge ${i} of ${bins}`));
        expect(got.counts.reduce((a, b) => a + b, 0)).toBe(e.n);
        count(h.counts.length + h.edges.length);
      }
    });
  }

  test("the worked example on the page is right: 2, 4, 4, 5, 10", () => {
    const d = describe([2, 4, 4, 5, 10]);
    expect([d.mean, d.median, d.range, d.q1, d.q3, d.iqr]).toEqual([5, 4, 8, 4, 5, 1]);
    expect(d.modes).toEqual({ values: [4], count: 2 });
    close(d.variancePopulation, 7.2, "population variance");
    close(d.varianceSample, 9, "sample variance");
    close(d.sdSample, 3, "sample sd");
    close(d.sdPopulation, Math.sqrt(7.2), "population sd");
  });

  test("an outlier moves the mean but not the median", () => {
    const base = [...STATS_PRESETS.salaries];
    const moved = base.map((v) => (v === 120 ? 200 : v));
    expect(median(moved)).toBe(median(base));
    expect(mean(moved)).toBeGreaterThan(mean(base) + 8);
  });

  test("invalid input fails closed with a code, never NaN", () => {
    for (const fn of [mean, median, modes, range, describe, boxStats, quartiles, (v) => variance(v), (v) => histogram(v, 5)]) {
      expect(code(() => fn([]))).toBe("empty");
      expect(code(() => fn([1, NaN]))).toBe("not-finite");
      expect(code(() => fn([1, Infinity]))).toBe("not-finite");
      expect(code(() => fn([1, "2"]))).toBe("not-finite");
      expect(code(() => fn("12"))).toBe("not-a-list");
      expect(code(() => fn(null))).toBe("not-a-list");
    }
    expect(code(() => variance([5], true))).toBe("too-few");
    expect(variance([5], false)).toBe(0);
    expect(code(() => quantile([1, 2], 1.5))).toBe("bad-quantile");
    expect(code(() => quantile([1, 2], NaN))).toBe("bad-quantile");
    expect(code(() => histogram([1, 2], 0))).toBe("bad-bins");
    expect(code(() => histogram([1, 2], 2.5))).toBe("bad-bins");
    expect(code(() => histogram([1, 2], 2, 5, 1))).toBe("bad-range");
  });

  test("one value and identical values give zero spread, not an error", () => {
    const one = describe([7]);
    expect([one.mean, one.median, one.range, one.iqr, one.variancePopulation]).toEqual([7, 7, 0, 0, 0]);
    const same = describe([3, 3, 3, 3]);
    expect([same.mean, same.range, same.iqr, same.varianceSample, same.sdSample]).toEqual([3, 0, 0, 0, 0]);
    expect(same.modes).toEqual({ values: [3], count: 4 });
    expect(histogram([3, 3, 3], 3).counts).toEqual([0, 3, 0]);
  });

  test("the inputs are not changed", () => {
    const values = [5, 1, 4];
    describe(values);
    median(values);
    expect(values).toEqual([5, 1, 4]);
  });
});

test.describe("typed numbers", () => {
  test("spaces, semicolons, line breaks and 'comma space' separate; both decimal marks work", () => {
    expect(parseNumberList("1 2 3").values).toEqual([1, 2, 3]);
    expect(parseNumberList("1, 2, 3").values).toEqual([1, 2, 3]);
    expect(parseNumberList("2,5 3.5\n-4;+5").values).toEqual([2.5, 3.5, -4, 5]);
    expect(parseNumberList("  .5  7. ").values).toEqual([0.5, 7]);
    expect(parseNumberList("\u22123").values).toEqual([-3]);
    expect(parseNumberList("").values).toEqual([]);
    expect(parseNumberList("").errors).toEqual([]);
  });

  test("anything else is reported and never becomes a number", () => {
    for (const bad of ["abc", "1e5", "0x10", "Infinity", "NaN", "1,2,3", "--1", "<img>", "1/2", "٣"]) {
      const parsed = parseNumberList(`4 ${bad}`);
      expect(parsed.values, bad).toEqual([4]);
      expect(parsed.errors[0].code, bad).toBe("not-a-number");
    }
    expect(parseNumberList("1000001").errors[0].code).toBe("out-of-range");
    expect(parseNumberList("1000000").values).toEqual([1e6]);
    expect(parseNumberList(null).errors[0].code).toBe("not-a-number");
    const long = parseNumberList(Array.from({ length: 250 }, (_, i) => i).join(" "));
    expect(long.values).toHaveLength(200);
    expect(long.errors[0].code).toBe("too-many");
    expect(parseNumberList(`1 ${"x".repeat(100)}`).errors[0].token).toHaveLength(20);
  });

  test("typed coordinates are numbers inside the range or nothing", () => {
    expect(parseCoordinate("4,5", 0, 20)).toBe(4.5);
    expect(parseCoordinate(" 20 ", 0, 20)).toBe(20);
    expect(parseCoordinate("3.14159", 0, 20)).toBe(3.14);
    for (const bad of ["", "abc", "21", "-1", "1e1", "<img src=x onerror=alert(1)>", "NaN", "Infinity"]) expect(parseCoordinate(bad, 0, 20), bad).toBeNull();
  });
});

// --- Normal distribution ---------------------------------------------------------------------------

test.describe("normal distribution", () => {
  test("erf, pdf and cdf match SciPy to 1e-12", () => {
    for (const c of FIX.normal.erf) {
      expect(Math.abs(erf(c.x) - c.erf), `erf(${c.x})`).toBeLessThanOrEqual(1e-12);
      count();
    }
    for (const c of FIX.normal.dist) {
      expect(Math.abs(normalPdf(c.x, c.mu, c.sigma) - c.pdf), `pdf ${JSON.stringify(c)}`).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(normalCdf(c.x, c.mu, c.sigma) - c.cdf), `cdf ${JSON.stringify(c)}`).toBeLessThanOrEqual(1e-12);
      count(2);
    }
    expect(FIX.normal.erf.length + FIX.normal.dist.length).toBeGreaterThan(60);
  });

  test("the 68–95–99.7 rule: 68.27 %, 95.45 % and 99.73 %", () => {
    for (const c of FIX.normal.within) {
      expect(Math.abs(withinSd(c.k) - c.share), `within ${c.k}`).toBeLessThanOrEqual(1e-12);
      count();
    }
    expect((withinSd(1) * 100).toFixed(2)).toBe("68.27");
    expect((withinSd(2) * 100).toFixed(2)).toBe("95.45");
    expect((withinSd(3) * 100).toFixed(2)).toBe("99.73");
    // The page text states the same figures in both languages.
    for (const figure of ["68.27", "95.45", "99.73"]) {
      expect(JSON.stringify(CONTENT_EN.probability)).toContain(`${figure} %`);
      expect(JSON.stringify(CONTENT_SV.probability)).toContain(`${figure.replace(".", ",")} %`);
    }
  });

  test("symmetry, limits and invalid input", () => {
    expect(erf(0)).toBe(0);
    expect(erf(-1.3)).toBe(-erf(1.3));
    expect(erf(50)).toBe(1);
    expect(erf(-50)).toBe(-1);
    expect(normalCdf(0)).toBe(0.5);
    expect(normalCdf(-1e6)).toBe(0);
    expect(normalCdf(1e6)).toBe(1);
    expect(normalPdf(1e6)).toBe(0);
    expect(code(() => normalPdf(0, 0, 0))).toBe("bad-sigma");
    expect(code(() => normalCdf(0, 0, -1))).toBe("bad-sigma");
    expect(code(() => normalCdf(NaN))).toBe("not-finite");
    expect(code(() => erf(Infinity))).toBe("not-finite");
    expect(code(() => erf("1"))).toBe("not-finite");
    expect(code(() => withinSd(-1))).toBe("bad-range");
  });
});

// --- Correlation and regression --------------------------------------------------------------------

test.describe("correlation and regression", () => {
  for (const c of FIX.regression) {
    test(`${c.name} (n = ${c.points.length}) matches SciPy and scikit-learn`, () => {
      const xs = c.points.map((p) => p[0]);
      const ys = c.points.map((p) => p[1]);
      const fit = linearFit(xs, ys);
      const e = c.expect;
      close(fit.slope, e.slope, "slope");
      close(fit.intercept, e.intercept, "intercept");
      close(fit.r, e.r, "r");
      close(fit.r, e.rScipy, "r (SciPy)");
      close(pearson(xs, ys), e.r, "pearson");
      close(fit.r2, e.r2, "R²");
      close(fit.r * fit.r, e.r2, "r² = R² for a straight line");
      fit.residuals.forEach((res, i) => close(res, e.residuals[i], `residual ${i}`));
      close(mean(xs), e.meanX, "mean x");
      close(variance(ys, true), e.varianceY, "variance y");
      expect(fit.n).toBe(e.n);
      count(9 + e.residuals.length);
    });
  }

  test("Anscombe's quartet has the published summary statistics", () => {
    for (const [name, points] of Object.entries(ANSCOMBE)) {
      const xs = points.map((p) => p[0]);
      const ys = points.map((p) => p[1]);
      const fit = linearFit(xs, ys);
      expect(points, name).toHaveLength(11);
      close(mean(xs), 9, `${name} mean x`);
      close(variance(xs, true), 11, `${name} variance x`);
      expect(mean(ys).toFixed(2), name).toBe("7.50");
      expect(Math.abs(variance(ys, true) - 4.125), name).toBeLessThan(0.003);
      expect(Math.abs(fit.r - 0.8164), name).toBeLessThan(0.0003);
      expect(fit.slope.toFixed(3), name).toBe("0.500");
      expect(fit.intercept.toFixed(2), name).toBe("3.00");
      expect(fit.r2.toFixed(2), name).toBe("0.67");
    }
    // The sums behind the published table (Anscombe 1973): Σx = 99 and Σy = 82.51 for the first three.
    expect(ANSCOMBE.anscombe1.reduce((t, p) => t + p[0], 0)).toBe(99);
    for (const name of ["anscombe1", "anscombe2", "anscombe3", "anscombe4"]) expect(ANSCOMBE[name].reduce((t, p) => t + p[1], 0).toFixed(2), name).toBe(name === "anscombe2" || name === "anscombe1" || name === "anscombe4" ? "82.51" : "82.50");
  });

  test("the worked example on the page is right", () => {
    const fit = linearFit([1, 2, 3, 4], [2, 3, 5, 6]);
    close(fit.slope, 1.4, "slope");
    close(fit.intercept, 0.5, "intercept");
    close(fit.r2, 0.98, "R²");
    close(fit.ssRes, 0.2, "sum of squared residuals");
    fit.residuals.forEach((r, i) => close(r, [0.1, -0.3, 0.3, -0.1][i], `residual ${i}`));
  });

  test("too few points, mismatched lists and zero variance fail closed", () => {
    expect(code(() => linearFit([], []))).toBe("empty");
    expect(code(() => linearFit([1], [1]))).toBe("too-few");
    expect(code(() => linearFit([1, 2], [1]))).toBe("too-few");
    expect(code(() => linearFit([1, 2, 3], [1, 2]))).toBe("length-mismatch");
    expect(code(() => linearFit([2, 2, 2], [1, 2, 3]))).toBe("zero-variance");
    expect(code(() => linearFit([1, NaN], [1, 2]))).toBe("not-finite");
    expect(code(() => pearson([2, 2], [1, 3]))).toBe("zero-variance");
    expect(code(() => pearson([1, 3], [2, 2]))).toBe("zero-variance");
    const flat = linearFit([1, 2, 3], [4, 4, 4]);
    expect([flat.slope, flat.intercept, flat.r, flat.r2]).toEqual([0, 4, null, null]);
    expect(pearson([1, 2, 3], [2, 4, 6])).toBe(1);
    expect(pearson([1, 2, 3], [6, 4, 2])).toBe(-1);
  });
});

test.describe("polynomial fits", () => {
  for (const c of FIX.overfit) {
    test(`seed ${c.seed}: every degree matches NumPy's fit to 1e-6`, () => {
      const data = makeOverfitData(c.seed);
      const rows = overfitErrors(data);
      expect(rows).toHaveLength(OVERFIT_MAX_DEGREE + 1);
      for (const d of c.degrees) {
        const row = rows[d.degree];
        close(row.train, d.trainMse, `degree ${d.degree} training error`, 1e-6);
        close(row.test, d.testMse, `degree ${d.degree} test error`, 1e-6);
        c.gridX.forEach((x, i) => close(row.predict(x), d.grid[i], `degree ${d.degree} at x = ${x}`, 1e-6));
        count(2 + c.gridX.length);
      }
    });
  }

  test("the training error never rises with the degree, and the default data overfits", () => {
    const rows = overfitErrors(makeOverfitData(OVERFIT_DEFAULT_SEED));
    for (let i = 1; i < rows.length; i += 1) expect(rows[i].train, `degree ${i}`).toBeLessThanOrEqual(rows[i - 1].train + 1e-12);
    const best = rows.reduce((a, b) => (b.test < a.test ? b : a));
    expect(best.degree).toBeGreaterThanOrEqual(2);
    expect(best.degree).toBeLessThanOrEqual(7);
    expect(rows[9].test).toBeGreaterThan(best.test * 10);
    expect(rows[9].train).toBeLessThan(best.train);
    expect(rows[1].test).toBeGreaterThan(best.test);
  });

  test("exact cases and invalid input", () => {
    const line = polyFit([0, 1, 2, 3], [1, 3, 5, 7], 1);
    close(line.predict(10), 21, "line");
    const parabola = polyFit([-2, -1, 0, 1, 2], [4, 1, 0, 1, 4], 2);
    close(parabola.predict(3), 9, "parabola");
    close(polyFit([1, 2, 3], [2, 4, 9], 0).predict(100), 5, "degree 0 is the mean");
    close(meanSquaredError((x) => x, [1, 2], [2, 4]), 2.5, "mse");
    expect(code(() => polyFit([1, 2], [1, 2], 2))).toBe("too-few");
    expect(code(() => polyFit([1, 1, 1], [1, 2, 3], 1))).toBe("too-few");
    expect(code(() => polyFit([1, 2, 3], [1, 2, 3], 1.5))).toBe("bad-degree");
    expect(code(() => polyFit([1, 2, 3], [1, 2, 3], -1))).toBe("bad-degree");
    expect(code(() => polyFit([1, 2, 3], [1, 2, 3], 13))).toBe("bad-degree");
    expect(code(() => polyFit([1, 2, NaN], [1, 2, 3], 1))).toBe("not-finite");
    expect(code(() => polyFit([], [], 0))).toBe("empty");
    expect(code(() => meanSquaredError(() => NaN, [1], [1]))).toBe("not-finite");
  });
});

// --- Seeded generator --------------------------------------------------------------------------------

test.describe("seeded generator", () => {
  test("the stream matches an independent Python implementation", () => {
    for (const c of FIX.rng.streams) {
      const next = mulberry32(c.seed);
      expect(Array.from({ length: 10 }, () => next()), `seed ${c.seed}`).toEqual(c.first);
      count(10);
    }
  });

  test("sample means match the reference", () => {
    for (const c of FIX.rng.clt) {
      const means = sampleMeans(c.seed, c.size, c.count);
      expect(means).toHaveLength(c.count);
      c.first.forEach((m, i) => close(means[i], m, `mean ${i}`));
      close(mean(means), c.mean, "mean of means");
      close(standardDeviation(means, true), c.sdSample, "sd of means");
      close(Math.min(...means), c.min, "min");
      close(Math.max(...means), c.max, "max");
      count(c.first.length + 4);
      // The central limit theorem itself: mean near 1, spread near 1 / sqrt(n).
      expect(Math.abs(c.mean - 1)).toBeLessThan(0.15);
      expect(Math.abs(c.sdSample - 1 / Math.sqrt(c.size)) / (1 / Math.sqrt(c.size))).toBeLessThan(0.15);
    }
  });

  test("the same seed gives the same numbers, another seed gives others", () => {
    expect(sampleMeans(5, 10, 50)).toEqual(sampleMeans(5, 10, 50));
    expect(sampleMeans(5, 10, 50)).not.toEqual(sampleMeans(6, 10, 50));
    expect(makeOverfitData(3)).toEqual(makeOverfitData(3));
    expect(makeClusterData(11)).toEqual(makeClusterData(11));
    const a = makeRng(9);
    const b = makeRng(9);
    for (let i = 0; i < 20; i += 1) expect(a.normal(3, 2)).toBe(b.normal(3, 2));
  });

  test("values stay in range and bad arguments are refused", () => {
    const rng = makeRng(123);
    for (let i = 0; i < 2000; i += 1) {
      const u = rng.next();
      expect(u >= 0 && u < 1).toBe(true);
      const k = rng.int(6);
      expect(Number.isInteger(k) && k >= 0 && k < 6).toBe(true);
      expect(rng.exponential(1)).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(rng.normal())).toBe(true);
    }
    const normals = Array.from({ length: 4000 }, () => rng.normal(10, 2));
    expect(Math.abs(mean(normals) - 10)).toBeLessThan(0.15);
    expect(Math.abs(standardDeviation(normals) - 2)).toBeLessThan(0.15);
    for (const bad of [-1, 1.5, NaN, 2 ** 32, "1"]) expect(code(() => mulberry32(bad)), String(bad)).toBe("bad-seed");
    expect(code(() => rng.int(0))).toBe("bad-range");
    expect(code(() => sampleMeans(1, 0, 10))).toBe("bad-range");
    expect(code(() => sampleMeans(1, 5, 5001))).toBe("bad-range");
    expect(code(() => sampleMeans(1, 1001, 5))).toBe("bad-range");
  });
});

// --- k-means ------------------------------------------------------------------------------------------

test.describe("k-means", () => {
  const points = makeClusterData();

  test("final centroids, labels and inertia match scikit-learn from the same start", () => {
    expect(FIX.kmeans.cases.length).toBeGreaterThanOrEqual(20);
    for (const c of FIX.kmeans.cases) {
      const result = run(points, c.start);
      const label = `k = ${c.k}, start ${c.seed}`;
      expect(result.converged, label).toBe(true);
      expect(result.labels, label).toEqual(c.labels);
      result.centroids.forEach((centroid, i) => {
        close(centroid[0], c.centroids[i][0], `${label} centroid ${i} x`);
        close(centroid[1], c.centroids[i][1], `${label} centroid ${i} y`);
      });
      close(result.inertia, c.inertia, `${label} inertia`);
      close(inertia(points, result.labels, result.centroids), c.inertia, `${label} inertia function`);
      count(2 * c.k + 2);
    }
  });

  test("a step never raises the sum of squared distances, and it converges", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      let centroids = initCentroids(points, 4, makeRng(seed));
      let labels = assign(points, centroids);
      let last = inertia(points, labels, centroids);
      for (let i = 0; i < 60; i += 1) {
        centroids = update(points, labels, centroids);
        const afterUpdate = inertia(points, labels, centroids);
        expect(afterUpdate).toBeLessThanOrEqual(last + 1e-9);
        labels = assign(points, centroids);
        last = inertia(points, labels, centroids);
        expect(last).toBeLessThanOrEqual(afterUpdate + 1e-9);
      }
      const result = run(points, initCentroids(points, 4, makeRng(seed)));
      expect(result.converged).toBe(true);
      expect(result.iterations).toBeLessThan(MAX_ITERATIONS);
      close(result.inertia, last, `seed ${seed} inertia`);
    }
  });

  test("the worked example on the page: 1, 2, 3, 10, 11, 12 from the centroids 1 and 2", () => {
    const line = [1, 2, 3, 10, 11, 12].map((x) => [x, 0]);
    let centroids = [[1, 0], [2, 0]];
    let labels = assign(line, centroids);
    expect(labels).toEqual([0, 1, 1, 1, 1, 1]);
    centroids = update(line, labels, centroids);
    expect(centroids.map((c) => c[0])).toEqual([1, 7.6]);
    labels = assign(line, centroids);
    expect(labels).toEqual([0, 0, 0, 1, 1, 1]);
    centroids = update(line, labels, centroids);
    expect(centroids.map((c) => c[0])).toEqual([2, 11]);
    expect(assign(line, centroids)).toEqual(labels);
    expect(run(line, [[1, 0], [2, 0]])).toMatchObject({ iterations: 2, converged: true, inertia: 4 });
  });

  test("the iteration cap, empty clusters, ties and invalid input", () => {
    expect(run(points, initCentroids(points, 5, makeRng(2)), 1)).toMatchObject({ iterations: 1, converged: false });
    // A centroid without points stays where it is.
    expect(update([[0, 0], [2, 0]], [0, 0], [[1, 1], [9, 9]])).toEqual([[1, 0], [9, 9]]);
    // A tie goes to the centroid with the lowest number.
    expect(assign([[5, 0]], [[0, 0], [10, 0]])).toEqual([0]);
    const start = initCentroids(points, 6, makeRng(4));
    expect(new Set(start.map((c) => c.join())).size).toBe(6);
    expect(initCentroids(points, 3, makeRng(4))).toEqual(initCentroids(points, 3, makeRng(4)));
    expect(code(() => initCentroids(points, 0, makeRng(1)))).toBe("bad-k");
    expect(code(() => initCentroids(points, 7, makeRng(1)))).toBe("bad-k");
    expect(code(() => initCentroids([[1, 1]], 2, makeRng(1)))).toBe("too-few");
    expect(code(() => initCentroids([[1, 1], [1, 1], [1, 1]], 2, makeRng(1)))).toBe("too-few");
    expect(code(() => assign([], [[0, 0]]))).toBe("empty");
    expect(code(() => assign([[0, NaN]], [[0, 0]]))).toBe("not-finite");
    expect(code(() => assign([[0, 0, 0]], [[0, 0]]))).toBe("not-finite");
    expect(code(() => update([[0, 0]], [3], [[0, 0]]))).toBe("bad-label");
    expect(code(() => update([[0, 0]], [], [[0, 0]]))).toBe("length-mismatch");
    expect(code(() => run(points, [[0, 0]], 0))).toBe("bad-range");
    expect(code(() => run(points, [[0, 0]], 1001))).toBe("bad-range");
  });

  test("the seeded points stay inside the chart", () => {
    expect(points).toHaveLength(60);
    for (const [x, y] of points) expect(x >= 0 && x <= 10 && y >= 0 && y <= 10).toBe(true);
  });
});

// --- Classification metrics --------------------------------------------------------------------------

test.describe("classification metrics", () => {
  test("every threshold matches scikit-learn", () => {
    expect(FIX.metrics.cases.length).toBeGreaterThanOrEqual(25);
    for (const c of FIX.metrics.cases) {
      const cm = confusion(CLASSIFIED.scores, CLASSIFIED.labels, c.threshold);
      expect(cm, `threshold ${c.threshold}`).toEqual({ tp: c.tp, fp: c.fp, tn: c.tn, fn: c.fn });
      const m = metrics(cm);
      close(m.accuracy, c.accuracy, `accuracy at ${c.threshold}`);
      close(m.recall, c.recall, `recall at ${c.threshold}`);
      count(6);
      for (const key of ["precision", "f1"]) {
        if (c[key] === null) expect(m[key], `${key} at ${c.threshold}`).toBeNull();
        else close(m[key], c[key], `${key} at ${c.threshold}`);
        count();
      }
    }
  });

  test("the extremes: everything positive, nothing positive", () => {
    const all = metrics(confusion(CLASSIFIED.scores, CLASSIFIED.labels, 0));
    expect(all).toMatchObject({ total: 40, accuracy: 0.2, precision: 0.2, recall: 1 });
    close(all.f1, 1 / 3, "F1 when everything is positive");
    const none = metrics(confusion(CLASSIFIED.scores, CLASSIFIED.labels, 100));
    // Accuracy looks fine although nothing is found: the point of the module.
    expect(none).toEqual({ total: 40, accuracy: 0.8, precision: null, recall: 0, f1: 0 });
    expect(metrics({ tp: 0, fp: 0, tn: 5, fn: 0 })).toEqual({ total: 5, accuracy: 1, precision: null, recall: null, f1: null });
  });

  test("the worked example and the quiz question on the page are right", () => {
    const m = metrics({ tp: 6, fp: 3, fn: 2, tn: 29 });
    expect([m.accuracy.toFixed(3), m.precision.toFixed(3), m.recall.toFixed(3), m.f1.toFixed(3)]).toEqual(["0.875", "0.667", "0.750", "0.706"]);
    const quiz = metrics({ tp: 8, fp: 2, fn: 8, tn: 0 });
    expect([quiz.precision, quiz.recall]).toEqual([0.8, 0.5]);
    // F1 is the harmonic mean of precision and recall.
    close(m.f1, (2 * m.precision * m.recall) / (m.precision + m.recall), "harmonic mean");
  });

  test("a score equal to the threshold counts as positive; invalid input fails closed", () => {
    expect(confusion([50], [1], 50)).toEqual({ tp: 1, fp: 0, tn: 0, fn: 0 });
    expect(confusion([49.999], [1], 50)).toEqual({ tp: 0, fp: 0, tn: 0, fn: 1 });
    expect(code(() => confusion([], [], 1))).toBe("empty");
    expect(code(() => confusion([1], [1, 0], 1))).toBe("length-mismatch");
    expect(code(() => confusion([1], [2], 1))).toBe("bad-label");
    expect(code(() => confusion([NaN], [1], 1))).toBe("not-finite");
    expect(code(() => confusion([1], [1], NaN))).toBe("not-finite");
    expect(code(() => metrics({ tp: 0, fp: 0, tn: 0, fn: 0 }))).toBe("empty");
    expect(code(() => metrics({ tp: -1, fp: 0, tn: 0, fn: 0 }))).toBe("bad-count");
    expect(code(() => metrics({ tp: 1.5, fp: 0, tn: 0, fn: 0 }))).toBe("bad-count");
    expect(CLASSIFIED.labels.filter((l) => l === 1)).toHaveLength(8);
    expect(CLASSIFIED.scores).toHaveLength(40);
  });
});

// --- Code examples -----------------------------------------------------------------------------------

test.describe("code examples", () => {
  const sourceDir = new URL("examples/", import.meta.url);
  const sources = readdirSync(sourceDir).filter((n) => /\.(py|sql)$/.test(n));
  const tidy = (text) => text.replace(/\r\n/g, "\n").replace(/^\n+|\n+$/g, "").split("\n").map((l) => l.trimEnd()).join("\n");

  test("examples.js holds exactly the files in tests/examples/, each run with its output", () => {
    expect(EXAMPLES.map((e) => e.file).sort()).toEqual([...sources].sort());
    for (const e of EXAMPLES) {
      expect(e.code, `${e.file}: run tests/verify-python.py --write after editing an example`).toBe(tidy(readFileSync(new URL(e.file, sourceDir), "utf8")));
      expect(e.ran, e.file).toBe(true);
      expect(e.output.trim(), e.file).not.toBe("");
      expect(["python", "sql"]).toContain(e.lang);
      expect(`${e.code}\n${e.output}`.split("\n").filter((l) => /\s+$/.test(l)), e.file).toEqual([]);
    }
    expect(createHash("sha256").update(EXAMPLES.map((e) => e.code).join("\0")).digest("hex")).toHaveLength(64);
  });

  test("the versions used are recorded", () => {
    expect(VERIFIED.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const tool of ["Python", "NumPy", "pandas", "Matplotlib", "SciPy", "scikit-learn", "SQLite"]) expect(VERIFIED.versions[tool], tool).toMatch(/^\d+\.\d+/);
    const next = EXAMPLES.find((e) => e.id === "next");
    for (const tool of ["NumPy", "pandas", "Matplotlib", "SciPy", "scikit-learn"]) expect(next.output).toContain(VERIFIED.versions[tool]);
  });

  test("every module shows its examples, and every example is used once", () => {
    const used = MODULES.flatMap((m) => m.examples);
    expect([...used].sort()).toEqual(EXAMPLES.map((e) => e.id).sort());
    for (const m of MODULES) {
      expect(m.examples.length, m.id).toBeGreaterThanOrEqual(1);
      expect(CONTENT_EN[m.id].code, m.id).toHaveLength(m.examples.length);
    }
  });

  test("numbers quoted in the text are the ones the examples print", () => {
    const out = (id) => EXAMPLES.find((e) => e.id === id).output;
    expect(out("ml")).toBe("degree 1: training error 0.23, test error 0.36\ndegree 3: training error 0.07, test error 0.14\ndegree 9: training error 0.02, test error 3.28");
    const table = CONTENT_EN.ml.example[1].table.rows.map((r) => r.slice(1, 3));
    expect(table).toEqual([["0.23", "0.36"], ["0.07", "0.14"], ["0.02", "3.28"]]);
    expect(CONTENT_SV.ml.example[1].table.rows.map((r) => r.slice(1, 3))).toEqual(table.map((r) => r.map((v) => v.replace(".", ","))));
    expect(out("classify")).toContain("TP 6, FP 3, FN 2, TN 29\naccuracy  0.875\nprecision 0.667\nrecall    0.750\nF1        0.706");
    expect(out("classify")).toContain("accuracy 0.800, recall 0.000");
    expect(out("stats")).toContain("mean:   42.56\nmedian: 33.00");
    expect(out("stats")).toContain("29.21");
    expect(out("regression")).toContain("r = 0.816\nline: y = 3.00 + 0.500 * x");
    expect(out("prob")).toContain("within 1 sd: 0.6827\nwithin 2 sd: 0.9545\nwithin 3 sd: 0.9973");
    expect(out("intro")).toContain("rain    115.0");
    expect(out("queries")).toContain("Lund | 3 | 597.0\nVisby | 2 | 223.0\nUmeå | 1 | 89.0");
    expect(out("pandas-session")).toMatch(/Lund\s+3\s+597\.0\nVisby\s+2\s+223\.0\nUmeå\s+1\s+89\.0/);
    // The example data is the demo data.
    const d = describe([...STATS_PRESETS.salaries]);
    expect([d.mean.toFixed(2), d.median.toFixed(2), d.sdSample.toFixed(2), d.sdPopulation.toFixed(2)]).toEqual(["42.56", "33.00", "29.21", "27.54"]);
    for (const score of CLASSIFIED.scores) expect(EXAMPLES.find((e) => e.id === "classify").code).toContain(String(score));
  });
});

// --- Tokenizer ---------------------------------------------------------------------------------------

test.describe("tokenizer", () => {
  test("never loses or duplicates a character", () => {
    for (const e of EXAMPLES) {
      const tokens = tokenize(e.code, e.lang);
      expect(tokens.map((t) => t.text).join(""), e.file).toBe(e.code);
      for (const t of tokens) {
        expect(KINDS, e.file).toContain(t.kind);
        expect(t.text.length, e.file).toBeGreaterThan(0);
      }
    }
    for (const odd of ["'unfinished", '"""never closed', "x = 'a\\'b' # c", "-- only a comment", "1e", "f'{x}'", "'it''s'", "\u00e5\u00e4\u00f6 = 1", "a\r\nb", "\u{1F600}"]) {
      for (const lang of ["python", "sql"]) expect(tokenize(odd, lang).map((t) => t.text).join(""), odd).toBe(odd);
    }
  });

  test("classifies comments, strings, numbers, keywords and calls", () => {
    const kinds = (code, lang) => tokenize(code, lang).filter((t) => t.kind !== "plain").map((t) => `${t.kind}:${t.text}`);
    expect(kinds('import numpy as np  # load\nx = np.mean([1, 2.5])\nprint(f"m {x}")', "python")).toEqual(["keyword:import", "keyword:as", "comment:# load", "function:mean", "number:1", "number:2.5", "function:print", 'string:f"m {x}"']);
    expect(kinds("SELECT city, COUNT(*) FROM orders WHERE city = 'Lund' -- note", "sql")).toEqual(["keyword:SELECT", "function:COUNT", "keyword:FROM", "keyword:WHERE", "string:'Lund'", "comment:-- note"]);
    expect(kinds('"# not a comment"', "python")).toEqual(['string:"# not a comment"']);
    expect(kinds('"""doc\nstring"""', "python")).toEqual(['string:"""doc\nstring"""']);
    expect(kinds("10_000", "python")).toEqual(["number:10_000"]);
  });

  test("unknown languages, empty and oversized input stay plain", () => {
    expect(tokenize("", "python")).toEqual([]);
    expect(tokenize(null, "python")).toEqual([]);
    expect(tokenize("<b>x</b>", "html")).toEqual([{ kind: "plain", text: "<b>x</b>" }]);
    const big = "x".repeat(MAX_TOKENIZE + 1);
    expect(tokenize(big, "python")).toEqual([{ kind: "plain", text: big }]);
  });
});

// --- URL state -----------------------------------------------------------------------------------------

test.describe("URL state", () => {
  test("valid hashes are read; defaults fill the rest", () => {
    expect(parseHash("").state).toEqual(defaultState());
    expect(parseHash("#main")).toEqual({ state: defaultState(), given: [], invalid: [] });
    const parsed = parseHash("#m=regression&data=anscombe3");
    expect(parsed.state).toMatchObject({ m: "regression", data: "anscombe3" });
    expect(parsed.given).toEqual(["m", "data"]);
    expect(parsed.invalid).toEqual([]);
    expect(parseHash("#m=classification&t=35").state.t).toBe(35);
    expect(parseHash("#m=clustering&k=6&ks=9999").state).toMatchObject({ k: 6, ks: 9999 });
    expect(parseHash("#m=ml&deg=0&os=1").state).toMatchObject({ deg: 0, os: 1 });
    expect(parseHash("#m=probability&n=50&seed=42").state).toMatchObject({ n: 50, seed: 42 });
    expect(parseHash("#m=charts&axis=truncated").state.axis).toBe("truncated");
    for (const id of VIEW_IDS) expect(parseHash(`#m=${id}`).state.m).toBe(id);
  });

  test("invalid parts are ignored and reported", () => {
    const cases = {
      "m=nope": "m",
      "m=__proto__": "m",
      "m=stats&set=bitcoin": "set",
      "m=classification&t=33": "t",
      "m=classification&t=105": "t",
      "m=classification&t=-5": "t",
      "m=classification&t=5e1": "t",
      "m=clustering&k=0": "k",
      "m=clustering&k=7": "k",
      "m=clustering&ks=0": "ks",
      "m=clustering&ks=10000": "ks",
      "m=ml&deg=10": "deg",
      "m=ml&deg=1.5": "deg",
      "m=probability&n=51": "n",
      "m=probability&seed=abc": "seed",
      "m=charts&axis=3d": "axis",
      "m=regression&data=<script>": "data",
      "m=stats&constructor=1": "constructor",
      "m=stats&toString=1": "toString",
    };
    for (const [hash, key] of Object.entries(cases)) {
      const parsed = parseHash(`#${hash}`);
      expect(parsed.invalid, hash).toEqual([key]);
      const expected = defaultState();
      if (!hash.startsWith("m=nope") && !hash.startsWith("m=__")) expected.m = hash.slice(2).split("&")[0];
      expect(parsed.state, hash).toEqual(expected);
    }
    expect(parseHash("#m=stats&<img src=x onerror=alert(1)>=1").invalid[0]).toMatch(/^[\w?-]{1,12}$/);
    expect(parseHash(`#m=stats&x=${"a".repeat(MAX_HASH)}`)).toMatchObject({ invalid: ["(too long)"], state: defaultState() });
    expect(parseHash("#m=stats&m=ml").state.m).toBe("stats");
    expect(parseHash(null).state).toEqual(defaultState());
  });

  test("formatHash writes the view and only that view's changed settings, and round-trips", () => {
    expect(formatHash(defaultState())).toBe("#m=intro");
    expect(formatHash({ ...defaultState(), m: "classification", t: 35, k: 5 })).toBe("#m=classification&t=35");
    expect(formatHash({ ...defaultState(), m: "clustering", k: 5, ks: 7 })).toBe("#m=clustering&k=5&ks=7");
    expect(formatHash({ ...defaultState(), m: "stats", k: 5 })).toBe("#m=stats");
    expect(formatHash({ ...defaultState(), m: "evil", t: 999 })).toBe("#m=intro");
    expect(formatHash({ ...defaultState(), m: "classification", t: 33 })).toBe("#m=classification");
    expect(formatHash(null)).toBe("#m=intro");
    for (const m of MODULES) {
      const state = { ...defaultState(), m: m.id, set: "scores", axis: "truncated", n: 30, seed: 9, data: "anscombe4", deg: 7, os: 3, t: 85, k: 2, ks: 44 };
      const back = parseHash(formatHash(state));
      expect(back.invalid, m.id).toEqual([]);
      for (const key of back.given) expect(back.state[key], `${m.id} ${key}`).toBe(state[key]);
      expect(formatHash(state).length).toBeLessThanOrEqual(MAX_HASH);
    }
    for (const [key, param] of Object.entries(PARAMS)) expect(param.parse(String(param.initial)), key).toBe(param.initial);
  });
});

// --- Storage -------------------------------------------------------------------------------------------

test.describe("stored progress", () => {
  test("keys are namespaced", () => {
    for (const key of Object.values(KEYS)) expect(key.startsWith("sites.learn-data-science.")).toBe(true);
  });

  test("valid data round-trips; unknown ids and impossible answers are dropped", () => {
    expect(parseProgress(null)).toEqual({ status: "none", progress: emptyProgress() });
    const progress = { done: ["stats", "intro"], quiz: { "stats.0": 1, "intro.2": 0 }, roadmap: ["sql", "math"] };
    const back = parseProgress(serialiseProgress(progress));
    expect(back.status).toBe("ok");
    expect(back.progress).toEqual({ done: ["intro", "stats"], quiz: { "stats.0": 1, "intro.2": 0 }, roadmap: ["math", "sql"] });
    const messy = parseProgress(JSON.stringify({ v: 1, done: ["stats", "stats", "nope", 5, null], quiz: { "stats.0": 9, "stats.1": -1, "stats.2": 1.5, "x.0": 0, "intro.0": 3, "intro.1": "1", __proto__: 1 }, roadmap: ["sql", "<img>"] }));
    expect(messy).toEqual({ status: "ok", progress: { done: ["stats"], quiz: { "intro.0": 3 }, roadmap: ["sql"] } });
  });

  test("anything else is corrupt, and never throws", () => {
    for (const raw of ["", "{", "null", "[]", "5", '"x"', '{"v":2,"done":[],"quiz":{},"roadmap":[]}', '{"v":1,"done":"stats","quiz":{},"roadmap":[]}', '{"v":1,"done":[],"quiz":[],"roadmap":[]}', '{"v":1,"done":[],"quiz":null,"roadmap":[]}', '{"v":1,"done":[],"quiz":{}}', "x".repeat(30_000)]) {
      expect(parseProgress(raw), raw.slice(0, 30)).toEqual({ status: "corrupt", progress: emptyProgress() });
    }
    expect(parseProgress(5).status).toBe("corrupt");
  });

  test("summaries count modules, answers and roadmap steps", () => {
    const first = QUESTIONS.filter((q) => q.module === "stats");
    const progress = { done: ["stats"], quiz: { [first[0].id]: first[0].answer, [first[1].id]: (first[1].answer + 1) % first[1].options }, roadmap: ["sql"] };
    expect(summarise(progress)).toEqual({ modulesDone: 1, modulesTotal: 11, answered: 2, correct: 1, questions: QUESTIONS.length, roadmapDone: 1, roadmapTotal: 8 });
    expect(summariseModule(progress, "stats")).toEqual({ done: true, questions: 3, answered: 2, correct: 1 });
    expect(summariseModule(progress, "intro")).toEqual({ done: false, questions: 3, answered: 0, correct: 0 });
    expect(toggle(["a"], "b", true)).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a", false)).toEqual(["b"]);
    expect(toggle(["a"], "a", true)).toEqual(["a"]);
  });
});

// --- Text, quiz and glossary ---------------------------------------------------------------------------

/** The shape of a value: types and keys, with functions called on sample arguments. */
function shape(value, path, problems, other) {
  if (typeof value !== typeof other || Array.isArray(value) !== Array.isArray(other)) {
    problems.push(`${path}: different types`);
    return;
  }
  if (typeof value === "string") {
    if (!value.trim()) problems.push(`${path}: empty`);
    if ((value.match(/`/g) ?? []).length % 2) problems.push(`${path}: unbalanced code mark`);
    if ((value.match(/`/g) ?? []).length !== (other.match(/`/g) ?? []).length) problems.push(`${path}: different number of code spans`);
  } else if (Array.isArray(value)) {
    if (value.length !== other.length) problems.push(`${path}: ${value.length} items against ${other.length}`);
    else value.forEach((item, i) => shape(item, `${path}[${i}]`, problems, other[i]));
  } else if (value && typeof value === "object") {
    const keys = Object.keys(value);
    if (keys.join() !== Object.keys(other).join()) problems.push(`${path}: keys ${keys} against ${Object.keys(other)}`);
    else for (const key of keys) shape(value[key], `${path}.${key}`, problems, other[key]);
  } else if (typeof value === "function") {
    if (value.length !== other.length) problems.push(`${path}: different number of parameters`);
  }
}

test.describe("text in two languages", () => {
  test("every Swedish interface string has an English counterpart of the same type", () => {
    const problems = [];
    shape(UI.sv, "ui", problems, UI.en);
    shape(UI.en, "ui", problems, UI.sv);
    expect(problems).toEqual([]);
    expect(Object.keys(UI.en).length).toBeGreaterThan(200);
  });

  test("every key the scripts use exists, and every key is used", () => {
    const scripts = assetFiles().filter((n) => /^(app|demo-.*)\.js$/.test(n)).map(readSite).join("\n");
    const used = new Set([...scripts.matchAll(/\b(?:t|T\(\))\.([A-Za-z0-9]+)/g)].map((m) => m[1]));
    for (const m of readSite("index.html").matchAll(/data-i18n(?:-label)?="(\w+)"/g)) used.add(m[1]);
    const defined = Object.keys(UI.en);
    expect([...used].filter((k) => !defined.includes(k))).toEqual([]);
    expect(defined.filter((k) => !used.has(k))).toEqual([]);
  });

  test("message functions give text in both languages for ordinary arguments", () => {
    const samples = {
      statsSummary: [{ n: 1, min: "1", max: "2", mean: "1", median: "1", diff: 0.5, diffText: "0.5", outliers: 1 }],
      axisSummary: [{ truncated: true, from: 80, drawn: "3.5", real: "6" }],
      cltSummary: [{ n: 1, samples: 400, mean: "1", sd: "1", theory: "1", above: 1, max: 4 }],
      regSummary: [{ n: 3, r: "0.9", rValue: -0.9, r2: "81", slope: "1" }],
      ofSummary: [{ degree: 1, train: "1", test: "2", best: 3, verdict: "under" }],
      thrSummary: [{ at: 50, tp: 1, fp: 1, fn: 1, tn: 1, accuracy: "50", recall: null, precision: null }],
      kmSummary: [{ k: 3, n: 60, seed: 1, sizes: [20, 20, 20], inertia: "1", converged: true, iterations: 2 }],
      noticeInvalid: [["a", "b"]],
    };
    for (const lang of ["en", "sv"]) {
      for (const [key, value] of Object.entries(UI[lang])) {
        if (typeof value !== "function") continue;
        const text = value(...(samples[key] ?? [3, 5, "x", "y"]));
        expect(typeof text, `${lang} ${key}`).toBe("string");
        expect(text, `${lang} ${key}`).not.toMatch(/undefined|NaN|\[object/);
      }
    }
    expect(UI.sv.statsSummary(samples.statsSummary[0])).toContain("1 värde från");
  });

  test("the course text has the same structure in both languages", () => {
    const problems = [];
    shape(CONTENT_SV, "content", problems, CONTENT_EN);
    expect(problems).toEqual([]);
    expect(Object.keys(CONTENT_EN)).toEqual([...MODULE_IDS]);
    for (const id of MODULE_IDS) {
      for (const lang of [CONTENT_EN, CONTENT_SV]) {
        const m = lang[id];
        expect(m.explain.length, id).toBeGreaterThanOrEqual(1);
        expect(m.example.length, id).toBeGreaterThanOrEqual(1);
        expect(m.mistakes.length, id).toBeGreaterThanOrEqual(3);
        for (const block of [...m.explain, ...m.example]) expect(["p", "h", "ul", "ol", "f", "note", "table"], id).toContain(Object.keys(block)[0]);
      }
      // Formulas are the same in both languages apart from the words in them.
      const formulas = (c) => c[id].explain.filter((b) => b.f).map((b) => b.f.replace(/[^\dΣσ²ᵢ̄=/·()−+\s]/g, "").replace(/\s+/g, " "));
      expect(formulas(CONTENT_SV), id).toEqual(formulas(CONTENT_EN));
    }
    expect(Object.keys(CONTENT_EN.next.roadmap)).toEqual([...ROADMAP_IDS]);
    expect(Object.keys(CONTENT_EN.next.links)).toEqual(LINKS.map((l) => l.id));
  });

  test("the language is picked from the stored choice, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang(null, ["sv-SE", "en"])).toBe("sv");
    expect(pickUiLang("fr", ["de", "en-GB"])).toBe("en");
    expect(pickUiLang("<x>", [])).toBe("en");
    expect(pickUiLang(undefined, undefined)).toBe("en");
    expect(pickUiLang(null, [null, 5, "SV"])).toBe("sv");
  });

  test("numbers are formatted per language and never show NaN", () => {
    expect(formatNumber(1234.5678, "en")).toBe("1234.57");
    expect(formatNumber(1234.5678, "sv")).toBe("1234,57");
    expect(formatNumber(-0.5, "sv", 1)).toBe("\u22120,5");
    expect(formatNumber(-0.001, "en")).toBe("0.00");
    expect(formatNumber(3, "en", 0)).toBe("3");
    for (const bad of [NaN, Infinity, -Infinity, null, undefined, "5"]) expect(formatNumber(bad, "en")).toBe("–");
  });
});

test.describe("quiz", () => {
  test("every question has one correct answer inside its options, in both languages", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const m of MODULES) {
      expect(m.answers.length, m.id).toBeGreaterThanOrEqual(2);
      expect(m.answers.length, m.id).toBeLessThanOrEqual(4);
      for (const content of [CONTENT_EN, CONTENT_SV]) {
        const quiz = content[m.id].quiz;
        expect(quiz, m.id).toHaveLength(m.answers.length);
        quiz.forEach((q, i) => {
          const [answer, options] = m.answers[i];
          expect(q.options, `${m.id}.${i}`).toHaveLength(options);
          expect(Number.isInteger(answer) && answer >= 0 && answer < options, `${m.id}.${i}`).toBe(true);
          expect(new Set(q.options).size, `${m.id}.${i} has duplicate options`).toBe(options);
          expect(options).toBeGreaterThanOrEqual(2);
          expect(q.q.trim().endsWith("?"), `${m.id}.${i}`).toBe(true);
          expect(q.explain.length, `${m.id}.${i}`).toBeGreaterThan(20);
        });
      }
    }
  });

  test("the answers marked correct are the ones the explanations give", () => {
    const answer = (id, lang = CONTENT_EN) => {
      const q = QUESTIONS.find((x) => x.id === id);
      return lang[q.module].quiz[q.index].options[q.answer];
    };
    const expected = {
      "intro.0": "Deciding on the question",
      "intro.1": "The data engineer",
      "data.0": "Ordinal",
      "data.1": "One observation",
      "stats.0": "The median",
      "stats.1": "n − 1 = 19",
      "stats.2": "The middle half of the values",
      "charts.0": "Line chart",
      "charts.2": "Scatter plot",
      "probability.0": "95 %",
      "probability.1": "It becomes half as large",
      "probability.3": "1/36",
      "regression.1": "A strong relationship where y falls as x rises",
      "regression.2": "The actual y minus the predicted y",
      "ml.1": "Overfitting",
      "classification.0": "A false negative",
      "classification.1": "99 %",
      "classification.3": "0.8",
      "clustering.0": "Every centroid is moved to the mean of its points",
      "clustering.2": "Unsupervised: there are no labels",
      "practice.0": "WHERE",
    };
    for (const [id, text] of Object.entries(expected)) expect(answer(id), id).toBe(text);
    expect(answer("stats.0", CONTENT_SV)).toBe("Medianen");
    expect(answer("classification.3", CONTENT_SV)).toBe("0,8");
    expect(answer("probability.3", CONTENT_SV)).toBe("1/36");
    // Checked with the page's own maths.
    expect(Math.round(withinSd(2) * 100)).toBe(95);
    expect(metrics({ tp: 8, fp: 2, fn: 8, tn: 0 }).precision).toBe(0.8);
  });
});

test.describe("glossary", () => {
  test("has more than 40 terms with both languages and unique ids", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(40);
    expect(new Set(GLOSSARY.map((e) => e.id)).size).toBe(GLOSSARY.length);
    for (const e of GLOSSARY) {
      expect(e.id).toMatch(/^[a-z0-9-]+$/);
      for (const lang of ["en", "sv"]) {
        expect(e[lang].term.trim(), e.id).not.toBe("");
        expect(e[lang].def.length, e.id).toBeGreaterThan(15);
        expect(e[lang].def.endsWith("."), e.id).toBe(true);
      }
    }
    expect(new Set(GLOSSARY.map((e) => e.en.term)).size).toBe(GLOSSARY.length);
    expect(new Set(GLOSSARY.map((e) => e.sv.term)).size).toBe(GLOSSARY.length);
  });

  test("search ignores case and diacritics and looks in both languages", () => {
    const ids = (q, lang) => searchGlossary(q, lang).map((e) => e.id);
    expect(ids("overanpassning", "sv")).toEqual(["overfitting"]);
    expect(ids("ÖVERANPASSNING", "en")).toEqual(["overfitting"]);
    expect(ids("medelvarde", "en")).toContain("mean");
    expect(ids("median", "sv")).toContain("median");
    expect(ids("forvaxlingsmatris")).toEqual(["confusion-matrix"]);
    expect(ids("  harmonic   mean ")).toEqual(["f1"]);
    expect(ids("zzzz")).toEqual([]);
    expect(ids("<script>")).toEqual(ids("script"));
    expect(searchGlossary("", "en")).toHaveLength(GLOSSARY.length);
    expect(searchGlossary(null, "en")).toHaveLength(GLOSSARY.length);
    expect(normalise("Överanpassning (Å/é)")).toBe("overanpassning a e");
  });

  test("results are sorted in the page's language", () => {
    const sv = searchGlossary("", "sv").map((e) => e.sv.term);
    expect(sv).toEqual([...sv].sort(new Intl.Collator("sv").compare));
    expect(sv.at(-1).startsWith("Ö")).toBe(true);
    const en = searchGlossary("", "en").map((e) => e.en.term);
    expect(en).toEqual([...en].sort(new Intl.Collator("en").compare));
  });
});

// --- Page-level rules ----------------------------------------------------------------------------------

test.describe("the page's own files", () => {
  test("version tokens are current on every own script, style and import", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(40);
    for (const ref of refs) expect(ref.token, `${ref.file} -> ${ref.target}: run node sites/learn-data-science/tests/version.mjs --write`).toBe(token);
    const html = readSite("index.html");
    expect(html).toContain(`href="style.css?v=${token}"`);
    expect(html).toContain(`src="app.js?v=${token}"`);
    // Every script is reachable from app.js, so every script is covered by a token.
    const imported = new Set(refs.map((r) => r.target.replace("./", "")));
    for (const name of assetFiles().filter((n) => n.endsWith(".js") && n !== "app.js")) expect([...imported], name).toContain(name);
  });

  test("the page keeps the strict policy and the required head", () => {
    const html = readSite("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).toContain(`<html lang="en">`);
    expect(html).toContain(`<link rel="icon" href="data:,">`);
    expect(html).toContain(`href="../../"`);
    expect(html).not.toMatch(/<script>|<style|\sstyle="|\son[a-z]+="/);
  });

  test("scripts never build HTML from strings, never open dialogs and make no requests", () => {
    for (const name of assetFiles().filter((n) => n.endsWith(".js"))) {
      const text = readSite(name);
      expect(text, name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|DOMParser/);
      expect(text, name).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|importScripts/);
      expect(text, name).not.toMatch(/window\.(confirm|alert|prompt)\(|\b(confirm|alert|prompt)\(/);
      expect(text, name).not.toMatch(/setInterval|setTimeout/);
      expect(text, name).not.toMatch(/\.style\b(?!\.setProperty)/);
    }
  });

  test("the only outside addresses are the seven documentation links, over https", () => {
    const urls = new Set();
    for (const name of [...assetFiles(), "index.html"]) for (const m of readSite(name).matchAll(/https?:\/\/[^\s"'`)<]+/g)) urls.add(m[0]);
    const allowed = new Set([...LINKS.map((l) => l.url), "http://www.w3.org/2000/svg"]);
    expect([...urls].filter((u) => !allowed.has(u))).toEqual([]);
    expect(LINKS).toHaveLength(7);
    for (const link of LINKS) {
      const url = new URL(link.url);
      expect(url.protocol).toBe("https:");
      expect(LINK_HOSTS).toContain(url.hostname);
    }
  });

  test("nothing in the site names a person, an address or a tool that wrote it", () => {
    const files = [...assetFiles(), "index.html", "site.json", ...readdirSync(new URL("tests/", SITE)).filter((n) => /\.(mjs|py)$/.test(n)).map((n) => `tests/${n}`)];
    for (const name of files) {
      const text = readSite(name);
      expect(text, name).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
      // The words are put together here so that this file does not match itself.
      expect(text, name).not.toMatch(new RegExp(["/ho" + "me/", "scratch" + "pad", "sess" + "ion_"].join("|")));
    }
  });
});

test.describe("colours", () => {
  const css = readSite("style.css");
  const block = (start) => css.slice(css.indexOf(start), css.indexOf("}", css.indexOf(start)));
  const themes = { light: block(":root {"), dark: block("@media (prefers-color-scheme: dark) {\n  :root {"), print: block("@media print {\n  :root {") };
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const value = (text, name) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`).exec(text)?.[1];

  for (const [theme, text] of Object.entries(themes)) {
    test(`${theme}: chart marks have at least 3:1 and text at least 4.5:1`, () => {
      const pairs = [];
      const marks = ["series-a", "series-b", "cluster-0", "cluster-1", "cluster-2", "cluster-3", "cluster-4", "cluster-5", "chart-line", "chart-soft", "line-strong"];
      for (const name of marks) for (const bg of ["surface", "bg"]) pairs.push([name, bg, 3]);
      for (const name of ["fg", "muted", "accent", "ok", "bad", "warn"]) for (const bg of ["surface", "bg", "surface-2"]) pairs.push([name, bg, 4.5]);
      for (const name of ["code-fg", "tok-comment", "tok-string", "tok-number", "tok-keyword", "tok-function"]) pairs.push([name, "code-bg", 4.5]);
      pairs.push(["accent-fg", "accent", 4.5], ["ok", "ok-bg", 4.5], ["bad", "bad-bg", 4.5], ["warn", "warn-bg", 4.5], ["fg", "accent-soft", 4.5], ["fg", "ok-bg", 4.5], ["fg", "bad-bg", 4.5], ["muted", "surface-2", 4.5]);
      for (const [fg, bg, min] of pairs) {
        const a = value(text, fg);
        const b = value(text, bg);
        expect(a, `${theme} --${fg}`).toBeTruthy();
        expect(b, `${theme} --${bg}`).toBeTruthy();
        expect(contrast(a, b), `${theme}: --${fg} ${a} on --${bg} ${b}`).toBeGreaterThanOrEqual(min);
      }
    });
  }

  test("every colour variable is defined in all three themes", () => {
    const names = (text) => [...text.matchAll(/--([\w-]+):\s*#[0-9a-f]{6};/g)].map((m) => m[1]).sort();
    expect(names(themes.dark)).toEqual(names(themes.light));
    expect(names(themes.print)).toEqual(names(themes.light));
  });

  test("motion is switched off for visitors who ask for that, and scrolling is never smooth", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^}]*\{[^}]*transition: none !important;[^}]*animation: none !important;/);
    expect(css).not.toMatch(/scroll-behavior:\s*smooth/);
    expect(css).not.toMatch(/@keyframes|animation:(?!\s*none)/);
  });
});
