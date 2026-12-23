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
    const exponent = Math.floor(Math.log10(size) + 1e-12);
    const front = formatter(lang, { maximumSignificantDigits: digits }).format(value / 10 ** exponent);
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
const UNITS = Object.freeze({
  en: Object.freeze({ s: "s", min: "min", h: "h", day: ["day", "days"], year: ["year", "years"] }),
  sv: Object.freeze({ s: "s", min: "min", h: "h", day: ["dygn", "dygn"], year: ["år", "år"] }),
});
/** A duration in seconds in the unit that suits it: "1.28 s", "8 min 19 s", "4.25 years". */
export function duration(seconds, lang) {
  if (!Number.isFinite(seconds)) return "–";
  const u = UNITS[lang] ?? UNITS.en;
  const s = Math.max(0, seconds);
  const nb = "\u00a0";
  if (s < 60) return `${fixed(s, lang, 2)}${nb}${u.s}`;
  if (s < 3600) {
    const whole = Math.round(s);
    return `${Math.floor(whole / 60)}${nb}${u.min} ${whole % 60}${nb}${u.s}`;
  }
  if (s < 86400) return `${fixed(s / 3600, lang, 1)}${nb}${u.h}`;
  const days = s / 86400;
  if (days < 365.25) return `${fixed(days, lang, days < 10 ? 1 : 0)}${nb}${u.day[1]}`;
  return `${fixed(days / 365.25, lang, 2)}${nb}${u.year[1]}`;
}
/** Replaces {name} in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? String(values[key]) : all));
const NB = "\u00a0";
/** Two values with one unit: "11–24 km"; one value when both read the same. */
export const span = (low, high, unit) => (low === high ? `${low}${NB}${unit}` : `${low}–${high}${NB}${unit}`);
/** A length in metres as metres or kilometres, two significant digits. */
export function distance(metres, lang) {
  if (!Number.isFinite(metres)) return "–";
  return metres < 1000 ? `${sig(metres, lang, 2)}${NB}m` : `${sig(metres / 1000, lang, 2)}${NB}km`;
}
export function distances(low, high, lang) {
  if (high < 1000) return span(sig(low, lang, 2), sig(high, lang, 2), "m");
  if (low >= 1000) return span(sig(low / 1000, lang, 2), sig(high / 1000, lang, 2), "km");
  return `${distance(low, lang)} – ${distance(high, lang)}`;
}
/** A volume in m³, as m³, millions of m³ or km³. */
export function volume(cubic, lang, digits = 2) {
  if (!Number.isFinite(cubic)) return "–";
  if (cubic < 1e6) return `${sig(cubic < 1 ? 0 : cubic, lang, digits)}${NB}m³`;
  if (cubic < 1e8) return `${sig(cubic / 1e6, lang, digits)} ${lang === "sv" ? "miljoner" : "million"}${NB}m³`;
  return `${sig(cubic / 1e9, lang, digits)}${NB}km³`;
}
/** A thickness in mm: fewer digits for larger ones, metres from 1,000 mm. */
export function thick(mm, lang) {
  if (!Number.isFinite(mm)) return "–";
  if (mm >= 1000) return `${sig(mm / 1000, lang, 2)}${NB}m`;
  return `${sig(mm, lang, mm < 1 ? 1 : 2)}${NB}mm`;
}
export const percent = (share, lang, decimals = 0) => `${fixed(share * 100, lang, decimals)}${NB}%`;
