// Unit tests of the pure modules (no browser): calendar and time zones, formatting,
// conversion, response validation, stored data and request URLs.
import { expect, test } from "@playwright/test";
import { ApiError, cryptoUrl, fetchJson, geocodingUrl, newsUrl, normalizeQuery, parseRetryAfter, quoteUrl, ratesUrl, weatherUrl } from "../api.js";
import * as F from "../format.js";
import { basePerUnit, convert, crossRate, unitsPerBase } from "../fx.js";
import { LANGS, UI, pickLang } from "../i18n.js";
import {
  COINS,
  DEFAULT_CITIES,
  ECB_CURRENCIES,
  KEYS,
  LIMITS,
  addUnique,
  coinLabel,
  defaultSettings,
  isApiKey,
  isStockSymbol,
  move,
  normalizeCity,
  normalizeCoinId,
  normalizeStockSymbol,
  parseCache,
  parseLive,
  parseSettings,
  serializeCache,
  serializeSettings,
} from "../storage.js";
import {
  dayDiff,
  dayOfYear,
  daysInYear,
  describeNow,
  formatOffsetDiff,
  formatUtcOffset,
  isDaytimeHour,
  isValidTimeZone,
  isoWeek,
  isoWeekday,
  monthWeeks,
  msToNextSecond,
  offsetMinutes,
  utcDatePath,
  weeksInYear,
  worldClock,
  zonedParts,
} from "../time.js";
import { htmlToText, safeHttpsUrl, validateCrypto, validateGeocoding, validateNews, validateQuote, validateRates, validateWeather } from "../validate.js";
import { WMO_CODES, describeWeather, iconKind } from "../wmo.js";
import { PLACES, cryptoFromUrl, geocodingResponse, newsResponse, oneForecast, quoteResponse, ratesResponse } from "./fixtures.mjs";

const MINUS = "−";
const NBSP = " ";
const clone = (v) => JSON.parse(JSON.stringify(v));
const at = (iso) => new Date(iso).getTime();

// --- Calendar ------------------------------------------------------------------------------------

test.describe("ISO weeks and days of the year", () => {
  test("week numbers around New Year, including 53-week years", () => {
    const cases = [
      ["2026-12-16", 51, 2026],
      ["2026-12-28", 53, 2026],
      ["2026-12-31", 53, 2026],
      ["2027-01-01", 53, 2026],
      ["2027-01-03", 53, 2026],
      ["2027-01-04", 1, 2027],
      ["2020-12-31", 53, 2020],
      ["2021-01-01", 53, 2020],
      ["2021-01-03", 53, 2020],
      ["2021-01-04", 1, 2021],
      ["2024-12-30", 1, 2025],
      ["2025-12-29", 1, 2026],
      ["2026-01-01", 1, 2026],
      ["2015-12-31", 53, 2015],
      ["2016-01-01", 53, 2015],
      ["2018-12-31", 1, 2019],
      ["2008-12-29", 1, 2009],
      ["2010-01-03", 53, 2009],
    ];
    for (const [date, week, weekYear] of cases) {
      const [y, m, d] = date.split("-").map(Number);
      expect(isoWeek(y, m, d), date).toEqual({ week, weekYear });
    }
    expect([2015, 2020, 2026, 2032].map(weeksInYear)).toEqual([53, 53, 53, 53]);
    expect([2021, 2024, 2025, 2027].map(weeksInYear)).toEqual([52, 52, 52, 52]);
  });

  test("every day of 2019-2031 lies in a week 1..52/53 and weeks advance on Mondays", () => {
    let previous = null;
    for (let t = Date.UTC(2019, 0, 1); t < Date.UTC(2032, 0, 1); t += 86_400_000) {
      const d = new Date(t);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const day = d.getUTCDate();
      const w = isoWeek(y, m, day);
      expect(w.week).toBeGreaterThanOrEqual(1);
      expect(w.week).toBeLessThanOrEqual(weeksInYear(w.weekYear));
      if (previous) {
        const monday = isoWeekday(y, m, day) === 1;
        const changed = w.week !== previous.week || w.weekYear !== previous.weekYear;
        expect(changed).toBe(monday);
      }
      previous = w;
    }
  });

  test("month calendars: whole ISO weeks with their numbers", () => {
    const summary = (y, m) => monthWeeks(y, m).map((w) => `${w.week}:${w.days[0].day}-${w.days[6].day}`);
    expect(summary(2026, 12)).toEqual(["49:30-6", "50:7-13", "51:14-20", "52:21-27", "53:28-3"]);
    expect(summary(2027, 1)).toEqual(["53:28-3", "1:4-10", "2:11-17", "3:18-24", "4:25-31"]);
    expect(summary(2026, 2)).toEqual(["5:26-1", "6:2-8", "7:9-15", "8:16-22", "9:23-1"]);
    expect(summary(2021, 2)).toEqual(["5:1-7", "6:8-14", "7:15-21", "8:22-28"]); // February 2021 fits four weeks
    expect(summary(2027, 5)).toHaveLength(6); // starts on a Saturday, 31 days
    const jan = monthWeeks(2027, 1);
    expect(jan[0].weekYear).toBe(2026);
    expect(jan[0].days.map((d) => d.inMonth)).toEqual([false, false, false, false, true, true, true]);
    expect(jan[0].days[0]).toEqual({ year: 2026, month: 12, day: 28, inMonth: false });
  });

  test("weekday, day of year and leap years", () => {
    expect(isoWeekday(2026, 12, 16)).toBe(3); // Wednesday
    expect(isoWeekday(2026, 12, 20)).toBe(7); // Sunday
    expect(isoWeekday(2027, 1, 4)).toBe(1); // Monday
    expect(dayOfYear(2026, 1, 1)).toBe(1);
    expect(dayOfYear(2026, 12, 16)).toBe(350);
    expect(dayOfYear(2026, 12, 31)).toBe(365);
    expect(dayOfYear(2024, 12, 31)).toBe(366);
    expect(dayOfYear(2024, 3, 1)).toBe(61);
    expect([2024, 2000, 1900, 2100, 2026].map(daysInYear)).toEqual([366, 366, 365, 365, 365]);
    expect(dayDiff({ year: 2027, month: 1, day: 1 }, { year: 2026, month: 12, day: 31 })).toBe(1);
    expect(dayDiff({ year: 2026, month: 3, day: 1 }, { year: 2026, month: 3, day: 30 })).toBe(-29);
  });
});

