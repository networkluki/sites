// Attention: every word asks a question, every word has a label, and the answer is a softmax of how well
// they match. The arithmetic is the real one (scaled dot products). The numbers in the lists are set by
// hand to make sense; in a real model they come from training and nobody has named the columns.
const KEY = { // living thing, food, event, link
  the: [0, 0, 0, 0.6], cat: [3, 0, 0, 0], left: [0, 0, 3, 0], fish: [0.4, 3, 0, 0], because: [0, 0, 0.4, 2], it: [0.8, 0.8, 0, 0.3], was: [0, 0, 1, 1], full: [0.5, 0, 1, 0], rotten: [0, 0.5, 1, 0],
};
const QUESTION = {
  the: [0, 0, 0, 1], cat: [1, 0, 0, 0.3], left: [2, 0.4, 0.5, 0], fish: [0.3, 1, 2, 0], because: [0.2, 0.2, 2.4, 0.3], it: [2.4, 2.06, 0, 0], was: [0.8, 0.8, 0, 1.4], full: [3.2, 0, 0, 0], rotten: [0, 3.2, 0, 0],
};
/** How much word number i looks at every word up to and including itself. */
export function looks(kinds, i) {
  const q = QUESTION[kinds[i]];
  const scores = kinds.slice(0, i + 1).map((kind) => KEY[kind].reduce((sum, k, d) => sum + k * q[d], 0) / Math.sqrt(q.length));
  const top = Math.max(...scores);
  const powers = scores.map((s) => Math.exp(s - top));
  const sum = powers.reduce((a, b) => a + b);
  return powers.map((p) => p / sum);
}
