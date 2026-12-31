// Browser tests of the world dashboard. Every provider is mocked (helpers.mjs); a request to
// any other host, a console error or warning, or an uncaught exception fails the test.
import { test as base, expect } from "@playwright/test";
import { PLACES, geocodingResponse, newsResponse } from "./fixtures.mjs";
import { DEFAULT_HANDLERS, FAIL, LIVE, NS, PAGE, TEST_KEY, card, mockApis, open, runUntilRequest, setVisibility, storage, waitFor } from "./helpers.mjs";

const MIN = 60_000;
const PROVIDER_URL = /^https:\/\/(sv\.wikipedia\.org|en\.wikipedia\.org|api\.open-meteo\.com|geocoding-api\.open-meteo\.com|api\.frankfurter\.dev|api\.coingecko\.com|finnhub\.io)\//;

const test = base.extend({
  // Console errors and warnings fail every test. The browser's own "Failed to load resource"
  // line for a provider request that a test deliberately failed is not a page problem.
  problems: [
    async ({ page }, use) => {
      const problems = [];
      page.on("console", (msg) => {
        if (msg.type() !== "error" && msg.type() !== "warning") return;
        if (/^Failed to load resource/.test(msg.text()) && PROVIDER_URL.test(msg.location()?.url ?? "")) return;
        // The CSP test's own deliberate request to a host outside the policy.
        if (msg.text().includes("https://example.com/") && /Content Security Policy/.test(msg.text())) return;
        problems.push(`${msg.type()}: ${msg.text()}`);
      });
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
      await use(problems);
      expect(problems, "console errors, warnings or exceptions").toEqual([]);
    },
    { auto: true },
  ],
  mock: async ({ page }, use) => {
    let calls = null;
    await use(async (handlers) => {
      calls = await mockApis(page, handlers);
      return calls;
    });
    if (calls) expect(calls.other, "requests to hosts the page should not contact").toEqual([]);
  },
});

test.use({ locale: "en-GB", timezoneId: "Europe/Stockholm" });

// Before asserting that no further request was made, give any request the page might
// have started a moment to reach the mocked route.
const quiet = (page) => page.waitForTimeout(400);
const count = (calls) => Object.entries(calls).reduce((n, [k, v]) => n + (k === "other" ? 0 : v.length), 0);
const row = (page, list, text) => page.locator(`${list} > li`).filter({ hasText: text });

async function openSettings(page) {
  await page.locator("#open-settings").click();
  await expect(page.locator("#settings")).toBeVisible();
}

// --- First visit, clocks and language ------------------------------------------------------------

test("first visit: data loads at once, without a question, and the clocks run", async ({ page, mock }) => {
  const calls = await mock();
  await open(page);
  for (const name of ["news", "weather", "rates", "crypto"]) await waitFor(page, name);
  await expect(page.getByRole("button", { name: "Turn on live data" })).toHaveCount(0);
  expect(await storage(page, "localStorage", `${NS}.live`)).toBeNull();
  await expect(page.locator("#t-time")).toHaveText(/^13:05:\d\d$/);
  await expect(page.locator("#clock-list > li")).toHaveCount(10);
  await page.clock.runFor(5000);
  await expect(page.locator("#t-time")).toHaveText(/^13:05:1\d$/);
  expect(count(calls)).toBeGreaterThan(0);
});

test("the page loads its own files once each, all with the current version token", async ({ page, mock }) => {
  const { computeToken } = await import("./version.mjs");
  const token = computeToken();
  const own = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.pathname.startsWith(PAGE) && /\.(js|css)$/.test(url.pathname)) own.push(url.pathname.slice(PAGE.length) + url.search);
  });
  await mock();
  await open(page);
  expect(own.length).toBeGreaterThanOrEqual(12);
  expect(own.filter((u) => !u.endsWith(`?v=${token}`))).toEqual([]);
  expect(new Set(own).size).toBe(own.length);
});

test("clock, date, ISO week and day of the year across New Year", async ({ page, mock }) => {
  await mock();
  await open(page, { time: new Date("2026-12-31T22:59:50Z"), pauseAt: new Date("2026-12-31T22:59:58Z") });
  await expect(page.locator("#t-time")).toHaveText("23:59:58");
  await expect(page.locator("#t-time")).toHaveAttribute("datetime", "2026-12-31T23:59:58");
  await expect(page.locator("#t-date")).toHaveText("Thursday 31 December 2026");
  await expect(page.locator("#t-week")).toHaveText("53");
  await expect(page.locator("#t-doy")).toHaveText("365 of 365");
  await expect(page.locator("#t-zone")).toHaveText("Europe/Stockholm (UTC+01:00)");
  await expect(page.locator("#bar-week")).toHaveText("Week 53");
  await expect(page.locator("#month-caption")).toHaveText("December 2026");
  await expect(page.locator("#month-body th")).toHaveText(["49", "50", "51", "52", "53"]);
  await expect(page.locator("#month-body [aria-current=date]")).toHaveText("31");
  await expect(page.locator("#month-body tr.this-week th")).toHaveText("53");

  await page.clock.runFor(2000);
  await expect(page.locator("#t-time")).toHaveText("00:00:00");
  await expect(page.locator("#bar-time")).toHaveText("00:00:00");
  await expect(page.locator("#t-date")).toHaveText("Friday 1 January 2027");
  await expect(page.locator("#bar-date")).toHaveText("Fri 1 Jan");
  await expect(page.locator("#t-week")).toHaveText("53 (2026)");
  await expect(page.locator("#t-doy")).toHaveText("1 of 365");
  await expect(page.locator("#month-caption")).toHaveText("January 2027");
  await expect(page.locator("#month-body th")).toHaveText(["53", "1", "2", "3", "4"]);
  await expect(page.locator("#month-body [aria-current=date]")).toHaveText("1");
  await expect(page.locator("#month-body tr.this-week th")).toHaveText("53");
  await expect(page.locator("#month-head th").nth(1)).toHaveText("Mon");

  // Monday 4 January 2027 starts week 1.
  await page.clock.pauseAt(new Date("2027-01-03T23:00:00Z"));
  await page.clock.runFor(1000);
  await expect(page.locator("#t-date")).toHaveText("Monday 4 January 2027");
  await expect(page.locator("#t-week")).toHaveText("1");
  await expect(page.locator("#bar-week")).toHaveText("Week 1");
});