// --- Time zones ------------------------------------------------------------------------------------

test.describe("time zones and world clocks", () => {
  test("zoned wall-clock parts and offsets, including half and three-quarter hours", () => {
    const now = at("2026-12-16T12:05:09Z");
    expect(zonedParts(now, "Europe/Stockholm")).toEqual({ year: 2026, month: 12, day: 16, hour: 13, minute: 5, second: 9, weekday: 3 });
    expect(offsetMinutes(now, "Europe/Stockholm")).toBe(60);
    expect(offsetMinutes(now, "Asia/Kolkata")).toBe(330);
    expect(offsetMinutes(now, "Asia/Kathmandu")).toBe(345);
    expect(offsetMinutes(now, "America/St_Johns")).toBe(-210);
    expect(offsetMinutes(now, "America/New_York")).toBe(-300);
    expect(offsetMinutes(now, "Australia/Sydney")).toBe(660); // summer time in December
    expect(offsetMinutes(now, "UTC")).toBe(0);
    expect(zonedParts(at("2026-12-16T00:00:00Z"), "UTC").hour).toBe(0); // never "24"
  });

  test("daylight saving time changes the offset on the right instant", () => {
    // Europe switches on the last Sunday of March at 01:00 UTC: 29 March 2026.
    expect(offsetMinutes(at("2026-03-29T00:59:59Z"), "Europe/Stockholm")).toBe(60);
    expect(offsetMinutes(at("2026-03-29T01:00:00Z"), "Europe/Stockholm")).toBe(120);
    expect(zonedParts(at("2026-03-29T01:00:00Z"), "Europe/Stockholm").hour).toBe(3);
    // The US switches on the second Sunday of March: 8 March 2026, 02:00 local (07:00 UTC).
    expect(offsetMinutes(at("2026-03-08T06:59:00Z"), "America/New_York")).toBe(-300);
    expect(offsetMinutes(at("2026-03-08T07:00:00Z"), "America/New_York")).toBe(-240);
  });

  test("world clock differences and date shifts from Stockholm", () => {
    const late = at("2026-12-16T23:30:00Z"); // 00:30 on 17 December in Stockholm
    const tokyo = worldClock(late, "Asia/Tokyo", "Europe/Stockholm");
    expect(tokyo).toMatchObject({ diffMinutes: 480, dayShift: 0 });
    expect(tokyo.parts).toMatchObject({ day: 17, hour: 8, minute: 30 });
    const ny = worldClock(late, "America/New_York", "Europe/Stockholm");
    expect(ny).toMatchObject({ diffMinutes: -360, dayShift: -1 });
    expect(ny.parts).toMatchObject({ day: 16, hour: 18, minute: 30 });
    const mumbai = worldClock(late, "Asia/Kolkata", "Europe/Stockholm");
    expect(mumbai).toMatchObject({ diffMinutes: 270, dayShift: 0 });
    expect(mumbai.parts).toMatchObject({ hour: 5, minute: 0 });

    const noon = at("2026-12-16T12:00:00Z");
    expect(worldClock(noon, "Pacific/Kiritimati", "Europe/Stockholm")).toMatchObject({ diffMinutes: 780, dayShift: 1 });
    expect(worldClock(noon, "Pacific/Pago_Pago", "Europe/Stockholm")).toMatchObject({ diffMinutes: -720, dayShift: 0 });
    // 20:00 UTC: 01:30 on the 17th in India, 09:00 on the 16th in American Samoa.
    expect(worldClock(at("2026-12-16T20:00:00Z"), "Pacific/Pago_Pago", "Asia/Kolkata")).toMatchObject({ diffMinutes: -990, dayShift: -1 });
    expect(worldClock(noon, "Europe/Stockholm", "Europe/Stockholm")).toMatchObject({ diffMinutes: 0, dayShift: 0 });
    // Year boundary: already 2027 in Sydney.
    const nye = worldClock(at("2026-12-31T14:00:00Z"), "Australia/Sydney", "Europe/London");
    expect(nye.dayShift).toBe(1);
    expect(nye.parts).toMatchObject({ year: 2027, month: 1, day: 1, hour: 1 });
  });

  test("describeNow gathers week, day of year and offset in the viewer's zone", () => {
    const info = describeNow(at("2026-12-31T23:30:00Z"), "Europe/Stockholm"); // 00:30 on 1 Jan 2027
    expect(info.parts).toMatchObject({ year: 2027, month: 1, day: 1, hour: 0, minute: 30 });
    expect(info).toMatchObject({ week: 53, weekYear: 2026, dayOfYear: 1, daysInYear: 365, offset: 60 });
    expect(describeNow(at("2026-12-31T23:30:00Z"), "UTC")).toMatchObject({ week: 53, dayOfYear: 365 });
  });

  test("offset labels, time zone names and timer alignment", () => {
    expect(formatUtcOffset(60)).toBe("UTC+01:00");
    expect(formatUtcOffset(330)).toBe("UTC+05:30");
    expect(formatUtcOffset(-210)).toBe(`UTC${MINUS}03:30`);
    expect(formatUtcOffset(0)).toBe("UTC+00:00");
    expect(formatOffsetDiff(0)).toBe("±0 h");
    expect(formatOffsetDiff(540)).toBe("+9 h");
    expect(formatOffsetDiff(270)).toBe("+4:30 h");
    expect(formatOffsetDiff(345)).toBe("+5:45 h");
    expect(formatOffsetDiff(-570)).toBe(`${MINUS}9:30 h`);
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    for (const bad of ["Mars/Olympus", "", null, 42, "../etc/passwd", "x".repeat(65)]) expect(isValidTimeZone(bad)).toBe(false);
    expect(msToNextSecond(1_000_250)).toBe(750);
    expect(msToNextSecond(1_000_000)).toBe(1000);
    expect(msToNextSecond(999)).toBe(1);
    expect(isDaytimeHour(6)).toBe(true);
    expect(isDaytimeHour(17)).toBe(true);
    expect(isDaytimeHour(18)).toBe(false);
    expect(isDaytimeHour(5)).toBe(false);
    expect(utcDatePath(at("2026-12-31T23:30:00Z"))).toEqual({ yyyy: "2026", mm: "12", dd: "31" });
    expect(utcDatePath(at("2027-01-01T00:00:00Z"))).toEqual({ yyyy: "2027", mm: "01", dd: "01" });
  });
});

