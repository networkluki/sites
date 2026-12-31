// A calculator that reads the sum itself. Text from a person is never run as code.
const SAY = {
  sv: [["upphöjt till", "^"], ["delat (?:med|på|i)", "/"], ["gånger", "*"], ["plus", "+"], ["minus", "-"], ["(?:kvadrat)?roten ur", "√"], ["(?:%|procent) av", "% *"], ["procent", "%"]],
  en: [["to the power of", "^"], ["divided by", "/"], ["times|multiplied by", "*"], ["plus", "+"], ["minus", "-"], ["(?:the )?square root of", "√"], ["(?:%|per ?cent) of", "% *"], ["per ?cent", "%"]],
};
const MOST = 120; // characters

/** The answer, null when it is not a sum, or an Error with "zero" or "big" as its message. */
export function sum(raw, lang) {
  if (raw.length > MOST) return null;
  let text = raw.toLowerCase();
  for (const [from, to] of SAY[lang]) text = text.replace(new RegExp(`(?<!\\p{L})(?:${from})(?!\\p{L})`, "gu"), ` ${to} `);
  text = text.replace(/[×·]/g, "*").replace(/(?<=[\d) ])x(?=[\d( ])/g, "*").replace(/[÷:]/g, "/").replace(/[−–]/g, "-");
  text = text.replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g, "$1");
  if (lang === "en") text = text.replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
  text = text.replace(/(\d),(\d)/g, "$1.$2");
  const parts = text.match(/\d+(?:\.\d+)?|[-+*/^()%√]|\S/g) ?? [];
  if (!parts.some((p) => /^\d/.test(p)) || !parts.some((p) => /^[-+*/^%√]$/.test(p))) return null;
  let at = 0;
  const no = () => { throw new SyntaxError("not a sum"); };
  const atom = () => {
    const p = parts[at];
    at += 1;
    if (p === "(") {
      const v = plus();
      if (parts[at] !== ")") no();
      at += 1;
      return v;
    }
    if (p === "√") {
      const v = atom();
      if (v < 0) throw new RangeError("root");
      return Math.sqrt(v);
    }
    return p !== undefined && /^\d/.test(p) ? Number(p) : no();
  };
  const share = () => {
    let v = atom();
    while (parts[at] === "%") {
      at += 1;
      v /= 100;
    }
    return v;
  };
  const sign = () => {
    if (parts[at] !== "-") return power();
    at += 1;
    return -sign();
  };
  const power = () => {
    const v = share();
    if (parts[at] !== "^") return v;
    at += 1;
    return v ** sign();
  };
  const times = () => {
    let v = sign();
    while (parts[at] === "*" || parts[at] === "/") {
      const by = parts[at];
      at += 1;
      const w = sign();
      if (by === "/" && w === 0) throw new RangeError("zero");
      v = by === "*" ? v * w : v / w;
    }
    return v;
  };
  const plus = () => {
    let v = times();
    while (parts[at] === "+" || parts[at] === "-") {
      const by = parts[at];
      at += 1;
      const w = times();
      v = by === "+" ? v + w : v - w;
    }
    return v;
  };
  try {
    const v = plus();
    if (at < parts.length) return null;
    return Number.isFinite(v) ? Number(v.toPrecision(12)) : new RangeError("big");
  } catch (e) {
    if (e instanceof RangeError && ["zero", "root"].includes(e.message)) return e;
    if (e instanceof SyntaxError) return null;
    throw e;
  }
}

// How many of the basic unit (metre, kilogram, litre) one of each unit is. Gallons and cups are the US ones.
const UNITS = [
  ["length", { mm: [0.001, "mm|millimeter|millimetres?|millimeters?"], cm: [0.01, "cm|centimeter|centimetres?|centimeters?"], m: [1, "m|meter|metres?|meters?"], km: [1000, "km|kilometer|kilometres?|kilometers?"], mil: [10000, "mil|svenska mil"], mi: [1609.344, "miles?|mi|engelska mil"], in: [0.0254, "tum|inch(?:es)?"], ft: [0.3048, "fot|foot|feet|ft"], yd: [0.9144, "yards?|yd"] }],
  ["weight", { g: [0.001, "g|gram|grams?"], hg: [0.1, "hg|hekto"], kg: [1, "kg|kilo|kilos|kilogram|kilograms?"], lb: [0.45359237, "pund|pounds?|lbs?"], oz: [0.028349523125, "uns|ounces?|oz"] }],
  ["volume", { ml: [0.001, "ml|milliliter|millilitres?|milliliters?"], cl: [0.01, "cl|centiliter"], dl: [0.1, "dl|deciliter|decilitres?"], l: [1, "l|liter|litres?|liters?"], gal: [3.785411784, "gallon|gallons?"], cup: [0.2365882365, "cups?|koppar|kopp"] }],
  ["heat", { "°C": [1, "°?c|celsius|grader celsius|degrees celsius|grader"], "°F": [1, "°?f|fahrenheit|grader fahrenheit|degrees fahrenheit"] }],
];
const unit = (word) => {
  for (const [kind, list] of UNITS) for (const [name, [size, names]] of Object.entries(list)) if (new RegExp(`^(?:${names})$`, "u").test(word.trim())) return { kind, name, size };
  return null;
};
/** { value, from, answer, to } or null. */
export function convert(value, from, to) {
  const [a, b] = [unit(from), unit(to)];
  if (!a || !b || a.kind !== b.kind || !Number.isFinite(value)) return null;
  let answer = (value * a.size) / b.size;
  if (a.kind === "heat") answer = a.name === b.name ? value : a.name === "°C" ? value * 1.8 + 32 : (value - 32) / 1.8;
  return { value, from: a.name, answer: Number(answer.toPrecision(6)), to: b.name };
}
