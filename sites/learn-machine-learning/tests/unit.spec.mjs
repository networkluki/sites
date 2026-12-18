// Unit tests of the pure modules, without a browser. The reference values in fixtures.json were
// computed independently with numpy and scikit-learn by tests/verify-math.py.
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { InputError, MAX_POINTS, checkPoints, checkVector } from "../check.js";
import { bestThreshold, boundarySegment, columnStats, knnPredict, logisticGradient, logisticScore, logisticTrain, logLoss, makeScaler, MAX_K, MAX_LOGISTIC_STEPS, sigmoid, thresholdAccuracy } from "../classify.js";
import { assignClusters, elbow, inertia, initCentroids, kmeansRun, MAX_KMEANS_ITERATIONS, pca2, rotatePoints, updateCentroids } from "../cluster.js";
import { CONTENT_EN } from "../content-en.js";
import { CONTENT_SV } from "../content-sv.js";
import { DATA, DEFAULTS, LOGISTIC_OPTIMUM } from "../datasets.js";
import { GD_RATE, GD_STEP_CAP } from "../demos-a.js";
import { MAX_DEMO_SEED, NN_EPOCH_CAP, NN_TARGET_LOSS, parseSeed } from "../demos-b.js";
import { EXAMPLES } from "../examples.js";
import { fold, GLOSSARY, searchGlossary, sortGlossary } from "../glossary.js";
import { KINDS, tokenize } from "../highlight.js";
import { pickUiLang } from "../i18n.js";
import { accuracy, auc, classMetrics, confusion, kFold, regressionMetrics, rocCurve } from "../metrics.js";
import { CHECKLIST, LINKS, MODULES, PAGES, QUIZ, WITH_DEMO, WITH_EXAMPLE } from "../modules.js";
import { flatten, forward, gradients, initNetwork, MAX_EPOCHS_PER_CALL, networkAccuracy, networkLoss, numericGradient, trainEpochs, workedExample } from "../nn.js";
import { describeDescent, fitLine, gdRun, gdStep, lineGradient, lineLoss, MAX_GD_STEPS, maxStableRate, polyPredict, polyRidge, polyRow, ridgeFit, solveLinear } from "../regression.js";
import { isSeed, makeRng } from "../rng.js";
import { emptyProgress, KEYS, NS, parseProgress, quizScore, serialiseProgress, summarise } from "../storage.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { accuracyByDepth, bestSplit, entropy, gini, growTree, leafCount, MAX_DEPTH, treePredict, treeRegions } from "../tree.js";
import { fill, makeFormat } from "../ui.js";
import { defaultState, formatHash, MAX_HASH, parseHash, parseQuery, SETTINGS } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const FIX = JSON.parse(read("tests/fixtures.json"));
const TOL = 1e-9;
const close = (actual, expected, tol = TOL) => expect(Math.abs(actual - expected), `${actual} vs ${expected}`).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(expected)));
const closeAll = (actual, expected, tol = TOL) => {
  expect(actual.length).toBe(expected.length);
  actual.forEach((v, i) => close(v, expected[i], tol));
};
const code = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.name === "InputError" ? error.code : `other: ${error.message}`;
  }
  return "no error";
};

