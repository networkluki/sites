// Formats facts from facts.js for display in either language. Pure; unit words come from i18n.js.
import { bigint, large, num, percent, sci, sig, superscript } from "./format.js";
import { UI } from "./i18n.js";

const PERCENT_UNITS = new Set(["percentOfPopulation", "percentOfElectricity", "percentOfGoogleUsers"]);
const isRange = (v) => typeof v === "object" && v !== null && "min" in v && "max" in v;
const decimalsOf = (x) => (Number.isInteger(x) ? 0 : String(x).split(".")[1]?.length ?? 0);

/** Formats a plain number for a unit, without the unit words. */
function numberFor(unit, value, lang, factId) {
  switch (unit) {
    case "domains":
      return large(value, lang, 4);
    case "people":
    case "pages":
    case "searchesPerYear":
    case "sites":
    case "routes":
    case "years":
      return large(value, lang, 3);
    case "km":
      return value >= 1e6 ? large(value, lang, 3) : num(value, lang);
    case "percentOfPopulation":
    case "percentOfElectricity":
    case "percentOfGoogleUsers":
      return num(value, lang, { decimals: decimalsOf(value) });
    case "pue":
      return num(value, lang, { decimals: 2, keepZeros: true });
    case "groupIndex":
      return num(value, lang, { decimals: 4, keepZeros: true });
    case "TbitPerS":
      return sig(value, lang, 5);
    case "mm":
      return num(value, lang, { decimals: 1 });
    case "addresses":
      return factId === "ipv6" ? `2${superscript(128)} ≈ ${sci(value, lang, 3)}` : `${bigint(2n ** 32n, lang)} (2${superscript(32)})`;
    case "factor":
      return factId === "iecKibi" ? `2${superscript(10)} = ${num(value, lang)}` : `10${superscript(Math.round(Math.log10(value)))}`;
    default:
      return num(value, lang, { decimals: decimalsOf(value) });
  }
}

/** The value with its unit, e.g. "6.3 billion people" or "87–93% of the population". */
export function factValue(fact, lang) {
  const T = UI[lang];
  if (fact.unit === "date") return T.dateText(fact.value);
  const v = fact.value;
  let numberText;
  if (PERCENT_UNITS.has(fact.unit)) {
    // percent() adds the language's spacing before "%"; a range carries one sign: "87–93 %".
    numberText = isRange(v) ? `${num(v.min, lang)}–${percent(v.max, lang, decimalsOf(v.max))}` : percent(v, lang, decimalsOf(v));
  } else if (isRange(v)) {
    numberText = `${numberFor(fact.unit, v.min, lang, fact.id)}–${numberFor(fact.unit, v.max, lang, fact.id)}`;
  } else {
    numberText = numberFor(fact.unit, v, lang, fact.id);
  }
  const text = T.units[fact.unit](numberText, isRange(v) ? v.max : v);
  return fact.bound ? T.bound[fact.bound](text) : text;
}

/** "2026", "Q3 2026", "July 2026", "28 March 2026". */
export function factWhen(fact, lang) {
  const T = UI[lang];
  if (!fact.period) return String(fact.year);
  return T.periodText(fact.period, fact.year);
}
