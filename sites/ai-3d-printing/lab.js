// Toy self-driving lab: an "AI" proposes the next experiment, a robot prints and tests it,
// and the result updates the model. The AI is a tiny Bayesian optimiser (a Gaussian-process
// model with an upper-confidence-bound rule) over one made-up design parameter; the
// alternative is random choice. The hidden "toughness" curve is invented for the demo.

import { gaussian, makeRng } from "./rng.js";

export const STAGES = ["propose", "print", "test", "learn"];
export const GRID_POINTS = 101;
export const NOISE_SD = 0.03;
export const MAX_EXPERIMENTS = 30;
export const STRATEGIES = ["ai", "random"];
const LENGTH = 0.1;
const SIGNAL_VAR = 0.1;
const KAPPA = 2;

/** A hidden property curve: a broad local peak and a narrower, higher global one. */
export function makeMaterial(seed = 1) {
  const rng = makeRng(seed * 7919 + 13);
  const a = 0.15 + rng() * 0.3; // broad local peak
  let b = 0.55 + rng() * 0.35; // narrow global peak
  if (Math.abs(b - a) < 0.25) b = Math.min(0.95, a + 0.3);
  return { seed, peaks: [{ at: a, height: 0.35, width: 0.15 }, { at: b, height: 0.6, width: 0.07 }], base: 0.1 };
}

export function trueValue(material, x) {
  let v = material.base;
  for (const p of material.peaks) v += p.height * Math.exp(-(((x - p.at) / p.width) ** 2));
  return v;
}

export function bestPossible(material) {
  let best = -Infinity;
  for (let i = 0; i <= 1000; i += 1) best = Math.max(best, trueValue(material, i / 1000));
  return best;
}

const kernel = (a, b) => SIGNAL_VAR * Math.exp(-((a - b) ** 2) / (2 * LENGTH * LENGTH));

function cholesky(A) {
  const n = A.length;
  const L = A.map(() => new Float64Array(n));
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      let s = A[i][j];
      for (let k = 0; k < j; k += 1) s -= L[i][k] * L[j][k];
      if (i === j) L[i][i] = Math.sqrt(Math.max(s, 1e-12));
      else L[i][j] = s / L[j][j];
    }
  }
  return L;
}

function forward(L, b) {
  const y = new Float64Array(b.length);
  for (let i = 0; i < b.length; i += 1) {
    let s = b[i];
    for (let k = 0; k < i; k += 1) s -= L[i][k] * y[k];
    y[i] = s / L[i][i];
  }
  return y;
}

function backward(L, y) {
  const n = y.length;
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i -= 1) {
    let s = y[i];
    for (let k = i + 1; k < n; k += 1) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}

/** Gaussian-process posterior mean and standard deviation on a grid of x values. */
export function posterior(xs, ys, grid, noiseSd = NOISE_SD) {
  if (!xs.length) return { mean: grid.map(() => 0), sd: grid.map(() => Math.sqrt(SIGNAL_VAR)), offset: 0 };
  const offset = ys.reduce((a, b) => a + b, 0) / ys.length;
  const K = xs.map((a, i) => xs.map((b, j) => kernel(a, b) + (i === j ? noiseSd * noiseSd : 0)));
  const L = cholesky(K);
  const alpha = backward(L, forward(L, ys.map((y) => y - offset)));
  const mean = [];
  const sd = [];
  for (const g of grid) {
    const k = xs.map((x) => kernel(x, g));
    let m = offset;
    for (let i = 0; i < k.length; i += 1) m += k[i] * alpha[i];
    const v = forward(L, k);
    let var_ = SIGNAL_VAR;
    for (const vi of v) var_ -= vi * vi;
    mean.push(m);
    sd.push(Math.sqrt(Math.max(0, var_)));
  }
  return { mean, sd, offset };
}

export const GRID = Array.from({ length: GRID_POINTS }, (_, i) => i / (GRID_POINTS - 1));

/** Next experiment: the AI maximises mean + κ·sd (optimism under uncertainty). */
export function propose(strategy, experiments, rng) {
  if (strategy === "random" || experiments.length < 2) return Math.round(rng() * (GRID_POINTS - 1)) / (GRID_POINTS - 1);
  const { mean, sd } = posterior(
    experiments.map((e) => e.x),
    experiments.map((e) => e.y),
    GRID,
  );
  let best = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < GRID.length; i += 1) {
    const s = mean[i] + KAPPA * sd[i];
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  }
  return GRID[best];
}

export function createLab({ strategy = "ai", seed = 1 } = {}) {
  return {
    strategy: STRATEGIES.includes(strategy) ? strategy : "ai",
    seed,
    material: makeMaterial(seed),
    rng: makeRng(seed * 31 + 7),
    noise: makeRng(seed * 101 + 3),
    experiments: [],
    stage: 0, // index into STAGES of the NEXT stage to run
    pending: null,
  };
}

/** Advance one stage of the loop. Mutates and returns the lab. */
export function advance(lab) {
  if (lab.experiments.length >= MAX_EXPERIMENTS && lab.stage === 0) return lab;
  const stage = STAGES[lab.stage];
  if (stage === "propose") lab.pending = { x: propose(lab.strategy, lab.experiments, lab.rng) };
  else if (stage === "print") lab.pending.printed = true;
  else if (stage === "test") lab.pending.y = trueValue(lab.material, lab.pending.x) + gaussian(lab.noise) * NOISE_SD;
  else if (stage === "learn") {
    lab.experiments.push({ x: lab.pending.x, y: lab.pending.y });
    lab.pending = null;
  }
  lab.stage = (lab.stage + 1) % STAGES.length;
  return lab;
}

/** Run whole experiments (all four stages each). */
export function runExperiments(lab, count) {
  for (let i = 0; i < count * STAGES.length && lab.experiments.length < MAX_EXPERIMENTS; i += 1) {
    advance(lab);
    if (lab.stage === 0 && lab.experiments.length >= MAX_EXPERIMENTS) break;
  }
  return lab;
}

/** Best true value among the designs tried so far (what the lab would keep). */
export function bestFound(lab) {
  if (!lab.experiments.length) return null;
  let best = lab.experiments[0];
  for (const e of lab.experiments) if (e.y > best.y) best = e;
  return { x: best.x, measured: best.y, actual: trueValue(lab.material, best.x) };
}

/** Average share of the best possible value reached after `n` experiments, over many seeds. */
export function race(n = 10, runs = 40) {
  const out = {};
  for (const strategy of STRATEGIES) {
    let sum = 0;
    for (let seed = 1; seed <= runs; seed += 1) {
      const lab = runExperiments(createLab({ strategy, seed }), n);
      sum += bestFound(lab).actual / bestPossible(lab.material);
    }
    out[strategy] = sum / runs;
  }
  return out;
}
