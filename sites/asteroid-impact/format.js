// Number and unit formatting for Swedish (sv-SE: space between thousands, decimal comma) and
// English (en-GB). Pure. Every function returns "–" for numbers that are not finite, so the page
// never shows NaN or Infinity.

export const LOCALES = Object.freeze({ sv: "sv-SE", en: "en-GB" });
const cache = new Map();
const DASH = "–";
const ok = (x) => typeof x === "number" && Number.isFinite(x);

function nf(lang, options) {
  const key = `${lang}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALES[lang] ?? LOCALES.en, options);
    cache.set(key, f);
  }
  return f;
}

/** Fixed number of decimals. */
export function fmt(value, lang, decimals = 0) {
  if (!ok(value)) return DASH;
  return nf(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value).replace(/-/g, "−");
}

/** Rounded to `digits` significant digits (large numbers end in zeros: 3617 → "3,600"). */
export function sig(value, lang, digits = 3) {
  if (!ok(value)) return DASH;
  const abs = Math.abs(value);
  if (abs >= 10 ** digits) {
    const p = 10 ** (Math.floor(Math.log10(abs)) - digits + 1);
    return fmt(Math.round(value / p) * p, lang, 0);
  }
  return nf(lang, { maximumSignificantDigits: digits }).format(value).replace(/-/g, "−");
}

const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };

/** Scientific notation with a superscript exponent, e.g. "1.5 × 10²¹" (sv: "1,5 × 10²¹"). */
export function sci(value, lang, digits = 2) {
  if (!ok(value)) return DASH;
  if (value === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(value)));
  let mant = value / 10 ** exp;
  let e = exp;
  if (Number(mant.toPrecision(digits)) >= 10) {
    mant /= 10;
    e += 1;
  }
  if (e >= -2 && e <= 5) return sig(value, lang, Math.max(digits, e + 1));
  const sup = String(e).split("").map((ch) => SUP[ch]).join("");
  return `${sig(Number(mant.toPrecision(digits)), lang, digits)} × 10${sup}`;
}

/** A length in m as mm, cm, m or km. */
export function length(m, lang) {
  if (!ok(m)) return DASH;
  const a = Math.abs(m);
  if (a === 0) return `0 m`;
  if (a < 0.01) return `${sig(m * 1000, lang, 2)} mm`;
  if (a < 1) return `${sig(m * 100, lang, 2)} cm`;
  if (a < 1000) return `${sig(m, lang, 3)} m`;
  return `${sig(m / 1000, lang, 3)} km`;
}

/** A distance in m, always in km when 1 km or more (for distances between places). */
export function km(m, lang) {
  if (!ok(m)) return DASH;
  if (Math.abs(m) < 1000) return `${sig(m, lang, 2)} m`;
  return `${fmt(m / 1000, lang, m < 10000 ? 1 : 0)} km`;
}

/** An area in m², as m² below 0.01 km² and km² above (large areas end in zeros). */
export function area(m2, lang) {
  if (!ok(m2)) return DASH;
  if (Math.abs(m2) < 1e4) return `${sig(m2, lang, 2)} m²`;
  return `${sig(m2 / 1e6, lang, 3)} km²`;
}

/** Pressure in Pa as Pa, kPa or MPa. */
export function pressure(pa, lang) {
  if (!ok(pa)) return DASH;
  if (pa < 1000) return `${sig(pa, lang, 2)} Pa`;
  if (pa < 1e6) return `${sig(pa / 1000, lang, 3)} kPa`;
  return `${sig(pa / 1e6, lang, 3)} MPa`;
}

/** Speed in m/s, as m/s below 1 km/s and km/s above. */
export function speed(ms, lang) {
  if (!ok(ms)) return DASH;
  if (ms < 1000) return `${sig(ms, lang, 3)} m/s`;
  return `${sig(ms / 1000, lang, 3)} km/s`;
}

/** Thermal exposure in J/m², as MJ/m² or kJ/m². */
export function exposure(jm2, lang) {
  if (!ok(jm2)) return DASH;
  if (jm2 >= 1e6) return `${sig(jm2 / 1e6, lang, 3)} MJ/m²`;
  if (jm2 >= 1000) return `${sig(jm2 / 1000, lang, 3)} kJ/m²`;
  return `${sig(jm2, lang, 2)} J/m²`;
}

/** Splits a large count into [number, scale] where scale is 0, 1 (million), 2 (billion). */
export function bigParts(value) {
  if (!ok(value)) return [NaN, 0];
  if (Math.abs(value) >= 1e9) return [value / 1e9, 2];
  if (Math.abs(value) >= 1e6) return [value / 1e6, 1];
  return [value, 0];
}

/**
 * A duration in seconds, given the language's unit words:
 * units = { ms, s, min, h, day(n), year(n) }.
 */
export function duration(seconds, lang, units) {
  if (!ok(seconds)) return DASH;
  const s = Math.max(0, seconds);
  if (s === 0) return `0 ${units.s}`;
  if (s < 1) return `${sig(s * 1000, lang, 2)} ${units.ms}`;
  if (s < 60) return `${sig(s, lang, 2)} ${units.s}`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const rest = Math.round(s - m * 60);
    if (m >= 10 || rest === 0) return `${fmt(Math.round(s / 60), lang)} ${units.min}`;
    return `${fmt(m, lang)} ${units.min} ${fmt(rest, lang)} ${units.s}`;
  }
  if (s < 86400) return `${sig(s / 3600, lang, 2)} ${units.h}`;
  const days = s / 86400;
  if (days < 365) return `${sig(days, lang, 2)} ${units.day(days)}`;
  return `${sig(days / 365.25, lang, 2)} ${units.year(days / 365.25)}`;
}

/** Latitude/longitude as "59.35° N, 18.10° E" with the language's hemisphere letters. */
export function latLon(lat, lon, lang, letters) {
  if (!ok(lat) || !ok(lon)) return DASH;
  const la = `${fmt(Math.abs(lat), lang, 2)}° ${lat >= 0 ? letters.N : letters.S}`;
  const lo = `${fmt(Math.abs(lon), lang, 2)}° ${lon >= 0 ? letters.E : letters.W}`;
  return `${la}, ${lo}`;
}
