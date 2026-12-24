// The state in the URL hash, for example #e=order&p=https&l=full&c=web. Only names of things that come with
// the page: the reader's own rules and addresses are never put in a link. The hash is untrusted. Pure.
import { LIMITS } from "./engine.js?v=7b76a23bcf";
import { DEFAULT_EXAMPLE, isExample } from "./examples.js?v=7b76a23bcf";
import { PACKET_IDS } from "./packets.js?v=7b76a23bcf";

export const MAX_HASH = 300;
export const DEFAULT_PACKET = "https";
export const defaultState = () => ({ example: DEFAULT_EXAMPLE, packet: DEFAULT_PACKET, limits: "free", old: null });

/** Returns { state, invalid, plain }; state is null for a plain link to a place on the page. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const invalid = [];
  const state = defaultState();
  const read = { e: ["example", isExample], p: ["packet", (v) => PACKET_IDS.includes(v)], l: ["limits", (v) => LIMITS.includes(v)], c: ["old", isExample] };
  for (const key of new Set(params.keys())) {
    const value = params.get(key);
    if (Object.hasOwn(read, key) && read[key][1](value)) state[read[key][0]] = value;
    else invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  }
  return { state, invalid, plain: false };
}
/** The hash for a state; "" for the state the page starts in. */
export function formatHash({ example, packet, limits, old }) {
  const start = defaultState();
  const parts = [];
  if (example !== start.example) parts.push(`e=${example}`);
  if (packet && packet !== start.packet) parts.push(`p=${packet}`);
  if (limits !== start.limits) parts.push(`l=${limits}`);
  if (old) parts.push(`c=${old}`);
  return parts.length ? `#${parts.join("&")}` : "";
}
/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
