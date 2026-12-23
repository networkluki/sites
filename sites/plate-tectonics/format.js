// Numbers as text in Swedish and English. Pure; never returns "NaN" or "Infinity".
const cache = new Map();
function formatter(lang, options) {
  const key = lang + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.NumberFormat(lang === "sv" ? "sv-SE" : "en-GB", options));
  return cache.get(key);
}
const minus = (text) => text.replace("-", "−");

/** A number with a fixed number of decimals. */
export function fixed(value, lang, decimals = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const rounded = Number(value.toFixed(decimals));
  return minus(formatter(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(rounded === 0 ? 0 : rounded));
}
/** A number with a few significant digits, without decimals that say nothing. */
export function sig(value, lang, digits = 2) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  return minus(formatter(lang, { maximumSignificantDigits: digits }).format(value));
}
/** Large numbers with words: 32 000 or "1 million". */
export function big(value, lang) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const words = lang === "sv" ? [[1e12, "biljoner", "biljon"], [1e9, "miljarder", "miljard"], [1e6, "miljoner", "miljon"]] : [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"]];
  for (const [size, many, one] of words) {
    if (value >= size * 0.9995) {
      const n = sig(value / size, lang, 3);
      return `${n}\u00a0${one && n === "1" ? one : many}`;
    }
  }
  return value < 10 ? sig(value, lang, 2) : sig(value, lang, 3);
}
/** A latitude as words: "61° N", "33° S", "0° (equator)" without the word. */
export function latitude(value, lang) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const n = Math.round(Math.abs(value));
  return n === 0 ? "0°" : `${fixed(n, lang)}°\u00a0${value > 0 ? "N" : "S"}`;
}
/** Replaces {name} in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? String(values[key]) : all));
