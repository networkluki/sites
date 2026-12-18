// The preset data sets of the demos. Each is generated once from a fixed seed and rounded to two
// decimals, so the page, the tests and the independent Python check all see the same numbers.
import { makeRng } from "./rng.js?v=e2ef7af342";

const r2 = (v) => Math.round(v * 100) / 100;
const freeze = (o) => {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.values(o).forEach(freeze);
    Object.freeze(o);
  }
  return o;
};

/** Temperature at noon (°C) and whether the beach café had a busy day (1) or not (0). Invented. */
function threshold() {
  const x = [12, 14, 15, 16, 17, 18, 19, 20, 21, 21.5, 22, 23, 24, 25, 26, 27, 28, 30];
  const y = [0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1];
  return { x, y };
}

/**
 * Age (years) and monthly income (kronor) of twelve invented customers, and whether they bought
 * (1). The classes differ mostly by age, but income has much larger numbers.
 */
function scaling() {
  const X = [
    [24, 31000], [27, 29500], [31, 30500], [35, 30000], [29, 41000], [33, 47000],
    [52, 24000], [58, 38000], [61, 44000], [64, 22000], [55, 47500], [67, 36500],
  ];
  const y = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1];
  return { X, y, query: [57, 30200] };
}

/** y ≈ 1.4·x + 1 with noise: the line that gradient descent should find. */
function line(seed) {
  const rng = makeRng(seed);
  const x = [];
  const y = [];
  for (let i = 0; i < 20; i += 1) {
    const v = r2(-2.3 + rng.next() * 4.6);
    x.push(v);
    y.push(r2(1.4 * v + 1 + 0.6 * rng.normal()));
  }
  return { x, y };
}

/** Two overlapping Gaussian blobs (not perfectly separable, so the best weights are finite). */
function blobs(seed) {
  const rng = makeRng(seed);
  const X = [];
  const y = [];
  for (let i = 0; i < 60; i += 1) {
    const label = i % 2;
    const c = label === 1 ? [1, 0.8] : [-1, -0.8];
    X.push([r2(c[0] + rng.normal()), r2(c[1] + rng.normal())]);
    y.push(label);
  }
  return { X, y };
}

/** Two interleaved half-moons with noise: no straight line separates them. */
function moons(seed, n, noise) {
  const rng = makeRng(seed);
  const X = [];
  const y = [];
  for (let i = 0; i < n; i += 1) {
    const label = i % 2;
    const t = Math.PI * rng.next();
    const p = label === 0 ? [Math.cos(t), Math.sin(t)] : [1 - Math.cos(t), 0.5 - Math.sin(t)];
    X.push([r2(p[0] + noise * rng.normal()), r2(p[1] + noise * rng.normal())]);
    y.push(label);
  }
  return { X, y };
}

/** Class 1 inside a circle, class 0 outside, with some labels flipped (noise a deep tree memorises). */
function disc(seed, n, flip) {
  const rng = makeRng(seed);
  const X = [];
  const y = [];
  for (let i = 0; i < n; i += 1) {
    const p = [r2(rng.next() * 10), r2(rng.next() * 10)];
    let label = (p[0] - 5) ** 2 + (p[1] - 5) ** 2 < 9 ? 1 : 0;
    if (rng.next() < flip) label = 1 - label;
    X.push(p);
    y.push(label);
  }
  return { X, y };
}

/** Classifier scores between 0 and 1: positives tend to score higher, with overlap. */
function scored(seed) {
  const rng = makeRng(seed);
  const scores = [];
  const labels = [];
  for (let i = 0; i < 40; i += 1) {
    const label = i % 2;
    const s = (label === 1 ? 0.64 : 0.4) + 0.17 * rng.normal();
    scores.push(r2(Math.min(0.99, Math.max(0.01, s))));
    labels.push(label);
  }
  return { scores, labels };
}

/** y = sin(3x) + noise on [−1, 1]. */
function wave(seed, n) {
  const rng = makeRng(seed);
  const x = [];
  for (let i = 0; i < n; i += 1) x.push(r2(-1 + 2 * rng.next()));
  x.sort((a, b) => a - b);
  const y = x.map((v) => r2(Math.sin(3 * v) + 0.25 * rng.normal()));
  return { x, y };
}

/** XOR: class 1 when the two inputs have different signs. Four small clouds. */
function xor(seed) {
  const rng = makeRng(seed);
  const X = [];
  const y = [];
  const corners = [[-1, -1, 0], [1, 1, 0], [-1, 1, 1], [1, -1, 1]];
  for (let i = 0; i < 40; i += 1) {
    const [cx, cy, label] = corners[i % 4];
    X.push([r2(cx + 0.25 * rng.normal()), r2(cy + 0.25 * rng.normal())]);
    y.push(label);
  }
  return { X, y };
}

/** Class 1 in the middle, class 0 in a ring around it. */
function circles(seed) {
  const rng = makeRng(seed);
  const X = [];
  const y = [];
  for (let i = 0; i < 60; i += 1) {
    const label = i % 2;
    const angle = 2 * Math.PI * rng.next();
    const radius = label === 1 ? 0.55 * Math.sqrt(rng.next()) : 1.25 + 0.1 * rng.normal();
    X.push([r2(radius * Math.cos(angle)), r2(radius * Math.sin(angle))]);
    y.push(label);
  }
  return { X, y };
}

/** Three blobs without labels. */
function clusters(seed) {
  const rng = makeRng(seed);
  const centres = [[2.2, 2.4], [7.2, 3], [4.6, 7.4]];
  const X = [];
  for (let i = 0; i < 90; i += 1) {
    const c = centres[i % 3];
    X.push([r2(c[0] + 0.9 * rng.normal()), r2(c[1] + 0.9 * rng.normal())]);
  }
  return { X };
}

/** A long, thin cloud along the x axis; the PCA demo rotates it. */
function cloud(seed) {
  const rng = makeRng(seed);
  const X = [];
  for (let i = 0; i < 60; i += 1) X.push([r2(2 * rng.normal()), r2(0.6 * rng.normal())]);
  return { X };
}

export const DATA = freeze({
  threshold: threshold(),
  scaling: scaling(),
  line: line(11),
  blobs: blobs(7),
  moons: moons(21, 80, 0.2),
  treeTrain: disc(5, 120, 0.12),
  treeTest: disc(6, 80, 0.12),
  scored: scored(3),
  waveTrain: wave(8, 14),
  waveTest: wave(9, 30),
  xor: xor(2),
  circles: circles(4),
  clusters: clusters(13),
  cloud: cloud(17),
});

/** Default seeds and settings the demos start from (also used by the tests and the Python check). */
export const DEFAULTS = Object.freeze({
  networkSeed: 1,
  kmeansSeed: 39,
  ridgeDegree: 9,
  ridgeLambdas: Object.freeze([0, 0.0001, 0.001, 0.01, 0.1, 1, 10, 100]),
  treeDepth: 6,
});

/**
 * The weights with the lowest possible log loss on DATA.blobs, found by scikit-learn's
 * LogisticRegression without regularisation (see tests/verify-math.py; the unit tests compare
 * these numbers with the fixtures). The logistic demo shows the loss as the target to reach.
 */
export const LOGISTIC_OPTIMUM = Object.freeze({ w: Object.freeze([2.0110825, 2.3914423]), b: -0.4383529, loss: 0.1628215 });
