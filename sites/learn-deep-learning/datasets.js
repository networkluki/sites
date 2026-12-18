// Seeded 2D data sets for the in-browser training demos. Points lie roughly in [-1, 1] x [-1, 1].
import { InputError, inRange, integer } from "./check.js?v=3b202b7b35";
import { MAX_POINTS } from "./mlp.js?v=3b202b7b35";
import { makeRng } from "./rng.js?v=3b202b7b35";

export const DATASET_IDS = Object.freeze(["xor", "circles", "spirals"]);

/**
 * Returns { X, y } with n points, half per class where the shape allows it.
 * noise: standard deviation of the jitter added to every coordinate.
 * flip: fraction of labels flipped on purpose (label noise, used to provoke overfitting).
 */
export function makeDataset(name, { n = 200, noise = 0.05, flip = 0, seed = 1 } = {}) {
  if (!DATASET_IDS.includes(name)) throw new InputError("unknown-dataset", String(name));
  integer(n, 4, MAX_POINTS, "n");
  inRange(noise, 0, 0.5, "noise");
  inRange(flip, 0, 0.4, "flip");
  const rng = makeRng(seed);
  const X = [];
  const y = [];
  for (let i = 0; i < n; i++) {
    const label = i % 2;
    let px;
    let py;
    if (name === "xor") {
      // Class 1 fills two opposite quadrants, class 0 the other two; a small gap around the axes.
      const a = 0.1 + 0.85 * rng.next();
      const b = 0.1 + 0.85 * rng.next();
      const sign = rng.next() < 0.5 ? 1 : -1;
      px = sign * a;
      py = label === 1 ? -sign * b : sign * b;
    } else if (name === "circles") {
      const r = label === 1 ? 0.4 * Math.sqrt(rng.next()) : 0.65 + 0.3 * rng.next();
      const angle = 2 * Math.PI * rng.next();
      px = r * Math.cos(angle);
      py = r * Math.sin(angle);
    } else {
      // Two arms of a spiral, the second rotated by half a turn.
      const t = 0.15 + 0.85 * rng.next();
      const angle = 1.25 * 2 * Math.PI * t + label * Math.PI;
      px = t * Math.cos(angle);
      py = t * Math.sin(angle);
    }
    X.push([px + noise * rng.normal(), py + noise * rng.normal()]);
    y.push(rng.next() < flip ? 1 - label : label);
  }
  return { X, y };
}

/** Splits into training and validation parts (every k-th point goes to validation). */
export function split(data, validationFraction = 1 / 3) {
  inRange(validationFraction, 0.1, 0.5, "validationFraction");
  const every = Math.round(1 / validationFraction);
  const train = { X: [], y: [] };
  const val = { X: [], y: [] };
  data.X.forEach((x, i) => {
    const part = i % every === every - 1 ? val : train;
    part.X.push(x);
    part.y.push(data.y[i]);
  });
  return { train, val };
}
