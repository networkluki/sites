// Numbers and ranges as text, in Swedish and English. Pure; never returns "NaN" or "Infinity".
const NB = "\u00a0";
const DASH = "–\u2060"; // with a word joiner, so that a range is never broken over two lines
const cache = new Map();
function formatter(lang, decimals) {
  const key = `${lang}${decimals}`;
  if (!cache.has(key)) cache.set(key, new Intl.NumberFormat(lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
  return cache.get(key);
}
export function fixed(value, lang, decimals = 0) {
  if (!Number.isFinite(value)) return "–";
  const rounded = Number(value.toFixed(decimals));
  return formatter(lang, decimals).format(rounded === 0 ? 0 : rounded).replace("-", "−");
}
/** Replaces {name} in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? String(values[key]) : all));
/** "3–5 km", or "3 km" when both read the same. */
export const span = (low, high, unit) => (low === high ? `${low}${NB}${unit}` : `${low}${DASH}${high}${NB}${unit}`);

/** Days rounded as coarsely as a guess deserves: halves below 3, whole days to 20, fives to 100, then tens. */
export function roughDays(days) {
  if (!Number.isFinite(days) || days < 0) return 0;
  if (days < 0.75) return 0.5;
  const step = days < 3 ? 0.5 : days < 20 ? 1 : days < 100 ? 5 : 10;
  return Math.round(days / step) * step;
}
const half = (n, lang) => fixed(n, lang, Number.isInteger(n) ? 0 : 1);
/** "3–6 days", with weeks or months added for long ones. */
export function daySpan([low, high], lang) {
  const a = roughDays(low);
  const b = roughDays(high);
  const unit = lang === "sv" ? "dygn" : a === b && a === 1 ? "day" : "days";
  const year = lang === "sv" ? "mer än ett år" : "more than a year";
  if (a > 365) return year;
  if (b > 365) return `${half(a, lang)}${NB}${unit} – ${year}`;
  return span(half(a, lang), half(b, lang), unit);
}
/** The same in months when it is long enough to be worth it, else "". */
export function monthSpan([low, high], lang) {
  if (!(high >= 60) || high > 365) return "";
  const a = Math.max(1, Math.round(low / 30.4));
  const b = Math.round(high / 30.4);
  return span(String(a), String(b), lang === "sv" ? (b === 1 ? "månad" : "månader") : b === 1 ? "month" : "months");
}
/** Kilometres, two significant digits from 1,000 and tens below: these routes are guesses. */
export function roughKm(km, lang) {
  if (!Number.isFinite(km)) return "–";
  const step = km >= 1000 ? 100 : km >= 100 ? 10 : km >= 20 ? 5 : 1;
  return `${fixed(Math.round(km / step) * step, lang)}${NB}km`;
}
export const grams = (g, lang) => `${fixed(g, lang, 1)}${NB}g`;
export const percent = (share, lang) => `${fixed(share * 100, lang)}${NB}%`;
