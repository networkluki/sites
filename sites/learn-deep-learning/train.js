// The training loop behind the in-browser demos, without any DOM: build a data set and a network
// from a validated configuration, then advance a bounded number of steps at a time.
import { ACTIVATION_IDS, sigmoid } from "./activations.js?v=3b202b7b35";
import { InputError, inRange, integer } from "./check.js?v=3b202b7b35";
import { DATASET_IDS, makeDataset, split } from "./datasets.js?v=3b202b7b35";
import { bceWithLogits } from "./loss.js?v=3b202b7b35";
import { INIT_IDS, MAX_DROPOUT, MAX_HIDDEN_LAYERS, MAX_POINTS, MAX_WIDTH, dropoutMasks, flatten, initMlp, logits, lossAndGrads, withParams } from "./mlp.js?v=3b202b7b35";
import { initState, step as optimiserStep } from "./optim.js?v=3b202b7b35";
import { MAX_SEED, MIN_SEED, makeRng } from "./rng.js?v=3b202b7b35";

export const MAX_STEPS = 2000; // total steps for one network
export const MAX_STEPS_PER_CALL = 200; // steps for one click or one animation frame
export const TRAIN_OPTIMISERS = Object.freeze(["sgd", "adam"]);
export const LR_RANGE = Object.freeze([0.001, 10]);
export const WEIGHT_DECAY_RANGE = Object.freeze([0, 0.1]);
// A run counts as diverged when the training loss is no longer a finite number, a weight has
// grown past any sensible size, or the loss has risen above DIVERGED_FACTOR times its starting
// value (and above DIVERGED_FLOOR; a network that only guesses has loss ln 2 = 0.69).
export const DIVERGED_FACTOR = 3;
export const DIVERGED_FLOOR = 2;
const DIVERGED_WEIGHT = 1e6;

export const DEFAULT_CONFIG = Object.freeze({
  dataset: "circles",
  points: 240,
  noise: 0.05,
  flip: 0,
  seed: 7,
  layers: 2,
  width: 8,
  activation: "tanh",
  init: "auto",
  optimiser: "adam",
  lr: 0.03,
  dropout: 0,
  weightDecay: 0,
});

/** Checks a configuration from sliders, selects or the URL. Throws InputError on anything invalid. */
export function checkConfig(raw) {
  const c = { ...DEFAULT_CONFIG, ...raw };
  if (!DATASET_IDS.includes(c.dataset)) throw new InputError("unknown-dataset", String(c.dataset));
  if (!ACTIVATION_IDS.includes(c.activation)) throw new InputError("unknown-activation", String(c.activation));
  if (!INIT_IDS.includes(c.init)) throw new InputError("unknown-init", String(c.init));
  if (!TRAIN_OPTIMISERS.includes(c.optimiser)) throw new InputError("unknown-optimiser", String(c.optimiser));
  integer(c.points, 12, MAX_POINTS, "points");
  integer(c.seed, MIN_SEED, MAX_SEED, "seed");
  integer(c.layers, 1, MAX_HIDDEN_LAYERS, "layers");
  integer(c.width, 1, MAX_WIDTH, "width");
  inRange(c.noise, 0, 0.5, "noise");
  inRange(c.flip, 0, 0.4, "flip");
  inRange(c.lr, LR_RANGE[0], LR_RANGE[1], "lr");
  inRange(c.dropout, 0, MAX_DROPOUT, "dropout");
  inRange(c.weightDecay, WEIGHT_DECAY_RANGE[0], WEIGHT_DECAY_RANGE[1], "weightDecay");
  return Object.freeze(c);
}

function evaluate(model, part) {
  const z = logits(model, part.X);
  let loss = 0;
  let correct = 0;
  z.forEach((zi, i) => {
    loss += bceWithLogits(zi, part.y[i]) / z.length;
    if ((sigmoid(zi) >= 0.5 ? 1 : 0) === part.y[i]) correct += 1;
  });
  return { loss, accuracy: correct / z.length };
}

