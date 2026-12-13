import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { LruCache } from "../cache.js";
import { DECK_LENGTH, buildDeck, deckKinds, formatHash, parseHash } from "../deck.js";
import { FACTS, SOURCES, allSources } from "../facts.js";
import { createNoise2D } from "../noise.js";
import { checksum, renderScene, validateRequest } from "../render.js";
import { createRng, deriveSeed, formatSeed, mulberry32, parseSeed } from "../rng.js";
import { KINDS } from "../scenes.js";

const URL = "/sites/space-slides/";
const SEED = "1a2b3c4d";

// --- unit tests (no browser) ---------------------------------------------------------

test.describe("seeded random numbers", () => {
  test("the same seed gives the same sequence, other seeds differ", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const c = mulberry32(43);
    const seqA = Array.from({ length: 50 }, () => a());
    const seqB = Array.from({ length: 50 }, () => b());
    const seqC = Array.from({ length: 50 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    // Pin the generator so an accidental change to the algorithm is caught:
    // every saved link depends on it.
    expect(mulberry32(1)()).toBe(0.6270739405881613); // the published mulberry32 reference value
  });

  test("helpers stay in range and shuffles are deterministic permutations", () => {
    const rng = createRng(7);
    for (let i = 0; i < 500; i += 1) {
      const n = rng.int(3, 5);
      expect(n >= 3 && n <= 5 && Number.isInteger(n)).toBe(true);
      const r = rng.range(-2, 2);
      expect(r >= -2 && r < 2).toBe(true);
    }
    const list = [1, 2, 3, 4, 5, 6, 7, 8];
    const s1 = createRng(99).shuffle(list);
    expect(createRng(99).shuffle(list)).toEqual(s1);
    expect([...s1].sort((x, y) => x - y)).toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test("seeds format as 8 hex digits and parse strictly", () => {
    expect(formatSeed(0)).toBe("00000000");
    expect(formatSeed(0xffffffff)).toBe("ffffffff");
    expect(parseSeed("1A2B3C4D")).toBe(0x1a2b3c4d);
    for (const bad of ["", "123", "1a2b3c4d5", "xyzxyzxy", "1a2b 3c4", null, 12345678, "-1a2b3c4"]) {
      expect(parseSeed(bad)).toBeNull();
    }
    expect(deriveSeed(1, "slide", 0)).not.toBe(deriveSeed(1, "slide", 1));
    expect(deriveSeed(1, "slide", 0)).toBe(deriveSeed(1, "slide", 0));
  });
});

test.describe("noise", () => {
  test("is deterministic per seed and bounded", () => {
    const a = createNoise2D(5);
    const b = createNoise2D(5);
    const c = createNoise2D(6);
    let differs = false;
    for (let i = 0; i < 200; i += 1) {
      const x = i * 0.37 - 20;
      const y = i * 0.11 + 3;
      expect(a.noise(x, y)).toBe(b.noise(x, y));
      expect(a.fbm(x, y, 5)).toBe(b.fbm(x, y, 5));
      expect(Math.abs(a.noise(x, y))).toBeLessThanOrEqual(1.5);
      const r = a.ridged(x, y, 4);
      expect(r >= 0 && r <= 1).toBe(true);
      if (a.noise(x, y) !== c.noise(x, y)) differs = true;
    }
    expect(differs).toBe(true);
    // Integer lattice points of gradient noise are zero.
    expect(a.noise(3, 4)).toBe(0);
  });
});

test.describe("URL hash", () => {
  test("accepts valid links", () => {
    expect(parseHash("")).toEqual({ status: "empty" });
    expect(parseHash("#")).toEqual({ status: "empty" });
    expect(parseHash(`#slide=3&seed=${SEED}`)).toEqual({ status: "ok", slide: 3, seed: 0x1a2b3c4d });
    expect(parseHash(`#seed=${SEED}&slide=11`)).toEqual({ status: "ok", slide: 11, seed: 0x1a2b3c4d });
    expect(parseHash(`#seed=${SEED}`)).toEqual({ status: "ok", slide: 1, seed: 0x1a2b3c4d });
    expect(formatHash(4, 0xab)).toBe("#slide=4&seed=000000ab");
    expect(parseHash(formatHash(7, 0xdeadbeef))).toEqual({ status: "ok", slide: 7, seed: 0xdeadbeef });
  });

  test("rejects anything malformed (fails closed)", () => {
    const bad = [
      "#slide=3",
      `#slide=0&seed=${SEED}`,
      `#slide=12&seed=${SEED}`,
      `#slide=03&seed=${SEED}`,
      `#slide=2.5&seed=${SEED}`,
      `#slide=-1&seed=${SEED}`,
      "#slide=1&seed=1a2b3c4",
      "#slide=1&seed=1a2b3c4dd",
      "#slide=1&seed=zzzzzzzz",
      `#slide=1&slide=2&seed=${SEED}`,
      `#slide=1&seed=${SEED}&x=1`,
      `#slide=1&seed=${SEED}&`,
      "#<img src=x onerror=alert(1)>",
      `#slide=1&seed=${SEED}${"0".repeat(80)}`,
    ];
    for (const hash of bad) expect(parseHash(hash).status, hash).toBe("invalid");
    expect(parseHash(42).status).toBe("invalid");
  });
});

test.describe("deck", () => {
  test("is reproducible from its seed and well formed", () => {
    const a = buildDeck(0x1a2b3c4d);
    const b = buildDeck(0x1a2b3c4d);
    expect(a.slides.map((s) => [s.kind, s.seed, s.title, s.fact?.text])).toEqual(b.slides.map((s) => [s.kind, s.seed, s.title, s.fact?.text]));
    expect(a.slides).toHaveLength(DECK_LENGTH);
    expect(a.slides.at(-1).type).toBe("sources");
    const kinds = a.slides.slice(0, -1).map((s) => s.kind);
    for (const kind of KINDS) expect(kinds).toContain(kind);
    for (let i = 1; i < kinds.length; i += 1) expect(kinds[i]).not.toBe(kinds[i - 1]);
    expect(buildDeck(0x1a2b3c4e).slides.map((s) => s.seed)).not.toEqual(a.slides.map((s) => s.seed));
  });

  test("never puts the same kind twice in a row, over many decks", () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const kinds = deckKinds(seed * 2654435761);
      for (let i = 1; i < kinds.length; i += 1) expect(kinds[i]).not.toBe(kinds[i - 1]);
    }
  });

  test("every fact cites NASA or ESA sources that exist", () => {
    for (const kind of KINDS) {
      expect(FACTS[kind].length).toBeGreaterThan(0);
      for (const fact of FACTS[kind]) {
        expect(fact.sources.length).toBeGreaterThan(0);
        for (const id of fact.sources) expect(SOURCES[id], id).toBeTruthy();
      }
    }
    for (const source of allSources()) {
      expect(["NASA", "ESA"]).toContain(source.org);
      expect(new globalThis.URL(source.url).protocol).toBe("https:");
      expect(new globalThis.URL(source.url).hostname).toMatch(/(^|\.)(nasa\.gov|esa\.int)$/);
    }
  });
});

test.describe("renderer", () => {
  test("renders the same pixels for the same seed, and other pixels for another seed", () => {
    for (const kind of KINDS) {
      const a = renderScene(kind, 1234, 160, 90);
      const b = renderScene(kind, 1234, 160, 90);
      const c = renderScene(kind, 1235, 160, 90);
      expect(a.length).toBe(160 * 90 * 4);
      expect(checksum(a), kind).toBe(checksum(b));
      expect(checksum(a), kind).not.toBe(checksum(c));
      for (let i = 3; i < a.length; i += 4) {
        if (a[i] !== 255) throw new Error(`${kind}: pixel ${i} is not opaque`);
      }
    }
  });

  test("validates requests", () => {
    expect(validateRequest("nebula", 1, 320, 180)).toBeNull();
    expect(validateRequest("planet-x", 1, 320, 180)).toMatch(/kind/);
    expect(validateRequest("__proto__", 1, 320, 180)).toMatch(/kind/);
    expect(validateRequest("nebula", -1, 320, 180)).toMatch(/seed/);
    expect(validateRequest("nebula", 2 ** 32, 320, 180)).toMatch(/seed/);
    expect(validateRequest("nebula", 1, 8, 180)).toMatch(/size/);
    expect(validateRequest("nebula", 1, 320, 99999)).toMatch(/size/);
    expect(validateRequest("nebula", 1, 320.5, 180)).toMatch(/size/);
    expect(() => renderScene("nebula", 1, 1e6, 10)).toThrow(RangeError);
  });

  test("the cache evicts the least recently used entries", () => {
    const cache = new LruCache(100);
    cache.set("a", 1, 40);
    cache.set("b", 2, 40);
    expect(cache.get("a")).toBe(1); // a is now the most recent
    cache.set("c", 3, 40);
    expect(cache.has("b")).toBe(false);
    expect(cache.has("a")).toBe(true);
    expect(cache.has("c")).toBe(true);
    expect(cache.bytes).toBe(80);
    expect(cache.set("huge", 4, 101)).toBe(false);
    expect(cache.size).toBe(2);
  });
});

// --- end-to-end -----------------------------------------------------------------------

async function ready(page) {
  await expect(page.locator("#canvas")).toHaveAttribute("data-state", "ready");
}

async function canvasChecksum(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById("canvas");
    const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    let h = 0x811c9dc5;
    for (let i = 0; i < data.length; i += 1) {
      h ^= data[i];
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  });
}

