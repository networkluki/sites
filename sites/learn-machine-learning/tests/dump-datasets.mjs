// Prints the preset data sets and seeded starting values as JSON, for tests/verify-math.py.
// Run:  node sites/learn-machine-learning/tests/dump-datasets.mjs
import { initCentroids } from "../cluster.js";
import { DATA, DEFAULTS } from "../datasets.js";
import { initNetwork, WORKED_INPUT } from "../nn.js";

const starts = {};
for (let k = 1; k <= 8; k += 1) starts[k] = initCentroids(DATA.clusters.X, k, DEFAULTS.kmeansSeed);
process.stdout.write(
  JSON.stringify({
    data: DATA,
    defaults: DEFAULTS,
    network: { xor: initNetwork(DEFAULTS.networkSeed), circles: initNetwork(DEFAULTS.networkSeed + 1) },
    kmeansStarts: starts,
    worked: WORKED_INPUT,
  }),
);
