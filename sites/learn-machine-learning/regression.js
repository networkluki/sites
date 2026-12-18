// Linear regression (closed form and gradient descent), polynomial features and ridge regression.
// Pure functions; invalid input throws InputError (see check.js).
import { checkFinite, checkInt, checkPoints, checkVector, fail } from "./check.js?v=e2ef7af342";

export const MAX_GD_STEPS = 1000; // per call
export const MAX_DEGREE = 12;
export const MAX_LAMBDA = 1e6;

function checkXY(x, y) {
  checkVector(x);
  checkVector(y);
  if (x.length !== y.length) fail("bad-shape");
}

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

/** Least-squares line y = slope·x + intercept (closed form). Needs at least two different x. */
export function fitLine(x, y) {
  checkXY(x, y);
  if (x.length < 2) fail("too-few");
  const mx = mean(x);
  const my = mean(y);
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < x.length; i += 1) {
    sxx += (x[i] - mx) ** 2;
    sxy += (x[i] - mx) * (y[i] - my);
  }
  if (!(sxx > 0)) fail("zero-variance");
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx };
}

/** Mean squared error of the line w·x + b. */
export function lineLoss(x, y, w, b) {
  checkXY(x, y);
  let sum = 0;
  for (let i = 0; i < x.length; i += 1) sum += (w * x[i] + b - y[i]) ** 2;
  return sum / x.length;
}

/** Gradient of the mean squared error with respect to w and b. */
export function lineGradient(x, y, w, b) {
  checkXY(x, y);
  let dw = 0;
  let db = 0;
  for (let i = 0; i < x.length; i += 1) {
    const error = w * x[i] + b - y[i];
    dw += error * x[i];
    db += error;
  }
  return { dw: (2 * dw) / x.length, db: (2 * db) / x.length };
}

/** One step of gradient descent: move against the gradient, scaled by the learning rate. */
export function gdStep(x, y, state, rate) {
  checkFinite(rate, "bad-rate");
  if (rate <= 0) fail("bad-rate");
  const { dw, db } = lineGradient(x, y, state.w, state.b);
  return { w: state.w - rate * dw, b: state.b - rate * db };
}

/**
 * Runs up to `steps` steps (capped) and returns the states and losses after each. Stops early
 * when the numbers stop being finite: { states, losses, overflow }.
 */
export function gdRun(x, y, start, rate, steps) {
  checkInt(steps, 1, MAX_GD_STEPS, "bad-steps");
  checkFinite(start?.w);
  checkFinite(start?.b);
  const states = [];
  const losses = [];
  let state = { w: start.w, b: start.b };
  for (let i = 0; i < steps; i += 1) {
    const next = gdStep(x, y, state, rate);
    const loss = Number.isFinite(next.w) && Number.isFinite(next.b) ? lineLoss(x, y, next.w, next.b) : Infinity;
    if (!Number.isFinite(loss)) return { states, losses, overflow: true };
    state = next;
    states.push(state);
    losses.push(loss);
  }
  return { states, losses, overflow: false };
}

/**
 * The largest learning rate for which gradient descent on this data still converges: 2 / λmax,
 * where λmax is the largest eigenvalue of the Hessian (2/n)·[[Σx², Σx], [Σx, n]].
 */
export function maxStableRate(x) {
  checkVector(x);
  const n = x.length;
  const a = (2 * x.reduce((s, v) => s + v * v, 0)) / n;
  const b = (2 * x.reduce((s, v) => s + v, 0)) / n;
  const d = 2;
  const lambdaMax = (a + d) / 2 + Math.sqrt(((a - d) / 2) ** 2 + b * b);
  return 2 / lambdaMax;
}

/**
 * Describes a run from its losses: "diverged" (the loss went up, or overflowed: on this kind of
 * loss a step that goes up means every later step goes up too), "converged" (within 1e-6 of the
 * best possible loss), "crawling" (30 or more steps and still more than 1 % of the first gap
 * left) or "descending".
 */
export function describeDescent(losses, startLoss, bestLoss, overflow = false) {
  if (overflow) return "diverged";
  if (!losses.length) return "start";
  const last = losses[losses.length - 1];
  const before = losses.length > 1 ? losses[losses.length - 2] : startLoss;
  if (!Number.isFinite(last)) return "diverged";
  const gap = last - bestLoss;
  if (gap <= 1e-6 * Math.max(1, bestLoss)) return "converged";
  if (last > before + 1e-12 * Math.max(1, before)) return "diverged";
  if (losses.length >= 30 && gap > 0.01 * (startLoss - bestLoss)) return "crawling";
  return "descending";
}

/** Solves A·x = b by Gaussian elimination with partial pivoting (A is n×n, small). */
export function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    if (!(Math.abs(M[pivot][col]) > 1e-300)) fail("singular");
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = col + 1; r < n; r += 1) {
      const f = M[r][col] / M[col][col];
      if (f === 0) continue;
      for (let c = col; c <= n; c += 1) M[r][c] -= f * M[col][c];
    }
  }
  const out = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r -= 1) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c += 1) sum -= M[r][c] * out[c];
    out[r] = sum / M[r][r];
  }
  for (const v of out) if (!Number.isFinite(v)) fail("singular");
  return out;
}

/** [x, x², …, x^degree] for one number. */
export function polyRow(x, degree) {
  const row = [];
  let p = 1;
  for (let d = 1; d <= degree; d += 1) {
    p *= x;
    row.push(p);
  }
  return row;
}

/**
 * Ridge regression: minimises Σ(y − ŷ)² + λ·Σw². The intercept is not penalised (the features
 * and y are centred first, as scikit-learn's Ridge does). λ = 0 is ordinary least squares.
 */
export function ridgeFit(X, y, lambda) {
  checkVector(y);
  const dim = X?.[0]?.length ?? 0;
  if (dim < 1 || dim > MAX_DEGREE) fail("bad-shape");
  checkPoints(X, dim);
  if (X.length !== y.length) fail("bad-shape");
  checkFinite(lambda, "bad-lambda");
  if (lambda < 0 || lambda > MAX_LAMBDA) fail("bad-lambda");
  const n = X.length;
  const xMean = new Array(dim).fill(0);
  for (const row of X) for (let j = 0; j < dim; j += 1) xMean[j] += row[j] / n;
  const yMean = mean(y);
  const A = Array.from({ length: dim }, () => new Array(dim).fill(0));
  const rhs = new Array(dim).fill(0);
  for (let i = 0; i < n; i += 1) {
    const row = X[i].map((v, j) => v - xMean[j]);
    for (let j = 0; j < dim; j += 1) {
      rhs[j] += row[j] * (y[i] - yMean);
      for (let k = 0; k < dim; k += 1) A[j][k] += row[j] * row[k];
    }
  }
  for (let j = 0; j < dim; j += 1) A[j][j] += lambda;
  const coef = solveLinear(A, rhs);
  const intercept = yMean - coef.reduce((s, w, j) => s + w * xMean[j], 0);
  return { coef, intercept };
}

/** Fits a polynomial of the given degree with ridge strength lambda. */
export function polyRidge(x, y, degree, lambda) {
  checkXY(x, y);
  checkInt(degree, 1, MAX_DEGREE, "bad-degree");
  if (x.length <= 1) fail("too-few");
  return ridgeFit(x.map((v) => polyRow(v, degree)), y, lambda);
}

export function polyPredict(model, x) {
  let p = 1;
  let out = model.intercept;
  for (const w of model.coef) {
    p *= x;
    out += w * p;
  }
  return out;
}
