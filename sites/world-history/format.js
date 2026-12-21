// Number and date formatting. Swedish: decimal comma and a thin space (U+2009) between thousands.
// English: decimal point and a comma between thousands. Pure.
const THIN = "\u2009";
const MONTHS = Object.freeze({
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  sv: ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"],
});

export function formatNumber(value, lang, decimals = 0) {
  if (!Number.isFinite(value)) return "–";
  const fixed = Number(value.toFixed(decimals));
  const [int, frac] = Math.abs(fixed).toString().split(".");
  const grouped = int.length > 3 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, lang === "sv" ? THIN : ",") : int;
  return (fixed < 0 ? "−" : "") + grouped + (frac ? (lang === "sv" ? "," : ".") + frac : "");
}

/** "1914-07-28" → "28 juli 1914" / "28 July 1914"; "1921-09" → "september 1921"; "1900" → "1900". */
export function formatDate(date, lang) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(date));
  if (!m) return "";
  const months = MONTHS[lang] ?? MONTHS.en;
  if (!m[2]) return m[1];
  const month = months[Number(m[2]) - 1];
  if (!month) return "";
  if (!m[3]) return `${month} ${m[1]}`;
  return `${Number(m[3])} ${month} ${m[1]}`;
}

/** "28 juli" / "28 July" without the year, for the "on this day" box. */
export function formatDayMonth(month, day, lang) {
  const months = MONTHS[lang] ?? MONTHS.en;
  return months[month - 1] ? `${day} ${months[month - 1]}` : "";
}
