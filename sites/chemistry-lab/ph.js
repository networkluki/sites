// Acids and bases in water at 25 °C. The pH is found from the full balance of charges, water's own
// ions included, so it is right near pH 7 and for very thin solutions too. Concentrations stand in
// for activities, which makes strong solutions slightly wrong. Pure.
export const KW = 1.0e-14;
export const FLASK_ML = 25; // of the solution to be titrated
export const MAX_ML = 50;
export const DROP_ML = 0.1;

// kind, strength (null: splits completely) and what it is titrated with.
export const SAMPLES = Object.freeze({
  hcl: Object.freeze({ kind: "acid", k: null, titrant: "naoh", formula: "HCl" }),
  acetic: Object.freeze({ kind: "acid", k: 1.8e-5, titrant: "naoh", formula: "CH3COOH" }),
  naoh: Object.freeze({ kind: "base", k: null, titrant: "hcl", formula: "NaOH" }),
  ammonia: Object.freeze({ kind: "base", k: 1.8e-5, titrant: "hcl", formula: "NH3" }),
});
export const SAMPLE_IDS = Object.freeze(Object.keys(SAMPLES));
export const EXPONENTS = Object.freeze({ min: -8, max: 0, def: -1 }); // the concentration is 10^exponent mol/L

/** pH for { acid: [[c, Ka or null]], base: [[c, Kb or null]] }, concentrations in mol/L. */
export function solvePh({ acid = [], base = [] }) {
  // Positive minus negative charge. It only grows with [H+], so halving the interval always works.
  const charge = (ph) => {
    const h = 10 ** -ph;
    let sum = h - KW / h;
    for (const [c, k] of acid) sum -= k === null ? c : (c * k) / (k + h);
    for (const [c, k] of base) sum += k === null ? c : (c * h) / (h + KW / k);
    return sum;
  };
  let low = -2;
  let high = 16;
  for (let i = 0; i < 60; i += 1) {
    const mid = (low + high) / 2;
    if (charge(mid) > 0) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}
/** The flask after `ml` millilitres of titrant with the same concentration as the sample. */
export function flask(sampleId, exponent, ml) {
  const sample = SAMPLES[sampleId];
  const c = 10 ** exponent;
  const total = FLASK_ML + ml;
  const own = [[(c * FLASK_ML) / total, sample.k]];
  const added = ml > 0 ? [[(c * ml) / total, null]] : [];
  return sample.kind === "acid" ? { acid: own, base: added } : { acid: added, base: own };
}
export const phAt = (sampleId, exponent, ml) => solvePh(flask(sampleId, exponent, ml));
/** The rough school formula −log c (for a strong acid), to show where it breaks down. */
export const simplePh = (sampleId, exponent) => (SAMPLES[sampleId].k !== null ? null : SAMPLES[sampleId].kind === "acid" ? -exponent : 14 + exponent);
export const curve = (sampleId, exponent, points = 200) => Array.from({ length: points + 1 }, (_, i) => ({ ml: (MAX_ML * i) / points, ph: phAt(sampleId, exponent, (MAX_ML * i) / points) }));

// Indicators: the pH range in which the colour changes, and the colours at its ends. Universal
// indicator is a mixture; its colour scale here is the usual printed one, approximately.
const two = (from, to, acid, base) => Object.freeze({ from, to, stops: Object.freeze([[from, acid], [to, base]]) });
export const INDICATORS = Object.freeze({
  universal: Object.freeze({ from: 1, to: 14, stops: Object.freeze([[1, [214, 32, 39]], [3, [240, 100, 40]], [5, [250, 200, 50]], [7, [80, 175, 75]], [9, [30, 140, 160]], [11, [50, 70, 180]], [14, [90, 30, 120]]]) }),
  methylOrange: two(3.1, 4.4, [221, 62, 48], [250, 200, 60]),
  bromothymol: two(6.0, 7.6, [240, 205, 60], [45, 95, 200]),
  phenolphthalein: two(8.3, 10.0, null, [225, 40, 140]),
});
export const INDICATOR_IDS = Object.freeze(Object.keys(INDICATORS));
export const CLEAR = Object.freeze([205, 222, 232]); // water with nothing in it, as drawn here

/** The colour [r, g, b] of a solution with the indicator at a pH. */
export function colourAt(id, ph) {
  const { stops } = INDICATORS[id];
  const rgb = (c) => c ?? CLEAR;
  if (!(ph > stops[0][0])) return [...rgb(stops[0][1])];
  for (let i = 1; i < stops.length; i += 1) {
    const [[p, a], [q, b]] = [stops[i - 1], stops[i]];
    if (ph <= q) return rgb(a).map((x, k) => Math.round(x + ((rgb(b)[k] - x) * (ph - p)) / (q - p)));
  }
  return [...rgb(stops[stops.length - 1][1])];
}
/** Which side of its range an indicator is on: "acid", "between" or "base". Universal: the nearest printed colour. */
export function colourName(id, ph) {
  const { from, to, stops } = INDICATORS[id];
  if (id === "universal") return String(stops.reduce((best, s) => (Math.abs(s[0] - ph) < Math.abs(best[0] - ph) ? s : best))[0]);
  return ph <= from ? "acid" : ph >= to ? "base" : "between";
}

// Household liquids: [id, typical pH, lowest, highest]. Approximate: recipes and brands differ.
export const HOUSEHOLD = Object.freeze([
  ["stomach", 1.5, 1, 3.5], ["lemon", 2.2, 2, 2.6], ["vinegar", 2.6, 2.4, 3.4], ["cola", 2.5, 2.3, 2.8], ["coffee", 5, 4.8, 5.2],
  ["rain", 5.6, 5, 5.6], ["milk", 6.6, 6.4, 6.8], ["pure", 7, 7, 7], ["sea", 8.1, 7.8, 8.3], ["bicarbonate", 8.3, 8, 8.5],
  ["soap", 9.5, 9, 10.5], ["cleaner", 11.5, 11, 12], ["bleach", 12, 11, 13], ["drain", 14, 13, 14],
].map(([id, ph, low, high]) => Object.freeze({ id, ph, low, high })));
export const getLiquid = (id) => HOUSEHOLD.find((x) => x.id === id) ?? null;