test("the clock timer stays on whole seconds and stops while the tab is hidden", async ({ page, mock }) => {
  await mock();
  await open(page, { time: new Date("2026-12-16T12:05:09.400Z"), pauseAt: new Date("2026-12-16T12:05:10.700Z") });
  await expect(page.locator("#t-time")).toHaveText("13:05:10");
  await page.clock.runFor(299);
  await expect(page.locator("#t-time")).toHaveText("13:05:10");
  await page.clock.runFor(2);
  await expect(page.locator("#t-time")).toHaveText("13:05:11");
  await setVisibility(page, false);
  await page.clock.runFor(5000);
  await expect(page.locator("#t-time")).toHaveText("13:05:11");
  await setVisibility(page, true);
  await expect(page.locator("#t-time")).toHaveText("13:05:16");
});

test("world clocks: local times, weekday, difference and day shift", async ({ page, mock }) => {
  await mock();
  // 00:30 on Thursday in Stockholm.
  await open(page, { time: new Date("2026-12-16T23:30:00Z"), pauseAt: new Date("2026-12-16T23:30:05Z") });
  const list = "#clock-list";
  await expect(row(page, list, "Stockholm")).toContainText("00:30");
  await expect(row(page, list, "Stockholm").locator(".cr-diff")).toHaveText("±0 hsame time as you");
  await expect(row(page, list, "Tokyo").locator(".cr-time")).toHaveText("08:30");
  await expect(row(page, list, "Tokyo").locator(".cr-day")).toHaveText("Thu");
  await expect(row(page, list, "Tokyo").locator(".cr-diff")).toHaveText("+8 h+8 h from you");
  await expect(row(page, list, "Tokyo").locator(".cr-shift")).toHaveCount(0);
  await expect(row(page, list, "New York").locator(".cr-time")).toHaveText("18:30");
  await expect(row(page, list, "New York").locator(".cr-day")).toHaveText("Wed");
  await expect(row(page, list, "New York").locator(".cr-shift")).toHaveText("−1 day");
  await expect(row(page, list, "Mumbai").locator(".cr-time")).toHaveText("05:00");
  await expect(row(page, list, "Mumbai").locator(".cr-diff")).toContainText("+4:30 h");
  await expect(row(page, list, "Sydney").locator(".cr-time")).toHaveText("10:30");
  await expect(row(page, list, "Sydney").locator(".cr-diff")).toContainText("+10 h");
  await expect(row(page, list, "Los Angeles").locator(".cr-shift")).toHaveText("−1 day");
  await expect(row(page, list, "São Paulo")).toContainText("Brazil");
  // Without weather data, day and night are guessed from the local hour.
  await expect(row(page, list, "Tokyo")).toHaveAttribute("data-day", "day");
  await expect(row(page, list, "New York")).toHaveAttribute("data-day", "night");
  await expect(row(page, list, "New York").getByRole("img", { name: "Night" })).toBeVisible();
});

test.describe("in India", () => {
  test.use({ timezoneId: "Asia/Kolkata" });

  test("half-hour zones in the clock card and the world clocks", async ({ page, mock }) => {
    await mock();
    await open(page);
    // Chromium reports the zone under its older name, Asia/Calcutta.
    await expect(page.locator("#t-zone")).toHaveText(/^Asia\/(Kolkata|Calcutta) \(UTC\+05:30\)$/);
    await expect(page.locator("#t-time")).toHaveText(/^17:35:\d\d$/);
    await expect(row(page, "#clock-list", "Stockholm").locator(".cr-diff")).toContainText("−4:30 h");
    await expect(row(page, "#clock-list", "Mumbai")).toContainText("same time as you");
  });
});

test("language switch: Swedish text, dates and numbers, remembered after reload", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "rates");
  await waitFor(page, "news");
  expect(calls.news[0].url).toMatch(/^https:\/\/en\.wikipedia\.org\//);
  await expect(row(page, "#rate-list", "USD").locator(".row-value")).toHaveText("SEK 10.95 per 1 USD");

  await page.getByRole("button", { name: "Svenska" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page).toHaveTitle(/^Världsöversikt/);
  await expect(page.locator("h1")).toHaveText("Världsöversikt");
  await expect(page.locator("#t-date")).toHaveText("onsdag 16 december 2026");
  await expect(page.locator("#bar-week")).toHaveText("Vecka 51");
  await expect(page.locator("#t-doy")).toHaveText("350 av 365");
  await expect(page.locator("#month-caption")).toHaveText("december 2026");
  await expect(page.locator("#month-head th")).toHaveText(["v.", "mån", "tis", "ons", "tors", "fre", "lör", "sön"]);
  await expect(page.getByRole("button", { name: "Svenska" })).toHaveAttribute("aria-pressed", "true");
  await expect(row(page, "#rate-list", "USD").locator(".row-value")).toHaveText("10,95 kr per 1 USD");
  await expect(row(page, "#rate-list", "USD")).toContainText("amerikansk dollar");
  await expect(row(page, "#coin-list", "BTC").locator(".row-value")).toHaveText("943 000 kr");
  await expect(row(page, "#coin-list", "BTC").locator(".row-change")).toHaveText("−2,35 % på 24 h");
  await expect(page.locator("#about [data-lang-block=sv]")).toBeVisible();
  await expect(page.locator("#about [data-lang-block=en]")).toBeHidden();
  // The news follows the language.
  await expect.poll(() => calls.news.length).toBe(2);
  expect(calls.news[1].url).toMatch(/^https:\/\/sv\.wikipedia\.org\//);
  await expect(page.locator("#news-list > li").first()).toContainText("Testtoppmötet");
  await expect(page.locator("#news-source")).toHaveText("Svenska Wikipedia – nyhetslistan");
  expect(await storage(page, "localStorage", `${NS}.lang`)).toBe("sv");

  await page.reload();
  await expect(page.locator("h1")).toHaveText("Världsöversikt");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.locator("h1")).toHaveText("World dashboard");
  await expect(page.locator("#t-date")).toHaveText("Wednesday 16 December 2026");
});

