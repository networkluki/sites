// Unit tests of the pure maths modules (no browser). The reference values in fixtures.json come
// from NumPy and PyTorch (tests/verify-math.py), not from this code.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ACTIVATION_IDS, activate, derivative, erf, sigmoid } from "../activations.js";
import { MAX_DIM, attention, selfAttention } from "../attention.js";
import { IMAGE, KERNELS, conv2d, outputSize, pool2d } from "../conv.js";
import { DATASET_IDS, makeDataset, split } from "../datasets.js";
import { EXAMPLE_INPUTS, EXAMPLE_NODES, backward, exampleSteps, forward } from "../graph.js";
import { bceWithLogits, crossEntropy, logSoftmax, mse, softmax } from "../loss.js";
import { applyDropout, dropoutMasks, flatten, initMlp, logits, lossAndGrads, parameterCount, predict, withParams } from "../mlp.js";
import { MAX_RACE_STEPS, OPTIMISER_IDS, SURFACES, initState, race, scheduledLr, step } from "../optim.js";
import { makeRng, parseSeed } from "../rng.js";
import { adjust, drawCounts, pick } from "../sampling.js";
import { MAX_STEPS, MAX_STEPS_PER_CALL, checkConfig, createTrainer } from "../train.js";
import { builtIns } from "./export-inputs.mjs";

const FIX = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"));
// Both sides compute in IEEE doubles, so they agree to rounding error. Sums accumulate in a
// different order than in PyTorch, hence 1e-9 (relative to the size of the number) and not 0.
const TOL = 1e-9;

function close(actual, expected, label = "") {
  if (Array.isArray(expected)) {
    expect(Array.isArray(actual), `${label}: array`).toBe(true);
    expect(actual.length, `${label}: length`).toBe(expected.length);
    expected.forEach((e, i) => close(actual[i], e, `${label}[${i}]`));
    return;
  }
  expect(Number.isFinite(actual), `${label}: finite, got ${actual}`).toBe(true);
  expect(Math.abs(actual - expected), `${label}: ${actual} vs ${expected}`).toBeLessThanOrEqual(TOL * Math.max(1, Math.abs(expected)));
}

const code = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.name === "InputError" ? error.code : `unexpected ${error}`;
  }
  return "no error";
};

test.describe("fixtures", () => {
  test("were computed from the numbers the page uses now", () => {
    // If a built-in constant changes, tests/verify-math.py --write must be run again.
    expect(FIX.builtIns).toEqual(builtIns());
    expect(FIX.versions.torch).toMatch(/^\d+\.\d+/);
    expect(FIX.versions.numpy).toMatch(/^\d+\.\d+/);
  });
});

test.describe("activations", () => {
  for (const name of ACTIVATION_IDS) {
    test(`${name} and its derivative match PyTorch`, () => {
      FIX.activations.x.forEach((x, i) => {
        close(activate(name, x), FIX.activations[name].f[i], `${name}(${x})`);
        close(derivative(name, x), FIX.activations[name].df[i], `${name}'(${x})`);
      });
    });
  }

  test("erf matches torch.erf and stays in [-1, 1]", () => {
    FIX.activations.x.forEach((x, i) => close(erf(x), FIX.activations.erf[i], `erf(${x})`));
    expect(erf(50)).toBe(1);
    expect(erf(-50)).toBe(-1);
  });

  test("the derivatives agree with a numerical derivative", () => {
    const h = 1e-6;
    for (const name of ACTIVATION_IDS) {
      for (const x of [-3.3, -0.7, 0.4, 2.1]) {
        const numeric = (activate(name, x + h) - activate(name, x - h)) / (2 * h);
        expect(Math.abs(derivative(name, x) - numeric), `${name} at ${x}`).toBeLessThan(1e-8);
      }
    }
  });

  test("known values and conventions", () => {
    expect(sigmoid(0)).toBe(0.5);
    expect(sigmoid(-1000)).toBe(0);
    expect(sigmoid(1000)).toBe(1);
    expect(derivative("relu", 0)).toBe(0); // PyTorch's convention at the kink
    expect(derivative("leaky", -2)).toBe(0.01);
    expect(derivative("sigmoid", 0)).toBe(0.25);
    expect(derivative("tanh", 0)).toBe(1);
  });

  test("invalid input is refused", () => {
    expect(code(() => activate("relu", NaN))).toBe("not-finite");
    expect(code(() => derivative("gelu", Infinity))).toBe("not-finite");
    expect(code(() => activate("tanh", "1"))).toBe("not-finite");
    expect(code(() => activate("swish", 1))).toBe("unknown-activation");
    expect(code(() => activate("constructor", 1))).toBe("unknown-activation");
  });
});

