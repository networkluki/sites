import { expect, test } from "@playwright/test";
import { ApiError, CURRENT_VARS, DAILY_VARS, HOURLY_VARS, fetchJson, forecastUrl, geocodingUrl, normalizeQuery } from "../api.js";
import { buildChart, chartWidthFor, linePath, niceRange, summarize } from "../chart.js";
import { KEYS, MAX_RECENT, addRecent, parseRecent, parseUnits, serializeRecent } from "../storage.js";
import {
  compass,
  convertTemp,
  convertWind,
  formatCoords,
  formatDay,
  formatOffset,
  formatPrecip,
  formatTemp,
  formatWind,
  localTimeAt,
  placeArea,
} from "../units.js";
import { cleanText, nextHours, normalizePlace, validateForecast, validateGeocoding } from "../validate.js";
import { WMO_CODES, describeWeather, iconKind } from "../wmo.js";
import { PLACES, forecastResponse, geocodingResponse } from "./fixtures.mjs";

const URL_PATH = "/sites/weather/";
const GEO = "https://geocoding-api.open-meteo.com";
const API = "https://api.open-meteo.com";
const MINUS = String.fromCharCode(0x2212);
const clone = (value) => JSON.parse(JSON.stringify(value));

// --- Unit tests (no browser) ------------------------------------------------

test.describe("WMO codes", () => {
  test("every code in Open-Meteo's table has a description and an icon", () => {
    const documented = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 97, 99];
    expect(Object.keys(WMO_CODES).map(Number)).toEqual(documented);
    for (const code of documented) {
      expect(describeWeather(code)).not.toMatch(/Unknown/);
      expect(iconKind(code, true).kind).not.toBe("unknown");
    }
    expect(describeWeather(63)).toBe("Moderate rain");
    expect(describeWeather(96)).toBe("Thunderstorm with slight hail");
  });

  test("unknown codes are labelled, night swaps the sun for the moon", () => {
    expect(describeWeather(42)).toBe("Unknown conditions (code 42)");
    expect(describeWeather(150)).toBe("Unknown conditions");
    expect(describeWeather("constructor")).toBe("Unknown conditions");
    expect(iconKind(42).kind).toBe("unknown");
    expect(iconKind(0, false)).toEqual({ kind: "clear", night: true });
    expect(iconKind(3, false)).toEqual({ kind: "overcast", night: false });
    expect(iconKind(95, true).kind).toBe("thunder");
  });
});

test.describe("units and formatting", () => {
  test("temperature and wind conversions", () => {
    expect(convertTemp(0, "f")).toBe(32);
    expect(convertTemp(100, "f")).toBe(212);
    expect(convertTemp(-40, "f")).toBe(-40);
    expect(convertTemp(21, "c")).toBe(21);
    expect(convertWind(36, "ms")).toBeCloseTo(10, 10);
    expect(convertWind(1.609344, "mph")).toBeCloseTo(1, 10);
    expect(convertWind(100, "mph")).toBeCloseTo(62.137, 3);
    expect(convertWind(12, "kmh")).toBe(12);
  });

  test("formatting rounds, uses a real minus sign and never shows -0", () => {
    expect(formatTemp(15.4, "c")).toBe("15 °C");
    expect(formatTemp(15.4, "f")).toBe("60 °F");
    expect(formatTemp(-3.6, "c")).toBe(`${MINUS}4 °C`);
    expect(formatTemp(-0.3, "c")).toBe("0 °C");
    expect(formatTemp(6.2, "c", { withUnit: false })).toBe("6°");
    expect(formatTemp(NaN, "c")).toBe("–");
    expect(formatWind(18, "kmh")).toBe("18 km/h");
    expect(formatWind(18, "ms")).toBe("5.0 m/s");
    expect(formatWind(72, "ms")).toBe("20 m/s");
    expect(formatWind(18, "mph")).toBe("11 mph");
    expect(formatPrecip(0)).toBe("0 mm");
    expect(formatPrecip(0.04)).toBe("0 mm");
    expect(formatPrecip(1.25)).toBe("1.3 mm");
    expect(formatPrecip(12.3)).toBe("12 mm");
  });

  test("compass points, dates, coordinates and offsets", () => {
    expect([0, 11.2, 11.3, 90, 180, 225, 315, 359, -90, 720].map(compass)).toEqual(["N", "N", "NNE", "E", "S", "SW", "NW", "N", "W", "N"]);
    expect(formatDay("2026-12-12")).toBe("Sat 12 Dec");
    expect(formatDay("2027-01-01")).toBe("Fri 1 Jan");
    expect(formatCoords(38.7167, -9.1333)).toBe("38.72° N, 9.13° W");
    expect(formatCoords(-33.87, 151.21)).toBe("33.87° S, 151.21° E");
    expect(formatOffset(0)).toBe("UTC+00:00");
    expect(formatOffset(19800)).toBe("UTC+05:30");
    expect(formatOffset(-36000)).toBe(`UTC${MINUS}10:00`);
    expect(placeArea({ name: "Porto", admin1: "Porto", country: "Portugal" })).toBe("Portugal");
  });

  test("local time uses the IANA zone, or the offset when the zone is unknown", () => {
    const now = new Date(Date.UTC(2026, 11, 12, 14, 5)); // a Saturday
    expect(localTimeAt("Europe/Lisbon", 0, now)).toBe("Sat 14:05");
    expect(localTimeAt("Asia/Tokyo", 32400, now)).toBe("Sat 23:05");
    expect(localTimeAt("Not/AZone", 3600, now)).toBe("Sat 15:05");
    expect(localTimeAt(null, -36000, now)).toBe("Sat 04:05");
  });
});

