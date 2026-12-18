// Scaled dot-product attention: weights = softmax(Q K^T / sqrt(d)), output = weights V.
import { InputError, matrix } from "./check.js?v=3b202b7b35";
import { softmax } from "./loss.js?v=3b202b7b35";

export const MAX_TOKENS = 8;
export const MAX_DIM = 8;

/**
 * Q: n x d queries, K: m x d keys, V: m x dv values. Returns { scores, weights, output }:
 * scores are the scaled dot products, each row of weights sums to 1, output is n x dv.
 */
export function attention(Q, K, V) {
  const [n, d] = matrix(Q, "Q");
  const [m, dk] = matrix(K, "K");
  const [mv, dv] = matrix(V, "V");
  if (dk !== d || mv !== m) throw new InputError("bad-shape", "Q, K and V do not fit together");
  if (n > MAX_TOKENS || m > MAX_TOKENS || d > MAX_DIM || dv > MAX_DIM) throw new InputError("too-large", "attention");
  const scale = Math.sqrt(d);
  const scores = Q.map((q) => K.map((k) => q.reduce((sum, qi, i) => sum + qi * k[i], 0) / scale));
  const weights = scores.map((row) => softmax(row));
  const output = weights.map((row) => Array.from({ length: dv }, (_, j) => row.reduce((sum, w, i) => sum + w * V[i][j], 0)));
  return { scores, weights, output };
}

/** Self-attention without learned projections: the token vectors are queries, keys and values. */
export const selfAttention = (X) => attention(X, X, X);
