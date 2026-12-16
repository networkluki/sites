// Validation of every provider response. Pure. Each validator returns { ok: true, ... }
// with only the fields the page uses, in clean, typed form, or { ok: false, error } with a
// short technical reason. Nothing here throws on bad input and nothing is trusted: strings
// are cleaned and length-capped, numbers must be finite and inside plausible ranges, links
// must be https.

import { cleanText, isPlainObject, normalizeCity } from "./storage.js?v=4876d2fb0e";
import { isValidTimeZone } from "./time.js?v=4876d2fb0e";
import { isWmoCode } from "./wmo.js?v=4876d2fb0e";

const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const LOCAL_MINUTE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/;
const CURRENCY_RE = /^[A-Z]{3}$/;

const inRange = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const bad = (error) => ({ ok: false, error });

// --- Text and links ---------------------------------------------------------------------

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", minus: "−", shy: "" };

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|[a-zA-Z]{2,8});/g, (whole, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
      return valid ? String.fromCodePoint(code) : " ";
    }
    return Object.hasOwn(NAMED_ENTITIES, body) ? NAMED_ENTITIES[body] : whole;
  });
}

/**
 * Plain text of a small HTML fragment (a Wikipedia news story): comments, script and style
 * blocks and all tags are removed, entities decoded, whitespace collapsed. The result is
 * only ever written with textContent, so leftover "<" or ">" can do no harm.
 */
export function htmlToText(html, max = 600) {
  if (typeof html !== "string") return null;
  const text = html
    .slice(0, 20_000)
    .replace(/<!--[\s\S]*?(?:-->|$)/g, " ")
    .replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, " ")
    .replace(/<\/?[a-zA-Z][^>]*>/g, "")
    .replace(/<[^>]*$/, "");
  return cleanText(decodeEntities(text), max);
}

/**
 * A link that may be shown: an absolute https URL without credentials or a port, whose
 * host passes `hostOk`. Returns the normalised URL string or null.
 */
export function safeHttpsUrl(value, hostOk = () => true) {
  if (typeof value !== "string" || value.length > 2000) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (!hostOk(url.hostname)) return null;
  return url.href;
}

const WIKIPEDIA_HOST_RE = /^[a-z][a-z0-9-]{1,30}\.wikipedia\.org$/;
export const isWikipediaHost = (host) => WIKIPEDIA_HOST_RE.test(host);

// --- News: Wikipedia featured feed -----------------------------------------------------------

export const MAX_NEWS = 12;
const MAX_LINKS = 3;

function newsLink(raw) {
  if (!isPlainObject(raw)) return null;
  const titles = isPlainObject(raw.titles) ? raw.titles : {};
  const title = cleanText(titles.normalized, 150) ?? cleanText(raw.normalizedtitle, 150) ?? cleanText(typeof raw.title === "string" ? raw.title.replace(/_/g, " ") : null, 150);
  const urls = isPlainObject(raw.content_urls) && isPlainObject(raw.content_urls.desktop) ? raw.content_urls.desktop : {};
  const url = safeHttpsUrl(urls.page, isWikipediaHost);
  return title && url ? { title, url } : null;
}

/**
 * The "news" list of Wikipedia's featured feed. A response without the list (some
 * languages have none) is valid and gives no items; malformed stories are skipped.
 */
export function validateNews(json) {
  if (!isPlainObject(json)) return bad("response is not an object");
  if (json.news === undefined) return { ok: true, items: [] };
  if (!Array.isArray(json.news) || json.news.length > 100) return bad("news is not a list");
  const items = [];
  for (const raw of json.news) {
    if (items.length >= MAX_NEWS) break;
    if (!isPlainObject(raw)) continue;
    const text = htmlToText(raw.story);
    if (!text) continue;
    const links = Array.isArray(raw.links) ? raw.links.slice(0, 20).map(newsLink).filter(Boolean).slice(0, MAX_LINKS) : [];
    items.push({ text, links });
  }
  if (json.news.length > 0 && items.length === 0) return bad("no usable news story");
  return { ok: true, items };
}

// --- Weather: Open-Meteo forecast for several places -----------------------------------------

class Invalid extends Error {}
const fail = (path) => {
  throw new Invalid(`${path} is missing or out of range`);
};

function series(obj, key, n, check, path, nullable = true) {
  const values = obj[key];
  if (!Array.isArray(values) || values.length !== n) fail(`${path}.${key}`);
  return values.map((v, i) => {
    if (v === null && nullable) return null;
    if (!check(v)) fail(`${path}.${key}[${i}]`);
    return v;
  });
}