test.describe("response validation", () => {
  test("geocoding: valid results, no results, malformed responses", () => {
    const ok = validateGeocoding(geocodingResponse([PLACES.lisbon, PLACES.porto]));
    expect(ok.ok).toBe(true);
    expect(ok.places.map((p) => p.name)).toEqual(["Lisbon", "Porto"]);
    expect(ok.places[0]).toEqual({ id: 1001, name: "Lisbon", admin1: "Lisbon", country: "Portugal", countryCode: "PT", latitude: 38.7167, longitude: -9.1333, timezone: "Europe/Lisbon" });

    expect(validateGeocoding(geocodingResponse(undefined))).toEqual({ ok: true, places: [] });
    expect(validateGeocoding(geocodingResponse([]))).toEqual({ ok: true, places: [] });
    for (const bad of [null, "results", [], 42, { results: "nope" }, { results: {} }, { results: [{ name: "x" }] }, { results: Array(101).fill(PLACES.lisbon) }]) {
      expect(validateGeocoding(bad).ok, JSON.stringify(bad)?.slice(0, 40)).toBe(false);
    }
    // Invalid entries are dropped, valid ones kept.
    const mixed = validateGeocoding(geocodingResponse([{ ...PLACES.lisbon, latitude: 123 }, { ...PLACES.porto, longitude: "8" }, PLACES.springfieldIl, { ...PLACES.porto, name: "   " }]));
    expect(mixed.places.map((p) => p.admin1)).toEqual(["Illinois"]);
  });

  test("place strings are cleaned but HTML is kept as plain text for rendering", () => {
    const dirty = normalizePlace({ ...PLACES.lisbon, name: "  Evil\u0000\nTown <b>x</b>  ", admin1: "a".repeat(500), country_code: "pt", timezone: "../etc" });
    expect(dirty.name).toBe("Evil Town <b>x</b>");
    expect(Array.from(dirty.admin1)).toHaveLength(120);
    expect(dirty.countryCode).toBeNull();
    expect(dirty.timezone).toBeNull();
    expect(cleanText(`a${String.fromCharCode(0x202e)}b`, 10)).toBe("a b");
    expect(cleanText(42, 10)).toBeNull();
  });

  test("forecast: a complete response is accepted and normalised", () => {
    const result = validateForecast(forecastResponse());
    expect(result.ok).toBe(true);
    expect(result.data.current).toMatchObject({ temperature: 15.4, apparent: 14.1, humidity: 72, code: 2, windSpeed: 18, windDirection: 315, isDay: true, interval: 900 });
    expect(result.data.hourly.time).toHaveLength(168);
    expect(result.data.daily.max).toHaveLength(7);
    expect(result.data.timezone).toBe("Europe/Lisbon");
    // Gaps (null) in hourly and daily series are allowed.
    const gappy = forecastResponse();
    gappy.hourly.temperature_2m[20] = null;
    gappy.daily.precipitation_probability_max[3] = null;
    gappy.daily.sunrise[0] = null;
    expect(validateForecast(gappy).ok).toBe(true);
  });

  const mutations = {
    "not an object": () => ({ replace: [] }),
    "missing current": (r) => delete r.current,
    "temperature out of range": (r) => (r.current.temperature_2m = 999),
    "temperature as a string": (r) => (r.current.temperature_2m = "15"),
    "null current value": (r) => (r.current.relative_humidity_2m = null),
    "humidity above 100": (r) => (r.current.relative_humidity_2m = 140),
    "negative wind": (r) => (r.current.wind_speed_10m = -1),
    "weather code out of range": (r) => (r.current.weather_code = 150),
    "fractional weather code": (r) => (r.current.weather_code = 2.5),
    "is_day not 0 or 1": (r) => (r.current.is_day = true),
    "wrong temperature unit": (r) => (r.current_units.temperature_2m = "°F"),
    "wrong wind unit": (r) => (r.current_units.wind_speed_10m = "mph"),
    "missing units": (r) => delete r.hourly_units,
    "bad current time": (r) => (r.current.time = "yesterday"),
    "hourly arrays of different length": (r) => r.hourly.temperature_2m.pop(),
    "hourly times out of order": (r) => ([r.hourly.time[3], r.hourly.time[4]] = [r.hourly.time[4], r.hourly.time[3]]),
    "too few hours": (r) => (r.hourly.time = r.hourly.time.slice(0, 10)),
    "probability above 100": (r) => (r.hourly.precipitation_probability[5] = 101),
    "daily min above max": (r) => (r.daily.temperature_2m_min[2] = 30),
    "daily date malformed": (r) => (r.daily.time[1] = "2026-13-01"),
    "time zone with spaces": (r) => (r.timezone = "Europe/Lis bon"),
    "absurd utc offset": (r) => (r.utc_offset_seconds = 999999),
    "latitude out of range": (r) => (r.latitude = 91),
  };
  for (const [name, mutate] of Object.entries(mutations)) {
    test(`forecast: rejects ${name}`, () => {
      const response = forecastResponse();
      const changed = mutate(response);
      const result = validateForecast(changed && changed.replace ? changed.replace : response);
      expect(result.ok).toBe(false);
      expect(typeof result.error).toBe("string");
    });
  }

  test("the next 24 hours start at the current hour", () => {
    const data = validateForecast(forecastResponse()).data;
    const hours = nextHours(data.hourly, data.current.time);
    expect(hours).toHaveLength(24);
    expect(hours[0].time).toBe("2026-12-12T14:00");
    expect(hours[23].time).toBe("2026-12-13T13:00");
    expect(nextHours(data.hourly, "2030-01-01T00:00")).toEqual([]);
  });
});

