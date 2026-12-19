// Number, length and time formatting for both languages. Pure. Nothing here ever returns "NaN" or
// "Infinity": a value that is not a finite number is shown as a dash.
//
// Swedish: decimal comma, a no-break space between groups of three digits, "·" in powers of ten
// and a space before every unit. English: decimal point, comma groups and "×".
import { AU, JULIAN_YEAR, LIGHT_YEAR } from "./constants.js?v=4fe26551bd";

export const MISSING = "–";
const MINUS = "−"; // U+2212
const NBSP = "\u00a0";
const SUPERSCRIPT = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };

const finite = (value) => typeof value === "number" && Number.isFinite(value);

/** An integer written with superscript digits, e.g. −8 becomes "⁻⁸". */
export function superscript(integer) {
  return [...String(Math.trunc(integer))].map((ch) => SUPERSCRIPT[ch] ?? "").join("");
}

function localise(fixed, lang) {
  const negative = fixed.startsWith("-");
  const [whole, fraction] = (negative ? fixed.slice(1) : fixed).split(".");
  const grouped = whole.length > 3 ? whole.replace(/\B(?=(\d{3})+$)/g, lang === "sv" ? NBSP : ",") : whole;
  const body = fraction ? `${grouped}${lang === "sv" ? "," : "."}${fraction}` : grouped;
  return negative && Number(fixed) !== 0 ? `${MINUS}${body}` : body;
}

/** Fixed decimals, e.g. formatFixed(0.7071, 3, "sv") = "0,707". */
export function formatFixed(value, digits = 2, lang = "en") {
  if (!finite(value)) return MISSING;
  return localise(value.toFixed(Math.max(0, Math.min(12, digits))), lang);
}

/** `sig` significant digits without a power of ten, e.g. 2953.25 with 3 digits is "2,950". */
export function formatSig(value, sig = 3, lang = "en") {
  if (!finite(value)) return MISSING;
  if (value === 0) return "0";
  const rounded = Number(value.toPrecision(sig));
  const exponent = Math.floor(Math.log10(Math.abs(rounded)));
  return localise(rounded.toFixed(Math.max(0, Math.min(12, sig - 1 - exponent))), lang);
}

/** Mantissa and power of ten, e.g. "6.17 × 10⁻⁸" (Swedish "6,17 · 10⁻⁸"). */
export function formatSci(value, sig = 3, lang = "en") {
  if (!finite(value)) return MISSING;
  if (value === 0) return "0";
  const [mantissa, exponent] = value.toExponential(Math.max(0, sig - 1)).split("e");
  const power = `10${superscript(Number(exponent))}`;
  if (sig === 1 && Math.abs(Number(mantissa)) === 1) return `${Number(mantissa) < 0 ? MINUS : ""}${power}`;
  return `${localise(mantissa, lang)} ${lang === "sv" ? "·" : "×"} ${power}`;
}

/**
 * Drops zeros at the end of the decimals of the first number in a text: "4.30 million" becomes
 * "4.3 million" and "1,00 solmassa" becomes "1 solmassa". For values that are given, not computed.
 */
export function trimZeros(text, lang = "en") {
  const separator = lang === "sv" ? "," : "\\.";
  return String(text).replace(new RegExp(`(\\d)${separator}(\\d*?)0+(?!\\d)`), (_, whole, decimals) => (decimals ? `${whole}${lang === "sv" ? "," : "."}${decimals}` : whole));
}

const WORDS = Object.freeze({
  en: [[1e12, "trillion", "trillion"], [1e9, "billion", "billion"], [1e6, "million", "million"]],
  sv: [[1e12, "biljon", "biljoner"], [1e9, "miljard", "miljarder"], [1e6, "miljon", "miljoner"]],
});

/**
 * A readable number: plain digits from 0.001 up to a million, words ("4.3 million",
 * "6,5 miljarder") up to 10^15, and a power of ten outside that.
 */