test.describe("with a Swedish browser", () => {
  test.use({ locale: "sv-SE" });

  test("the first visit is in Swedish", async ({ page, mock }) => {
    await mock();
    await open(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Världsöversikt");
  });
});

// --- Live data --------------------------------------------------------------------------------------

test("a first visit loads every widget with one request each", async ({ page, mock }) => {
  const calls = await mock();
  await open(page);
  for (const name of ["news", "weather", "rates", "crypto"]) await waitFor(page, name);

  await quiet(page);
  expect(calls.news).toHaveLength(1);
  expect(calls.news[0].url).toBe("https://en.wikipedia.org/api/rest_v1/feed/featured/2026/12/16");
  expect(calls.weather).toHaveLength(1);
  const weather = new URL(calls.weather[0].url).searchParams;
  expect(weather.get("latitude").split(",")).toHaveLength(10);
  expect(weather.get("longitude").split(",")[0]).toBe("18.0686");
  expect(calls.rates.map((c) => c.url)).toEqual(["https://api.frankfurter.dev/v1/latest?base=SEK"]);
  const crypto = new URL(calls.crypto[0].url).searchParams;
  expect(crypto.get("ids")).toBe("bitcoin,ethereum,solana,ripple,cardano,dogecoin");
  expect(crypto.get("vs_currencies")).toBe("sek");
  await quiet(page);
  expect(calls.stocks).toHaveLength(0);
  for (const call of [...calls.news, ...calls.weather, ...calls.rates, ...calls.crypto]) {
    expect(call.headers.referer).toBeUndefined();
    expect(call.headers.cookie).toBeUndefined();
  }

  await expect(page.locator("#news-list > li")).toHaveCount(4);
  await expect(page.locator("#news-list > li").first()).toContainText("The Test Summit on ocean research ends with a joint statement & new targets.");
  await expect(page.locator("#weather-list > li")).toHaveCount(10);
  await expect(page.locator("#weather-list > li").first().locator("h3")).toHaveText("Stockholm");
  await expect(page.locator("#weather-list > li").first()).toContainText("Clear sky");
  await expect(page.locator("#weather-list > li").nth(8).locator(".wx-local")).toHaveText("Local time 21:05");
  await expect(page.locator("#rate-list > li")).toHaveCount(8);
  await expect(page.locator("#rates-date")).toContainText("ECB reference rates, published 15 December 2026.");
  await expect(page.locator("#coin-list > li")).toHaveCount(6);
  await expect(row(page, "#coin-list", "BTC").locator(".row-value")).toHaveText("SEK 943,000");
  await expect(row(page, "#coin-list", "BTC").locator(".row-change")).toHaveClass(/down/);
  await expect(row(page, "#coin-list", "ETH").locator(".row-change")).toHaveText("+1.23% in 24 h");
  await expect(card(page, "crypto").locator("[data-meta]")).toHaveText("Updated 13:05 (just now)");
  // Stocks wait for a key.
  await expect(page.locator("#key-form")).toBeVisible();
  await expect(page.locator("#stock-list > li")).toHaveCount(0);
  // The tiles' local times follow the clock, not only the data.
  await page.clock.runFor(60_000);
  await expect(page.locator("#weather-list > li").nth(8).locator(".wx-local")).toHaveText("Local time 21:06");
});

test("turning live data off stops all requests", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "crypto");
  await openSettings(page);
  await page.getByLabel("Fetch live data from the providers").uncheck();
  await page.keyboard.press("Escape");
  expect(await storage(page, "localStorage", `${NS}.live`)).toBe("off");
  await waitFor(page, "crypto", "off");
  await expect(page.locator("#coin-list > li")).toHaveCount(0);
  await expect(card(page, "news").locator("[data-msg]")).toContainText("Live data is off.");
  const before = count(calls);
  await page.clock.fastForward(61 * MIN);
  await page.clock.runFor(2000);
  await quiet(page);
  expect(count(calls)).toBe(before);
  // The choice is kept: a new visit stays off until the reader turns it on again.
  await page.reload();
  await waitFor(page, "crypto", "off");
  await quiet(page);
  expect(count(calls)).toBe(before);
  await card(page, "crypto").getByRole("button", { name: "Turn on live data" }).click();
  await waitFor(page, "crypto");
  expect(await storage(page, "localStorage", `${NS}.live`)).toBe("on");
});

// --- News -------------------------------------------------------------------------------------------

test("news: Swedish falls back to English Wikipedia when Swedish has no list", async ({ page, mock }) => {
  const calls = await mock({
    news: (route, url) => route.fulfill({ json: url.hostname.startsWith("sv.") ? { tfa: { title: "x" } } : newsResponse("en") }),
  });
  await open(page, { local: { ...LIVE, [`${NS}.lang`]: "sv" } });
  await waitFor(page, "news");
  expect(calls.news.map((c) => new URL(c.url).hostname)).toEqual(["sv.wikipedia.org", "en.wikipedia.org"]);
  await expect(page.locator("#news-source")).toHaveText("Engelska Wikipedia – In the news. Svenska Wikipedia har ingen nyhetslista för i dag, så det här är engelska Wikipedias.");
  await expect(page.locator("#news-list > li").first()).toHaveAttribute("lang", "en");
});

