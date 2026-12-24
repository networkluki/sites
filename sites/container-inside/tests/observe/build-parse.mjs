// Turns the plain progress output of BuildKit into tests/build-replay.json. Each build in the log starts with
// "B <series>-<build>" and "E <exit code>" (see build-run.sh). node build-parse.mjs log [log...] > ../build-replay.json
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build, edit, freshContext } from "../../build.js";
import { SERIES } from "./build-cases.mjs";

const isStep = (step) => step.kind !== "from" && step.kind !== "meta";
/** One letter per step (without FROM and lines that only change settings): c cached, r run, e error, - not run. "!" at the end: the build failed. */
export function fromModel(result) {
  return result.steps.filter(isStep).map((s) => (s.error === "skipped" ? "-" : s.error ? "e" : s.cached ? "c" : "r")).join("") + (result.error ? "!" : "");
}
/** All builds of one series in the model, with each result. */
export function runSeries({ recipe, ignore, edits }) {
  let context = freshContext(ignore);
  let cache = new Set();
  return edits.map((what) => {
    context = edit(context, what);
    const result = build(recipe, context, cache);
    cache = result.cache;
    return result;
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const real = {};
  for (const file of process.argv.slice(2)) {
    let now = null;
    let names = {};
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      let m;
      if ((m = /(?:^|J)B (\d\d-\d)$/.exec(line))) [now, names] = [(real[m[1]] = { steps: {}, exit: null }), {}];
      else if (!now) continue;
      else if ((m = /^E (\d+)/.exec(line))) now.exit = Number(m[1]);
      else if ((m = /^#(\d+) \[(?:([\w-]+) )?\d+\/\d+\] (.*)$/.exec(line))) names[m[1]] = `${m[2] === "build" ? "build" : ""}|${m[3]}`;
      else if ((m = /^#(\d+) (CACHED|DONE|ERROR|CANCELED)/.exec(line)) && names[m[1]] && now.steps[names[m[1]]] !== "CACHED") now.steps[names[m[1]]] = m[2];
    }
  }
  const letters = { CACHED: "c", DONE: "r", ERROR: "e" };
  const series = SERIES.map((s, i) => runSeries(s).map((result, j) => {
    const got = real[`${String(i).padStart(2, "0")}-${j}`];
    return got && got.exit !== null ? result.steps.filter(isStep).map((step) => letters[got.steps[`${step.stage}|${step.line}`]] ?? "-").join("") + (got.exit ? "!" : "") : null;
  }));
  console.log(JSON.stringify({ made: "Docker 29.9.3 with BuildKit on Linux 6.8.0 in a virtual machine; small scripts stood in for npm", series }));
}
