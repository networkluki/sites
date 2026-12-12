import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { COMMON_ENGLISH_WORDS } from "../common-words.js";
import {
  MAX_ANALYSED_LENGTH,
  analysePassword,
  crackTimes,
  createDictionary,
  formatDuration,
  mapIntsToDate,
  nCk,
  scoreFromLog10,
} from "../estimator.js";
import {
  CHARACTER_SETS,
  generatePassphrase,
  generatePassword,
  passphraseEntropyBits,
  passwordEntropyBits,
  randomBelow,
  validatePassphraseOptions,
  validatePasswordOptions,
} from "../generator.js";
import { RANGE_ENDPOINT, checkPwnedPassword, parseRangeResponse, rangeUrl, sha1Hex } from "../hibp.js";
import { KEYBOARDS } from "../keyboards.js";
import { ListError, loadText, parseCommonPasswords, parseEffWordList } from "../lists.js";

const URL = "/sites/password-strength/";
const DATA = new globalThis.URL("../data/", import.meta.url);
const commonText = await readFile(new globalThis.URL("10k-most-common.txt", DATA), "utf8");
const effText = await readFile(new globalThis.URL("eff_large_wordlist.txt", DATA), "utf8");
const COMMON = parseCommonPasswords(commonText);
const EFF = parseEffWordList(effText);
const DICTIONARIES = [
  createDictionary("passwords", COMMON, { label: "common passwords" }),
  createDictionary("words", EFF, { flatRank: EFF.length, label: "EFF word list" }),
  createDictionary("english", COMMON_ENGLISH_WORDS, { flatRank: COMMON_ENGLISH_WORDS.length }),
];
const analyse = (password, options = {}) => analysePassword(password, { dictionaries: DICTIONARIES, referenceYear: 2026, ...options });
const patterns = (result) => result.sequence.filter((m) => m.pattern !== "bruteforce").map((m) => m.pattern);
const sha1 = (text) => createHash("sha1").update(text, "utf8").digest("hex").toUpperCase();

// --- estimator ----------------------------------------------------------------

