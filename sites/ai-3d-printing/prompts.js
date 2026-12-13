// Logic for the advanced prompt library: catalogue, search, fill-in, 3D-printing context and
// favourites. Pure functions; the page renders everything with textContent.

import { PROMPT_GROUPS } from "./prompts-data.js";

export const HIGHLIGHT_GROUP = 4;
export const COMBINE_GROUP = 17;
export const MAX_QUERY = 100;
export const MAX_FILL = 300;
export const MAX_CONSTRAINTS = 300;
export const PAGE_SIZE = 24;
export const VOLUME_LIMITS = { min: 10, max: 2000 };
export const PRINTER_IDS = ["fdm", "resin", "sls", "metal"];
/** Materials per printer type: `en` goes into the prompt itself, `sv` is only a UI label. */
export const MATERIALS = {
  fdm: {
    pla: { en: "PLA", sv: "PLA" },
    petg: { en: "PETG", sv: "PETG" },
    asa: { en: "ABS/ASA", sv: "ABS/ASA" },
    tpu: { en: "TPU (flexible)", sv: "TPU (flexibel)" },
    nylon: { en: "nylon (PA)", sv: "nylon (PA)" },
    cf: { en: "carbon-fibre-filled filament", sv: "kolfiberfyllt filament" },
  },
  resin: {
    standard: { en: "standard photopolymer resin", sv: "standardresin" },
    tough: { en: "tough/engineering resin", sv: "seg teknisk resin" },
    flexible: { en: "flexible resin", sv: "flexibel resin" },
  },
  sls: {
    pa12: { en: "PA12 nylon powder", sv: "PA12-nylonpulver" },
    pa11: { en: "PA11 nylon powder", sv: "PA11-nylonpulver" },
    tpu: { en: "TPU powder", sv: "TPU-pulver" },
  },
  metal: {
    steel: { en: "stainless steel powder", sv: "pulver av rostfritt stål" },
    titanium: { en: "titanium alloy powder", sv: "pulver av titanlegering" },
    aluminium: { en: "aluminium alloy powder", sv: "pulver av aluminiumlegering" },
  },
};
const PRINTER_TEXT = { fdm: "an FDM/FFF (filament)", resin: "a resin (SLA/MSLA)", sls: "an SLS (polymer powder)", metal: "a metal laser powder bed fusion (L-PBF)" };

const ELLIPSIS = "...";

export function article(word) {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

/** The prompt built from a section-17 row; the row itself is shown word for word. */
export function comboPrompt(fields, system) {
  const sys = system.charAt(0).toLowerCase() + system.slice(1);
  return `Combine ${fields} into ${article(sys)} ${sys} for...`;
}

/** Flat list of prompts with stable ids. Section 17 rows become "combo" entries. */
export function buildCatalogue(groups = PROMPT_GROUPS) {
  const items = [];
  for (const g of groups) {
    (g.items ?? []).forEach((text, i) => {
      items.push({ id: `p${g.number}-${i + 1}`, group: g.number, groupName: g.name, text, kind: g.sentences ? "sentence" : "open" });
    });
    (g.rows ?? []).forEach(([fields, system], i) => {
      items.push({ id: `c${i + 1}`, group: g.number, groupName: g.name, text: comboPrompt(fields, system), fields, system, kind: "combo" });
    });
  }
  return items;
}

/** Groups in display order: the 3D-printing group first, then the user's numbering. */
export function orderedGroups(groups = PROMPT_GROUPS) {
  return [...groups].sort((a, b) => (a.number === HIGHLIGHT_GROUP ? -1 : b.number === HIGHLIGHT_GROUP ? 1 : a.number - b.number));
}

export function cleanText(value, max) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .slice(0, max);
}

export function normalizeQuery(q) {
  return cleanText(q, MAX_QUERY).toLowerCase().replace(/\s+/g, " ").trim();
}

