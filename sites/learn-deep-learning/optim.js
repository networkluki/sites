// Optimisers as pure functions on plain arrays, the test surfaces for the optimiser race, and
// learning-rate schedules. The update rules follow the PyTorch definitions (checked against
// torch.optim by tests/verify-math.py).
import { InputError, finite, inRange, integer, vector } from "./check.js?v=3b202b7b35";
import { makeRng } from "./rng.js?v=3b202b7b35";

export const OPTIMISER_IDS = Object.freeze(["sgd", "momentum", "rmsprop", "adam"]);
export const DEFAULTS = Object.freeze({ momentum: 0.9, decay: 0.9, beta1: 0.9, beta2: 0.999, eps: 1e-8 });

export function initState(n) {
  integer(n, 1, 100_000, "n");
  return { t: 0, m: new Array(n).fill(0), v: new Array(n).fill(0) };
}

/**
 * One update. Returns new { params, state }; the inputs are not changed.
 *   sgd:      p <- p - lr * g
 *   momentum: m <- mu * m + g;                 p <- p - lr * m
 *   rmsprop:  v <- rho * v + (1 - rho) * g^2;  p <- p - lr * g / (sqrt(v) + eps)
 *   adam:     m <- b1 * m + (1 - b1) * g;  v <- b2 * v + (1 - b2) * g^2;
 *             m^ = m / (1 - b1^t);  v^ = v / (1 - b2^t);  p <- p - lr * m^ / (sqrt(v^) + eps)
 */
export function step(name, params, grads, state, options = {}) {
  if (!OPTIMISER_IDS.includes(name)) throw new InputError("unknown-optimiser", String(name));
  vector(params, "params");
  vector(grads, "grads", params.length);
  if (!state || !Array.isArray(state.m) || state.m.length !== params.length || state.v.length !== params.length) throw new InputError("bad-shape", "state");
  const hp = { ...DEFAULTS, ...options };
  const lr = inRange(hp.lr, 0, 100, "lr");
  const t = state.t + 1;
  const m = state.m.slice();
  const v = state.v.slice();
  const out = params.slice();
  for (let i = 0; i < out.length; i++) {
    const g = grads[i];
    if (name === "sgd") {
      out[i] -= lr * g;
    } else if (name === "momentum") {
      m[i] = hp.momentum * m[i] + g;
      out[i] -= lr * m[i];
    } else if (name === "rmsprop") {
      v[i] = hp.decay * v[i] + (1 - hp.decay) * g * g;
      out[i] -= (lr * g) / (Math.sqrt(v[i]) + hp.eps);
    } else {
      m[i] = hp.beta1 * m[i] + (1 - hp.beta1) * g;
      v[i] = hp.beta2 * v[i] + (1 - hp.beta2) * g * g;
      const mHat = m[i] / (1 - hp.beta1 ** t);
      const vHat = v[i] / (1 - hp.beta2 ** t);
      out[i] -= (lr * mHat) / (Math.sqrt(vHat) + hp.eps);
    }
  }
  return { params: out, state: { t, m, v } };
}

// --- Learning-rate schedules -------------------------------------------------------------------

export const SCHEDULE_IDS = Object.freeze(["constant", "step", "cosine", "warmup"]);

/** The learning rate at step t (0-based) of `total` steps, starting from `base`. */
export function scheduledLr(name, base, t, total) {
  if (!SCHEDULE_IDS.includes(name)) throw new InputError("unknown-schedule", String(name));
  inRange(base, 0, 100, "lr");
  integer(total, 1, 1_000_000, "total");
  integer(t, 0, total, "t");
  if (name === "step") return base * 0.5 ** Math.floor((3 * t) / total); // halved at 1/3 and 2/3
  if (name === "cosine") return 0.5 * base * (1 + Math.cos((Math.PI * t) / total));
  if (name === "warmup") {
    const warm = Math.max(1, Math.round(total / 10));
    return t < warm ? (base * (t + 1)) / warm : base; // linear warm-up, then constant
  }
  return base;
}

// --- Loss surfaces for the race ----------------------------------------------------------------

export const SURFACES = Object.freeze({
  // A long narrow valley: steep in y, shallow in x. Plain gradient descent zigzags across it.
  valley: Object.freeze({
    f: (x, y) => 0.5 * (x * x + 20 * y * y),
    grad: (x, y) => [x, 20 * y],
    start: Object.freeze([-4, 1.5]),
    minimum: Object.freeze([0, 0]),
    domain: Object.freeze({ x: [-5, 5], y: [-3, 3] }),
  }),
  // The Rosenbrock "banana" function with a = 1 and b = 10 (the classic version uses b = 100).
  banana: Object.freeze({
    f: (x, y) => (1 - x) ** 2 + 10 * (y - x * x) ** 2,
    grad: (x, y) => [-2 * (1 - x) - 40 * x * (y - x * x), 20 * (y - x * x)],
    start: Object.freeze([-1.5, 2]),
    minimum: Object.freeze([1, 1]),
    domain: Object.freeze({ x: [-2.5, 2.5], y: [-1.5, 3.5] }),
  }),
});
export const SURFACE_IDS = Object.freeze(Object.keys(SURFACES));
export const MAX_RACE_STEPS = 400;
// A point this far outside the picture has left for good; the race reports it as diverged.
const ESCAPE = 1e3;

/**
 * Runs every optimiser from the same start on the same surface. noise adds seeded Gaussian
 * noise to the gradient, imitating the noisy gradients of small batches. Returns
 * { paths: { id: [[x, y], ...] }, losses: { id: [...] }, diverged: { id: stepIndex | null } }.
 * A path stops at the step where it diverged, so every stored number is finite.
 */
export function race({ surface = "valley", lr = 0.05, steps = 100, noise = 0, seed = 1, schedule = "constant", optimisers = OPTIMISER_IDS } = {}) {
  if (!Object.hasOwn(SURFACES, surface)) throw new InputError("unknown-surface", String(surface));
  inRange(lr, 1e-4, 10, "lr");
  integer(steps, 0, MAX_RACE_STEPS, "steps");
  inRange(noise, 0, 10, "noise");
  const s = SURFACES[surface];
  const paths = {};
  const losses = {};
  const diverged = {};
  for (const id of optimisers) {
    if (!OPTIMISER_IDS.includes(id)) throw new InputError("unknown-optimiser", String(id));
    // Every optimiser sees the same noise, so the comparison is fair.
    const rng = makeRng(seed);
    let params = [...s.start];
    let state = initState(2);
    paths[id] = [params];
    losses[id] = [s.f(...params)];
    diverged[id] = null;
    for (let t = 0; t < steps; t++) {
      const g = s.grad(...params).map((gi) => gi + (noise > 0 ? noise * rng.normal() : 0));
      const next = step(id, params, g, state, { lr: scheduledLr(schedule, lr, t, Math.max(steps, 1)) });
      const loss = s.f(...next.params);
      if (!next.params.every((p) => Number.isFinite(p) && Math.abs(p) < ESCAPE) || !Number.isFinite(loss)) {
        diverged[id] = t + 1;
        break;
      }
      ({ params, state } = next);
      paths[id].push(params);
      losses[id].push(finite(loss, "loss"));
    }
  }
  return { paths, losses, diverged };
}
