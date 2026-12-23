// Numbers as text, in Swedish and English. Pure; never returns "NaN" or "Infinity".
const locale = (lang) => (lang === "sv" ? "sv-SE" : "en-GB");
const cache = new Map();
function formatter(lang, options) {
  const key = lang + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.NumberFormat(locale(lang), options));
  return cache.get(key);
}
const minus = (text) => text.replace("-", "−");
const NB = "\u00a0";

/** A number with a fixed number of decimals. */
export function fixed(value, lang, decimals = 0) {
  if (!Number.isFinite(value)) return "–";
  const rounded = Number(value.toFixed(decimals));
  return minus(formatter(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(rounded === 0 ? 0 : rounded));
}
/** A number rounded to a few significant digits. */
export function sig(value, lang, digits = 2) {
  if (!Number.isFinite(value)) return "–";
  return minus(formatter(lang, { maximumSignificantDigits: digits }).format(value));
}
const WORDS = Object.freeze({
  en: Object.freeze({ m: "million", g: "billion", ms: "ms", s: "s", min: "min", h: "h" }),
  sv: Object.freeze({ m: "miljoner", g: "miljarder", ms: "ms", s: "s", min: "min", h: "h" }),
});
/** A large count in words: "42 million", "2.9 billion"; below a million in digits. */
export function count(value, lang, digits = 2) {
  if (!Number.isFinite(value)) return "–";
  const w = WORDS[lang] ?? WORDS.en;
  const v = Number(value.toPrecision(digits));
  if (Math.abs(v) >= 1e9) return `${sig(v / 1e9, lang, digits)}${NB}${w.g}`;
  if (Math.abs(v) >= 1e6) return `${sig(v / 1e6, lang, digits)}${NB}${w.m}`;
  return sig(v, lang, digits);
}
/** "low–high", or one value when both read the same. A word they share is said once: "1.2–2 billion". */
export function range(low, high, format) {
  const [a, b] = [format(low), format(high)];
  if (a === b) return a;
  const word = /\u00a0\p{L}+$/u.exec(b)?.[0]; // the space is a no-break space
  return `${word && a.endsWith(word) ? a.slice(0, -word.length) : a}–${b}`;
}
/** A range of times [low, high] in seconds, in one unit that suits both: "16–27 ms", "2–7 h". */
export function timeRange([low, high], lang) {
  if (!Number.isFinite(low) || !Number.isFinite(high)) return "–";
  const w = WORDS[lang] ?? WORDS.en;
  const [unit, size] = high < 0.9995 ? [w.ms, 0.001] : high <= 90 ? [w.s, 1] : high <= 5400 ? [w.min, 60] : [w.h, 3600];
  return `${range(Math.max(0, low) / size, high / size, (v) => sig(v, lang, 2))}${NB}${unit}`;
}
/** Replaces {name} in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? String(values[key]) : all));