test.describe("chart geometry", () => {
  test("nice ranges and gapped paths", () => {
    expect(niceRange(3.2, 9.8)).toEqual({ lo: 2, hi: 10, step: 2 });
    expect(niceRange(5, 5, 4)).toEqual({ lo: 3, hi: 7, step: 1 });
    expect(niceRange(-12, 31).step).toBe(20);
    expect(linePath([{ x: 0, y: 1 }, { x: 10, y: 2 }, { x: 20, y: null }, { x: 30, y: 4 }, { x: 40, y: 5 }])).toBe("M0 1 L10 2 M30 4 L40 5");
    expect(linePath([{ x: 0, y: null }])).toBe("");
  });

  test("points and bars stay inside the plot and scale with the data", () => {
    const data = validateForecast(forecastResponse()).data;
    const hours = nextHours(data.hourly, data.current.time);
    const chart = buildChart(hours, "c");
    expect(chart.points).toHaveLength(24);
    for (const p of chart.points) {
      expect(p.x).toBeGreaterThan(chart.plot.left);
      expect(p.x).toBeLessThan(chart.plot.right);
      expect(p.y).toBeGreaterThanOrEqual(chart.plot.top);
      expect(p.y).toBeLessThanOrEqual(chart.plot.bottom);
    }
    // Hotter hours sit higher (smaller y).
    const hottest = hours.reduce((best, h, i) => (h.temperature > hours[best].temperature ? i : best), 0);
    expect(Math.min(...chart.points.map((p) => p.y))).toBe(chart.points[hottest].y);
    // The wettest hour gets the tallest bar; dry hours get none.
    const tallest = chart.bars.reduce((best, b, i) => (b.height > chart.bars[best].height ? i : best), 0);
    expect(hours[tallest].precipitation).toBe(1.2);
    expect(chart.bars[0].height).toBe(0);
    expect(chart.path.startsWith("M")).toBe(true);
    expect(chart.xTicks.map((t) => t.label).slice(0, 3)).toEqual(["14:00", "17:00", "20:00"]);
    // Fahrenheit changes the scale, not the shape.
    const f = buildChart(hours, "f");
    expect(f.range.hi).toBeGreaterThan(chart.range.hi);
    // Narrow charts keep one unit per pixel and label every six hours.
    const narrow = buildChart(hours, "c", { width: chartWidthFor(330) });
    expect(narrow.width).toBe(330);
    expect(narrow.xTicks.map((t) => t.label)).toEqual(["14:00", "20:00", "02:00", "08:00"]);
    expect(Math.max(...narrow.points.map((p) => p.x))).toBeLessThan(narrow.plot.right);
    expect(chartWidthFor(2000)).toBe(720);
    expect(chartWidthFor(0)).toBe(720);
  });

  test("summaries describe the range and the rain", () => {
    const data = validateForecast(forecastResponse()).data;
    const hours = nextHours(data.hourly, data.current.time);
    const text = summarize(hours, "c");
    expect(text).toContain("Over the next 24 hours the temperature ranges from");
    expect(text).toContain("Precipitation totals 1.9 mm, heaviest at 18:00 (1.2 mm).");
    expect(text).toContain("The highest chance of precipitation is 70% at 18:00.");
    const dry = hours.map((h) => ({ ...h, precipitation: 0, probability: 0 }));
    expect(summarize(dry, "c")).toContain("No measurable precipitation is expected.");
    expect(summarize([], "c")).toBe("No hourly forecast is available.");
  });
});