test("news: markup in stories stays text and only https Wikipedia links are shown", async ({ page, mock }) => {
  const feed = newsResponse("en", {
    stories: [
      ['Plain <img src="x" onerror="window.__pwned = 1"><script>window.__pwned = 2</script>text &lt;img src=x&gt; here', ["Safe link", "Bad link", "Http link"]],
      ["Second story", ["Other"]],
    ],
  });
  feed.news[0].links[1].content_urls.desktop.page = "javascript:window.__pwned=3";
  feed.news[0].links[2].content_urls.desktop.page = "http://en.wikipedia.org/wiki/Http_link";
  feed.news[1].links[0].content_urls.desktop.page = "https://evil.example/wiki/Other";
  await mock({ news: (route) => route.fulfill({ json: feed }) });
  await open(page, { local: LIVE });
  await waitFor(page, "news");
  const first = page.locator("#news-list > li").first();
  await expect(first.locator(".news-text")).toHaveText("Plain text <img src=x> here");
  await expect(page.locator("#news-list img, #news-list script")).toHaveCount(0);
  const links = page.locator("#news-list a");
  await expect(links).toHaveCount(1);
  await expect(links.first()).toHaveText("Safe link");
  await expect(links.first()).toHaveAttribute("href", "https://en.wikipedia.org/wiki/Safe_link");
  await expect(links.first()).toHaveAttribute("rel", "noopener noreferrer");
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
});

// --- Failures, retries, stale data ----------------------------------------------------------------------

const PROVIDER_NAMES = { news: "Wikipedia", weather: "Open-Meteo", rates: "Frankfurter", crypto: "CoinGecko" };
const MIN_GAP = { news: 30_000, weather: 30_000, rates: 30_000, crypto: 60_000 };

for (const name of Object.keys(PROVIDER_NAMES)) {
  test(`${name}: an HTTP 500 shows an error, the other widgets still load, and retry recovers`, async ({ page, mock }) => {
    const calls = await mock({ [name]: (route, url, n) => (n === 1 ? FAIL.http(500)(route) : DEFAULT_HANDLERS[name](route, url)) });
    await open(page, { local: LIVE });
    await waitFor(page, name, "error");
    const msg = card(page, name).locator("[data-msg]");
    await expect(msg).toContainText(`${PROVIDER_NAMES[name]} answered with an error (HTTP 500).`);
    for (const other of Object.keys(PROVIDER_NAMES).filter((n) => n !== name)) await waitFor(page, other);
    // Too soon: the page waits to respect the provider, then tries by itself.
    await msg.getByRole("button", { name: "Try again" }).click();
    await expect(card(page, name).locator("[data-msg]")).toContainText("Refresh possible again in");
    await quiet(page);
    expect(calls[name]).toHaveLength(1);
    await page.clock.runFor(MIN_GAP[name] + 1000);
    await waitFor(page, name);
    expect(calls[name]).toHaveLength(2);
    await expect(card(page, name).locator("[data-meta]")).toContainText("Updated");
  });

  test(`${name}: malformed and wrongly shaped answers are rejected`, async ({ page, mock }) => {
    await mock({ [name]: (route, url, n) => (n === 1 ? FAIL.malformed()(route) : FAIL.wrongShape()(route)) });
    await open(page, { local: LIVE });
    await waitFor(page, name, "error");
    await expect(card(page, name).locator("[data-msg]")).toContainText(`${PROVIDER_NAMES[name]} sent data this page could not use.`);
    await page.clock.fastForward(MIN + 1000);
    await expect(card(page, name).locator("[data-msg]")).toContainText("could not use");
    await expect(card(page, name).locator("[data-msg] .msg-hint").first()).toContainText("nothing from it is shown");
  });
}

test("a network failure and a timeout are told apart", async ({ page, mock }) => {
  await mock({ crypto: FAIL.network(), rates: FAIL.hang() });
  await open(page, { local: LIVE });
  await waitFor(page, "crypto", "error");
  await expect(card(page, "crypto").locator("[data-msg]")).toContainText("Could not reach CoinGecko.");
  await waitFor(page, "rates", "loading");
  await expect(card(page, "rates").locator("[data-msg]")).toContainText("Loading");
  await expect(card(page, "rates")).toHaveAttribute("aria-busy", "true");
  await page.clock.runFor(12_500);
  await waitFor(page, "rates", "error");
  await expect(card(page, "rates").locator("[data-msg]")).toContainText("Frankfurter did not answer in time.");
});

test("HTTP 429: the page waits for the provider's interval, or longer when Retry-After says so", async ({ page, mock }) => {
  // Retry-After is readable cross-origin only when the provider exposes it.
  const exposed = { "retry-after": "600", "access-control-expose-headers": "Retry-After" };
  const calls = await mock({
    crypto: (route, url, n) => (n === 1 ? FAIL.http(429, exposed)(route) : DEFAULT_HANDLERS.crypto(route, url)),
    rates: (route, url, n) => (n === 1 ? FAIL.http(429, { "retry-after": "7200" })(route) : DEFAULT_HANDLERS.rates(route, url)),
  });
  await open(page, { local: LIVE });
  await waitFor(page, "crypto", "error");
  await waitFor(page, "rates", "error");
  await expect(card(page, "crypto").locator("[data-msg]")).toContainText("CoinGecko is receiving too many requests");
  await expect(card(page, "crypto").locator("[data-msg]")).toContainText("Next try 13:15.");
  await page.clock.fastForward(6 * MIN);
  await page.clock.runFor(1000);
  await quiet(page);
  expect(calls.crypto).toHaveLength(1);
  await page.clock.fastForward(5 * MIN);
  await page.clock.runFor(1000);
  await waitFor(page, "crypto");
  expect(calls.crypto).toHaveLength(2);
  // Frankfurter's header was not exposed: one interval (an hour), not two.
  await page.clock.fastForward(50 * MIN);
  await page.clock.runFor(1000);
  await waitFor(page, "rates");
  expect(calls.rates).toHaveLength(2);
});

test("stale data stays on screen, marked with its age, when a refresh fails", async ({ page, mock }) => {
  const calls = await mock({ rates: (route, url, n) => (n === 1 ? DEFAULT_HANDLERS.rates(route, url) : FAIL.http(503)(route)) });
  await open(page, { local: LIVE });
  await waitFor(page, "rates");
  await page.clock.fastForward(61 * MIN);
  await page.clock.runFor(1000);
  await expect.poll(() => calls.rates.length).toBe(2);
  await waitFor(page, "rates", "error");
  await expect(page.locator("#rate-list > li")).toHaveCount(8);
  const meta = card(page, "rates").locator("[data-meta]");
  await expect(meta).toHaveText("Not updated since 13:05 (1 hour ago)");
  await expect(meta).toHaveClass(/is-stale/);
  await expect(card(page, "rates").locator("[data-msg]")).toContainText("HTTP 503");
});

