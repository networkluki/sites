// Language-aware number and date formatting. Pure functions, no DOM.
// Swedish: non-breaking space between digit groups, decimal comma, a space before "%"
// and the long scale (miljon, miljard). English: comma groups, decimal point, no space
// before "%" and the short scale (million, billion).

export const NBSP = " ";
const SEPARATORS = {
  sv: { group: NBSP, decimal: "," },
  en: { group: ",", decimal: "." },
};
const sep = (lang) => SEPARATORS[lang] ?? SEPARATORS.en;

const MONTHS = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  sv: ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"],
};

/** Groups the digits of a non-negative integer string in threes. */
export function groupDigits(digits, group) {
  let out = "";
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += group;
    out += digits[i];
  }
  return out;
}

/**
 * Formats a finite number with up to `decimals` decimals (trailing zeros dropped unless
 * keepZeros) and the language's separators. Four-digit numbers are grouped too ("2 373").
 */
export function num(value, lang, { decimals = 0, keepZeros = false } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const { group, decimal } = sep(lang);
  const negative = value < 0;
  const fixed = Math.abs(value).toFixed(decimals);
  const [int, rawFrac = ""] = fixed.split(".");
  const frac = keepZeros ? rawFrac : rawFrac.replace(/0+$/, "");
  const text = groupDigits(int, group) + (frac ? decimal + frac : "");
  return (negative && /[1-9]/.test(text) ? "−" : "") + text;
}

/** "69 %" in Swedish, "69%" in English. */
export function percent(value, lang, decimals = 0, keepZeros = false) {
  const text = num(value, lang, { decimals, keepZeros });
  return lang === "sv" ? `${text}${NBSP}%` : `${text}%`;
}

const SCALE = {
  en: [
    [1e9, "billion", "billion"],
    [1e6, "million", "million"],
  ],
  sv: [
    [1e9, "miljard", "miljarder"],
    [1e6, "miljon", "miljoner"],
  ],
};

/**
 * Large numbers as words: 3.6e9 → "3.6 billion" / "3,6 miljarder", 117e6 → "117 million" /
 * "117 miljoner". Below a million the number is written out with groups. `digits` is the
 * number of decimals kept in the mantissa.
 */
export function large(value, lang, digits = 1) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const table = SCALE[lang] ?? SCALE.en;
  for (const [size, one, many] of table) {
    if (Math.abs(value) >= size) {
      const mantissa = Number((value / size).toFixed(digits));
      if (mantissa >= 1000 && size === 1e6) continue;
      const word = mantissa === 1 ? one : many;
      return `${num(mantissa, lang, { decimals: digits })}${NBSP}${word}`;
    }
  }
  return num(value, lang);
}

/** Always in millions, for series that should compare: 0.3e6 → "0.3 million" / "0,3 miljoner". */
export function millions(value, lang, decimals = 1, keepZeros = false) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const m = Number((value / 1e6).toFixed(decimals));
  const word = lang === "sv" ? (m === 1 ? "miljon" : "miljoner") : "million";
  return `${num(m, lang, { decimals, keepZeros })}${NBSP}${word}`;
}

/** Validates an ISO date "YYYY-MM-DD" (a real calendar date). */
export function isIsoDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** "16 December 2026" / "16 december 2026". Returns "–" for anything that is not a date. */
export function dateText(iso, lang) {
  if (!isIsoDate(iso)) return "–";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${(MONTHS[lang] ?? MONTHS.en)[m - 1]} ${y}`;
}

/** Area in hectares: "27.9 million ha" for millions, "13,800 ha" below. */
export function hectares(value, lang, digits = 1) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const text = Math.abs(value) >= 1e6 ? large(value, lang, digits) : num(value, lang);
  return `${text}${NBSP}ha`;
}