test.describe("seeded random numbers and input checks", () => {
  test("the same seed gives the same numbers; different seeds differ", () => {
    const a = makeRng(42);
    const b = makeRng(42);
    const c = makeRng(43);
    const xs = Array.from({ length: 50 }, () => a.next());
    expect(Array.from({ length: 50 }, () => b.next())).toEqual(xs);
    expect(Array.from({ length: 50 }, () => c.next())).not.toEqual(xs);
    expect(xs.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(makeRng(1).next()).toBe(0.6270739405881613);
    const n = makeRng(7);
    const normals = Array.from({ length: 4000 }, () => n.normal());
    const mean = normals.reduce((s, v) => s + v, 0) / normals.length;
    expect(Math.abs(mean)).toBeLessThan(0.06);
    expect(Math.abs(normals.reduce((s, v) => s + v * v, 0) / normals.length - 1)).toBeLessThan(0.08);
  });

  test("invalid seeds and ranges are refused", () => {
    for (const bad of [-1, 1.5, NaN, Infinity, "3", null, 2 ** 32]) {
      expect(isSeed(bad)).toBe(false);
      expect(() => makeRng(bad)).toThrow();
    }
    expect(() => makeRng(1).int(0)).toThrow();
    expect(makeRng(5).int(1)).toBe(0);
  });

  test("vectors and points fail closed: empty, NaN, Infinity, wrong shape, too many", () => {
    expect(code(() => checkVector([]))).toBe("empty");
    expect(code(() => checkVector("12"))).toBe("empty");
    expect(code(() => checkVector([1, NaN]))).toBe("not-finite");
    expect(code(() => checkVector([1, Infinity]))).toBe("not-finite");
    expect(code(() => checkVector([1, "2"]))).toBe("not-finite");
    expect(code(() => checkVector(new Array(MAX_POINTS + 1).fill(1)))).toBe("too-many");
    expect(code(() => checkPoints([[1, 2], [3]]))).toBe("bad-shape");
    expect(code(() => checkPoints([[1, NaN]]))).toBe("not-finite");
    expect(code(() => checkPoints(new Array(MAX_POINTS + 1).fill([0, 0])))).toBe("too-many");
    expect(new InputError("x").code).toBe("x");
    for (const set of [DATA.blobs, DATA.moons, DATA.treeTrain, DATA.treeTest, DATA.xor, DATA.circles, DATA.clusters, DATA.cloud]) {
      expect(set.X.length).toBeLessThanOrEqual(MAX_POINTS);
    }
    expect(Object.isFrozen(DATA.blobs.X[0])).toBe(true);
  });
});

test.describe("linear regression and gradient descent", () => {
  const { x, y } = DATA.line;
  const F = FIX.line;

  test("the closed form equals scikit-learn and numpy.polyfit", () => {
    const line = fitLine(x, y);
    close(line.slope, F.slope);
    close(line.intercept, F.intercept);
    close(line.slope, F.polyfit[0]);
    close(line.intercept, F.polyfit[1]);
    close(lineLoss(x, y, line.slope, line.intercept), F.bestLoss);
    close(lineLoss(x, y, 0, 0), F.startLoss);
    expect(fitLine([0, 1, 2], [1, 3, 5])).toEqual({ slope: 2, intercept: 1 });
  });

  test("the gradient and 25 steps of descent equal the numpy replica", () => {
    const g = lineGradient(x, y, 0, 0);
    close(g.dw, F.gradientAtZero[0]);
    close(g.db, F.gradientAtZero[1]);
    const run = gdRun(x, y, { w: 0, b: 0 }, 0.1, 25);
    closeAll(run.losses, F.after25.losses);
    close(run.states[24].w, F.after25.w);
    close(run.states[24].b, F.after25.b);
    // One step moves against the gradient: from (0, 0) the slope must grow for this data.
    expect(gdStep(x, y, { w: 0, b: 0 }, 0.1).w).toBeGreaterThan(0);
    // The gradient is zero at the closed-form answer.
    const best = fitLine(x, y);
    const atBest = lineGradient(x, y, best.slope, best.intercept);
    expect(Math.abs(atBest.dw)).toBeLessThan(1e-12);
    expect(Math.abs(atBest.db)).toBeLessThan(1e-12);
  });

  test("the stability limit equals 2 / λmax from numpy, and descent converges below it and diverges above", () => {
    const limit = maxStableRate(x);
    close(limit, F.maxStableRate);
    expect(limit).toBeGreaterThan(GD_RATE.min);
    expect(limit).toBeLessThan(GD_RATE.max);
    const start = lineLoss(x, y, 0, 0);
    const kind = (rate, steps) => {
      const run = gdRun(x, y, { w: 0, b: 0 }, rate, steps);
      return describeDescent(run.losses, start, F.bestLoss, run.overflow);
    };
    expect(kind(0.3, 30)).toBe("converged");
    expect(kind(limit * 0.98, 1000)).toBe("converged");
    expect(kind(limit * 1.02, 3)).toBe("diverged");
    expect(kind(1, 5)).toBe("diverged");
    expect(kind(0.01, 40)).toBe("crawling");
    expect(kind(0.1, 3)).toBe("descending");
    expect(describeDescent([], start, F.bestLoss)).toBe("start");
    expect(describeDescent([1], start, F.bestLoss, true)).toBe("diverged");
    // Far above the limit the numbers overflow: the run stops and says so instead of giving NaN.
    const wild = gdRun(x, y, { w: 0, b: 0 }, 1, MAX_GD_STEPS);
    expect(wild.overflow).toBe(true);
    expect(wild.losses.every(Number.isFinite)).toBe(true);
    expect(GD_STEP_CAP).toBeLessThanOrEqual(MAX_GD_STEPS);
  });

  test("regression metrics equal scikit-learn", () => {
    const line = fitLine(x, y);
    const m = regressionMetrics(y, x.map((v) => line.slope * v + line.intercept));
    for (const key of ["mae", "mse", "rmse", "r2"]) close(m[key], F.metrics[key]);
    expect(regressionMetrics([1, 2, 3], [1, 2, 3])).toEqual({ mae: 0, mse: 0, rmse: 0, r2: 1 });
    expect(regressionMetrics([1, 2, 3], [2, 2, 2]).r2).toBe(0);
    expect(code(() => regressionMetrics([2, 2], [1, 3]))).toBe("zero-variance");
    expect(code(() => regressionMetrics([1, 2], [1]))).toBe("bad-shape");
  });

  test("invalid input fails closed", () => {
    expect(code(() => fitLine([1], [1]))).toBe("too-few");
    expect(code(() => fitLine([2, 2, 2], [1, 2, 3]))).toBe("zero-variance");
    expect(code(() => fitLine([1, 2], [1, NaN]))).toBe("not-finite");
    expect(code(() => fitLine([], []))).toBe("empty");
    expect(code(() => lineLoss([1, 2], [1], 0, 0))).toBe("bad-shape");
    expect(code(() => gdStep(x, y, { w: 0, b: 0 }, 0))).toBe("bad-rate");
    expect(code(() => gdStep(x, y, { w: 0, b: 0 }, NaN))).toBe("bad-rate");
    expect(code(() => gdRun(x, y, { w: 0, b: 0 }, 0.1, MAX_GD_STEPS + 1))).toBe("bad-steps");
    expect(code(() => gdRun(x, y, { w: 0, b: 0 }, 0.1, 0))).toBe("bad-steps");
    expect(code(() => gdRun(x, y, { w: NaN, b: 0 }, 0.1, 1))).toBe("not-finite");
  });
});

test.describe("scaling, a learned threshold and k-nearest neighbours", () => {
  test("scaling equals StandardScaler and MinMaxScaler, and changes the 3-NN answer", () => {
    const { X, y, query } = DATA.scaling;
    for (const method of ["none", "standard", "minmax"]) {
      const scale = makeScaler(X, method);
      const f = FIX.scaling[method];
      closeAll(scale(query), f.query);
      const result = knnPredict(X.map(scale), y, scale(query), 3);
      expect(result.label).toBe(f.label);
      expect(result.neighbours.map((n) => n.index)).toEqual(f.neighbours);
      closeAll(result.neighbours.map((n) => n.distance), f.distances);
    }
    expect(FIX.scaling.none.label).toBe(0);
    expect(FIX.scaling.standard.label).toBe(1);
    const stats = columnStats([[1, 10], [3, 30]]);
    expect(stats.mean).toEqual([2, 20]);
    expect(stats.std).toEqual([1, 10]); // population standard deviation (n in the denominator)
    expect(code(() => makeScaler([[1, 5], [1, 6]], "standard"))).toBe("zero-variance");
    expect(code(() => makeScaler([[1, 5], [1, 6]], "minmax"))).toBe("zero-variance");
    expect(code(() => makeScaler(X, "robust"))).toBe("bad-method");
  });

  test("the learned threshold equals a brute-force search", () => {
    const { x, y } = DATA.threshold;
    const best = bestThreshold(x, y);
    close(best.threshold, FIX.threshold.threshold);
    close(best.accuracy, FIX.threshold.accuracy);
    expect(thresholdAccuracy(x, y, 17)).toBeLessThan(best.accuracy);
    expect(code(() => bestThreshold([3, 3], [0, 1]))).toBe("zero-variance");
    expect(code(() => bestThreshold([3], [0]))).toBe("too-few");
  });

  test("k-NN predictions and votes equal scikit-learn on a grid, for odd and even k", () => {
    const { X, y } = DATA.moons;
    for (const k of [1, 3, 4, 5, 15, 25]) {
      const labels = [];
      const votes = [];
      for (const q of FIX.knn.grid) {
        const r = knnPredict(X, y, q, k);
        labels.push(r.label);
        votes.push(r.votes[1]);
        expect(r.votes[0] + r.votes[1]).toBe(k);
      }
      expect(votes, `votes for k=${k}`).toEqual(FIX.knn.votes[String(k)]);
      expect(labels, `labels for k=${k}`).toEqual(FIX.knn.labels[String(k)]);
    }
    // k = 4 really has tied votes in the grid, and they go to class 0.
    expect(FIX.knn.votes["4"].some((v) => v === 2)).toBe(true);
    const tie = knnPredict([[0, 0], [2, 0]], [1, 0], [1, 0], 2);
    expect(tie).toMatchObject({ label: 0, tie: true, votes: [1, 1] });
    expect(knnPredict([[0, 0], [2, 0], [0.1, 0]], [1, 0, 1], [0, 0], 1).neighbours[0]).toEqual({ index: 0, distance: 0 });
  });

  test("k-NN refuses invalid k, labels and points", () => {
    const { X, y } = DATA.moons;
    expect(code(() => knnPredict(X, y, [0, 0], 0))).toBe("bad-k");
    expect(code(() => knnPredict(X, y, [0, 0], MAX_K + 1))).toBe("bad-k");
    expect(code(() => knnPredict(X, y, [0, 0], 2.5))).toBe("bad-k");
    expect(code(() => knnPredict(X.slice(0, 3), y.slice(0, 3), [0, 0], 4))).toBe("bad-k");
    expect(code(() => knnPredict(X, y, [0, NaN], 3))).toBe("not-finite");
    expect(code(() => knnPredict(X, y.map(() => 2), [0, 0], 3))).toBe("bad-labels");
    expect(code(() => knnPredict(X, y.slice(1), [0, 0], 3))).toBe("bad-shape");
    expect(code(() => knnPredict([], [], [0, 0], 1))).toBe("empty");
  });
});

test.describe("logistic regression", () => {
  const { X, y } = DATA.blobs;
  const F = FIX.logistic;

  test("sigmoid and log loss are right and stable", () => {
    expect(sigmoid(0)).toBe(0.5);
    close(sigmoid(2), 1 / (1 + Math.exp(-2)));
    close(sigmoid(-2) + sigmoid(2), 1);
    expect(sigmoid(1000)).toBe(1);
    expect(sigmoid(-1000)).toBe(0);
    close(logLoss([1, 0], [0.5, 0.5]), Math.log(2));
    close(logLoss([1], [0.01]), -Math.log(0.01));
    expect(Number.isFinite(logLoss([1, 0], [0, 1]))).toBe(true);
    expect(code(() => logLoss([1, 2], [0.5, 0.5]))).toBe("bad-labels");
    expect(code(() => logLoss([1], [NaN]))).toBe("not-finite");
  });

  test("gradient, loss and 100 steps equal the numpy replica", () => {
    const zero = { w: [0, 0], b: 0 };
    const g = logisticGradient(X, y, zero);
    closeAll(g.w, F.gradientAtZero.w);
    close(g.b, F.gradientAtZero.b);
    close(logisticScore(X, y, zero).loss, F.lossAtZero);
    const after = logisticTrain(X, y, zero, 0.5, 100);
    closeAll(after.w, F.after100.w);
    close(after.b, F.after100.b);
    close(logisticScore(X, y, after).loss, F.after100.loss);
  });

  test("long training reaches scikit-learn's optimum (weights within 1e-4, loss within 1e-9)", () => {
    let model = { w: [0, 0], b: 0 };
    for (let i = 0; i < 10; i += 1) model = logisticTrain(X, y, model, 0.5, MAX_LOGISTIC_STEPS);
    closeAll(model.w, F.optimum.w, 1e-4);
    close(model.b, F.optimum.b, 1e-4);
    const score = logisticScore(X, y, model);
    close(score.loss, F.optimum.loss);
    close(score.accuracy, F.accuracyAtOptimum);
    // The constants the demo shows as its target are those of the fixture.
    closeAll([...LOGISTIC_OPTIMUM.w], F.optimum.w, 1e-6);
    close(LOGISTIC_OPTIMUM.b, F.optimum.b, 1e-6);
    close(LOGISTIC_OPTIMUM.loss, F.optimum.loss, 1e-6);
  });

  test("caps, invalid input and the boundary", () => {
    const zero = { w: [0, 0], b: 0 };
    expect(code(() => logisticTrain(X, y, zero, 0.5, MAX_LOGISTIC_STEPS + 1))).toBe("bad-steps");
    expect(code(() => logisticTrain(X, y, zero, 0, 1))).toBe("bad-rate");
    expect(code(() => logisticTrain(X, y, zero, 1000, 1))).toBe("bad-rate");
    expect(code(() => logisticTrain(X, y, { w: [NaN, 0], b: 0 }, 0.5, 1))).toBe("not-finite");
    expect(boundarySegment(zero, [-1, 1], [-1, 1])).toBeNull();
    expect(boundarySegment({ w: [1, 0], b: 0 }, [-1, 1], [-2, 2])).toEqual([[0, -2], [0, 2]]);
    expect(boundarySegment({ w: [1, 1], b: -100 }, [-1, 1], [-1, 1])).toBeNull();
    const seg = boundarySegment({ w: [1, 1], b: 0 }, [-1, 1], [-1, 1]);
    for (const p of seg) close(p[0] + p[1], 0);
  });
});

test.describe("decision tree", () => {
  const train = DATA.treeTrain;
  const testSet = DATA.treeTest;
  const F = FIX.tree;
  const tree = growTree(train.X, train.y, MAX_DEPTH);

  test("Gini impurity and entropy", () => {
    for (const row of F.impurities) {
      close(gini(row.counts), row.gini);
      close(entropy(row.counts), row.entropy);
    }
    expect(gini([5, 5])).toBe(0.5);
    expect(gini([7, 0])).toBe(0);
    expect(entropy([4, 4])).toBe(1);
    expect(entropy([0, 3])).toBe(0);
    close(gini([9, 1]), 0.18);
    expect(code(() => gini([0, 0]))).toBe("empty");
    expect(code(() => entropy([0, 0]))).toBe("empty");
  });

  test("the root split equals scikit-learn's", () => {
    const split = bestSplit(train.X, train.y, train.X.map((_, i) => i));
    expect(split.feature).toBe(F.root.feature);
    close(split.threshold, F.root.threshold, 1e-6); // scikit-learn stores thresholds as 32-bit floats
    close(split.parent, F.root.impurity);
    close(split.impurity, F.root.weightedChildImpurity);
    expect(tree.feature).toBe(F.root.feature);
  });

  test("accuracy by depth equals the plain numpy tree at every depth and scikit-learn where it has no ties", () => {
    const accTrain = accuracyByDepth(tree, train.X, train.y, MAX_DEPTH);
    const accTest = accuracyByDepth(tree, testSet.X, testSet.y, MAX_DEPTH);
    closeAll(accTrain, F.plainTrain);
    closeAll(accTest, F.plainTest);
    let stable = 0;
    F.stable.forEach((isStable, depth) => {
      if (!isStable) return;
      stable += 1;
      close(accTrain[depth], F.train[depth]);
      close(accTest[depth], F.test[depth]);
      expect(leafCount(tree, depth)).toBe(F.leaves[depth]);
    });
    expect(stable).toBeGreaterThanOrEqual(5);
    // The lesson of the demo: training accuracy never falls with depth, test accuracy peaks and falls.
    for (let d = 1; d <= MAX_DEPTH; d += 1) expect(accTrain[d]).toBeGreaterThanOrEqual(accTrain[d - 1]);
    const best = accTest.indexOf(Math.max(...accTest));
    expect(best).toBe(4);
    expect(accTest[MAX_DEPTH]).toBeLessThan(accTest[best]);
    // A tree grown to depth d is the deep tree read at depth d.
    const shallow = growTree(train.X, train.y, 3);
    for (const p of testSet.X) expect(treePredict(shallow, p)).toBe(treePredict(tree, p, 3));
  });

  test("regions tile the box and agree with the predictions", () => {
    for (const depth of [0, 1, 4, MAX_DEPTH]) {
      const boxes = treeRegions(tree, depth, [0, 10], [0, 10]);
      expect(boxes.length).toBe(leafCount(tree, depth));
      close(boxes.reduce((s, b) => s + (b.x1 - b.x0) * (b.y1 - b.y0), 0), 100);
      for (const b of boxes) {
        if (b.x1 - b.x0 < 1e-9 || b.y1 - b.y0 < 1e-9) continue;
        expect(treePredict(tree, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], depth)).toBe(b.label);
      }
    }
  });

  test("edge cases and invalid input", () => {
    const pure = growTree([[0, 0], [1, 1]], [1, 1], 3);
    expect(pure).toMatchObject({ leaf: true, label: 1, counts: [0, 2] });
    const same = growTree([[1, 1], [1, 1]], [0, 1], 3);
    expect(same).toMatchObject({ leaf: true, label: 0 }); // identical points cannot be split; a tie goes to class 0
    expect(bestSplit([[1, 1], [1, 1]], [0, 1], [0, 1])).toBeNull();
    expect(code(() => growTree(train.X, train.y, MAX_DEPTH + 1))).toBe("bad-depth");
    expect(code(() => growTree(train.X, train.y, -1))).toBe("bad-depth");
    expect(code(() => growTree([], [], 1))).toBe("empty");
    expect(code(() => growTree([[0, NaN]], [0], 1))).toBe("not-finite");
    expect(code(() => growTree([[0, 0]], [3], 1))).toBe("bad-labels");
  });
});

