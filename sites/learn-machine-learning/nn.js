// A tiny neural network, 2 inputs → `hidden` tanh neurons → 1 sigmoid output, trained with
// full-batch gradient descent on the mean log loss. Backpropagation is written out by hand.
import { checkFinite, checkInt, checkLabels, checkPoints, fail } from "./check.js?v=e2ef7af342";
import { sigmoid } from "./classify.js?v=e2ef7af342";
import { makeRng } from "./rng.js?v=e2ef7af342";

export const HIDDEN = 4;
export const MAX_HIDDEN = 8;
export const MAX_EPOCHS_PER_CALL = 200;
export const MAX_TOTAL_EPOCHS = 20000;
const CLIP = 1e-15;

/** Seeded starting weights: standard normal weights, zero biases. */
export function initNetwork(seed, hidden = HIDDEN) {
  checkInt(hidden, 1, MAX_HIDDEN, "bad-shape");
  const rng = makeRng(seed);
  const w1 = Array.from({ length: hidden }, () => [rng.normal(), rng.normal()]);
  const w2 = Array.from({ length: hidden }, () => rng.normal());
  return { w1, b1: new Array(hidden).fill(0), w2, b2: 0 };
}

function checkNetwork(net) {
  const hidden = net?.w1?.length;
  if (!Number.isInteger(hidden) || hidden < 1 || hidden > MAX_HIDDEN) fail("bad-shape");
  if (net.b1?.length !== hidden || net.w2?.length !== hidden) fail("bad-shape");
  for (let j = 0; j < hidden; j += 1) {
    checkFinite(net.w1[j]?.[0]);
    checkFinite(net.w1[j]?.[1]);
    checkFinite(net.b1[j]);
    checkFinite(net.w2[j]);
  }
  checkFinite(net.b2);
}

/** Forward pass for one point: hidden activations h and output probability p. */
export function forward(net, point) {
  const h = net.w1.map((w, j) => Math.tanh(w[0] * point[0] + w[1] * point[1] + net.b1[j]));
  const z = h.reduce((sum, v, j) => sum + v * net.w2[j], net.b2);
  return { h, p: sigmoid(z) };
}

/** Mean log loss of the network on (X, y). */
export function networkLoss(net, X, y) {
  let sum = 0;
  for (let i = 0; i < X.length; i += 1) {
    const p = Math.min(1 - CLIP, Math.max(CLIP, forward(net, X[i]).p));
    sum -= y[i] === 1 ? Math.log(p) : Math.log(1 - p);
  }
  return sum / X.length;
}

/**
 * Backpropagation: the gradient of the mean log loss for every weight and bias.
 * Output: dz2 = (p − y)/n. Hidden: dz1 = dz2·w2·(1 − h²). Weights: dz · the value that fed in.
 */
export function gradients(net, X, y) {
  checkNetwork(net);
  checkPoints(X, 2);
  checkLabels(y, X.length);
  const hidden = net.w1.length;
  const g = { w1: Array.from({ length: hidden }, () => [0, 0]), b1: new Array(hidden).fill(0), w2: new Array(hidden).fill(0), b2: 0 };
  for (let i = 0; i < X.length; i += 1) {
    const { h, p } = forward(net, X[i]);
    const dz2 = (p - y[i]) / X.length;
    g.b2 += dz2;
    for (let j = 0; j < hidden; j += 1) {
      g.w2[j] += dz2 * h[j];
      const dz1 = dz2 * net.w2[j] * (1 - h[j] * h[j]);
      g.w1[j][0] += dz1 * X[i][0];
      g.w1[j][1] += dz1 * X[i][1];
      g.b1[j] += dz1;
    }
  }
  return g;
}

/** Trains for `epochs` full-batch steps (capped per call); returns { net, losses }. */
export function trainEpochs(net, X, y, rate, epochs) {
  checkFinite(rate, "bad-rate");
  if (rate <= 0 || rate > 10) fail("bad-rate");
  checkInt(epochs, 1, MAX_EPOCHS_PER_CALL, "bad-steps");
  let current = net;
  const losses = [];
  for (let e = 0; e < epochs; e += 1) {
    const g = gradients(current, X, y);
    current = {
      w1: current.w1.map((w, j) => [w[0] - rate * g.w1[j][0], w[1] - rate * g.w1[j][1]]),
      b1: current.b1.map((b, j) => b - rate * g.b1[j]),
      w2: current.w2.map((w, j) => w - rate * g.w2[j]),
      b2: current.b2 - rate * g.b2,
    };
    losses.push(networkLoss(current, X, y));
  }
  return { net: current, losses };
}

/** Share of points classified correctly at threshold 0.5. */
export function networkAccuracy(net, X, y) {
  let hits = 0;
  for (let i = 0; i < X.length; i += 1) if ((forward(net, X[i]).p >= 0.5 ? 1 : 0) === y[i]) hits += 1;
  return hits / X.length;
}

/** All parameters as one flat list (w1 row by row, b1, w2, b2); used by the gradient check. */
export function flatten(net) {
  return [...net.w1.flat(), ...net.b1, ...net.w2, net.b2];
}

export function unflatten(values, hidden) {
  const w1 = [];
  for (let j = 0; j < hidden; j += 1) w1.push([values[2 * j], values[2 * j + 1]]);
  return { w1, b1: values.slice(2 * hidden, 3 * hidden), w2: values.slice(3 * hidden, 4 * hidden), b2: values[4 * hidden] };
}

/** Central-difference gradient, to check backpropagation against. */
export function numericGradient(net, X, y, h = 1e-6) {
  const flat = flatten(net);
  const hidden = net.w1.length;
  return flat.map((v, i) => {
    const up = [...flat];
    const down = [...flat];
    up[i] = v + h;
    down[i] = v - h;
    return (networkLoss(unflatten(up, hidden), X, y) - networkLoss(unflatten(down, hidden), X, y)) / (2 * h);
  });
}

/** The numbers of the worked example: one input, one tanh neuron, one sigmoid output. */
export const WORKED_INPUT = Object.freeze({ x: 1.5, y: 1, w1: 0.8, b1: -0.2, w2: -1.2, b2: 0.3, rate: 0.5 });

/**
 * One forward pass, one backward pass and one update for a 1–1–1 network, every intermediate
 * value named. The page shows these numbers; the tests check them against an independent
 * calculation.
 */
export function workedExample({ x, y, w1, b1, w2, b2, rate } = WORKED_INPUT) {
  for (const v of [x, y, w1, b1, w2, b2, rate]) checkFinite(v);
  const run = (a1, c1, a2, c2) => {
    const z1 = a1 * x + c1;
    const h = Math.tanh(z1);
    const z2 = a2 * h + c2;
    const p = sigmoid(z2);
    const loss = -(y * Math.log(p) + (1 - y) * Math.log(1 - p));
    return { z1, h, z2, p, loss };
  };
  const f = run(w1, b1, w2, b2);
  const dz2 = f.p - y;
  const dw2 = dz2 * f.h;
  const db2 = dz2;
  const dh = dz2 * w2;
  const dz1 = dh * (1 - f.h * f.h);
  const dw1 = dz1 * x;
  const db1 = dz1;
  const next = { w1: w1 - rate * dw1, b1: b1 - rate * db1, w2: w2 - rate * dw2, b2: b2 - rate * db2 };
  return { ...f, dz2, dw2, db2, dh, dz1, dw1, db1, next, nextLoss: run(next.w1, next.b1, next.w2, next.b2).loss };
}
