// Numbers and quantities as text in the page's two languages. Pure functions.
//
// Swedish: decimal comma, a narrow no-break space between groups of three digits, "·" in powers
// of ten and a space before "%". English: decimal point, comma between groups, "×", no space
// before "%". Both: a real minus sign and a no-break space between a number and its unit.
// A value that is not a finite number is shown as "–", never as "NaN".

export const NNBSP = "\u202f";
export const NBSP = "\u00a0";
export const MINUS = "\u2212";
export const DASH = "–";

const SUPERSCRIPTS = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };

// The words for units and large numbers. Every key exists in both languages (unit test).
export const WORDS = Object.freeze({
  en: Object.freeze({
    seconds: "s",
    minutes: (n) => (n === 1 ? "minute" : "minutes"),
    hours: (n) => (n === 1 ? "hour" : "hours"),
    days: (n) => (n === 1 ? "day" : "days"),
    years: (n) => (n === 1 ? "year" : "years"),
    million: () => "million",
    billion: () => "billion",
    lightYears: (n) => (n === 1 ? "light-year" : "light-years"),
    metres: "m",
    kilometres: "km",
    kelvin: "K",
    about: (text) => `about ${text}`,
  }),
  sv: Object.freeze({
    seconds: "s",
    minutes: (n) => (n === 1 ? "minut" : "minuter"),
    hours: (n) => (n === 1 ? "timme" : "timmar"),
    days: () => "dygn",
    years: () => "år",
    million: (n) => (n === 1 ? "miljon" : "miljoner"),
    billion: (n) => (n === 1 ? "miljard" : "miljarder"),
    lightYears: () => "ljusår",
    metres: "m",
    kilometres: "km",
    kelvin: "K",
    about: (text) => `omkring ${text}`,
  }),
});

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
const words = (lang) => WORDS[lang] ?? WORDS.en;

/** Digits in groups of three: "13 800" in Swedish, "13,800" in English. */
export function groupDigits(digits, lang) {
  return String(digits).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "sv" ? NNBSP : ",");
}

/** A number with a fixed number of decimals. */
export function formatNumber(value, lang, decimals = 0) {
  if (!isNumber(value)) return DASH;
  const fixed = Math.abs(value).toFixed(Math.min(12, Math.max(0, decimals)));
  const negative = value < 0 && Number(fixed) !== 0;
  const [whole, fraction] = fixed.split(".");
  const text = groupDigits(whole, lang) + (fraction ? (lang === "sv" ? "," : ".") + fraction : "");
  return (negative ? MINUS : "") + text;
}

/** value rounded to `digits` significant figures (as a number). */
export function roundSig(value, digits = 2) {
  if (!isNumber(value) || value === 0) return value;
  const power = Math.floor(Math.log10(Math.abs(value)));
  const factor = 10 ** (digits - 1 - power);
  // Dividing by the inverse keeps 1e-7-like factors from adding binary noise.
  return factor >= 1 ? Math.round(value * factor) / factor : Math.round(value / (1 / factor)) * (1 / factor);
}

/** A number with `digits` significant figures: 2934.7 → "2,900", 0.2529 → "0.25", 13.786 → "14". */
export function formatSig(value, lang, digits = 2) {
  if (!isNumber(value)) return DASH;
  if (value === 0) return "0";
  const rounded = roundSig(value, digits);
  const power = Math.floor(Math.log10(Math.abs(rounded)));
  return formatNumber(rounded, lang, Math.max(0, digits - 1 - power));
}

/** An integer as superscript digits: -12 → "⁻¹²". */
export function superscript(integer) {
  return [...String(Math.trunc(integer))].map((ch) => SUPERSCRIPTS[ch]).join("");
}

/** A power of ten: "10⁻¹²". */
export function formatPower(exponent) {
  if (!isNumber(exponent)) return DASH;
  return `10${superscript(Math.round(exponent))}`;
}

/** The power of ten nearest to a positive value: 2.0e12 → 12, 5e12 → 13. */
export function orderOf(value) {
  if (!isNumber(value) || value <= 0) throw new RangeError("orderOf needs a positive number");
  return Math.round(Math.log10(value));
}