test.describe("evaluation metrics", () => {
  const { scores, labels } = DATA.scored;
  const F = FIX.scored;

  test("confusion matrix and metrics equal scikit-learn at several thresholds", () => {
    for (const [t, f] of Object.entries(F.at)) {
      const m = confusion(scores, labels, Number(t));
      expect(m).toEqual({ tp: f.tp, fp: f.fp, tn: f.tn, fn: f.fn });
      const k = classMetrics(m);
      for (const key of ["accuracy", "precision", "recall", "f1", "fpr"]) {
        if (f[key] === null) expect(k[key], `${key} at ${t}`).toBeNull();
        else close(k[key], f[key]);
      }
    }
  });

  test("threshold extremes and undefined ratios", () => {
    const all = classMetrics(confusion(scores, labels, 0));
    expect(all).toMatchObject({ recall: 1, fpr: 1, precision: 0.5 });
    const none = classMetrics(confusion(scores, labels, 1.01));
    expect(none).toMatchObject({ recall: 0, fpr: 0, precision: null, accuracy: 0.5 });
    expect(classMetrics({ tp: 0, fp: 0, tn: 5, fn: 0 })).toMatchObject({ precision: null, recall: null, f1: null, accuracy: 1 });
    expect(classMetrics({ tp: 30, fp: 10, tn: 0, fn: 20 }).precision).toBe(0.75); // the quiz question
    expect(classMetrics({ tp: 30, fp: 10, tn: 0, fn: 20 }).recall).toBe(0.6);
    close(classMetrics({ tp: 30, fp: 10, tn: 0, fn: 20 }).f1, 2 / 3);
    expect(code(() => classMetrics({ tp: 0, fp: 0, tn: 0, fn: 0 }))).toBe("empty");
    expect(code(() => classMetrics({ tp: -1, fp: 0, tn: 1, fn: 0 }))).toBe("bad-counts");
    expect(code(() => confusion(scores, labels, NaN))).toBe("bad-threshold");
    expect(accuracy([1, 0, 1], [1, 1, 1])).toBe(2 / 3);
    expect(code(() => accuracy([], []))).toBe("empty");
  });

  test("the ROC curve and AUC equal scikit-learn", () => {
    const roc = rocCurve(scores, labels);
    closeAll(roc.map((p) => p.fpr), F.fpr);
    closeAll(roc.map((p) => p.tpr), F.tpr);
    expect(roc[0].threshold).toBe(Infinity);
    closeAll(roc.slice(1).map((p) => p.threshold), F.thresholds.slice(1));
    close(auc(roc), F.auc);
    expect(auc(rocCurve([0.1, 0.2, 0.8, 0.9], [0, 0, 1, 1]))).toBe(1);
    expect(auc(rocCurve([0.9, 0.8, 0.2, 0.1], [0, 0, 1, 1]))).toBe(0);
    expect(auc(rocCurve([0.5, 0.5, 0.5, 0.5], [0, 1, 0, 1]))).toBe(0.5); // ties count as one half
    expect(code(() => rocCurve([0.1, 0.2], [1, 1]))).toBe("one-class");
    expect(code(() => rocCurve([], []))).toBe("empty");
    expect(code(() => auc([]))).toBe("empty");
  });

  test("k-fold splits equal scikit-learn's KFold", () => {
    for (const f of FIX.kfold) {
      const folds = kFold(f.n, f.k);
      expect(folds.map((x) => x.test)).toEqual(f.tests);
      for (const fold of folds) {
        expect(fold.test.length + fold.train.length).toBe(f.n);
        expect(fold.train.some((i) => fold.test.includes(i))).toBe(false);
      }
      expect(folds.flatMap((x) => x.test).sort((a, b) => a - b)).toEqual(Array.from({ length: f.n }, (_, i) => i));
    }
    expect(kFold(10, 3).map((f) => f.test.length)).toEqual([4, 3, 3]);
    expect(code(() => kFold(10, 1))).toBe("bad-k");
    expect(code(() => kFold(10, 11))).toBe("bad-k");
    expect(code(() => kFold(10, 2.5))).toBe("bad-k");
    expect(code(() => kFold(1, 2))).toBe("bad-n");
  });
});