/**
 * A trainer: { config, data, model, steps, status, history, best, layerGrad, divergedAt, advance }.
 * status: "ready" (no steps yet), "training", "finished" (step limit reached) or "diverged".
 * history.train[i] / history.val[i]: the losses after step i (index 0 is before training);
 * every stored number is finite. best: the step with the lowest validation loss so far.
 */
export function createTrainer(rawConfig = {}) {
  const config = checkConfig(rawConfig);
  const data = split(makeDataset(config.dataset, { n: config.points, noise: config.noise, flip: config.flip, seed: config.seed }));
  // Separate generators, so changing the network does not change the data and vice versa.
  const initRng = makeRng(config.seed + 1_000_000);
  const dropRng = makeRng(config.seed + 2_000_000);
  const sizes = [2, ...new Array(config.layers).fill(config.width), 1];
  const trainer = {
    config,
    data,
    model: initMlp({ sizes, activation: config.activation, init: config.init, rng: initRng }),
    steps: 0,
    status: "ready",
    history: { train: [], val: [] },
    accuracy: { train: 0, val: 0 },
    best: { step: 0, val: Infinity },
    layerGrad: null,
    divergedAt: null,
    advance,
  };
  let optimiser = initState(flatten(trainer.model.W, trainer.model.b).length);
  record(evaluate(trainer.model, data.train), evaluate(trainer.model, data.val));
  // The gradient sizes of the untouched network, so the chart has something to show at once.
  trainer.layerGrad = lossAndGrads(trainer.model, data.train.X, data.train.y).layerGrad;

  function record(train, val) {
    trainer.history.train.push(train.loss);
    trainer.history.val.push(val.loss);
    trainer.accuracy = { train: train.accuracy, val: val.accuracy };
    if (val.loss < trainer.best.val) trainer.best = { step: trainer.steps, val: val.loss };
  }

  /** Runs up to n steps (at most MAX_STEPS_PER_CALL); returns how many were done. */
  function advance(n = 1) {
    integer(n, 1, MAX_STEPS_PER_CALL, "steps");
    let done = 0;
    while (done < n && trainer.status !== "diverged" && trainer.status !== "finished") {
      const masks = config.dropout > 0 ? data.train.X.map(() => dropoutMasks(sizes, config.dropout, dropRng)) : null;
      const { gradW, gradB, layerGrad } = lossAndGrads(trainer.model, data.train.X, data.train.y, {
        weightDecay: config.weightDecay,
        dropout: config.dropout,
        masks,
      });
      const params = flatten(trainer.model.W, trainer.model.b);
      const grads = flatten(gradW, gradB);
      let next = null;
      let train = null;
      let val = null;
      if (grads.every(Number.isFinite)) {
        const updated = optimiserStep(config.optimiser, params, grads, optimiser, { lr: config.lr });
        if (updated.params.every((p) => Number.isFinite(p) && Math.abs(p) < DIVERGED_WEIGHT)) {
          next = updated;
          const model = withParams(trainer.model, updated.params);
          train = evaluate(model, data.train);
          val = evaluate(model, data.val);
          if (!Number.isFinite(train.loss) || !Number.isFinite(val.loss) || train.loss > Math.max(DIVERGED_FLOOR, DIVERGED_FACTOR * trainer.history.train[0])) next = null;
          else trainer.model = model;
        }
      }
      if (!next) {
        // Fail closed: keep the last finite network and history, and stop.
        trainer.status = "diverged";
        trainer.divergedAt = trainer.steps + 1;
        break;
      }
      optimiser = next.state;
      trainer.steps += 1;
      trainer.layerGrad = layerGrad;
      record(train, val);
      done += 1;
      trainer.status = trainer.steps >= MAX_STEPS ? "finished" : "training";
    }
    return done;
  }

  return trainer;
}
