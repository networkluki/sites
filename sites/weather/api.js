// Open-Meteo request URLs and a fetch wrapper with timeout, cancellation and
// error classification. No API key is needed. The page always asks for metric
// units and the local time zone of the place (timezone=auto).

import { LIMITS, cleanText, isPlainObject } from "./validate.js";

export const GEOCODING_ORIGIN = "https://geocoding-api.open-meteo.com";
export const FORECAST_ORIGIN = "https://api.open-meteo.com";
export const GEOCODING_URL = `${GEOCODING_ORIGIN}/v1/search`;
export const FORECAST_URL = `${FORECAST_ORIGIN}/v1/forecast`;
export const TIMEOUT_MS = 10_000;
const MAX_BODY_CHARS = 2_000_000;

export const CURRENT_VARS = [
  "temperature_2m",
  "relative_humidity_2m",
  "apparent_temperature",
  "is_day",
  "precipitation",
  "weather_code",
  "wind_speed_10m",
  "wind_direction_10m",
];
export const HOURLY_VARS = ["temperature_2m", "precipitation_probability", "precipitation", "weather_code"];
export const DAILY_VARS = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_sum",
  "precipitation_probability_max",
  "sunrise",
  "sunset",
];

export const MIN_QUERY = 2;
export const MAX_QUERY = 100;

// Returns the trimmed query, or null when it is too short or too long to search.
export function normalizeQuery(text) {
  if (typeof text !== "string") return null;
  const query = text.replace(/\s+/g, " ").trim();
  if (query.length < MIN_QUERY || query.length > MAX_QUERY) return null;
  return query;
}

export function geocodingUrl(query, { count = 8, language = "en" } = {}) {
  const url = new URL(GEOCODING_URL);
  url.search = new URLSearchParams({ name: query, count: String(count), language, format: "json" }).toString();
  return url.toString();
}

export function forecastUrl(latitude, longitude) {
  const url = new URL(FORECAST_URL);
  url.search = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    current: CURRENT_VARS.join(","),
    hourly: HOURLY_VARS.join(","),
    daily: DAILY_VARS.join(","),
    timezone: "auto",
    forecast_days: "7",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm",
  }).toString();
  return url.toString();
}

export class ApiError extends Error {
  // kind: "network" | "timeout" | "http" | "bad-data" | "aborted"
  constructor(kind, message, { status = null, reason = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.reason = reason;
  }
}

// GET a JSON document. Aborts after `timeoutMs` (including reading the body)
// or when `signal` aborts. Throws ApiError; never returns unparsed data.
export async function fetchJson(url, { signal, timeoutMs = TIMEOUT_MS, fetchImpl = globalThis.fetch } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", forwardAbort, { once: true });
  }
  const failure = () => {
    if (timedOut) return new ApiError("timeout", `No answer within ${Math.round(timeoutMs / 1000)} seconds.`);
    if (signal?.aborted) return new ApiError("aborted", "The request was cancelled.");
    return new ApiError("network", "The network request failed.");
  };

  try {
    let response;
    try {
      response = await fetchImpl(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
    } catch {
      throw failure();
    }

    let text;
    try {
      text = await response.text();
    } catch {
      throw failure();
    }

    if (!response.ok) {
      let reason = null;
      try {
        const body = JSON.parse(text);
        if (isPlainObject(body) && body.error === true) reason = cleanText(body.reason, LIMITS.reason);
      } catch {
        // Not JSON: keep the status only.
      }
      throw new ApiError("http", `The server answered with HTTP ${response.status}.`, { status: response.status, reason });
    }
    const type = response.headers.get("content-type") || "";
    if (type && !/^application\/(?:[\w.+-]+\+)?json\b/i.test(type)) throw new ApiError("bad-data", "The response is not JSON.");
    if (text.length > MAX_BODY_CHARS) throw new ApiError("bad-data", "The response is unexpectedly large.");
    try {
      return JSON.parse(text);
    } catch {
      throw new ApiError("bad-data", "The response is not valid JSON.");
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", forwardAbort);
  }
}
