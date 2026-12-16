// Test fixtures shaped like the providers' responses. The numbers and stories are made up
// for the tests; only the structure follows the providers' documentation.

const pad = (n) => String(n).padStart(2, "0");

function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// --- Wikipedia featured feed ---------------------------------------------------------------

function wikiLink(lang, title) {
  const path = encodeURIComponent(title.replace(/ /g, "_"));
  return {
    type: "standard",
    title: title.replace(/ /g, "_"),
    displaytitle: `<span class="mw-page-title-main">${title}</span>`,
    titles: { canonical: title.replace(/ /g, "_"), normalized: title, display: `<span class="mw-page-title-main">${title}</span>` },
    content_urls: {
      desktop: { page: `https://${lang}.wikipedia.org/wiki/${path}`, revisions: `https://${lang}.wikipedia.org/wiki/${path}?action=history` },
      mobile: { page: `https://${lang}.m.wikipedia.org/wiki/${path}` },
    },
    extract: `Test extract about ${title}.`,
  };
}

const STORIES = {
  en: [
    ["<!--Dec 15--> The <a rel=\"mw:WikiLink\" href=\"./Test_Summit\" title=\"Test Summit\">Test Summit</a> on ocean research ends with a <b>joint statement</b> &amp; new targets.", ["Test Summit", "Ocean research"]],
    ["Astronomers report a <i>bright</i> comet visible from both hemispheres.", ["Comet Example"]],
    ["A new bridge opens between two islands after eight years of construction.", ["Island Bridge"]],
    ["Voters in a test country approve a constitutional referendum.", ["Test referendum", "Test country"]],
  ],
  sv: [
    ["<!--15 dec--> <a rel=\"mw:WikiLink\" href=\"./Testtoppmötet\">Testtoppmötet</a> om havsforskning avslutas med ett gemensamt uttalande.", ["Testtoppmötet"]],
    ["Astronomer rapporterar en ljusstark komet som syns från båda halvkloten.", ["Exempelkometen"]],
    ["En ny bro öppnar mellan två öar efter åtta års bygge.", ["Öbron"]],
  ],
};

export function newsResponse(lang = "en", { stories = STORIES[lang] } = {}) {
  return {
    tfa: { type: "standard", title: "Featured_article" },
    mostread: { date: "2026-12-15Z", articles: [] },
    news: stories.map(([story, titles]) => ({ links: titles.map((t) => wikiLink(lang, t)), story })),
    onthisday: [],
  };
}

// --- Open-Meteo forecast for several places ---------------------------------------------------

export function oneForecast(city, i = 0, { start = "2026-12-16", isDay, utcHour = 12 } = {}) {
  // Without an explicit value, day or night follows the sun's hour at this longitude.
  const solarHour = (((utcHour + city.lon / 15) % 24) + 24) % 24;
  isDay ??= solarHour >= 7 && solarHour < 16 ? 1 : 0;
  const days = Array.from({ length: 4 }, (_, d) => addDays(start, d));
  const base = Math.round((20 - Math.abs(city.lat) / 3) * 10) / 10;
  return {
    latitude: Math.round(city.lat * 100) / 100,
    longitude: Math.round(city.lon * 100) / 100,
    generationtime_ms: 0.3,
    utc_offset_seconds: 3600,
    timezone: city.tz,
    timezone_abbreviation: "GMT+1",
    elevation: 20,
    location_id: i,
    current_units: { time: "iso8601", interval: "seconds", temperature_2m: "°C", relative_humidity_2m: "%", weather_code: "wmo code", wind_speed_10m: "km/h", is_day: "" },
    current: { time: `${start}T12:00`, interval: 900, temperature_2m: base, relative_humidity_2m: 60 + (i % 4) * 8, weather_code: [0, 2, 3, 61, 71, 45, 95, 1, 80, 3][i % 10], wind_speed_10m: 8 + i * 2, is_day: isDay },
    daily_units: { time: "iso8601", weather_code: "wmo code", temperature_2m_max: "°C", temperature_2m_min: "°C", precipitation_probability_max: "%" },
    daily: {
      time: days,
      weather_code: [2, 61, 3, 0],
      temperature_2m_max: days.map((_, d) => Math.round((base + 2 - d) * 10) / 10),
      temperature_2m_min: days.map((_, d) => Math.round((base - 5 - d) * 10) / 10),
      precipitation_probability_max: [10, 70, 30, 0],
    },
  };
}

