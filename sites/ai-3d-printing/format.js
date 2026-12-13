// Number and unit formatting for Swedish and English. Swedish uses a comma decimal sign and
// a (non-breaking) space before units and the percent sign.

const LOCALES = { sv: "sv-SE", en: "en-GB" };
const NBSP = " ";

export function num(value, lang, digits = 0) {
  if (!Number.isFinite(value)) return "–";
  return new Intl.NumberFormat(LOCALES[lang] ?? LOCALES.en, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function percent(value, lang, digits = 0) {
  const text = num(value, lang, digits);
  return lang === "sv" ? `${text}${NBSP}%` : `${text}%`;
}

export function unit(value, unitText, lang, digits = 0) {
  return `${num(value, lang, digits)}${NBSP}${unitText}`;
}

/** 3725 s → "1 h 2 min" / "1 h 2 min"; 75 s → "1 min 15 s"; 42 s → "42 s". */
export function duration(seconds, lang) {
  if (!Number.isFinite(seconds) || seconds < 0) return "–";
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}${NBSP}h ${m}${NBSP}min`;
  if (m > 0) return `${m}${NBSP}min ${sec}${NBSP}s`;
  return `${sec}${NBSP}s`;
}

/** Grams with sensible precision. */
export function grams(value, lang) {
  return unit(value, "g", lang, value < 10 ? 1 : 0);
}

/** Millimetres of filament as metres. */
export function metres(mm, lang) {
  return unit(mm / 1000, "m", lang, 2);
}
