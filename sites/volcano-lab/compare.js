// The model against real eruptions. The input is what was measured of the magma: its volume divided by
// how long it took. What comes out – plume, fountain or lava length, ash volume, VEI – is compared
// with what was observed. Nothing is adjusted to fit. No DOM.
import { erupt } from "./eruption.js?v=6739e8b288";

/**
 * input: silica %, gas %, °C, vent m, fissure m, magma m³/s, water ratio, wind m/s, hours.
 * seen: published value or range. plume: km above the vent (heights above the sea minus `vent` km).
 * bulk: km³ of ash and pumice as it lies, only where it was not used for the input.
 */
const row = (id, year, input, seen, src) => {
  const [silica, gas, temperature, vent, fissure, supply, water, wind, hours] = input;
  return Object.freeze({ id, year, input: Object.freeze({ silica, gas, temperature, vent, fissure, supply, water, wind, hours }), seen: Object.freeze(seen), src: Object.freeze(src) });
};
const flowOf = (km3, hours) => Math.round((km3 * 1e9) / (hours * 3600));
export const CASES = Object.freeze([
  row("tambora", 1815, [57, 3, 970, 600, 0, flowOf(41, 24), 0, 10, 24], { plume: [43, 43], vei: 7 }, ["tamboravolume", "fourplinian"]),
  row("pinatubo", 1991, [65, 6, 780, 300, 0, flowOf(4.5, 9), 0, 10, 9], { plume: [33, 38], bulk: [8.4, 10.4], vei: 6 }, ["pinatubo"]),
  row("santamaria", 1902, [65, 5, 860, 300, 0, flowOf(8.5, 19), 0, 10, 19], { plume: [27, 29], bulk: [20, 20], vei: 6 }, ["fourplinian"]),
  row("novarupta", 1912, [77, 4, 820, 250, 0, flowOf(13, 60), 0, 10, 60], { plume: [17, 26], bulk: [25, 31], vei: 6 }, ["novarupta"]),
  row("vesuvius", 79, [57, 4, 1000, 150, 0, flowOf(2.6, 10), 0, 10, 10], { plume: [32, 32], vei: 5 }, ["vesuvius"]),
  row("sthelens", 1980, [64, 4.6, 930, 90, 0, flowOf(0.26, 9), 0, 10, 9], { plume: [11, 15], bulk: [1.1, 1.1], vei: 5 }, ["mastin", "helensash"]),
  row("grimsvotn", 2011, [50, 0.8, 1140, 60, 0, flowOf(0.27, 48), 0.2, 10, 48], { plume: [13.3, 18.3], bulk: [0.7, 0.7], vei: 4 }, ["grimsvotn"]),
  row("cordoncaulle", 2011, [70, 4, 890, 80, 0, flowOf(0.3, 27), 0, 25, 27], { plume: [9, 12], vei: 4 }, ["cordoncaulle"]),
  row("hekla", 2000, [56, 3, 1010, 60, 0, flowOf(0.004, 1.5), 0, 10, 1.5], { plume: [10.5, 10.5], vei: 3 }, ["hekla"]),
  row("eyjafjallajokull", 2010, [58, 2, 1000, 40, 0, 300, 0.1, 20, 96], { plume: [3.4, 8.4], vei: 4 }, ["eyja"]),
  row("soufrierehills", 1997, [60, 4, 850, 30, 0, 8.8, 0, 8, 888], { plume: [3, 15] }, ["montserrat"]),
  row("kilaueaiki", 1959, [50, 0.5, 1170, 20, 0, 340, 0, 8, 12], { fountain: [580, 580] }, ["kilaueaiki"]),
  row("holuhraun", 2014, [50, 0.4, 1175, 1.5, 1500, 90, 0, 12, 4320], { lava: [17, 17] }, ["holuhraun"]),
  row("tajogaite", 2021, [48, 0.5, 1150, 10, 0, 27, 0, 8, 2040], { lava: [6.2, 6.2] }, ["lapalma"]),
]);

/** Relative error against the middle of what was observed: 0.2 means 20 % too much. */
const against = (model, [low, high]) => ({ model, low, high, error: model / ((low + high) / 2) - 1, inside: model >= low && model <= high });

export function check(one) {
  const e = erupt(one.input);
  const results = {};
  if (one.seen.plume) results.plume = against(e.plume.mid, one.seen.plume);
  if (one.seen.fountain) results.fountain = against(e.fountain?.high ?? 0, one.seen.fountain);
  if (one.seen.lava) results.lava = against((e.lava?.mid ?? 0) / 1000, one.seen.lava);
  if (one.seen.bulk) results.bulk = against(e.tephraVolume / 1e9, one.seen.bulk);
  return { id: one.id, year: one.year, style: e.style, results, vei: one.seen.vei === undefined ? null : { model: e.vei, seen: one.seen.vei } };
}
export const checkAll = () => CASES.map(check);

/** The size of the errors in short: mean and largest absolute error for one kind, and the count. */
export function errorSummary(kind, checks = checkAll()) {
  const errors = checks.filter((c) => c.results[kind]).map((c) => Math.abs(c.results[kind].error));
  return { n: errors.length, mean: errors.reduce((s, e) => s + e, 0) / Math.max(1, errors.length), worst: Math.max(0, ...errors) };
}
