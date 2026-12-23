// Text with values filled in, numbers and clock times. Pure; never returns "NaN" or "Infinity".
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? String(values[key]) : whole));
export const percent = (share, lang) => (Number.isFinite(share) ? `${Math.floor(share * 100 + 1e-9)}${lang === "sv" ? "\u00a0" : ""}%` : "–");
/** Seconds after the start as a clock: the simulated night begins at 03:14:00. */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0)) + 3 * 3600 + 14 * 60;
  const two = (n) => String(n).padStart(2, "0");
  return `${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
