// What the visitor has done with the map, and what it means in numbers.
import { BY, carry, centred, COUNTRIES, EARTH, errors, MAPS, rad, shown, stretch, turn, vec, lonLat, ways } from "./geo.js?v=82c229e525";

/** Places for the routes: longitude and latitude in degrees. */
export const CITIES = Object.freeze({ stockholm: [18.07, 59.33], reykjavik: [-21.94, 64.15], newyork: [-74.01, 40.71], losangeles: [-118.24, 34.05], santiago: [-70.65, -33.44], rio: [-43.17, -22.91], capetown: [18.42, -33.92], nairobi: [36.82, -1.29], delhi: [77.21, 28.61], singapore: [103.82, 1.35], tokyo: [139.69, 35.69], sydney: [151.21, -33.87] });
/** Moves to try: a country and the place where its middle ends up. */
export const TRIES = Object.freeze({ greenland: ["GL", 23, -4], sweden: ["SE", 38, 1], russia: ["RU", 20, 5], usa: ["US", 85, 60], congo: ["CD", -42, 72] });
export const start = () => ({ map: "mercator", other: "globe", centre: [0, 0], moved: {}, chosen: "GL", grid: true, circles: false, route: false, from: "stockholm", to: "losangeles" });
/** Countries that can be moved. Two areas in the data have no code of their own and only lie still. */
export const NAMED = Object.freeze(COUNTRIES.filter((c) => c.code.length === 2).map((c) => c.code));
export const ERRORS = Object.freeze(Object.fromEntries(Object.entries(MAPS).map(([k, m]) => [k, errors(m)])));
const radians = ([a, b]) => [rad(a), rad(b)];
export const view = (s) => centred(radians(s.centre));
/** Where the middle of a country is now, in radians. */
export const spot = (s, code) => (s.moved[code] ? radians(s.moved[code]) : BY[code].middle);
/** Turns the points of a country from the data to where they are now. */
export const shift = (s, code) => carry(BY[code].middle, spot(s, code));
export const join = (a, b) => Array.from({ length: 9 }, (_, i) => [0, 1, 2].reduce((t, k) => t + a[3 * Math.floor(i / 3) + k] * b[3 * k + (i % 3)], 0));

/** The chosen country in numbers. times: how many times too large it looks compared with the middle of the map. */
export function measure(s) {
  const c = BY[s.chosen];
  const map = MAPS[s.map];
  const m = view(s);
  const [l, f] = lonLat(turn(m, vec(...spot(s, s.chosen))));
  const real = c.area * EARTH * EARTH;
  const hidden = Boolean(map.half) && Math.cos(f) * Math.cos(l) <= 0;
  const times = shown(map, c, join(m, shift(s, s.chosen))) / c.area / stretch(map, 0, 0).area;
  return { real, times, looks: real * times, hidden, angle: stretch(map, l, f).angle };
}
export const route = (s) => ways(MAPS[s.map], vec(...radians(CITIES[s.from])), vec(...radians(CITIES[s.to])), view(s));
const still = (s) => !s.moved[s.chosen];
export const GOALS = Object.freeze([
  { id: "greenland", test: (s, v) => s.map === "mercator" && s.chosen === "GL" && !still(s) && v.times < 1.15 },
  { id: "size", test: (s, v) => s.chosen === "GL" && still(s) && Math.abs(v.times - 1) < 0.02 },
  { id: "round", test: (s) => s.circles && ERRORS[s.map].angle < 0.01 },
  { id: "route", test: (s, v) => s.route && v.route.bend !== null && v.route.bend < 0.01 && v.route.real > 3000 },
  { id: "middle", test: (s) => Math.abs(s.centre[0] - 133) < 15 && Math.abs(s.centre[1] + 24) < 15 },
]);
export const look = (s) => ({ ...measure(s), route: s.route ? route(s) : null });
