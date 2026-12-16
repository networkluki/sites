// Unit tests for the pure modules of "How big is the Internet?". They run in Node without a
// browser: formatting per language, unit parsing, analogy maths, calculators (BigInt), geo and
// latency maths, DNS model, shortest paths, deep links, i18n completeness and the facts table.
import { expect, test } from "@playwright/test";
import { NBSP, bigint, bytesText, duration, groupDigits, large, num, percent, roundSig, sci, sig } from "../format.js";
import { IEC_PREFIXES, SI_PREFIXES, binaryExcessPercent, parseDecimal, parseSize, parseSpeed } from "../units.js";
import { ASSUMPTIONS, EARTH_CIRCUMFERENCE_M, LENGTHS, bluray, compareLength, compareVolume, paper, sand } from "../analogies.js";
import { IPV4_TOTAL, IPV6_PER_IPV4, IPV6_TOTAL, countSecondsExact, countYears, digitCount, downloadSeconds, ipv6PerMm2, perSeconds, pueBreakdown } from "../calc.js";
import { CITIES, CITY_BY_ID, EARTH_RADIUS_KM, JOURNEY_HOPS, STRETCH, fibreSpeedKmS, greatCircle, haversineKm, latencyBudget, parseLatLon, propagationMs, toUnitVector } from "../geo.js";
import { EXAMPLE, SCENARIOS, dnsSteps, scenarioAfter, ttlRemaining, upstreamQueries } from "../dns.js";
import { DEMO_NETWORK, shortestPath } from "../graph.js";
import { FILM, SCALE_STEPS, SONG, bytesFor, moveStep } from "../scale.js";
import { SECTION_IDS, journeyHash, parseHash, stepHash } from "../deeplink.js";
import { DEFAULT_LANG, LANGS, UI, pickLang } from "../i18n.js";
import { FACTS, FACT_BY_ID, HEADLINE_FACTS, SERIES, SERIES_YEARS, SOURCES, SOURCE_BY_ID } from "../facts.js";
import { factValue, factWhen } from "../factformat.js";
import { OPTIONS_PER_QUESTION, QUIZ, score } from "../quiz.js";
import { ARCS, LAND, MARKERS, REGIONS, WATER, validCoord } from "../world.js";

const S = NBSP;