test.describe("ridge regression", () => {
  const train = DATA.waveTrain;
  const testSet = DATA.waveTest;

  test("coefficients and errors equal scikit-learn for every strength on the slider", () => {
    expect(FIX.ridge.map((r) => r.lambda)).toEqual([...DEFAULTS.ridgeLambdas]);
    let previous = Infinity;
    for (const f of FIX.ridge) {
      const model = polyRidge(train.x, train.y, DEFAULTS.ridgeDegree, f.lambda);
      // Degree 9 without regularisation is badly conditioned: both solvers lose digits there,
      // so λ = 0 is compared to 1e-5 (relative to the largest coefficient), the others to 1e-8.
      const tol = f.lambda === 0 ? 1e-5 : 1e-8;
      const scale = Math.max(...f.coef.map(Math.abs));
      model.coef.forEach((w, i) => expect(Math.abs(w - f.coef[i]), `λ=${f.lambda} coef ${i}`).toBeLessThanOrEqual(tol * Math.max(1, scale)));
      close(model.intercept, f.intercept, tol * 10);
      const mse = (set) => regressionMetrics(set.y, set.x.map((v) => polyPredict(model, v))).mse;
      close(mse(train), f.trainMse, tol * 10);
      close(mse(testSet), f.testMse, f.lambda === 0 ? 1e-4 : 1e-7);
      const largest = Math.max(...model.coef.map(Math.abs));
      expect(largest).toBeLessThan(previous); // a stronger penalty shrinks the largest coefficient
      previous = largest;
    }
  });

  test("small exact cases, and invalid input", () => {
    const exact = ridgeFit([[0], [1], [2]], [1, 3, 5], 0);
    close(exact.coef[0], 2);
    close(exact.intercept, 1);
    // One centred feature: w = Sxy / (Sxx + λ) = 4 / (2 + 2) = 1; the intercept keeps the means.
    const shrunk = ridgeFit([[0], [1], [2]], [1, 3, 5], 2);
    close(shrunk.coef[0], 1);
    close(shrunk.intercept, 2);
    expect(polyRow(2, 4)).toEqual([2, 4, 8, 16]);
    expect(polyPredict({ intercept: 1, coef: [2, 3] }, 2)).toBe(17);
    closeAll(solveLinear([[2, 1], [1, 3]], [3, 5]), [0.8, 1.4]);
    expect(code(() => solveLinear([[1, 2], [2, 4]], [1, 2]))).toBe("singular");
    expect(code(() => polyRidge(train.x, train.y, 9, -1))).toBe("bad-lambda");
    expect(code(() => polyRidge(train.x, train.y, 9, NaN))).toBe("bad-lambda");
    expect(code(() => polyRidge(train.x, train.y, 0, 1))).toBe("bad-degree");
    expect(code(() => polyRidge(train.x, train.y, 13, 1))).toBe("bad-degree");
    expect(code(() => polyRidge([1], [1], 2, 1))).toBe("too-few");
    expect(code(() => polyRidge([1, 1, 1], [1, 2, 3], 1, 0))).toBe("singular");
  });
});

