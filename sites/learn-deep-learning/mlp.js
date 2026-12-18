// A small multilayer perceptron for binary classification: forward pass, loss and gradients by
// backpropagation, inverted dropout and L2 weight decay. Weights are plain nested arrays:
// W[layer][output][input], b[layer][output]. The last layer gives one logit.
import { ACTIVATIONS, ACTIVATION_IDS, sigmoid } from "./activations.js?v=3b202b7b35";
import { InputError, inRange, integer, matrix, vector } from "./check.js?v=3b202b7b35";
import { bceWithLogits } from "./loss.js?v=3b202b7b35";

export const MAX_HIDDEN_LAYERS = 4;
export const MAX_WIDTH = 16;
export const MAX_POINTS = 400;
export const MAX_DROPOUT = 0.8;
export const INIT_IDS = Object.freeze(["auto", "small", "large"]);

function checkSizes(sizes) {
  if (!Array.isArray(sizes) || sizes.length < 3 || sizes.length > MAX_HIDDEN_LAYERS + 2) throw new InputError("bad-layers");
  sizes.forEach((n) => integer(n, 1, MAX_WIDTH, "width"));
  if (sizes[sizes.length - 1] !== 1) throw new InputError("bad-layers", "one output");
}

/**
 * New weights. init "auto" picks the usual scheme for the activation: He, std = sqrt(2 / fan_in),
 * for the ReLU family; Xavier/Glorot, std = sqrt(2 / (fan_in + fan_out)), for sigmoid and tanh
 * and for the output layer. "small" (std 0.01) and "large" (std 3) exist to show what goes wrong.
 */
export function initMlp({ sizes, activation, init = "auto", rng }) {
  checkSizes(sizes);
  if (!ACTIVATION_IDS.includes(activation)) throw new InputError("unknown-activation", String(activation));
  if (!INIT_IDS.includes(init)) throw new InputError("unknown-init", String(init));
  const W = [];
  const b = [];
  for (let l = 0; l < sizes.length - 1; l++) {
    const fanIn = sizes[l];
    const fanOut = sizes[l + 1];
    const last = l === sizes.length - 2;
    let std = Math.sqrt(2 / (fanIn + fanOut));
    if (init === "small") std = 0.01;
    else if (init === "large") std = 3;
    else if (!last && ["relu", "leaky", "gelu"].includes(activation)) std = Math.sqrt(2 / fanIn);
    W.push(Array.from({ length: fanOut }, () => Array.from({ length: fanIn }, () => std * rng.normal())));
    b.push(new Array(fanOut).fill(0));
  }
  return { sizes: [...sizes], activation, W, b };
}

function checkModel(model) {
  if (!model || !Array.isArray(model.W) || !Array.isArray(model.b)) throw new InputError("bad-model");
  checkSizes(model.sizes);
  if (!ACTIVATION_IDS.includes(model.activation)) throw new InputError("unknown-activation", String(model.activation));
  if (model.W.length !== model.sizes.length - 1 || model.b.length !== model.W.length) throw new InputError("bad-model", "layers");
  model.W.forEach((w, l) => {
    const [rows, cols] = matrix(w, "weights");
    if (rows !== model.sizes[l + 1] || cols !== model.sizes[l]) throw new InputError("bad-shape", `weights of layer ${l}`);
    vector(model.b[l], "biases", rows);
  });
}

/** Draws inverted-dropout masks for one example: mask[layer][unit] is 1 (kept) or 0 (dropped). */
export function dropoutMasks(sizes, p, rng) {
  inRange(p, 0, MAX_DROPOUT, "dropout");
  return sizes.slice(1, -1).map((n) => Array.from({ length: n }, () => (rng.next() < p ? 0 : 1)));
}

/**
 * Inverted dropout on one vector: dropped units become 0 and the kept ones are divided by
 * (1 - p), so the expected value is unchanged and nothing needs rescaling at test time.
 */
export function applyDropout(values, mask, p) {
  vector(values, "values");
  inRange(p, 0, MAX_DROPOUT, "dropout");
  if (!Array.isArray(mask) || mask.length !== values.length || mask.some((m) => m !== 0 && m !== 1)) throw new InputError("bad-shape", "mask");
  return values.map((v, i) => (mask[i] * v) / (1 - p));
}

// Forward pass for one example, keeping what the backward pass needs.
function forwardOne(model, x, masks, p) {
  const { f } = ACTIVATIONS[model.activation];
  const inputs = [x]; // inputs[l] is what layer l receives
  const pre = [];
  let a = x;
  const layers = model.W.length;
  for (let l = 0; l < layers; l++) {
    const z = model.W[l].map((row, j) => row.reduce((sum, w, i) => sum + w * a[i], model.b[l][j]));
    pre.push(z);
    if (l === layers - 1) return { inputs, pre, logit: z[0] };
    a = z.map(f);
    if (masks) a = applyDropout(a, masks[l], p);
    inputs.push(a);
  }
  throw new InputError("bad-model");
}