// --- Formatting -------------------------------------------------------------------------------------

test.describe("formatting in Swedish and English", () => {
  test("numbers: thousands, decimals and the minus sign", () => {
    expect(F.num(1234567.891, "sv")).toBe(`1${NBSP}234${NBSP}567,89`);
    expect(F.num(1234567.891, "en")).toBe("1,234,567.89");
    expect(F.num(-3.5, "sv", { max: 1 })).toBe(`${MINUS}3,5`);
    expect(F.num(-3.5, "en", { max: 1 })).toBe(`${MINUS}3.5`);
    expect(F.num(-0.3, "sv", { max: 0 })).toBe("0");
    expect(F.num(-0.004, "en")).toBe("0");
    expect(F.num(2, "sv", { min: 2, max: 2 })).toBe("2,00");
    expect(F.num(NaN, "sv")).toBe("–");
    expect(F.num(Infinity, "en")).toBe("–");
    expect(F.num("12", "en")).toBe("–");
  });

  test("money, rates and percentage changes", () => {
    expect(F.money(1234.5, "SEK", "sv", { decimals: 2 })).toBe(`1${NBSP}234,50${NBSP}kr`);
    expect(F.money(943000, "SEK", "sv")).toBe(`943${NBSP}000${NBSP}kr`);
    expect(F.money(10.9512, "SEK", "sv")).toBe(`10,95${NBSP}kr`);
    expect(F.money(0.071884, "SEK", "sv")).toBe(`0,07188${NBSP}kr`);
    expect(F.money(1234.5, "USD", "en", { decimals: 2 })).toBe("US$1,234.50");
    expect(F.money(1234.5, "SEK", "en", { decimals: 2 })).toBe(`SEK${NBSP}1,234.50`);
    expect(F.money(-5, "EUR", "sv", { decimals: 2 })).toBe(`${MINUS}5,00${NBSP}€`);
    expect(F.money(NaN, "EUR", "en")).toBe("–");
    expect(F.priceDecimals(943000)).toBe(0);
    expect(F.priceDecimals(24.15)).toBe(2);
    expect(F.priceDecimals(0.11)).toBe(4);
    expect(F.priceDecimals(0.000012345)).toBe(8);
    expect(F.rate(0.0913043, "sv")).toBe("0,091304");
    expect(F.rate(13.9130, "en")).toBe("13.913");
    expect(F.rate(1534.2, "en")).toBe("1,534.20");
    expect(F.rate(0, "en")).toBe("–");
    expect(F.rate(-1, "en")).toBe("–");
    expect(F.percentChange(-1.234, "sv")).toBe(`${MINUS}1,23${NBSP}%`);
    expect(F.percentChange(1.234, "en")).toBe("+1.23%");
    expect(F.percentChange(-0.001, "en")).toBe("0.00%");
    expect(F.percentChange(12.1, "sv", 1)).toBe(`+12,1${NBSP}%`);
    expect(F.trend(0.004)).toBe("flat");
    expect(F.trend(0.006)).toBe("up");
    expect(F.trend(-2)).toBe("down");
    expect(F.trend(null)).toBe("flat");
    expect(F.currencyDigits("JPY")).toBe(0);
    expect(F.currencyDigits("SEK")).toBe(2);
    expect(F.currencyName("USD", "sv")).toBe("amerikansk dollar");
    expect(F.currencyName("USD", "en")).toBe("US Dollar");
    expect(F.regionName("JP", "sv")).toBe("Japan");
    expect(F.regionName("ZA", "sv")).toBe("Sydafrika");
    expect(F.regionName("zz", "en")).toBeNull();
  });

  test("times, dates, weekdays and ages", () => {
    const now = at("2026-12-16T12:05:09Z");
    expect(F.clockTime(now, "sv", "Europe/Stockholm", { seconds: true })).toBe("13:05:09");
    expect(F.clockTime(now, "en", "Asia/Kolkata")).toBe("17:35");
    expect(F.clockTime(at("2026-12-16T23:00:00Z"), "en", "Europe/Stockholm")).toBe("00:00");
    expect(F.longDate(now, "sv", "Europe/Stockholm")).toBe("onsdag 16 december 2026");
    expect(F.longDate(now, "en", "Europe/Stockholm")).toBe("Wednesday 16 December 2026");
    expect(F.shortDate(now, "sv", "Europe/Stockholm")).toBe("ons 16 dec");
    expect(F.shortDate(now, "en", "Europe/Stockholm")).toBe("Wed 16 Dec");
    expect(F.weekdayName(now, "sv", "Asia/Tokyo", "short")).toBe("ons");
    expect(F.weekdayName(at("2026-12-16T23:30:00Z"), "en", "Asia/Tokyo")).toBe("Thursday");
    expect(F.calendarDate("2026-12-15", "sv")).toBe("15 december 2026");
    expect(F.calendarDate("2026-12-15", "en")).toBe("15 December 2026");
    expect(F.calendarWeekday("2026-12-17", "sv")).toBe("tors");
    expect(F.calendarWeekday("2026-12-17", "en")).toBe("Thu");
    expect(F.relativeAge(10_000, "sv")).toBe("just nu");
    expect(F.relativeAge(10_000, "en")).toBe("just now");
    expect(F.relativeAge(5 * 60_000, "sv")).toBe("för 5 minuter sedan");
    expect(F.relativeAge(60_000, "en")).toBe("1 minute ago");
    expect(F.relativeAge(3 * 3_600_000, "en")).toBe("3 hours ago");
    expect(F.relativeAge(3 * 86_400_000, "sv")).toBe("för 3 dagar sedan");
    expect(F.relativeAge(NaN, "sv")).toBe("–");
  });

  test("temperature, wind and percent", () => {
    expect(F.temperature(-3.6, "c", "sv")).toBe(`${MINUS}4${NBSP}°C`);
    expect(F.temperature(-0.3, "c", "en")).toBe(`0${NBSP}°C`);
    expect(F.temperature(20, "f", "en")).toBe(`68${NBSP}°F`);
    expect(F.temperature(-40, "f", "sv")).toBe(`${MINUS}40${NBSP}°F`);
    expect(F.degrees(4.4, "c", "sv")).toBe("4°");
    expect(F.degrees(0, "f", "sv")).toBe("32°");
    expect(F.wind(18, "kmh", "sv")).toBe(`18${NBSP}km/h`);
    expect(F.wind(18, "ms", "sv")).toBe(`5${NBSP}m/s`);
    expect(F.wind(16.09344, "mph", "en")).toBe(`10${NBSP}mph`);
    expect(F.percent(40, "sv")).toBe(`40${NBSP}%`);
    expect(F.percent(40, "en")).toBe("40%");
    expect(F.temperature(undefined, "c", "en")).toBe("–");
  });

  test("amounts typed in either language", () => {
    const cases = [
      ["100", 100, 100],
      ["1 234,5", 1234.5, 1234.5],
      [`2${NBSP}500,50`, 2500.5, 2500.5],
      ["1,234.5", 1234.5, 1234.5],
      ["1.234,56", 1234.56, 1234.56],
      ["1,5", 1.5, 1.5],
      ["1,234", 1234, 1.234],
      ["12,345,678", 12345678, null],
      ["1.234.567", 1234567, 1234567],
      ["0.5", 0.5, 0.5],
      [".5", 0.5, 0.5],
      ["5.", 5, 5],
      ["1'000", 1000, 1000],
    ];
    for (const [text, en, sv] of cases) {
      expect(F.parseAmount(text, "en"), `en ${text}`).toBe(en);
      expect(F.parseAmount(text, "sv"), `sv ${text}`).toBe(sv);
    }
    for (const bad of ["", " ", "abc", "1e5", "-5", "1.2.3", ",", ".", "1,2,3", "12abc", "1".repeat(41), "1".repeat(17), null, 5]) {
      expect(F.parseAmount(bad, "en"), String(bad)).toBeNull();
      expect(F.parseAmount(bad, "sv"), String(bad)).toBeNull();
    }
  });
});