test.describe("format", () => {
  test("numbers use the language's separators", () => {
    expect(num(4294967296, "sv")).toBe(`4${S}294${S}967${S}296`);
    expect(num(4294967296, "en")).toBe("4,294,967,296");
    expect(num(1.5, "sv", { decimals: 1 })).toBe("1,5");
    expect(num(1.5, "en", { decimals: 1 })).toBe("1.5");
    expect(num(2.5, "sv", { decimals: 2, keepZeros: true })).toBe("2,50");
    expect(num(-1234, "sv")).toBe(`−1${S}234`);
    expect(num(NaN, "en")).toBe("–");
    expect(groupDigits("1234567", ".")).toBe("1.234.567");
    expect(bigint(2n ** 32n, "sv")).toBe(`4${S}294${S}967${S}296`);
  });

  test("large numbers use Swedish words in Swedish and never 'billion' for 10^9", () => {
    expect(large(6.3e9, "en")).toBe("6.3 billion");
    expect(large(6.3e9, "sv")).toBe("6,3 miljarder");
    expect(large(1e9, "sv")).toBe("1 miljard");
    expect(large(2e6, "sv")).toBe("2 miljoner");
    expect(large(1e6, "sv")).toBe("1 miljon");
    expect(large(5e12, "sv")).toBe("5 biljoner");
    expect(large(5e12, "en")).toBe("5 trillion");
    expect(large(1e15, "sv")).toBe("1 biljard");
    expect(large(7.81e20, "en")).toBe("781 quintillion");
    expect(large(7.81e20, "sv")).toBe("781 triljoner");
    expect(large(411.6e6, "sv", 4)).toBe("411,6 miljoner");
    for (const value of [1e9, 3.2e9, 4.1e9, 6.3e9, 8.2e9]) expect(large(value, "sv")).not.toMatch(/billion|biljon/);
    // Rounding up across a word boundary moves to the next word.
    expect(large(999.96e6, "en")).toBe("1 billion");
    expect(large(999_999, "sv")).toBe(`999${S}999`);
    expect(large(3.4e38, "en")).toBe("3.40 × 10³⁸");
  });

  test("significant digits, scientific notation and percentages", () => {
    expect(sig(4294967296, "en", 3)).toBe("4,290,000,000");
    expect(sig(0.000123456, "en", 3)).toBe("0.000123");
    expect(sig(60.217, "sv", 3)).toBe("60,2");
    expect(roundSig(999.96, 3)).toBe(1000);
    expect(sci(3.4028236692e38, "en", 3)).toBe("3.40 × 10³⁸");
    expect(sci(3.4028236692e38, "sv", 3)).toBe("3,40 × 10³⁸");
    expect(sci(9.9996e5, "en", 3)).toBe("1.00 × 10⁶");
    expect(percent(76, "sv")).toBe(`76${S}%`);
    expect(percent(76, "en")).toBe("76%");
    expect(percent(1.5, "sv", 1)).toBe(`1,5${S}%`);
  });

  test("bytes in SI and IEC units", () => {
    expect(bytesText(4.5e9, "en")).toBe(`4.5${S}GB`);
    expect(bytesText(4.5e9, "sv")).toBe(`4,5${S}GB`);
    expect(bytesText(4.5e9, "en", { system: "iec" })).toBe(`4.19${S}GiB`);
    expect(bytesText(1e17, "en", { system: "iec" })).toBe(`88.8${S}PiB`);
    expect(bytesText(218_433e18, "en")).toBe(`218${S}ZB`);
    expect(bytesText(1, "en")).toBe(`1${S}B`);
    expect(bytesText(1e30, "en")).toBe(`1${S}QB`);
    expect(bytesText(-1, "en")).toBe("–");
  });

  test("durations pick one readable unit", () => {
    expect(duration(30, "en")).toBe("30 seconds");
    expect(duration(1, "en")).toBe("1 second");
    expect(duration(90, "sv")).toBe("1,5 minuter");
    expect(duration(7200, "sv")).toBe("2 timmar");
    expect(duration(3 * 86400, "sv")).toBe("3 dygn");
    expect(duration(2 ** 32, "en")).toBe("136 years");
    expect(duration(2 ** 32, "sv")).toBe("136 år");
    expect(duration(-1, "en")).toBe("–");
  });
});

