// Deep links: "#section", "#step=<scale step>" and "#journey=<from>-<to>".
// Everything is checked against allowlists; anything else is ignored.
import { STEP_IDS } from "./scale.js";
import { CITY_IDS } from "./geo.js";

export const SECTION_IDS = [
  "top", "live", "answer", "scale", "globe", "journey", "latency", "dns", "growth",
  "inside", "cable", "datacentre", "routing", "addresses", "download", "compare",
  "explain", "glossary", "quiz", "sources",
];

const MAX_HASH = 64;

/**
 * Parses a location hash. Returns null for an empty or invalid hash, otherwise one of
 * { section }, { section: "scale", step } or { section: "journey", from, to }.
 */
export function parseHash(hash) {
  if (typeof hash !== "string") return null;
  const text = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!text || text.length > MAX_HASH || !/^[a-z0-9=-]+$/i.test(text)) return null;
  const [key, value, extra] = text.split("=");
  if (extra !== undefined) return null;
  if (value === undefined) return SECTION_IDS.includes(key) ? { section: key } : null;
  if (key === "step") return STEP_IDS.includes(value) ? { section: "scale", step: value } : null;
  if (key === "journey") {
    const parts = value.split("-");
    if (parts.length !== 2) return null;
    const [from, to] = parts;
    if (!CITY_IDS.includes(from) || !CITY_IDS.includes(to) || from === to) return null;
    return { section: "journey", from, to };
  }
  return null;
}

export const stepHash = (id) => (STEP_IDS.includes(id) ? `#step=${id}` : "");
export const journeyHash = (from, to) => (CITY_IDS.includes(from) && CITY_IDS.includes(to) && from !== to ? `#journey=${from}-${to}` : "");
