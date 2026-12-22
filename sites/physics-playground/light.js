// The light scene: flashes on their way from a source to an observer at a real distance. Pure.
//
// Distances in kilometres, time in seconds. Each destination has its own time scale, so that a trip
// at the real speed of light takes about 1.3 s (the Moon, real time), 10 s (the Sun) or 12 s
// (Proxima Centauri) on the screen at speed 1×.
import { STEP } from "./clock.js?v=37965fda08";

export const C = 299792.458; // km/s, exact by definition
export const AU = 149597870.7; // km, exact by definition
export const YEAR = 365.25 * 86400; // s, the year in "light-year"
export const LIGHT_YEAR = C * YEAR; // km
export const TARGETS = Object.freeze({
  moon: Object.freeze({ distance: 384400, seconds: 384400 / C }),
  sun: Object.freeze({ distance: AU, seconds: 10 }),
  star: Object.freeze({ distance: 4.2465 * LIGHT_YEAR, seconds: 12 }),
});
export const SETUPS = Object.freeze(Object.keys(TARGETS));
const MAX_FLASHES = 80;
export const MAX_TRIPS = 200; // the clock stops here (in trips at the real speed)

export function create(setup = "sun") {
  const target = SETUPS.includes(setup) ? setup : "sun";
  const { distance, seconds } = TARGETS[target];
  return { scene: "light", setup: target, t: 0, distance, rate: distance / C / seconds, flashes: [0], sent: 1, seen: 0, firstSeen: null, factor: 1 };
}

/** The speed of light under the current laws, in km/s (Infinity when there is no limit). */
export const lightSpeed = (laws) => (laws.light.on ? C * laws.light.value : Infinity);
/** How long the light needs, in seconds. */
export const delay = (distance, laws) => distance / lightSpeed(laws);

export function step(world, laws) {
  const factor = laws.light.on ? laws.light.value : Infinity;
  if (factor !== world.factor) {
    // A new speed starts a new experiment: every flash then has one speed all the way.
    Object.assign(world, { t: 0, flashes: [0], sent: 1, seen: 0, firstSeen: null, factor });
  }
  const trip = world.distance / C;
  if (world.t > MAX_TRIPS * trip) return;
  const before = world.t;
  world.t += STEP * world.rate;
  // A new flash every half trip (at the real speed of light).
  if (Math.floor(world.t / (trip / 2)) > Math.floor(before / (trip / 2))) send(world);
  const late = delay(world.distance, laws);
  while (world.flashes.length && world.t - world.flashes[0] > late * 1.5 + trip * 0.4) world.flashes.shift();
  if (world.firstSeen === null && world.t >= late) world.firstSeen = late;
  const all = world.t >= late ? Math.floor((world.t - late) / (trip / 2)) + 1 : 0;
  world.seen = Math.max(world.seen, all);
}

export function send(world) {
  world.flashes.push(world.t);
  world.sent += 1;
  if (world.flashes.length > MAX_FLASHES) world.flashes.shift();
}

/** What the observer's telescope shows on the source's clock right now, or null before the first light. */
export function seenClock(world, laws) {
  const late = delay(world.distance, laws);
  return world.t >= late ? world.t - late : null;
}

/** Where each flash is now, as a part of the way (0 at the source, 1 at the observer). */
export function fronts(world, laws) {
  const c = lightSpeed(laws);
  return world.flashes.map((sent) => {
    const d = ((world.t - sent) * c) / world.distance;
    return Number.isFinite(d) ? d : world.t > sent ? Infinity : 0;
  });
}
