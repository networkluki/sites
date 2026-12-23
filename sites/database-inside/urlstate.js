// The state of the labs in the URL hash, for example
//   #s=index&q=both&ix=i_cust.i_created      #s=txn&sc=skew&db=pg&lv=rr&o=ABABAB
// s: the lab; the rest belongs to that lab. The hash is untrusted: every part is checked, and what
// does not fit is ignored and reported. A hash without "=" is a plain link to a place in the page.
import { MAX_INPUT } from "./inject.js?v=f84f24b8a6";
import { INDEX_IDS, QUERY_IDS } from "./orders.js?v=f84f24b8a6";
import { POLICIES, TABLE_PAGES, WORKLOADS } from "./pool.js?v=f84f24b8a6";
import { SCENARIO_IDS, allows, setupOf } from "./scenarios.js?v=f84f24b8a6";
import { ENGINES, LEVELS, available, play } from "./txn.js?v=f84f24b8a6";
import { makeScript } from "./wal.js?v=f84f24b8a6";

export const LABS = Object.freeze(["tree", "pages", "index", "txn", "crash", "compare", "safe"]);
export const MAX_HASH = 900;
export const MAX_OPS = 120;
export const FILLS = Object.freeze(["few", "ordered", "random", "empty"]);
export const FILL_FACTORS = Object.freeze([100, 90, 70, 50]);
export const FAN = Object.freeze([3, 16]);
export const MAX_KEY = 9999;
export const COMPARE_SIZES = Object.freeze([1000, 5000, 20000]);
const OFF = Object.freeze(["fsync", "wait", "images"]);

const oneOf = (list) => ({ read: (text) => (list.map(String).includes(text) ? list.find((x) => String(x) === text) : undefined), write: String });
const whole = (min, max) => ({ read: (text) => (/^\d{1,6}$/.test(text) && Number(text) >= min && Number(text) <= max ? Number(text) : undefined), write: String });
const subset = (list) => ({ read: (text) => (text.split(".").every((x) => list.includes(x)) ? list.filter((x) => text.split(".").includes(x)) : undefined), write: (value) => value.join(".") });
/** Inserted and deleted keys: "i42.d7". */
const opList = (kinds) => ({
  read: (text) => {
    const parts = text.split(".");
    if (parts.length > MAX_OPS || !parts.every((p) => new RegExp(`^[${kinds}]\\d{1,4}$`).test(p))) return undefined;
    return parts.map((p) => [p[0], Number(p.slice(1))]);
  },
  write: (ops) => ops.map(([kind, key]) => kind + key).join("."),
});

/** Per lab: name in the state → [name in the hash, default value, reader]. */
const FIELDS = Object.freeze({
  tree: { fan: ["n", 4, whole(...FAN)], fill: ["fill", "few", oneOf(FILLS)], ops: ["ops", [], opList("id")] },
  pages: { fillFactor: ["ff", 100, oneOf(FILL_FACTORS)], policy: ["pol", "clock", oneOf(POLICIES)], frames: ["mem", 20, whole(1, TABLE_PAGES)], work: ["work", "hot", oneOf(WORKLOADS)] },
  index: { query: ["q", "customer", oneOf(QUERY_IDS)], indexes: ["ix", [], subset(INDEX_IDS)] },
  txn: { scenario: ["sc", "nonrepeatable", oneOf(SCENARIO_IDS)], engine: ["db", "pg", oneOf(ENGINES)], level: ["lv", "rc", oneOf(LEVELS)], order: ["o", "", { read: (text) => (/^[ABC]{1,24}$/.test(text) ? text : undefined), write: String }] },
  crash: { off: ["off", [], subset(OFF)], step: ["at", 0, whole(0, 40)], end: ["end", "", oneOf(["kill", "cut"])] },
  compare: { size: ["n", 5000, oneOf(COMPARE_SIZES)], ops: ["ops", [], opList("px")] },
  safe: { input: ["in", "anna", { read: (text) => (text.length <= MAX_INPUT ? text : undefined), write: String }], rights: ["r", 1, whole(0, 15)] },
});
export const defaultState = (lab) => Object.fromEntries(Object.entries(FIELDS[lab]).map(([name, [, value]]) => [name, Array.isArray(value) ? [...value] : value]));

/** The longest beginning of an order that the scripts allow. */
export function possibleOrder({ scenario, engine, level, order }) {
  const setup = setupOf(scenario, engine, level);
  for (let n = 0; n < order.length; n += 1) if (!available(play(setup, order.slice(0, n)).world).includes(order[n])) return order.slice(0, n);
  return order;
}

/** Returns { lab, state, invalid, plain }; lab is null for a plain hash or one without a known lab. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  const nothing = { lab: null, state: null, invalid: [], plain: false };
  if (!text.includes("=")) return { ...nothing, plain: true };
  if (text.length > MAX_HASH) return { ...nothing, invalid: ["(too long)"] };
  const params = new URLSearchParams(text);
  const lab = params.get("s");
  const fields = LABS.includes(lab) ? FIELDS[lab] : {};
  const known = new Set(["s", ...Object.values(fields).map(([key]) => key)]);
  const invalid = [...new Set(params.keys())].filter((key) => !known.has(key)).map((key) => key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  if (!LABS.includes(lab)) return { ...nothing, invalid: [...new Set([...invalid, "s"])] };
  const state = defaultState(lab);
  for (const [name, [key, , field]] of Object.entries(fields)) {
    const raw = params.get(key);
    if (raw === null) continue;
    const value = field.read(raw);
    if (value === undefined) invalid.push(key);
    else state[name] = value;
  }
  if (lab === "tree" || lab === "compare") {
    const fine = state.ops.filter(([, key]) => key <= MAX_KEY && key >= 1);
    if (fine.length < state.ops.length) invalid.push("ops");
    state.ops = fine;
  }
  if (lab === "txn") {
    if (!allows(state.scenario, state.engine)) {
      state.engine = "pg";
      invalid.push("db");
    }
    const order = possibleOrder(state);
    if (order !== state.order) invalid.push("o");
    state.order = order;
  }
  if (lab === "crash") {
    const most = makeScript({ fsync: true, wait: !state.off.includes("wait"), images: true }).length;
    if (state.step > most) {
      state.step = most;
      invalid.push("at");
    }
  }
  return { lab, state, invalid, plain: false };
}

/** The hash for a lab; "" for the page as it starts. A tree with too many changes is left out: { hash, cut }. */
export function formatHash(lab, state) {
  const parts = [["s", lab]];
  let cut = false;
  for (const [name, [key, value, field]] of Object.entries(FIELDS[lab])) {
    if (JSON.stringify(state[name]) === JSON.stringify(value)) continue;
    if (name === "ops" && state.ops.length > MAX_OPS) cut = true;
    else parts.push([key, field.write(state[name])]);
  }
  return { hash: parts.length === 1 && lab === LABS[0] ? "" : `#${parts.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`, cut };
}

/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