test.describe("units", () => {
  test("parses sizes typed in either language and rejects anything else", () => {
    expect(parseSize("5 GB")).toBe(5e9);
    expect(parseSize("5gb")).toBe(5e9);
    expect(parseSize("1,5 TiB")).toBe(1.5 * 2 ** 40);
    expect(parseSize("1.5 TiB")).toBe(1.5 * 2 ** 40);
    expect(parseSize("140 B")).toBe(140);
    expect(parseSize("2 KiB")).toBe(2048);
    expect(parseSize("1 000 MB")).toBe(1e9);
    expect(parseSize("2.5e3 MB")).toBe(2.5e9);
    expect(parseSize("1 QB")).toBe(1e30);
    for (const bad of ["", "GB", "5", "abc", "-5 GB", "0 GB", "5 XB", "2 QB", "1,000.5 GB", "<img src=x onerror=alert(1)>", "5 GB; drop", "9".repeat(50) + " B", null, 42]) {
      expect(parseSize(bad), String(bad)).toBeNull();
    }
    expect(parseDecimal("1,25")).toBe(1.25);
    expect(parseDecimal("1.2.3")).toBeNaN();
  });

  test("parses speeds within limits", () => {
    expect(parseSpeed("100", "mbit")).toBe(1e8);
    expect(parseSpeed("0,5", "gbit")).toBe(5e8);
    for (const [text, unit] of [["0", "mbit"], ["-5", "mbit"], ["abc", "mbit"], ["2000000", "mbit"], ["100", "furlong"], ["", "mbit"]]) expect(parseSpeed(text, unit)).toBeNull();
  });

  test("SI and IEC prefixes are exact and the gap grows by step", () => {
    expect(SI_PREFIXES.map((p) => p.exp10)).toEqual([3, 6, 9, 12, 15, 18, 21, 24, 27, 30]);
    expect(SI_PREFIXES.at(-1)).toMatchObject({ symbol: "Q", name: "quetta" });
    expect(IEC_PREFIXES.map((p) => p.exp2)).toEqual([10, 20, 30, 40, 50, 60, 70, 80]);
    expect(binaryExcessPercent(0)).toBeCloseTo(2.4, 10);
    expect(binaryExcessPercent(1)).toBeCloseTo(4.8576, 4);
    expect(binaryExcessPercent(3)).toBeCloseTo(9.9512, 3);
    expect(binaryExcessPercent(7)).toBeCloseTo(20.893, 2);
  });
});

test.describe("analogies", () => {
  test("follow from the stated assumptions", () => {
    expect(ASSUMPTIONS).toMatchObject({ grainMm3: 1, charsPerPage: 2000, sheetMm: 0.1, discBytes: 25e9, discMm: 1.2 });
    expect(sand(1e9).volumeM3).toBeCloseTo(1, 12);
    expect(paper(2000)).toEqual({ pages: 1, heightM: 0.0001 });
    expect(bluray(25e9).discs).toBe(1);
    expect(bluray(25e9).heightM).toBeCloseTo(0.0012, 12);
  });

  test("a year of data (IDC 2025) as sand, paper and Blu-ray", () => {
    const bytes = 218_433e18;
    const s = sand(bytes);
    expect(s.volumeM3).toBeCloseTo(2.18433e14, -9);
    expect(s.cubeSideM / 1000).toBeCloseTo(60.2, 1);
    const p = paper(bytes);
    expect(p.pages).toBeCloseTo(1.092165e20, -15);
    expect(p.heightM / LENGTHS.au).toBeCloseTo(73_007, -1);
    const b = bluray(bytes);
    expect(b.discs).toBeCloseTo(8.73732e12, -7);
    expect(b.heightM / LENGTHS.moon).toBeCloseTo(27.28, 2);
  });

  test("comparisons pick a sensible scale", () => {
    expect(compareLength(50).kind).toBe("metres");
    expect(compareLength(2e6).kind).toBe("km");
    expect(compareLength(EARTH_CIRCUMFERENCE_M * 3)).toEqual({ kind: "earth", value: 3 });
    expect(compareLength(LENGTHS.moon * 2).kind).toBe("moon");
    expect(compareLength(LENGTHS.au * 5).value).toBeCloseTo(5, 12);
    expect(compareLength(-1).kind).toBe("invalid");
    expect(compareVolume(0.5)).toEqual({ kind: "litres", value: 500 });
    expect(compareVolume(5000).kind).toBe("pools");
    expect(compareVolume(2.18e14).kind).toBe("cube");
    expect(EARTH_CIRCUMFERENCE_M / 1000).toBeCloseTo(40_030, 0);
  });
});

