// Request URLs for every provider and one fetch wrapper with a timeout, cancellation and
// error classification. Every host used here is listed in the page's CSP connect-src.
// No request carries cookies or a referrer; only the stock request carries a key, in a
// header, and only to Finnhub.

import { utcDatePath } from "./time.js?v=4876d2fb0e";

export const HOSTS = Object.freeze({
  forecast: "https://api.open-meteo.com",
  geocoding: "https://geocoding-api.open-meteo.com",
  rates: "https://api.frankfurter.dev",
  crypto: "https://api.coingecko.com",
  stocks: "https://finnhub.io",
  news: { sv: "https://sv.wikipedia.org", en: "https://en.wikipedia.org" },
});

export const TIMEOUT_MS = 12_000;
const MAX_BODY_CHARS = 3_000_000;

/** Wikipedia's featured feed for today's UTC date; its "news" list is "In the news". */
export function newsUrl(lang, nowMs) {
  const host = HOSTS.news[lang] ?? HOSTS.news.en;
  const { yyyy, mm, dd } = utcDatePath(nowMs);
  return `${host}/api/rest_v1/feed/featured/${yyyy}/${mm}/${dd}`;
}

export const WEATHER_CURRENT = ["temperature_2m", "relative_humidity_2m", "weather_code", "wind_speed_10m", "is_day"];
export const WEATHER_DAILY = ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_probability_max"];
export const FORECAST_DAYS = 4;

/** One Open-Meteo request for all cities: coordinates as comma-separated lists. */
export function weatherUrl(cities) {
  const url = new URL("/v1/forecast", HOSTS.forecast);
  url.search = new URLSearchParams({
    latitude: cities.map((c) => c.lat.toFixed(4)).join(","),
    longitude: cities.map((c) => c.lon.toFixed(4)).join(","),
    current: WEATHER_CURRENT.join(","),
    daily: WEATHER_DAILY.join(","),
    timezone: "auto",
    forecast_days: String(FORECAST_DAYS),
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
  }).toString();
  return url.toString();
}

export const MIN_QUERY = 2;
export const MAX_QUERY = 80;

/** The trimmed place search, or null when it is too short or too long. */
export function normalizeQuery(text) {
  if (typeof text !== "string") return null;
  const query = text.replace(/\s+/g, " ").trim();
  return query.length >= MIN_QUERY && query.length <= MAX_QUERY ? query : null;
}

export function geocodingUrl(query, lang) {
  const url = new URL("/v1/search", HOSTS.geocoding);
  url.search = new URLSearchParams({ name: query, count: "8", language: lang === "sv" ? "sv" : "en", format: "json" }).toString();
  return url.toString();
}

/** ECB reference rates for one base currency, via Frankfurter (all currencies at once). */
export function ratesUrl(base) {
  const url = new URL("/v1/latest", HOSTS.rates);
  url.search = new URLSearchParams({ base }).toString();
  return url.toString();
}

/** CoinGecko simple price for several coins in one fiat currency, with 24 h change. */
export function cryptoUrl(ids, fiat) {
  const url = new URL("/api/v3/simple/price", HOSTS.crypto);
  url.search = new URLSearchParams({
    ids: ids.join(","),
    vs_currencies: fiat.toLowerCase(),
    include_24hr_change: "true",
    include_last_updated_at: "true",
  }).toString();
  return url.toString();
}

/** Finnhub quote for one symbol. The key goes in a header, never in this URL. */
export function quoteUrl(symbol) {
  const url = new URL("/api/v1/quote", HOSTS.stocks);
  url.search = new URLSearchParams({ symbol }).toString();
  return url.toString();
}

export class ApiError extends Error {
  // kind: "network" | "timeout" | "http" | "bad-data" | "aborted"
  constructor(kind, message, { status = null, retryAfterS = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.retryAfterS = retryAfterS;
  }
}

/**
 * Seconds from a Retry-After header (delta-seconds form only), capped at an hour. A
 * cross-origin page can read the header only if the provider exposes it
 * (Access-Control-Expose-Headers); otherwise the page falls back to its own interval.
 */
export function parseRetryAfter(value) {
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value.trim())) return null;
  return Math.min(3600, Number(value.trim()));
}

/**
 * GET a JSON document. Aborts after `timeoutMs` (including reading the body) or when
 * `signal` aborts. Throws ApiError; never returns unparsed data. Never logs.
 */
export async function fetchJson(url, { signal, timeoutMs = TIMEOUT_MS, headers = {}, fetchImpl = globalThis.fetch } = {}) {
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
    if (timedOut) return new ApiError("timeout", "timeout");
    if (signal?.aborted) return new ApiError("aborted", "aborted");
    return new ApiError("network", "network");
  };

  try {
    let response;
    try {
      response = await fetchImpl(url, {
        signal: controller.signal,
        headers: { Accept: "application/json", ...headers },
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
      throw new ApiError("http", `HTTP ${response.status}`, { status: response.status, retryAfterS: parseRetryAfter(response.headers.get("retry-after")) });
    }
    const type = response.headers.get("content-type") || "";
    if (type && !/^application\/(?:[\w.+-]+\+)?json\b/i.test(type)) throw new ApiError("bad-data", "not JSON");
    if (text.length > MAX_BODY_CHARS) throw new ApiError("bad-data", "too large");
    try {
      return JSON.parse(text);
    } catch {
      throw new ApiError("bad-data", "invalid JSON");
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", forwardAbort);
  }
}
