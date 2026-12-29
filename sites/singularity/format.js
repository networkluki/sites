// Numbers and units in the chosen language.
const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };

export function number(x, t, digits = 3) {
  if (!Number.isFinite(x)) return "∞";
  if (x === 0) return "0";
  const size = Math.abs(x);
  if (size >= 1e6 || size < 1e-3) {
    let e = Math.floor(Math.log10(size));
    let m = Number((x / 10 ** e).toPrecision(Math.min(digits, 2)));
    if (Math.abs(m) >= 10) [m, e] = [m / 10, e + 1];
    return `${m.toLocaleString(t.locale)} · 10${[...String(e)].map((c) => SUP[c]).join("")}`;
  }
  return Number(x.toPrecision(digits)).toLocaleString(t.locale, { maximumFractionDigits: 6 });
}
const pick = (x, steps) => steps.find(([from]) => x >= from) ?? steps.at(-1);
export function length(m, t) {
  const u = t.units;
  const [, size, unit] = pick(m, [[1e12, 1e12, u.bkm], [1e9, 1e9, u.mkm], [1e3, 1e3, "km"], [1, 1, "m"], [1e-3, 1e-3, "mm"], [0, 1, "m"]]);
  return `${number(m / size, t)} ${unit}`;
}
export function time(s, t) {
  if (s === 0) return "0 s";
  const u = t.units;
  const [, size, unit] = pick(s, [[172800, 86400, u.days], [7200, 3600, u.hours], [120, 60, "min"], [1, 1, "s"], [1e-3, 1e-3, "ms"], [1e-6, 1e-6, "µs"], [0, 1, "s"]]);
  return `${number(s / size, t)} ${unit}`;
}
export const percent = (x, t, digits = 0) => new Intl.NumberFormat(t.locale, { style: "percent", maximumFractionDigits: digits }).format(x);
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]);
