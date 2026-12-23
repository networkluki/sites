// From an eruption to what it does to the invented landscape: ash, lava, hot avalanches and mudflows.
// Pure functions, no DOM.
import { makeHeaps, thickness } from "./ash.js?v=6739e8b288";
import { MELT_DENSITY } from "./magma.js?v=6739e8b288";
import { PLACES, RIVER_IDS, VOLCANO, avalancheReach, lavaPaths, mudflow, toLine } from "./terrain.js?v=6739e8b288";

export const WIND_TO = Object.freeze({ n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 });
export const WIND_IDS = Object.freeze(Object.keys(WIND_TO));
const LAHARS = Object.freeze({ none: 0, small: 1e5, medium: 1e6, large: 1e7, huge: 1e8 }); // m³
export const LAHAR_IDS = Object.freeze(Object.keys(LAHARS));
export const DEFAULT_MAP = Object.freeze({ wind: "e", lahar: "medium" });
export const LINES = Object.freeze([1, 10, 100, 300]); // mm, the contours on the map
/** Lower limits in mm of the steps in "What the ash does". */
export const ASH_STEPS = Object.freeze([0, 0.1, 1, 10, 100, 300]);
export const ashStep = (mm) => Math.max(0, ASH_STEPS.findLastIndex((limit) => mm >= limit));

const SUMMIT = 2230; // m
const LAVA_NEAR = 0.8; // km: a town is about that wide, and so is a flow
/** Drop divided by run-out for a hot avalanche of that volume: small ones stop sooner (after Hayashi & Self 1992). */
export const avalancheDrag = (volume) => Math.min(0.45, Math.max(0.2, 0.45 - 0.0625 * (Math.log10(Math.max(1, volume)) - 6)));

/** Volume (m³) of hot avalanches that an eruption is taken to give; own rough shares. */
function avalancheVolume(e) {
  const volume = e.magmaVolume;
  if (e.style === "dome") return Math.min(1e7, 0.05 * volume);
  if (e.style === "vulcanian") return Math.min(1e8, 0.1 * e.burst.volume);
  if (e.collapse === "full") return 0.6 * volume;
  if (e.collapse === "partial") return 0.2 * volume;
  return 0;
}

// Mudflows depend only on their size, so each is worked out once.
const known = new Map();
function mudflows(size) {
  if (!known.has(size)) known.set(size, LAHARS[size] > 0 ? RIVER_IDS.map((id) => ({ id, ...mudflow(id, LAHARS[size]) })) : []);
  return known.get(size);
}

/** Everything that the map shows for an eruption and the settings of the map. */
export function survey(e, map = DEFAULT_MAP) {
  const angle = (WIND_TO[map.wind] * Math.PI) / 180;
  const [ux, uy] = [Math.sin(angle), -Math.cos(angle)]; // y grows to the south
  const mass = e.ash * e.magmaVolume * MELT_DENSITY;
  const heaps = makeHeaps({ mass, height: e.plume.mid, wind: e.input.wind, style: e.style });
  const ashAt = (x, y) => {
    const [dx, dy] = [x - VOLCANO.x, y - VOLCANO.y];
    return heaps.length ? thickness(heaps, dx * ux + dy * uy, -dx * uy + dy * ux) : 0;
  };
  const volume = avalancheVolume(e);
  const avalanche = volume >= 1e3 ? { volume, drag: avalancheDrag(volume), reach: avalancheReach(SUMMIT + (e.collapse === "none" ? 0 : 400), avalancheDrag(volume)) } : null;
  const lava = e.lava && e.lava.mid > 50 ? lavaPaths(e.lava.mid / 1000, e.crack ? e.input.fissure / 1000 : 0) : [];
  const lahars = mudflows(map.lahar);
  return { heaps, ashAt, avalanche, lava, lahars, mass };
}

/** What reaches a place: ash in mm, and true or false for each of the flows. */
export function atPlace(s, x, y) {
  const [dx, dy] = [x - VOLCANO.x, y - VOLCANO.y];
  let hot = false;
  if (s.avalanche) {
    const { reach } = s.avalanche;
    const i = Math.round(((Math.atan2(dy, dx) + 2 * Math.PI) / (2 * Math.PI)) * reach.length) % reach.length;
    hot = Math.hypot(dx, dy) <= reach[i];
  }
  const lava = s.lava.some(({ path }) => path.length > 1 && toLine(x, y, path).distance < LAVA_NEAR);
  const mud = s.lahars.some(({ reaches }) => reaches.some((r) => Math.hypot(r.x - x, r.y - y) <= r.width / 2 + 0.4));
  return { ash: s.ashAt(x, y), hot, lava, mud };
}
export const atPlaces = (s) => PLACES.map((p) => ({ id: p.id, ...atPlace(s, p.x, p.y) }));