test.describe("calculators", () => {
  test("IP address space is exact (BigInt)", () => {
    expect(IPV4_TOTAL).toBe(4_294_967_296n);
    expect(IPV6_TOTAL).toBe(340_282_366_920_938_463_463_374_607_431_768_211_456n);
    expect(IPV6_PER_IPV4).toBe(79_228_162_514_264_337_593_543_950_336n);
    expect(IPV6_PER_IPV4 * IPV4_TOTAL).toBe(IPV6_TOTAL);
    expect(digitCount(IPV4_TOTAL)).toBe(10);
    expect(digitCount(IPV6_TOTAL)).toBe(39);
    expect(countSecondsExact(IPV4_TOTAL)).toEqual({ seconds: 4_294_967_296n, remainder: 0n });
    expect(countSecondsExact(IPV6_TOTAL, 1000n).seconds).toBe(IPV6_TOTAL / 1000n);
    expect(() => countSecondsExact(10n, 0n)).toThrow(RangeError);
    expect(countYears(IPV4_TOTAL)).toBeCloseTo(136.1, 1);
    expect(countYears(IPV6_TOTAL)).toBeCloseTo(1.0783e31, -27);
    expect(countYears(IPV4_TOTAL, 0)).toBeNaN();
    expect(ipv6PerMm2(EARTH_RADIUS_KM * 1000)).toBeCloseTo(6.67e17, -15);
  });

  test("download time is size × 8 ÷ speed", () => {
    expect(downloadSeconds(1e9, 8e9)).toBe(1);
    expect(downloadSeconds(1e17, 1e8) / (365.2425 * 86400)).toBeCloseTo(253.5, 1);
    expect(downloadSeconds(0, 1e6)).toBeNaN();
    expect(downloadSeconds(1e6, 0)).toBeNaN();
    expect(downloadSeconds(1e6, -1)).toBeNaN();
    expect(downloadSeconds(Infinity, 1)).toBeNaN();
    expect(perSeconds(365.2425 * 86400, 10)).toBeCloseTo(10, 10);
  });

  test("PUE splits the facility's power into IT load and overhead", () => {
    expect(pueBreakdown(1000, 1.5)).toEqual({ itKw: 1000, totalKw: 1500, overheadKw: 500, overheadShare: 1 / 3 });
    expect(pueBreakdown(1000, 1).overheadKw).toBe(0);
    expect(pueBreakdown(1000, 0.9)).toBeNull();
    expect(pueBreakdown(0, 1.5)).toBeNull();
    expect(pueBreakdown(NaN, 1.5)).toBeNull();
  });
});