/** Every word of the query must occur in the prompt, its fields/system or its category name. */
export function matchesQuery(item, query) {
  const terms = normalizeQuery(query).split(" ").filter(Boolean);
  if (!terms.length) return true;
  const hay = [item.text, item.fields, item.system, item.groupName].filter(Boolean).join(" ").toLowerCase();
  return terms.every((t) => hay.includes(t));
}

/** Filter and order the catalogue. `group` is a number or "all". */
export function filterPrompts(catalogue, { query = "", group = "all", favouritesOnly = false, favourites = [] } = {}) {
  const fav = new Set(favourites);
  const g = group === "all" ? "all" : Number(group);
  const order = new Map(orderedGroups().map((grp, i) => [grp.number, i]));
  return catalogue
    .filter((item) => (g === "all" || item.group === g) && (!favouritesOnly || fav.has(item.id)) && matchesQuery(item, query))
    .sort((a, b) => (order.get(a.group) ?? 99) - (order.get(b.group) ?? 99));
}

/** Replace a trailing "..." with the user's text; complete sentences are returned unchanged. */
export function fillPrompt(text, fill) {
  const value = cleanText(fill, MAX_FILL).replace(/\s+/g, " ").trim();
  if (!text.endsWith(ELLIPSIS) || !value) return text;
  return `${text.slice(0, -ELLIPSIS.length)} ${value}`;
}

export function canFill(text) {
  return String(text).endsWith(ELLIPSIS);
}

/** Validate a build volume: all three must be whole numbers in range, or all empty. */
export function parseVolume({ x, y, z } = {}) {
  const raw = [x, y, z].map((v) => String(v ?? "").trim());
  if (raw.every((v) => v === "")) return { ok: true, volume: null };
  const nums = raw.map((v) => (/^\d+$/.test(v) ? Number(v) : Number.NaN));
  const ok = nums.every((n) => Number.isInteger(n) && n >= VOLUME_LIMITS.min && n <= VOLUME_LIMITS.max);
  return ok ? { ok: true, volume: { x: nums[0], y: nums[1], z: nums[2] } } : { ok: false, volume: null };
}

/** English context sentence(s) placed before the prompt. Unknown values are ignored. */
export function contextPrefix({ printer, material, volume, constraints } = {}) {
  const parts = [];
  const p = PRINTER_IDS.includes(printer) ? printer : null;
  const m = p && Object.hasOwn(MATERIALS[p], material) ? MATERIALS[p][material].en : null;
  if (p) parts.push(`I use ${PRINTER_TEXT[p]} 3D printer${m ? ` with ${m}` : ""}.`);
  if (volume && Number.isInteger(volume.x)) parts.push(`The build volume is ${volume.x} × ${volume.y} × ${volume.z} mm.`);
  const c = cleanText(constraints, MAX_CONSTRAINTS).replace(/\s+/g, " ").trim();
  if (c) parts.push(`Constraints: ${c}${/[.!?]$/.test(c) ? "" : "."}`);
  return parts.length ? `Context: ${parts.join(" ")}` : "";
}

export function buildPrompt(text, fill, context) {
  const prefix = contextPrefix(context);
  const body = fillPrompt(text, fill);
  return prefix ? `${prefix}\n\n${body}` : body;
}

// --- favourites ----------------------------------------------------------------------------------

/** Parse stored favourites. Never throws; reports whether the data was corrupt or partly invalid. */
export function parseFavourites(raw, validIds) {
  if (raw === null || raw === undefined || raw === "") return { ids: [], status: "empty" };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ids: [], status: "corrupt" };
  }
  if (!Array.isArray(data)) return { ids: [], status: "corrupt" };
  const valid = new Set(validIds);
  const ids = [...new Set(data.filter((id) => typeof id === "string" && valid.has(id)))].slice(0, 500);
  return { ids, status: ids.length === data.length ? "ok" : "partial" };
}

export function toggleFavourite(ids, id) {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}
