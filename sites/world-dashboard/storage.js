// What the page keeps in the browser, and how stored data is read back. Pure: the actual
// localStorage / sessionStorage calls live in app.js, wrapped in try/catch. Everything read
// back is untrusted: it is validated against allowlists, patterns and bounds, and anything
// unusable is dropped (the caller backs up the original before it is overwritten).

import { isValidTimeZone } from "./time.js?v=4876d2fb0e";

export const NS = "sites.world-dashboard";
export const KEYS = Object.freeze({
  settings: `${NS}.settings.v1`,
  backup: `${NS}.settings.backup`,
  lang: `${NS}.lang`,
  live: `${NS}.live`,
  stockKey: `${NS}.finnhub-key`,
  cache: (widget) => `${NS}.cache.${widget}`,
});

export const LIMITS = Object.freeze({ cities: 16, currencies: 20, coins: 15, stocks: 15, name: 80, raw: 50_000, cache: 300_000 });

// Currencies with a euro foreign exchange reference rate from the European Central Bank,
// December 2026 (the lev left the list when Bulgaria joined the euro on 1 January 2026).
// The rate table still shows "no ECB rate" for any of these that a response lacks.
export const ECB_CURRENCIES = Object.freeze([
  "AUD", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "EUR", "GBP", "HKD", "HUF", "IDR", "ILS", "INR", "ISK",
  "JPY", "KRW", "MXN", "MYR", "NOK", "NZD", "PHP", "PLN", "RON", "SEK", "SGD", "THB", "TRY", "USD", "ZAR",
]);

// CoinGecko API ids of well-known coins, offered in the picker. Other ids can be typed in.
export const COINS = Object.freeze({
  bitcoin: { symbol: "BTC", name: "Bitcoin" },
  ethereum: { symbol: "ETH", name: "Ethereum" },
  tether: { symbol: "USDT", name: "Tether" },
  binancecoin: { symbol: "BNB", name: "BNB" },
  solana: { symbol: "SOL", name: "Solana" },
  ripple: { symbol: "XRP", name: "XRP" },
  "usd-coin": { symbol: "USDC", name: "USDC" },
  cardano: { symbol: "ADA", name: "Cardano" },
  dogecoin: { symbol: "DOGE", name: "Dogecoin" },
  tron: { symbol: "TRX", name: "TRON" },
  "avalanche-2": { symbol: "AVAX", name: "Avalanche" },
  polkadot: { symbol: "DOT", name: "Polkadot" },
  chainlink: { symbol: "LINK", name: "Chainlink" },
  litecoin: { symbol: "LTC", name: "Litecoin" },
  "bitcoin-cash": { symbol: "BCH", name: "Bitcoin Cash" },
  stellar: { symbol: "XLM", name: "Stellar" },
  monero: { symbol: "XMR", name: "Monero" },
  cosmos: { symbol: "ATOM", name: "Cosmos Hub" },
  "shiba-inu": { symbol: "SHIB", name: "Shiba Inu" },
  uniswap: { symbol: "UNI", name: "Uniswap" },
});

export const DEFAULT_CITIES = Object.freeze([
  { id: "stockholm", name: "Stockholm", country: "Sweden", cc: "SE", lat: 59.3293, lon: 18.0686, tz: "Europe/Stockholm" },
  { id: "london", name: "London", country: "United Kingdom", cc: "GB", lat: 51.5074, lon: -0.1278, tz: "Europe/London" },
  { id: "new-york", name: "New York", country: "United States", cc: "US", lat: 40.7128, lon: -74.006, tz: "America/New_York" },
  { id: "los-angeles", name: "Los Angeles", country: "United States", cc: "US", lat: 34.0522, lon: -118.2437, tz: "America/Los_Angeles" },
  { id: "sao-paulo", name: "São Paulo", country: "Brazil", cc: "BR", lat: -23.5505, lon: -46.6333, tz: "America/Sao_Paulo" },
  { id: "johannesburg", name: "Johannesburg", country: "South Africa", cc: "ZA", lat: -26.2041, lon: 28.0473, tz: "Africa/Johannesburg" },
  { id: "dubai", name: "Dubai", country: "United Arab Emirates", cc: "AE", lat: 25.2048, lon: 55.2708, tz: "Asia/Dubai" },
  { id: "mumbai", name: "Mumbai", country: "India", cc: "IN", lat: 19.076, lon: 72.8777, tz: "Asia/Kolkata" },
  { id: "tokyo", name: "Tokyo", country: "Japan", cc: "JP", lat: 35.6762, lon: 139.6503, tz: "Asia/Tokyo" },
  { id: "sydney", name: "Sydney", country: "Australia", cc: "AU", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney" },
]);

export const WIDGETS = Object.freeze(["news", "weather", "rates", "crypto", "stocks"]);
export const TEMP_UNITS = Object.freeze(["c", "f"]);
export const WIND_CHOICES = Object.freeze(["kmh", "ms", "mph"]);

export function defaultSettings() {
  return {
    cities: DEFAULT_CITIES.map((c) => ({ ...c })),
    base: "SEK",
    currencies: ["USD", "EUR", "GBP", "NOK", "DKK", "JPY", "CHF", "CNY"],
    coins: ["bitcoin", "ethereum", "solana", "ripple", "cardano", "dogecoin"],
    stocks: ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "TSLA"],
    temp: "c",
    wind: "kmh",
    widgets: Object.fromEntries(WIDGETS.map((w) => [w, true])),
  };
}

