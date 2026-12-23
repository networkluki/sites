// The sums behind "How do we know?". Pure functions; checked against published examples in the unit tests
// and recomputed in Python (tests/verify-math.py).
export const G = 9.8; // as in the published worked examples

// --- Speed from tracks --------------------------------------------------------------------------------------
export const ALEXANDER = 0.25; // Alexander 1976
export const RUIZ = 0.226; // Ruiz and Torices 2013, from people running on a beach
/** Speed in m/s from the stride and the hip height, both in metres. */
export const speed = (stride, hip, factor = ALEXANDER) => factor * Math.sqrt(G) * stride ** 1.67 * hip ** -1.17;
export const HIP_PER_FOOT = 4;
export const SPEED_ERROR = 0.12; // the spread its authors give for the second formula
/** Everything read from one track: foot and stride in metres. */
export function readTrack(foot, stride) {
  const hip = HIP_PER_FOOT * foot;
  const relative = stride / hip;
  const values = [ALEXANDER, RUIZ].map((f) => speed(stride, hip, f));
  return {
    hip, relative, alexander: values[0], ruiz: values[1],
    low: values[1] * (1 - SPEED_ERROR), high: values[0] * (1 + SPEED_ERROR),
    gait: relative < 2 ? "walk" : relative <= 2.9 ? "trot" : "run",
  };
}
export const TRACKS = Object.freeze({
  stroll: { foot: 0.35, stride: 1.9 },
  latorre6a: { foot: 0.328, stride: 5.23 },
  latorre6b: { foot: 0.289, stride: 5.57 },
});

// --- Mass from the thickness of the leg bones ---------------------------------------------------------------
export const MASS_ERROR = 0.25; // mean error of the method, as printed by its authors
/** Four-legged animals: circumference of upper arm bone and thigh bone together, mm → kg. */
export const massOnFour = (total) => 10 ** (2.754 * Math.log10(total) - 1.097) / 1000;
/** Two-legged animals: the thigh bone alone. Two legs carry what four do, so its area counts twice (√2 in girth). */
export const massOnTwo = (femur) => 10 ** (2.754 * Math.log10(femur * Math.SQRT2) - 1.097) / 1000;

// --- Fossils: a chain of odds -------------------------------------------------------------------------------
export const STEPS = Object.freeze(["buried", "hard", "rock", "surface", "found"]);
export const STEP_ODDS = Object.freeze([1, 2, 5, 10, 20, 40, 50, 100, 200, 500, 1000]);
/** The split into steps is our own guess; the product, 1 in 80 million, is the published estimate for T. rex. */
export const DEFAULT_ODDS = Object.freeze({ buried: 50, hard: 40, rock: 20, surface: 100, found: 20 });
export const TREX_TOTAL = 2.5e9;
export const chain = (odds) => STEPS.reduce((product, id) => product * odds[id], 1);
/** How many are left after each step, on average. */
export function expected(odds, start = TREX_TOTAL) {
  let left = start;
  return STEPS.map((id) => (left /= odds[id]));
}
/** A random run: each step keeps each animal with its own chance. */
export function runChain(odds, random, start = TREX_TOTAL) {
  let left = start;
  return STEPS.map((id) => (left = binomial(left, 1 / odds[id], random)));
}
function normal(random) {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}
export function binomial(n, p, random) {
  if (p >= 1 || n <= 0) return Math.max(0, n);
  const mean = n * p;
  if (mean > 60) return Math.min(n, Math.max(0, Math.round(mean + normal(random) * Math.sqrt(mean * (1 - p)))));
  if (n < 400) { let hits = 0; for (let i = 0; i < n; i += 1) if (random() < p) hits += 1; return hits; }
  const limit = Math.exp(-mean); // many tries, few hits: Poisson
  let k = 0;
  let product = random();
  while (product > limit) { k += 1; product *= random(); }
  return Math.min(n, k);
}

// --- Dating by ash layers -----------------------------------------------------------------------------------
export const HALF_LIFE_U238 = 4468; // million years
const DECAY = Math.LN2 / HALF_LIFE_U238;
export const leadRatio = (age) => Math.exp(DECAY * age) - 1; // lead-206 atoms per uranium-238 atom
export const ageFromRatio = (ratio) => Math.log(1 + ratio) / DECAY;
export const CRYSTAL_SPREAD = 0.6; // million years, one crystal, in this toy

/** A new secret: a fossil with an ash layer above (younger) and one below (older). */
export function newSandwich(random) {
  const fossil = 70 + random() * 150;
  return { fossil, above: fossil - 0.3 - random() * 2.2, below: fossil + 0.3 + random() * 2.2, crystals: { above: [], below: [] } };
}
/** Measures n more crystals from a layer; returns a new sandwich. */
export function measure(sandwich, layer, n, random) {
  const more = Array.from({ length: n }, () => leadRatio(sandwich[layer] + normal(random) * CRYSTAL_SPREAD));
  return { ...sandwich, crystals: { ...sandwich.crystals, [layer]: [...sandwich.crystals[layer], ...more] } };
}
/** The mean age of a layer and its uncertainty (two standard errors), or null before any crystal. */
export function layerAge(ratios) {
  if (!ratios.length) return null;
  const ages = ratios.map(ageFromRatio);
  return { age: ages.reduce((s, v) => s + v, 0) / ages.length, error: (2 * CRYSTAL_SPREAD) / Math.sqrt(ages.length), n: ages.length };
}
/** The fossil lies between the layers: the widest range the measurements allow. */
export function fossilRange(sandwich) {
  const [above, below] = [layerAge(sandwich.crystals.above), layerAge(sandwich.crystals.below)];
  return above && below ? { youngest: above.age - above.error, oldest: below.age + below.error } : null;
}

// --- Growth rings -------------------------------------------------------------------------------------------
/** A cut bone: age in years, how many inner rings the growing marrow cavity has eaten, and the radii (0 to 1). */
export function newBone(random) {
  const age = 9 + Math.floor(random() * 10);
  const lost = 1 + Math.floor(random() * 4);
  // Wide years while it grew fastest, narrow ones at the end.
  const years = Array.from({ length: age }, (_, i) => 0.5 + Math.exp(-(((i + 0.5 - age * 0.35) / (age * 0.25)) ** 2)));
  const total = years.reduce((sum, v) => sum + v, 0);
  let radius = 0.16;
  const rings = years.map((v) => (radius += (0.84 * v) / total));
  return { age, lost, rings: rings.slice(lost), cavity: (rings[lost - 1] + rings[lost]) / 2 };
}

// --- Published examples for the tools -----------------------------------------------------------------------
export const PUBLISHED_TRACKS = Object.freeze({ latorre6a: { a: 9.0, b: 8.2, low: 6.5, high: 10.3 }, latorre6b: { a: 11.6, b: 10.5, low: 8.8, high: 12.4 } });
export const MASS_EXAMPLES = Object.freeze({
  scotty: { kind: "two", girth: 590, published: 8870 },
  sue: { kind: "two", girth: 580, published: 8460 },
  giraffe: { kind: "four", girth: 1384, published: 35780 },
});
export const BITES = Object.freeze([
  { id: "bates12", low: 35000, high: 57000 },
  { id: "gignac", low: 8526, high: 34522 },
  { id: "juvenile", low: null, high: 5641 },
]);
