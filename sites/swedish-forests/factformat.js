// Formats facts from facts.js for display in either language. Pure; unit words come from
// the language files.
import { NBSP, large, millions, num, percent } from "./format.js";
import { UI } from "./i18n.js";

const PERCENT_UNITS = new Set(["pctLand", "pctVolume", "pctProductive", "pctForest", "pctGoods", "pctYoungPine"]);
const isRange = (v) => typeof v === "object" && v !== null && "min" in v && "max" in v;
const decimalsOf = (x) => (Number.isInteger(x) ? 0 : String(x).split(".")[1]?.length ?? 0);

/** The number for a unit, without unit words. */
export function numberFor(unit, value, lang, fixed = false) {
  if (PERCENT_UNITS.has(unit)) return percent(value, lang, decimalsOf(value));
  switch (unit) {
    case "ha":
      return value >= 1e6 ? large(value, lang, 1) : num(value, lang);
    case "m3sk":
    case "m3skYear":
      return value >= 1e9 ? large(value, lang, 1) : millions(value, lang, 1, fixed);
    case "tco2e":
    case "tco2":
      return millions(value, lang, 1);
    case "sek":
      return large(value, lang, 0);
    default:
      return num(value, lang, { decimals: decimalsOf(value) });
  }
}

/** The value with its unit, e.g. "27.9 million ha" or "more than 3.6 billion m³sk". */
export function factValue(fact, lang) {
  const T = UI[lang] ?? UI.en;
  const v = fact.value;
  let text;
  if (isRange(v)) {
    // "3–4 million m³sk": the range shares one word and one unit.
    const word = numberFor(fact.unit, v.max, lang).split(NBSP).slice(1).join(NBSP);
    const lo = num(v.min / 1e6, lang, { decimals: 1 });
    const hi = num(v.max / 1e6, lang, { decimals: 1 });
    text = T.units[fact.unit](`${lo}–${hi}${word ? NBSP + word : ""}`);
  } else {
    text = T.units[fact.unit](numberFor(fact.unit, v, lang, fact.fixed));
  }
  return fact.bound ? T.bound[fact.bound](text) : text;
}

/** "2026" or a period such as "2020/21–2024/25". */
export function factWhen(fact) {
  return fact.period ?? String(fact.year);
}