test.describe("softmax and losses", () => {
  test("softmax, log-softmax and cross-entropy match PyTorch, also for extreme logits", () => {
    for (const c of FIX.losses.softmax) {
      const label = `logits ${c.logits} T ${c.temperature}`;
      close(softmax(c.logits, c.temperature), c.softmax, `softmax ${label}`);
      close(logSoftmax(c.logits, c.temperature), c.logSoftmax, `logSoftmax ${label}`);
      c.crossEntropy.forEach((expected, k) => close(crossEntropy(c.logits, k, c.temperature), expected, `CE ${label} target ${k}`));
    }
  });

  test("softmax sums to 1 and never overflows", () => {
    const p = softmax([1000, 1001, 1002]);
    expect(p.every(Number.isFinite)).toBe(true);
    expect(Math.abs(p.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-12);
    expect(softmax([-1000, 0, 1000])).toEqual([0, 0, 1]);
    expect(Number.isFinite(crossEntropy([-1000, 0, 1000], 0))).toBe(true);
  });

  test("mean squared error and binary cross-entropy match PyTorch", () => {
    for (const c of FIX.losses.mse) close(mse(c.predictions, c.targets), c.mse, "mse");
    for (const c of FIX.losses.bce) close(bceWithLogits(c.z, c.y), c.loss, `bce(${c.z}, ${c.y})`);
  });

  test("invalid input is refused", () => {
    expect(code(() => softmax([]))).toBe("bad-shape");
    expect(code(() => softmax([1, NaN]))).toBe("not-finite");
    expect(code(() => softmax([1, 2], 0))).toBe("out-of-range");
    expect(code(() => softmax([1, 2], NaN))).toBe("not-finite");
    expect(code(() => crossEntropy([1, 2], 2))).toBe("out-of-range");
    expect(code(() => crossEntropy([1, 2], 0.5))).toBe("not-integer");
    expect(code(() => mse([1, 2], [1]))).toBe("bad-shape");
    expect(code(() => bceWithLogits(1, 0.5))).toBe("bad-label");
  });
});

test.describe("the worked backpropagation example", () => {
  test("forward values and gradients match autograd, for the example and for random inputs", () => {
    for (const c of FIX.graph) {
      const values = forward(EXAMPLE_NODES, c.inputs);
      const grads = backward(EXAMPLE_NODES, values);
      for (const id of Object.keys(c.values)) {
        close(values[id], c.values[id], `value ${id}`);
        close(grads[id], c.grads[id], `grad ${id}`);
      }
    }
  });

  test("the example's round numbers", () => {
    const { values, grads, steps } = exampleSteps();
    expect(values.z).toBe(-0.25);
    expect(values.u1).toBe(1);
    expect(values.u2).toBe(-1.5);
    expect(values.p.toFixed(4)).toBe("0.4378");
    expect(values.L.toFixed(4)).toBe("0.3160");
    expect(grads.w1.toFixed(4)).toBe("-0.5535");
    expect(grads.w2.toFixed(4)).toBe("0.2767");
    expect(grads.b.toFixed(4)).toBe("-0.2767");
    // 7 computed nodes forward, then all 13 nodes backward, starting from the loss.
    expect(steps.filter((s) => s.phase === "forward").map((s) => s.id)).toEqual(["u1", "u2", "s", "z", "p", "e", "L"]);
    expect(steps.filter((s) => s.phase === "backward")).toHaveLength(13);
    expect(steps.find((s) => s.phase === "backward")).toMatchObject({ id: "L", grad: 1 });
  });

  test("a value used twice gets the sum of its gradients", () => {
    const nodes = [{ id: "a", args: [] }, { id: "sq", op: "mul", args: ["a", "a"] }, { id: "out", op: "add", args: ["sq", "a"] }];
    const grads = backward(nodes, forward(nodes, { a: 3 }));
    expect(grads.a).toBe(7); // d(a*a + a)/da = 2a + 1
  });

  test("broken graphs and inputs are refused", () => {
    expect(code(() => forward(EXAMPLE_NODES, { ...EXAMPLE_INPUTS, b: NaN }))).toBe("not-finite");
    expect(code(() => forward(EXAMPLE_NODES, { x1: 1 }))).toBe("missing-input");
    expect(code(() => forward([{ id: "a", op: "mul", args: ["b", "c"] }], {}))).toBe("bad-graph");
    expect(code(() => forward([{ id: "a", args: [] }, { id: "b", op: "pow", args: ["a"] }], { a: 1 }))).toBe("bad-graph");
    expect(code(() => forward([], {}))).toBe("bad-graph");
  });
});

test.describe("MLP", () => {
  test("loss, logits and every gradient match autograd (all activations, weight decay, dropout)", () => {
    expect(FIX.mlp.length).toBeGreaterThanOrEqual(16);
    for (const c of FIX.mlp) {
      const label = `${c.activation} ${c.sizes.join("-")}`;
      const model = { sizes: c.sizes, activation: c.activation, W: c.W, b: c.b };
      const result = lossAndGrads(model, c.X, c.y, { weightDecay: c.weightDecay, dropout: c.dropout, masks: c.masks });
      close(result.loss, c.loss, `loss ${label}`);
      close(result.penalty, c.penalty, `penalty ${label}`);
      close(flatten(result.gradW, result.gradB), c.grads, `grads ${label}`);
      close(flatten(model.W, model.b), c.params, `flatten order ${label}`);
      if (!c.masks) close(logits(model, c.X), c.logits, `logits ${label}`);
    }
  });

  test("gradients agree with numerical differences", () => {
    const rng = makeRng(3);
    const model = initMlp({ sizes: [2, 4, 3, 1], activation: "tanh", rng });
    const X = [[0.2, -0.4], [-0.9, 0.5], [0.7, 0.7]];
    const y = [1, 0, 1];
    const { gradW, gradB } = lossAndGrads(model, X, y);
    const analytic = flatten(gradW, gradB);
    const params = flatten(model.W, model.b);
    const h = 1e-6;
    params.forEach((p, i) => {
      const up = params.slice();
      const down = params.slice();
      up[i] = p + h;
      down[i] = p - h;
      const numeric = (lossAndGrads(withParams(model, up), X, y).loss - lossAndGrads(withParams(model, down), X, y).loss) / (2 * h);
      expect(Math.abs(analytic[i] - numeric), `parameter ${i}`).toBeLessThan(1e-8);
    });
  });

  test("inverted dropout matches torch.nn.functional.dropout and keeps the expected value", () => {
    for (const c of FIX.dropout) {
      close(applyDropout(c.x, c.mask, c.p), c.out, `dropout p=${c.p}`);
      close(applyDropout(c.x, c.mask.map(() => 1), 0), c.eval, "no dropout");
    }
    const rng = makeRng(11);
    const p = 0.3;
    let sum = 0;
    const n = 20_000;
    for (let i = 0; i < n / 10; i++) sum += applyDropout(new Array(10).fill(1), dropoutMasks([2, 10, 1], p, rng)[0], p).reduce((a, b) => a + b, 0);
    expect(Math.abs(sum / n - 1)).toBeLessThan(0.02);
  });

  test("initialisation: seeded, scaled by the scheme, biases zero", () => {
    const a = initMlp({ sizes: [2, 16, 16, 1], activation: "relu", rng: makeRng(5) });
    const b = initMlp({ sizes: [2, 16, 16, 1], activation: "relu", rng: makeRng(5) });
    expect(a).toEqual(b);
    expect(a.b.flat().every((v) => v === 0)).toBe(true);
    const std = (values) => Math.sqrt(values.reduce((s, v) => s + v * v, 0) / values.length);
    expect(std(a.W[1].flat())).toBeGreaterThan(0.25); // He: sqrt(2/16) = 0.35
    expect(std(a.W[1].flat())).toBeLessThan(0.45);
    expect(std(initMlp({ sizes: [2, 16, 16, 1], activation: "relu", init: "small", rng: makeRng(5) }).W[1].flat())).toBeLessThan(0.02);
    expect(std(initMlp({ sizes: [2, 16, 16, 1], activation: "relu", init: "large", rng: makeRng(5) }).W[1].flat())).toBeGreaterThan(2);
    expect(parameterCount([2, 8, 8, 1])).toBe(2 * 8 + 8 + 8 * 8 + 8 + 8 + 1);
    expect(flatten(a.W, a.b)).toHaveLength(parameterCount(a.sizes));
  });

  test("limits and invalid input", () => {
    const rng = makeRng(1);
    expect(code(() => initMlp({ sizes: [2, 17, 1], activation: "relu", rng }))).toBe("out-of-range");
    expect(code(() => initMlp({ sizes: [2, 4, 4, 4, 4, 4, 1], activation: "relu", rng }))).toBe("bad-layers");
    expect(code(() => initMlp({ sizes: [2, 4, 2], activation: "relu", rng }))).toBe("bad-layers");
    expect(code(() => initMlp({ sizes: [2, 4, 1], activation: "nope", rng }))).toBe("unknown-activation");
    expect(code(() => initMlp({ sizes: [2, 4, 1], activation: "relu", init: "huge", rng }))).toBe("unknown-init");
    const model = initMlp({ sizes: [2, 3, 1], activation: "relu", rng });
    expect(code(() => lossAndGrads(model, [[1, 2, 3]], [1]))).toBe("bad-shape");
    expect(code(() => lossAndGrads(model, [[1, NaN]], [1]))).toBe("not-finite");
    expect(code(() => lossAndGrads(model, [[1, 2]], [2]))).toBe("bad-label");
    expect(code(() => lossAndGrads(model, [[1, 2]], [1], { dropout: 0.95 }))).toBe("out-of-range");
    expect(code(() => lossAndGrads({ ...model, W: [model.W[0]] }, [[1, 2]], [1]))).toBe("bad-model");
    expect(code(() => predict(model, []))).toBe("bad-shape");
    expect(code(() => lossAndGrads(model, new Array(401).fill([0, 0]), new Array(401).fill(0)))).toBe("bad-shape");
    expect(code(() => applyDropout([1, 2], [1], 0.5))).toBe("bad-shape");
  });
});

test.describe("optimisers", () => {
  test("three steps of each rule match torch.optim from the same state", () => {
    const { start, grads, runs } = FIX.optimisers;
    expect(Object.keys(runs)).toEqual(["sgd", "momentum", "rmsprop", "rmsprop99", "adam", "adamBetas"]);
    for (const [name, run] of Object.entries(runs)) {
      let params = start;
      let state = initState(start.length);
      grads.forEach((g, i) => {
        ({ params, state } = step(run.optimiser, params, g, state, run.options));
        close(params, run.after[i], `${name} step ${i + 1}`);
      });
    }
  });

  test("Adam's first step moves every parameter by about the learning rate (bias correction)", () => {
    const { params } = step("adam", [1, 1, 1], [0.001, -5, 300], initState(3), { lr: 0.1 });
    // m^ / sqrt(v^) is g / |g| on the first step, so the size of the gradient does not matter.
    [0.9, 1.1, 0.9].forEach((expected, i) => expect(Math.abs(params[i] - expected)).toBeLessThan(1e-5));
  });

  test("the inputs are not changed, and invalid input is refused", () => {
    const params = [1, 2];
    const state = initState(2);
    step("momentum", params, [1, 1], state, { lr: 0.1 });
    expect(params).toEqual([1, 2]);
    expect(state).toEqual({ t: 0, m: [0, 0], v: [0, 0] });
    expect(code(() => step("adamw", [1], [1], initState(1), { lr: 0.1 }))).toBe("unknown-optimiser");
    expect(code(() => step("sgd", [1], [1, 2], initState(1), { lr: 0.1 }))).toBe("bad-shape");
    expect(code(() => step("sgd", [1], [NaN], initState(1), { lr: 0.1 }))).toBe("not-finite");
    expect(code(() => step("sgd", [1], [1], initState(1), { lr: -1 }))).toBe("out-of-range");
    expect(code(() => step("sgd", [1], [1], initState(1), {}))).toBe("not-finite");
    expect(code(() => step("sgd", [1], [1], initState(2), { lr: 0.1 }))).toBe("bad-shape");
  });

  test("the cosine schedule matches torch's CosineAnnealingLR; the others behave as described", () => {
    const { base, total, lr } = FIX.optimisers.cosine;
    lr.forEach((expected, t) => close(scheduledLr("cosine", base, t, total), expected, `cosine t=${t}`));
    expect(scheduledLr("constant", 0.1, 50, 100)).toBe(0.1);
    expect([0, 33, 34, 66, 67, 99].map((t) => scheduledLr("step", 0.8, t, 100))).toEqual([0.8, 0.8, 0.4, 0.4, 0.2, 0.2]);
    expect(scheduledLr("warmup", 1, 0, 100)).toBe(0.1);
    expect(scheduledLr("warmup", 1, 9, 100)).toBe(1);
    expect(scheduledLr("warmup", 1, 60, 100)).toBe(1);
    expect(code(() => scheduledLr("linear", 0.1, 0, 10))).toBe("unknown-schedule");
    expect(code(() => scheduledLr("cosine", 0.1, 11, 10))).toBe("out-of-range");
  });

  test("the surfaces' gradients match autograd and their minima are where stated", () => {
    for (const c of FIX.optimisers.surfaces) {
      const s = SURFACES[c.surface];
      close(s.f(...c.point), c.f, `${c.surface} f`);
      close(s.grad(...c.point), c.grad, `${c.surface} grad`);
    }
    for (const s of Object.values(SURFACES)) {
      expect(s.f(...s.minimum)).toBe(0);
      expect(s.grad(...s.minimum).map(Math.abs)).toEqual([0, 0]);
    }
  });

  test("the race is seeded, bounded and reports divergence without storing non-finite numbers", () => {
    const a = race({ surface: "valley", lr: 0.05, steps: 100, noise: 0.5, seed: 4 });
    const b = race({ surface: "valley", lr: 0.05, steps: 100, noise: 0.5, seed: 4 });
    const c = race({ surface: "valley", lr: 0.05, steps: 100, noise: 0.5, seed: 5 });
    expect(a).toEqual(b);
    expect(a.paths.sgd).not.toEqual(c.paths.sgd);
    for (const id of OPTIMISER_IDS) expect(a.paths[id]).toHaveLength(101);
    // Without noise every rule gets close to the minimum of the valley in 200 steps.
    const quiet = race({ surface: "valley", lr: 0.05, steps: 200 });
    for (const id of ["sgd", "momentum", "rmsprop"]) expect(quiet.losses[id].at(-1), id).toBeLessThan(0.01);
    expect(quiet.losses.adam.at(-1)).toBeLessThan(quiet.losses.adam[0] / 100);
    // Plain gradient descent diverges on the valley when lr > 2 / 20 (the steep direction).
    const wild = race({ surface: "valley", lr: 0.11, steps: 400 });
    expect(wild.diverged.sgd).toBeGreaterThan(0);
    expect(wild.paths.sgd.flat().every(Number.isFinite)).toBe(true);
    expect(wild.losses.sgd.every(Number.isFinite)).toBe(true);
    expect(wild.paths.sgd.length).toBe(wild.diverged.sgd);
    expect(race({ surface: "valley", lr: 0.09, steps: 400 }).diverged.sgd).toBeNull();
    expect(code(() => race({ steps: MAX_RACE_STEPS + 1 }))).toBe("out-of-range");
    expect(code(() => race({ surface: "hill" }))).toBe("unknown-surface");
    expect(code(() => race({ lr: NaN }))).toBe("not-finite");
    expect(code(() => race({ steps: 1.5 }))).toBe("not-integer");
  });
});

test.describe("convolution and pooling", () => {
  test("conv2d matches torch.nn.functional.conv2d for every kernel, stride and padding", () => {
    expect(FIX.conv.conv.length).toBeGreaterThanOrEqual(28);
    for (const c of FIX.conv.conv) close(conv2d(c.image, c.kernel, { stride: c.stride, padding: c.padding }), c.out, `conv ${c.name} s${c.stride} p${c.padding}`);
  });

  test("pooling matches max_pool2d and avg_pool2d", () => {
    for (const c of FIX.conv.pool) {
      close(pool2d(c.image, { size: c.size, stride: c.stride, mode: "max" }), c.max, `max ${c.size}/${c.stride}`);
      close(pool2d(c.image, { size: c.size, stride: c.stride, mode: "avg" }), c.avg, `avg ${c.size}/${c.stride}`);
    }
  });

  test("the output-size formula matches the shapes PyTorch produces", () => {
    expect(FIX.conv.sizes.length).toBeGreaterThan(100);
    for (const [n, k, s, p, out] of FIX.conv.sizes) expect(outputSize(n, k, s, p), `n=${n} k=${k} s=${s} p=${p}`).toBe(out);
    expect(outputSize(32, 3, 1, 1)).toBe(32);
    expect(outputSize(28, 5, 1, 0)).toBe(24);
    expect(outputSize(7, 3, 2, 0)).toBe(3);
  });

  test("the identity kernel with padding 1 returns the image; the built-in picture is 12 x 12 in [0, 1]", () => {
    expect(IMAGE).toHaveLength(12);
    expect(IMAGE.every((row) => row.length === 12 && row.every((v) => v >= 0 && v <= 1))).toBe(true);
    expect(conv2d(IMAGE, KERNELS.identity, { padding: 1 })).toEqual(IMAGE.map((row) => [...row]));
    expect(conv2d(IMAGE, KERNELS.edgeV)).toHaveLength(10);
  });

  test("invalid input is refused", () => {
    expect(code(() => conv2d([[1, 2], [3]], [[1]]))).toBe("bad-shape");
    expect(code(() => conv2d([[1, 2]], [[1, 1, 1]]))).toBe("kernel-too-large");
    expect(code(() => conv2d([[1, NaN]], [[1]]))).toBe("not-finite");
    expect(code(() => conv2d(IMAGE, KERNELS.blur, { stride: 0 }))).toBe("out-of-range");
    expect(code(() => conv2d(IMAGE, KERNELS.blur, { padding: -1 }))).toBe("out-of-range");
    expect(code(() => conv2d(IMAGE, new Array(8).fill(new Array(8).fill(1))))).toBe("too-large");
    expect(code(() => pool2d(IMAGE, { mode: "min" }))).toBe("unknown-pooling");
    expect(code(() => outputSize(5, 7, 1, 0))).toBe("kernel-too-large");
    expect(code(() => outputSize(5.5, 3, 1, 0))).toBe("not-integer");
    expect(code(() => outputSize(5, 3, 1, NaN))).toBe("not-integer");
  });
});

test.describe("attention", () => {
  test("scores, weights and output match PyTorch (scaled_dot_product_attention)", () => {
    for (const c of FIX.attention) {
      const result = attention(c.Q, c.K, c.V);
      close(result.scores, c.scores, "scores");
      close(result.weights, c.weights, "weights");
      close(result.output, c.output, "output");
    }
  });

  test("every row of weights sums to 1, and the scale is sqrt(d)", () => {
    const { weights, scores } = selfAttention(FIX.builtIns.attention);
    for (const row of weights) expect(Math.abs(row.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-12);
    // "cat" with itself: (1 + 0.04 + 0.25) / sqrt(3)
    close(scores[1][1], 1.29 / Math.sqrt(3), "scaled score");
    expect(weights[1][1].toFixed(3)).toBe("0.362");
  });

  test("invalid input is refused", () => {
    expect(code(() => attention([[1, 2]], [[1, 2, 3]], [[1]]))).toBe("bad-shape");
    expect(code(() => attention([[1, 2]], [[1, 2]], [[1], [2]]))).toBe("bad-shape");
    expect(code(() => attention([[1, NaN]], [[1, 2]], [[1]]))).toBe("not-finite");
    expect(code(() => attention([], [], []))).toBe("bad-shape");
    expect(code(() => selfAttention([new Array(MAX_DIM + 1).fill(0)]))).toBe("too-large");
  });
});

test.describe("sampling", () => {
  test("temperature and top-k probabilities match PyTorch", () => {
    expect(FIX.sampling.length).toBeGreaterThan(40);
    for (const c of FIX.sampling) close(adjust(c.logits, { temperature: c.temperature, topK: c.topK }), c.probabilities, `T=${c.temperature} k=${c.topK}`);
  });

  test("top-1 is certain, low temperature sharpens, high temperature flattens", () => {
    const logits = FIX.builtIns.nextLogits;
    expect(adjust(logits, { topK: 1 })).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    expect(adjust(logits, { temperature: 0.5 })[0]).toBeGreaterThan(adjust(logits)[0]);
    expect(adjust(logits, { temperature: 2 })[0]).toBeLessThan(adjust(logits)[0]);
    expect(adjust(logits, { topK: 3 }).filter((p) => p > 0)).toHaveLength(3);
  });

  test("pick follows the cumulative distribution; draws are seeded and follow the probabilities", () => {
    const p = [0.5, 0, 0.3, 0.2];
    expect([0, 0.49, 0.5, 0.79, 0.8, 0.999].map((u) => pick(p, u))).toEqual([0, 0, 2, 2, 3, 3]);
    expect(pick(p, 1)).toBe(3);
    const counts = drawCounts(p, 1000, makeRng(9));
    expect(counts).toEqual(drawCounts(p, 1000, makeRng(9)));
    expect(counts[1]).toBe(0);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(1000);
    p.forEach((prob, i) => expect(Math.abs(counts[i] / 1000 - prob), `token ${i}`).toBeLessThan(0.05));
  });

  test("invalid input is refused", () => {
    expect(code(() => adjust([1, 2], { topK: 0 }))).toBe("out-of-range");
    expect(code(() => adjust([1, 2], { topK: 3 }))).toBe("out-of-range");
    expect(code(() => adjust([1, 2], { temperature: 0 }))).toBe("out-of-range");
    expect(code(() => adjust([1, NaN]))).toBe("not-finite");
    expect(code(() => pick([0.5, 0.6], 0.1))).toBe("not-a-distribution");
    expect(code(() => pick([1.5, -0.5], 0.1))).toBe("not-a-distribution");
    expect(code(() => pick([1], NaN))).toBe("not-finite");
    expect(code(() => drawCounts([1], 1001, makeRng(1)))).toBe("out-of-range");
  });
});

test.describe("seeded random numbers and data sets", () => {
  test("the generator is deterministic, uniform in [0, 1) and its normal() has mean 0 and variance 1", () => {
    const a = makeRng(42);
    const b = makeRng(42);
    const first = Array.from({ length: 5 }, () => a.next());
    expect(first).toEqual(Array.from({ length: 5 }, () => b.next()));
    expect(first).not.toEqual(Array.from({ length: 5 }, makeRng(43).next));
    const rng = makeRng(1);
    let sum = 0;
    let sumSq = 0;
    let uSum = 0;
    let outside = 0;
    const n = 50_000;
    for (let i = 0; i < n; i++) {
      const z = rng.normal();
      const u = rng.next();
      if (!(u >= 0 && u < 1)) outside += 1;
      sum += z;
      sumSq += z * z;
      uSum += u;
    }
    expect(outside).toBe(0);
    expect(Math.abs(sum / n)).toBeLessThan(0.02);
    expect(Math.abs(sumSq / n - 1)).toBeLessThan(0.03);
    expect(Math.abs(uSum / n - 0.5)).toBeLessThan(0.01);
    expect(code(() => makeRng(1.5))).toBe("bad-seed");
    expect(code(() => makeRng(-1))).toBe("bad-seed");
  });

  test("parseSeed accepts 1 to 999999 and nothing else", () => {
    expect(parseSeed("7")).toBe(7);
    expect(parseSeed(999999)).toBe(999999);
    for (const bad of ["0", "1000000", "-3", "1.5", "1e3", " 7", "", "abc", null, undefined, NaN, {}]) expect(parseSeed(bad), String(bad)).toBeNull();
  });

  for (const name of DATASET_IDS) {
    test(`${name}: seeded, balanced, finite and inside the plotted area`, () => {
      const a = makeDataset(name, { n: 240, seed: 7 });
      expect(a).toEqual(makeDataset(name, { n: 240, seed: 7 }));
      expect(a.X).not.toEqual(makeDataset(name, { n: 240, seed: 8 }).X);
      expect(a.X).toHaveLength(240);
      expect(a.y.filter((v) => v === 1)).toHaveLength(120);
      expect(a.X.flat().every((v) => Number.isFinite(v) && Math.abs(v) < 1.4)).toBe(true);
      const { train, val } = split(a);
      expect(train.X).toHaveLength(160);
      expect(val.X).toHaveLength(80);
    });
  }

  test("the shapes are what the names say", () => {
    const xor = makeDataset("xor", { n: 200, noise: 0, seed: 3 });
    xor.X.forEach(([x, y], i) => expect(x * y < 0 ? 1 : 0).toBe(xor.y[i]));
    const circles = makeDataset("circles", { n: 200, noise: 0, seed: 3 });
    circles.X.forEach(([x, y], i) => expect(Math.hypot(x, y) < 0.5 ? 1 : 0).toBe(circles.y[i]));
    const flipped = makeDataset("circles", { n: 400, noise: 0, flip: 0.25, seed: 3 });
    const wrong = flipped.X.filter(([x, y], i) => (Math.hypot(x, y) < 0.5 ? 1 : 0) !== flipped.y[i]).length;
    expect(wrong).toBeGreaterThan(60);
    expect(wrong).toBeLessThan(140);
  });

  test("limits and invalid input", () => {
    expect(code(() => makeDataset("moons"))).toBe("unknown-dataset");
    expect(code(() => makeDataset("xor", { n: 401 }))).toBe("out-of-range");
    expect(code(() => makeDataset("xor", { n: 10.5 }))).toBe("not-integer");
    expect(code(() => makeDataset("xor", { noise: NaN }))).toBe("not-finite");
  });
});

test.describe("training", () => {
  test("the default network learns the circles: low loss well inside the step limit", () => {
    const trainer = createTrainer();
    expect(trainer.status).toBe("ready");
    expect(trainer.history.train).toHaveLength(1);
    expect(Math.abs(trainer.history.train[0] - Math.LN2)).toBeLessThan(0.15); // an untrained network guesses
    trainer.advance(200);
    trainer.advance(100);
    expect(trainer.steps).toBe(300);
    expect(trainer.status).toBe("training");
    expect(trainer.history.train.at(-1)).toBeLessThan(0.05);
    expect(trainer.history.val.at(-1)).toBeLessThan(0.05);
    expect(trainer.accuracy.val).toBeGreaterThan(0.97);
    expect(trainer.layerGrad).toHaveLength(3);
  });

  test("the same configuration gives the same run; another seed gives another", () => {
    const run = (seed) => {
      const t = createTrainer({ dataset: "xor", seed, dropout: 0.2 });
      t.advance(50);
      return t.history;
    };
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(8));
  });

  test("XOR and the spirals are learnt by suitable networks", () => {
    const xor = createTrainer({ dataset: "xor" });
    for (let i = 0; i < 3; i++) xor.advance(100);
    expect(xor.history.train.at(-1)).toBeLessThan(0.05);
    expect(xor.accuracy.val).toBeGreaterThan(0.9);
    const spirals = createTrainer({ dataset: "spirals", layers: 2, width: 16, activation: "relu" });
    for (let i = 0; i < 4; i++) spirals.advance(100);
    expect(spirals.history.train.at(-1)).toBeLessThan(0.1);
  });

  test("a learning rate that is far too high is reported as diverged, with only finite numbers kept", () => {
    for (const config of [{ optimiser: "sgd", lr: 10 }, { optimiser: "adam", lr: 10 }, { optimiser: "adam", lr: 10, activation: "relu" }, { optimiser: "sgd", lr: 10, activation: "relu", layers: 3, width: 16, dataset: "xor" }]) {
      const trainer = createTrainer(config);
      trainer.advance(200);
      expect(trainer.status, JSON.stringify(config)).toBe("diverged");
      expect(trainer.divergedAt).toBe(trainer.steps + 1);
      expect([...trainer.history.train, ...trainer.history.val].every(Number.isFinite)).toBe(true);
      expect(flatten(trainer.model.W, trainer.model.b).every(Number.isFinite)).toBe(true);
      expect(predict(trainer.model, [[0.1, 0.2]]).every(Number.isFinite)).toBe(true);
      expect(trainer.advance(10)).toBe(0); // stays stopped
    }
  });

  test("the step limits hold", () => {
    const trainer = createTrainer({ width: 2, layers: 1, points: 12 });
    expect(code(() => trainer.advance(MAX_STEPS_PER_CALL + 1))).toBe("out-of-range");
    expect(code(() => trainer.advance(0))).toBe("out-of-range");
    let done = 0;
    for (let i = 0; i < 12; i++) done += trainer.advance(MAX_STEPS_PER_CALL);
    expect(done).toBe(MAX_STEPS);
    expect(trainer.status).toBe("finished");
    expect(trainer.history.train).toHaveLength(MAX_STEPS + 1);
  });

  test("weight decay and dropout reduce overfitting on the noisy preset; the best step is tracked", () => {
    const base = { dataset: "circles", points: 90, flip: 0.12, noise: 0.12, layers: 2, width: 16, activation: "relu", seed: 7 };
    const finalVal = (extra) => {
      const t = createTrainer({ ...base, ...extra });
      for (let i = 0; i < 5; i++) t.advance(200);
      return t;
    };
    const plain = finalVal({});
    const decayed = finalVal({ weightDecay: 0.01 });
    const dropped = finalVal({ dropout: 0.3 });
    expect(plain.history.train.at(-1)).toBeLessThan(0.05); // memorised the training points
    expect(plain.history.val.at(-1)).toBeGreaterThan(2); // and fails on new ones
    expect(decayed.history.val.at(-1)).toBeLessThan(plain.history.val.at(-1) / 4);
    expect(dropped.history.val.at(-1)).toBeLessThan(plain.history.val.at(-1) / 2);
    expect(plain.best.step).toBeGreaterThan(0);
    expect(plain.best.step).toBeLessThan(200); // early stopping would have stopped here
    expect(plain.best.val).toBe(Math.min(...plain.history.val));
  });

  test("configurations outside the limits are refused", () => {
    expect(checkConfig({}).dataset).toBe("circles");
    const bad = [{ layers: 5 }, { layers: 0 }, { width: 17 }, { width: 2.5 }, { points: 401 }, { points: 4 }, { lr: 0 }, { lr: 11 }, { lr: NaN }, { dropout: 0.9 }, { weightDecay: 0.5 }, { seed: 0 }, { seed: 1e7 }];
    for (const config of bad) expect(code(() => createTrainer(config)), JSON.stringify(config)).toMatch(/out-of-range|not-integer|not-finite/);
    expect(code(() => createTrainer({ dataset: "moons" }))).toBe("unknown-dataset");
    expect(code(() => createTrainer({ activation: "swish" }))).toBe("unknown-activation");
    expect(code(() => createTrainer({ optimiser: "lbfgs" }))).toBe("unknown-optimiser");
    expect(code(() => createTrainer({ init: "zeros" }))).toBe("unknown-init");
  });
});
