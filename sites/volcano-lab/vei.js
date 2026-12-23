// The eruption scale and what eruptions do to the climate. Pure data and small functions, no DOM.

/** VEI steps: the smallest volume of ash and pumice in m³, and a typical height in km (Newhall & Self 1982). */
export const STEPS = Object.freeze([
  { vei: 0, from: 0, column: [0, 0.1] },
  { vei: 1, from: 1e4, column: [0.1, 1] },
  { vei: 2, from: 1e6, column: [1, 5] },
  { vei: 3, from: 1e7, column: [3, 15] },
  { vei: 4, from: 1e8, column: [10, 25] },
  { vei: 5, from: 1e9, column: [25, null] },
  { vei: 6, from: 1e10, column: [25, null] },
  { vei: 7, from: 1e11, column: [25, null] },
  { vei: 8, from: 1e12, column: [25, null] },
].map((s) => Object.freeze(s)));

/** Magma volume in km³ as solid rock (air between the grains not counted): best value and range. */
const big = (id, year, vei, km3, low, high, src) => Object.freeze({ id, year, vei, km3, low, high, src });
export const ERUPTIONS = Object.freeze([
  big("eyjafjallajokull", 2010, 4, 0.18, 0.13, 0.23, "eyja"),
  big("sthelens", 1980, 5, 0.26, 0.2, 0.3, "mastin"),
  big("pinatubo", 1991, 6, 4.5, 3.7, 5.3, "pinatubo"),
  big("krakatau", 1883, 6, 10, 9, 12.2, "osudeaths"),
  big("novarupta", 1912, 6, 13, 12, 15, "novarupta"),
  big("tambora", 1815, 7, 41, 37, 45, "tamboravolume"),
  big("toba", -74000, 8, 2800, 2800, 5300, "toba"),
]);
/** Side in km of a cube that holds the volume. */
export const cubeSide = (km3) => Math.cbrt(Math.max(0, km3));

/** Sulphur dioxide that reached the high air (million tonnes) and the cooling afterwards (°C). */
const cooled = (id, year, vei, sulphur, cooling, src) => Object.freeze({ id, year, vei, sulphur: sulphur && Object.freeze(sulphur), cooling: cooling && Object.freeze(cooling), src });
export const CLIMATE = Object.freeze([
  cooled("sthelens", 1980, 5, [1, 1], [0, 0.1], "usgsclimate"),
  cooled("elchichon", 1982, 5, [7, 7], [0.2, 0.3], "usgsclimate"),
  cooled("pinatubo", 1991, 6, [15, 20], [0.5, 0.7], "usgsclimate"),
  cooled("krakatau", 1883, 6, null, [0.2, 0.4], "osuclimate"),
  cooled("tambora", 1815, 7, [53, 60], [0.4, 0.8], "tamborareview"),
  cooled("samalas", 1257, 7, [146, 170], null, "samalas"),
  cooled("toba", -74000, 8, null, [0, 10], "toba"),
  cooled("hunga", 2022, 5, [0.4, 0.5], [0, 0.04], "hunga"),
]);