// --- Validation of single values ------------------------------------------------------

// C0/C1 control characters and Unicode bidirectional overrides/isolates.
const UNSAFE_CHARS_RE = /[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g;

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A trimmed, single-line string of at most `max` characters, or null. */
export function cleanText(value, max) {
  if (typeof value !== "string") return null;
  const text = value.replace(UNSAFE_CHARS_RE, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : text;
}

const inRange = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

export const CURRENCY_RE = /^[A-Z]{3}$/;
export const COIN_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+){0,7}$/;
// Ticker symbols as Finnhub lists them: letters, digits and . - : (e.g. BRK.B, VOLV-B.ST).
export const STOCK_RE = /^[A-Z0-9](?:[A-Z0-9.:-]{0,14})$/;
export const CITY_ID_RE = /^[a-z0-9-]{1,40}$/;
const API_KEY_RE = /^[A-Za-z0-9_-]{8,128}$/;

export const isEcbCurrency = (code) => typeof code === "string" && ECB_CURRENCIES.includes(code);
export const isCoinId = (id) => typeof id === "string" && id.length <= 64 && COIN_ID_RE.test(id);
export const isStockSymbol = (s) => typeof s === "string" && STOCK_RE.test(s);
export const isApiKey = (k) => typeof k === "string" && API_KEY_RE.test(k);

/** Upper-cases and trims what a person typed as a ticker; null when it is not a valid symbol. */
export function normalizeStockSymbol(text) {
  if (typeof text !== "string") return null;
  const symbol = text.trim().toUpperCase();
  return isStockSymbol(symbol) ? symbol : null;
}

/** Lower-cases and trims a typed CoinGecko id; null when it is not a valid id. */
export function normalizeCoinId(text) {
  if (typeof text !== "string") return null;
  const id = text.trim().toLowerCase();
  return isCoinId(id) ? id : null;
}

/** Display label of a coin id: its symbol for known coins, else the id itself. */
export function coinLabel(id) {
  return Object.hasOwn(COINS, id) ? COINS[id] : { symbol: id.toUpperCase().slice(0, 12), name: id };
}

/** A stored or geocoded city, or null when any field is unusable. */
export function normalizeCity(raw) {
  if (!isPlainObject(raw)) return null;
  const id = typeof raw.id === "string" && CITY_ID_RE.test(raw.id) ? raw.id : null;
  const name = cleanText(raw.name, LIMITS.name);
  if (!id || !name) return null;
  if (!inRange(raw.lat, -90, 90) || !inRange(raw.lon, -180, 180)) return null;
  if (!isValidTimeZone(raw.tz)) return null;
  const cc = typeof raw.cc === "string" && /^[A-Z]{2}$/.test(raw.cc) ? raw.cc : null;
  return { id, name, country: cleanText(raw.country, LIMITS.name), cc, lat: raw.lat, lon: raw.lon, tz: raw.tz };
}

export function sameCity(a, b) {
  return a.id === b.id || (Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01);
}

// Keeps the valid, unique entries of a stored list, up to `max`. Counts what was dropped.
function cleanList(list, check, max, same = (a, b) => a === b) {
  if (!Array.isArray(list)) return { items: null, dropped: 1 };
  const items = [];
  let dropped = 0;
  for (const entry of list) {
    const item = check(entry);
    if (item === null || items.some((x) => same(x, item)) || items.length >= max) dropped += 1;
    else items.push(item);
  }
  return { items, dropped };
}

// --- Settings ---------------------------------------------------------------------------

/**
 * Reads stored settings. Returns { settings, status, dropped }:
 *   status "empty"    nothing stored: defaults
 *   status "ok"       everything valid
 *   status "partial"  some entries were unusable and dropped (`dropped` counts them)
 *   status "corrupt"  not readable at all: defaults
 */
export function parseSettings(raw) {
  const defaults = defaultSettings();
  if (raw === null || raw === undefined) return { settings: defaults, status: "empty", dropped: 0 };
  if (typeof raw !== "string" || raw.length > LIMITS.raw) return { settings: defaults, status: "corrupt", dropped: 0 };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { settings: defaults, status: "corrupt", dropped: 0 };
  }
  if (!isPlainObject(data) || data.v !== 1) return { settings: defaults, status: "corrupt", dropped: 0 };

  let dropped = 0;
  const settings = { ...defaults };

  const cities = cleanList(data.cities, normalizeCity, LIMITS.cities, sameCity);
  dropped += cities.dropped;
  if (cities.items) settings.cities = cities.items;

  if (isEcbCurrency(data.base)) settings.base = data.base;
  else dropped += 1;

  const currencies = cleanList(data.currencies, (c) => (isEcbCurrency(c) ? c : null), LIMITS.currencies);
  dropped += currencies.dropped;
  if (currencies.items) settings.currencies = currencies.items;

  const coins = cleanList(data.coins, (c) => (isCoinId(c) ? c : null), LIMITS.coins);
  dropped += coins.dropped;
  if (coins.items) settings.coins = coins.items;

  const stocks = cleanList(data.stocks, (s) => (isStockSymbol(s) ? s : null), LIMITS.stocks);
  dropped += stocks.dropped;
  if (stocks.items) settings.stocks = stocks.items;

  if (TEMP_UNITS.includes(data.temp)) settings.temp = data.temp;
  else dropped += 1;
  if (WIND_CHOICES.includes(data.wind)) settings.wind = data.wind;
  else dropped += 1;

  if (isPlainObject(data.widgets)) {
    settings.widgets = Object.fromEntries(WIDGETS.map((w) => [w, typeof data.widgets[w] === "boolean" ? data.widgets[w] : true]));
    dropped += WIDGETS.filter((w) => typeof data.widgets[w] !== "boolean").length;
  } else dropped += 1;

  return { settings, status: dropped ? "partial" : "ok", dropped };
}

