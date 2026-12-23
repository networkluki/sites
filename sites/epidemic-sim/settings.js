// Everything that can be set in the simulator, with ranges. Pure; values are always clamped here.
export const SETUPS = Object.freeze(["one", "two", "mixed"]);
export const PEOPLE = Object.freeze([200, 300, 400, 600]);
export const FIRST = Object.freeze([1, 3, 5, 10]);
export const MAX_SEED = 999999;

const range = (min, max, step, def, group) => Object.freeze({ min, max, step, def, group });
/** The sliders. group: which box they are shown in. */
export const RANGES = Object.freeze({
  coverage: range(0, 100, 5, 0, "measures"),
  isolation: range(0, 100, 5, 0, "measures"),
  masks: range(0, 80, 5, 0, "measures"),
  efficacy: range(0, 100, 5, 90, "more"),
  chance: range(0, 20, 0.5, 5, "infection"),
  incubation: range(1, 14, 1, 3, "infection"),
  infectious: range(1, 14, 1, 6, "infection"),
  fatality: range(0, 10, 1, 1, "infection"),
  contacts: range(0, 20, 1, 10, "town"),
  travel: range(0, 20, 1, 2, "town"),
});
export const RANGE_KEYS = Object.freeze(Object.keys(RANGES));
export const CLOSABLE = Object.freeze(["school", "work", "shops"]);
/** Changing one of these builds a new town; everything else can be changed while it runs. */
export const STRUCTURE = Object.freeze(["setup", "people", "first", "seed"]);

export const defaults = () => ({
  setup: "one",
  people: 300,
  first: 3,
  seed: 2, // the first outbreak a visitor sees takes hold; about one in fourteen does not
  ...Object.fromEntries(RANGE_KEYS.map((k) => [k, RANGES[k].def])),
  school: false, // true: closed
  work: false,
  shops: false,
  deaths: true,
});

/** Made-up infections, named by letters only. */
export const PATHOGENS = Object.freeze({
  a: Object.freeze({ contacts: 8, chance: 4, incubation: 2, infectious: 5 }),
  b: Object.freeze({ contacts: 10, chance: 5, incubation: 3, infectious: 6 }),
  c: Object.freeze({ contacts: 12, chance: 12.5, incubation: 6, infectious: 8 }),
});
export const pathogenOf = (s) => Object.keys(PATHOGENS).find((id) => Object.entries(PATHOGENS[id]).every(([k, v]) => s[k] === v)) ?? null;

/** The nearest allowed value of a slider, or null when it is not a number. */
export function clampValue(key, value) {
  const r = RANGES[key];
  if (!r || typeof value !== "number" || !Number.isFinite(value)) return null;
  const steps = Math.round((Math.min(r.max, Math.max(r.min, value)) - r.min) / r.step);
  return Number((r.min + steps * r.step).toFixed(2));
}
export const isSeed = (v) => Number.isInteger(v) && v >= 1 && v <= MAX_SEED;

/** The settings with one value changed; an impossible value changes nothing. */
export function change(settings, key, value) {
  const next = Object.hasOwn(RANGES, key) ? clampValue(key, value) : value;
  const checks = {
    setup: (v) => SETUPS.includes(v),
    people: (v) => PEOPLE.includes(v),
    first: (v) => FIRST.includes(v),
    seed: isSeed,
  };
  const ok = Object.hasOwn(checks, key) ? checks[key] : (CLOSABLE.includes(key) || key === "deaths" ? (v) => typeof v === "boolean" : (v) => Object.hasOwn(RANGES, key) && v !== null);
  return ok(next) ? { ...settings, [key]: next } : settings;
}

/** The same settings without vaccination, isolation, masks or closed places. */
export const withoutMeasures = (s) => ({ ...s, coverage: 0, isolation: 0, masks: 0, school: false, work: false, shops: false });
export const hasMeasures = (s) => (s.coverage > 0 && s.efficacy > 0) || s.isolation > 0 || s.masks > 0 || s.school || s.work || s.shops;
