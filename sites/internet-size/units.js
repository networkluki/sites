// Byte prefixes (SI decimal and IEC binary) and parsing of sizes and speeds typed by the user.
// Exact by definition: SI prefixes are powers of 1000 (BIPM; ronna and quetta added in 2022),
// IEC binary prefixes are powers of 1024 (IEC, approved 1998).

export const SI_PREFIXES = [
  { symbol: "k", name: "kilo", exp10: 3 },
  { symbol: "M", name: "mega", exp10: 6 },
  { symbol: "G", name: "giga", exp10: 9 },
  { symbol: "T", name: "tera", exp10: 12 },
  { symbol: "P", name: "peta", exp10: 15 },
  { symbol: "E", name: "exa", exp10: 18 },
  { symbol: "Z", name: "zetta", exp10: 21 },
  { symbol: "Y", name: "yotta", exp10: 24 },
  { symbol: "R", name: "ronna", exp10: 27 },
  { symbol: "Q", name: "quetta", exp10: 30 },
];

export const IEC_PREFIXES = [
  { symbol: "Ki", name: "kibi", exp2: 10 },
  { symbol: "Mi", name: "mebi", exp2: 20 },
  { symbol: "Gi", name: "gibi", exp2: 30 },
  { symbol: "Ti", name: "tebi", exp2: 40 },
  { symbol: "Pi", name: "pebi", exp2: 50 },
  { symbol: "Ei", name: "exbi", exp2: 60 },
  { symbol: "Zi", name: "zebi", exp2: 70 },
  { symbol: "Yi", name: "yobi", exp2: 80 },
];

/** How much bigger the binary unit is than the decimal one with the same letter, in per cent. */
export function binaryExcessPercent(index) {
  const si = 10 ** SI_PREFIXES[index].exp10;
  const iec = 2 ** IEC_PREFIXES[index].exp2;
  return (iec / si - 1) * 100;
}

const BYTE_UNITS = new Map([
  ["b", 1],
  ["byte", 1],
  ["bytes", 1],
]);
for (const p of SI_PREFIXES) BYTE_UNITS.set(`${p.symbol.toLowerCase()}b`, 10 ** p.exp10);
for (const p of IEC_PREFIXES) BYTE_UNITS.set(`${p.symbol.toLowerCase()}b`, 2 ** p.exp2);

export const MAX_BYTES = 1e30; // one quettabyte
export const MAX_INPUT_LENGTH = 40;

/** Parses a decimal number written with "." or "," and optional spaces as group separators. */
export function parseDecimal(text) {
  if (typeof text !== "string") return NaN;
  const clean = text.trim().replace(/[\s  ]/g, "");
  if (!/^\d+(?:[.,]\d+)?$/.test(clean)) return NaN;
  return Number(clean.replace(",", "."));
}

/**
 * Parses a size such as "5 GB", "1,5 TiB", "140 B" or "2.5e3 MB" into bytes.
 * Units are case-insensitive and always mean bytes (not bits). Returns null when the text
 * is not a positive size of at most 1 QB.
 */
export function parseSize(text) {
  if (typeof text !== "string" || text.length > MAX_INPUT_LENGTH) return null;
  const match = /^\s*([0-9][0-9\s .,]*(?:e[+-]?\d{1,2})?)\s*([a-zA-Z]{1,5})\s*$/.exec(text);
  if (!match) return null;
  let [, numberText, unitText] = match;
  let exponent = 0;
  const exp = /e([+-]?\d{1,2})$/i.exec(numberText);
  if (exp) {
    exponent = Number(exp[1]);
    numberText = numberText.slice(0, exp.index);
  }
  const value = parseDecimal(numberText) * 10 ** exponent;
  const factor = BYTE_UNITS.get(unitText.toLowerCase());
  if (!factor || !Number.isFinite(value) || value <= 0) return null;
  const bytes = value * factor;
  return bytes > 0 && bytes <= MAX_BYTES ? bytes : null;
}

export const SPEED_UNITS = [
  { id: "kbit", label: "kbit/s", factor: 1e3 },
  { id: "mbit", label: "Mbit/s", factor: 1e6 },
  { id: "gbit", label: "Gbit/s", factor: 1e9 },
  { id: "tbit", label: "Tbit/s", factor: 1e12 },
];
export const SPEED_LIMITS = { min: 0.001, max: 1_000_000 };

/** Parses a speed number for one of SPEED_UNITS into bits per second, or null. */
export function parseSpeed(text, unitId) {
  const unit = SPEED_UNITS.find((u) => u.id === unitId);
  if (!unit || typeof text !== "string" || text.length > 20) return null;
  const value = parseDecimal(text);
  if (!Number.isFinite(value) || value < SPEED_LIMITS.min || value > SPEED_LIMITS.max) return null;
  return value * unit.factor;
}