test.describe("geo and latency", () => {
  test("haversine distances", () => {
    expect(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 0 })).toBe(0);
    expect(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toBeCloseTo((Math.PI / 2) * 6371, 6);
    expect(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })).toBeCloseTo(Math.PI * 6371, 6);
    expect(haversineKm({ lat: 90, lon: 0 }, { lat: -90, lon: 0 })).toBeCloseTo(Math.PI * 6371, 6);
    // London–Paris, a common reference: about 343.5 km with R = 6371 km.
    expect(haversineKm({ lat: 51.5074, lon: -0.1278 }, { lat: 48.8566, lon: 2.3522 })).toBeCloseTo(343.56, 1);
    // Symmetric.
    const a = CITY_BY_ID.get("stockholm");
    const b = CITY_BY_ID.get("sydney");
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 9);
  });

  test("light in fibre: v = c / n and the propagation delay", () => {
    expect(fibreSpeedKmS(1.468)).toBeCloseTo(204_218.3, 1);
    expect(fibreSpeedKmS(1)).toBe(299_792.458);
    expect(propagationMs(fibreSpeedKmS())).toBeCloseTo(1000, 9);
    expect(propagationMs(1000)).toBeCloseTo(4.8967, 4);
  });

  test("latency budget: minimum and typical round trips", () => {
    const from = CITY_BY_ID.get("stockholm");
    const to = CITY_BY_ID.get("newyork");
    const b = latencyBudget(from, to, 1.5);
    expect(b.minRttMs).toBeCloseTo((2 * b.greatCircleKm) / 204.2183, 2);
    expect(b.routeKm).toBeCloseTo(b.greatCircleKm * 1.5, 9);
    expect(b.fibreRttMs).toBeCloseTo(b.minRttMs * 1.5, 9);
    expect(b.extraMs).toBe(5.5 + 11 + 10 + 27.5);
    expect(b.typicalRttMs).toBeCloseTo(b.fibreRttMs + 54, 9);
    expect(b.typicalRangeMs[0]).toBeCloseTo(b.fibreRttMs + 8, 9);
    expect(b.typicalRangeMs[1]).toBeCloseTo(b.fibreRttMs + 100, 9);
    // The stretch is clamped to its allowed range.
    expect(latencyBudget(from, to, 99).stretch).toBe(STRETCH.max);
    expect(latencyBudget(from, to, 0.2).stretch).toBe(STRETCH.min);
    expect(latencyBudget(from, to, "x").stretch).toBe(STRETCH.default);
    expect(JOURNEY_HOPS.map((h) => h.id)).toEqual(["device", "router", "isp", "ixp", "cable", "datacentre"]);
  });

  test("coordinates are validated", () => {
    expect(parseLatLon("59.33", "18.07")).toEqual({ lat: 59.33, lon: 18.07 });
    expect(parseLatLon("59,33", "18,07")).toEqual({ lat: 59.33, lon: 18.07 });
    expect(parseLatLon("−33.87", "151.21")).toEqual({ lat: -33.87, lon: 151.21 });
    for (const [lat, lon] of [["91", "0"], ["0", "181"], ["", "0"], ["abc", "1"], ["1e2", "0"], ["<b>1</b>", "0"], ["12", "1.2.3"]]) expect(parseLatLon(lat, lon)).toBeNull();
  });

  test("great-circle points are unit vectors from a to b", () => {
    const points = greatCircle({ lat: 0, lon: 0 }, { lat: 0, lon: 90 }, 4);
    expect(points).toHaveLength(5);
    expect(points[0]).toEqual(toUnitVector(0, 0));
    for (const [i, v] of points[4].entries()) expect(v).toBeCloseTo(toUnitVector(0, 90)[i], 9);
    for (const p of points) expect(Math.hypot(...p)).toBeCloseTo(1, 9);
    expect(CITIES.every((c) => validCoord([c.lat, c.lon]))).toBe(true);
  });
});

test.describe("DNS model", () => {
  test("the first lookup walks root, TLD and authoritative servers", () => {
    const cold = dnsSteps("cold");
    expect(cold.map((s) => s.id)).toEqual(["type", "stub", "toRecursive", "toRoot", "rootReferral", "toTld", "tldReferral", "toAuth", "authAnswer", "answer", "connect"]);
    expect(upstreamQueries("cold")).toBe(3);
  });

  test("caching shortens later lookups", () => {
    expect(dnsSteps("warm").some((s) => ["root", "tld", "authoritative"].includes(s.to))).toBe(false);
    expect(upstreamQueries("warm")).toBe(0);
    const expired = dnsSteps("expired");
    expect(expired.some((s) => s.to === "root")).toBe(false);
    expect(expired.some((s) => s.to === "tld")).toBe(true);
    expect(upstreamQueries("expired")).toBe(2);
    expect(dnsSteps("nonsense")).toEqual(dnsSteps("cold"));
    expect(SCENARIOS).toEqual(["cold", "warm", "expired"]);
  });

  test("TTL decides which scenario applies", () => {
    expect(scenarioAfter(null)).toBe("cold");
    expect(scenarioAfter(10)).toBe("warm");
    expect(scenarioAfter(3600)).toBe("expired");
    expect(scenarioAfter(172_800)).toBe("cold");
    expect(scenarioAfter(-5)).toBe("cold");
    expect(ttlRemaining(3600, 600)).toBe(3000);
    expect(ttlRemaining(3600, 9000)).toBe(0);
    expect(EXAMPLE.address).toBe("192.0.2.10"); // RFC 5737 documentation range
  });
});

