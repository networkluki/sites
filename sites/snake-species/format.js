// Number and date formatting. Swedish: decimal comma, narrow no-break space (U+202F) between thousands and a
// space before units. English: decimal point, comma between thousands. Pure.
const THIN = "\u202f";
const MONTHS = Object.freeze({
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  sv: ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"],
});

/** A number with at most `decimals` decimals (trailing zeros dropped). */
export function formatNumber(value, lang, decimals = 2) {
  if (!Number.isFinite(value)) return "–";
  const fixed = Number(value.toFixed(decimals));
  const [int, frac] = Math.abs(fixed).toString().split(".");
  const grouped = int.length > 3 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, lang === "sv" ? THIN : ",") : int;
  const sign = fixed < 0 ? "−" : "";
  return sign + grouped + (frac ? (lang === "sv" ? "," : ".") + frac : "");
}

/** "2022-07-12" → "12 July 2022" / "6 oktober 1995"; "1999-11" → "November 1999"; "1992" → "1992". */
export function formatDate(date, lang) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(date));
  if (!m) return "";
  const months = MONTHS[lang] ?? MONTHS.en;
  if (!m[2]) return m[1];
  const month = months[Number(m[2]) - 1];
  if (!m[3]) return `${month} ${m[1]}`;
  return `${Number(m[3])} ${month} ${m[1]}`;
}
