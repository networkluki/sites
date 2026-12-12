// Parsing and updating what the page keeps in localStorage. Pure: the actual
// storage calls live in app.js, wrapped in try/catch.

import { DEFAULT_UNITS, TEMP_UNITS, WIND_UNITS } from "./units.js";
import { isPlainObject, normalizeStoredPlace } from "./validate.js";

export const KEYS = Object.freeze({
  units: "sites.weather.units.v1",
  recent: "sites.weather.recent.v1",
});
export const MAX_RECENT = 5;
const MAX_STORED_CHARS = 20_000;

function parseJson(raw) {
  if (typeof raw !== "string" || raw.length > MAX_STORED_CHARS) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function parseUnits(raw) {
  const data = parseJson(raw);
  if (!isPlainObject(data)) return { ...DEFAULT_UNITS };
  return {
    temp: Object.hasOwn(TEMP_UNITS, data.temp) ? data.temp : DEFAULT_UNITS.temp,
    wind: Object.hasOwn(WIND_UNITS, data.wind) ? data.wind : DEFAULT_UNITS.wind,
  };
}

export function serializeUnits(units) {
  return JSON.stringify({ temp: units.temp, wind: units.wind });
}

// Two places are the same if they share a GeoNames id or sit within ~1 km.
export function samePlace(a, b) {
  if (a.id !== null && b.id !== null) return a.id === b.id;
  return Math.abs(a.latitude - b.latitude) < 0.01 && Math.abs(a.longitude - b.longitude) < 0.01;
}

// Returns { places, dropped }: valid entries only (max 5), and how many were discarded.
export function parseRecent(raw) {
  if (raw === null || raw === undefined) return { places: [], dropped: 0 };
  const data = parseJson(raw);
  if (!isPlainObject(data) || data.version !== 1 || !Array.isArray(data.places)) return { places: [], dropped: 1 };
  const places = [];
  let dropped = 0;
  for (const entry of data.places) {
    const place = normalizeStoredPlace(entry);
    if (!place || places.some((p) => samePlace(p, place)) || places.length >= MAX_RECENT) dropped += 1;
    else places.push(place);
  }
  return { places, dropped };
}

export function addRecent(places, place) {
  return [place, ...places.filter((p) => !samePlace(p, place))].slice(0, MAX_RECENT);
}

export function serializeRecent(places) {
  return JSON.stringify({
    version: 1,
    places: places.map((p) => ({
      id: p.id,
      name: p.name,
      admin1: p.admin1,
      country: p.country,
      countryCode: p.countryCode,
      latitude: p.latitude,
      longitude: p.longitude,
      timezone: p.timezone,
      kind: p.kind,
    })),
  });
}
