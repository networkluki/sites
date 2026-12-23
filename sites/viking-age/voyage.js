// The travel-time model. Distance comes from the bends of a route (great-circle distance between them);
// time is distance divided by a RANGE of speeds, with waiting for the wind added. Every number says
// what it rests on: "trial" (sailing trials with reconstructed ships, or a museum's estimate from them)
// or "guess" (our own assumption, because nobody has measured it). Pure functions.
import { LEGS } from "./geo-routes.js?v=655997b2db";

export const KNOT = 1.852; // km/h
const EARTH = 6371.0088; // km, mean radius
const rad = (deg) => (deg * Math.PI) / 180;

/** Great-circle distance in km between two [longitude, latitude] points (haversine). */
export function between([lonA, latA], [lonB, latB]) {
  const a = Math.sin(rad(latB - latA) / 2) ** 2 + Math.cos(rad(latA)) * Math.cos(rad(latB)) * Math.sin(rad(lonB - lonA) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}
export const lengthOf = (line) => line.slice(1).reduce((sum, point, i) => sum + between(line[i], point), 0);

export const SHIP_IDS = Object.freeze(["long", "cargo", "small"]);
export const WINDS = Object.freeze(["fair", "mixed", "against"]);
export const NIGHTS = Object.freeze(["harbour", "through"]);
export const PORTAGES = Object.freeze(["drag", "change"]);
/** Speed over the sea in knots: [low, high, basis]. */
export const SPEED = Object.freeze({
  long: { fair: [6, 8, "trial"], mixed: [3, 5, "guess"], against: [1.5, 2.5, "trial"] },
  cargo: { fair: [4, 6, "trial"], mixed: [2, 3.5, "guess"], against: [0.7, 1.5, "trial"] },
  small: { fair: [4, 5, "trial"], mixed: [2, 3.5, "guess"], against: [1, 2, "guess"] },
});
export const HOURS = Object.freeze({ harbour: [10, 14], through: [24, 24] }); // under way per day
export const WAIT = Object.freeze({ fair: [0, 0.25], mixed: [0.25, 1], against: [0.5, 2] }); // days waiting per day sailed
export const RIVER = Object.freeze({ up: [8, 20], down: [25, 60] }); // km a day in a small boat
export const BEND = Object.freeze([1, 1.3]); // a river is longer than the line drawn here
export const HAUL = Object.freeze({ drag: [1, 4], change: [8, 20] }); // km a day over land between waters
export const SETUP = Object.freeze({ drag: [0, 2], change: [0, 3] }); // days to arrange each portage
export const CAMEL = Object.freeze([25, 40]); // km a day

export const DEFAULTS = Object.freeze({ route: "dnieper", ship: "cargo", wind: "mixed", night: "harbour", portage: "drag" });

/** Days for one leg: { kind, from, to, km, days: [low, high] }. */
export function legTime(leg, { ship, wind, night, portage }) {
  const km = lengthOf(leg.line);
  let days;
  if (leg.kind === "sea") {
    const [slow, fast] = SPEED[ship][wind];
    const [short, long] = HOURS[night];
    const [few, many] = WAIT[wind];
    days = [(km / (fast * KNOT * long)) * (1 + few), (km / (slow * KNOT * short)) * (1 + many)];
  } else if (leg.kind === "up" || leg.kind === "down") {
    const [slow, fast] = RIVER[leg.kind];
    days = [(km * BEND[0]) / fast, (km * BEND[1]) / slow];
  } else if (leg.kind === "portage") {
    const [slow, fast] = HAUL[portage];
    days = [km / fast + SETUP[portage][0], km / slow + SETUP[portage][1]];
  } else days = [km / CAMEL[1], km / CAMEL[0]];
  return { kind: leg.kind, from: leg.from, to: leg.to, km, days };
}
/** The whole voyage: { legs, km, days: [low, high] }. */
export function voyage(settings) {
  const legs = LEGS[settings.route].map((leg) => legTime(leg, settings));
  return { legs, km: legs.reduce((sum, l) => sum + l.km, 0), days: [0, 1].map((i) => legs.reduce((sum, l) => sum + l.days[i], 0)) };
}

/** Where the ship is after a share (0–1) of the voyage: { leg, share, point, days: [low, high], done }. */
export function at(settings, share) {
  const trip = voyage(settings);
  const p = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0));
  const middle = trip.legs.map((l) => (l.days[0] + l.days[1]) / 2);
  const total = middle.reduce((a, b) => a + b, 0);
  let left = p * total;
  let index = 0;
  while (index < middle.length - 1 && left > middle[index] + 1e-9) left -= middle[index++];
  const inside = middle[index] > 0 ? Math.min(1, left / middle[index]) : 1;
  const days = [0, 1].map((i) => trip.legs.slice(0, index).reduce((sum, l) => sum + l.days[i], 0) + trip.legs[index].days[i] * inside);
  return { leg: index, share: inside, point: along(LEGS[settings.route][index].line, inside), days, done: p >= 1 };
}
/** The point a share of the way along a line. */
export function along(line, share) {
  let left = lengthOf(line) * Math.min(1, Math.max(0, share));
  for (let i = 1; i < line.length; i += 1) {
    const d = between(line[i - 1], line[i]);
    if (left <= d) {
      const t = d > 0 ? left / d : 0;
      return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
    }
    left -= d;
  }
  return [...line[line.length - 1]];
}
/** Shares of the voyage at which each stop is reached; the first is 0 and the last 1. */
export function stopShares(settings) {
  const middle = voyage(settings).legs.map((l) => (l.days[0] + l.days[1]) / 2);
  const total = middle.reduce((a, b) => a + b, 0);
  let sum = 0;
  return [0, ...middle.map((d, i) => (i === middle.length - 1 ? 1 : (sum += d) / total))];
}

