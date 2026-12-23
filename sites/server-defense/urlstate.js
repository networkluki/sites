// The state of the page in the URL hash, for example
//   #s=ssh&n=3&p=web&f=5.3600.600.1100&ig=admin&w=10
// s: traffic, n: its number, p: a ready-made rule set, or its parts: d (policy), x (extra chains),
// a and b (address lists) and r (rules); f: fail2ban, ig: ignored addresses, w: web server.
// The hash is untrusted: every part is checked, and what does not fit is ignored and reported.
// A hash without "=" is a plain link to a place on the page.
import { TIMES } from "./fail2ban.js?v=9f23131f69";
import { MAX_RULES, PRESETS, PRESET_IDS, checkNets, decodeRule, encodeRule, presetOf } from "./rules.js?v=9f23131f69";
import { isScenario, isSeed } from "./scenarios.js?v=9f23131f69";
import { DEFAULT_F2B, DEFAULT_WEB, IGNORABLE } from "./sim.js?v=9f23131f69";

export const MAX_HASH = 2000;
export const DEFAULT_SCENARIO = "ssh";
export const DEFAULT_PRESET = "web";
export const MAX_RETRY = 20;
export const defaultState = () => ({ scenario: DEFAULT_SCENARIO, seed: 1, config: PRESETS[DEFAULT_PRESET], f2b: DEFAULT_F2B, web: DEFAULT_WEB });
const bit = (on) => (on ? "1" : "0");

function readConfig(params, fail) {
  const id = params.get("p");
  if (id !== null) {
    if (PRESET_IDS.includes(id)) return PRESETS[id];
    fail("p");
    return null;
  }
  if (!["d", "x", "a", "b", "r"].some((k) => params.has(k))) return null;
  const policy = { a: "accept", d: "drop" }[params.get("d")];
  const extra = params.get("x") ?? "";
  const lists = [params.get("a"), params.get("b")].map((s) => (s ? s.split(",") : []));
  const texts = params.get("r") ? params.get("r").split(",") : [];
  const rules = texts.length <= MAX_RULES ? texts.map(decodeRule) : [null];
  if (!policy) fail("d");
  if (!/^e?l?$/.test(extra)) fail("x");
  if (!checkNets(lists[0])) fail("a");
  if (!checkNets(lists[1])) fail("b");
  if (rules.includes(null)) fail("r");
  // Half a rule set would be another rule set: all or nothing, like nft -f.
  if (!policy || !/^e?l?$/.test(extra) || !lists.every(checkNets) || rules.includes(null)) return null;
  return { policy, rules, early: extra.includes("e"), later: extra.includes("l"), admin: lists[0], block: lists[1] };
}

/** Returns { state, invalid, plain }; state is null for a plain hash or one without valid traffic. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const invalid = [];
  const fail = (key) => invalid.push(key);
  const known = new Set(["s", "n", "p", "d", "x", "a", "b", "r", "f", "ig", "w"]);
  for (const key of new Set(params.keys())) if (!known.has(key)) fail(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  if (!isScenario(params.get("s"))) return { state: null, invalid: [...invalid, "s"], plain: false };
  const state = { ...defaultState(), scenario: params.get("s") };
  const n = params.get("n");
  if (n !== null) {
    if (/^[1-9]\d{0,2}$/.test(n) && isSeed(Number(n))) state.seed = Number(n);
    else fail("n");
  }
  state.config = readConfig(params, fail) ?? state.config;
  const f = params.get("f");
  if (f !== null) {
    const m = /^(\d{1,2})\.(\d{1,5})\.(\d{1,5})\.([01])([01])([01])([01])$/.exec(f);
    const [maxretry, findtime, bantime] = m ? [m[1], m[2], m[3]].map(Number) : [];
    if (m && maxretry >= 1 && maxretry <= MAX_RETRY && TIMES.includes(findtime) && TIMES.includes(bantime)) {
      state.f2b = { ...state.f2b, maxretry, findtime, bantime, sshd: m[4] === "1", apache: m[5] === "1", increment: m[6] === "1", edge: m[7] === "1" };
    } else fail("f");
  }
  const ig = params.get("ig");
  if (ig !== null) {
    const ids = ig.split(".").slice(0, 10);
    if (ids.every((id) => Object.hasOwn(IGNORABLE, id))) state.f2b = { ...state.f2b, ignore: Object.keys(IGNORABLE).filter((id) => ids.includes(id)) };
    else fail("ig");
  }
  const w = params.get("w");
  if (w !== null) {
    if (/^[01][01]$/.test(w)) state.web = { deny: w[0] === "1", remoteip: w[1] === "1" };
    else fail("w");
  }
  return { state, invalid, plain: false };
}

/** The hash for a state; "" for the state the page starts in. */
export function formatHash({ scenario, seed, config, f2b, web }) {
  const parts = [`s=${scenario}`];
  if (seed !== 1) parts.push(`n=${seed}`);
  const id = presetOf(config);
  if (id === null) {
    parts.push(`d=${config.policy[0]}`);
    const extra = `${config.early ? "e" : ""}${config.later ? "l" : ""}`;
    if (extra) parts.push(`x=${extra}`);
    if (config.admin.length) parts.push(`a=${config.admin.join(",")}`);
    if (config.block.length) parts.push(`b=${config.block.join(",")}`);
    parts.push(`r=${config.rules.map(encodeRule).join(",")}`);
  } else if (id !== DEFAULT_PRESET) parts.push(`p=${id}`);
  const f = (x) => `${x.maxretry}.${x.findtime}.${x.bantime}.${bit(x.sshd)}${bit(x.apache)}${bit(x.increment)}${bit(x.edge)}`;
  if (f(f2b) !== f(DEFAULT_F2B)) parts.push(`f=${f(f2b)}`);
  if (f2b.ignore.length) parts.push(`ig=${f2b.ignore.join(".")}`);
  const w = (x) => bit(x.deny) + bit(x.remoteip);
  if (w(web) !== w(DEFAULT_WEB)) parts.push(`w=${w(web)}`);
  return parts.length === 1 && scenario === DEFAULT_SCENARIO ? "" : `#${parts.join("&")}`;
}

/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
