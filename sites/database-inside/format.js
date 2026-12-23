// Numbers as text, in Swedish and English. Pure; never returns "NaN" or "Infinity".
const locale = (lang) => (lang === "sv" ? "sv-SE" : "en-GB");
const cache = new Map();
function formatter(lang, options) {
  const key = lang + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.NumberFormat(locale(lang), options));
  return cache.get(key);
}
const minus = (text) => text.replace("-", "−");

/** A number with at most (or exactly) `decimals` decimals. */
export function num(value, lang, decimals = 0, exact = false) {
  if (!Number.isFinite(value)) return "–";
  const rounded = Number(value.toFixed(decimals));
  return minus(formatter(lang, { minimumFractionDigits: exact ? decimals : 0, maximumFractionDigits: decimals }).format(rounded === 0 ? 0 : rounded));
}
/** A share from 0 to 1 in per cent. */
export function percent(value, lang, decimals = 0) {
  if (!Number.isFinite(value)) return "–";
  return `${num(value * 100, lang, decimals)}${lang === "sv" ? "\u00a0" : ""}%`;
}
const UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
/** Bytes with a unit of 1024 steps. */
export function bytes(value, lang) {
  if (!Number.isFinite(value) || value < 0) return "–";
  let unit = 0;
  let size = value;
  while (size >= 1024 && unit < UNITS.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${num(size, lang, unit === 0 || size >= 100 ? 0 : 1)}\u00a0${UNITS[unit]}`;
}
/** Replaces {name} in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? String(values[key]) : all));
/** One of two texts, for one and for several. */
export const plural = (n, [one, many]) => (n === 1 ? one : many);
