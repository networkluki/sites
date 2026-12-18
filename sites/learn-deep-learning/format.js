// Number formatting for both languages. Nothing here ever returns "NaN" or "Infinity": a value
// that is not a finite number is shown as a dash.

export const MISSING = "–";
const MINUS = "−"; // U+2212, the typographic minus sign

/** Fixed decimals with the language's decimal separator; a comma in Swedish. */
export function formatNumber(value, digits = 3, lang = "en") {
  if (typeof value !== "number" || !Number.isFinite(value)) return MISSING;
  let text = value.toFixed(digits);
  if (Number(text) === 0) text = (0).toFixed(digits); // no "-0.000"
  if (lang === "sv") text = text.replace(".", ",");
  return text.replace("-", MINUS);
}

/** Like formatNumber, but very small or very large values are written as a power of ten. */
export function formatSci(value, lang = "en") {
  if (typeof value !== "number" || !Number.isFinite(value)) return MISSING;
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 0.001 && abs < 10_000) return formatNumber(value, abs < 1 ? 4 : 2, lang);
  let exponent = Math.floor(Math.log10(abs));
  let mantissa = value / 10 ** exponent;
  if (Math.abs(mantissa).toFixed(1) === "10.0") {
    mantissa /= 10;
    exponent += 1;
  }
  return `${formatNumber(mantissa, 1, lang)} × 10^${String(exponent).replace("-", MINUS)}`;
}

export function formatPercent(fraction, lang = "en") {
  if (typeof fraction !== "number" || !Number.isFinite(fraction)) return MISSING;
  return `${formatNumber(100 * fraction, 0, lang)}${lang === "sv" ? " %" : "%"}`;
}

/** Reads a number typed by the visitor ("0,5" and "0.5" both work). Returns null when invalid. */
export function parseNumber(text, min, max) {
  if (typeof text !== "string") return null;
  const cleaned = text.trim().replace(",", ".").replace(MINUS, "-");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned) || cleaned.length > 12) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}
