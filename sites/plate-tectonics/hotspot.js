// A plate that slides over a hot spot: ages and distances give its speed. And land that rises after the
// ice. Pure.
/** Volcanoes in the Hawaiian–Emperor chain: age in million years and distance from Kilauea in km. */
export const HAWAII = Object.freeze([
  ["Haleakalā (Maui)", 0.75, 182], ["West Maui", 1.32, 221], ["East Moloka‘i", 1.76, 256], ["West Moloka‘i", 1.9, 280],
  ["Ko‘olau (O‘ahu)", 2.6, 339], ["Wai‘anae (O‘ahu)", 3.7, 374], ["Kaua‘i", 5.1, 519], ["Midway", 27.7, 2432],
].map(([name, age, km]) => Object.freeze({ name, age, km })));

export const PLATE_SPEED = Object.freeze({ min: 1, max: 20, step: 0.1, def: 4 }); // cm per year
export const clampPlateSpeed = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(PLATE_SPEED.max, Math.max(PLATE_SPEED.min, v)) * 10) / 10 : PLATE_SPEED.def);
/** km per million years → cm per year. */
export const toCmPerYear = (kmPerMillion) => kmPerMillion / 10;
export const speedFrom = ({ age, km }) => (age > 0 ? toCmPerYear(km / age) : 0);
/** The straight line through the hot spot that fits best (least squares): speed in cm per year. */
export function bestSpeed(points = HAWAII) {
  const sum = points.reduce((s, p) => ({ xy: s.xy + p.age * p.km, xx: s.xx + p.age * p.age }), { xy: 0, xx: 0 });
  return sum.xx > 0 ? toCmPerYear(sum.xy / sum.xx) : 0;
}
/** Is a guess within 5 % of the best line? */
export const goodGuess = (speed) => Math.abs(speed / bestSpeed() - 1) <= 0.05;
/** Distance from the hot spot after `age` million years. */
export const drifted = (speed, age) => speed * age * 10;
/** Height above the sea of a volcano, km: it grows over the hot spot, then wears down and sinks (schematic). */
export const islandHeight = (age) => (age < 0 ? -5 : age < 0.6 ? -5 + 9 * (age / 0.6) : 5.4 * Math.exp(-(age - 0.6) / 4) - 1.4);

// --- Land uplift in Sweden ---
export const UPLIFT_MM = Object.freeze({ coast: 8, north: 10 }); // mm per year, rounded
export const YEARS = Object.freeze({ min: 1, max: 500, def: 100 });
export const clampYears = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(YEARS.max, Math.max(YEARS.min, v))) : YEARS.def);
/** Rise in metres after some years at a steady rate. */
export const rise = (years, mm = UPLIFT_MM.coast) => (years * mm) / 1000;
