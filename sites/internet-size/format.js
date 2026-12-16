// Language-aware number, byte, duration and distance formatting. Pure functions, no DOM.
// Swedish: non-breaking space as thousands separator, decimal comma and Swedish words for
// large numbers (miljoner, miljarder, biljoner ...). English: comma separator, decimal point
// and the short scale (million, billion, trillion ...).

export const NBSP = " ";
const SEPARATORS = {
  sv: { group: NBSP, decimal: "," },
  en: { group: ",", decimal: "." },
};

const sep = (lang) => SEPARATORS[lang] ?? SEPARATORS.en;

/** Groups the digits of a non-negative integer string in threes. */
export function groupDigits(digits, group) {
  let out = "";
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += group;
    out += digits[i];
  }
  return out;
}

/**
 * Formats a finite number with a fixed number of decimals (default: none) and the
 * language's separators. Trailing zero decimals are removed unless keepZeros is set.
 */
export function num(value, lang, { decimals = 0, keepZeros = false } = {}) {
  if (!Number.isFinite(value)) return "–";
  const { group, decimal } = sep(lang);
  const negative = value < 0;
  let fixed = Math.abs(value).toFixed(decimals);
  let [int, frac = ""] = fixed.split(".");
  if (!keepZeros) frac = frac.replace(/0+$/, "");
  fixed = groupDigits(int, group) + (frac ? decimal + frac : "");
  return (negative && fixed !== "0" ? "−" : "") + fixed;
}

/** Rounds a number to significant digits (as a number). */
export function roundSig(value, digits = 3) {
  if (!Number.isFinite(value) || value === 0) return value;
  return Number(value.toPrecision(digits));
}

/** Rounds to a number of significant digits and formats it (no exponent). */
export function sig(value, lang, digits = 3) {
  if (!Number.isFinite(value)) return "–";
  if (value === 0) return "0";
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const decimals = Math.max(0, digits - 1 - magnitude);
  const factor = 10 ** (magnitude - digits + 1);
  const rounded = magnitude - digits + 1 > 0 ? Math.round(value / factor) * factor : value;
  return num(rounded, lang, { decimals: Math.min(decimals, 12) });
}

/** Formats a BigInt with grouped digits. */
export function bigint(value, lang) {
  const text = BigInt(value).toString();
  const negative = text.startsWith("-");
  const digits = negative ? text.slice(1) : text;
  return (negative ? "−" : "") + groupDigits(digits, sep(lang).group);
}

const SUPERSCRIPT = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
export const superscript = (n) => String(n).replace(/[0-9-]/g, (c) => SUPERSCRIPT[c]);

/** Scientific notation, e.g. "3,40 × 10³⁸" (sv) or "3.40 × 10³⁸" (en). */
export function sci(value, lang, digits = 3) {
  if (!Number.isFinite(value) || value === 0) return num(value, lang);
  let exponent = Math.floor(Math.log10(Math.abs(value)));
  let mantissa = value / 10 ** exponent;
  // Guard against 9.995 rounding up to 10.0.
  if (Math.abs(Number(mantissa.toFixed(digits - 1))) >= 10) {
    exponent += 1;
    mantissa /= 10;
  }
  return `${num(mantissa, lang, { decimals: digits - 1, keepZeros: true })} × 10${superscript(exponent)}`;
}

/** Powers of ten as words. Swedish uses the long scale, English the short scale. */
export const LARGE_WORDS = {
  en: [
    { exp: 21, one: "sextillion", many: "sextillion" },
    { exp: 18, one: "quintillion", many: "quintillion" },
    { exp: 15, one: "quadrillion", many: "quadrillion" },
    { exp: 12, one: "trillion", many: "trillion" },
    { exp: 9, one: "billion", many: "billion" },
    { exp: 6, one: "million", many: "million" },
  ],
  sv: [
    { exp: 21, one: "triljard", many: "triljarder" },
    { exp: 18, one: "triljon", many: "triljoner" },
    { exp: 15, one: "biljard", many: "biljarder" },
    { exp: 12, one: "biljon", many: "biljoner" },
    { exp: 9, one: "miljard", many: "miljarder" },
    { exp: 6, one: "miljon", many: "miljoner" },
  ],
};

/**
 * A large number in words: 6.3e9 → "6.3 billion" / "6,3 miljarder".
 * Numbers under a million are written with digits; numbers of 10^24 and above use
 * scientific notation, because the words are unfamiliar.
 */
