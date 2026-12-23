// Where the ash lands. Every size of grain falls at its own speed while the wind carries it away, and
// spreads a little on the way: the deposit is a sum of smooth heaps along the wind. Mass is conserved.
// Pure functions. Lengths in km on the ground, m in the air.
import { GRAVITY } from "./magma.js?v=6739e8b288";

const AIR_DENSITY = 0.9; // kg/m³, a mean between the ground and about 6 km
const AIR_VISCOSITY = 1.7e-5;
export const DEPOSIT_DENSITY = 1000; // kg/m³
const CLUMP_SPEED = 0.35; // m/s: fine ash falls as clumps (Carey & Sigurdsson 1982, for St Helens 1980)
const SPREADING = 3000; // m²/s, how fast a cloud widens in moving air

/** The final fall speed in m/s of a grain with that diameter (m) and density. */
export function fallSpeed(diameter, density) {
  let v = 1;
  for (let i = 0; i < 60; i += 1) {
    const re = Math.max(1e-9, (AIR_DENSITY * v * diameter) / AIR_VISCOSITY);
    const drag = (24 / re) * (1 + 0.15 * re ** 0.687) + 0.42 / (1 + 42500 * re ** -1.16);
    v = (v + Math.sqrt((4 * GRAVITY * diameter * density) / (3 * drag * AIR_DENSITY))) / 2;
  }
  return v;
}

// Grain sizes: diameter in mm, density in kg/m³ (big pieces are pumice, small ones solid glass), share of
// the mass. Fine ash (under 0.063 mm) is half of it in a big explosive eruption, less in a mild one.
const SIZES = Object.freeze([
  Object.freeze({ mm: 32, density: 700, share: 0.06 }),
  Object.freeze({ mm: 8, density: 900, share: 0.12 }),
  Object.freeze({ mm: 2, density: 1200, share: 0.2 }),
  Object.freeze({ mm: 0.7, density: 1700, share: 0.24 }),
  Object.freeze({ mm: 0.25, density: 2200, share: 0.22 }),
  Object.freeze({ mm: 0.11, density: 2400, share: 0.16 }),
]);
export const FINE_SHARE = Object.freeze({ plinian: 0.5, subplinian: 0.4, vulcanian: 0.4, phreatomagmatic: 0.6, strombolian: 0.03, hawaiian: 0.02, fissure: 0.02 });
export const FAR_SHARE = 0.1; // of the fine ash: stays up for days and falls thinly over a whole continent or ocean
const LAYERS = Object.freeze([[1, 0.4], [0.85, 0.3], [0.65, 0.2], [0.4, 0.1]]); // height as a share of the plume top, and share of the mass

/** The heaps that the deposit is made of: { x, along, across, mass } (km, km, km, kg). */
export function makeHeaps({ mass, height, wind, style }) {
  if (!(mass > 0) || !(height > 0)) return [];
  const fine = FINE_SHARE[style] ?? 0.4;
  const grains = SIZES.map((g) => ({ v: fallSpeed(g.mm / 1000, g.density), share: g.share * (1 - fine) }));
  grains.push({ v: CLUMP_SPEED, share: fine * (1 - FAR_SHARE) });
  const heaps = [];
  for (const { v, share } of grains) {
    for (const [level, part] of LAYERS) {
      const h = height * level * 1000;
      const time = h / v;
      const start = 0.12 * h; // the plume is already wide where the grain leaves it
      const across = Math.sqrt(start ** 2 + 2 * SPREADING * time);
      // The wind is not the same at every height or hour, so the heap is drawn out along it.
      const along = Math.sqrt(across ** 2 + (0.25 * wind * time) ** 2);
      heaps.push({ x: (wind * time) / 1000, along: along / 1000, across: across / 1000, mass: mass * share * part });
    }
  }
  return heaps;
}

/** Thickness in mm at a place x km downwind and y km to the side. */
export function thickness(heaps, x, y) {
  let load = 0; // kg/m²
  for (const h of heaps) load += (h.mass / (2 * Math.PI * h.along * h.across * 1e6)) * Math.exp(-((x - h.x) ** 2) / (2 * h.along ** 2) - y ** 2 / (2 * h.across ** 2));
  return (load / DEPOSIT_DENSITY) * 1000;
}

/** How far downwind a thickness reaches along the axis, in km (0 when it is reached nowhere). */
export function reach(heaps, mm) {
  let far = 0;
  for (let x = 0; x <= 3000; x += x < 100 ? 1 : 10) if (thickness(heaps, x, 0) >= mm) far = x;
  return far;
}
