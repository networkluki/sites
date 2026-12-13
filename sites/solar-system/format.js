// Locale-aware formatting of numbers, units, durations and dates for "sv" and "en".
// Pure functions (Intl only), unit-tested in Node.

const LOCALES = { sv: "sv-SE", en: "en-GB" };
export const localeOf = (lang) => LOCALES[lang] ?? LOCALES.en;

const nfCache = new Map();
function nf(lang, min, max) {
  const key = `${lang}|${min}|${max}`;
  if (!nfCache.has(key)) nfCache.set(key, new Intl.NumberFormat(localeOf(lang), { minimumFractionDigits: min, maximumFractionDigits: max }));
  return nfCache.get(key);
}

/** Number with a fixed range of decimals. */
export function num(value, lang, maxDigits = 0, minDigits = 0) {
  if (!Number.isFinite(value)) return "–";
  return nf(lang, Math.min(minDigits, maxDigits), maxDigits).format(value);
}

/** Number rounded to n significant digits (no scientific notation). */
export function sig(value, lang, n = 3) {
  if (!Number.isFinite(value)) return "–";
  if (value === 0) return num(0, lang);
  const digits = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(value))));
  const rounded = Number(value.toPrecision(n));
  return num(rounded, lang, Math.min(20, digits));
}

const SUPERSCRIPT = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
const superscript = (n) => String(n).replace(/[-0-9]/g, (c) => SUPERSCRIPT[c]);

/** Scientific notation such as "5.97 × 10²⁴". */
export function scientific(value, lang, n = 3) {
  if (!Number.isFinite(value) || value === 0) return num(value, lang);
  let exp = Math.floor(Math.log10(Math.abs(value)));
  let mantissa = Number((value / 10 ** exp).toPrecision(n));
  if (Math.abs(mantissa) >= 10) {
    mantissa /= 10;
    exp += 1;
  }
  return `${num(mantissa, lang, n - 1, n - 1)} × 10${superscript(exp)}`;
}

export function massText(kg, lang) {
  return `${scientific(kg, lang, 3)} kg`;
}

const WORDS = {
  sv: { million: "miljoner", billion: "miljarder", au: "AE", days: ["dygn", "dygn"], years: ["år", "år"], h: "h", min: "min", s: "s" },
  en: { million: "million", billion: "billion", au: "au", days: ["day", "days"], years: ["year", "years"], h: "h", min: "min", s: "s" },
};
const words = (lang) => WORDS[lang] ?? WORDS.en;

/** Distance in km, with "million"/"billion" for large values. */
export function kmText(km, lang) {
  if (!Number.isFinite(km)) return "–";
  const w = words(lang);
  const abs = Math.abs(km);
  if (abs >= 1e9) return `${sig(km / 1e9, lang, 3)} ${w.billion} km`;
  if (abs >= 1e6) return `${sig(km / 1e6, lang, 4)} ${w.million} km`;
  if (abs >= 100) return `${num(Math.round(km), lang)} km`;
  return `${sig(km, lang, 3)} km`;
}

export function auText(au, lang, digits = 3) {
  return `${num(au, lang, digits, digits)} ${words(lang).au}`;
}

export const AU_SYMBOL = (lang) => words(lang).au;

/** Duration in seconds: "8 min 19 s", "3 h 12 min", "4 days 3 h", "16.9 years". */
export function durationText(seconds, lang) {
  if (!Number.isFinite(seconds) || seconds < 0) return "–";
  const w = words(lang);
  if (seconds < 59.5) return `${sig(seconds, lang, seconds < 10 ? 2 : 2)} ${w.s}`;
  const totalSeconds = Math.round(seconds);
  if (totalSeconds < 3600) {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return s ? `${m} ${w.min} ${s} ${w.s}` : `${m} ${w.min}`;
  }
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 24 * 60) {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return m ? `${h} ${w.h} ${m} ${w.min}` : `${h} ${w.h}`;
  }
  const days = seconds / 86_400;
  if (days < 365.25) {
    const totalHours = Math.round(seconds / 3600);
    const d = Math.floor(totalHours / 24);
    const h = totalHours % 24;
    const dayWord = d === 1 ? w.days[0] : w.days[1];
    return h && d < 30 ? `${d} ${dayWord} ${h} ${w.h}` : `${num(d, lang)} ${dayWord}`;
  }
  const years = days / 365.25;
  const yearWord = w.years[1];
  return years < 100 ? `${num(years, lang, 1, 1)} ${yearWord}` : `${num(Math.round(years), lang)} ${yearWord}`;
}

/** Period given in hours: "23.9 h" or "243.0 days". */
export function hoursText(hours, lang) {
  if (!Number.isFinite(hours)) return "–";
  const abs = Math.abs(hours);
  if (abs < 72) return `${num(abs, lang, abs < 10 ? 2 : 1, 1)} ${words(lang).h}`;
  return daysText(abs / 24, lang);
}

export function daysText(days, lang) {
  if (!Number.isFinite(days)) return "–";
  const w = words(lang);
  if (days >= 3650) return `${num(days / 365.25, lang, 1, 1)} ${w.years[1]}`;
  return `${num(days, lang, days < 10 ? 2 : 1, 1)} ${w.days[1]}`;
}

export function degreesText(deg, lang, digits = 2) {
  if (!Number.isFinite(deg)) return "–";
  return `${num(deg, lang, digits)}°`;
}

export function celsiusText(c, lang) {
  return `${num(c, lang)} °C`;
}

export function kelvinText(k, lang) {
  return `${num(k, lang)} K`;
}

export function gravityText(g, lang) {
  return `${sig(g, lang, g < 1 ? 2 : 3)} m/s²`;
}

export function kmhText(kmh, lang) {
  return `${num(kmh, lang)} km/h`;
}

export function kmsText(kms, lang) {
  return `${num(kms, lang, 2, 2)} km/s`;
}

const dateCache = new Map();
function dateFormatter(lang, options) {
  const key = `${lang}|${JSON.stringify(options)}`;
  if (!dateCache.has(key)) dateCache.set(key, new Intl.DateTimeFormat(localeOf(lang), { timeZone: "UTC", ...options }));
  return dateCache.get(key);
}

/** "13 December 2026" / "13 december 2026". */
export function dateText(ms, lang) {
  if (!Number.isFinite(ms)) return "–";
  return dateFormatter(lang, { day: "numeric", month: "long", year: "numeric" }).format(ms);
}

/** "13 Dec 2026, 12:00 UTC". */
export function dateTimeText(ms, lang) {
  if (!Number.isFinite(ms)) return "–";
  const date = dateFormatter(lang, { day: "numeric", month: "short", year: "numeric" }).format(ms);
  const time = dateFormatter(lang, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
  return `${date}, ${time} UTC`;
}

export function percentText(value, lang) {
  return `${num(value, lang)} %`;
}