/** Scientific notation with `digits` significant figures: "4.6 × 10⁻¹²" ("4,6 · 10⁻¹²" in Swedish). */
export function formatSci(value, lang, digits = 2) {
  if (!isNumber(value)) return DASH;
  if (value === 0) return "0";
  let power = Math.floor(Math.log10(Math.abs(value)));
  let mantissa = roundSig(value / 10 ** power, digits);
  if (Math.abs(mantissa) >= 10) {
    mantissa /= 10;
    power += 1;
  }
  return `${formatNumber(mantissa, lang, digits - 1)}${NBSP}${lang === "sv" ? "·" : "×"}${NBSP}${formatPower(power)}`;
}

/** A number and its unit, kept on one line. */
export const withUnit = (text, unit) => `${text}${NBSP}${unit}`;

/** A share given in percent: 4.9 → "4.9%" / "4,9 %". */
export function formatPercent(value, lang, decimals = 1) {
  if (!isNumber(value)) return DASH;
  return formatNumber(value, lang, decimals) + (lang === "sv" ? `${NBSP}%` : "%");
}

/** "about …" in the page's language. */
export const about = (text, lang) => words(lang).about(text);

// A value with a word for thousand, million or billion and a unit: (4.6e9, "years") → "4.6 billion years".
function large(value, lang, digits, unitOf) {
  const w = words(lang);
  const steps = [[1e9, w.billion], [1e6, w.million]];
  for (const [size, name] of steps) {
    if (roundSig(value, digits) >= size) {
      const text = formatSig(roundSig(value / size, digits), lang, digits);
      // "1 miljon", but "1,0 miljoner": the singular only follows a bare 1.
      return `${text}${NBSP}${name(text === "1" ? 1 : 2)}${NBSP}${unitOf(2)}`;
    }
  }
  const n = roundSig(value, digits);
  return withUnit(formatSig(n, lang, digits), unitOf(n));
}

/**
 * A time given in seconds, in the unit a reader expects: "4.6 × 10⁻¹² s", "3.0 minutes",
 * "380,000 years", "13.8 billion years". digits: significant figures (billions get one more).
 */
export function formatDuration(seconds, lang, digits = 2) {
  if (!isNumber(seconds) || seconds < 0) return DASH;
  const w = words(lang);
  const year = 31_557_600;
  if (seconds === 0) return withUnit("0", w.seconds);
  if (seconds < 0.01) return withUnit(formatSci(seconds, lang, digits), w.seconds);
  if (seconds < 120) return withUnit(formatSig(seconds, lang, digits), w.seconds);
  const unit = (size, name) => {
    const n = roundSig(seconds / size, digits);
    return withUnit(formatSig(n, lang, digits), name(n));
  };
  if (seconds < 7200) return unit(60, w.minutes);
  if (seconds < 172_800) return unit(3600, w.hours);
  if (seconds < 2 * year) return unit(86_400, w.days);
  const years = seconds / year;
  return large(years, lang, years >= 1e9 ? digits + 1 : digits, w.years);
}

/** A temperature in kelvin. order: only the power of ten ("10¹² K"). Otherwise `digits` significant figures. */
export function formatTemperature(kelvin, lang, { order = false, digits = 2 } = {}) {
  if (!isNumber(kelvin) || kelvin <= 0) return DASH;
  const unit = words(lang).kelvin;
  if (order) return withUnit(formatPower(orderOf(kelvin)), unit);
  if (roundSig(kelvin, digits) >= 1e6) return withUnit(formatSci(kelvin, lang, digits), unit);
  return withUnit(formatSig(kelvin, lang, digits), unit);
}

// [smallest value shown in the unit, size of the unit in eV, name]: 0.25 eV rather than 250 meV.
const ENERGY_UNITS = [[1e12, 1e12, "TeV"], [1e9, 1e9, "GeV"], [1e6, 1e6, "MeV"], [1e3, 1e3, "keV"], [0.1, 1, "eV"], [0, 1e-3, "meV"]];