export function large(value, lang, digits = 3) {
  if (!Number.isFinite(value)) return "–";
  const abs = Math.abs(value);
  if (abs < 1e6) return sig(value, lang, Math.max(digits, String(Math.round(abs)).length));
  if (abs >= 1e24) return sci(value, lang, digits);
  const words = LARGE_WORDS[lang] ?? LARGE_WORDS.en;
  let index = words.findIndex((w) => abs >= 10 ** w.exp);
  // 999.96 million rounds to "1 000 million": use the next word up instead.
  if (index > 0 && Math.abs(roundSig(value / 10 ** words[index].exp, digits)) >= 1000) index -= 1;
  const word = words[index];
  const scaled = value / 10 ** word.exp;
  const text = sig(scaled, lang, digits);
  // Swedish grammar: exactly one takes the singular ("1 miljard"), everything else the plural.
  return `${text} ${text === "1" ? word.one : word.many}`;
}

/** "76 %" in Swedish (space before the sign), "76%" in English. */
export function percent(value, lang, decimals = 0) {
  return lang === "sv" ? `${num(value, lang, { decimals })}${NBSP}%` : `${num(value, lang, { decimals })}%`;
}

// --- bytes ------------------------------------------------------------------------------

export const SI_BYTE_UNITS = ["B", "kB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB", "RB", "QB"];
export const IEC_BYTE_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB", "ZiB", "YiB"];

/** Picks the largest prefix that keeps the number at or above 1. */
export function byteParts(bytes, system = "si") {
  const base = system === "iec" ? 1024 : 1000;
  const units = system === "iec" ? IEC_BYTE_UNITS : SI_BYTE_UNITS;
  if (!Number.isFinite(bytes) || bytes < 0) return { value: NaN, unit: "B", power: 0 };
  let power = 0;
  while (power < units.length - 1 && bytes >= base ** (power + 1) * 0.9995) power += 1;
  return { value: bytes / base ** power, unit: units[power], power };
}

/** "4,5 GB" / "4.5 GB"; IEC: "4,19 GiB". */
export function bytesText(bytes, lang, { system = "si", digits = 3 } = {}) {
  const { value, unit } = byteParts(bytes, system);
  if (!Number.isFinite(value)) return "–";
  return `${sig(value, lang, digits)}${NBSP}${unit}`;
}

// --- durations --------------------------------------------------------------------------

export const SECONDS_PER_YEAR = 365.2425 * 86_400; // mean Gregorian year
const DURATION_UNITS = {
  en: { s: ["second", "seconds"], min: ["minute", "minutes"], h: ["hour", "hours"], d: ["day", "days"], y: ["year", "years"] },
  sv: { s: ["sekund", "sekunder"], min: ["minut", "minuter"], h: ["timme", "timmar"], d: ["dygn", "dygn"], y: ["år", "år"] },
};

/** Human duration with one unit: "3.2 hours", "136 years", "1.08 × 10³¹ years". */
export function duration(seconds, lang, digits = 3) {
  if (!Number.isFinite(seconds) || seconds < 0) return "–";
  const units = DURATION_UNITS[lang] ?? DURATION_UNITS.en;
  const pick = (value, key) => {
    const text = value >= 1e6 ? large(value, lang, digits) : sig(value, lang, digits);
    return `${text} ${text === "1" ? units[key][0] : units[key][1]}`;
  };
  if (seconds < 60) return pick(seconds, "s");
  if (seconds < 3600) return pick(seconds / 60, "min");
  if (seconds < 86_400) return pick(seconds / 3600, "h");
  if (seconds < SECONDS_PER_YEAR) return pick(seconds / 86_400, "d");
  return pick(seconds / SECONDS_PER_YEAR, "y");
}

/** Milliseconds with a sensible number of decimals: "0.4 ms", "37 ms", "1 240 ms". */
export function ms(value, lang) {
  if (!Number.isFinite(value)) return "–";
  const decimals = value < 1 ? 2 : value < 10 ? 1 : 0;
  return `${num(value, lang, { decimals })}${NBSP}ms`;
}

/** Kilometres or metres with digits; large distances in words. */
export function distance(metres, lang) {
  if (!Number.isFinite(metres)) return "–";
  if (metres < 1) return `${sig(metres * 1000, lang, 3)}${NBSP}mm`;
  if (metres < 1000) return `${sig(metres, lang, 3)}${NBSP}m`;
  const km = metres / 1000;
  if (km < 1e6) return `${sig(km, lang, 3)}${NBSP}km`;
  return `${large(km, lang, 3)} km`;
}

/** Bits per second: "25 Tbit/s", "100 Mbit/s". */
export function bitrate(bitsPerSecond, lang) {
  const prefixes = ["", "k", "M", "G", "T", "P"];
  let power = 0;
  while (power < prefixes.length - 1 && bitsPerSecond >= 1000 ** (power + 1) * 0.9995) power += 1;
  return `${sig(bitsPerSecond / 1000 ** power, lang, 3)}${NBSP}${prefixes[power]}bit/s`;
}
