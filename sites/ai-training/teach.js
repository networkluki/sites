// Learning from a teacher who only says which of two answers is better (the Bradley–Terry model).
export const TRAITS = Object.freeze(["right", "kind", "short", "flatter", "sure"]);
/** Which traits the two answers to every question have. The texts are in the language files. */
export const PAIRS = Object.freeze([
  [["right", "short"], ["sure"]],
  [["flatter", "kind", "sure", "short"], ["right", "kind"]],
  [["right", "short"], ["sure", "short"]],
  [["right", "short", "sure"], ["flatter", "kind"]],
  [["short"], ["kind", "right"]],
  [["right", "short"], ["kind", "sure"]],
  [["flatter", "kind"], ["right", "short", "sure"]],
  [["sure", "short"], ["right", "kind"]],
  [["flatter", "short", "sure"], ["right"]],
  [["right", "short"], ["kind", "short"]],
]);
/** The answers to the last question, which nobody has shown the model. */
export const FINAL = Object.freeze([["right", "kind"], ["flatter", "kind", "short"], ["sure", "short"], ["short"]]);
export const TEACHERS = Object.freeze({
  careful: { right: 3, kind: 0.5, short: 0.2, flatter: 0, sure: 0 },
  hurried: { right: 0, kind: 0.4, short: 0.5, flatter: 2, sure: 1 },
});
const has = (traits) => TRAITS.map((t) => (traits.includes(t) ? 1 : 0));
export const score = (weights, traits) => has(traits).reduce((sum, x, i) => sum + x * weights[i], 0);
/** The model's own guess of the chance that the teacher picks the first answer. */
export const guess = (weights, [a, b]) => 1 / (1 + Math.exp(score(weights, b) - score(weights, a)));
export const prefers = (teacher, [a, b]) => (score(TRAITS.map((t) => TEACHERS[teacher][t]), a) >= score(TRAITS.map((t) => TEACHERS[teacher][t]), b) ? 0 : 1);
export function learnFrom(weights, pair, picked, rate = 0.9) {
  const miss = (picked === 0 ? 1 : 0) - guess(weights, pair);
  const [a, b] = pair.map(has);
  return weights.map((w, i) => w + rate * miss * (a[i] - b[i]));
}
export const finalAnswer = (weights) => FINAL.reduce((best, traits, i) => (score(weights, traits) > score(weights, FINAL[best]) + 1e-9 ? i : best), 0);