// --- Conversion ---------------------------------------------------------------------------------------

test.describe("currency conversion", () => {
  const rates = { USD: 0.0913, EUR: 0.08696, JPY: 13.913 }; // per 1 SEK

  test("conversion through the base currency", () => {
    expect(unitsPerBase("SEK", "SEK", rates)).toBe(1);
    expect(unitsPerBase("USD", "SEK", rates)).toBe(0.0913);
    expect(unitsPerBase("GBP", "SEK", rates)).toBeNull();
    expect(convert(100, "SEK", "USD", "SEK", rates)).toBeCloseTo(9.13, 10);
    expect(convert(100, "USD", "SEK", "SEK", rates)).toBeCloseTo(1095.29, 2);
    expect(convert(1, "EUR", "USD", "SEK", rates)).toBeCloseTo(0.0913 / 0.08696, 12);
    expect(convert(250, "JPY", "JPY", "SEK", rates)).toBe(250);
    expect(crossRate("USD", "JPY", "SEK", rates)).toBeCloseTo(13.913 / 0.0913, 10);
    expect(basePerUnit("USD", "SEK", rates)).toBeCloseTo(10.9529, 4);
    expect(basePerUnit("XXX", "SEK", rates)).toBeNull();
    // A round trip returns the amount.
    expect(convert(convert(123.45, "EUR", "JPY", "SEK", rates), "JPY", "EUR", "SEK", rates)).toBeCloseTo(123.45, 10);
  });

  test("missing or unusable rates and amounts give null, never a made-up number", () => {
    expect(convert(100, "SEK", "GBP", "SEK", rates)).toBeNull();
    expect(convert(100, "GBP", "SEK", "SEK", rates)).toBeNull();
    expect(convert(-1, "SEK", "USD", "SEK", rates)).toBeNull();
    expect(convert(NaN, "SEK", "USD", "SEK", rates)).toBeNull();
    expect(convert(100, "SEK", "USD", "SEK", { USD: 0 })).toBeNull();
    expect(convert(100, "SEK", "USD", "SEK", { USD: -2 })).toBeNull();
    expect(convert(100, "SEK", "USD", "SEK", { USD: "0.09" })).toBeNull();
    expect(convert(100, "SEK", "USD", "SEK", null)).toBeNull();
  });
});

// --- Validation of provider responses ----------------------------------------------------------------

test.describe("news validation (Wikipedia featured feed)", () => {
  test("stories become plain text with at most three https Wikipedia links", () => {
    const result = validateNews(newsResponse("en"));
    expect(result.ok).toBe(true);
    expect(result.items).toHaveLength(4);
    expect(result.items[0].text).toBe("The Test Summit on ocean research ends with a joint statement & new targets.");
    expect(result.items[0].links).toEqual([
      { title: "Test Summit", url: "https://en.wikipedia.org/wiki/Test_Summit" },
      { title: "Ocean research", url: "https://en.wikipedia.org/wiki/Ocean_research" },
    ]);
  });

  test("HTML, scripts, entities and control characters are reduced to text", () => {
    expect(htmlToText('<img src=x onerror="alert(1)">Hi <script>alert(2)</script><b>there</b>')).toBe("Hi there");
    expect(htmlToText("<style>p{}</style>a &lt;b&gt; &amp; &#228; &#x1F600; &nbsp;c")).toBe("a <b> & ä 😀 c");
    expect(htmlToText("x &#0; &#xD800; &#99999999; y")).toBe("x &#99999999; y");
    expect(htmlToText(`a‮b\u0000c`)).toBe("a b c");
    expect(htmlToText("<!-- unterminated comment")).toBeNull();
    expect(htmlToText("text <a href='x' unterminated")).toBe("text");
    expect(htmlToText(42)).toBeNull();
    expect(Array.from(htmlToText("x".repeat(2000)))).toHaveLength(600);
  });

  test("only https links on Wikipedia hosts are kept", () => {
    const ok = (u) => safeHttpsUrl(u, (h) => /\.wikipedia\.org$/.test(h));
    expect(ok("https://sv.wikipedia.org/wiki/Test")).toBe("https://sv.wikipedia.org/wiki/Test");
    for (const bad of ["http://en.wikipedia.org/wiki/A", "javascript:alert(1)", "data:text/html,x", "https://evil.example/wiki/A", "https://user:pw@en.wikipedia.org/", "https://en.wikipedia.org:8443/", "//en.wikipedia.org/wiki/A", "./A", "", null, "https://en.wikipedia.org.evil.example/"]) {
      expect(ok(bad), String(bad)).toBeNull();
    }
    const feed = newsResponse("en");
    feed.news[0].links[0].content_urls.desktop.page = "javascript:alert(1)";
    feed.news[0].links[1].content_urls.desktop.page = "http://en.wikipedia.org/wiki/X";
    feed.news[1].links[0].content_urls.desktop.page = "https://phish.example/wiki/X";
    const result = validateNews(feed);
    expect(result.items[0].links).toEqual([]);
    expect(result.items[1].links).toEqual([]);
  });

  test("a feed without news is valid but empty; malformed feeds are rejected", () => {
    expect(validateNews({ tfa: {} })).toEqual({ ok: true, items: [] });
    expect(validateNews({ news: [] })).toEqual({ ok: true, items: [] });
    for (const bad of [null, [], "news", 42, { news: "x" }, { news: {} }, { news: [{ story: 42 }] }, { news: [null, 1, "x"] }, { news: Array(101).fill({ story: "x", links: [] }) }]) {
      expect(validateNews(bad).ok, JSON.stringify(bad)?.slice(0, 50)).toBe(false);
    }
    // Bad stories are skipped, good ones kept; no more than 12.
    const mixed = validateNews({ news: [{ story: "" }, { story: "Good", links: "nope" }, ...Array(20).fill({ story: "More", links: [] })] });
    expect(mixed.items[0]).toEqual({ text: "Good", links: [] });
    expect(mixed.items).toHaveLength(12);
  });
});

