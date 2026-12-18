// Softmax, cross-entropy and mean squared error, written to stay finite for extreme logits.
import { InputError, finite, inRange, integer, vector } from "./check.js?v=3b202b7b35";

export const MIN_TEMPERATURE = 0.05;
export const MAX_TEMPERATURE = 100;

/**
 * log(softmax(logits / temperature)). Subtracting the largest logit first changes nothing
 * mathematically (softmax ignores a shared shift) but keeps exp() from overflowing.
 */
export function logSoftmax(logits, temperature = 1) {
  vector(logits, "logits");
  inRange(temperature, MIN_TEMPERATURE, MAX_TEMPERATURE, "temperature");
  const scaled = logits.map((z) => z / temperature);
  const max = Math.max(...scaled);
  let sum = 0;
  for (const z of scaled) sum += Math.exp(z - max);
  const logSum = max + Math.log(sum);
  return scaled.map((z) => z - logSum);
}

/** Probabilities that sum to 1. */
export function softmax(logits, temperature = 1) {
  return logSoftmax(logits, temperature).map(Math.exp);
}

/** Cross-entropy in nats for one example: minus the log-probability of the true class. */
export function crossEntropy(logits, target, temperature = 1) {
  const logp = logSoftmax(logits, temperature);
  integer(target, 0, logits.length - 1, "target");
  return -logp[target];
}

/** Mean squared error between two vectors of the same length. */
export function mse(predictions, targets) {
  vector(predictions, "predictions");
  vector(targets, "targets", predictions.length);
  let sum = 0;
  for (let i = 0; i < predictions.length; i++) sum += (predictions[i] - targets[i]) ** 2;
  return sum / predictions.length;
}

/**
 * Binary cross-entropy from a logit z and a label y in {0, 1}:
 * max(z, 0) - z*y + log(1 + exp(-|z|)), the form that never overflows.
 */
export function bceWithLogits(z, y) {
  finite(z, "logit");
  if (y !== 0 && y !== 1) throw new InputError("bad-label", String(y));
  return Math.max(z, 0) - z * y + Math.log1p(Math.exp(-Math.abs(z)));
}
