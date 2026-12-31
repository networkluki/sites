// Shared set-up for the browser tests: every provider is mocked, any other request leaving
// the local server is aborted and recorded, and console errors or warnings are collected.
import { expect } from "@playwright/test";
import { PLACES, cryptoFromUrl, geocodingResponse, newsResponse, quoteResponse, ratesResponse, weatherFromUrl } from "./fixtures.mjs";

export const PAGE = "/sites/world-dashboard/";
export const NS = "sites.world-dashboard";
export const FIXED = new Date("2026-12-16T12:05:09Z"); // 13:05:09 in Stockholm, a Wednesday
export const LIVE = { [`${NS}.live`]: "on" };
export const TEST_KEY = "testkey9f8e7d6c5b4a";

const PROVIDERS = {
  news: /^https:\/\/(sv|en)\.wikipedia\.org\/api\/rest_v1\/feed\/featured\/\d{4}\/\d{2}\/\d{2}$/,
  weather: /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?/,
  geocoding: /^https:\/\/geocoding-api\.open-meteo\.com\/v1\/search\?/,
  rates: /^https:\/\/api\.frankfurter\.dev\/v1\/latest\?/,
  crypto: /^https:\/\/api\.coingecko\.com\/api\/v3\/simple\/price\?/,
  stocks: /^https:\/\/finnhub\.io\/api\/v1\/quote\?/,
};

export const DEFAULT_HANDLERS = {
  news: (route, url) => route.fulfill({ json: newsResponse(url.hostname.startsWith("sv.") ? "sv" : "en") }),
  weather: (route, url) => route.fulfill({ json: weatherFromUrl(url.href) }),
  geocoding: (route) => route.fulfill({ json: geocodingResponse([PLACES.reykjavik, PLACES.kathmandu]) }),
  rates: (route, url) => route.fulfill({ json: ratesResponse(url.searchParams.get("base")) }),
  crypto: (route, url) => route.fulfill({ json: cryptoFromUrl(url.href) }),
  stocks: (route, url) => route.fulfill({ json: quoteResponse(url.searchParams.get("symbol")) }),
};

/** Ready-made failing answers. */
export const FAIL = {
  http: (status, headers = {}) => (route) => route.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify({ error: "test" }) }),
  network: () => (route) => route.abort("failed"),
  malformed: () => (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{ this is not json" }),
  wrongShape: () => (route) => route.fulfill({ json: { unexpected: true, rates: "none", news: "none" } }),
  hang: () => () => {},
};

/**
 * Mocks every provider. `handlers` replace the defaults per provider and get
 * (route, url, callNumber). Returns the recorded calls per provider, and `other` for
 * anything else that tried to leave the local server.
 */
export async function mockApis(page, handlers = {}) {
  const calls = Object.fromEntries([...Object.keys(PROVIDERS), "other"].map((k) => [k, []]));
  // Registered first, so it runs last: only requests no provider route took.
  await page.route(
    (url) => url.hostname !== "127.0.0.1",
    (route) => {
      calls.other.push(route.request().url());
      return route.abort("blockedbyclient");
    },
  );
  for (const [name, pattern] of Object.entries(PROVIDERS)) {
    await page.route(pattern, async (route) => {
      const request = route.request();
      calls[name].push({ url: request.url(), headers: await request.allHeaders() });
      const handler = handlers[name] ?? DEFAULT_HANDLERS[name];
      return handler(route, new URL(request.url()), calls[name].length);
    });
  }
  return calls;
}

/** Collects console errors and warnings and uncaught exceptions. */
export function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

/**
 * Opens the page with a fixed clock (that keeps running unless `pauseAt` stops it there)
 * and optional stored values.
 * Stored values are written once per tab, before the first load, so reloads see what the
 * page itself saved.
 */
export async function open(page, { local = {}, session = {}, time = FIXED, pauseAt = null } = {}) {
  await page.clock.install({ time });
  if (pauseAt) await page.clock.pauseAt(pauseAt);
  await page.addInitScript(
    ([local, session]) => {
      if (sessionStorage.getItem("__test_init")) return;
      sessionStorage.setItem("__test_init", "1");
      for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
      for (const [k, v] of Object.entries(session)) sessionStorage.setItem(k, v);
    },
    [local, session],
  );
  await page.goto(PAGE);
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
}

export const card = (page, name) => page.locator(`#w-${name}`);

/** Waits until a widget shows data (or the given state). */
export async function waitFor(page, name, state = "ok") {
  await expect(card(page, name)).toHaveAttribute("data-state", state);
}

/**
 * Runs the page's clock a second at a time until `name` asks its provider again, at most
 * `seconds`. One long jump would go on after the request has started, and can then pass the
 * page's own 12 s timeout before the mocked answer has had any real time to arrive.
 */
export async function runUntilRequest(page, name, calls, seconds) {
  const before = calls[name].length;
  for (let s = 0; s < seconds; s += 1) {
    await page.clock.runFor(1000);
    if (calls[name].length > before || (await card(page, name).getAttribute("aria-busy")) === "true") return;
  }
}

export const storage = (page, kind, key) => page.evaluate(([kind, key]) => window[kind].getItem(key), [kind, key]);

/** Makes the page believe the tab was hidden or shown again. */
export async function setVisibility(page, visible) {
  await page.evaluate((visible) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (visible ? "visible" : "hidden") });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => !visible });
    document.dispatchEvent(new Event("visibilitychange"));
  }, visible);
}
