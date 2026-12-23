// The page's state in the URL hash, for example
//   #fw=bios&d=arch&st=raid&luks=1&f=fstab&u=cycle&sec=sb,luks
// fw … sb: the machine (only what differs from the usual one), f: the fault, u: the example in the
// dependency explorer, sec: the protections in the security table. The hash is untrusted: every part
// is checked, and what does not fit is ignored and reported. A hash without "=" is a plain link.
import { applies, getFault } from "./faults.js?v=e264f95735";
import { DEFAULTS, OPTIONS, normalize } from "./machine.js?v=e264f95735";
import { DEFENCE_IDS, cleanSet } from "./security.js?v=e264f95735";
import { PRESET_IDS } from "./unit-presets.js?v=e264f95735";

export const MAX_HASH = 300;
const KEYS = Object.freeze({ fw: "fw", d: "distro", l: "loader", i: "initrd", st: "storage", t: "goal", luks: "luks", sb: "sb" });
export const defaultState = () => ({ cfg: normalize(DEFAULTS).cfg, fault: null, preset: PRESET_IDS[0], defences: [] });

/** Returns { state, invalid, plain }; state is null for a plain hash. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const state = defaultState();
  const invalid = [];
  const input = {};
  for (const key of new Set(params.keys())) {
    const value = params.get(key);
    if (Object.hasOwn(KEYS, key)) {
      const name = KEYS[key];
      if (Object.hasOwn(OPTIONS, name) && OPTIONS[name].includes(value)) input[name] = value;
      else if (!Object.hasOwn(OPTIONS, name) && (value === "0" || value === "1")) input[name] = value === "1";
      else invalid.push(key);
    } else if (key === "u") {
      if (PRESET_IDS.includes(value)) state.preset = value;
      else invalid.push(key);
    } else if (key === "sec") {
      const ids = value.split(",").slice(0, 10);
      state.defences = cleanSet(ids);
      if (ids.some((id) => !DEFENCE_IDS.includes(id)) || state.defences.length !== new Set(ids).size) invalid.push(key);
    } else if (key !== "f") invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  }
  // Arch has only one initramfs program here, so that it follows by itself.
  const { cfg, changed } = normalize(input);
  for (const name of changed) if (Object.hasOwn(input, name)) invalid.push(Object.keys(KEYS).find((k) => KEYS[k] === name));
  state.cfg = cfg;
  const fault = params.get("f");
  if (fault !== null) {
    if (getFault(fault) && applies(fault, cfg)) state.fault = fault;
    else invalid.push("f");
  }
  return { state, invalid, plain: false };
}

/** The hash for a state; "" for the state the page starts in. */
export function formatHash({ cfg, fault, preset, defences }) {
  const parts = [];
  for (const [key, name] of Object.entries(KEYS)) {
    if (cfg[name] === DEFAULTS[name] || (name === "initrd" && cfg.distro === "arch")) continue;
    parts.push(`${key}=${typeof cfg[name] === "boolean" ? "1" : cfg[name]}`);
  }
  if (fault) parts.push(`f=${fault}`);
  if (preset !== PRESET_IDS[0]) parts.push(`u=${preset}`);
  if (defences.length) parts.push(`sec=${defences.join(",")}`);
  return parts.length ? `#${parts.join("&")}` : "";
}

/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
