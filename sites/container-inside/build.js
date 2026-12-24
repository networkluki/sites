// A small model of "docker build": Dockerfile lines become steps, steps have cache keys, and steps
// that change files become layers. Pure. It knows only the lines in LINES (this is not a parser).
// Digests are real SHA-256 values of real, small tar archives; sizes in MB and seconds are examples.
// tests/build-replay.json holds which steps a real BuildKit took from its cache for the same files. A real builder
// works on independent stages side by side; here everything goes in order.
import { digest } from "./sha256.js?v=c8717b70ed";
import { makeImage, tar, whiteoutName } from "./image.js?v=c8717b70ed";

const TOKEN = "//registry.example/:_authToken=NOT-A-REAL-TOKEN\n";
/** Example sizes in MB and times in seconds: round numbers for the lesson, not measured. */
export const BASES = Object.freeze({ "node:24": { mb: 1100 }, "node:24-slim": { mb: 230 } });
const MB = Object.freeze({ modules: 90, source: 1, dist: 2 });

/** What each known line does. kind: from, workdir, copy, run, meta. */
export const LINES = Object.freeze({
  "FROM node:24-slim": { kind: "from", image: "node:24-slim" },
  "FROM node:24 AS build": { kind: "from", image: "node:24", stage: "build" },
  "WORKDIR /app": { kind: "workdir" },
  "COPY . .": { kind: "copy", all: true },
  "COPY package.json package-lock.json ./": { kind: "copy", files: ["package.json", "package-lock.json"] },
  "COPY .npmrc package.json package-lock.json ./": { kind: "copy", files: [".npmrc", "package.json", "package-lock.json"] },
  "COPY server.js ./": { kind: "copy", files: ["server.js"] },
  "COPY --from=build /app/dist ./dist": { kind: "copy", from: "build" },
  "RUN npm ci": { kind: "run", run: ["ci"], seconds: 40 },
  "RUN npm ci && rm .npmrc": { kind: "run", run: ["ci", "rm"], seconds: 40 },
  "RUN --mount=type=secret,id=npmrc,target=/app/.npmrc npm ci": { kind: "run", run: ["ci"], seconds: 40 },
  "RUN npm run build": { kind: "run", run: ["build"], seconds: 15 },
  "RUN rm .npmrc": { kind: "run", run: ["rm"], seconds: 1 },
  "USER node": { kind: "meta" },
  'CMD ["node", "server.js"]': { kind: "meta" },
  'CMD ["node", "dist/server.js"]': { kind: "meta" },
});

/** The lines that fetch the packages: the slow part. */
export const ROW_NPM = Object.freeze(Object.keys(LINES).filter((line) => LINES[line].run?.[0] === "ci"));

const lines = (...list) => Object.freeze(list);
export const RECIPES = Object.freeze({
  slow: lines("FROM node:24-slim", "WORKDIR /app", "COPY . .", "RUN npm ci", 'CMD ["node", "server.js"]'),
  order: lines("FROM node:24-slim", "WORKDIR /app", "COPY package.json package-lock.json ./", "RUN npm ci", "COPY . .", 'CMD ["node", "server.js"]'),
  stages: lines("FROM node:24 AS build", "WORKDIR /app", "COPY package.json package-lock.json ./", "RUN npm ci", "COPY . .", "RUN npm run build", "FROM node:24-slim", "WORKDIR /app", "COPY --from=build /app/dist ./dist", "USER node", 'CMD ["node", "dist/server.js"]'),
  secret: lines("FROM node:24-slim", "WORKDIR /app", "COPY .npmrc package.json package-lock.json ./", "RUN npm ci", "RUN rm .npmrc", "COPY server.js ./", 'CMD ["node", "server.js"]'),
  mount: lines("FROM node:24-slim", "WORKDIR /app", "COPY package.json package-lock.json ./", "RUN --mount=type=secret,id=npmrc,target=/app/.npmrc npm ci", "COPY server.js ./", 'CMD ["node", "server.js"]'),
});
export const RECIPE_IDS = Object.freeze(Object.keys(RECIPES));