test.describe("k-means and PCA", () => {
  const X = DATA.clusters.X;
  const F = FIX.kmeans;
  const start = initCentroids(X, 3, DEFAULTS.kmeansSeed);

  test("one step by hand and the final result equal numpy and scikit-learn from the same start", () => {
    const labels = assignClusters(X, start);
    expect(labels).toEqual(F.firstLabels);
    close(inertia(X, labels, start), F.firstInertia);
    const moved = updateCentroids(X, labels, start);
    moved.forEach((c, i) => closeAll(c, F.firstCentroids[i]));
    const run = kmeansRun(X, start);
    expect(run.converged).toBe(true);
    expect(run.labels).toEqual(F.labels);
    run.centroids.forEach((c, i) => closeAll(c, F.centroids[i]));
    close(run.inertia, F.inertia);
    expect(run.iterations).toBeGreaterThan(2); // the default start takes several visible steps
    closeAll(elbow(X, 8, DEFAULTS.kmeansSeed).map((e) => e.inertia), F.elbow);
  });

  test("starts are seeded, distinct and capped; an empty cluster keeps its centroid", () => {
    expect(initCentroids(X, 3, 7)).toEqual(initCentroids(X, 3, 7));
    expect(initCentroids(X, 3, 7)).not.toEqual(initCentroids(X, 3, 8));
    const six = initCentroids(X, 6, 3);
    expect(new Set(six.map((c) => c.join())).size).toBe(6);
    expect(code(() => initCentroids(X, 0, 1))).toBe("bad-k");
    expect(code(() => initCentroids(X, 9, 1))).toBe("bad-k");
    expect(code(() => initCentroids([[1, 1], [1, 1]], 2, 1))).toBe("bad-k");
    expect(code(() => initCentroids(X, 3, -1))).toBe("other: bad-seed");
    expect(updateCentroids([[0, 0], [2, 0]], [0, 0], [[1, 1], [9, 9]])).toEqual([[1, 0], [9, 9]]);
    const capped = kmeansRun(X, start, 1);
    expect(capped).toMatchObject({ iterations: 1, converged: false });
    expect(code(() => kmeansRun(X, start, MAX_KMEANS_ITERATIONS + 1))).toBe("bad-steps");
    expect(assignClusters([[0, 0]], [[1, 0], [-1, 0]])).toEqual([0]); // a tie goes to the lowest index
  });

  test("the principal axis, variances and ratio equal scikit-learn's PCA", () => {
    for (const f of FIX.pca) {
      const p = pca2(rotatePoints(DATA.cloud.X, f.angle));
      closeAll(p.axis, f.axis, 1e-8);
      closeAll(p.values, f.values);
      close(p.ratio, f.ratio);
      closeAll(p.mean, f.mean);
      closeAll(p.covariance, f.covariance);
      close(Math.hypot(...p.axis), 1);
    }
    expect(pca2([[0, 0], [1, 1], [2, 2]])).toMatchObject({ angle: 45, ratio: 1 });
    expect(pca2([[0, 0], [0, 2]]).axis).toEqual([0, 1]);
    expect(pca2([[0, 0], [3, 0]]).axis).toEqual([1, 0]);
    expect(code(() => pca2([[1, 1], [1, 1]]))).toBe("zero-variance");
    expect(code(() => pca2([[1, 1]]))).toBe("too-few");
    expect(code(() => rotatePoints([[1, 1]], NaN))).toBe("not-finite");
  });
});

