// Deep links: "#<section>", "#county=<SCB county code>" and "#species=<species id>".
// Everything is checked against allowlists; anything else is ignored (null).
import { COUNTY_CODES, SPECIES_IDS } from "./facts.js";

export const SECTION_IDS = Object.freeze([
  "top", "contents", "map", "zones", "species", "growth", "economy", "carbon", "nature", "threats", "history", "access", "news", "sources",
]);

const MAX_HASH = 40;

export function parseHash(hash) {
  if (typeof hash !== "string") return null;
  const text = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!text || text.length > MAX_HASH || !/^[a-z0-9=-]+$/.test(text)) return null;
  const parts = text.split("=");
  if (parts.length === 1) return SECTION_IDS.includes(text) ? { section: text } : null;
  if (parts.length !== 2) return null;
  const [key, value] = parts;
  if (key === "county") return COUNTY_CODES.includes(value) ? { section: "map", county: value } : null;
  if (key === "species") return SPECIES_IDS.includes(value) ? { section: "species", species: value } : null;
  return null;
}

export const countyHash = (code) => (COUNTY_CODES.includes(code) ? `#county=${code}` : "");
export const speciesHash = (id) => (SPECIES_IDS.includes(id) ? `#species=${id}` : "");
