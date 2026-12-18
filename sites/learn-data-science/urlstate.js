// The page state in the URL hash, for example "#m=regression&data=anscombe2" or
// "#m=classification&t=35". The hash is untrusted: every key is checked against an allowlist and
// every value against a list or a range. Anything else is ignored and reported (fail closed).
import { KMEANS_DATA_SEED, OVERFIT_DEFAULT_SEED, OVERFIT_MAX_DEGREE, REGRESSION_PRESET_IDS, STATS_PRESET_IDS, THRESHOLD_DEFAULT, THRESHOLD_MAX, THRESHOLD_MIN, THRESHOLD_STEP } from "./datasets.js?v=ccb688fcc4";
import { MAX_K } from "./kmeans.js?v=ccb688fcc4";
import { VIEW_IDS, getModule } from "./modules.js?v=ccb688fcc4";
import { MAX_SEED, MIN_SEED } from "./rng.js?v=ccb688fcc4";

export const CLT_MAX_SIZE = 50;
export const AXIS_MODES = Object.freeze(["honest", "truncated"]);
export const MAX_HASH = 200;

const int = (min, max, step = 1) => (raw) => {
  if (!/^\d{1,5}$/.test(raw)) return null;
  const value = Number(raw);
  return value >= min && value <= max && (value - min) % step === 0 ? value : null;
};
const oneOf = (list) => (raw) => (list.includes(raw) ? raw : null);

// key: { view it belongs to (null = all), default, parse }.
export const PARAMS = Object.freeze({
  m: { demo: null, initial: "intro", parse: oneOf(VIEW_IDS) },
  set: { demo: "stats", initial: STATS_PRESET_IDS[0], parse: oneOf(STATS_PRESET_IDS) },
  axis: { demo: "axis", initial: "honest", parse: oneOf(AXIS_MODES) },
  n: { demo: "clt", initial: 5, parse: int(1, CLT_MAX_SIZE) },
  seed: { demo: "clt", initial: 1, parse: int(MIN_SEED, MAX_SEED) },
  data: { demo: "regression", initial: REGRESSION_PRESET_IDS[0], parse: oneOf(REGRESSION_PRESET_IDS) },
  deg: { demo: "overfit", initial: 1, parse: int(0, OVERFIT_MAX_DEGREE) },
  os: { demo: "overfit", initial: OVERFIT_DEFAULT_SEED, parse: int(MIN_SEED, MAX_SEED) },
  t: { demo: "threshold", initial: THRESHOLD_DEFAULT, parse: int(THRESHOLD_MIN, THRESHOLD_MAX, THRESHOLD_STEP) },
  k: { demo: "kmeans", initial: 3, parse: int(1, MAX_K) },
  ks: { demo: "kmeans", initial: 1, parse: int(MIN_SEED, MAX_SEED) },
});
export const KEYS = Object.freeze(Object.keys(PARAMS));
export const KMEANS_SEED = KMEANS_DATA_SEED;

export function defaultState() {
  return Object.fromEntries(KEYS.map((key) => [key, PARAMS[key].initial]));
}

/**
 * Reads a hash. Returns { state, given, invalid }: state has every key (defaults where absent or
 * invalid), given lists the valid keys found and invalid the keys that were rejected (unknown keys
 * included, shortened). A hash without "=" (such as "#main") is a plain fragment link.
 */
export function parseHash(hash) {
  const state = defaultState();
  const given = [];
  const invalid = [];
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state, given, invalid };
  if (text.length > MAX_HASH) return { state, given, invalid: ["(too long)"] };
  let params;
  try {
    params = new URLSearchParams(text);
  } catch {
    return { state, given, invalid: ["(unreadable)"] };
  }
  const seen = new Set();
  for (const [key, raw] of params) {
    if (seen.has(key)) continue;
    seen.add(key);
    const value = Object.hasOwn(PARAMS, key) ? PARAMS[key].parse(raw) : null;
    if (value === null) {
      invalid.push(Object.hasOwn(PARAMS, key) ? key : String(key).replace(/[^\w-]/g, "?").slice(0, 12));
    } else {
      state[key] = value;
      given.push(key);
    }
  }
  return { state, given, invalid };
}

/** Builds a hash: the view, plus the settings of that view's demo that differ from the defaults. */
export function formatHash(state) {
  const view = PARAMS.m.parse(String(state?.m)) ?? PARAMS.m.initial;
  const parts = [`m=${view}`];
  const demo = getModule(view)?.demo ?? null;
  for (const key of KEYS) {
    const param = PARAMS[key];
    if (key === "m" || param.demo !== demo || demo === null) continue;
    const value = param.parse(String(state[key]));
    if (value !== null && value !== param.initial) parts.push(`${key}=${value}`);
  }
  return `#${parts.join("&")}`;
}
