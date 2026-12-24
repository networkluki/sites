// Text with values filled in, and numbers. Pure; never returns "NaN" or "Infinity".
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? String(values[key]) : whole));
/** A number with the language's own decimal sign. */
export const number = (value, lang, digits = 0) => (Number.isFinite(value) ? value.toLocaleString(lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: 0, maximumFractionDigits: digits }) : "–");