test("a reload shows the cached answers with their age and asks again only when due", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "crypto");
  await page.clock.runFor(2 * MIN);
  await page.reload();
  await waitFor(page, "crypto");
  await expect(card(page, "crypto").locator("[data-meta]")).toHaveText("Updated 13:05 (2 minutes ago)");
  await expect(page.locator("#coin-list > li")).toHaveCount(6);
  await page.clock.runFor(2000);
  await quiet(page);
  expect(calls.crypto).toHaveLength(1);
  expect(calls.rates).toHaveLength(1);
  await page.clock.fastForward(3 * MIN);
  await page.clock.runFor(1000);
  await expect.poll(() => calls.crypto.length).toBe(2);
});

test("offline: a notice, data marked as old, and a refresh when back online", async ({ page, context, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "weather");
  await context.setOffline(true);
  await expect(page.locator("#offline")).toBeVisible();
  await expect(card(page, "weather").locator("[data-meta]")).toHaveText(/^Offline – showing data from 13:05/);
  await page.clock.fastForward(20 * MIN);
  await page.clock.runFor(1000);
  await quiet(page);
  expect(calls.weather).toHaveLength(1);
  await context.setOffline(false);
  await expect(page.locator("#offline")).toBeHidden();
  await expect.poll(() => calls.weather.length).toBe(2);
  await waitFor(page, "weather");
});

test("a hidden tab asks nothing; on return only the stale widgets refresh", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  for (const name of ["news", "weather", "rates", "crypto"]) await waitFor(page, name);
  await setVisibility(page, false);
  await page.clock.fastForward(20 * MIN);
  await page.clock.runFor(2000);
  await quiet(page);
  expect([calls.news.length, calls.weather.length, calls.rates.length, calls.crypto.length]).toEqual([1, 1, 1, 1]);
  await setVisibility(page, true);
  await expect.poll(() => [calls.news.length, calls.weather.length, calls.rates.length, calls.crypto.length]).toEqual([1, 2, 1, 2]);
});

test("manual refresh is throttled per provider", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "crypto");
  await waitFor(page, "news");
  await card(page, "crypto").getByRole("button", { name: "Refresh cryptocurrencies" }).click();
  await expect(card(page, "crypto").locator("[data-msg]")).toContainText(/Refresh possible again in (59|60) s/);
  await quiet(page);
  expect(calls.crypto).toHaveLength(1);
  await page.clock.runFor(31_000);
  await card(page, "news").getByRole("button", { name: "Refresh news from the world" }).click();
  await expect.poll(() => calls.news.length).toBe(2);
  await page.clock.runFor(30_000);
  await expect.poll(() => calls.crypto.length).toBe(2);
});

// --- Customising --------------------------------------------------------------------------------------

test("cities: search, add, reorder and remove, kept after reload", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "weather");
  await openSettings(page);
  await page.getByLabel("Find a city").fill("Reyk");
  await page.getByLabel("Find a city").press("Enter");
  await expect(page.locator("#city-results button")).toHaveCount(2);
  expect(new URL(calls.geocoding[0].url).searchParams.get("name")).toBe("Reyk");
  await page.getByRole("button", { name: "Add Reykjavík, Capital Region, Iceland" }).click();
  await expect(page.locator("#city-msg")).toHaveText("Reykjavík added.");
  await expect(page.locator("#city-list > li")).toHaveCount(11);
  await expect(page.locator("#city-input")).toBeFocused();
  // The world clocks follow at once; the weather asks again after a short pause.
  await expect(row(page, "#clock-list", "Reykjavík")).toContainText("Iceland");
  await page.clock.runFor(1000);
  await quiet(page);
  expect(calls.weather).toHaveLength(1);
  await page.clock.runFor(3000);
  await expect.poll(() => calls.weather.length).toBe(2);
  expect(new URL(calls.weather[1].url).searchParams.get("latitude").split(",").pop()).toBe("64.1355");
  await waitFor(page, "weather");
  await expect(page.locator("#weather-list > li").last().locator("h3")).toHaveText("Reykjavík");

  // Move Reykjavík up one place, then remove Tokyo.
  await page.getByRole("button", { name: "Move Reykjavík up" }).click();
  await expect(page.getByRole("button", { name: "Move Reykjavík up" })).toBeFocused();
  await expect(page.locator("#city-list > li").nth(9)).toContainText("Reykjavík");
  await page.getByRole("button", { name: "Remove Tokyo" }).click();
  await expect(page.locator("#city-list > li")).toHaveCount(10);
  await page.keyboard.press("Escape");
  await expect(page.locator("#settings")).toBeHidden();

  await page.reload();
  const names = await page.locator("#clock-list .cr-name").allTextContents();
  expect(names).toEqual(["Stockholm", "London", "New York", "Los Angeles", "São Paulo", "Johannesburg", "Dubai", "Mumbai", "Reykjavík", "Sydney"]);
});

test("cities: a failed search, no results and a full list are explained", async ({ page, mock }) => {
  const full = Array.from({ length: 16 }, (_, i) => ({ id: `c${i}`, name: `City ${i}`, country: "Test", cc: null, lat: i, lon: i, tz: "UTC" }));
  const settings = { v: 1, cities: full, base: "SEK", currencies: ["USD"], coins: ["bitcoin"], stocks: ["AAPL"], temp: "c", wind: "kmh", widgets: { news: true, weather: true, rates: true, crypto: true, stocks: true } };
  await mock({ geocoding: (route, url, n) => (n === 1 ? FAIL.http(500)(route) : n === 2 ? route.fulfill({ json: geocodingResponse(undefined) }) : route.fulfill({ json: geocodingResponse([PLACES.kathmandu]) })) });
  await open(page, { local: { [`${NS}.settings.v1`]: JSON.stringify(settings) } });
  await expect(page.locator("#clock-list > li")).toHaveCount(16);
  await openSettings(page);
  const input = page.getByLabel("Find a city");
  await input.fill("K");
  await input.press("Enter");
  await expect(page.locator("#city-msg")).toHaveText(/at least two letters/);
  await input.fill("Kath");
  await input.press("Enter");
  await expect(page.locator("#city-msg")).toContainText("Open-Meteo answered with an error (HTTP 500).");
  await input.press("Enter");
  await expect(page.locator("#city-msg")).toHaveText("No places found.");
  await input.press("Enter");
  await page.getByRole("button", { name: /^Add Kathmandu/ }).click();
  await expect(page.locator("#city-msg")).toHaveText("The list is full (at most 16). Remove one first.");
});

