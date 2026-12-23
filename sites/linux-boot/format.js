// Numbers and times as text, in Swedish and English. Pure; never returns "NaN" or "Infinity".
const locale = (lang) => (lang === "sv" ? "sv-SE" : "en-GB");
/** Seconds with one decimal, or minutes and seconds: "9.4 s", "1 min 33 s". */
export function clock(ms, lang) {
  if (!Number.isFinite(ms)) return "–";
  const s = Math.max(0, ms) / 1000;
  if (s < 60) return `${new Intl.NumberFormat(locale(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.floor(s * 10) / 10)}\u00a0s`;
  return `${Math.floor(s / 60)}\u00a0min ${Math.floor(s % 60)}\u00a0s`;
}
/** Short times in the timeline: "0", "600 ms", "2.9 s". */
export function brief(ms, lang) {
  if (!Number.isFinite(ms)) return "–";
  const t = Math.max(0, Math.round(ms));
  return t < 1000 ? `${t}\u00a0ms` : `${new Intl.NumberFormat(locale(lang), { maximumFractionDigits: 2 }).format(t / 1000)}\u00a0s`;
}
/** Replaces {name} in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? String(values[key]) : all));
