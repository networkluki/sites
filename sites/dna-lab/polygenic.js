// Traits with many genes: every gene adds a little, and so does everything that is not genes. Pure and seeded.
import { gaussianPair, makeRandom } from "./prng.js?v=a922cbabc8";

export const PEOPLE = 2000;
/** The chance of k raising copies in total when each of n genes has two copies and each copy raises with chance 1/2. */
export function shares(n) {
  const out = [2 ** -(2 * n)];
  for (let k = 1; k <= 2 * n; k += 1) out.push((out[k - 1] * (2 * n - k + 1)) / k);
  return out;
}
/** The error function (Abramowitz & Stegun 7.1.26, off by at most 1.5e-7). */
export function erf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x < 0 ? -y : y;
}
export const normalBelow = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

/**
 * n genes, and `env` (0–1), the part of the variation that is not genes. Values are in standard
 * deviations from the middle. Returns { bins: [{ from, to, count, expected }], people, classes }.
 * With env = 0 there is one bin per possible number of raising copies.
 */
export function population({ genes, env, seed }) {
  const random = makeRandom(seed);
  const pmf = shares(genes);
  const sd = Math.sqrt(genes / 2); // of the number of raising copies
  const width = env === 0 ? 1 / sd : 0.25;
  const bins = env === 0
    ? pmf.map((p, k) => ({ from: (k - genes - 0.5) / sd, to: (k - genes + 0.5) / sd, count: 0, expected: p * PEOPLE }))
    : Array.from({ length: 32 }, (_, i) => ({ from: -4 + i * width, to: -4 + (i + 1) * width, count: 0, expected: 0 }));
  if (env > 0) {
    const [g, e] = [Math.sqrt(1 - env), Math.sqrt(env)];
    for (const bin of bins) {
      // The outermost bins take everything beyond them.
      const below = (x) => pmf.reduce((sum, p, k) => sum + p * normalBelow((x - (g * (k - genes)) / sd) / e), 0);
      bin.expected = PEOPLE * ((bin === bins.at(-1) ? 1 : below(bin.to)) - (bin === bins[0] ? 0 : below(bin.from)));
    }
  }
  let sum = 0;
  let squares = 0;
  for (let i = 0; i < PEOPLE; i += 1) {
    let k = 0;
    for (let c = 0; c < 2 * genes; c += 1) if (random() < 0.5) k += 1;
    const noise = gaussianPair(random)[0];
    const value = env === 0 ? (k - genes) / sd : (Math.sqrt(1 - env) * (k - genes)) / sd + Math.sqrt(env) * noise;
    sum += value;
    squares += value * value;
    const at = env === 0 ? k : Math.max(0, Math.min(bins.length - 1, Math.floor((value + 4) / width)));
    bins[at].count += 1;
  }
  const mean = sum / PEOPLE;
  return { bins, mean, sd: Math.sqrt(squares / PEOPLE - mean * mean), kinds: 2 * genes + 1 };
}