test.describe("shortest paths", () => {
  const net = DEMO_NETWORK;
  test("finds the lowest-delay path and routes around broken links", () => {
    expect(shortestPath(net, "A", "E")).toEqual({ nodes: ["A", "B", "C", "E"], links: ["A-B", "B-C", "C-E"], cost: 21 });
    expect(shortestPath(net, "A", "E", new Set(["B-C"]))).toMatchObject({ nodes: ["A", "D", "F", "E"], cost: 23 });
    expect(shortestPath(net, "A", "E", new Set(["B-C", "D-F"]))).toMatchObject({ nodes: ["A", "D", "C", "E"], cost: 24 });
    expect(shortestPath(net, "A", "E", new Set(["B-C", "D-F", "D-C"]))).toMatchObject({ nodes: ["A", "B", "E"], cost: 30 });
    expect(shortestPath(net, "A", "E", new Set(["A-B", "A-D"]))).toBeNull();
    expect(shortestPath(net, "A", "A")).toEqual({ nodes: ["A"], links: [], cost: 0 });
    expect(shortestPath(net, "A", "Z")).toBeNull();
  });
});

test.describe("scale steps and deep links", () => {
  test("steps grow from one byte to a year of data", () => {
    expect(SCALE_STEPS[0]).toMatchObject({ id: "byte", bytes: 1 });
    for (let i = 1; i < SCALE_STEPS.length; i += 1) expect(SCALE_STEPS[i].bytes).toBeGreaterThan(SCALE_STEPS[i - 1].bytes);
    expect(new Set(SCALE_STEPS.map((s) => s.id)).size).toBe(SCALE_STEPS.length);
    expect(bytesFor(SONG)).toBe(7_680_000);
    expect(bytesFor(FILM)).toBe(4_500_000_000);
    for (const s of SCALE_STEPS.filter((x) => x.fact)) expect(FACT_BY_ID.has(s.fact), s.id).toBe(true);
    expect(moveStep(0, -1)).toBe(0);
    expect(moveStep(3, 1)).toBe(4);
    expect(moveStep(3, Infinity)).toBe(SCALE_STEPS.length - 1);
    expect(moveStep(3, -Infinity)).toBe(0);
  });

  test("hashes are checked against allowlists", () => {
    expect(parseHash("#scale")).toEqual({ section: "scale" });
    expect(parseHash("#step=film")).toEqual({ section: "scale", step: "film" });
    expect(parseHash("#journey=stockholm-tokyo")).toEqual({ section: "journey", from: "stockholm", to: "tokyo" });
    for (const bad of ["", "#", "#nope", "#step=movie", "#step=", "#journey=stockholm-stockholm", "#journey=stockholm", "#journey=a-b-c", "#journey=mars-tokyo", "#step=film=x", "#<img src=x>", "#scale%20", `#step=${"a".repeat(80)}`, null, 5]) {
      expect(parseHash(bad), String(bad)).toBeNull();
    }
    expect(stepHash("film")).toBe("#step=film");
    expect(stepHash("evil")).toBe("");
    expect(journeyHash("london", "sydney")).toBe("#journey=london-sydney");
    expect(journeyHash("london", "london")).toBe("");
    expect(SECTION_IDS).toContain("sources");
  });
});

/** Collects every key path with the type of its value; arrays record their length too. */
function shape(value, path = "", out = new Map()) {
  if (Array.isArray(value)) {
    out.set(path, `array:${value.length}`);
    value.forEach((v, i) => shape(v, `${path}[${i}]`, out));
  } else if (value && typeof value === "object") {
    out.set(path, "object");
    for (const [k, v] of Object.entries(value)) shape(v, path ? `${path}.${k}` : k, out);
  } else out.set(path, typeof value);
  return out;
}

function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

