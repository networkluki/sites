// Numbers and small texts in the reader's language.
const LOCALE = { sv: "sv-SE", en: "en-GB" };
export const NB = "\u00a0";
export const fixed = (value, lang, digits = 0) => value.toLocaleString(LOCALE[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** Up to `digits` meaningful figures, never in the form 1e6. */
export const sig = (value, lang, digits = 2) => (value === 0 ? "0" : value.toLocaleString(LOCALE[lang], { maximumSignificantDigits: digits }));
export const plain = (value, lang) => value.toLocaleString(LOCALE[lang], { maximumFractionDigits: 2 });
/** Fills {name} places in a text. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => (Object.hasOwn(values, key) ? String(values[key]) : `{${key}}`));

/** A length in metres as text: centimetres under one metre, then two decimals, then one. */
export function metres(value, lang) {
  if (value < 1) return `${fixed(value * 100, lang)}${NB}cm`;
  return `${value < 2.995 ? fixed(value, lang, 2) : value.toLocaleString(LOCALE[lang], { maximumFractionDigits: 1 })}${NB}m`;
}
const joined = (low, high, unit) => (low === high ? `${low}${NB}${unit}` : `${low}–${high}${NB}${unit}`);
/** A range of lengths, as printed in the data. */
export function lengthRange([low, high], lang) {
  if (high < 1) return joined(plain(low * 100, lang), plain(high * 100, lang), "cm");
  return joined(plain(low, lang), plain(high, lang), "m");
}
/** A range of masses; one side can be missing. t: { from, to, unknown } */
export function massRange(mass, lang, t) {
  if (!mass) return t.massUnknown;
  const [low, high] = mass;
  const one = (v) => (v >= 1000 ? `${plain(v / 1000, lang)}${NB}${lang === "sv" ? "ton" : "tonnes"}` : v < 1 ? `${plain(v * 1000, lang)}${NB}g` : `${plain(v, lang)}${NB}kg`);
  if (low === null) return fill(t.upTo, { v: one(high) });
  if (high === null) return fill(t.fromAbout, { v: one(low) });
  if (low === high) return fill(t.about, { v: one(low) });
  const same = (low >= 1000) === (high >= 1000) && (low < 1) === (high < 1);
  return same ? `${one(low).split(NB)[0]}–${one(high)}` : `${one(low)}–${one(high)}`;
}
/** A range of ages [oldest, youngest]. */
export const ageRange = ([oldest, youngest], lang) => (oldest === youngest ? plain(oldest, lang) : `${plain(oldest, lang)}–${plain(youngest, lang)}`);
