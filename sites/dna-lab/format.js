// Numbers as text, in Swedish and English. Pure; never returns "NaN" or "Infinity".
const locale = (lang) => (lang === "sv" ? "sv-SE" : "en-GB");
const cache = new Map();
function formatter(lang, options) {
  const key = lang + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.NumberFormat(locale(lang), options));
  return cache.get(key);
}
const minus = (text) => text.replace("-", "−");
/** A number with a fixed number of decimals. */
export function fixed(value, lang, decimals = 0) {
  if (!Number.isFinite(value)) return "–";
  const rounded = Number(value.toFixed(decimals));
  return minus(formatter(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(rounded === 0 ? 0 : rounded));
}
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** A number with a few significant digits; the very large and very small ones as powers of ten. */
export function sig(value, lang, digits = 3) {
  if (!Number.isFinite(value)) return "–";
  if (value === 0) return "0";
  const size = Math.abs(value);
  if (size >= 1e15 || size < 1e-4) {
    const [number, exponent] = value.toExponential(digits - 1).split("e").map(Number);
    return `${minus(formatter(lang, { maximumSignificantDigits: digits }).format(number))}\u00a0×\u00a010${exponent < 0 ? "⁻" : ""}${String(Math.abs(exponent)).replace(/\d/g, (d) => SUP[d])}`;
  }
  return minus(formatter(lang, { maximumSignificantDigits: digits }).format(value));
}
/** A share (0–1) as per cent. Never rounds something possible to 0 % or something uncertain to 100 %. */
export function percent(share, lang, decimals = 1) {
  if (!Number.isFinite(share)) return "–";
  const least = 10 ** -decimals;
  const value = share * 100;
  if (value > 0 && value < least / 2) return `<\u00a0${fixed(least, lang, decimals)}\u00a0%`;
  if (value < 100 && value > 100 - least / 2) return `>\u00a0${fixed(100 - least, lang, decimals)}\u00a0%`;
  return `${fixed(value, lang, decimals)}\u00a0%`;
}
/** Replaces {name} in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? String(values[key]) : all));
/** a, b and c. */
export const list = (items, lang) => new Intl.ListFormat(locale(lang), { type: "conjunction" }).format(items);
/** "1 letter" or "5 letters": one is the text for exactly one. */
export const plural = (n, one, more) => (n === 1 ? one : fill(more, { n }));