test("currencies: add one, change the base, remove one; rates and crypto follow", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "rates");
  await waitFor(page, "crypto");
  await openSettings(page);
  await page.getByLabel("Add a currency").selectOption("AUD");
  await page.locator("#currency-form").getByRole("button", { name: "Add" }).click();
  await expect(page.locator("#currency-msg")).toHaveText("AUD added.");
  await expect(row(page, "#rate-list", "AUD")).toBeVisible();
  await quiet(page);
  expect(calls.rates).toHaveLength(1);

  await page.getByLabel("Base currency").selectOption("EUR");
  await expect(page.locator("#currency-list > li").first()).toContainText("SEK");
  await expect(page.locator("#currency-list")).not.toContainText("Euro");
  await runUntilRequest(page, "rates", calls, 31);
  await expect.poll(() => calls.rates.length).toBe(2);
  expect(calls.rates[1].url).toBe("https://api.frankfurter.dev/v1/latest?base=EUR");
  await runUntilRequest(page, "crypto", calls, 62);
  await expect.poll(() => calls.crypto.length).toBe(2);
  expect(new URL(calls.crypto[1].url).searchParams.get("vs_currencies")).toBe("eur");
  await page.getByRole("button", { name: "Remove USD" }).click();
  await page.keyboard.press("Escape");
  await waitFor(page, "rates");
  await expect(row(page, "#rate-list", "SEK").locator(".row-value")).toHaveText("€0.08696 per 1 SEK");
  await expect(page.locator("#rate-list")).not.toContainText("USD");
  await waitFor(page, "crypto");
  await expect(row(page, "#coin-list", "BTC").locator(".row-value")).toHaveText("€82,000");

  await page.reload();
  await waitFor(page, "rates");
  expect(JSON.parse(await storage(page, "localStorage", `${NS}.settings.v1`))).toMatchObject({ base: "EUR", currencies: ["SEK", "GBP", "NOK", "DKK", "JPY", "CHF", "CNY", "AUD"] });
});

test("converter: amounts in both languages, invalid input and swapping", async ({ page, mock }) => {
  await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "rates");
  await expect(page.locator("#fx-result")).toHaveText("SEK 100.00 = US$9.13");
  await page.getByLabel("Amount").fill("1,234.5");
  await expect(page.locator("#fx-result")).toHaveText("SEK 1,234.50 = US$112.72");
  await page.getByLabel("Amount").fill("12abc");
  await expect(page.locator("#fx-error")).toHaveText("Enter an amount, for example 100 or 2,500.50.");
  await expect(page.getByLabel("Amount")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Amount").fill("50");
  await page.getByRole("button", { name: "Swap currencies" }).click();
  await expect(page.locator("#fx-result")).toHaveText("US$50.00 = SEK 547.62");
  await page.getByLabel("To", { exact: true }).selectOption("JPY");
  await expect(page.locator("#fx-result")).toHaveText("US$50.00 = JP¥7,619");
  await page.getByRole("button", { name: "Svenska" }).click();
  await page.getByLabel("Belopp").fill("1 234,5");
  await expect(page.locator("#fx-result")).toHaveText("1 234,50 US$ = 188 114 JPY");
});

test("coins: add from the list or by id, unknown ids are reported, invalid ids refused", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "crypto");
  await openSettings(page);
  await page.getByLabel("Add a coin").selectOption("litecoin");
  await page.locator("#coin-form").getByRole("button", { name: "Add" }).click();
  await expect(page.locator("#coin-msg")).toHaveText("LTC added.");
  await page.getByLabel("Or type a CoinGecko coin id").fill("Not valid!");
  await page.locator("#coin-custom-form").getByRole("button", { name: "Add" }).click();
  await expect(page.locator("#coin-msg")).toHaveText("That is not a valid CoinGecko id.");
  await page.getByLabel("Or type a CoinGecko coin id").fill("  Unknown-Coin ");
  await page.locator("#coin-custom-form").getByRole("button", { name: "Add" }).click();
  await expect(page.locator("#coin-msg")).toHaveText("UNKNOWN-COIN added.");
  await page.getByRole("button", { name: "Remove DOGE" }).click();
  await page.keyboard.press("Escape");
  // CoinGecko is asked at most once a minute, even after a settings change.
  await page.clock.runFor(10_000);
  await quiet(page);
  expect(calls.crypto).toHaveLength(1);
  await page.clock.runFor(51_000);
  await expect.poll(() => calls.crypto.length).toBe(2);
  expect(new URL(calls.crypto[1].url).searchParams.get("ids")).toBe("bitcoin,ethereum,solana,ripple,cardano,litecoin,unknown-coin");
  await waitFor(page, "crypto");
  await expect(row(page, "#coin-list", "LTC").locator(".row-value")).toHaveText("SEK 862.50");
  await expect(row(page, "#coin-list", "UNKNOWN-COIN")).toContainText("CoinGecko has no SEK price for UNKNOWN-COIN.");
  await expect(page.locator("#coin-list")).not.toContainText("DOGE");
  await page.reload();
  await expect(page.locator("#coin-list > li")).toHaveCount(7);
});

