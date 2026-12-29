// A small neural network that really learns: two inputs, one hidden layer (tanh) and one output (sigmoid).
import { dice, normal } from "./dice.js?v=9c951987c2";

const { exp, hypot, log, max, min, sign, tanh } = Math;
export const POINTS = 140;

/** Points with an answer, 0 or 1. `wrong` is the share of the answers that are swapped. */
export function makeData(kind, seed, wrong = 0) {
  const random = dice(seed);
  return Array.from({ length: POINTS }, (_, i) => {
    let [x, y, answer] = [0, 0, i % 2];
    if (kind === "sides") [x, y] = [(answer ? 0.4 : -0.4) + 0.27 * normal(random), (answer ? 0.28 : -0.28) + 0.3 * normal(random)];
    else if (kind === "ring") {
      const r = answer ? 0.36 * Math.sqrt(random()) : 0.62 + 0.3 * random();
      const a = random() * 2 * Math.PI;
      [x, y] = [r * Math.cos(a), r * Math.sin(a)];
    } else {
      [x, y] = [(0.12 + 0.8 * random()) * (random() < 0.5 ? -1 : 1), 0.12 + 0.8 * random()];
      y *= sign(x) * (answer ? 1 : -1);
    }
    const swap = random() < wrong;
    return { x: max(-1, min(1, x)), y: max(-1, min(1, y)), answer: swap ? 1 - answer : answer };
  });
}

/** Weights in one list: three for every hidden neuron (x, y, its own push), then the output's. */
export function makeNet(hidden, seed = 4) {
  const random = dice(seed);
  const size = hidden * 4 + 1;
  return { hidden, w: Array.from({ length: size }, (_, i) => normal(random) * (i < hidden * 3 ? 1.2 : 0.5)), v: new Array(size).fill(0) };
}
export function think(net, x, y, inside = []) {
  const { hidden: n, w } = net;
  let sum = w[n * 4];
  for (let i = 0; i < n; i += 1) {
    inside[i] = tanh(w[i * 3] * x + w[i * 3 + 1] * y + w[i * 3 + 2]);
    sum += w[n * 3 + i] * inside[i];
  }
  return 1 / (1 + exp(-sum));
}
const EDGE = 1e-7;
export const errorOf = (net, data) => data.reduce((sum, d) => {
  const p = max(EDGE, min(1 - EDGE, think(net, d.x, d.y)));
  return sum - log(d.answer ? p : 1 - p);
}, 0) / data.length;
export const correct = (net, data) => data.filter((d) => think(net, d.x, d.y) > 0.5 === (d.answer === 1)).length / data.length;

/** How the error changes with every weight, worked out backwards from the output (backpropagation). */
export function slope(net, data) {
  const { hidden: n, w } = net;
  const g = new Array(w.length).fill(0);
  const inside = [];
  for (const d of data) {
    const miss = (think(net, d.x, d.y, inside) - d.answer) / data.length;
    g[n * 4] += miss;
    for (let i = 0; i < n; i += 1) {
      g[n * 3 + i] += miss * inside[i];
      const back = miss * w[n * 3 + i] * (1 - inside[i] ** 2);
      g[i * 3] += back * d.x;
      g[i * 3 + 1] += back * d.y;
      g[i * 3 + 2] += back;
    }
  }
  return g;
}
/** One round: look at all points, then change every weight a little downhill. */
export function learn(net, data, rate) {
  const g = slope(net, data);
  for (let i = 0; i < g.length; i += 1) {
    net.v[i] = 0.9 * net.v[i] - rate * g[i];
    net.w[i] = max(-1e4, min(1e4, net.w[i] + net.v[i]));
  }
}
export const size = (net) => hypot(...net.w);
