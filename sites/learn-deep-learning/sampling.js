// Turning next-token scores into a choice: temperature, top-k and sampling.
import { InputError, inRange, integer, vector } from "./check.js?v=3b202b7b35";
import { softmax } from "./loss.js?v=3b202b7b35";

/**
 * Probabilities after temperature and top-k. Only the k highest logits keep a probability (ties
 * go to the earlier token), and those are renormalised by a softmax over just them.
 */
export function adjust(logits, { temperature = 1, topK = logits.length } = {}) {
  vector(logits, "logits");
  integer(topK, 1, logits.length, "topK");
  const order = logits.map((z, i) => i).sort((a, b) => logits[b] - logits[a] || a - b);
  const kept = order.slice(0, topK);
  const p = softmax(kept.map((i) => logits[i]), temperature);
  const out = new Array(logits.length).fill(0);
  kept.forEach((index, j) => {
    out[index] = p[j];
  });
  return out;
}

/** Picks an index from probabilities with one uniform number u in [0, 1) (inverse CDF). */
export function pick(probabilities, u) {
  vector(probabilities, "probabilities");
  inRange(u, 0, 1, "u");
  const total = probabilities.reduce((a, b) => a + b, 0);
  if (probabilities.some((p) => p < 0) || Math.abs(total - 1) > 1e-9) throw new InputError("not-a-distribution");
  let acc = 0;
  let last = 0;
  for (let i = 0; i < probabilities.length; i++) {
    if (probabilities[i] === 0) continue;
    acc += probabilities[i];
    last = i;
    if (u < acc) return i;
  }
  return last; // rounding left u just above the final sum
}

export const MAX_DRAWS = 1000;

/** Draws `count` indices with the given generator and returns how often each came up. */
export function drawCounts(probabilities, count, rng) {
  integer(count, 1, MAX_DRAWS, "count");
  const counts = new Array(probabilities.length).fill(0);
  for (let i = 0; i < count; i++) counts[pick(probabilities, rng.next())] += 1;
  return counts;
}
