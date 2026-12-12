// Locale-aware number and unit formatting. Pure functions (Intl only), unit-tested in Node.

export const LOCALES = Object.freeze({ sv: "sv-SE", en: "en-GB" });

const formatters = new Map();

function formatter(lang, minDigits, maxDigits) {
  const key = `${lang}:${minDigits}:${maxDigits}`;
  if (!formatters.has(key)) {
    formatters.set(
      key,
      new Intl.NumberFormat(LOCALES[lang] ?? LOCALES.en, {
        minimumFractionDigits: minDigits,
        maximumFractionDigits: maxDigits,
      }),
    );
  }
  return formatters.get(key);
}

/** Fixed number of decimals. */
export function num(value, lang, digits = 0) {
  if (!Number.isFinite(value)) return "–";
  return formatter(lang, digits, digits).format(value);
}

/** About `sig` significant digits, but never more than 3 decimals and no trailing noise. */
export function sig(value, lang, digits = 3) {
  if (!Number.isFinite(value)) return "–";
  if (value === 0) return num(0, lang);
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const decimals = Math.min(3, Math.max(0, digits - 1 - magnitude));
  // Large numbers are rounded to `digits` significant digits as well: 6,784 -> 6,780.
  const step = magnitude >= digits ? 10 ** (magnitude - digits + 1) : 0;
  const rounded = step ? Math.round(value / step) * step : Number(value.toFixed(decimals));
  return formatter(lang, 0, decimals).format(rounded);
}

const UNITS = {
  sv: { litresPerSecond: "l/s", tonnes: "ton", hours: "h", minutes: "min", seconds: "s", ms: "ms", under: "under" },
  en: { litresPerSecond: "L/s", tonnes: "t", hours: "h", minutes: "min", seconds: "s", ms: "ms", under: "under" },
};

const unit = (lang) => UNITS[lang] ?? UNITS.en;

/** "3.82 MN" with a tonnes-force equivalent: "≈ 389 t". */
export function forceText(newtons, lang) {
  const tonnes = newtons / (1000 * 9.80665);
  const main = newtons >= 1e6 ? `${sig(newtons / 1e6, lang)} MN` : `${sig(newtons / 1e3, lang)} kN`;
  return `${main} (≈ ${sig(tonnes, lang)} ${unit(lang).tonnes})`;
}

export function pressureText(pa, lang) {
  const bar = pa / 1e5;
  return `${sig(bar, lang)} bar · ${sig(pa / 1e6, lang)} MPa · ${num(pa / 6894.757, lang)} psi`;
}

export function speedText(ms, lang) {
  return `${sig(ms, lang)} m/s (≈ ${num(ms * 3.6, lang)} km/h)`;
}

export function flowText(m3s, lang) {
  const litres = m3s * 1000;
  return `${sig(litres, lang)} ${unit(lang).litresPerSecond}`;
}

export function temperatureText(kelvin, lang) {
  return `${num(kelvin, lang)} K (${num(kelvin - 273.15, lang)} °C)`;
}

/** Durations from milliseconds to hours, e.g. "20 ms", "45 s", "5 min 31 s", "2 h 4 min". */
export function durationText(seconds, lang) {
  const u = unit(lang);
  if (seconds === Infinity) return "∞";
  if (!Number.isFinite(seconds) || seconds < 0) return "–";
  if (seconds < 1) return `${sig(seconds * 1000, lang, 2)} ${u.ms}`;
  if (seconds < 60) return `${num(Math.round(seconds), lang)} ${u.seconds}`;
  const total = Math.round(seconds);
  if (total < 3600) {
    const m = Math.floor(total / 60);
    const s = total % 60;
    return s ? `${m} ${u.minutes} ${s} ${u.seconds}` : `${m} ${u.minutes}`;
  }
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${num(h, lang)} ${u.hours} ${m} ${u.minutes}` : `${num(h, lang)} ${u.hours}`;
}

export function metres(value, lang) {
  return `${num(value, lang)} m`;
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH = /^(\d{4})-(\d{2})$/;

/** Parse "YYYY-MM-DD" or "YYYY-MM" strictly; returns null for anything else or impossible dates. */
export function parseIsoDate(iso) {
  const day = DAY.exec(iso);
  const month = MONTH.exec(iso);
  const match = day ?? month;
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), day ? Number(match[3]) : 1];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return { date, precision: day ? "day" : "month" };
}

/** "18 June 2023", "September 2024" or a range within one month: "19–22 June 2023". */
export function dateText(iso, lang, endIso) {
  const start = parseIsoDate(iso);
  if (!start) return "–";
  const locale = LOCALES[lang] ?? LOCALES.en;
  if (start.precision === "month") {
    return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(start.date);
  }
  const full = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const end = endIso ? parseIsoDate(endIso) : null;
  if (end && end.precision === "day" && end.date > start.date) {
    const sameMonth = end.date.getUTCFullYear() === start.date.getUTCFullYear() && end.date.getUTCMonth() === start.date.getUTCMonth();
    if (sameMonth) return `${start.date.getUTCDate()}–${full.format(end.date)}`;
    return `${full.format(start.date)} – ${full.format(end.date)}`;
  }
  return full.format(start.date);
}
