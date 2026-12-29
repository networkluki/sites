// Numbers in the chosen language.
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
export const percent = (x, t, digits = 0) => new Intl.NumberFormat(t.locale, { style: "percent", maximumFractionDigits: digits }).format(x);
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]);