/** What can change between two builds. ignore: is there a .dockerignore with .npmrc, README.md, .dockerignore and Dockerfile? */
export const EDITS = Object.freeze(["none", "code", "deps", "readme"]);
export const freshContext = (ignore = true) => ({ code: 1, deps: 1, readme: 1, ignore });
export const edit = (context, what) => (what !== "none" && EDITS.includes(what) ? { ...context, [what]: Math.min(99, context[what] + 1) } : context);

const IGNORED = [".npmrc", "README.md", ".dockerignore", "Dockerfile"];
/** The files in the build context, before .dockerignore: { name: text }. */
export function contextFiles(context, recipe) {
  return {
    "package.json": `{ "name": "shop", "version": "1.${context.deps}.0" }\n`,
    "package-lock.json": `{ "name": "shop", "lockfileVersion": 3, "packages": ${context.deps} }\n`,
    "server.js": `console.log("shop, edit ${context.code}");\n`,
    "README.md": `Shop, notes ${context.readme}\n`,
    ".npmrc": TOKEN,
    ...(context.ignore ? { ".dockerignore": `${IGNORED.join("\n")}\n` } : {}),
    Dockerfile: `${recipe.join("\n")}\n`,
  };
}

/** Moves a line one step up (-1) or down (1) inside its stage; the FROM lines stay. Returns the same list if it cannot. */
export function moveLine(recipe, index, by) {
  const to = index + by;
  const fixed = (i) => i < 0 || i >= recipe.length || LINES[recipe[i]].kind === "from";
  if (fixed(index) || fixed(to) || (by !== 1 && by !== -1)) return recipe;
  const next = [...recipe];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}
/** May this list of lines come from an address? Known lines, a sensible length, FROM first. */
export const isRecipe = (list) => Array.isArray(list) && list.length >= 2 && list.length <= 12 && list.every((line) => Object.hasOwn(LINES, line)) && LINES[list[0]].kind === "from";

/** What the commands behind RUN do to the files: { put, gone, mb } or { error }. */
function runCommand(name, files, copied) {
  if (name === "ci") {
    if (!files.has("app/package.json") || !files.has("app/package-lock.json")) return { error: "noLock" };
    return { put: { "app/node_modules/": "", "app/node_modules/packages": copied["package-lock.json"] }, gone: [], mb: MB.modules };
  }
  if (name === "build") {
    if (!files.has("app/node_modules/packages") || !files.has("app/server.js")) return { error: "noSource" };
    return { put: { "app/dist/": "", "app/dist/server.js": `built from ${files.get("app/server.js")}` }, gone: [], mb: MB.dist };
  }
  return files.has("app/.npmrc") ? { put: {}, gone: ["app/.npmrc"], mb: 0 } : { error: "noFile" };
}

/**
 * Builds. cache is a Set of keys that earlier builds left (it is not changed). Returns
 * { steps, error, cache, image, mb, seconds }: steps are { line, kind, stage, cached, layer, error, seconds } where
 * layer is null or { bytes, mb, entries: [[name, text | null]] } (null text: the file is deleted there).
 */