function oneForecast(json, city, path) {
  if (!isPlainObject(json)) fail(path);
  if (!inRange(json.latitude, -90, 90) || !inRange(json.longitude, -180, 180)) fail(`${path}.latitude/longitude`);
  // Open-Meteo snaps to its grid; a large gap means the answers are not in request order.
  if (city && (Math.abs(json.latitude - city.lat) > 1 || Math.abs(json.longitude - city.lon) > 1)) fail(`${path}.latitude/longitude (not this place)`);
  if (!Number.isInteger(json.utc_offset_seconds) || Math.abs(json.utc_offset_seconds) > 18 * 3600) fail(`${path}.utc_offset_seconds`);
  const units = json.current_units;
  if (!isPlainObject(units) || units.temperature_2m !== "°C" || units.wind_speed_10m !== "km/h") fail(`${path}.current_units`);
  const c = json.current;
  if (!isPlainObject(c)) fail(`${path}.current`);
  if (typeof c.time !== "string" || !LOCAL_MINUTE_RE.test(c.time)) fail(`${path}.current.time`);
  if (c.is_day !== 0 && c.is_day !== 1) fail(`${path}.current.is_day`);
  if (!inRange(c.temperature_2m, -100, 70)) fail(`${path}.current.temperature_2m`);
  if (!inRange(c.relative_humidity_2m, 0, 100)) fail(`${path}.current.relative_humidity_2m`);
  if (!isWmoCode(c.weather_code)) fail(`${path}.current.weather_code`);
  if (!inRange(c.wind_speed_10m, 0, 500)) fail(`${path}.current.wind_speed_10m`);
  const d = json.daily;
  if (!isPlainObject(d) || !Array.isArray(d.time) || d.time.length < 1 || d.time.length > 16) fail(`${path}.daily.time`);
  if (!isPlainObject(json.daily_units) || json.daily_units.temperature_2m_max !== "°C") fail(`${path}.daily_units`);
  const n = d.time.length;
  const time = series(d, "time", n, (v) => typeof v === "string" && DATE_RE.test(v), `${path}.daily`, false);
  for (let i = 1; i < n; i += 1) if (!(time[i] > time[i - 1])) fail(`${path}.daily.time[${i}]`);
  const code = series(d, "weather_code", n, isWmoCode, `${path}.daily`);
  const max = series(d, "temperature_2m_max", n, (v) => inRange(v, -100, 70), `${path}.daily`);
  const min = series(d, "temperature_2m_min", n, (v) => inRange(v, -100, 70), `${path}.daily`);
  const pop = series(d, "precipitation_probability_max", n, (v) => inRange(v, 0, 100), `${path}.daily`);
  const days = time.map((date, i) => {
    if (max[i] !== null && min[i] !== null && min[i] > max[i]) fail(`${path}.daily.temperature_2m_min[${i}]`);
    return { date, code: code[i], max: max[i], min: min[i], pop: pop[i] };
  });
  return {
    timezone: isValidTimeZone(json.timezone) ? json.timezone : null,
    current: {
      time: c.time,
      temp: c.temperature_2m,
      humidity: c.relative_humidity_2m,
      code: c.weather_code,
      wind: c.wind_speed_10m,
      isDay: c.is_day === 1,
    },
    days,
  };
}

/**
 * Forecast response for `cities` (in the same order). Open-Meteo answers a request with
 * several coordinates with a JSON list, one object per place; a single place gives one object.
 */
export function validateWeather(json, cities) {
  try {
    const list = Array.isArray(json) ? json : [json];
    if (list.length !== cities.length || list.length === 0) fail("response (wrong number of places)");
    return { ok: true, places: list.map((item, i) => oneForecast(item, cities[i], `place[${i}]`)) };
  } catch (error) {
    if (error instanceof Invalid) return bad(error.message);
    throw error;
  }
}

// --- Place search: Open-Meteo geocoding ---------------------------------------------------------

/**
 * Search results as cities the dashboard can store. Results without a usable time zone are
 * dropped, because every city also gets a world clock.
 */
