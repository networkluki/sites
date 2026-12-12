// Validation of everything that comes from outside: Open-Meteo responses and
// stored places. Pure. Every function either returns clean, typed data or
// reports a failure; nothing here throws on bad input.

import { isWmoCode } from "./wmo.js";

export const LIMITS = Object.freeze({ name: 120, area: 120, results: 100, reason: 200 });

const LOCAL_MINUTE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TZ_RE = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+){0,3}$/;
const TZ_ABBR_RE = /^[A-Za-z0-9+-]{1,12}$/;
const COUNTRY_CODE_RE = /^[A-Z]{2}$/;
// C0/C1 control characters and Unicode bidirectional overrides/isolates.
const UNSAFE_CHARS_RE = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

const MAX_OFFSET_SECONDS = 18 * 3600;

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Returns a trimmed, single-line string of at most `max` characters, or null.
export function cleanText(value, max) {
  if (typeof value !== "string") return null;
  const text = value.replace(UNSAFE_CHARS_RE, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : text;
}

export function isTimeZone(value) {
  return typeof value === "string" && value.length <= 64 && TZ_RE.test(value);
}

function inRange(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

// One geocoding result -> { id, name, admin1, country, countryCode, latitude, longitude, timezone } or null.
export function normalizePlace(raw) {
  if (!isPlainObject(raw)) return null;
  const name = cleanText(raw.name, LIMITS.name);
  if (!name) return null;
  if (!inRange(raw.latitude, -90, 90) || !inRange(raw.longitude, -180, 180)) return null;
  const id = Number.isSafeInteger(raw.id) && raw.id > 0 ? raw.id : null;
  const countryCode = typeof raw.country_code === "string" && COUNTRY_CODE_RE.test(raw.country_code) ? raw.country_code : null;
  return {
    id,
    name,
    admin1: cleanText(raw.admin1, LIMITS.area),
    country: cleanText(raw.country, LIMITS.area),
    countryCode,
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone: isTimeZone(raw.timezone) ? raw.timezone : null,
  };
}

// Geocoding search response. `results` is omitted when nothing matched.
export function validateGeocoding(json) {
  if (!isPlainObject(json)) return { ok: false, error: "The search response is not a JSON object." };
  if (json.results === undefined) return { ok: true, places: [] };
  if (!Array.isArray(json.results) || json.results.length > LIMITS.results) {
    return { ok: false, error: "The search results are not a list." };
  }
  const places = json.results.map(normalizePlace).filter(Boolean);
  if (json.results.length > 0 && places.length === 0) return { ok: false, error: "None of the search results were usable." };
  return { ok: true, places };
}

class Invalid extends Error {}

function fail(path) {
  throw new Invalid(`${path} is missing or out of range`);
}

function num(obj, key, min, max, path) {
  const value = obj[key];
  if (!inRange(value, min, max)) fail(`${path}.${key}`);
  return value;
}

function code(obj, key, path) {
  const value = obj[key];
  if (!isWmoCode(value)) fail(`${path}.${key}`);
  return value;
}

function series(obj, key, length, check, path, { nullable = true } = {}) {
  const values = obj[key];
  if (!Array.isArray(values) || values.length !== length) fail(`${path}.${key}`);
  return values.map((value, i) => {
    if (value === null && nullable) return null;
    if (!check(value)) fail(`${path}.${key}[${i}]`);
    return value;
  });
}

function unit(units, key, expected, path) {
  if (!isPlainObject(units) || units[key] !== expected) fail(`${path}.${key} (expected ${expected})`);
}

const RANGES = {
  temp: (v) => inRange(v, -100, 70),
  apparent: (v) => inRange(v, -120, 80),
  hourPrecip: (v) => inRange(v, 0, 500),
  daySum: (v) => inRange(v, 0, 2000),
  percent: (v) => inRange(v, 0, 100),
  wmo: (v) => isWmoCode(v),
  localMinute: (v) => typeof v === "string" && LOCAL_MINUTE_RE.test(v),
  date: (v) => typeof v === "string" && DATE_RE.test(v),
};

function strictlyIncreasing(values, path) {
  for (let i = 1; i < values.length; i += 1) if (!(values[i] > values[i - 1])) fail(`${path}[${i}]`);
}

// Forecast response, requested with timezone=auto and metric units.
// Returns { ok: true, data } with only the fields the page uses, or { ok: false, error }.
export function validateForecast(json) {
  try {
    if (!isPlainObject(json)) fail("response");
    const latitude = num(json, "latitude", -90, 90, "response");
    const longitude = num(json, "longitude", -180, 180, "response");
    const offset = json.utc_offset_seconds;
    if (!Number.isInteger(offset) || Math.abs(offset) > MAX_OFFSET_SECONDS) fail("response.utc_offset_seconds");
    if (!isTimeZone(json.timezone)) fail("response.timezone");
    const abbreviation = typeof json.timezone_abbreviation === "string" && TZ_ABBR_RE.test(json.timezone_abbreviation) ? json.timezone_abbreviation : null;

    const c = json.current;
    if (!isPlainObject(c)) fail("current");
    unit(json.current_units, "temperature_2m", "°C", "current_units");
    unit(json.current_units, "wind_speed_10m", "km/h", "current_units");
    if (!RANGES.localMinute(c.time)) fail("current.time");
    const interval = Number.isInteger(c.interval) && c.interval >= 60 && c.interval <= 86400 ? c.interval : null;
    const isDay = c.is_day;
    if (isDay !== 0 && isDay !== 1) fail("current.is_day");
    const current = {
      time: c.time,
      interval,
      temperature: num(c, "temperature_2m", -100, 70, "current"),
      apparent: num(c, "apparent_temperature", -120, 80, "current"),
      humidity: num(c, "relative_humidity_2m", 0, 100, "current"),
      precipitation: num(c, "precipitation", 0, 500, "current"),
      code: code(c, "weather_code", "current"),
      windSpeed: num(c, "wind_speed_10m", 0, 500, "current"),
      windDirection: num(c, "wind_direction_10m", 0, 360, "current"),
      isDay: isDay === 1,
    };

    const h = json.hourly;
    if (!isPlainObject(h) || !Array.isArray(h.time) || h.time.length < 24 || h.time.length > 400) fail("hourly.time");
    unit(json.hourly_units, "temperature_2m", "°C", "hourly_units");
    const n = h.time.length;
    const hourly = {
      time: series(h, "time", n, RANGES.localMinute, "hourly", { nullable: false }),
      temperature: series(h, "temperature_2m", n, RANGES.temp, "hourly"),
      precipitation: series(h, "precipitation", n, RANGES.hourPrecip, "hourly"),
      probability: series(h, "precipitation_probability", n, RANGES.percent, "hourly"),
      code: series(h, "weather_code", n, RANGES.wmo, "hourly"),
    };
    strictlyIncreasing(hourly.time, "hourly.time");

    const d = json.daily;
    if (!isPlainObject(d) || !Array.isArray(d.time) || d.time.length < 1 || d.time.length > 16) fail("daily.time");
    unit(json.daily_units, "temperature_2m_max", "°C", "daily_units");
    const m = d.time.length;
    const daily = {
      time: series(d, "time", m, RANGES.date, "daily", { nullable: false }),
      code: series(d, "weather_code", m, RANGES.wmo, "daily"),
      max: series(d, "temperature_2m_max", m, RANGES.temp, "daily"),
      min: series(d, "temperature_2m_min", m, RANGES.temp, "daily"),
      precipitation: series(d, "precipitation_sum", m, RANGES.daySum, "daily"),
      probability: series(d, "precipitation_probability_max", m, RANGES.percent, "daily"),
      sunrise: series(d, "sunrise", m, RANGES.localMinute, "daily"),
      sunset: series(d, "sunset", m, RANGES.localMinute, "daily"),
    };
    strictlyIncreasing(daily.time, "daily.time");
    for (let i = 0; i < m; i += 1) {
      if (daily.max[i] !== null && daily.min[i] !== null && daily.min[i] > daily.max[i]) fail(`daily.temperature_2m_min[${i}]`);
    }

    return { ok: true, data: { latitude, longitude, offset, timezone: json.timezone, abbreviation, current, hourly, daily } };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    throw error;
  }
}

// The next `count` hours starting with the hour that contains `currentTime`.
export function nextHours(hourly, currentTime, count = 24) {
  const hourStart = `${currentTime.slice(0, 13)}:00`;
  let start = hourly.time.findIndex((t) => t >= hourStart);
  if (start < 0) return [];
  const out = [];
  for (let i = start; i < hourly.time.length && out.length < count; i += 1) {
    out.push({
      time: hourly.time[i],
      temperature: hourly.temperature[i],
      precipitation: hourly.precipitation[i],
      probability: hourly.probability[i],
      code: hourly.code[i],
    });
  }
  return out;
}

// Stored place (our own shape, but read back from localStorage, so untrusted).
export function normalizeStoredPlace(raw) {
  if (!isPlainObject(raw)) return null;
  const place = normalizePlace({
    id: raw.id,
    name: raw.name,
    admin1: raw.admin1,
    country: raw.country,
    country_code: raw.countryCode,
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone: raw.timezone,
  });
  if (!place) return null;
  return { ...place, kind: raw.kind === "geo" ? "geo" : "search" };
}