test.describe("the tiny neural network", () => {
  test("backpropagation equals the numerical gradient (independent numpy check and its own)", () => {
    for (const name of ["xor", "circles"]) {
      const F = FIX.network[name];
      const { X, y } = DATA[name];
      const net = initNetwork(DEFAULTS.networkSeed + (name === "xor" ? 0 : 1));
      close(networkLoss(net, X, y), F.startLoss);
      const g = flatten(gradients(net, X, y));
      expect(g.length).toBe(17);
      closeAll(g, F.analyticGradient);
      g.forEach((v, i) => expect(Math.abs(v - F.numericGradient[i]), `parameter ${i}`).toBeLessThan(1e-7));
      numericGradient(net, X, y).forEach((v, i) => expect(Math.abs(v - g[i])).toBeLessThan(1e-7));
      const run = trainEpochs(net, X, y, 0.5, 50);
      closeAll(run.losses, F.lossesAfter50);
      closeAll(flatten(run.net), F.paramsAfter50);
    }
  });

  test("the worked example equals an independent calculation", () => {
    const w = workedExample();
    const F = FIX.worked;
    close(w.h, F.h);
    close(w.p, F.p);
    close(w.loss, F.loss);
    for (const key of ["dw1", "db1", "dw2", "db2"]) expect(Math.abs(w[key] - F[key]), key).toBeLessThan(1e-8);
    expect(w.nextLoss).toBeLessThan(w.loss);
    close(w.next.w2, -1.2 - 0.5 * w.dw2);
  });

  test("from the default seed the network reaches a low loss on XOR well inside the demo's cap", () => {
    let net = initNetwork(DEFAULTS.networkSeed);
    const { X, y } = DATA.xor;
    let epochs = 0;
    let loss = networkLoss(net, X, y);
    while (loss > NN_TARGET_LOSS && epochs < NN_EPOCH_CAP) {
      const run = trainEpochs(net, X, y, 0.5, 10);
      net = run.net;
      loss = run.losses[9];
      epochs += 10;
    }
    expect(loss).toBeLessThanOrEqual(NN_TARGET_LOSS);
    expect(epochs).toBeLessThan(NN_EPOCH_CAP / 5);
    expect(networkAccuracy(net, X, y)).toBe(1);
    const p = forward(net, [1, -1]).p;
    expect(p).toBeGreaterThan(0.9);
  });

  test("seeded start, caps and invalid input", () => {
    expect(initNetwork(3)).toEqual(initNetwork(3));
    expect(initNetwork(3)).not.toEqual(initNetwork(4));
    const net = initNetwork(1);
    const { X, y } = DATA.xor;
    expect(code(() => trainEpochs(net, X, y, 0.5, MAX_EPOCHS_PER_CALL + 1))).toBe("bad-steps");
    expect(code(() => trainEpochs(net, X, y, 0, 1))).toBe("bad-rate");
    expect(code(() => trainEpochs(net, X, y, 11, 1))).toBe("bad-rate");
    expect(code(() => trainEpochs({ ...net, b2: NaN }, X, y, 0.5, 1))).toBe("not-finite");
    expect(code(() => trainEpochs({ ...net, w2: [1] }, X, y, 0.5, 1))).toBe("bad-shape");
    expect(code(() => trainEpochs(net, [[0, NaN]], [1], 0.5, 1))).toBe("not-finite");
    expect(code(() => initNetwork(1, 99))).toBe("bad-shape");
    expect(parseSeed("42")).toBe(42);
    expect(parseSeed(" 7 ")).toBe(7);
    expect(parseSeed(String(MAX_DEMO_SEED))).toBe(MAX_DEMO_SEED);
    for (const bad of ["", "-1", "1.5", "1e3", "12345", "abc", "<img src=x onerror=alert(1)>", null, 5]) expect(parseSeed(bad)).toBeNull();
  });
});

test.describe("URL hash and stored progress", () => {
  test("valid hashes are read and written back", () => {
    expect(parseHash("")).toEqual({ state: defaultState(), ignored: [] });
    expect(parseHash("#m=knn&k=7")).toEqual({ state: { page: "knn", settings: { k: 7 }, q: "" }, ignored: [] });
    expect(parseHash("#m=gd&lr=0.35").state.settings).toEqual({ lr: 0.35 });
    expect(parseHash("#m=glossary&q=%C3%B6ver").state.q).toBe("över");
    for (const page of PAGES) {
      const state = { ...defaultState(), page };
      expect(parseHash(`#${formatHash(state)}`)).toEqual({ state, ignored: [] });
    }
    expect(formatHash({ page: "trees", settings: { depth: 4, k: 3 }, q: "x" })).toBe("m=trees&depth=4");
    expect(formatHash({ page: "glossary", settings: {}, q: "å b" })).toBe("m=glossary&q=%C3%A5%20b");
    expect(Object.keys(SETTINGS).sort()).toEqual(["depth", "k", "lambda", "lr", "t"]);
  });

  test("invalid parts are ignored and reported, never used", () => {
    const cases = ["#m=nope", "#m=knn&k=0", "#m=knn&k=26", "#m=knn&k=2.5", "#m=knn&k=1e1", "#m=gd&lr=5", "#m=gd&lr=abc", "#m=gd&lr=0.001", "#m=trees&depth=9", "#m=eval&t=1.5", "#m=regularisation&lambda=8", "#x=1", "#m=knn&k=3&k=4", "#m=%E0%A4%A", "#m", "#m=intro&q=a", "#m=intro&k=3", "#m=glossary&q=%00"];
    for (const hash of cases) {
      const { state, ignored } = parseHash(hash);
      expect(ignored.length, hash).toBeGreaterThan(0);
      expect(PAGES).toContain(state.page);
      for (const [key, value] of Object.entries(state.settings)) expect(SETTINGS[key].parse(String(value))).toBe(value);
    }
    expect(parseHash("#m=knn&k=3&k=4").state.settings).toEqual({ k: 3 });
    const long = parseHash(`#m=knn&q=${"a".repeat(MAX_HASH)}`);
    expect(long.state).toEqual(defaultState());
    expect(long.ignored[0].length).toBeLessThan(30);
    const script = parseHash("#m=<img src=x onerror=alert(1)>");
    expect(script.state.page).toBe("intro");
    expect(script.ignored[0].length).toBeLessThanOrEqual(25);
    expect(parseQuery("a".repeat(41))).toBeNull();
    expect(parseQuery(5)).toBeNull();
  });

  test("stored progress is validated; corrupt data is reported, unknown ids are dropped", () => {
    expect(parseProgress(null)).toEqual({ status: "none", progress: emptyProgress() });
    const good = { v: 1, done: ["gd", "intro", "ghost"], quiz: { intro: [1, null, 0], ghost: [1] }, checklist: ["numpy", "nope"] };
    expect(parseProgress(JSON.stringify(good))).toEqual({ status: "ok", progress: { done: ["intro", "gd"], quiz: { intro: [1, null, 0] }, checklist: ["numpy"] } });
    const corrupt = ["", "{", "null", "[]", "42", '{"v":2,"done":[],"quiz":{},"checklist":[]}', '{"v":1,"done":"intro","quiz":{},"checklist":[]}', '{"v":1,"done":[1],"quiz":{},"checklist":[]}', '{"v":1,"done":[],"quiz":{"intro":[9,0,0]},"checklist":[]}', '{"v":1,"done":[],"quiz":{"intro":[0]},"checklist":[]}', '{"v":1,"done":[],"quiz":{"intro":"x"},"checklist":[]}', '{"v":1,"done":[],"quiz":[],"checklist":[]}', "x".repeat(30000), 5];
    for (const raw of corrupt) expect(parseProgress(raw), String(raw).slice(0, 40)).toEqual({ status: "corrupt", progress: emptyProgress() });
    const progress = { done: ["gd"], quiz: { eval: [2, 1, null, 0] }, checklist: ["share", "python"] };
    expect(parseProgress(serialiseProgress(progress)).progress).toEqual({ done: ["gd"], quiz: { eval: [2, 1, null, 0] }, checklist: ["python", "share"] });
    expect(quizScore(progress, "eval")).toEqual({ right: 2, answered: 3, total: 4 });
    expect(quizScore(progress, "intro")).toEqual({ right: 0, answered: 0, total: 3 });
    const total = Object.values(QUIZ).reduce((s, q) => s + q.length, 0);
    expect(summarise(progress)).toEqual({ done: 1, modules: 12, right: 2, total, checklist: 2, checklistTotal: CHECKLIST.length });
    expect(Object.values(KEYS).every((k) => k.startsWith(`${NS}.`))).toBe(true);
    expect(NS).toBe("sites.learn-machine-learning");
  });
});

