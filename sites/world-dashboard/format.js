// Language-aware formatting of numbers, money, percentages, times and ages. Pure.
// Swedish follows sv-SE (non-breaking space between thousands, decimal comma, real minus
// sign); English follows en-GB (comma thousands, decimal point, 24-hour clock).

export const LOCALES = Object.freeze({ sv: "sv-SE", en: "en-GB" });
export const MINUS = "−";
export const NBSP = " ";
export const DASH = "–";

const cache = new Map();
const locale = (lang) => LOCALES[lang] ?? LOCALES.en;

function nf(lang, options) {
  const key = `n|${lang}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale(lang), options);
    cache.set(key, f);
  }
  return f;
}

function df(lang, options) {
  const key = `d|${lang}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale(lang), options);
    cache.set(key, f);
  }
  return f;
}

const finite = (v) => typeof v === "number" && Number.isFinite(v);
// A real minus sign in both languages; signDisplay "negative" already avoids "-0".
const minus = (text) => text.replace(/-/g, MINUS);

/** A plain number with a fixed range of decimals. */
export function num(value, lang, { min = 0, max = 2 } = {}) {
  if (!finite(value)) return DASH;
  return minus(nf(lang, { minimumFractionDigits: min, maximumFractionDigits: max, signDisplay: "negative" }).format(value));
}

/** Decimals that keep about `sig` significant digits for small values, 2 for normal ones. */
export function priceDecimals(value, sig = 4) {
  const abs = Math.abs(value);
  if (!(abs > 0)) return 2;
  if (abs >= 1000) return 0;
  if (abs >= 1) return 2;
  return Math.min(8, Math.max(2, sig - 1 - Math.floor(Math.log10(abs))));
}

/** Money in a currency, e.g. "1 234,50 kr" (sv) or "US$1,234.50" (en). */
export function money(value, currency, lang, { decimals } = {}) {
  if (!finite(value)) return DASH;
  const digits = decimals ?? priceDecimals(value);
  try {
    return minus(nf(lang, { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits, signDisplay: "negative" }).format(value));
  } catch {
    return `${num(value, lang, { min: digits, max: digits })} ${currency}`;
  }
}

/** An exchange rate with about five significant digits: 0,091234 / 10,957. */
export function rate(value, lang) {
  if (!finite(value) || value <= 0) return DASH;
  const decimals = value >= 1000 ? 2 : Math.min(8, Math.max(2, 4 - Math.floor(Math.log10(value))));
  return num(value, lang, { min: decimals, max: decimals });
}

/** A percentage change given in percent units: -1.234 -> "−1,23 %" (sv) / "−1.23%" (en). */
export function percentChange(value, lang, decimals = 2) {
  if (!finite(value)) return DASH;
  const rounded = Number(value.toFixed(decimals));
  const text = nf(lang, { style: "percent", minimumFractionDigits: decimals, maximumFractionDigits: decimals, signDisplay: "exceptZero" }).format(rounded / 100);
  return minus(text);
}

/** Sign of a change for styling: "up", "down" or "flat". */
export function trend(value, decimals = 2) {
  if (!finite(value)) return "flat";
  const rounded = Number(value.toFixed(decimals));
  return rounded > 0 ? "up" : rounded < 0 ? "down" : "flat";
}

