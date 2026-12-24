// Text with values filled in, and text from outside made visible. Pure.
/** Replaces {key} with the value; a key that is missing stays as it is. */
export const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? String(values[key]) : whole));

/** Seconds the way nft writes a time: 5400 is 1h30m. */
export function duration(seconds) {
  let left = Math.round(seconds * 1000);
  const parts = [["d", 86400000], ["h", 3600000], ["m", 60000], ["s", 1000], ["ms", 1]].map(([unit, size]) => {
    const n = Math.floor(left / size);
    left -= n * size;
    return n ? `${n}${unit}` : "";
  });
  return parts.join("") || "0s";
}

// Control characters, zero-width characters and direction marks: they can make text look like something else.
export const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/;
const HIDDEN_ALL = new RegExp(HIDDEN.source, "g");
/** Text from the reader's file, for showing in a sentence: invisible characters are named, long text is cut. */
export function visible(value, max = 80) {
  const text = String(value ?? "");
  const cut = text.length > max ? `${text.slice(0, max)}…` : text;
  return cut.replace(/[\n\t]/g, " ").replace(HIDDEN_ALL, (c) => `<U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}>`);
}
/** The numbers of the lines with invisible characters (a byte order mark at the very start does not count). */
export function hiddenLines(source, max = 50) {
  const out = [];
  for (const [i, line] of source.split("\n").entries()) {
    if (HIDDEN.test(i === 0 ? line.replace(/^\ufeff/, "").replace(/\r$/, "") : line.replace(/\r$/, ""))) out.push(i + 1);
    if (out.length >= max) break;
  }
  return out;
}