/** Builds the answer from the request URL, so it always matches the cities asked for. */
export function weatherFromUrl(url, options) {
  const params = new URL(url).searchParams;
  const lats = params.get("latitude").split(",").map(Number);
  const lons = params.get("longitude").split(",").map(Number);
  const list = lats.map((lat, i) => oneForecast({ lat, lon: lons[i], tz: "UTC" }, i, options));
  return list.length === 1 ? list[0] : list;
}

// --- Open-Meteo geocoding -----------------------------------------------------------------------

export const PLACES = {
  reykjavik: { id: 3413829, name: "Reykjavík", latitude: 64.13548, longitude: -21.89541, country_code: "IS", admin1: "Capital Region", timezone: "Atlantic/Reykjavik", country: "Iceland" },
  kathmandu: { id: 1283240, name: "Kathmandu", latitude: 27.70169, longitude: 85.3206, country_code: "NP", admin1: "Bagmati", timezone: "Asia/Kathmandu", country: "Nepal" },
  noZone: { id: 999, name: "Nowhere", latitude: 1, longitude: 1, country_code: "XX", country: "Test" },
};

export function geocodingResponse(results) {
  return results === undefined ? { generationtime_ms: 0.4 } : { results, generationtime_ms: 0.4 };
}

// --- Frankfurter (ECB) ------------------------------------------------------------------------------

// Made-up units per 1 EUR, for tests only.
const PER_EUR = { AUD: 1.62, BRL: 6.3, CAD: 1.47, CHF: 0.94, CNY: 7.6, CZK: 25.1, DKK: 7.46, GBP: 0.84, HKD: 8.2, HUF: 405, IDR: 17000, ILS: 3.9, INR: 89, ISK: 145, JPY: 160, KRW: 1500, MXN: 21, MYR: 4.7, NOK: 11.7, NZD: 1.8, PHP: 61, PLN: 4.25, RON: 4.97, SEK: 11.5, SGD: 1.41, THB: 36, TRY: 36.5, USD: 1.05, ZAR: 19.3, EUR: 1 };

export function ratesResponse(base = "SEK", { date = "2026-12-15", drop = [] } = {}) {
  const rates = {};
  for (const [code, perEur] of Object.entries(PER_EUR)) {
    if (code === base || drop.includes(code)) continue;
    rates[code] = Number((perEur / PER_EUR[base]).toPrecision(6));
  }
  return { amount: 1.0, base, date, rates };
}

export const TEST_PER_EUR = PER_EUR;

// --- CoinGecko simple price -----------------------------------------------------------------------------

const COIN_EUR = { bitcoin: 82000, ethereum: 3100, solana: 140, ripple: 2.1, cardano: 0.62, dogecoin: 0.11, litecoin: 75, near: 2.4 };

export function cryptoFromUrl(url) {
  const params = new URL(url).searchParams;
  const ids = params.get("ids").split(",");
  const vs = params.get("vs_currencies");
  const factor = PER_EUR[vs.toUpperCase()] ?? 1;
  const out = {};
  ids.forEach((id, i) => {
    if (!(id in COIN_EUR)) return;
    out[id] = { [vs]: Number((COIN_EUR[id] * factor).toPrecision(7)), [`${vs}_24h_change`]: [-2.345, 1.234, 0, 4.5, -0.75, 12.1, 0.3, -1][i % 8], last_updated_at: Math.floor(Date.UTC(2026, 11, 16, 11, 58) / 1000) };
  });
  return out;
}

// --- Finnhub quote ---------------------------------------------------------------------------------------------

const QUOTES = { AAPL: 231.45, MSFT: 418.2, NVDA: 141.07, GOOGL: 178.9, AMZN: 205.33, TSLA: 412.5, "BRK.B": 470.1 };

export function quoteResponse(symbol) {
  const c = QUOTES[symbol];
  if (c === undefined) return { c: 0, d: null, dp: null, h: 0, l: 0, o: 0, pc: 0, t: 0 };
  const pc = Math.round(c * 0.99 * 100) / 100;
  return { c, d: Math.round((c - pc) * 100) / 100, dp: Math.round(((c - pc) / pc) * 10000) / 100, h: c + 2, l: c - 3, o: pc + 0.5, pc, t: Math.floor(Date.UTC(2026, 11, 15, 21, 0) / 1000) };
}

export function addDaysIso(date, n) {
  return addDays(date, n);
}

export { pad };