test.describe("i18n", () => {
  test("every key exists in both languages with the same type", () => {
    const en = shape(UI.en);
    const sv = shape(UI.sv);
    expect([...sv.keys()].filter((k) => !en.has(k))).toEqual([]);
    expect([...en.keys()].filter((k) => !sv.has(k))).toEqual([]);
    for (const [k, type] of en) expect(sv.get(k), k).toBe(type);
  });

  test("functions return text in both languages", () => {
    for (const lang of LANGS) {
      const t = UI[lang];
      expect(t.stepCount(2, 14)).toMatch(/2/);
      expect(t.dateText("2011-02-03")).toBe(lang === "sv" ? "3 februari 2011" : "3 February 2011");
      expect(t.periodText("Q3", 2026)).toBe(lang === "sv" ? "kv. 3 2026" : "Q3 2026");
      expect(t.periodText("28mar", 2026)).toBe(lang === "sv" ? "28 mars 2026" : "28 March 2026");
      expect(t.periodText("jul", 2026)).toBe(lang === "sv" ? "juli 2026" : "July 2026");
      for (const unit of Object.keys(t.units)) expect(typeof t.units[unit]("1", 1)).toBe("string");
    }
  });

  test("Swedish text never uses 'billion' and keeps the quiz options aligned", () => {
    const sv = strings(UI.sv).join("\n");
    expect(sv).not.toMatch(/\bbillion/i);
    expect(sv).not.toMatch(/\btrillion/i);
    for (const q of QUIZ) {
      for (const lang of LANGS) expect(UI[lang].quiz[q.id].options, `${lang}:${q.id}`).toHaveLength(OPTIONS_PER_QUESTION);
    }
  });

  test("pickLang: a valid stored choice wins, then the browser languages", () => {
    expect(DEFAULT_LANG).toBe("en");
    expect(pickLang("sv", ["en-GB"])).toBe("sv");
    expect(pickLang(null, ["sv-SE", "en"])).toBe("sv");
    expect(pickLang("<img src=x onerror=alert(1)>", ["en-US"])).toBe("en");
    expect(pickLang("de", ["fr-FR", "de"])).toBe("en");
    expect(pickLang("{}", undefined)).toBe("en");
    expect(pickLang(undefined, [null, "SV"])).toBe("sv");
  });
});