export function build(recipe, context, cache = new Set()) {
  if (!isRecipe(recipe)) throw new RangeError("unknown Dockerfile");
  const all = contextFiles(context, recipe);
  const sent = Object.fromEntries(Object.entries(all).filter(([name]) => !context.ignore || !IGNORED.includes(name)));
  const next = new Set(cache);
  const steps = [];
  const stages = new Map();
  let now = null;
  let error = null;
  for (const line of recipe) {
    const does = LINES[line];
    const step = { line, kind: does.kind, stage: now?.name ?? "", cached: false, layer: null, error: null, seconds: 0 };
    steps.push(step);
    if (error) {
      step.error = "skipped";
      continue;
    }
    let change = { put: {}, gone: [], mb: 0 };
    let content = "";
    if (does.kind === "from") {
      now = { name: does.stage ?? "", files: new Map(), key: digest(`FROM ${does.image}`), steps: [] };
      stages.set(now.name, now);
      step.stage = now.name;
      change = { put: { "etc/": "", "etc/base": `everything in ${does.image} (one small file stands for it)\n` }, gone: [], mb: BASES[does.image].mb };
    } else if (does.kind === "workdir") {
      if (!now.files.has("app/")) change.put["app/"] = "";
    } else if (does.kind === "copy" && does.from) {
      const source = stages.get(does.from);
      if (!source?.files.has("app/dist/server.js")) error = "noStage";
      else {
        change = { put: { "app/dist/": "", "app/dist/server.js": source.files.get("app/dist/server.js") }, gone: [], mb: MB.dist };
        content = source.files.get("app/dist/server.js");
      }
    } else if (does.kind === "copy") {
      const names = does.all ? Object.keys(sent) : does.files;
      if (names.some((name) => !Object.hasOwn(sent, name))) error = "notSent";
      else {
        for (const name of names) change.put[`app/${name}`] = sent[name];
        content = JSON.stringify(change.put);
        change.mb = names.includes("server.js") ? MB.source : 0;
      }
    } else if (does.kind === "run") {
      const files = new Map(now.files);
      for (const name of does.run) {
        const result = runCommand(name, files, all);
        if (result.error) {
          error = result.error;
          break;
        }
        for (const [path, text] of Object.entries(result.put)) {
          files.set(path, text);
          change.put[path] = text;
        }
        for (const path of result.gone) files.delete(path);
        change = { ...change, gone: [...change.gone, ...result.gone], mb: change.mb + result.mb };
      }
    }
    if (error) {
      step.error = error;
      continue;
    }
    if (does.kind !== "meta" && does.kind !== "from") now.key = digest(`${now.key}\n${line}\n${content}`);
    for (const [path, text] of Object.entries(change.put)) now.files.set(path, text);
    for (const path of change.gone) now.files.delete(path);
    step.cached = does.kind === "meta" || does.kind === "from" ? null : cache.has(now.key);
    if (step.cached === false) {
      next.add(now.key);
      step.seconds = does.seconds ?? 1;
    }
    const entries = [...Object.entries(change.put), ...change.gone.map((path) => [path, null])];
    if (entries.length) step.layer = { entries, mb: change.mb, bytes: tar(entries.map(([path, text]) => (text === null ? [whiteoutName(path), ""] : [path, text]))) };
    now.steps.push(step);
  }
  const seconds = steps.reduce((sum, step) => sum + step.seconds, 0);
  if (error) return { steps, error, cache: next, image: null, mb: 0, seconds };
  const final = now.steps;
  const command = final.map((step) => step.line).findLast((line) => line.startsWith("CMD "));
  const config = { WorkingDir: "/app", ...(final.some((step) => step.line === "USER node") ? { User: "node" } : {}), ...(command ? { Cmd: JSON.parse(command.slice(4)) } : {}) };
  const image = makeImage(final.filter((step) => step.layer).map((step) => step.layer), config, final.map((step) => ({ created_by: step.line, ...(step.layer ? {} : { empty_layer: true }) })));
  final.filter((step) => step.layer).forEach((step, i) => (step.layer.digest = image.layers[i].digest));
  return { steps, error: null, cache: next, image, mb: final.reduce((sum, step) => sum + (step.layer?.mb ?? 0), 0), seconds };
}

/** Does any layer of the finished image still hold the token? Returns the lines whose layers do. */
export const leaks = (result) => {
  if (!result.image) return [];
  const last = result.steps.findLastIndex((step) => step.kind === "from");
  return result.steps.slice(last).filter((step) => step.layer?.entries.some(([, text]) => text?.includes("_authToken="))).map((step) => step.line);
};
/** Is the token visible in a container from the finished image (the merged view)? */
export function tokenVisible(result) {
  const last = result.steps.findLastIndex((step) => step.kind === "from");
  let there = false;
  for (const step of result.steps.slice(last)) for (const [path, text] of step.layer?.entries ?? []) if (path === "app/.npmrc") there = text !== null;
  return there;
}