export function serializeSettings(s) {
  return JSON.stringify({
    v: 1,
    cities: s.cities.map(({ id, name, country, cc, lat, lon, tz }) => ({ id, name, country, cc, lat, lon, tz })),
    base: s.base,
    currencies: s.currencies,
    coins: s.coins,
    stocks: s.stocks,
    temp: s.temp,
    wind: s.wind,
    widgets: s.widgets,
  });
}

// --- List editing (pure helpers used by the settings dialog) ------------------------------

/** Moves item `index` by `delta` places; returns a new array (unchanged when out of range). */
export function move(list, index, delta) {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list.slice();
  const copy = list.slice();
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

/** Appends an item unless it is already there or the list is full. Returns { list, added, reason }. */
export function addUnique(list, item, max, same = (a, b) => a === b) {
  if (list.some((x) => same(x, item))) return { list, added: false, reason: "duplicate" };
  if (list.length >= max) return { list, added: false, reason: "full" };
  return { list: [...list, item], added: true, reason: null };
}

// --- Other stored values ------------------------------------------------------------------

/** Live data loads at once; only an explicit "off" (set under Customise) turns it off. */
export function parseLive(raw) {
  return raw !== "off";
}

/**
 * A cached API response: { savedAt, key, body } or null. `key` identifies the request
 * (for example the list of coins and the currency), so a cache made for other settings is
 * never shown. The body is the provider's own JSON and is validated again before use.
 */
export function parseCache(raw, nowMs) {
  if (typeof raw !== "string" || raw.length > LIMITS.cache) return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainObject(data) || data.v !== 1) return null;
  if (!Number.isFinite(data.savedAt) || data.savedAt <= 0 || data.savedAt > nowMs + 60_000) return null;
  if (typeof data.key !== "string" || data.key.length > 2000) return null;
  if (data.body === undefined) return null;
  return { savedAt: data.savedAt, key: data.key, body: data.body };
}

export function serializeCache(key, body, savedAt) {
  const text = JSON.stringify({ v: 1, savedAt, key, body });
  return text.length <= LIMITS.cache ? text : null;
}