test.describe("estimator", () => {
  test("the vendored lists match the checksums in data/NOTICE.txt", async () => {
    const notice = await readFile(new globalThis.URL("NOTICE.txt", DATA), "utf8");
    const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");
    expect(notice).toContain(sha256(commonText));
    expect(notice).toContain(sha256(effText));
    expect(COMMON.length).toBe(10_001);
    expect(EFF.length).toBe(7776);
    expect(EFF[0]).toBe("abacus");
    expect(EFF.at(-1)).toBe("zoom");
  });

  test("keyboard graphs have the expected shape", () => {
    expect(KEYBOARDS.qwerty.startingPositions).toBe(94);
    expect(KEYBOARDS.qwerty.averageDegree).toBeCloseTo(4.596, 3);
    expect(KEYBOARDS.keypad.startingPositions).toBe(15);
    expect(KEYBOARDS.qwerty.graph.q).toEqual([null, "1!", "2@", "wW", "aA", null]);
    expect(KEYBOARDS.qwerty.graph.G).toEqual(["fF", "tT", "yY", "hH", "bB", "vV"]);
  });

  test("the 1,000 most common passwords all score 0", () => {
    for (const password of COMMON.slice(0, 1000)) {
      const result = analyse(password);
      expect(result.score, password).toBe(0);
    }
    expect(analyse("password").feedback.warnings[0]).toMatch(/most common passwords/);
  });

  test("leet and capitalised versions of common words score low", () => {
    for (const password of ["P@ssw0rd", "p4ssw0rd", "$h@d0w", "dr4g0n", "m0nk3y", "L3tm31n", "Football", "FOOTBALL", "llabtoof"]) {
      const result = analyse(password);
      expect(result.score, password).toBe(0);
      expect(patterns(result), password).toEqual(["dictionary"]);
    }
    const leet = analyse("P@ssw0rd").sequence[0];
    expect(leet.l33t).toBe(true);
    expect(leet.matchedWord).toBe("password");
    expect(leet.sub).toEqual({ "@": "a", 0: "o" });
    expect(analyse("llabtoof").sequence[0].reversed).toBe(true);
    expect(analyse("P@ssw0rd").feedback.suggestions.join(" ")).toMatch(/substitutions/);
    expect(analyse("P@ssw0rd1990!").score).toBeLessThanOrEqual(2);
  });

  test("sequences, repeats, keyboard walks, years and dates are detected", () => {
    const cases = {
      abcdef: "sequence", 987654: "sequence", 13579: "sequence", ZYXWV: "sequence",
      aaaaaaaa: "repeat", abcabcabc: "repeat", xyzxyzxyz: "repeat",
      "zxcvbnm,./": "spatial", "asdfghjkl;'": "spatial", poiuytrewq: "spatial", "!QAZ@WSX": "spatial",
      1987: "year", "12/05/1990": "date", 13051990: "date", "1990-12-31": "date", "31.12.99": "date",
    };
    for (const [password, pattern] of Object.entries(cases)) {
      const result = analyse(password);
      expect(patterns(result), password).toContain(pattern);
      expect(result.score, password).toBeLessThanOrEqual(2);
    }
    expect(analyse("john1990").sequence.map((m) => m.pattern)).toEqual(["dictionary", "year"]);
    const repeat = analyse("abcabcabc").sequence[0];
    expect([repeat.baseToken, repeat.repeatCount]).toEqual(["abc", 3]);
    const walk = analyse("qwerty", { dictionaries: [] }).sequence[0];
    expect([walk.pattern, walk.keyboard, walk.turns]).toEqual(["spatial", "qwerty", 1]);
    expect(analyse("1qaz", { dictionaries: [] }).sequence[0].pattern).toBe("spatial");
    expect(analyse("9632", { dictionaries: [] }).sequence[0]).toMatchObject({ pattern: "spatial", keyboard: "keypad", turns: 2 });
    expect(analyse("0258", { dictionaries: [] }).sequence[0]).toMatchObject({ pattern: "spatial", keyboard: "keypad", turns: 1 });
    expect(analyse("12/05/1990").sequence[0]).toMatchObject({ day: 12, month: 5, year: 1990, separator: "/" });
    expect(mapIntsToDate([31, 12, 99])).toEqual({ year: 1999, month: 12, day: 31 });
    expect(mapIntsToDate([1, 13, 1990])).toEqual({ year: 1990, month: 1, day: 13 }); // month-first order
    expect(mapIntsToDate([13, 13, 1990])).toBeNull();
    expect(mapIntsToDate([32, 32, 1990])).toBeNull();
  });

  test("long random strings and generated passwords score 4", () => {
    for (const password of ["xK9#mQ2$vL7!pR4&", "kJ8^fR2@zQ9!wE4#tY7&uI1*oP5(", generatePassword({ length: 20, lowercase: true, uppercase: true, digits: true, symbols: true })]) {
      expect(analyse(password).score, password).toBe(4);
    }
    const passphrase = generatePassphrase({ words: 6, separator: "hyphen" }, EFF);
    const result = analyse(passphrase);
    expect(result.score).toBe(4);
    // Each EFF word counts at most 7,776 guesses, so 6 words give at least 7776^6.
    expect(result.guessesLog10).toBeGreaterThanOrEqual(6 * Math.log10(7776) - 0.01);
  });

  test("empty, non-string and very long input are handled", () => {
    const empty = analyse("");
    expect(empty).toMatchObject({ length: 0, score: 0, guessesLog10: 0, sequence: [], truncated: false });
    expect(empty.feedback).toEqual({ warnings: [], suggestions: [] });
    expect(analyse(undefined).length).toBe(0);
    expect(analyse(42).score).toBe(0);
    const long = analyse("a".repeat(500));
    expect(long.truncated).toBe(true);
    expect(long.length).toBe(500);
    expect(long.sequence.at(-1).j).toBe(MAX_ANALYSED_LENGTH - 1);
    expect(long.score).toBeLessThanOrEqual(1);
    expect(analyse("😀😀😀").classes).toMatchObject({ length: 3, other: 3, symbols: 0 });
    expect(analyse("aB3 !é").classes).toMatchObject({ length: 6, lowercase: 1, uppercase: 1, digits: 1, symbols: 2, other: 1 });
  });

  test("score thresholds and helpers", () => {
    expect(scoreFromLog10(Math.log10(1004))).toBe(0);
    expect(scoreFromLog10(Math.log10(1005))).toBe(1);
    expect(scoreFromLog10(Math.log10(1e6 + 5))).toBe(2);
    expect(scoreFromLog10(Math.log10(1e8 + 5))).toBe(3);
    expect(scoreFromLog10(Math.log10(1e10 + 5))).toBe(4);
    expect(scoreFromLog10(300)).toBe(4);
    expect(nCk(5, 2)).toBe(10);
    expect(nCk(2, 5)).toBe(0);
  });

  test("crack-time formatting", () => {
    expect(formatDuration(0)).toBe("less than a second");
    expect(formatDuration(0.99)).toBe("less than a second");
    expect(formatDuration(1)).toBe("1 second");
    expect(formatDuration(59.9)).toBe("59 seconds");
    expect(formatDuration(60)).toBe("1 minute");
    expect(formatDuration(5 * 3600 + 59)).toBe("5 hours");
    expect(formatDuration(86400)).toBe("1 day");
    expect(formatDuration(45 * 86400)).toBe("1 month");
    expect(formatDuration(3 * 365.25 * 86400)).toBe("3 years");
    expect(formatDuration(99 * 365.25 * 86400)).toBe("99 years");
    expect(formatDuration(100 * 365.25 * 86400)).toBe("centuries");
    expect(formatDuration(Infinity)).toBe("centuries");
    expect(formatDuration(Number.NaN)).toBe("unknown");

    const times = crackTimes(4); // 10,000 guesses
    expect(times.map((t) => t.id)).toEqual(["online-throttled", "online-unthrottled", "offline-slow", "offline-fast"]);
    expect(times.map((t) => t.display)).toEqual(["4 days", "16 minutes", "1 second", "less than a second"]);
    expect(crackTimes(400).every((t) => t.display === "centuries")).toBe(true);
  });
});