test.describe("text, quiz, glossary and examples", () => {
  const shape = (value) => {
    if (Array.isArray(value)) return value.map(shape);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
    return typeof value;
  };
  const strings = (value, path = "") => {
    if (typeof value === "string") return [[path, value]];
    if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${i}]`));
    if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => strings(v, `${path}.${k}`));
    return [];
  };
  const holes = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();

  test("every Swedish string has an English counterpart with the same placeholders", () => {
    expect(shape(SV)).toEqual(shape(EN));
    expect(shape(CONTENT_SV)).toEqual(shape(CONTENT_EN));
    for (const [sv, en] of [[SV, EN], [CONTENT_SV, CONTENT_EN]]) {
      const a = strings(sv);
      const b = new Map(strings(en));
      expect(a.length).toBe(b.size);
      for (const [path, text] of a) {
        expect(text.trim().length, path).toBeGreaterThan(0);
        expect(b.get(path).trim().length, path).toBeGreaterThan(0);
        expect(holes(text), path).toBe(holes(b.get(path)));
      }
    }
    expect(Object.keys(CONTENT_EN)).toEqual([...MODULES]);
    // Block kinds are code, not text: they must be identical.
    for (const id of MODULES) {
      CONTENT_EN[id].sections.forEach((section, i) => {
        expect(section.b.map((b) => b[0])).toEqual(CONTENT_SV[id].sections[i].b.map((b) => b[0]));
        for (const b of section.b) expect(["p", "f", "ul", "ol"]).toContain(b[0]);
      });
    }
  });

  test("the language is picked from a valid stored value, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en-GB"])).toBe("sv");
    expect(pickUiLang("xx", ["sv-SE", "en"])).toBe("sv");
    expect(pickUiLang(null, ["de", "fr"])).toBe("en");
    expect(pickUiLang(undefined, undefined)).toBe("en");
    expect(makeFormat("sv")(0.875, 3)).toBe("0,875");
    expect(makeFormat("en")(-0.5, 2)).toBe("-0.50");
    expect(makeFormat("sv")(-0.5, 1)).toBe("-0,5");
    expect(makeFormat("en")(NaN, 2)).toBe("–");
    expect(makeFormat("en")(12345.678, 1)).toBe("12345.7");
    expect(fill("a {x} {y}", { x: 1 })).toBe("a 1 {y}");
  });

  test("every module has a quiz of 2 to 4 questions with one right answer, in both languages", () => {
    expect(Object.keys(QUIZ)).toEqual([...MODULES]);
    for (const id of MODULES) {
      const key = QUIZ[id];
      expect(key.length).toBeGreaterThanOrEqual(2);
      expect(key.length).toBeLessThanOrEqual(4);
      for (const content of [CONTENT_EN, CONTENT_SV]) {
        const quiz = content[id].quiz;
        expect(quiz.length, id).toBe(key.length);
        quiz.forEach((q, i) => {
          expect(q.options.length, `${id} ${i}`).toBe(key[i][1]);
          expect(new Set(q.options).size).toBe(q.options.length);
          expect(Number.isInteger(key[i][0]) && key[i][0] >= 0 && key[i][0] < q.options.length).toBe(true);
          expect(q.explain.length).toBeGreaterThan(20);
        });
      }
      expect(CONTENT_EN[id].mistakes.length).toBeGreaterThanOrEqual(2);
    }
    // Spot checks that the key points at the intended option.
    expect(CONTENT_EN.eval.quiz[0].options[QUIZ.eval[0][0]]).toBe("0.75");
    expect(CONTENT_SV.eval.quiz[0].options[QUIZ.eval[0][0]]).toBe("0,75");
    expect(CONTENT_EN.trees.quiz[0].options[QUIZ.trees[0][0]]).toBe("0.5");
    expect(CONTENT_EN.gd.quiz[1].options[QUIZ.gd[1][0]]).toContain("too high");
    expect(CONTENT_SV.gd.quiz[1].options[QUIZ.gd[1][0]]).toContain("för hög");
  });

  test("demos, roadmap and links are complete", () => {
    for (const id of WITH_DEMO) expect(CONTENT_EN[id].demo.title.length).toBeGreaterThan(5);
    for (const id of MODULES.filter((m) => !WITH_DEMO.includes(m))) expect(CONTENT_EN[id].demo).toBeUndefined();
    expect(Object.keys(CONTENT_EN.next.roadmap.items)).toEqual([...CHECKLIST]);
    expect(Object.keys(CONTENT_EN.next.links.items)).toEqual(LINKS.map((l) => l.id));
    const hosts = LINKS.map((l) => new URL(l.url)).map((u) => {
      expect(u.protocol).toBe("https:");
      return u.hostname;
    });
    expect(hosts).toEqual(["scikit-learn.org", "numpy.org", "pytorch.org", "www.tensorflow.org", "www.kaggle.com", "docs.python.org"]);
  });

  test("the glossary has 50+ unique terms in both languages and a search that ignores accents", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(50);
    expect(new Set(GLOSSARY.map((e) => e.id)).size).toBe(GLOSSARY.length);
    for (const lang of ["en", "sv"]) {
      expect(new Set(GLOSSARY.map((e) => e[lang][0])).size).toBe(GLOSSARY.length);
      for (const e of GLOSSARY) {
        expect(e[lang][0].length).toBeGreaterThan(1);
        expect(e[lang][1].length).toBeGreaterThan(10);
      }
    }
    expect(fold("Överanpassning ÅÄÖ é")).toBe("overanpassning aao e");
    expect(searchGlossary(GLOSSARY, "overanpassning").map((e) => e.id)).toContain("overfitting");
    expect(searchGlossary(GLOSSARY, "ÖVERANPASSNING").map((e) => e.id)).toContain("overfitting");
    expect(searchGlossary(GLOSSARY, "gradient descent").map((e) => e.id)).toContain("gradient-descent");
    expect(searchGlossary(GLOSSARY, "   ").length).toBe(GLOSSARY.length);
    expect(searchGlossary(GLOSSARY, "zzzz")).toEqual([]);
    expect(searchGlossary(GLOSSARY, "<img src=x>")).toEqual([]);
    const sorted = sortGlossary(GLOSSARY, "sv").map((e) => e.sv[0]);
    expect(sorted.indexOf("Överanpassning")).toBeGreaterThan(sorted.indexOf("Vikt")); // ö sorts last in Swedish
    expect(sortGlossary(GLOSSARY, "en")[0].en[0]).toBe("Accuracy");
  });

  test("the Python examples on the page are the files that were run, with output and versions", () => {
    expect(Object.keys(EXAMPLES.examples)).toEqual([...WITH_EXAMPLE]);
    const files = readdirSync(new URL("tests/examples/", SITE)).filter((n) => n.endsWith(".py")).map((n) => n.slice(0, -3)).sort();
    expect(files).toEqual([...WITH_EXAMPLE].sort());
    for (const id of WITH_EXAMPLE) {
      const example = EXAMPLES.examples[id];
      expect(example.code, id).toBe(read(`tests/examples/${id}.py`).replace(/\n+$/, ""));
      expect(example.output.trim().length, id).toBeGreaterThan(10);
      expect(example.code.split("\n").every((line) => line.length <= 110), `${id}: long line`).toBe(true);
      expect(CONTENT_EN[id].exampleIntro.length).toBeGreaterThan(20);
    }
    for (const id of MODULES.filter((m) => !WITH_EXAMPLE.includes(m))) expect(CONTENT_EN[id].exampleIntro).toBeUndefined();
    expect(Object.keys(EXAMPLES.versions)).toEqual(["python", "numpy", "scikit-learn"]);
    for (const v of Object.values(EXAMPLES.versions)) expect(v).toMatch(/^\d+\.\d+(\.\d+)?$/);
    expect(FIX.versions).toEqual(EXAMPLES.versions);
    // Output the course text relies on.
    expect(EXAMPLES.examples.gd.output).toContain("closed form: w = 1.4300, b = 1.0000");
    expect(EXAMPLES.examples.data.output).toContain("k-NN with scaling:    0.963");
  });

  test("the highlighter only cuts the text: the pieces join back to the source", () => {
    for (const id of WITH_EXAMPLE) {
      const tokens = tokenize(EXAMPLES.examples[id].code);
      expect(tokens.map((t) => t.text).join("")).toBe(EXAMPLES.examples[id].code);
      for (const t of tokens) expect(KINDS).toContain(t.kind);
    }
    const tokens = tokenize('x = f"{a:3d}" # note\nfor i in range(10): pass');
    expect(tokens.find((t) => t.kind === "string").text).toBe('f"{a:3d}"');
    expect(tokens.find((t) => t.kind === "comment").text).toBe("# note");
    expect(tokens.filter((t) => t.kind === "keyword").map((t) => t.text)).toEqual(["for", "in", "pass"]);
    expect(tokens.find((t) => t.kind === "function").text).toBe("range");
    expect(tokens.find((t) => t.kind === "number").text).toBe("10");
    expect(tokenize("<script>alert(1)</script>").map((t) => t.text).join("")).toBe("<script>alert(1)</script>");
    expect(tokenize('"unterminated').map((t) => t.text).join("")).toBe('"unterminated');
  });
});

test.describe("files", () => {
  test("every own script and style URL carries the current version token", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(40);
    for (const ref of refs) expect(ref.token, `${ref.file} → ${ref.target}`).toBe(token);
    const html = read("index.html");
    expect(html).toContain(`style.css?v=${token}`);
    expect(html).toContain(`app.js?v=${token}`);
    // Every script is reachable from app.js through imports.
    const targets = new Set(refs.map((r) => r.target.replace("./", "")));
    for (const name of assetFiles()) expect(targets.has(name), name).toBe(true);
  });

  test("the scripts use no HTML injection, no eval, no network and no dialogs", () => {
    for (const name of assetFiles().filter((n) => n.endsWith(".js"))) {
      const text = read(name);
      for (const banned of [/innerHTML/, /outerHTML/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new\s+Function/, /\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /sendBeacon/, /window\.(confirm|alert|prompt)/, /\bconfirm\s*\(/, /scroll-behavior|scrollBehavior|behavior:\s*"smooth"/]) {
        expect(banned.test(text), `${name}: ${banned}`).toBe(false);
      }
    }
    const html = read("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).not.toMatch(/style=|<style|onclick=|onload=/);
    expect(read("style.css")).not.toMatch(/scroll-behavior|@import|url\(/);
  });

  test("chart, text and code colours have enough contrast in light and dark", () => {
    const css = read("style.css");
    const vars = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/g)].map((m) => [m[1], m[2]]));
    const light = vars(css.slice(css.indexOf(":root {"), css.indexOf("@media (prefers-color-scheme: dark)")));
    const darkStart = css.indexOf("@media (prefers-color-scheme: dark)");
    const dark = { ...light, ...vars(css.slice(darkStart, css.indexOf("@media (pointer: coarse)"))) };
    const lum = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    expect(ratio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(Object.keys(dark).length).toBe(Object.keys(light).length);
    for (const [name, c] of [["light", light], ["dark", dark]]) {
      const atLeast = (fg, bg, min) => expect(ratio(c[fg], c[bg]), `${name}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(min);
      // Marks and lines: 3:1 against the plot and against both region tints.
      for (const mark of ["c0", "c1", "c2", "c3", "c4", "c5", "query"]) atLeast(mark, "plot-bg", 3);
      for (const mark of ["c0", "c1", "query"]) for (const region of ["r0", "r1"]) atLeast(mark, region, 3);
      atLeast("line-strong", "plot-bg", 3);
      atLeast("line-strong", "surface", 3);
      // Text: 4.5:1.
      for (const bg of ["bg", "surface", "surface-2"]) for (const fg of ["fg", "muted", "accent"]) atLeast(fg, bg, 4.5);
      atLeast("muted", "plot-bg", 4.5);
      atLeast("accent-fg", "accent", 4.5);
      atLeast("fg", "accent-soft", 4.5);
      atLeast("ok", "ok-bg", 4.5);
      atLeast("ok", "surface", 4.5);
      atLeast("bad", "bad-bg", 4.5);
      atLeast("bad", "surface", 4.5);
      atLeast("warn-fg", "warn-bg", 4.5);
      atLeast("plot-bg", "c1", 3); // the V in a validation cell
      for (const tok of ["code-fg", "tok-comment", "tok-string", "tok-number", "tok-keyword", "tok-function"]) atLeast(tok, "code-bg", 4.5);
    }
  });

  test("no file carries session links, addresses or tool names", () => {
    const names = [...assetFiles(), "index.html", "site.json", ...readdirSync(new URL("tests/", SITE)).filter((n) => /\.(mjs|py|json)$/.test(n)).map((n) => `tests/${n}`)];
    for (const name of names) {
      const text = read(name);
      expect(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(text), `${name}: e-mail address`).toBe(false);
      expect(/\/tmp\/|\/home\/|\/root\//.test(text), `${name}: local path`).toBe(false);
      expect(/session_[0-9A-Za-z]{6,}|sk-[A-Za-z0-9]{10,}/.test(text), `${name}: session or token`).toBe(false);
    }
  });
});