test.describe("API helpers", () => {
  test("URLs use the documented endpoints and parameters", () => {
    const search = new URL(geocodingUrl("São Paulo & <x>"));
    expect(search.origin + search.pathname).toBe(`${GEO}/v1/search`);
    expect(search.searchParams.get("name")).toBe("São Paulo & <x>");
    expect(search.searchParams.get("count")).toBe("8");
    expect(search.searchParams.get("format")).toBe("json");
    const forecast = new URL(forecastUrl(38.716712, -9.133333));
    expect(forecast.origin + forecast.pathname).toBe(`${API}/v1/forecast`);
    expect(forecast.searchParams.get("latitude")).toBe("38.7167");
    expect(forecast.searchParams.get("longitude")).toBe("-9.1333");
    expect(forecast.searchParams.get("current")).toBe(CURRENT_VARS.join(","));
    expect(forecast.searchParams.get("hourly")).toBe(HOURLY_VARS.join(","));
    expect(forecast.searchParams.get("daily")).toBe(DAILY_VARS.join(","));
    expect(forecast.searchParams.get("timezone")).toBe("auto");
    expect(forecast.searchParams.get("wind_speed_unit")).toBe("kmh");
    expect(normalizeQuery("  a  ")).toBeNull();
    expect(normalizeQuery(" New   York ")).toBe("New York");
    expect(normalizeQuery("x".repeat(101))).toBeNull();
  });

  const jsonResponse = (body, init = {}) =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8" }, ...init });

  test("fetchJson classifies failures", async () => {
    await expect(fetchJson("https://x.test/", { fetchImpl: async () => jsonResponse({ a: 1 }) })).resolves.toEqual({ a: 1 });

    const http = await fetchJson("https://x.test/", { fetchImpl: async () => jsonResponse({ error: true, reason: "Latitude must be in range of -90 to 90°." }, { status: 400 }) }).catch((e) => e);
    expect(http).toBeInstanceOf(ApiError);
    expect([http.kind, http.status, http.reason]).toEqual(["http", 400, "Latitude must be in range of -90 to 90°."]);

    const server = await fetchJson("https://x.test/", { fetchImpl: async () => new Response("<html>oops</html>", { status: 502 }) }).catch((e) => e);
    expect([server.kind, server.status, server.reason]).toEqual(["http", 502, null]);

    const broken = await fetchJson("https://x.test/", { fetchImpl: async () => jsonResponse("{not json") }).catch((e) => e);
    expect(broken.kind).toBe("bad-data");

    const html = await fetchJson("https://x.test/", { fetchImpl: async () => new Response("{}", { headers: { "content-type": "text/html" } }) }).catch((e) => e);
    expect(html.kind).toBe("bad-data");

    const offline = await fetchJson("https://x.test/", { fetchImpl: async () => { throw new TypeError("Failed to fetch"); } }).catch((e) => e);
    expect(offline.kind).toBe("network");
  });

  // A fetch that never answers but honours abort signals, like a hung server.
  const hangingFetch = (url, { signal }) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));

  test("fetchJson times out and can be cancelled", async () => {
    const started = Date.now();
    const timeout = await fetchJson("https://x.test/", { timeoutMs: 50, fetchImpl: hangingFetch }).catch((e) => e);
    expect(timeout.kind).toBe("timeout");
    expect(Date.now() - started).toBeLessThan(2000);

    const controller = new AbortController();
    const pending = fetchJson("https://x.test/", { signal: controller.signal, fetchImpl: hangingFetch }).catch((e) => e);
    controller.abort();
    expect((await pending).kind).toBe("aborted");
  });
});

test.describe("storage", () => {
  test("units fall back to defaults when invalid", () => {
    expect(parseUnits(null)).toEqual({ temp: "c", wind: "kmh" });
    expect(parseUnits("{bad")).toEqual({ temp: "c", wind: "kmh" });
    expect(parseUnits('{"temp":"f","wind":"mph"}')).toEqual({ temp: "f", wind: "mph" });
    expect(parseUnits('{"temp":"kelvin","wind":"__proto__"}')).toEqual({ temp: "c", wind: "kmh" });
  });

  test("recent places are validated, de-duplicated and capped", () => {
    const toPlace = (raw) => ({ ...normalizePlace(raw), kind: "search" });
    const lisbon = toPlace(PLACES.lisbon);
    const porto = toPlace(PLACES.porto);
    const stored = JSON.parse(serializeRecent([lisbon, porto]));
    stored.places.push({ name: "<script>", latitude: 999, longitude: 0 }, "junk", { ...stored.places[0] });
    const parsed = parseRecent(JSON.stringify(stored));
    expect(parsed.places.map((p) => p.name)).toEqual(["Lisbon", "Porto"]);
    expect(parsed.dropped).toBe(3);
    expect(parseRecent("{nope")).toEqual({ places: [], dropped: 1 });
    expect(parseRecent(JSON.stringify({ version: 2, places: [] })).places).toEqual([]);
    expect(parseRecent(null)).toEqual({ places: [], dropped: 0 });

    let list = [];
    for (const raw of Object.values(PLACES)) list = addRecent(list, toPlace(raw));
    list = addRecent(list, toPlace({ ...PLACES.lisbon, id: 9999, latitude: 1, longitude: 1, name: "Sixth" }));
    expect(list).toHaveLength(MAX_RECENT);
    expect(list[0].name).toBe("Sixth");
    list = addRecent(list, toPlace(PLACES.porto));
    expect(list[0].name).toBe("Porto");
    expect(list.filter((p) => p.name === "Porto")).toHaveLength(1);
  });
});