/** An energy given in electronvolts with an SI prefix: "0.25 eV", "100 MeV"; above 1000 TeV as a power of ten of GeV. */
export function formatEnergy(ev, lang, { order = false, digits = 2 } = {}) {
  if (!isNumber(ev) || ev <= 0) return DASH;
  const value = order ? 10 ** orderOf(ev) : roundSig(ev, digits);
  if (value >= 1e15) return withUnit(order ? formatPower(orderOf(ev) - 9) : formatSci(value / 1e9, lang, digits), "GeV");
  const [, size, name] = ENERGY_UNITS.find(([from]) => value >= from);
  return withUnit(order ? formatNumber(Math.round(value / size), lang) : formatSig(value / size, lang, digits), name);
}

const LIGHT_YEAR_M = 9_460_730_472_580_800;

/**
 * A length given in metres: metres and kilometres up to a tenth of a light-year, then light-years.
 * order: rounded to a power of ten ("10 m", "100 million km", "10 light-years").
 */
export function formatLength(metres, lang, { order = false, digits = 2 } = {}) {
  if (!isNumber(metres) || metres <= 0) return DASH;
  const w = words(lang);
  const round = (v) => (order ? 10 ** orderOf(v) : roundSig(v, digits));
  const d = order ? 1 : digits;
  if (metres >= LIGHT_YEAR_M / 10) {
    const ly = round(metres / LIGHT_YEAR_M);
    if (ly < 1) return withUnit(formatSig(ly, lang, d), w.lightYears(2));
    if (ly >= 1e6) return large(ly, lang, d, w.lightYears);
    return withUnit(formatSig(ly, lang, d), w.lightYears(ly));
  }
  const m = round(metres);
  if (m < 1) return withUnit(order ? formatPower(orderOf(metres)) : formatSig(m, lang, d), w.metres);
  if (m < 1000) return withUnit(formatSig(m, lang, d), w.metres);
  return large(m / 1000, lang, d, () => w.kilometres);
}

/** The scale factor as a share of today's size: "1/1,100" when small, a percentage otherwise, a power of ten in order mode. */
export function formatScale(scale, lang, { order = false, digits = 2 } = {}) {
  if (!isNumber(scale) || scale <= 0) return DASH;
  if (order) return formatPower(orderOf(scale));
  if (scale >= 0.995) return formatPercent(100, lang, 0);
  if (scale >= 0.01) return formatPercent(roundSig(scale * 100, digits), lang, scale * 100 < 9.95 ? 1 : 0);
  return `1/${formatSig(1 / scale, lang, digits)}`;
}

// [smallest value shown in the unit, size of the unit in metres, name]. Infrared is given in µm from 0.75 µm.
const WAVELENGTH_UNITS = [[1, 1, "m"], [0.01, 0.01, "cm"], [1e-3, 1e-3, "mm"], [7.5e-7, 1e-6, "µm"], [0, 1e-9, "nm"]];

/** A wavelength given in metres: "1.06 mm", "0.966 µm", "122 nm". */
export function formatWavelength(metres, lang, digits = 3) {
  if (!isNumber(metres) || metres <= 0) return DASH;
  const value = roundSig(metres, digits);
  const [, size, name] = WAVELENGTH_UNITS.find(([from]) => value >= from);
  return withUnit(formatSig(value / size, lang, digits), name);
}

const FREQUENCY_UNITS = [[1e15, "PHz"], [1e12, "THz"], [1e9, "GHz"], [1e6, "MHz"], [1e3, "kHz"], [0, "Hz"]];

/** A frequency given in hertz: "160 GHz". */
export function formatFrequency(hertz, lang, digits = 3) {
  if (!isNumber(hertz) || hertz <= 0) return DASH;
  const value = roundSig(hertz, digits);
  const [size, name] = FREQUENCY_UNITS.find(([from]) => value >= from);
  return withUnit(formatSig(value / (size || 1), lang, digits), name);
}