/** Wall-clock time in a zone: "14:05" or "14:05:09". */
export function clockTime(instant, lang, timeZone, { seconds = false } = {}) {
  const options = { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
  if (seconds) options.second = "2-digit";
  return df(lang, options).format(instant);
}

/** "onsdag 16 december 2026" / "Wednesday 16 December 2026". */
export function longDate(instant, lang, timeZone) {
  return df(lang, { timeZone, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(instant).replace(",", "");
}

/** "ons 16 dec" / "Wed 16 Dec". */
export function shortDate(instant, lang, timeZone) {
  return df(lang, { timeZone, weekday: "short", day: "numeric", month: "short" }).format(instant).replace(/,/g, "").replace(/\.(?=\s|$)/g, "");
}

/** Weekday name: "onsdag"/"Wednesday" (long) or "ons"/"Wed" (short). */
export function weekdayName(instant, lang, timeZone, style = "long") {
  return df(lang, { timeZone, weekday: style }).format(instant).replace(/\.$/, "");
}

/** A calendar date given as "YYYY-MM-DD", e.g. "15 december 2026" / "15 December 2026". */
export function calendarDate(isoDate, lang) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return df(lang, { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Short weekday of a "YYYY-MM-DD" date: "tors"/"Thu". */
export function calendarWeekday(isoDate, lang) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return df(lang, { timeZone: "UTC", weekday: "short" }).format(new Date(Date.UTC(y, m - 1, d))).replace(/\.$/, "");
}

/** How long ago, in words: "just nu"/"just now", "för 5 minuter sedan"/"5 minutes ago". */
export function relativeAge(ageMs, lang) {
  if (!finite(ageMs)) return DASH;
  const seconds = Math.max(0, Math.round(ageMs / 1000));
  if (seconds < 45) return lang === "sv" ? "just nu" : "just now";
  const key = `r|${lang}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.RelativeTimeFormat(lang === "sv" ? "sv" : "en", { numeric: "always" });
    cache.set(key, f);
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return f.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 48) return f.format(-hours, "hour");
  return f.format(-Math.round(hours / 24), "day");
}

/** Temperature from °C in the chosen unit: "−3 °C", "27 °F". */
export function temperature(celsius, unit, lang) {
  if (!finite(celsius)) return DASH;
  const value = unit === "f" ? (celsius * 9) / 5 + 32 : celsius;
  return `${num(Math.round(value), lang, { max: 0 })}${NBSP}°${unit === "f" ? "F" : "C"}`;
}

/** Temperature without unit, for compact forecasts: "−3°". */
export function degrees(celsius, unit, lang) {
  if (!finite(celsius)) return DASH;
  const value = unit === "f" ? (celsius * 9) / 5 + 32 : celsius;
  return `${num(Math.round(value), lang, { max: 0 })}°`;
}

export const WIND_UNITS = Object.freeze({ kmh: "km/h", ms: "m/s", mph: "mph" });

/** Wind speed from km/h in the chosen unit. */
export function wind(kmh, unit, lang) {
  if (!finite(kmh)) return DASH;
  const value = unit === "ms" ? kmh / 3.6 : unit === "mph" ? kmh / 1.609344 : kmh;
  return `${num(Math.round(value), lang, { max: 0 })}${NBSP}${WIND_UNITS[unit] ?? WIND_UNITS.kmh}`;
}

/** Percent of something (0-100), e.g. a chance of precipitation: "40 %" / "40%". */
export function percent(value, lang) {
  if (!finite(value)) return DASH;
  return nf(lang, { style: "percent", maximumFractionDigits: 0 }).format(value / 100);
}

/**
 * Reads an amount typed by a person. Accepts spaces (also non-breaking) and apostrophes
 * between thousands, and either a comma or a point as the decimal mark. When both appear,
 * the last one is the decimal mark. A lone comma followed by exactly three digits is a
 * thousands separator in English and a decimal comma in Swedish.
 * Returns a finite number >= 0 and <= 1e15, or null.
 */
export function parseAmount(text, lang) {
  if (typeof text !== "string") return null;
  let s = text.trim().replace(/[\s  '’]/g, "");
  if (!s || s.length > 40) return null;
  if (!/^[0-9.,]+$/.test(s)) return null;
  const lastComma = s.lastIndexOf(",");
  const lastPoint = s.lastIndexOf(".");
  if (lastComma >= 0 && lastPoint >= 0) {
    const decimal = lastComma > lastPoint ? "," : ".";
    const group = decimal === "," ? "." : ",";
    s = s.split(group).join("");
    if (s.split(decimal).length > 2) return null;
    s = s.replace(decimal, ".");
  } else if (lastComma >= 0) {
    const parts = s.split(",");
    const grouping = lang !== "sv" && parts.length >= 2 && parts.slice(1).every((p) => p.length === 3) && parts[0].length >= 1 && parts[0].length <= 3;
    if (grouping) s = parts.join("");
    else if (parts.length === 2) s = parts.join(".");
    else return null;
  } else if (lastPoint >= 0) {
    const parts = s.split(".");
    if (parts.length > 2) {
      // "1.234.567" groups thousands with points.
      if (parts.slice(1).every((p) => p.length === 3) && parts[0].length <= 3) s = parts.join("");
      else return null;
    }
  }
  if (!/^\d*\.?\d*$/.test(s) || !/\d/.test(s)) return null;
  const value = Number(s);
  if (!Number.isFinite(value) || value < 0 || value > 1e15) return null;
  return value;
}

/** The usual number of decimals of a currency (2 for SEK, 0 for JPY and ISK). */
export function currencyDigits(code) {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits;
  } catch {
    return 2;
  }
}

/** Localised currency name, e.g. "amerikansk dollar" / "US Dollar"; the code when unknown. */
export function currencyName(code, lang) {
  try {
    const key = `cn|${lang}`;
    let names = cache.get(key);
    if (!names) {
      names = new Intl.DisplayNames([locale(lang)], { type: "currency" });
      cache.set(key, names);
    }
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Localised country or region name from an ISO 3166 code; null when unknown. */
export function regionName(code, lang) {
  if (typeof code !== "string" || !/^[A-Z]{2}$/.test(code)) return null;
  try {
    const key = `rn|${lang}`;
    let names = cache.get(key);
    if (!names) {
      names = new Intl.DisplayNames([locale(lang)], { type: "region" });
      cache.set(key, names);
    }
    const name = names.of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}