test.describe("weather validation (Open-Meteo, several places)", () => {
  const cities = DEFAULT_CITIES.slice(0, 3);
  const response = () => cities.map((c, i) => oneForecast(c, i));

  test("a list answer is matched to the cities in order", () => {
    const result = validateWeather(response(), cities);
    expect(result.ok).toBe(true);
    expect(result.places).toHaveLength(3);
    expect(result.places[0].current).toMatchObject({ code: 0, humidity: 60, wind: 8 });
    expect(result.places[0].days).toHaveLength(4);
    expect(result.places[0].days[1]).toMatchObject({ date: "2026-12-17", code: 61, pop: 70 });
    // One place: Open-Meteo answers with a single object.
    expect(validateWeather(oneForecast(cities[0]), cities.slice(0, 1)).ok).toBe(true);
  });

  test("nulls in the daily series are allowed", () => {
    const data = response();
    data[1].daily.temperature_2m_max[2] = null;
    data[1].daily.weather_code[3] = null;
    const result = validateWeather(data, cities);
    expect(result.ok).toBe(true);
    expect(result.places[1].days[2].max).toBeNull();
  });

  test("malformed answers are rejected", () => {
    const mutations = [
      (d) => d.pop(),
      (d) => d.reverse(),
      (d) => (d[0].current.temperature_2m = "5"),
      (d) => (d[0].current.temperature_2m = 99),
      (d) => (d[0].current.temperature_2m = null),
      (d) => (d[0].current.weather_code = 100),
      (d) => (d[0].current.weather_code = 2.5),
      (d) => (d[0].current.is_day = true),
      (d) => (d[0].current.relative_humidity_2m = 101),
      (d) => (d[0].current.wind_speed_10m = -1),
      (d) => (d[0].current.time = "2026-12-16 12:00"),
      (d) => (d[0].current_units.temperature_2m = "°F"),
      (d) => (d[0].current_units.wind_speed_10m = "mph"),
      (d) => (d[1].daily.time = ["2026-12-16", "2026-12-16", "2026-12-17", "2026-12-18"]),
      (d) => (d[1].daily.time = []),
      (d) => (d[1].daily.temperature_2m_min = [1, 2]),
      (d) => (d[1].daily.temperature_2m_min[0] = 50),
      (d) => (d[1].daily.precipitation_probability_max[0] = 120),
      (d) => (d[2].utc_offset_seconds = 99_999),
      (d) => (d[2].latitude = NaN),
      (d) => delete d[2].current,
      (d) => (d[2] = null),
    ];
    mutations.forEach((mutate, i) => {
      const data = response();
      mutate(data);
      expect(validateWeather(data, cities).ok, `mutation ${i}`).toBe(false);
    });
    for (const bad of [null, "x", 1, {}, []]) expect(validateWeather(bad, cities).ok).toBe(false);
  });
});

test.describe("place search validation (Open-Meteo geocoding)", () => {
  test("results become cities; places without a time zone are dropped", () => {
    const result = validateGeocoding(geocodingResponse([PLACES.reykjavik, PLACES.noZone, PLACES.kathmandu]));
    expect(result.ok).toBe(true);
    expect(result.places.map((p) => p.name)).toEqual(["Reykjavík", "Kathmandu"]);
    expect(result.places[0]).toEqual({ id: "g3413829", name: "Reykjavík", country: "Iceland", cc: "IS", lat: 64.13548, lon: -21.89541, tz: "Atlantic/Reykjavik", area: "Capital Region" });
    expect(validateGeocoding(geocodingResponse(undefined))).toEqual({ ok: true, places: [] });
    for (const bad of [null, [], { results: "x" }, { results: [PLACES.noZone] }, { results: [{ ...PLACES.kathmandu, id: -1 }] }, { results: Array(101).fill(PLACES.kathmandu) }]) {
      expect(validateGeocoding(bad).ok).toBe(false);
    }
  });
});