function collectProblems(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

test.describe("page", () => {
  test("starts a random deck with a valid link and renders in a worker", async ({ page }) => {
    const problems = collectProblems(page);
    await page.goto(URL);
    await ready(page);
    expect(page.url()).toMatch(/#slide=1&seed=[0-9a-f]{8}$/);
    await expect(page.locator("#counter")).toHaveText("1 / 11");
    await expect(page.locator("#canvas")).toHaveAttribute("data-via", "worker");
    await expect(page.locator(".badge-generated")).toHaveText("Generated image · not a photograph");
    const seed = await page.locator("#canvas").getAttribute("data-seed");
    await expect(page.locator("#seed-badge")).toHaveText(`seed ${seed}`);
    await expect(page.locator("#fact-text")).not.toBeEmpty();
    await expect(page.locator("#fact-links a").first()).toHaveAttribute("href", /^https:\/\/([a-z.]+\.)?(nasa\.gov|esa\.int)\//);
    expect(problems).toEqual([]);
  });

  test("keyboard navigation: arrows, Home and End", async ({ page }) => {
    await page.goto(`${URL}#slide=1&seed=${SEED}`);
    await ready(page);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#counter")).toHaveText("2 / 11");
    await expect(page).toHaveURL(new RegExp(`#slide=2&seed=${SEED}$`));
    await expect(page.locator("#progress")).toHaveAttribute("aria-valuenow", "2");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#counter")).toHaveText("1 / 11");
    await page.keyboard.press("ArrowLeft"); // stays on the first slide
    await expect(page.locator("#counter")).toHaveText("1 / 11");
    await page.keyboard.press("End");
    await expect(page.locator("#counter")).toHaveText("11 / 11");
    await expect(page.locator("#slide-title")).toHaveText("Sources");
    await expect(page.locator("#sources-panel")).toBeVisible();
    await expect(page.locator("#sources-list li")).toHaveCount(allSources().length);
    await expect(page.locator("#export")).toBeDisabled();
    await page.keyboard.press("Home");
    await expect(page.locator("#counter")).toHaveText("1 / 11");
    await ready(page);
    await page.getByRole("button", { name: "Next slide" }).click();
    await expect(page.locator("#counter")).toHaveText("2 / 11");
  });

  test("keys are ignored with modifier keys", async ({ page }) => {
    await page.goto(`${URL}#slide=2&seed=${SEED}`);
    await ready(page);
    await page.keyboard.press("Alt+ArrowRight");
    await page.keyboard.press("Control+s");
    await expect(page.locator("#counter")).toHaveText("2 / 11");
    await expect(page.locator("#notes")).toBeHidden();
  });

  test.describe("touch", () => {
    test.use({ hasTouch: true });

    async function swipe(page, fromX, toX, fromY = 300, toY = 300) {
      const cdp = await page.context().newCDPSession(page);
      const steps = 6;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fromX, y: fromY }] });
      for (let i = 1; i <= steps; i += 1) {
        const x = fromX + ((toX - fromX) * i) / steps;
        const y = fromY + ((toY - fromY) * i) / steps;
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }

    test("swiping left and right changes slides", async ({ page }) => {
      await page.setViewportSize({ width: 800, height: 700 });
      await page.goto(`${URL}#slide=2&seed=${SEED}`);
      await ready(page);
      const box = await page.locator("#frame").boundingBox();
      const y = box.y + box.height / 2;
      await swipe(page, box.x + box.width * 0.8, box.x + box.width * 0.2, y, y);
      await expect(page.locator("#counter")).toHaveText("3 / 11");
      await swipe(page, box.x + box.width * 0.2, box.x + box.width * 0.8, y, y);
      await expect(page.locator("#counter")).toHaveText("2 / 11");
      // A short horizontal move is not a swipe.
      await swipe(page, box.x + 200, box.x + 180, y, y);
      await page.waitForTimeout(200);
      await expect(page.locator("#counter")).toHaveText("2 / 11");
    });
  });

  test("grid overview opens with G, moves with arrows and jumps to a slide", async ({ page }) => {
    await page.goto(`${URL}#slide=2&seed=${SEED}`);
    await ready(page);
    await page.keyboard.press("g");
    const dialog = page.getByRole("dialog", { name: "All slides" });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".grid-item")).toHaveCount(11);
    await expect(dialog.locator('.grid-item[aria-current="true"]')).toHaveAttribute("data-index", "1");
    await expect(dialog.locator(".grid-item").nth(1)).toBeFocused();
    await expect(dialog.locator("canvas.grid-thumb[data-state=ready]")).toHaveCount(10);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(dialog.locator(".grid-item").nth(3)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.locator("#counter")).toHaveText("4 / 11");
    await expect(page.locator("#grid-open")).toBeFocused();

    await page.keyboard.press("g");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("g");
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Grid" }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.locator("#counter")).toHaveText("4 / 11");
  });

  test("speaker notes toggle with S and follow the slide", async ({ page }) => {
    await page.goto(`${URL}#slide=1&seed=${SEED}`);
    await ready(page);
    const deck = buildDeck(0x1a2b3c4d);
    await expect(page.locator("#notes")).toBeHidden();
    await page.keyboard.press("s");
    await expect(page.locator("#notes")).toBeVisible();
    await expect(page.locator("#notes-toggle")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#notes-fact")).toHaveText(deck.slides[0].fact.text);
    await expect(page.locator("#notes-method")).toHaveText(deck.slides[0].method);
    await expect(page.locator("#notes-next")).toHaveText(deck.slides[1].title);
    await expect(page.locator("#notes-meta")).toContainText(/Rendered in \d+ ms in a background worker/);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#notes-slide")).toHaveText(`Slide 2 of 11: ${deck.slides[1].title}`);
    await page.keyboard.press("S");
    await expect(page.locator("#notes")).toBeHidden();
  });

  test("shuffle makes a new deck with a new seed", async ({ page }) => {
    await page.goto(`${URL}#slide=5&seed=${SEED}`);
    await ready(page);
    const before = await page.locator("#canvas").getAttribute("data-seed");
    await page.getByRole("button", { name: "Shuffle" }).click();
    await expect(page).not.toHaveURL(new RegExp(SEED));
    await expect(page).toHaveURL(/#slide=1&seed=[0-9a-f]{8}$/);
    await ready(page);
    const after = await page.locator("#canvas").getAttribute("data-seed");
    expect(after).not.toBe(before);
    await expect(page.locator("#counter")).toHaveText("1 / 11");
  });

  test("a link reproduces the exact same picture, pixel for pixel", async ({ page, browser }) => {
    const hash = `#slide=3&seed=${SEED}`;
    await page.goto(URL + hash);
    await ready(page);
    const first = await canvasChecksum(page);

    const other = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await other.goto(URL + hash);
    await ready(other);
    expect(await canvasChecksum(other)).toBe(first);
    await other.close();

    // The same picture again after navigating away and back (served from the cache).
    await page.keyboard.press("ArrowRight");
    await ready(page);
    expect(await canvasChecksum(page)).not.toBe(first);
    await page.keyboard.press("ArrowLeft");
    await ready(page);
    expect(await canvasChecksum(page)).toBe(first);

    // And it matches the pure renderer run in Node.
    const slide = buildDeck(0x1a2b3c4d).slides[2];
    expect(checksum(renderScene(slide.kind, slide.seed, 1280, 720))).toBe(first);
  });

  test("an invalid link is rejected with a notice and replaced", async ({ page }) => {
    const problems = collectProblems(page);
    await page.goto(`${URL}#slide=99&seed=<img src=x onerror=alert(1)>`);
    await ready(page);
    await expect(page.locator("#notice-text")).toContainText("The link was not valid");
    await expect(page.locator("#notice img")).toHaveCount(0);
    expect(page.url()).toMatch(/#slide=1&seed=[0-9a-f]{8}$/);

    // Editing the hash to something invalid later keeps the current slide.
    const good = page.url();
    await page.evaluate(() => {
      window.location.hash = "#slide=12&seed=1a2b3c4d";
    });
    await expect(page.locator("#notice-text")).toContainText("Staying on the current slide");
    await expect(page).toHaveURL(good);

    // A valid edit is followed.
    await page.evaluate(() => {
      window.location.hash = "#slide=4&seed=1a2b3c4d";
    });
    await expect(page.locator("#counter")).toHaveText("4 / 11");
    await ready(page);
    expect(problems).toEqual([]);
  });

  test("export downloads the current picture as a PNG", async ({ page }) => {
    await page.goto(`${URL}#slide=2&seed=${SEED}`);
    await ready(page);
    const slide = buildDeck(0x1a2b3c4d).slides[1];
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export PNG" }).click()]);
    expect(download.suggestedFilename()).toBe(`space-slide-2-${slide.kind}-${formatSeed(slide.seed)}.png`);
    const bytes = await readFile(await download.path());
    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(bytes.readUInt32BE(16)).toBe(1280);
    expect(bytes.readUInt32BE(20)).toBe(720);
  });

  test("autoplay advances and pauses", async ({ page }) => {
    await page.clock.install();
    await page.goto(`${URL}#slide=1&seed=${SEED}`);
    await ready(page);
    await page.keyboard.press("p");
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#play")).toHaveText("Pause");
    await page.clock.runFor(6100);
    await expect(page.locator("#counter")).toHaveText("2 / 11");
    await ready(page);
    await page.getByRole("button", { name: "Pause" }).click();
    await page.clock.runFor(13000);
    await expect(page.locator("#counter")).toHaveText("2 / 11");
  });

  test("reduced motion: no transitions while autoplaying", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.install();
    await page.goto(`${URL}#slide=1&seed=${SEED}`);
    await ready(page);
    await page.keyboard.press("p");
    await expect(page.locator("#autoplay-timer")).not.toHaveClass(/running/);
    await page.clock.runFor(6100);
    await expect(page.locator("#counter")).toHaveText("2 / 11");
    await ready(page);
    await expect(page.locator("#frame")).not.toHaveClass(/entering/);
    const animations = await page.evaluate(() => document.getAnimations().length);
    expect(animations).toBe(0);
  });

  test("fullscreen toggles with F", async ({ page }) => {
    await page.goto(`${URL}#slide=1&seed=${SEED}`);
    await ready(page);
    await page.keyboard.press("f");
    await expect(page.locator("#fullscreen")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.fullscreenElement?.id)).toBe("deck");
    await page.keyboard.press("f");
    await expect(page.locator("#fullscreen")).toHaveAttribute("aria-pressed", "false");
  });

  test("falls back to the main thread when the worker cannot load", async ({ page }) => {
    await page.route("**/render-worker.js", (route) => route.abort());
    await page.goto(`${URL}#slide=3&seed=${SEED}`);
    await ready(page);
    await expect(page.locator("#canvas")).toHaveAttribute("data-via", "main thread");
    await expect(page.locator("#notice-text")).toContainText("main page");
    const slide = buildDeck(0x1a2b3c4d).slides[2];
    expect(await canvasChecksum(page)).toBe(checksum(renderScene(slide.kind, slide.seed, 1280, 720)));
  });

  for (const width of [360, 320]) {
    test(`fits a ${width} px wide screen without horizontal scrolling`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto(`${URL}#slide=1&seed=${SEED}`);
      await ready(page);
      const widths = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      expect(widths[0]).toBeLessThanOrEqual(widths[1]);
      for (const name of ["Next slide", "Play", "Shuffle", "Grid", "Notes", "Export PNG"]) {
        const box = await page.getByRole("button", { name }).boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      const frame = await page.locator("#frame").boundingBox();
      expect(frame.width).toBeLessThanOrEqual(width);
    });
  }
});
