// Numbers and times as text, in Swedish and English. Pure; never returns "NaN" or "Infinity".
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const locale = (lang) => (lang === "sv" ? "sv-SE" : "en-GB");
const cache = new Map();
function formatter(lang, options) {
  const key = lang + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.NumberFormat(locale(lang), options));
  return cache.get(key);
}
const minus = (text) => text.replace("-", "−");

/** A number with a fixed number of decimals. */
export function fixed(value, lang, decimals = 1) {
  if (!Number.isFinite(value)) return "–";
  const rounded = Number(value.toFixed(decimals));
  return minus(formatter(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(rounded === 0 ? 0 : rounded));
}
/** A number with a few significant digits; very large and very small ones as powers of ten. */
export function sig(value, lang, digits = 3) {
  if (!Number.isFinite(value)) return "–";
  if (value === 0) return "0";
  const size = Math.abs(value);
  if (size >= 1e6 || size < 1e-3) {
    // Rounded first, so that 9.999 × 10³ becomes 1 × 10⁴ and not 10 × 10³.
    const [number, exponent] = value.toExponential(digits - 1).split("e").map(Number);
    const front = formatter(lang, { maximumSignificantDigits: digits }).format(number);
    const power = String(Math.abs(exponent)).replace(/\d/g, (d) => SUP[d]);
    return `${minus(front)}\u00a0×\u00a010${exponent < 0 ? "⁻" : ""}${power}`;
  }
  return minus(formatter(lang, { maximumSignificantDigits: digits }).format(value));
}
/** A reading that changes while you look: whole numbers from 100, one or two decimals below. */
export function reading(value, lang) {
  if (!Number.isFinite(value)) return "–";
  const size = Math.abs(value);
  if (size >= 1e6) return sig(value, lang);
  return fixed(value, lang, size >= 100 ? 0 : size >= 10 ? 1 : 2);
}
/** Replaces {name} in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? String(values[key]) : all));
