// Numbers as text, in Swedish and English. Pure; never returns "NaN" or "Infinity".
const cache = new Map();
function formatter(lang, options) {
  const key = lang + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.NumberFormat(lang === "sv" ? "sv-SE" : "en-GB", options));
  return cache.get(key);
}
/** A number with a fixed number of decimals. */
export function fixed(value, lang, decimals = 1) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const rounded = Number(value.toFixed(decimals));
  return formatter(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(rounded === 0 ? 0 : rounded).replace("-", "−");
}
/** A number with up to `decimals` decimals and no zeros at the end. */
export function short(value, lang, decimals = 1) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const rounded = Number(value.toFixed(decimals));
  return formatter(lang, { maximumFractionDigits: decimals }).format(rounded === 0 ? 0 : rounded).replace("-", "−");
}
/** A share (0–1) as a percentage: "67 %" in Swedish, "67%" in English. */
export const percent = (share, lang, decimals = 0) => (Number.isFinite(share) ? `${fixed(share * 100, lang, decimals)}${lang === "sv" ? "\u00a0" : ""}%` : "–");
/** A large number: whole below a million, then millions and billions in words. */
export function big(value, lang) {
  if (!Number.isFinite(value)) return "–";
  if (value < 1e6) return fixed(value, lang, value < 10 && value % 1 ? 1 : 0);
  const [size, word] = value >= 1e9 ? [1e9, lang === "sv" ? "miljarder" : "billion"] : [1e6, lang === "sv" ? "miljoner" : "million"];
  return value >= 1e15 ? (lang === "sv" ? "fler än en miljon miljarder" : "more than a million billion") : `${fixed(value / size, lang, 1)}\u00a0${word}`;
}
/** Replaces {name} in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? String(values[key]) : all));