/** The logit for every row of X (no dropout: this is how the network is used after training). */
export function logits(model, X) {
  checkModel(model);
  const [, cols] = matrix(X, "X");
  if (cols !== model.sizes[0]) throw new InputError("bad-shape", "X");
  return X.map((x) => forwardOne(model, x, null, 0).logit);
}

/** Probability of class 1 for every row of X. */
export const predict = (model, X) => logits(model, X).map(sigmoid);

/**
 * Mean binary cross-entropy over the batch and its gradients.
 * options.masks: one set of dropout masks per example (masks[n][layer][unit]) with options.dropout = p.
 * options.weightDecay: lambda of the L2 penalty 0.5 * lambda * sum(w^2) on the weights (not the
 * biases); its gradient lambda * w is added to gradW, and the penalty is returned separately.
 * Returns { loss, penalty, gradW, gradB, layerGrad } where layerGrad[l] is the mean absolute
 * gradient of the data loss with respect to layer l's weights.
 */
export function lossAndGrads(model, X, y, { weightDecay = 0, dropout = 0, masks = null } = {}) {
  checkModel(model);
  const [n, cols] = matrix(X, "X");
  if (cols !== model.sizes[0] || n > MAX_POINTS) throw new InputError("bad-shape", "X");
  if (!Array.isArray(y) || y.length !== n || y.some((label) => label !== 0 && label !== 1)) throw new InputError("bad-label");
  inRange(weightDecay, 0, 1, "weightDecay");
  inRange(dropout, 0, MAX_DROPOUT, "dropout");
  if (masks !== null && (!Array.isArray(masks) || masks.length !== n)) throw new InputError("bad-shape", "masks");
  const { df } = ACTIVATIONS[model.activation];
  const layers = model.W.length;
  const gradW = model.W.map((w) => w.map((row) => new Array(row.length).fill(0)));
  const gradB = model.b.map((bias) => new Array(bias.length).fill(0));
  let loss = 0;
  for (let k = 0; k < n; k++) {
    const mask = masks ? masks[k] : null;
    const { inputs, pre, logit } = forwardOne(model, X[k], mask, dropout);
    loss += bceWithLogits(logit, y[k]) / n;
    // d(loss)/d(logit) for sigmoid + cross-entropy is simply (probability - label).
    let delta = [(sigmoid(logit) - y[k]) / n];
    for (let l = layers - 1; l >= 0; l--) {
      const input = inputs[l];
      for (let j = 0; j < delta.length; j++) {
        gradB[l][j] += delta[j];
        const row = gradW[l][j];
        for (let i = 0; i < input.length; i++) row[i] += delta[j] * input[i];
      }
      if (l === 0) break;
      // Chain rule back through the weights, the dropout mask and the activation of layer l - 1.
      const prev = new Array(input.length).fill(0);
      for (let i = 0; i < input.length; i++) {
        let sum = 0;
        for (let j = 0; j < delta.length; j++) sum += model.W[l][j][i] * delta[j];
        const keep = mask ? mask[l - 1][i] / (1 - dropout) : 1;
        prev[i] = sum * keep * df(pre[l - 1][i]);
      }
      delta = prev;
    }
  }
  const layerGrad = gradW.map((w) => {
    const flat = w.flat();
    return flat.reduce((sum, g) => sum + Math.abs(g), 0) / flat.length;
  });
  let penalty = 0;
  if (weightDecay > 0) {
    for (let l = 0; l < layers; l++) {
      for (let j = 0; j < gradW[l].length; j++) {
        for (let i = 0; i < gradW[l][j].length; i++) {
          const w = model.W[l][j][i];
          penalty += 0.5 * weightDecay * w * w;
          gradW[l][j][i] += weightDecay * w;
        }
      }
    }
  }
  return { loss, penalty, gradW, gradB, layerGrad };
}

/** All parameters (or gradients of the same shape) as one flat array: W[0], b[0], W[1], b[1], ... */
export function flatten(W, b) {
  const out = [];
  W.forEach((w, l) => {
    for (const row of w) out.push(...row);
    out.push(...b[l]);
  });
  return out;
}

/** The inverse of flatten: a new model with the same shape and the given parameters. */
export function withParams(model, flat) {
  let k = 0;
  const W = model.W.map((w) => w.map((row) => row.map(() => flat[k++])));
  // flatten() interleaves weights and biases per layer, so walk the layers in the same order.
  k = 0;
  const b = [];
  model.W.forEach((w, l) => {
    for (let j = 0; j < w.length; j++) for (let i = 0; i < w[j].length; i++) W[l][j][i] = flat[k++];
    b.push(model.b[l].map(() => flat[k++]));
  });
  if (k !== flat.length) throw new InputError("bad-shape", "parameters");
  return { sizes: [...model.sizes], activation: model.activation, W, b };
}

export const parameterCount = (sizes) => sizes.slice(1).reduce((sum, n, l) => sum + n * sizes[l] + n, 0);