test.describe("exchange rate validation (Frankfurter)", () => {
  test("valid rates for the base", () => {
    const result = validateRates(ratesResponse("SEK"), "SEK", "2026-12-17");
    expect(result.ok).toBe(true);
    expect(result.date).toBe("2026-12-15");
    expect(result.rates.USD).toBeCloseTo(1.05 / 11.5, 5);
    expect(Object.keys(result.rates)).not.toContain("SEK");
  });

  test("malformed rates are rejected", () => {
    const mutations = [
      (r) => (r.base = "EUR"),
      (r) => (r.date = "15/12/2026"),
      (r) => (r.date = "2026-12-30"),
      (r) => (r.amount = 100),
      (r) => (r.rates = []),
      (r) => (r.rates = {}),
      (r) => (r.rates.USD = -1),
      (r) => (r.rates.USD = 0),
      (r) => (r.rates.USD = "0.09"),
      (r) => (r.rates.USD = null),
      (r) => (r.rates.usd = 1),
      (r) => (r.rates.SEK = 1),
      (r) => (r.rates["<b>"] = 1),
      (r) => (r.rates.USD = 1e12),
      (r) => Object.assign(r.rates, Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`A${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`, 1]))),
    ];
    mutations.forEach((mutate, i) => {
      const data = ratesResponse("SEK");
      mutate(data);
      expect(validateRates(data, "SEK", "2026-12-17").ok, `mutation ${i}`).toBe(false);
    });
    for (const bad of [null, [], "x"]) expect(validateRates(bad, "SEK", "2026-12-17").ok).toBe(false);
  });
});

test.describe("crypto validation (CoinGecko)", () => {
  const url = "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,unknown-coin&vs_currencies=sek";

  test("prices, changes and unknown coins", () => {
    const result = validateCrypto(cryptoFromUrl(url), ["bitcoin", "ethereum", "unknown-coin"], "SEK");
    expect(result.ok).toBe(true);
    expect(result.prices.bitcoin.price).toBe(943000);
    expect(result.prices.bitcoin.change).toBe(-2.345);
    expect(result.prices.bitcoin.updatedAt).toBe(Date.UTC(2026, 11, 16, 11, 58));
    expect(result.prices["unknown-coin"]).toBeNull();
    // No change or time given: still a price.
    expect(validateCrypto({ bitcoin: { sek: 5 } }, ["bitcoin"], "SEK").prices.bitcoin).toEqual({ price: 5, change: null, updatedAt: null });
    // A coin without the asked currency has no price.
    expect(validateCrypto({ bitcoin: { usd: 5 } }, ["bitcoin"], "SEK").prices.bitcoin).toBeNull();
  });

  test("malformed prices are rejected", () => {
    for (const bad of [null, [], "x", { bitcoin: 5 }, { unexpected: true, rates: "none" }, { ethereum: [1] }, { bitcoin: { sek: "5" } }, { bitcoin: { sek: -1 } }, { bitcoin: { sek: NaN } }, { bitcoin: { sek: 5, sek_24h_change: "1%" } }, { bitcoin: { sek: 5, sek_24h_change: -150 } }, { bitcoin: { sek: 5, last_updated_at: "now" } }, { bitcoin: { sek: 5, last_updated_at: 12 } }]) {
      expect(validateCrypto(bad, ["bitcoin"], "SEK").ok, JSON.stringify(bad)).toBe(false);
    }
  });
});

test.describe("stock quote validation (Finnhub)", () => {
  test("a quote, an unknown symbol and malformed answers", () => {
    const result = validateQuote(quoteResponse("AAPL"));
    expect(result.ok).toBe(true);
    expect(result.quote).toMatchObject({ price: 231.45, prevClose: 229.14, time: Date.UTC(2026, 11, 15, 21, 0) });
    expect(validateQuote(quoteResponse("NOPE"))).toEqual({ ok: true, quote: null });
    const mutations = [(q) => (q.c = -1), (q) => (q.c = "231"), (q) => (q.h = null), (q) => (q.pc = NaN), (q) => (q.d = "x"), (q) => (q.t = 0), (q) => (q.t = 1.5e9 + 0.5), (q) => delete q.t];
    mutations.forEach((mutate, i) => {
      const q = quoteResponse("AAPL");
      mutate(q);
      expect(validateQuote(q).ok, `mutation ${i}`).toBe(false);
    });
    for (const bad of [null, [], "x", { error: "Invalid API key." }]) expect(validateQuote(bad).ok).toBe(false);
  });
});

// --- Stored data -------------------------------------------------------------------------------------------