test("units and widgets: °F, m/s and a hidden widget are kept", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "weather");
  await openSettings(page);
  await page.getByLabel("°F").check();
  await page.getByLabel("m/s").check();
  await page.getByLabel("News", { exact: true }).uncheck();
  await page.keyboard.press("Escape");
  await expect(card(page, "news")).toBeHidden();
  await expect(page.locator("#weather-list > li").first().locator(".wx-temp")).toHaveText(/^\d+\s°F$/);
  await expect(page.locator("#weather-list > li").first().locator(".wx-extra")).toContainText("Wind 2 m/s");
  const newsCalls = calls.news.length;
  await page.reload();
  await waitFor(page, "weather");
  await expect(card(page, "news")).toBeHidden();
  await expect(page.locator("#weather-list > li").first().locator(".wx-temp")).toHaveText(/°F$/);
  await page.clock.fastForward(31 * MIN);
  await page.clock.runFor(1000);
  await quiet(page);
  expect(calls.news.length).toBe(newsCalls);
});

test("reset to defaults asks first and keeps the API key", async ({ page, mock }) => {
  await mock();
  await open(page, { local: LIVE, session: { [`${NS}.finnhub-key`]: TEST_KEY } });
  await openSettings(page);
  await page.getByRole("button", { name: "Remove Tokyo" }).click();
  await page.getByLabel("°F").check();
  await page.getByRole("button", { name: "Reset to defaults" }).click();
  await expect(page.locator("#reset-confirm")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.getByRole("button", { name: "Yes, reset" }).click();
  await expect(page.locator("#city-list > li")).toHaveCount(10);
  await expect(page.getByLabel("°C")).toBeChecked();
  await expect(page.getByRole("button", { name: "Reset to defaults" })).toBeFocused();
  expect(await storage(page, "sessionStorage", `${NS}.finnhub-key`)).toBe(TEST_KEY);
  expect(JSON.parse(await storage(page, "localStorage", `${NS}.settings.v1`)).temp).toBe("c");
});

test("settings dialog: keyboard opens and closes it, focus returns", async ({ page, mock }) => {
  await mock();
  await open(page);
  await page.locator("#open-settings").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Customise the dashboard" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#settings")).toBeHidden();
  await expect(page.locator("#open-settings")).toBeFocused();
  await page.locator("#open-settings").click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("#settings")).toBeHidden();
});

// --- Stocks and the API key ------------------------------------------------------------------------

test("stocks: without a key nothing is asked and no prices are shown", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  await waitFor(page, "crypto");
  await expect(page.locator("#key-intro")).toContainText("need your own free API key from Finnhub");
  await expect(page.locator("#stock-list > li")).toHaveCount(0);
  await expect(card(page, "stocks").getByRole("button", { name: "Refresh stocks" })).toBeDisabled();
  await page.clock.fastForward(6 * MIN);
  await page.clock.runFor(1000);
  await quiet(page);
  expect(calls.stocks).toHaveLength(0);
});

test("stocks: the key stays in sessionStorage, goes only to Finnhub in a header, and can be removed", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: LIVE });
  const input = page.getByLabel("Finnhub API key");
  await input.fill("short");
  await page.getByRole("button", { name: "Use key" }).click();
  await expect(page.locator("#key-error")).toHaveText(/does not look like an API key/);
  await expect(input).toBeFocused();
  await quiet(page);
  expect(calls.stocks).toHaveLength(0);

  await input.fill(TEST_KEY);
  await page.getByRole("button", { name: "Use key" }).click();
  await expect(page.locator("#key-where")).toHaveText("A Finnhub key is in use for this tab only.");
  await expect(page.getByRole("button", { name: "Remove key" })).toBeFocused();
  await page.clock.runFor(2000);
  await waitFor(page, "stocks");
  await expect(page.locator("#stock-list > li")).toHaveCount(6);
  await expect(row(page, "#stock-list", "AAPL").locator(".row-value")).toHaveText("231.45");
  await expect(row(page, "#stock-list", "AAPL").locator(".row-change")).toHaveText("+2.31 (+1.01%)");
  await expect(row(page, "#stock-list", "AAPL")).toContainText("Last price Tue 15 Dec 22:00");

  expect(calls.stocks).toHaveLength(6);
  for (const call of calls.stocks) {
    expect(call.headers["x-finnhub-token"]).toBe(TEST_KEY);
    expect(call.url).not.toContain(TEST_KEY);
    expect(call.headers.referer).toBeUndefined();
  }
  for (const name of ["news", "weather", "rates", "crypto", "geocoding"]) for (const call of calls[name]) expect(JSON.stringify(call)).not.toContain(TEST_KEY);
  expect(page.url()).not.toContain(TEST_KEY);
  expect(await page.evaluate(() => document.documentElement.outerHTML)).not.toContain(TEST_KEY);
  expect(await page.evaluate(() => [...document.querySelectorAll("input")].map((i) => i.value).join("|"))).not.toContain(TEST_KEY);
  expect(await storage(page, "sessionStorage", `${NS}.finnhub-key`)).toBe(TEST_KEY);
  expect(await storage(page, "localStorage", `${NS}.finnhub-key`)).toBeNull();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(TEST_KEY);

  await page.getByRole("button", { name: "Remove key" }).click();
  await expect(card(page, "stocks").locator("[data-msg]")).toContainText("The key was removed from this browser.");
  await expect(page.locator("#stock-list > li")).toHaveCount(0);
  await expect(input).toBeFocused();
  expect(await storage(page, "sessionStorage", `${NS}.finnhub-key`)).toBeNull();
  expect(await storage(page, "localStorage", `${NS}.finnhub-key`)).toBeNull();
  expect(await storage(page, "localStorage", `${NS}.cache.stocks`)).toBeNull();
  await page.clock.fastForward(6 * MIN);
  await page.clock.runFor(1000);
  await quiet(page);
  expect(calls.stocks).toHaveLength(6);
});

test("stocks: a remembered key goes to localStorage and survives a new tab", async ({ page, context, mock }) => {
  await mock();
  await open(page, { local: LIVE });
  await page.getByLabel("Finnhub API key").fill(TEST_KEY);
  await page.getByLabel("Remember the key on this device").check();
  await page.getByRole("button", { name: "Use key" }).click();
  await expect(page.locator("#key-where")).toHaveText("A Finnhub key is remembered on this device.");
  expect(await storage(page, "localStorage", `${NS}.finnhub-key`)).toBe(TEST_KEY);
  expect(await storage(page, "sessionStorage", `${NS}.finnhub-key`)).toBeNull();
  const second = await context.newPage();
  await mockApis(second);
  await second.goto(PAGE);
  await expect(second.locator("#key-where")).toHaveText("A Finnhub key is remembered on this device.");
  await second.close();
});

