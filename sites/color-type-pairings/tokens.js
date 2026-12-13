// Pure export and storage helpers: CSS custom properties, design tokens and
// validation of favourites read back from localStorage.
import { hexToRgb, hexToOklch, normalizeHex } from "./color.js";
import { ROLES, isBand, isScheme } from "./palette.js";
import { PAIRINGS, fontStack, pairingById, parseBase, parseLineHeight, parseRatio, typeScale } from "./type.js";

export const STORAGE_KEY = "sites.color-type-pairings.favourites.v1";
export const STORE_VERSION = 1;
export const MAX_FAVOURITES = 30;
export const MAX_NAME = 60;

const ID_RE = /^[a-z0-9-]{6,40}$/;
const MAX_DATE_MS = 8.64e15;

const round = (v, digits = 4) => Math.round(v * 10 ** digits) / 10 ** digits;

/** CSS custom properties for a palette, ramp and type settings. */
export function cssVariables({ colors, ramp, band, type }) {
  const pairing = pairingById(type.pairing) ?? PAIRINGS[0];
  const lines = [":root {"];
  for (const role of ROLES) lines.push(`  --color-${role}: ${colors[role]};`);
  for (const { step, hex } of ramp) lines.push(`  --color-${band}-${step}: ${hex};`);
  lines.push(`  --font-heading: ${fontStack(pairing.heading.family)};`);
  lines.push(`  --font-heading-weight: ${pairing.heading.weight};`);
  lines.push(`  --font-body: ${fontStack(pairing.body.family)};`);
  lines.push(`  --font-body-weight: ${pairing.body.weight};`);
  lines.push(`  --line-height-body: ${type.lineHeight};`);
  lines.push(`  --type-scale-ratio: ${type.ratio};`);
  for (const { step, rem } of typeScale(type.base, type.ratio)) lines.push(`  --font-size-${step < 0 ? `minus-${-step}` : step}: ${rem}rem;`);
  lines.push("}");
  return `${lines.join("\n")}\n`;
}

function colorToken(hex) {
  const rgb = hexToRgb(hex);
  return { $type: "color", $value: { colorSpace: "srgb", components: rgb.map((v) => round(v)), hex } };
}

/**
 * Design tokens in the W3C Design Tokens Community Group format (2025.10):
 * colours as sRGB components with a hex fallback, dimensions as { value, unit }.
 */
export function designTokens({ colors, ramp, band, type }) {
  const pairing = pairingById(type.pairing) ?? PAIRINGS[0];
  const color = {};
  for (const role of ROLES) color[role] = colorToken(colors[role]);
  color[band] = Object.fromEntries(ramp.map(({ step, hex }) => [String(step), colorToken(hex)]));
  const fontSize = Object.fromEntries(
    typeScale(type.base, type.ratio).map(({ step, rem }) => [step < 0 ? `minus-${-step}` : String(step), { $type: "dimension", $value: { value: rem, unit: "rem" } }]),
  );
  return {
    $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
    color,
    font: {
      heading: { $type: "fontFamily", $value: [...pairing.heading.family] },
      body: { $type: "fontFamily", $value: [...pairing.body.family] },
    },
    fontWeight: {
      heading: { $type: "fontWeight", $value: pairing.heading.weight },
      body: { $type: "fontWeight", $value: pairing.body.weight },
    },
    lineHeight: { body: { $type: "number", $value: type.lineHeight } },
    fontSize,
  };
}

// ---------- Favourites ----------

export function newId(cryptoImpl = globalThis.crypto) {
  const bytes = cryptoImpl.getRandomValues(new Uint8Array(8));
  return `fav-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function cleanName(name) {
  if (typeof name !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_NAME);
}

/** Validate one stored favourite; returns a clean copy or null. */
export function normalizeFavourite(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (typeof raw.id !== "string" || !ID_RE.test(raw.id)) return null;
  const name = cleanName(raw.name);
  if (!name) return null;
  if (!isBand(raw.band) || !isScheme(raw.scheme)) return null;
  if (!raw.colors || typeof raw.colors !== "object") return null;
  const colors = {};
  for (const role of ROLES) {
    const hex = normalizeHex(raw.colors[role]);
    if (!hex || typeof raw.colors[role] !== "string" || raw.colors[role].length > 7) return null;
    colors[role] = hex;
  }
  const locked = Array.isArray(raw.locked) ? [...new Set(raw.locked.filter((r) => ROLES.includes(r)))] : [];
  const t = raw.type;
  if (!t || typeof t !== "object") return null;
  const pairing = pairingById(t.pairing)?.id;
  const ratio = parseRatio(t.ratio);
  const base = parseBase(t.base);
  const lineHeight = parseLineHeight(t.lineHeight);
  if (!pairing || ratio === null || base === null || lineHeight === null) return null;
  if (!Number.isSafeInteger(raw.savedAt) || raw.savedAt <= 0 || raw.savedAt > MAX_DATE_MS) return null;
  return { id: raw.id, name, band: raw.band, scheme: raw.scheme, colors, locked, type: { pairing, ratio, base, lineHeight }, savedAt: raw.savedAt };
}

/** Parse stored favourites. Never throws: { favourites, dropped, error }. */
export function parseFavourites(text) {
  if (text === null || text === undefined || text === "") return { favourites: [], dropped: 0, error: null };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { favourites: [], dropped: 0, error: "not valid JSON" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(data.favourites)) {
    return { favourites: [], dropped: 0, error: "unexpected format" };
  }
  if (data.version !== STORE_VERSION) return { favourites: [], dropped: 0, error: `unsupported version ${String(data.version).slice(0, 20)}` };
  const favourites = [];
  const seen = new Set();
  let dropped = 0;
  for (const item of data.favourites) {
    const fav = normalizeFavourite(item);
    if (!fav || seen.has(fav.id) || favourites.length >= MAX_FAVOURITES) {
      dropped += 1;
      continue;
    }
    seen.add(fav.id);
    favourites.push(fav);
  }
  return { favourites, dropped, error: null };
}

export function serializeFavourites(favourites) {
  return JSON.stringify({ version: STORE_VERSION, favourites });
}

/** Rebuild palette colour entries from stored hex values. */
export function colorsFromHex(hexes) {
  return Object.fromEntries(ROLES.map((role) => [role, { lch: hexToOklch(hexes[role]), hex: hexes[role], mapped: hexToOklch(hexes[role]) }]));
}