export function formatQuantity(value, lang = "en", sig = 3) {
  if (!finite(value)) return MISSING;
  if (value === 0) return "0";
  const abs = Math.abs(Number(value.toPrecision(sig)));
  if (abs < 1e-3 || abs >= 1e15) return formatSci(value, sig, lang);
  if (abs < 1e6) return formatSig(value, sig, lang);
  const [scale, one, many] = WORDS[lang === "sv" ? "sv" : "en"].find(([s]) => abs >= s);
  const count = formatSig(value / scale, sig, lang);
  return `${count} ${Number((abs / scale).toPrecision(sig)) === 1 ? one : many}`;
}

const UNITS = Object.freeze({
  en: { ly: "light-years", au: "AU", km: "km", m: "m", cm: "cm", mm: "mm", s: "s", min: "minutes", h: "hours", d: "days", y: "years" },
  sv: { ly: "ljusår", au: "AU", km: "km", m: "m", cm: "cm", mm: "mm", s: "s", min: "minuter", h: "timmar", d: "dygn", y: "år" },
});

/** A length in metres in a unit that suits its size, from millimetres to light-years. */
export function formatLength(metres, lang = "en", sig = 3) {
  if (!finite(metres) || metres < 0) return MISSING;
  const u = UNITS[lang === "sv" ? "sv" : "en"];
  const q = (value) => formatQuantity(value, lang, sig);
  if (metres === 0) return `0${NBSP}${u.m}`;
  if (metres < 1e-4) return `${formatSci(metres, sig, lang)}${NBSP}${u.m}`;
  if (metres < 0.01) return `${q(metres * 1000)}${NBSP}${u.mm}`;
  if (metres < 1) return `${q(metres * 100)}${NBSP}${u.cm}`;
  if (metres < 1000) return `${q(metres)}${NBSP}${u.m}`;
  if (metres < 0.5 * AU) return `${q(metres / 1000)}${NBSP}${u.km}`;
  if (metres < 0.1 * LIGHT_YEAR) return `${q(metres / AU)}${NBSP}${u.au}`;
  return `${q(metres / LIGHT_YEAR)}${NBSP}${u.ly}`;
}

/** A time in seconds in a unit that suits its size, from seconds to years. */
export function formatDuration(seconds, lang = "en", sig = 3) {
  if (!finite(seconds) || seconds < 0) return MISSING;
  const u = UNITS[lang === "sv" ? "sv" : "en"];
  const q = (value) => formatQuantity(value, lang, sig);
  if (seconds < 60) return `${q(seconds)}${NBSP}${u.s}`;
  if (seconds < 3600) return `${q(seconds / 60)}${NBSP}${u.min}`;
  if (seconds < 86_400) return `${q(seconds / 3600)}${NBSP}${u.h}`;
  if (seconds < JULIAN_YEAR) return `${q(seconds / 86_400)}${NBSP}${u.d}`;
  return `${q(seconds / JULIAN_YEAR)}${NBSP}${u.y}`;
}

/** A value with a unit after a no-break space, e.g. withUnit("6.17 × 10⁻⁸", "K"). */
export function withUnit(text, unit) {
  return text === MISSING ? MISSING : `${text}${NBSP}${unit}`;
}

export const MAX_NUMBER_TEXT = 16;

/**
 * Reads a number typed by the visitor. Accepts a decimal comma or point, spaces between digit
 * groups and a power of ten written as "e" ("4,3e6"). Returns null for anything else, and for a
 * value outside [min, max].
 */
export function parseNumber(text, min, max) {
  if (typeof text !== "string" || text.length > MAX_NUMBER_TEXT) return null;
  const cleaned = text.trim().replace(/[\s\u00a0\u202f]/g, "").replace(",", ".").replace(MINUS, "-");
  if (!/^-?(\d+\.?\d*|\.\d+)(e[+-]?\d{1,3})?$/i.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/** A short canonical text for a number in a link, without an exponent: up to 6 significant digits. */
export function linkNumber(value) {
  if (!finite(value)) return "";
  const text = String(Number(value.toPrecision(6)));
  return /^\d+(\.\d+)?$/.test(text) ? text : "";
}