// --- Page tests (mocked network) ---------------------------------------------

async function mockApis(page, { search = () => geocodingResponse([PLACES.lisbon, PLACES.porto]), forecast = () => forecastResponse() } = {}) {
  const calls = { search: [], forecast: [] };
  const fulfill = (route, body, status = 200) =>
    route.fulfill({ status, contentType: "application/json; charset=utf-8", headers: { "access-control-allow-origin": "*" }, body: typeof body === "string" ? body : JSON.stringify(body) });
  await page.route(`${GEO}/**`, async (route) => {
    const url = new URL(route.request().url());
    calls.search.push(url);
    const result = await search(url, route);
    if (result === "handled") return;
    if (result && result.status) return fulfill(route, result.body, result.status);
    return fulfill(route, result);
  });
  await page.route(`${API}/**`, async (route) => {
    const url = new URL(route.request().url());
    calls.forecast.push(url);
    const result = await forecast(url, route);
    if (result === "handled") return;
    if (result && result.status) return fulfill(route, result.body, result.status);
    return fulfill(route, result);
  });
  return calls;
}

async function searchAndPick(page, query, optionName) {
  await page.getByRole("combobox", { name: "Search a place" }).fill(query);
  await page.getByRole("option", { name: optionName }).click();
}

test.describe("page", () => {
  let requests = [];
  let problems = [];
  test.beforeEach(async ({ page }) => {
    requests = [];
    problems = [];
    page.on("request", (request) => requests.push(request.url()));
    page.on("pageerror", (error) => problems.push(error.message));
  });

  test.afterEach(async ({}, testInfo) => {
    // No request may leave for any host other than the dev server and the two Open-Meteo APIs.
    const allowed = new Set([new URL(testInfo.project.use.baseURL).origin, GEO, API]);
    const others = requests.filter((url) => !allowed.has(new URL(url).origin));
    expect(others).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("search, pick a result and see the full forecast", async ({ page }) => {
    const consoleErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.type() === "warning") consoleErrors.push(msg.text());
    });
    const calls = await mockApis(page);
    await page.goto(URL_PATH);
    await expect(page.locator("#forecast")).toBeHidden();
    expect(calls.search).toHaveLength(0);

    await page.getByRole("combobox", { name: "Search a place" }).fill("Lis");
    await expect(page.getByRole("option")).toHaveCount(2);
    await expect(page.getByRole("option").first()).toContainText("Lisbon");
    await expect(page.getByRole("option").first()).toContainText("Portugal");
    expect(calls.search).toHaveLength(1); // debounced: one request for the whole word
    expect(calls.search[0].searchParams.get("name")).toBe("Lis");

    await page.getByRole("option", { name: /Lisbon/ }).click();
    await expect(page.locator("#place-name")).toHaveText("Lisbon");
    await expect(page.locator("#place-area")).toHaveText("Portugal");
    await expect(page.locator("#place-coords")).toHaveText("38.72° N, 9.13° W");
    await expect(page.locator("#place-zone")).toHaveText("Europe/Lisbon (WET), UTC+00:00");
    await expect(page.locator("#place-time")).toHaveText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d\d:\d\d$/);
    await expect(page.locator("#now-temp")).toHaveText("15 °C");
    await expect(page.locator("#now-desc")).toHaveText("Partly cloudy");
    await expect(page.locator("#now-feels")).toHaveText("14 °C");
    await expect(page.locator("#now-humidity")).toHaveText("72%");
    await expect(page.locator("#now-wind")).toHaveText("18 km/h from NW");
    await expect(page.locator("#now-precip")).toHaveText("0 mm in the last 15 min");
    await expect(page.locator("#now-sunrise")).toHaveText("07:45");
    await expect(page.locator("#now-sunset")).toHaveText("17:18");
    await expect(page.locator("#updated")).toContainText("with conditions for 14:15 local time");
    await expect(page.locator("#now-icon svg")).toHaveCount(1);

    const chart = page.locator("#chart svg");
    await expect(chart).toHaveAttribute("role", "img");
    await expect(chart.locator("path.temp-line")).toHaveAttribute("d", /^M[\d.]+ [\d.]+( L[\d.]+ [\d.]+){23}$/);
    await expect(chart.locator(".bars rect")).toHaveCount(3);
    await expect(chart.locator("title").first()).toHaveText("Temperature and precipitation for the next 24 hours");
    await expect(page.locator("#hours-summary")).toContainText("Precipitation totals 1.9 mm");
    await expect(page.locator("#hours-table tbody tr")).toHaveCount(24);

    await expect(page.locator("#day-list li")).toHaveCount(7);
    await expect(page.locator("#day-list li").first()).toContainText("Today");
    await expect(page.locator("#day-list li").nth(1)).toContainText("Sun 13 Dec");
    await expect(page.locator("#day-list li").nth(4)).toContainText(`13° / ${MINUS}1°`);
    await expect(page.locator("#day-list li").nth(5)).toContainText("Thunderstorm");

    await expect(page.locator("#forecast").getByRole("link", { name: "Weather data by Open-Meteo.com" })).toHaveAttribute("href", "https://open-meteo.com/");

    expect(calls.forecast).toHaveLength(1);
    const f = calls.forecast[0];
    expect([f.searchParams.get("latitude"), f.searchParams.get("longitude"), f.searchParams.get("timezone")]).toEqual(["38.7167", "-9.1333", "auto"]);
    expect(consoleErrors).toEqual([]);
  });

  test("typing a new query discards a pending search and its results", async ({ page }) => {
    let releaseLisbon;
    const lisbonHeld = new Promise((resolve) => {
      releaseLisbon = resolve;
    });
    let markStarted;
    const lisbonStarted = new Promise((resolve) => {
      markStarted = resolve;
    });
    await mockApis(page, {
      search: async (url, route) => {
        if (url.searchParams.get("name") !== "Lisbon") return geocodingResponse([PLACES.porto]);
        markStarted();
        await lisbonHeld;
        // The page may already have aborted this request; that is the point.
        await route
          .fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(geocodingResponse([PLACES.lisbon])) })
          .catch(() => {});
        return "handled";
      },
    });
    await page.goto(URL_PATH);
    const box = page.getByRole("combobox", { name: "Search a place" });
    await box.fill("Lisbon");
    await lisbonStarted;
    await box.fill("Porto");
    releaseLisbon();
    await page.waitForTimeout(150); // a stale response would be on screen now, before Porto's debounce ends
    expect(await page.getByRole("option", { name: /Lisbon/ }).count()).toBe(0);
    await expect(page.getByRole("option", { name: /Porto/ })).toHaveCount(1);
    expect(await page.getByRole("option", { name: /Lisbon/ }).count()).toBe(0);
  });

  test("the results list works with the keyboard", async ({ page }) => {
    await mockApis(page, { search: () => geocodingResponse([PLACES.springfieldIl, PLACES.springfieldMo, PLACES.springfieldMa]) });
    await page.goto(URL_PATH);
    const input = page.getByRole("combobox", { name: "Search a place" });
    await input.fill("Springfield");
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("option")).toHaveCount(3);
    await input.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-activedescendant", "result-0");
    await input.press("ArrowDown");
    await input.press("ArrowDown");
    await input.press("ArrowUp");
    await expect(page.getByRole("option", { name: /Missouri/ })).toHaveAttribute("aria-selected", "true");
    await input.press("Enter");
    await expect(page.locator("#place-name")).toHaveText("Springfield");
    await expect(page.locator("#place-area")).toHaveText("Missouri, United States");
    await expect(input).toHaveAttribute("aria-expanded", "false");

    await input.fill("Springfield");
    await expect(page.getByRole("option")).toHaveCount(3);
    await input.press("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
  });

  test("units switch instantly, are remembered, and the last place loads on return", async ({ page }) => {
    const calls = await mockApis(page);
    await page.goto(URL_PATH);
    await searchAndPick(page, "Lisbon", /Lisbon/);
    await expect(page.locator("#now-temp")).toHaveText("15 °C");

    await page.getByRole("radio", { name: "°F" }).check();
    await expect(page.locator("#now-temp")).toHaveText("60 °F");
    await page.getByRole("radio", { name: "mph" }).check();
    await expect(page.locator("#now-wind")).toHaveText("11 mph from NW");
    await page.getByRole("radio", { name: "m/s" }).check();
    await expect(page.locator("#now-wind")).toHaveText("5.0 m/s from NW");
    expect(calls.forecast).toHaveLength(1); // converted locally, no new request
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEYS.units)).toEqual({ temp: "f", wind: "ms" });

    await page.reload();
    await expect(page.getByRole("radio", { name: "°F" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "m/s" })).toBeChecked();
    await expect(page.locator("#place-name")).toHaveText("Lisbon");
    await expect(page.locator("#now-temp")).toHaveText("60 °F");
    expect(calls.forecast).toHaveLength(2);
  });

  test("recent places: newest first, reusable, capped at five, can be cleared", async ({ page }) => {
    const all = [PLACES.lisbon, PLACES.porto, PLACES.springfieldIl, PLACES.springfieldMo, PLACES.springfieldMa];
    await mockApis(page, { search: () => geocodingResponse(all) });
    await page.goto(URL_PATH);
    await expect(page.locator("#recent")).toBeHidden();
    await searchAndPick(page, "Lisbon", /Lisbon/);
    await searchAndPick(page, "Porto", /Porto/);
    const chips = page.locator("#recent-list button");
    await expect(chips).toHaveText(["Porto, Portugal", "Lisbon, Portugal"]);

    await chips.nth(1).click();
    await expect(page.locator("#place-name")).toHaveText("Lisbon");
    await expect(chips).toHaveText(["Lisbon, Portugal", "Porto, Portugal"]);

    for (const name of [/Illinois/, /Missouri/, /Massachusetts/]) await searchAndPick(page, "Springfield", name);
    await expect(chips).toHaveCount(5);
    // A sixth place pushes out the oldest.
    await page.unroute(`${GEO}/**`);
    await mockApis(page, { search: () => geocodingResponse([{ ...PLACES.porto, id: 3001, name: "Faro", latitude: 37.02, longitude: -7.93, admin1: "Faro" }]) });
    await searchAndPick(page, "Faro", /Faro/);
    await expect(chips).toHaveCount(5);
    await expect(chips.first()).toHaveText("Faro, Portugal");
    await expect(chips.filter({ hasText: "Porto" })).toHaveCount(0);
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEYS.recent);
    expect(stored.places).toHaveLength(5);

    await page.getByRole("button", { name: "Clear" }).click();
    await expect(page.locator("#recent")).toBeHidden();
    expect(await page.evaluate((key) => localStorage.getItem(key), KEYS.recent)).toBeNull();
  });

  test("corrupt or tampered storage is ignored", async ({ page }) => {
    const calls = await mockApis(page);
    await page.goto(URL_PATH);
    await page.evaluate(({ units, recent }) => {
      localStorage.setItem(units, '{"temp":"<img>","wind":42}');
      localStorage.setItem(recent, JSON.stringify({ version: 1, places: [{ name: "Bad", latitude: "x", longitude: 0 }, null] }));
    }, KEYS);
    await page.reload();
    await expect(page.getByRole("radio", { name: "°C" })).toBeChecked();
    await expect(page.locator("#recent")).toBeHidden();
    await expect(page.locator("#forecast")).toBeHidden();
    expect(calls.forecast).toHaveLength(0);
    await page.evaluate((key) => localStorage.setItem(key, "{broken"), KEYS.recent);
    await page.reload();
    await expect(page.locator("#recent")).toBeHidden();
  });

  test.describe("geolocation", () => {
    test.use({ permissions: ["geolocation"], geolocation: { latitude: 59.329323, longitude: 18.068581 } });

    test("Use my location sends rounded coordinates, only after the click", async ({ page, context }) => {
      await context.grantPermissions(["geolocation"]);
      await context.setGeolocation({ latitude: 59.329323, longitude: 18.068581 });
      const calls = await mockApis(page, { forecast: () => forecastResponse({ latitude: 59.33, longitude: 18.07, timezone: "Europe/Stockholm", abbreviation: "CET", offset: 3600 }) });
      await page.goto(URL_PATH);
      await page.waitForTimeout(300);
      expect(calls.forecast).toHaveLength(0);
      await page.getByRole("button", { name: "Use my location" }).click();
      await expect(page.locator("#place-name")).toHaveText("Your location");
      await expect(page.locator("#place-coords")).toHaveText("59.33° N, 18.07° E");
      await expect(page.locator("#place-zone")).toHaveText("Europe/Stockholm (CET), UTC+01:00");
      expect(calls.forecast).toHaveLength(1);
      expect(calls.forecast[0].searchParams.get("latitude")).toBe("59.3300");
      expect(calls.forecast[0].searchParams.get("longitude")).toBe("18.0700");
      expect(calls.search).toHaveLength(0);
    });
  });

  test.describe("geolocation denied", () => {
    test.use({ permissions: [] });

    test("a denied permission shows a friendly message", async ({ page }) => {
      const calls = await mockApis(page);
      await page.goto(URL_PATH);
      await page.getByRole("button", { name: "Use my location" }).click();
      await expect(page.locator("#status")).toContainText("Location permission was denied");
      expect(calls.forecast).toHaveLength(0);
    });
  });

  test("search errors: HTTP error with retry, then no results", async ({ page }) => {
    let mode = "error";
    await mockApis(page, {
      search: () => (mode === "error" ? { status: 500, body: { error: true, reason: "<b>Internal</b> trouble" } } : mode === "none" ? geocodingResponse(undefined) : geocodingResponse([PLACES.lisbon])),
    });
    await page.goto(URL_PATH);
    await page.getByRole("combobox", { name: "Search a place" }).fill("Lisbon");
    await expect(page.locator("#error")).toBeVisible();
    await expect(page.locator("#error-title")).toHaveText("Open-Meteo answered with an error (HTTP 500).");
    await expect(page.locator("#error-detail")).toHaveText("Reason given: <b>Internal</b> trouble");
    await expect(page.locator("#error b")).toHaveCount(0);
    mode = "ok";
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("#error")).toBeHidden();
    await expect(page.getByRole("option")).toHaveCount(1);

    mode = "none";
    await page.getByRole("combobox", { name: "Search a place" }).fill("Qwxzzy");
    await expect(page.locator("#status")).toHaveText("No places found for “Qwxzzy”. Check the spelling or try a nearby larger town.");
    await expect(page.getByRole("listbox")).toBeHidden();
  });

  test("forecast errors: network failure and bad data, each with retry", async ({ page }) => {
    let mode = "offline";
    await mockApis(page, {
      forecast: async (url, route) => {
        if (mode === "offline") {
          await route.abort("internetdisconnected");
          return "handled";
        }
        if (mode === "bad") {
          const body = forecastResponse();
          body.current.temperature_2m = 999;
          return body;
        }
        return forecastResponse();
      },
    });
    await page.goto(URL_PATH);
    await searchAndPick(page, "Lisbon", /Lisbon/);
    await expect(page.locator("#error-title")).toHaveText("Could not reach Open-Meteo.");
    await expect(page.locator("#forecast")).toBeHidden();

    mode = "bad";
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("#error-title")).toHaveText("Open-Meteo sent data this page could not use.");
    await expect(page.locator("#error-detail")).toContainText("current.temperature_2m");
    await expect(page.locator("#forecast")).toBeHidden();

    mode = "ok";
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("#error")).toBeHidden();
    await expect(page.locator("#now-temp")).toHaveText("15 °C");
  });

  test("a hung request times out with a retry", async ({ page }) => {
    await page.clock.install();
    let hang = true;
    await mockApis(page, { forecast: () => (hang ? "handled" : forecastResponse()) });
    await page.goto(URL_PATH);
    await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
      key: KEYS.recent,
      value: serializeRecent([{ ...normalizePlace(PLACES.porto), kind: "search" }]),
    });
    await page.reload();
    await expect(page.locator("#status")).toHaveText("Loading the forecast for Porto…");
    await page.clock.fastForward(11_000);
    await expect(page.locator("#error-title")).toHaveText("Open-Meteo did not answer in time.");
    hang = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("#place-name")).toHaveText("Porto");
  });

  test("a new search cancels the stale one and ignores its late answer", async ({ page }) => {
    let releaseSlow;
    const slowDone = new Promise((resolve) => {
      releaseSlow = resolve;
    });
    await mockApis(page, {
      search: async (url, route) => {
        if (url.searchParams.get("name") === "Port") {
          // A slow, stale answer that would be wrong if it were shown.
          await slowDone;
          try {
            await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(geocodingResponse([PLACES.springfieldIl])) });
          } catch {
            // The browser already cancelled this request.
          }
          return "handled";
        }
        return geocodingResponse([PLACES.porto]);
      },
    });
    await page.goto(URL_PATH);
    const input = page.getByRole("combobox", { name: "Search a place" });
    // Must fail because it was cancelled, well before the 10 s timeout would abort it.
    const failed = page.waitForEvent("requestfailed", { predicate: (request) => request.url().includes("name=Port&"), timeout: 4000 });
    await input.pressSequentially("Port");
    await expect.poll(() => requests.filter((u) => u.includes("name=Port&")).length).toBe(1);
    // Keep typing: the new search must cancel the one still waiting.
    await input.press("o");
    await expect(page.getByRole("option")).toHaveText([/Porto/]);
    await failed;
    releaseSlow();
    await page.waitForTimeout(300);
    await expect(page.getByRole("option")).toHaveText([/Porto/]);
  });

  test("a place name containing HTML is shown as text, never as markup", async ({ page }) => {
    const evil = '<img src=x onerror="window.__xss=1">Evil<script>window.__xss=2</script>';
    await mockApis(page, { search: () => geocodingResponse([{ ...PLACES.lisbon, name: evil, admin1: "<b>bold</b>", country: "<i>x</i>" }]) });
    await page.goto(URL_PATH);
    await page.getByRole("combobox", { name: "Search a place" }).fill("Evil");
    await expect(page.getByRole("option")).toHaveCount(1);
    await expect(page.locator(".result-name")).toHaveText(evil);
    await page.getByRole("option").click();
    await expect(page.locator("#place-name")).toHaveText(evil);
    await expect(page.locator("#place-area")).toHaveText("<b>bold</b>, <i>x</i>");
    await expect(page.locator("#recent-list button")).toHaveText(`${evil}, <b>bold</b>, <i>x</i>`);
    await expect(page.locator("main img, main script, main b, main i")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    await page.reload();
    await expect(page.locator("#place-name")).toHaveText(evil);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("nothing is requested on load without a saved place", async ({ page }) => {
    await page.goto(URL_PATH);
    await page.waitForLoadState("networkidle");
    const external = requests.filter((url) => !url.startsWith(new URL(page.url()).origin));
    expect(external).toEqual([]);
  });
});

test.describe("small screens", () => {
  test.use({ viewport: { width: 360, height: 760 } });

  test("no horizontal scrolling with a forecast shown", async ({ page }) => {
    await mockApis(page);
    await page.goto(URL_PATH);
    await searchAndPick(page, "Lisbon", /Lisbon/);
    await expect(page.locator("#day-list li")).toHaveCount(7);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
