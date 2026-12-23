// Body in numbers: rough estimates from age, height and weight, always as ranges. Pure functions.
// The answers say what is usual, never what is right for one person.
export const LIMITS = Object.freeze({
  age: Object.freeze({ min: 0, max: 120 }),
  height: Object.freeze({ min: 40, max: 250 }),
  weight: Object.freeze({ min: 2, max: 350 }),
});
export const FIELDS = Object.freeze(Object.keys(LIMITS));

/** Reads a number as people write it ("172", "68,5", " 1.5 "): { value, error }; error: "", "bad", "low" or "high". */
export function readNumber(raw, field) {
  const text = String(raw ?? "").trim().replace(",", ".");
  if (text === "") return { value: null, error: "" };
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(text)) return { value: null, error: "bad" };
  const value = Number(text);
  if (value < LIMITS[field].min) return { value: null, error: "low" };
  if (value > LIMITS[field].max) return { value: null, error: "high" };
  return { value, error: "" };
}

// Usual ranges per minute at rest: [from age, low, high]. The last row goes on for life.
export const PULSE = Object.freeze([[0, 70, 190], [1 / 12, 80, 160], [1, 80, 130], [3, 80, 120], [5, 75, 115], [7, 70, 110], [10, 60, 100]].map(Object.freeze));
export const BREATHS = Object.freeze([[0, 30, 60], [1, 24, 40], [2, 22, 34], [6, 18, 30], [13, 12, 18]].map(Object.freeze));
export const MINUTES_PER_YEAR = 365.25 * 24 * 60;

/** The row of a table for an age. */
export const rowFor = (table, age) => table.findLast(([from]) => age >= from);
/** [low, high] count from birth to an age, if the pulse or breathing had kept to the resting range all along. */
export function soFar(table, age) {
  if (!(age >= 0)) return [0, 0];
  let low = 0;
  let high = 0;
  table.forEach(([from, a, b], i) => {
    const years = Math.max(0, Math.min(age, table[i + 1]?.[0] ?? Infinity) - from);
    low += a * years * MINUTES_PER_YEAR;
    high += b * years * MINUTES_PER_YEAR;
  });
  return [low, high];
}
const perDay = ([, low, high]) => [low * 1440, high * 1440];

/** Blood volume in litres with Nadler's equations (1962). height in metres, weight in kg. */
export const NADLER = Object.freeze({
  male: (h, w) => 0.3669 * h ** 3 + 0.03219 * w + 0.6041,
  female: (h, w) => 0.3561 * h ** 3 + 0.03308 * w + 0.1833,
});
/** The equations were made from adults; outside these limits the page gives no number. */
export const NADLER_RANGE = Object.freeze({ age: 18, height: Object.freeze([140, 210]), weight: Object.freeze([35, 200]) });
export function bloodVolume({ age, height, weight, formula }) {
  const ok = age !== null && age >= NADLER_RANGE.age && height !== null && weight !== null && height >= NADLER_RANGE.height[0] && height <= NADLER_RANGE.height[1] && weight >= NADLER_RANGE.weight[0] && weight <= NADLER_RANGE.weight[1];
  if (!ok) return null;
  const values = (formula === "both" ? ["female", "male"] : [formula]).map((f) => NADLER[f](height / 100, weight));
  // People of the same size differ: about ten per cent either way is shown (a rounded, cautious margin).
  return [Math.min(...values) * 0.9, Math.max(...values) * 1.1];
}
export const FORMULAS = Object.freeze(["both", "female", "male"]);
/** Skin area in m² (Mosteller): the square root of height (cm) × weight (kg) / 3600. */
export const skinArea = (height, weight) => Math.sqrt((height * weight) / 3600);
export const TIDAL = Object.freeze([0.4, 0.5]); // litres in a calm breath of an adult
export const OUTPUT = Object.freeze([4, 8]); // litres of blood a minute in an adult at rest
export const FEMUR_SHARE = 0.2674;

/** Everything the calculator can say: a list of [id, [low, high]]; what cannot be said is left out. */
export function estimate({ age = null, height = null, weight = null, formula = "both" }) {
  const out = [];
  const adult = age !== null && age >= 18;
  if (age !== null) {
    const pulse = rowFor(PULSE, age);
    const breaths = rowFor(BREATHS, age);
    out.push(["beatsTotal", soFar(PULSE, age)], ["breathsTotal", soFar(BREATHS, age)], ["pulse", [pulse[1], pulse[2]]], ["beatsDay", perDay(pulse)], ["breathRate", [breaths[1], breaths[2]]], ["breathsDay", perDay(breaths)]);
    if (adult) out.push(["airDay", [breaths[1] * 1440 * TIDAL[0], breaths[2] * 1440 * TIDAL[1]]]);
  }
  const blood = bloodVolume({ age, height, weight, formula });
  if (blood) out.push(["blood", blood], ["round", [(blood[0] / OUTPUT[1]) * 60, (blood[1] / OUTPUT[0]) * 60]]);
  if (height !== null && weight !== null) {
    const area = skinArea(height, weight);
    out.push(["skin", [area * 0.95, area * 1.05]]);
  }
  if (adult && height !== null) out.push(["femur", [height * FEMUR_SHARE * 0.95, height * FEMUR_SHARE * 1.05]]);
  return out;
}
export const RESULT_IDS = Object.freeze(["beatsTotal", "breathsTotal", "pulse", "beatsDay", "breathRate", "breathsDay", "airDay", "blood", "round", "skin", "femur"]);