export function validateGeocoding(json) {
  if (!isPlainObject(json)) return bad("response is not an object");
  if (json.results === undefined) return { ok: true, places: [] };
  if (!Array.isArray(json.results) || json.results.length > 100) return bad("results is not a list");
  const places = [];
  for (const raw of json.results) {
    if (!isPlainObject(raw) || !Number.isSafeInteger(raw.id) || raw.id <= 0) continue;
    const city = normalizeCity({
      id: `g${raw.id}`,
      name: raw.name,
      country: raw.country,
      cc: raw.country_code,
      lat: raw.latitude,
      lon: raw.longitude,
      tz: raw.timezone,
    });
    if (!city) continue;
    places.push({ ...city, area: cleanText(raw.admin1, 80) });
  }
  if (json.results.length > 0 && places.length === 0) return bad("no usable place");
  return { ok: true, places };
}

// --- Exchange rates: Frankfurter (ECB) ------------------------------------------------------------

/**
 * Latest ECB reference rates for `base`: { date, base, rates: { CODE: units per 1 base } }.
 * `todayKey` (YYYY-MM-DD, UTC) rejects dates in the future.
 */
export function validateRates(json, base, todayKey) {
  if (!isPlainObject(json)) return bad("response is not an object");
  if (json.base !== base) return bad("base does not match");
  if (typeof json.date !== "string" || !DATE_RE.test(json.date) || json.date < "1999-01-04") return bad("date");
  if (todayKey && json.date > todayKey) return bad("date is in the future");
  if (json.amount !== undefined && json.amount !== 1) return bad("amount");
  if (!isPlainObject(json.rates)) return bad("rates is not an object");
  const entries = Object.entries(json.rates);
  if (entries.length === 0 || entries.length > 100) return bad("rates count");
  const rates = {};
  for (const [code, value] of entries) {
    if (!CURRENCY_RE.test(code) || code === base) return bad(`rates.${code.slice(0, 8)}`);
    if (!inRange(value, 1e-9, 1e9) || value <= 0) return bad(`rates.${code}`);
    rates[code] = value;
  }
  return { ok: true, date: json.date, base, rates };
}

// --- Crypto: CoinGecko simple price -----------------------------------------------------------------

/**
 * Prices of `ids` in `fiat` (upper case ISO code). Coins CoinGecko does not know are left
 * out of its answer; they come back as null here.
 */
export function validateCrypto(json, ids, fiat) {
  if (!isPlainObject(json)) return bad("response is not an object");
  const entries = Object.values(json);
  if (entries.length > 250) return bad("too many entries");
  // CoinGecko answers { "<coin id>": { ... } }; anything else is not a price list.
  if (!entries.every(isPlainObject)) return bad("an entry is not an object");
  const vs = fiat.toLowerCase();
  const prices = {};
  for (const id of ids) {
    const entry = Object.hasOwn(json, id) ? json[id] : undefined;
    if (entry === undefined) {
      prices[id] = null;
      continue;
    }
    if (!isPlainObject(entry)) return bad(`${id} is not an object`);
    const price = entry[vs];
    if (price === undefined) {
      prices[id] = null;
      continue;
    }
    if (!inRange(price, 0, 1e13)) return bad(`${id}.${vs}`);
    const change = entry[`${vs}_24h_change`];
    if (change !== undefined && change !== null && !inRange(change, -100, 1e6)) return bad(`${id}.${vs}_24h_change`);
    const updated = entry.last_updated_at;
    if (updated !== undefined && updated !== null && !(Number.isSafeInteger(updated) && updated > 1e9)) return bad(`${id}.last_updated_at`);
    prices[id] = { price, change: typeof change === "number" ? change : null, updatedAt: typeof updated === "number" ? updated * 1000 : null };
  }
  return { ok: true, prices };
}

// --- Stocks: Finnhub quote ---------------------------------------------------------------------------

/**
 * One Finnhub quote: { price, change, changePct, high, low, open, prevClose, time }.
 * Finnhub answers an unknown symbol with zeros; that gives { ok: true, quote: null }.
 */
export function validateQuote(json) {
  if (!isPlainObject(json)) return bad("response is not an object");
  if (json.c === 0 && (json.t === 0 || json.t === null || json.t === undefined)) return { ok: true, quote: null };
  if (!inRange(json.c, 1e-6, 1e8)) return bad("c");
  for (const key of ["h", "l", "o", "pc"]) if (!inRange(json[key], 0, 1e8)) return bad(key);
  for (const key of ["d", "dp"]) if (json[key] !== null && !inRange(json[key], -1e8, 1e8)) return bad(key);
  if (!Number.isSafeInteger(json.t) || json.t < 1e9) return bad("t");
  return {
    ok: true,
    quote: {
      price: json.c,
      change: json.d,
      changePct: json.dp,
      high: json.h,
      low: json.l,
      open: json.o,
      prevClose: json.pc,
      time: json.t * 1000,
    },
  };
}