test.describe("stored settings", () => {
  test("defaults cover every continent and only valid values", () => {
    const s = defaultSettings();
    expect(s.cities.map((c) => c.name)).toEqual(["Stockholm", "London", "New York", "Los Angeles", "São Paulo", "Johannesburg", "Dubai", "Mumbai", "Tokyo", "Sydney"]);
    expect(s.cities.every((c) => normalizeCity(c))).toBe(true);
    expect(s.base).toBe("SEK");
    expect(s.currencies).toEqual(["USD", "EUR", "GBP", "NOK", "DKK", "JPY", "CHF", "CNY"]);
    expect(s.coins.map((id) => coinLabel(id).symbol)).toEqual(["BTC", "ETH", "SOL", "XRP", "ADA", "DOGE"]);
    expect(ECB_CURRENCIES).not.toContain("BGN");
    expect(ECB_CURRENCIES).not.toContain("RUB");
    expect(ECB_CURRENCIES).toHaveLength(30);
    expect(parseSettings(serializeSettings(s))).toEqual({ settings: s, status: "ok", dropped: 0 });
    expect(parseSettings(null)).toEqual({ settings: s, status: "empty", dropped: 0 });
    expect(Object.keys(COINS).every((id) => normalizeCoinId(id) === id)).toBe(true);
    expect(KEYS.settings.startsWith("sites.world-dashboard.")).toBe(true);
    expect(KEYS.cache("news")).toBe("sites.world-dashboard.cache.news");
  });

  test("unreadable data falls back to the defaults", () => {
    for (const raw of ["{", "null", "[]", "42", '"x"', JSON.stringify({ v: 2 }), JSON.stringify({ cities: [] }), "x".repeat(LIMITS.raw + 1), 42]) {
      const result = parseSettings(raw);
      expect(result.status, String(raw).slice(0, 20)).toBe("corrupt");
      expect(result.settings).toEqual(defaultSettings());
    }
  });

  test("invalid entries are dropped and counted, valid ones kept", () => {
    const s = defaultSettings();
    const stored = JSON.parse(serializeSettings(s));
    stored.cities.push({ id: "mars", name: "Olympus", lat: 1, lon: 1, tz: "Mars/Olympus" });
    stored.cities.push({ ...stored.cities[0] });
    stored.cities.push({ id: "BAD ID", name: "X", lat: 1, lon: 1, tz: "UTC" });
    stored.cities.push({ id: "far", name: "Far", lat: 91, lon: 1, tz: "UTC" });
    stored.cities[1].name = `<img src=x onerror=alert(1)>${"‮"}London`;
    stored.currencies.push("XYZ", "usd", "USD", 5, "BGN");
    stored.coins.push("Bitcoin!", "bitcoin", "a".repeat(65), "near");
    stored.stocks.push("aapl", "VOLV-B.ST", "<script>", "TOO-LONG-SYMBOL-X");
    stored.temp = "k";
    stored.wind = "knots";
    stored.widgets = { news: false, weather: "yes" };
    stored.base = "XXX";
    const result = parseSettings(JSON.stringify(stored));
    expect(result.status).toBe("partial");
    expect(result.settings.cities).toHaveLength(10);
    expect(result.settings.cities[1].name).toBe("<img src=x onerror=alert(1)> London");
    expect(result.settings.currencies).toEqual(s.currencies);
    expect(result.settings.coins).toEqual([...s.coins, "near"]);
    expect(result.settings.stocks).toEqual([...s.stocks, "VOLV-B.ST"]);
    expect(result.settings.temp).toBe("c");
    expect(result.settings.wind).toBe("kmh");
    expect(result.settings.base).toBe("SEK");
    expect(result.settings.widgets).toEqual({ news: false, weather: true, rates: true, crypto: true, stocks: true });
    // 4 cities, 5 currencies, 3 coins, 3 stocks, temp, wind, 4 widget flags, base
    expect(result.dropped).toBe(4 + 5 + 3 + 3 + 1 + 1 + 4 + 1);
  });

  test("lists are capped at their limits", () => {
    const stored = JSON.parse(serializeSettings(defaultSettings()));
    stored.stocks = Array.from({ length: 30 }, (_, i) => `S${i}`);
    stored.cities = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, name: `City ${i}`, lat: i, lon: i, tz: "UTC" }));
    const result = parseSettings(JSON.stringify(stored));
    expect(result.settings.stocks).toHaveLength(LIMITS.stocks);
    expect(result.settings.cities).toHaveLength(LIMITS.cities);
    expect(result.dropped).toBe(30 - LIMITS.stocks + 20 - LIMITS.cities);
  });

  test("symbols, coin ids and API keys", () => {
    for (const ok of ["AAPL", "BRK.B", "VOLV-B.ST", "7203.T", "BINANCE:BTCUSDT", "A"]) expect(isStockSymbol(ok), ok).toBe(true);
    for (const bad of ["", "aapl", ".A", "-A", "A B", "<script>", "A/B", "TOO-LONG-SYMBOL-X", null, 5]) expect(isStockSymbol(bad), String(bad)).toBe(false);
    expect(normalizeStockSymbol("  brk.b ")).toBe("BRK.B");
    expect(normalizeStockSymbol("a b")).toBeNull();
    expect(normalizeCoinId(" Avalanche-2 ")).toBe("avalanche-2");
    for (const bad of ["", "-btc", "btc-", "bit coin", "bit--coin", "btc!", "a".repeat(65)]) expect(normalizeCoinId(bad), bad).toBeNull();
    expect(coinLabel("near")).toEqual({ symbol: "NEAR", name: "near" });
    expect(isApiKey("c1a2b3c4d5e6f7g8h9i0")).toBe(true);
    for (const bad of ["short", "has space here", "x".repeat(129), "key;drop", "<b>key</b>", null]) expect(isApiKey(bad), String(bad)).toBe(false);
  });

  test("moving and adding list items", () => {
    expect(move(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(move(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(move(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
    expect(addUnique(["a"], "b", 2)).toEqual({ list: ["a", "b"], added: true, reason: null });
    expect(addUnique(["a"], "a", 2)).toMatchObject({ added: false, reason: "duplicate" });
    expect(addUnique(["a", "b"], "c", 2)).toMatchObject({ added: false, reason: "full" });
  });

  test("live-data choice and cached answers", () => {
    // Live data loads at once; only an explicit "off" from the Customise panel turns it off.
    expect(parseLive("off")).toBe(false);
    for (const v of ["on", null, undefined, "", "OFF", "false", "0"]) expect(parseLive(v)).toBe(true);
    const now = Date.UTC(2026, 11, 16, 12);
    const text = serializeCache("crypto|SEK|bitcoin", { bitcoin: { sek: 1 } }, now - 1000);
    expect(parseCache(text, now)).toEqual({ savedAt: now - 1000, key: "crypto|SEK|bitcoin", body: { bitcoin: { sek: 1 } } });
    for (const bad of ["{", "[]", JSON.stringify({ v: 2, savedAt: now, key: "k", body: 1 }), JSON.stringify({ v: 1, savedAt: now + 3_600_000, key: "k", body: 1 }), JSON.stringify({ v: 1, savedAt: "now", key: "k", body: 1 }), JSON.stringify({ v: 1, savedAt: now, key: 5, body: 1 }), JSON.stringify({ v: 1, savedAt: now, key: "k" }), null]) {
      expect(parseCache(bad, now), String(bad)).toBeNull();
    }
    expect(serializeCache("k", "x".repeat(LIMITS.cache), now)).toBeNull();
  });
});

// --- Requests -----------------------------------------------------------------------------------------------

test.describe("request URLs and the fetch wrapper", () => {
  test("URLs carry only what each provider needs", () => {
    expect(newsUrl("sv", at("2026-12-31T23:30:00Z"))).toBe("https://sv.wikipedia.org/api/rest_v1/feed/featured/2026/12/31");
    expect(newsUrl("en", at("2027-01-01T00:10:00Z"))).toBe("https://en.wikipedia.org/api/rest_v1/feed/featured/2027/01/01");
    expect(newsUrl("xx", at("2027-01-01T00:10:00Z"))).toMatch(/^https:\/\/en\.wikipedia\.org\//);
    const weather = new URL(weatherUrl(DEFAULT_CITIES.slice(0, 3)));
    expect(weather.origin + weather.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(weather.searchParams.get("latitude")).toBe("59.3293,51.5074,40.7128");
    expect(weather.searchParams.get("longitude")).toBe("18.0686,-0.1278,-74.0060");
    expect(weather.searchParams.get("timezone")).toBe("auto");
    expect(weather.searchParams.get("forecast_days")).toBe("4");
    const geo = new URL(geocodingUrl("São Paulo & <x>", "sv"));
    expect(geo.searchParams.get("name")).toBe("São Paulo & <x>");
    expect(geo.searchParams.get("language")).toBe("sv");
    expect(ratesUrl("SEK")).toBe("https://api.frankfurter.dev/v1/latest?base=SEK");
    expect(cryptoUrl(["bitcoin", "ethereum"], "SEK")).toBe("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin%2Cethereum&vs_currencies=sek&include_24hr_change=true&include_last_updated_at=true");
    expect(quoteUrl("BRK.B")).toBe("https://finnhub.io/api/v1/quote?symbol=BRK.B");
    expect(quoteUrl("AAPL")).not.toMatch(/token/i);
    expect(normalizeQuery("  New   York ")).toBe("New York");
    expect(normalizeQuery("a")).toBeNull();
    expect(normalizeQuery("x".repeat(81))).toBeNull();
    expect(parseRetryAfter("120")).toBe(120);
    expect(parseRetryAfter("99999")).toBe(3600);
    for (const bad of ["Wed, 21 Oct 2026 07:28:00 GMT", "-1", "", null]) expect(parseRetryAfter(bad)).toBeNull();
  });

  const respond = (body, { status = 200, type = "application/json", headers = {} } = {}) => async () => new Response(body, { status, headers: { "content-type": type, ...headers } });

  test("fetchJson returns parsed JSON and sends no credentials or referrer", async () => {
    let seen;
    const json = await fetchJson("https://example.test/x", {
      headers: { "X-Test": "1" },
      fetchImpl: async (url, options) => {
        seen = options;
        return new Response('{"a":1}', { headers: { "content-type": "application/json; charset=utf-8" } });
      },
    });
    expect(json).toEqual({ a: 1 });
    expect(seen.credentials).toBe("omit");
    expect(seen.referrerPolicy).toBe("no-referrer");
    expect(seen.headers).toEqual({ Accept: "application/json", "X-Test": "1" });
  });

  test("fetchJson classifies failures", async () => {
    const kind = async (options) => {
      try {
        await fetchJson("https://example.test/x", options);
        return "no error";
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError);
        return error.status ? `${error.kind} ${error.status} ${error.retryAfterS}` : error.kind;
      }
    };
    expect(await kind({ fetchImpl: respond("oops", { status: 500, type: "text/plain" }) })).toBe("http 500 null");
    expect(await kind({ fetchImpl: respond("{}", { status: 429, headers: { "retry-after": "30" } }) })).toBe("http 429 30");
    expect(await kind({ fetchImpl: respond("<html>", { type: "text/html" }) })).toBe("bad-data");
    expect(await kind({ fetchImpl: respond("{not json") })).toBe("bad-data");
    expect(await kind({ fetchImpl: async () => Promise.reject(new TypeError("Failed to fetch")) })).toBe("network");
    const hang = (url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    expect(await kind({ fetchImpl: hang, timeoutMs: 20 })).toBe("timeout");
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 10);
    expect(await kind({ fetchImpl: hang, signal: controller.signal, timeoutMs: 5000 })).toBe("aborted");
  });
});

// --- Text and weather codes ------------------------------------------------------------------------------

test.describe("texts and weather codes", () => {
  test("language choice: stored, then browser, then English", () => {
    expect(LANGS).toEqual(["sv", "en"]);
    expect(pickLang("sv", ["en-US"])).toBe("sv");
    expect(pickLang("de", ["sv-SE", "en"])).toBe("sv");
    expect(pickLang(null, ["fi-FI", "en-GB"])).toBe("en");
    expect(pickLang(null, ["fi-FI"])).toBe("en");
    expect(pickLang(undefined, undefined)).toBe("en");
  });

  test("Swedish and English texts have the same keys and types", () => {
    const shape = (value) => {
      if (typeof value === "function") return "function";
      if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((k) => [k, shape(value[k])]));
      return typeof value;
    };
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    for (const lang of LANGS) {
      for (const [key, value] of Object.entries(UI[lang])) {
        if (typeof value === "string") expect(value.trim(), `${lang}.${key}`).not.toBe("");
      }
      expect(UI[lang].dayShift(1)).toMatch(/^\+1 /);
      expect(UI[lang].dayShift(-1)).toMatch(new RegExp(`^${MINUS}1 `));
    }
  });

  test("weather codes in both languages", () => {
    expect(WMO_CODES).toEqual([0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);
    for (const code of WMO_CODES) {
      expect(describeWeather(code, "sv")).not.toMatch(/Okänt/);
      expect(describeWeather(code, "en")).not.toMatch(/Unknown/);
      expect(iconKind(code)).not.toBe("unknown");
    }
    expect(describeWeather(63, "sv")).toBe("Måttligt regn");
    expect(describeWeather(42, "en")).toBe("Unknown conditions (code 42)");
    expect(describeWeather("constructor", "sv")).toBe("Okänt väder");
    expect(iconKind(0, false)).toBe("night");
    expect(iconKind(2, false)).toBe("partly-night");
    expect(iconKind(3, false)).toBe("cloud");
  });
});

test("fixtures stay valid against the validators", () => {
  expect(validateNews(newsResponse("sv")).ok).toBe(true);
  expect(validateRates(ratesResponse("EUR"), "EUR", "2026-12-17").ok).toBe(true);
  expect(validateQuote(clone(quoteResponse("MSFT"))).ok).toBe(true);
});

test("every own script and style URL carries the current version token", async () => {
  // A deploy must give the page new URLs for changed code, or a browser may run new HTML with
  // cached old scripts (that broke the page once). See tests/version.mjs.
  const { computeToken, references } = await import("./version.mjs");
  const token = computeToken();
  const refs = references();
  expect(refs.filter((r) => r.file === "index.html").map((r) => r.target).sort()).toEqual(["app.js", "style.css"]);
  const stale = refs.filter((r) => r.token !== token).map((r) => `${r.file}: ${r.target}?v=${r.token ?? "(none)"}`);
  expect(stale, `run: node sites/world-dashboard/tests/version.mjs --write  (expected ?v=${token})`).toEqual([]);
});