// --- generator ----------------------------------------------------------------

function fakeRandom(values) {
  const queue = [...values];
  const random = {
    calls: 0,
    getRandomValues(array) {
      random.calls += 1;
      array[0] = queue.shift();
      return array;
    },
  };
  return random;
}

test.describe("generator", () => {
  test("rejection sampling discards values that would cause modulo bias", () => {
    // n = 3: the largest multiple of 3 below 2^32 is 4294967295, so 4294967295 is rejected.
    const r3 = fakeRandom([4294967295, 5]);
    expect(randomBelow(3, r3)).toBe(2);
    expect(r3.calls).toBe(2);
    // n = 10: 4294967290..4294967295 are rejected.
    const r10 = fakeRandom([4294967290, 4294967295, 4294967289]);
    expect(randomBelow(10, r10)).toBe(9);
    expect(r10.calls).toBe(3);
    expect(randomBelow(1, fakeRandom([123]))).toBe(0);
    expect(() => randomBelow(0)).toThrow(RangeError);
    expect(() => randomBelow(2.5)).toThrow(RangeError);
    expect(() => randomBelow(6, {})).toThrow(/random source/);
    expect(() => randomBelow(6, { getRandomValues: (a) => { a[0] = 4294967295; return a; } })).toThrow(/out-of-range/);
  });

  test("randomBelow is uniform within statistical tolerance", () => {
    const n = 7;
    const draws = 70_000;
    const counts = new Array(n).fill(0);
    for (let i = 0; i < draws; i += 1) counts[randomBelow(n)] += 1;
    const expected = draws / n;
    const chiSquare = counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
    // 6 degrees of freedom: P(chi² > 40) is below one in a million.
    expect(chiSquare).toBeLessThan(40);
    // Character positions in generated passwords are uniform too.
    const seen = new Map();
    for (let i = 0; i < 400; i += 1) {
      for (const ch of generatePassword({ length: 50, digits: true })) seen.set(ch, (seen.get(ch) ?? 0) + 1);
    }
    const values = [...seen.values()];
    expect(seen.size).toBe(10);
    expect(Math.min(...values) / Math.max(...values)).toBeGreaterThan(0.85);
  });

  test("passwords respect length and character classes", () => {
    const names = Object.keys(CHARACTER_SETS);
    for (let mask = 1; mask < 16; mask += 1) {
      const options = { length: 0 };
      names.forEach((name, k) => { options[name] = Boolean(mask & (1 << k)); });
      const allowed = names.filter((name) => options[name]).map((name) => CHARACTER_SETS[name]).join("");
      for (const length of [8, 9, 33, 128]) {
        const password = generatePassword({ ...options, length });
        expect(password).toHaveLength(length);
        for (const ch of password) expect(allowed).toContain(ch);
        for (const name of names.filter((nm) => options[nm])) {
          expect([...password].some((ch) => CHARACTER_SETS[name].includes(ch))).toBe(true);
        }
      }
    }
    expect(validatePasswordOptions({ length: 7, lowercase: true })).toMatch(/Length/);
    expect(validatePasswordOptions({ length: 129, lowercase: true })).toMatch(/Length/);
    expect(validatePasswordOptions({ length: 12.5, lowercase: true })).toMatch(/Length/);
    expect(validatePasswordOptions({ length: 12 })).toMatch(/at least one/);
    expect(() => generatePassword({ length: 12 })).toThrow(RangeError);
  });

  test("passphrases use the word list, count and separator", () => {
    const words = new Set(EFF);
    for (const [separator, char] of [["hyphen", "-"], ["space", " "], ["period", "."], ["underscore", "_"]]) {
      const phrase = generatePassphrase({ words: 5, separator }, EFF);
      // EFF words can contain a hyphen (t-shirt), so check with a non-hyphen separator only.
      if (char !== "-") {
        const parts = phrase.split(char);
        expect(parts).toHaveLength(5);
        for (const part of parts) expect(words.has(part)).toBe(true);
      }
    }
    const capital = generatePassphrase({ words: 4, separator: "space", capitalize: true }, EFF).split(" ");
    for (const word of capital) {
      expect(word[0]).toBe(word[0].toUpperCase());
      expect(words.has(word.toLowerCase())).toBe(true);
    }
    expect(validatePassphraseOptions({ words: 3, separator: "hyphen" }, EFF)).toMatch(/Number of words/);
    expect(validatePassphraseOptions({ words: 13, separator: "hyphen" }, EFF)).toMatch(/Number of words/);
    expect(validatePassphraseOptions({ words: 6, separator: "comma" }, EFF)).toMatch(/separator/);
    expect(validatePassphraseOptions({ words: 6, separator: "hyphen" }, null)).toMatch(/not available/);
  });

  test("never uses Math.random", () => {
    const original = Math.random;
    Math.random = () => { throw new Error("Math.random must not be used"); };
    try {
      expect(generatePassword({ length: 64, lowercase: true, uppercase: true, digits: true, symbols: true })).toHaveLength(64);
      expect(generatePassphrase({ words: 8, separator: "space" }, EFF).split(" ")).toHaveLength(8);
      for (let i = 0; i < 1000; i += 1) randomBelow(1000);
    } finally {
      Math.random = original;
    }
  });

  test("entropy figures are exact", () => {
    expect(passwordEntropyBits({ length: 8, lowercase: true })).toBeCloseTo(8 * Math.log2(26), 9);
    // Two required classes: 36^8 - 26^8 - 10^8 possible passwords.
    expect(passwordEntropyBits({ length: 8, lowercase: true, digits: true })).toBeCloseTo(Math.log2(36 ** 8 - 26 ** 8 - 10 ** 8), 9);
    expect(passwordEntropyBits({ length: 128, lowercase: true, uppercase: true, digits: true, symbols: true })).toBeCloseTo(128 * Math.log2(90), 3);
    expect(passphraseEntropyBits({ words: 6 }, EFF)).toBeCloseTo(77.549, 3);
  });
});