test("stocks: a refused key, an unknown symbol and an invalid symbol", async ({ page, mock }) => {
  const calls = await mock({ stocks: (route, url, n) => (n <= 6 ? FAIL.http(401)(route) : DEFAULT_HANDLERS.stocks(route, url)) });
  await open(page, { local: LIVE, session: { [`${NS}.finnhub-key`]: TEST_KEY } });
  await waitFor(page, "stocks", "error");
  await expect(card(page, "stocks").locator("[data-msg]")).toContainText("Finnhub did not accept the API key (HTTP 401/403).");
  await openSettings(page);
  const symbol = page.getByLabel("Add a ticker symbol");
  await symbol.fill("<b>");
  await symbol.press("Enter");
  await expect(page.locator("#stock-msg")).toContainText("Use 1–15 letters");
  await symbol.fill("zzzz");
  await symbol.press("Enter");
  await expect(page.locator("#stock-msg")).toHaveText("ZZZZ added.");
  await page.keyboard.press("Escape");
  await runUntilRequest(page, "stocks", calls, 31);
  await expect.poll(() => calls.stocks.length).toBe(13);
  await waitFor(page, "stocks");
  await expect(row(page, "#stock-list", "ZZZZ")).toContainText("Finnhub has no quote for ZZZZ.");
  await expect(row(page, "#stock-list", "MSFT").locator(".row-value")).toHaveText("418.20");
});

// --- Stored data that cannot be used ------------------------------------------------------------------------

test("corrupt settings: defaults, a notice and a backup of the original", async ({ page, mock }) => {
  await mock();
  await open(page, { local: { [`${NS}.settings.v1`]: "{broken json" } });
  await expect(page.locator("#storage-notice")).toContainText("Your saved settings could not be read");
  await expect(page.locator("#clock-list > li")).toHaveCount(10);
  const backups = await page.evaluate((ns) => Object.keys(localStorage).filter((k) => k.startsWith(`${ns}.settings.backup-`)), NS);
  expect(backups).toHaveLength(1);
  await expect(page.locator("#storage-notice")).toContainText(backups[0]);
  expect(await storage(page, "localStorage", backups[0])).toBe("{broken json");
  expect(JSON.parse(await storage(page, "localStorage", `${NS}.settings.v1`)).v).toBe(1);
  await page.getByRole("button", { name: "Svenska" }).click();
  await expect(page.locator("#storage-notice")).toContainText("De sparade inställningarna gick inte att läsa");
});

test("partly invalid settings keep what is valid", async ({ page, mock }) => {
  await mock();
  const settings = { v: 1, cities: [{ id: "x", name: "Bad", lat: 1, lon: 1, tz: "Not/AZone" }, { id: "oslo", name: "Oslo", cc: "NO", lat: 59.91, lon: 10.75, tz: "Europe/Oslo" }], base: "SEK", currencies: ["USD", "XXX"], coins: ["bitcoin"], stocks: ["AAPL"], temp: "f", wind: "ms", widgets: { news: true, weather: true, rates: true, crypto: true, stocks: true } };
  await open(page, { local: { [`${NS}.settings.v1`]: JSON.stringify(settings) } });
  await expect(page.locator("#storage-notice")).toContainText("2 saved settings could not be used");
  await expect(page.locator("#clock-list > li")).toHaveCount(1);
  await expect(page.locator("#clock-list")).toContainText("Oslo");
  await expect(page.locator("#clock-list")).toContainText("Norway");
});

test("unusable cache entries and a malformed stored key are ignored and removed", async ({ page, mock }) => {
  const calls = await mock();
  await open(page, { local: { ...LIVE, [`${NS}.cache.crypto`]: "garbage", [`${NS}.cache.rates`]: JSON.stringify({ v: 1, savedAt: Date.parse("2026-12-16T12:00:00Z"), key: "rates|SEK", body: { base: "SEK", rates: "none" } }) }, session: { [`${NS}.finnhub-key`]: "bad key!" } });
  await waitFor(page, "crypto");
  await waitFor(page, "rates");
  await quiet(page);
  expect(calls.crypto).toHaveLength(1);
  expect(calls.rates).toHaveLength(1);
  expect(calls.stocks).toHaveLength(0);
  expect(await storage(page, "sessionStorage", `${NS}.finnhub-key`)).toBeNull();
  await expect(page.locator("#key-form")).toBeVisible();
});

test("blocked storage: the page works and says changes will not be kept", async ({ page, mock }) => {
  await mock();
  await page.addInitScript(() => {
    const denied = () => {
      throw new DOMException("denied", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", { configurable: true, get: denied });
    Object.defineProperty(window, "sessionStorage", { configurable: true, get: denied });
  });
  await page.clock.install({ time: new Date("2026-12-16T12:05:09Z") });
  await page.goto(PAGE);
  await expect(page.locator("#clock-list > li")).toHaveCount(10);
  await page.locator("#open-settings").click();
  await page.getByLabel("°F").check();
  await expect(page.locator("#storage-notice")).toContainText("does not let the page store anything");
});

// --- Security headers in the page ----------------------------------------------------------------------------

test("the CSP allows exactly the provider hosts and nothing inline", async ({ page, mock }) => {
  await mock();
  await open(page);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  const directives = Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
  expect(directives["default-src"]).toEqual(["'self'"]);
  expect(directives["connect-src"].sort()).toEqual(["https://api.coingecko.com", "https://api.frankfurter.dev", "https://api.open-meteo.com", "https://en.wikipedia.org", "https://finnhub.io", "https://geocoding-api.open-meteo.com", "https://sv.wikipedia.org"]);
  expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*/);
  // A request to any other host is refused by the browser.
  const refused = await page.evaluate(() => fetch("https://example.com/").then(() => "loaded", () => "refused"));
  expect(refused).toBe("refused");
});
