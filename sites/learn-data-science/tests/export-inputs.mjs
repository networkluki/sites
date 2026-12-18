// Prints, as JSON, every input the page's demos use: the preset data sets, the seeded data and the
// first numbers of the seeded generator. tests/verify-math.py reads this and computes reference
// values for exactly these inputs with NumPy, SciPy, pandas and scikit-learn.
//
// Run:  node sites/learn-data-science/tests/export-inputs.mjs
import { ANSCOMBE, CLASSIFIED, KMEANS_DATA_SEED, OVERFIT_DEFAULT_SEED, REGRESSION_PRESETS, STATS_PRESETS, makeClusterData, makeOverfitData } from "../datasets.js";
import { initCentroids } from "../kmeans.js";
import { makeRng, mulberry32, sampleMeans } from "../rng.js";

export const OVERFIT_SEEDS = [OVERFIT_DEFAULT_SEED, 3, 7, 16];
export const RNG_SEEDS = [1, 42, 9999];
export const KMEANS_STARTS = [1, 2, 3, 4];
export const CLT_CASES = [
  { seed: 1, size: 1, count: 400 },
  { seed: 1, size: 5, count: 400 },
  { seed: 2, size: 30, count: 400 },
  { seed: 77, size: 50, count: 400 },
];

export function inputs() {
  const points = makeClusterData(KMEANS_DATA_SEED);
  const starts = [];
  for (const k of [1, 2, 3, 4, 5, 6]) {
    for (const seed of KMEANS_STARTS) starts.push({ k, seed, centroids: initCentroids(points, k, makeRng(seed)) });
  }
  return {
    statsPresets: STATS_PRESETS,
    anscombe: ANSCOMBE,
    regressionPresets: REGRESSION_PRESETS,
    overfit: OVERFIT_SEEDS.map((seed) => ({ seed, ...makeOverfitData(seed) })),
    classified: CLASSIFIED,
    cluster: { seed: KMEANS_DATA_SEED, points, starts },
    rng: RNG_SEEDS.map((seed) => {
      const next = mulberry32(seed);
      return { seed, first: Array.from({ length: 10 }, () => next()) };
    }),
    clt: CLT_CASES.map((c) => ({ ...c, means: sampleMeans(c.seed, c.size, c.count) })),
  };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  process.stdout.write(JSON.stringify(inputs()));
}