// --- breach check (unit) ----------------------------------------------------------

function rangeBody(entries) {
  return entries.map(([suffix, count]) => `${suffix}:${count}`).join("\r\n");
}

test.describe("breach check", () => {
  test("hashes with SHA-1 and builds the range URL from 5 characters", async () => {
    expect(await sha1Hex("password")).toBe("5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8");
    expect(await sha1Hex("Grüße 🔑")).toBe(sha1("Grüße 🔑"));
    expect(rangeUrl("5BAA6")).toBe("https://api.pwnedpasswords.com/range/5BAA6");
    for (const bad of ["5baa6", "5BAA", "5BAA61", "GGGGG", "../x"]) expect(() => rangeUrl(bad)).toThrow();
    await expect(sha1Hex("x", null)).rejects.toThrow(/Web Crypto/);
  });

  test("parses responses strictly", () => {
    const counts = parseRangeResponse("1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824\r\n0018A45C4D1DEF81644B54AB7F969B88D65:0\r\n00d4f6e8fa6eecad2a3aa415eec418d38ec:2\n");
    expect(counts.get("1E4C9B93F3F0682250B6CF8331B7EE68FD8")).toBe(9545824);
    expect(counts.get("0018A45C4D1DEF81644B54AB7F969B88D65")).toBe(0);
    expect(counts.get("00D4F6E8FA6EECAD2A3AA415EEC418D38EC")).toBe(2);
    for (const bad of ["", "\r\n", "<html>error</html>", "1E4C9B93F3F0682250B6CF8331B7EE68FD8", "1E4C9B93F3F0682250B6CF8331B7EE68FD8:-1", "SHORT:1", `${"A".repeat(35)}:1\r\nnot a line`]) {
      expect(() => parseRangeResponse(bad), JSON.stringify(bad)).toThrow();
    }
  });

  test("sends only the prefix with the padding header and compares locally", async () => {
    const hash = sha1("hunter2");
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, init });
      return new Response(rangeBody([["0".repeat(35), 0], [hash.slice(5), 17], ["F".repeat(35), 3]]), { status: 200 });
    };
    expect(await checkPwnedPassword("hunter2", { fetchImpl })).toEqual({ count: 17, prefix: hash.slice(0, 5) });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${RANGE_ENDPOINT}${hash.slice(0, 5)}`);
    expect(calls[0].init.headers).toEqual({ "Add-Padding": "true" });
    expect(calls[0].init.credentials).toBe("omit");
    expect(calls[0].init.referrerPolicy).toBe("no-referrer");
    expect(JSON.stringify(calls[0])).not.toContain("hunter2");
    expect(JSON.stringify(calls[0])).not.toContain(hash.slice(5));
  });

  test("a padded (count 0) or absent suffix means not found", async () => {
    const hash = sha1("unique-test-password");
    const padded = async () => new Response(rangeBody([[hash.slice(5), 0], ["A".repeat(35), 5]]));
    expect((await checkPwnedPassword("unique-test-password", { fetchImpl: padded })).count).toBe(0);
    const absent = async () => new Response(rangeBody([["A".repeat(35), 5]]));
    expect((await checkPwnedPassword("unique-test-password", { fetchImpl: absent })).count).toBe(0);
  });

  test("errors: HTTP status, network, malformed body, timeout and cancel", async () => {
    const codeOf = async (promise) => promise.then(() => "resolved", (error) => error.code);
    expect(await codeOf(checkPwnedPassword("x", { fetchImpl: async () => new Response("down", { status: 503 }) }))).toBe("http");
    expect(await codeOf(checkPwnedPassword("x", { fetchImpl: async () => new Response("slow", { status: 429 }) }))).toBe("http");
    expect(await codeOf(checkPwnedPassword("x", { fetchImpl: async () => { throw new TypeError("Failed to fetch"); } }))).toBe("network");
    expect(await codeOf(checkPwnedPassword("x", { fetchImpl: async () => new Response("<html>") }))).toBe("response");
    expect(await codeOf(checkPwnedPassword("", { fetchImpl: async () => new Response("") }))).toBe("empty");
    const hanging = (url, { signal }) => new Promise((_, reject) => {
      const fail = () => reject(new DOMException("aborted", "AbortError"));
      if (signal.aborted) fail();
      else signal.addEventListener("abort", fail);
    });
    expect(await codeOf(checkPwnedPassword("x", { fetchImpl: hanging, timeoutMs: 50 }))).toBe("timeout");
    const controller = new AbortController();
    const pending = codeOf(checkPwnedPassword("x", { fetchImpl: hanging, signal: controller.signal }));
    controller.abort();
    expect(await pending).toBe("aborted");
  });
});

// --- lists (unit) -------------------------------------------------------------------

test.describe("word lists", () => {
  test("invalid list files are rejected", async () => {
    expect(() => parseCommonPasswords("<!DOCTYPE html><html>Not found</html>")).toThrow(ListError);
    expect(() => parseCommonPasswords(`${COMMON.slice(0, 2000).join("\n")}\nhas space\n`)).toThrow(/invalid line/);
    expect(() => parseEffWordList(effText.split("\n").slice(0, 7000).join("\n"))).toThrow(/expected 7776/);
    const lines = effText.trimEnd().split("\n");
    const swapped = [...lines];
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    expect(() => parseEffWordList(swapped.join("\n"))).toThrow(/out of order/);
    const duplicate = [...lines];
    duplicate[1] = `11112\t${lines[0].split("\t")[1]}`;
    expect(() => parseEffWordList(duplicate.join("\n"))).toThrow(/duplicate/);
    const badWord = [...lines];
    badWord[5] = "11116\t<script>";
    expect(() => parseEffWordList(badWord.join("\n"))).toThrow(/invalid line/);
    await expect(loadText("x", { fetchImpl: async () => new Response("nope", { status: 404 }) })).rejects.toThrow("HTTP 404");
    await expect(loadText("x", { fetchImpl: async () => { throw new TypeError("offline"); } })).rejects.toThrow("network error");
  });
});

// --- browser tests ------------------------------------------------------------

async function trackProblems(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function openPage(page) {
  await page.goto(URL);
  await expect(page.locator("#lists-status")).toHaveText(/^Compared with 10,001 common passwords, 7,776 words from the EFF list/);
}

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "Add-Padding", "access-control-allow-methods": "GET" };

// Mock the range API. Returns the list of GET requests seen.
async function mockRange(page, respond) {
  const requests = [];
  await page.route("https://api.pwnedpasswords.com/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    requests.push({ url: request.url(), headers: await request.allHeaders(), body: request.postData() });
    return respond(route, request);
  });
  return requests;
}

test.describe("page", () => {
  test("analyses as you type and shows score, guesses, times, patterns and suggestions", async ({ page }) => {
    const problems = await trackProblems(page);
    await openPage(page);
    await expect(page.locator("#summary")).toHaveText("Type a password to see an estimate.");
    await expect(page.locator("#times tr")).toHaveCount(4);

    await page.getByLabel("Password", { exact: true }).fill("P@ssw0rd");
    await expect(page.locator("#summary")).toContainText("Very weak · score 0 of 4");
    await expect(page.locator("#summary")).toContainText("guesses (estimate)");
    await expect(page.locator("#meter-fill")).toHaveClass(/score-0/);
    await expect(page.locator("#stat-length")).toHaveText("8 characters");
    await expect(page.locator("#stat-classes")).toHaveText("lower-case 5, upper-case 1, digits 1, symbols or spaces 1");
    await expect(page.locator("#patterns li")).toHaveCount(1);
    await expect(page.locator("#patterns li")).toContainText("Common password");
    await expect(page.locator("#patterns li")).toContainText("with letter substitutions");
    await expect(page.locator("#warnings")).toContainText("most common passwords");
    await expect(page.locator("#times")).toContainText("Online attack, with rate limiting");
    await expect(page.locator("#times")).toContainText("Offline attack, fast hash");
    await expect(page.locator("#times td").last()).toHaveText("less than a second");

    await page.getByLabel("Password", { exact: true }).fill("kJ8^fR2@zQ9!wE4#tY7&uI1*oP5(");
    await expect(page.locator("#summary")).toContainText("Strong · score 4 of 4");
    await expect(page.locator("#meter-fill")).toHaveClass(/score-4/);
    await expect(page.locator("#times td").first()).toHaveText("centuries");
    await expect(page.locator("#patterns li")).toContainText("No pattern: counted as random characters");

    await page.getByRole("button", { name: "Clear" }).click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
    await expect(page.locator("#summary")).toHaveText("Type a password to see an estimate.");
    await expect(page.locator("#patterns li")).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test("password parts are only shown while the password is visible", async ({ page }) => {
    await openPage(page);
    const input = page.getByLabel("Password", { exact: true });
    await input.fill("dragon1990");
    await expect(input).toHaveAttribute("type", "password");
    await expect(page.locator("#patterns")).toContainText("characters 1–6");
    await expect(page.locator("#patterns")).not.toContainText("dragon");
    await expect(page.locator("#patterns")).not.toContainText("1990");
    await expect(page.locator("#patterns-masked")).toBeVisible();

    await page.getByRole("button", { name: "Show password" }).click();
    await expect(input).toHaveAttribute("type", "text");
    await expect(page.locator("#patterns code").first()).toHaveText("dragon");
    await expect(page.locator("#patterns")).toContainText("number 7 in the list");
    await expect(page.locator("#patterns-masked")).toBeHidden();
  });

  test("user input is rendered as text, never as HTML", async ({ page }) => {
    await openPage(page);
    await page.getByRole("button", { name: "Show password" }).click();
    await page.getByLabel("Password", { exact: true }).fill('<img src=x onerror="window.__pwned=1">');
    await expect(page.locator("#patterns")).toContainText("<img src=x");
    expect(await page.locator("main img").count()).toBe(0);
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  });

  test("Enter in the password field does not submit or navigate", async ({ page }) => {
    await openPage(page);
    await page.getByLabel("Password", { exact: true }).fill("secret-value");
    await page.getByLabel("Password", { exact: true }).press("Enter");
    expect(page.url()).toMatch(/\/sites\/password-strength\/$/);
    expect(page.url()).not.toContain("secret-value");
  });

  test("breach check: sends only the 5-character prefix with padding and shows the count", async ({ page }) => {
    const password = "correct horse battery staple";
    const hash = sha1(password);
    const requests = await mockRange(page, (route) => route.fulfill({
      status: 200,
      headers: { ...CORS, "content-type": "text/plain" },
      body: rangeBody([["0".repeat(35), 0], [hash.slice(5), 1234], ["F".repeat(35), 0]]),
    }));
    await openPage(page);
    await page.getByLabel("Password", { exact: true }).fill(password);
    expect(requests).toHaveLength(0); // nothing is sent until the button is clicked
    await page.getByRole("button", { name: "Check if this password appears in known breaches" }).click();
    await expect(page.locator("#hibp-result")).toHaveText("Found: this password appears 1,234 times in Have I Been Pwned's breach data. Do not use it.");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`);
    expect(requests[0].url).toMatch(/\/range\/[0-9A-F]{5}$/);
    expect(requests[0].headers["add-padding"]).toBe("true");
    expect(requests[0].body).toBeNull();
    const everything = JSON.stringify(requests);
    expect(everything).not.toContain(hash.slice(5));
    expect(everything).not.toContain(password);
    expect(everything).not.toContain(encodeURIComponent(password));
  });

  test("breach check: no match, or only a padding entry, shows not found", async ({ page }) => {
    const password = "Unbreached-Example-42";
    const hash = sha1(password);
    await mockRange(page, (route) => route.fulfill({
      status: 200,
      headers: CORS,
      body: rangeBody([[hash.slice(5), 0], ["A".repeat(35), 7]]),
    }));
    await openPage(page);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Check if this password appears in known breaches" }).click();
    await expect(page.locator("#hibp-result")).toContainText("Not found in Have I Been Pwned's breach data");
    await expect(page.locator("#hibp-result")).toHaveClass(/not-found/);
    // Typing again clears the result.
    await page.getByLabel("Password", { exact: true }).fill(`${password}!`);
    await expect(page.locator("#hibp-result")).toHaveText("");
  });

  test("breach check: HTTP error, network failure and malformed response show a message", async ({ page }) => {
    let mode = "500";
    await mockRange(page, (route) => {
      if (mode === "500") return route.fulfill({ status: 503, headers: CORS, body: "down" });
      if (mode === "abort") return route.abort("failed");
      return route.fulfill({ status: 200, headers: CORS, body: "<html>captive portal</html>" });
    });
    await openPage(page);
    await page.getByLabel("Password", { exact: true }).fill("some password");
    const button = page.getByRole("button", { name: "Check if this password appears in known breaches" });
    await button.click();
    await expect(page.locator("#hibp-result")).toHaveText("The breach-check service answered with HTTP 503. Try again later.");
    mode = "abort";
    await button.click();
    await expect(page.locator("#hibp-result")).toContainText("Could not reach the breach-check service");
    mode = "garbage";
    await button.click();
    await expect(page.locator("#hibp-result")).toHaveText("The breach-check service sent an unexpected response.");
    await expect(button).toBeEnabled();
  });

  test("breach check: times out after 10 seconds", async ({ page }) => {
    await page.clock.install();
    await mockRange(page, () => new Promise(() => {})); // never answers
    await openPage(page);
    await page.getByLabel("Password", { exact: true }).fill("slow password");
    await page.getByRole("button", { name: "Check if this password appears in known breaches" }).click();
    await expect(page.locator("#hibp-result")).toHaveText("Checking…");
    await page.clock.runFor(9_000);
    await expect(page.locator("#hibp-result")).toHaveText("Checking…");
    await page.clock.runFor(1_500);
    await expect(page.locator("#hibp-result")).toHaveText("The breach check timed out after 10 seconds. Try again later.");
  });

  test("the password never reaches storage, cookies, the console or any request", async ({ page }) => {
    const password = "Zq7!unique-secret-Kx9";
    const hash = sha1(password);
    const consoleText = [];
    page.on("console", (msg) => consoleText.push(msg.text()));
    const allRequests = [];
    page.on("request", (request) => allRequests.push({ url: request.url(), body: request.postData(), headers: request.headers() }));
    await page.addInitScript(() => {
      window.__writes = [];
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function patched(key, value) {
        window.__writes.push(key);
        return setItem.call(this, key, value);
      };
    });
    await mockRange(page, (route) => route.fulfill({ status: 200, headers: CORS, body: rangeBody([["A".repeat(35), 1]]) }));
    await openPage(page);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Show password" }).click();
    await page.getByRole("button", { name: "Check if this password appears in known breaches" }).click();
    await expect(page.locator("#hibp-result")).toContainText("Not found");
    await page.getByRole("button", { name: "Generate" }).click();
    await page.getByRole("button", { name: "Check this password" }).click();

    const state = await page.evaluate(() => ({
      writes: window.__writes,
      local: localStorage.length,
      session: sessionStorage.length,
      cookie: document.cookie,
      url: location.href,
    }));
    expect(state.writes).toEqual([]);
    expect(state.local + state.session).toBe(0);
    expect(state.cookie).toBe("");
    expect(state.url).not.toContain(password);
    const serialized = JSON.stringify(allRequests);
    expect(serialized).not.toContain(password);
    expect(serialized).not.toContain(encodeURIComponent(password));
    expect(serialized).not.toContain(hash.slice(5));
    expect(allRequests.filter((r) => r.url.startsWith("https://api.pwnedpasswords.com/"))).toHaveLength(1);
    for (const r of allRequests) {
      const { origin, pathname } = new globalThis.URL(r.url);
      expect(origin === "https://api.pwnedpasswords.com" || pathname.startsWith("/sites/password-strength/"), r.url).toBe(true);
    }
    expect(consoleText.join("\n")).not.toContain(password);
  });

  test("without crypto.subtle the breach check is disabled but analysis works", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Crypto.prototype, "subtle", { get() { return undefined; }, configurable: true });
    });
    await openPage(page);
    await expect(page.getByRole("button", { name: "Check if this password appears in known breaches" })).toBeDisabled();
    await expect(page.locator("#hibp-privacy")).toContainText("turned off here");
    await page.getByLabel("Password", { exact: true }).fill("password");
    await expect(page.locator("#summary")).toContainText("Very weak");
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(page.locator("#gen-out")).toHaveValue(/^.{20}$/);
  });

  test("if the lists fail to load, the estimator still works and says so", async ({ page }) => {
    await page.route("**/data/10k-most-common.txt", (route) => route.fulfill({ status: 404, body: "missing" }));
    await page.route("**/data/eff_large_wordlist.txt", (route) => route.fulfill({ status: 200, contentType: "text/plain", body: "<html>wrong file</html>" }));
    await page.goto(URL);
    const status = page.locator("#lists-status");
    await expect(status).toContainText("The common-password list could not be loaded (HTTP 404)");
    await expect(status).toContainText("The EFF word list could not be loaded");
    await expect(status).toHaveClass(/warn/);
    await expect(page.getByLabel("Passphrase (random words)")).toBeDisabled();
    await page.getByLabel("Password", { exact: true }).fill("password");
    await expect(page.locator("#summary")).toContainText("Very weak");
    await page.getByLabel("Password", { exact: true }).fill("zxcvbnm,./");
    await expect(page.locator("#patterns")).toContainText("Keyboard pattern");
  });

  test("generator: passwords, passphrases, validation, and no Math.random", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const problems = await trackProblems(page);
    await page.addInitScript(() => {
      Math.random = () => { throw new Error("Math.random must not be used"); };
    });
    await openPage(page);
    const out = page.getByLabel("Generated password");
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(out).toHaveValue(/^[A-Za-z0-9!#$%&()*+,\-./:;<=>?@[\]^_{|}~]{20}$/);
    await expect(page.locator("#gen-entropy")).toContainText("bits of entropy");

    await page.getByLabel("Length (8–128)").fill("12");
    await page.getByLabel("A–Z", { exact: true }).uncheck();
    await page.getByLabel(/Symbols/).uncheck();
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(out).toHaveValue(/^[a-z0-9]{12}$/);

    await page.getByLabel("Length (8–128)").fill("200");
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(page.locator("#gen-error")).toHaveText("Length must be a whole number from 8 to 128.");
    await page.getByLabel("Length (8–128)").fill("16");
    for (const label of ["a–z", "0–9"]) await page.getByLabel(label, { exact: true }).uncheck();
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(page.locator("#gen-error")).toHaveText("Choose at least one kind of character.");

    await page.getByLabel("Passphrase (random words)").check();
    await page.getByLabel("Separator").selectOption("space");
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(page.locator("#gen-error")).toBeHidden();
    const phrase = await out.inputValue();
    const words = phrase.split(" ");
    expect(words).toHaveLength(6);
    for (const word of words) expect(EFF).toContain(word);
    await expect(page.locator("#gen-entropy")).toContainText("about 77.5 bits of entropy");

    await page.getByRole("button", { name: "Copy" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(phrase);
    await page.getByRole("button", { name: "Check this password" }).click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue(phrase);
    await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
    await expect(page.locator("#summary")).toContainText("score 4 of 4");
    expect(problems).toEqual([]);
  });
});