test.describe("facts table", () => {
  test("every fact has a value, unit, year, kind and an https source", () => {
    for (const f of FACTS) {
      const ok = typeof f.value === "number" ? Number.isFinite(f.value) : typeof f.value === "string" ? /^\d{4}-\d{2}-\d{2}$/.test(f.value) : f.value.min < f.value.max;
      expect(ok, f.id).toBe(true);
      expect(Number.isInteger(f.year) && f.year >= 1980 && f.year <= 2030, f.id).toBe(true);
      expect(["exact", "count", "event", "estimate", "projection", "survey"], f.id).toContain(f.kind);
      expect(SOURCE_BY_ID.has(f.source), f.id).toBe(true);
      for (const lang of LANGS) {
        expect(typeof UI[lang].facts[f.id], `${lang}:${f.id}`).toBe("string");
        expect(typeof UI[lang].units[f.unit], `${lang}:${f.unit}`).toBe("function");
        expect(typeof UI[lang].kinds[f.kind]).toBe("string");
      }
    }
    expect(new Set(FACTS.map((f) => f.id)).size).toBe(FACTS.length);
    for (const id of HEADLINE_FACTS) expect(FACT_BY_ID.has(id)).toBe(true);
  });

  test("sources use https, have a publisher and title, and are unique", () => {
    for (const s of SOURCES) {
      expect(s.url, s.id).toMatch(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\//i);
      expect(s.url, s.id).not.toMatch(/^http:/);
      expect(s.publisher.length).toBeGreaterThan(1);
      expect(s.title.length).toBeGreaterThan(3);
    }
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
  });

  test("the exact values are exact", () => {
    expect(FACT_BY_ID.get("ipv4").value).toBe(4_294_967_296);
    expect(FACT_BY_ID.get("ipv6").value).toBe(Number(2n ** 128n));
    expect(FACT_BY_ID.get("lightVacuum").value).toBe(299_792_458);
    expect(FACT_BY_ID.get("au").value).toBe(149_597_870_700);
    expect(FACT_BY_ID.get("iecKibi").value).toBe(1024);
    expect(FACT_BY_ID.get("siQuetta").value).toBe(1e30);
    expect(FACT_BY_ID.get("ipv4Exhausted").value).toBe("2011-02-03");
  });

  test("growth series: sourced points inside the year range, in order", () => {
    for (const s of SERIES) {
      expect(typeof UI.en.units[s.unit]).toBe("function");
      for (const lang of LANGS) expect(typeof UI[lang].series[s.id].name).toBe("string");
      let last = -Infinity;
      for (const p of s.points) {
        expect(p.year).toBeGreaterThan(last);
        last = p.year;
        expect(p.year).toBeGreaterThanOrEqual(SERIES_YEARS.min);
        expect(p.year).toBeLessThanOrEqual(SERIES_YEARS.max);
        expect(Number.isFinite(p.value) && p.value > 0).toBe(true);
        expect(SOURCE_BY_ID.has(p.source), `${s.id} ${p.year}`).toBe(true);
      }
    }
  });

  test("facts are formatted per language", () => {
    const users = FACT_BY_ID.get("users");
    expect(factValue(users, "en")).toBe("6.3 billion people");
    expect(factValue(users, "sv")).toBe("6,3 miljarder människor");
    expect(factValue(FACT_BY_ID.get("usersCisEuropeAmericas"), "sv")).toBe(`87–93${S}% av befolkningen`);
    expect(factValue(FACT_BY_ID.get("usersCisEuropeAmericas"), "en")).toBe("87–93% of the population");
    expect(factValue(FACT_BY_ID.get("googleSearches"), "sv")).toBe("mer än 5 biljoner sökningar per år");
    expect(factValue(FACT_BY_ID.get("googleSearches"), "en")).toBe("more than 5 trillion searches per year");
    expect(factValue(FACT_BY_ID.get("domains"), "sv")).toBe("411,6 miljoner domännamn");
    expect(factValue(FACT_BY_ID.get("ipv4"), "sv")).toBe(`4${S}294${S}967${S}296 (2³²) adresser`);
    expect(factValue(FACT_BY_ID.get("ipv4Exhausted"), "sv")).toBe("3 februari 2011");
    expect(factValue(FACT_BY_ID.get("pueAverage"), "sv")).toBe("PUE 1,52");
    expect(factValue(FACT_BY_ID.get("datasphere"), "en")).toBe("218,433 EB (about 218 ZB)");
    expect(factWhen(FACT_BY_ID.get("domains"), "sv")).toBe("kv. 3 2026");
    expect(factWhen(FACT_BY_ID.get("users"), "en")).toBe("2026");
  });

  test("quiz questions rest on facts that exist", () => {
    for (const q of QUIZ) {
      expect(FACT_BY_ID.has(q.fact), q.id).toBe(true);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(OPTIONS_PER_QUESTION);
    }
    expect(score({ users: 2, ipv4: 1, kibi: 0 })).toEqual({ correct: 2, total: QUIZ.length });
    expect(new Set(QUIZ.map((q) => q.answer)).size).toBeGreaterThan(2);
  });

  test("globe data: coordinates in range, regions linked to facts", () => {
    for (const poly of [...LAND, ...WATER, ...ARCS]) for (const point of poly) expect(validCoord(point), String(point)).toBe(true);
    for (const m of MARKERS) expect(validCoord([m.lat, m.lon]), m.id).toBe(true);
    for (const r of REGIONS) {
      expect(FACT_BY_ID.has(r.fact), r.id).toBe(true);
      for (const lang of LANGS) expect(typeof UI[lang].regions[r.id]).toBe("string");
    }
  });
});
