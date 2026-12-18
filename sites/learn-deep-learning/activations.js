// Activation functions and their derivatives. Each takes one finite number and returns one.
import { InputError, finite } from "./check.js?v=3b202b7b35";

export const LEAKY_SLOPE = 0.01;

/** Sigmoid without overflow: for large negative x, exp(-x) would overflow, so use exp(x). */
export function sigmoid(x) {
  finite(x, "x");
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

/**
 * The error function, by the series erf(x) = 2/sqrt(pi) * exp(-x^2) * sum 2^n x^(2n+1) / (1*3*...*(2n+1)).
 * Every term has the same sign, so nothing cancels; beyond |x| = 6 the result is 1 to double precision.
 */
export function erf(x) {
  finite(x, "x");
  const a = Math.abs(x);
  if (a > 6) return Math.sign(x);
  let term = a;
  let sum = a;
  for (let n = 1; n < 300; n++) {
    term *= (2 * a * a) / (2 * n + 1);
    sum += term;
    if (term < sum * 1e-17) break;
  }
  return Math.sign(x) * Math.min(1, (2 / Math.sqrt(Math.PI)) * Math.exp(-a * a) * sum);
}

const normalCdf = (x) => 0.5 * (1 + erf(x / Math.SQRT2));
const normalPdf = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

// f is the function, df its derivative. ReLU's derivative at exactly 0 is taken as 0, the
// convention PyTorch uses (mathematically it is undefined there).
export const ACTIVATIONS = Object.freeze({
  sigmoid: Object.freeze({
    f: sigmoid,
    df: (x) => {
      const s = sigmoid(x);
      return s * (1 - s);
    },
  }),
  tanh: Object.freeze({
    f: (x) => Math.tanh(finite(x, "x")),
    df: (x) => {
      const t = Math.tanh(finite(x, "x"));
      return 1 - t * t;
    },
  }),
  relu: Object.freeze({
    f: (x) => Math.max(0, finite(x, "x")),
    df: (x) => (finite(x, "x") > 0 ? 1 : 0),
  }),
  leaky: Object.freeze({
    f: (x) => (finite(x, "x") > 0 ? x : LEAKY_SLOPE * x),
    df: (x) => (finite(x, "x") > 0 ? 1 : LEAKY_SLOPE),
  }),
  gelu: Object.freeze({
    f: (x) => finite(x, "x") * normalCdf(x),
    df: (x) => normalCdf(finite(x, "x")) + x * normalPdf(x),
  }),
});

export const ACTIVATION_IDS = Object.freeze(Object.keys(ACTIVATIONS));

function lookup(name) {
  if (!Object.hasOwn(ACTIVATIONS, name)) throw new InputError("unknown-activation", String(name));
  return ACTIVATIONS[name];
}

export const activate = (name, x) => lookup(name).f(x);
export const derivative = (name, x) => lookup(name).df(x);
