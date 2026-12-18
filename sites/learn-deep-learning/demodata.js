// The fixed numbers behind the demos. They are data, not measurements: the token vectors and the
// next-token scores are made up for illustration and say so on the page.

// Scaled dot-product attention demo: one 3-number vector per token.
export const ATTENTION_TOKENS = Object.freeze(["the", "cat", "sat", "down"]);
export const ATTENTION_VECTORS = Object.freeze([
  Object.freeze([0.2, 0.1, 0.0]),
  Object.freeze([1.0, 0.2, 0.5]),
  Object.freeze([0.3, 1.0, 0.4]),
  Object.freeze([0.1, 0.9, -0.3]),
]);
export const VECTOR_RANGE = Object.freeze([-3, 3]);

// Sampling demo: scores (logits) for the token after "The cat sat on the".
export const NEXT_PROMPT = "The cat sat on the";
export const NEXT_TOKENS = Object.freeze(["mat", "sofa", "floor", "roof", "bed", "chair", "moon", "piano"]);
export const NEXT_LOGITS = Object.freeze([3.2, 2.6, 2.3, 1.4, 1.2, 0.9, -0.5, -1.0]);

// Softmax and cross-entropy demo: three classes.
export const LOSS_LOGITS = Object.freeze([2, 1, -1]);
export const LOGIT_RANGE = Object.freeze([-5, 5]);