// The model against sailing times that somebody wrote down or measured.
// legs: which legs of a route; days: what the source says; settings: how the source says they sailed.
export const CHECKS = Object.freeze([
  { id: "wulfstan", route: "wulfstan", legs: [0], days: [7, 7], settings: { ship: "cargo", wind: "mixed", night: "through" } },
  { id: "ohthere1", route: "ohthere", legs: [0], days: [30, null], settings: { ship: "cargo", wind: "fair", night: "harbour" } },
  { id: "ohthere2", route: "ohthere", legs: [1], days: [5, 5], settings: { ship: "cargo", wind: "fair", night: "harbour" } },
  { id: "stallion", line: [[12.08, 55.65], [11.9, 55.95], [11.75, 56.1], [11.4, 57], [10.6, 58], [8.2, 57.95], [5.4, 58.1], [-2.6, 58.9], [-3.4, 58.75], [-5.1, 58.7], [-5.5, 58.2], [-6.3, 57.95], [-6.95, 57.65], [-7.05, 57.2], [-6.9, 56.4], [-6.5, 55.6], [-5.8, 55.3], [-5.3, 54.8], [-5, 54.1], [-5.9, 53.4], [-6.2, 53.35]], days: [44, 44], settings: { ship: "long", wind: "mixed", night: "harbour" } },
]);
/** { km, model: [low, high], fits } for one check. */
export function runCheck(check) {
  const legs = check.line ? [{ kind: "sea", from: "", to: "", line: check.line }] : check.legs.map((i) => LEGS[check.route][i]);
  const times = legs.map((leg) => legTime(leg, { portage: "drag", ...check.settings }));
  const model = [0, 1].map((i) => times.reduce((sum, t) => sum + t.days[i], 0));
  const [low, high] = [check.days[0], check.days[1] ?? Infinity];
  return { km: times.reduce((sum, t) => sum + t.km, 0), model, fits: model[1] >= low && model[0] <= high };
}
