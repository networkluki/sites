// The page state in the URL hash, e.g. "#m=training&ds=spirals&seed=12" or "#m=transformers&temp=0.7&k=3".
// The hash is untrusted: every key and value is checked against an allowlist or a range; anything
// else is ignored and reported (fail closed), and defaults are used.
import { ACTIVATION_IDS } from "./activations.js?v=3b202b7b35";
import { DATASET_IDS } from "./datasets.js?v=3b202b7b35";
import { NEXT_LOGITS } from "./demodata.js?v=3b202b7b35";
import { VIEW_IDS } from "./modules.js?v=3b202b7b35";
import { parseSeed } from "./rng.js?v=3b202b7b35";

export const KEYS = Object.freeze(["m", "act", "ds", "seed", "temp", "k"]);
export const TEMP_RANGE = Object.freeze([0.1, 2]);
export const MAX_HASH = 120;

export function defaultState() {
  return { m: VIEW_IDS[0], act: null, ds: null, seed: null, temp: null, k: null };
}

/** A temperature with at most one decimal inside TEMP_RANGE, e.g. "0.7" or "2"; otherwise null. */
export function parseTemp(raw) {
  if (typeof raw !== "string" || !/^[0-9](\.[0-9])?$/.test(raw)) return null;
  const value = Number(raw);
  return value >= TEMP_RANGE[0] && value <= TEMP_RANGE[1] ? value : null;
}

export function parseTopK(raw) {
  if (typeof raw !== "string" || !/^[0-9]$/.test(raw)) return null;
  const value = Number(raw);
  return value >= 1 && value <= NEXT_LOGITS.length ? value : null;
}

/**
 * Reads a hash. Returns { state, given, invalid }: state has every key (defaults where absent or
 * invalid), given lists the valid keys found, invalid the keys that were present but rejected
 * (unknown keys included). A hash without "=" (such as "#main") is a plain fragment link.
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
    let value = null;
    if (key === "m") value = VIEW_IDS.includes(raw) ? raw : null;
    else if (key === "act") value = ACTIVATION_IDS.includes(raw) ? raw : null;
    else if (key === "ds") value = DATASET_IDS.includes(raw) ? raw : null;
    else if (key === "seed") value = parseSeed(raw);
    else if (key === "temp") value = parseTemp(raw);
    else if (key === "k") value = parseTopK(raw);
    if (value === null) {
      invalid.push(KEYS.includes(key) ? key : String(key).slice(0, 20));
    } else {
      state[key] = value;
      given.push(key);
    }
  }
  return { state, given, invalid };
}

// Which demo settings belong to which view; other settings are left out of that view's link.
const SETTINGS = Object.freeze({ activations: ["act"], training: ["ds", "seed"], transformers: ["temp", "k"] });

/** Builds a hash with the view and only the settings that belong to it. */
export function formatHash(state) {
  const params = new URLSearchParams();
  const view = VIEW_IDS.includes(state.m) ? state.m : VIEW_IDS[0];
  params.set("m", view);
  for (const key of SETTINGS[view] ?? []) {
    const value = state[key];
    if (value === null || value === undefined) continue;
    const text = String(value);
    if (parseHash(`#${key}=${text}`).given.length === 1) params.set(key, text);
  }
  return `#${params.toString()}`;
}
