import { expect, test } from "@playwright/test";
import {
  LOG_AU,
  LOG_LY,
  MAX_ZOOM,
  MIN_ZOOM,
  M_PER_AU,
  M_PER_LY,
  M_PER_PC,
  SPEED_OF_LIGHT,
  bandAt,
  bandSeed,
  clampZoom,
  convert,
  createRng,
  formatLength,
  formatScientific,
  logToMetres,
  metresToLog,
  parseZoom,
  readout,
  scaleBar,
  scientificParts,
  smoothstep,
  superscript,
  windowAlpha,
} from "../scale.js";
import { IMAGINED_FROM, IMAGINED_JUMPS, MILESTONES, bracket, findMilestone, milestoneAt, neighbours } from "../milestones.js";

const URL = "/sites/space-zoom/";
const byId = (id) => MILESTONES.find((m) => m.id === id);

test.describe("scale math", () => {
  test("uses the IAU definitions for au, light-year and parsec", () => {
    expect(M_PER_AU).toBe(149_597_870_700);
    expect(M_PER_LY).toBe(365.25 * 86_400 * SPEED_OF_LIGHT);
    expect(M_PER_PC / M_PER_AU).toBeCloseTo(648_000 / Math.PI, 6);
    expect(M_PER_PC).toBeCloseTo(3.0857e16, -12);
    expect(convert(LOG_AU, "au")).toBeCloseTo(1, 12);
    expect(convert(LOG_LY, "ly")).toBeCloseTo(1, 12);
    expect(convert(Math.log10(M_PER_PC), "ly")).toBeCloseTo(3.2616, 4);
    expect(convert(3, "km")).toBeCloseTo(1, 12);
    expect(() => convert(3, "furlong")).toThrow(RangeError);
  });

  test("converts between metres and log values", () => {
    expect(logToMetres(metresToLog(12_742_000))).toBeCloseTo(12_742_000, 3);
    expect(metresToLog(1e30)).toBe(30);
    expect(() => metresToLog(0)).toThrow(RangeError);
    expect(() => metresToLog(-5)).toThrow(RangeError);
    expect(logToMetres(400)).toBe(Infinity); // why the page never converts huge logs back to metres
  });

  test("formats lengths in km, au, light-years and then powers of ten", () => {
    expect(formatLength(2).text).toBe("100 m");
    expect(formatLength(Math.log10(12_742e3)).text).toBe("12,700 km");
    expect(formatLength(Math.log10(768_800e3)).text).toBe("769,000 km");
    expect(formatLength(Math.log10(1.3914e9)).text).toBe("1.39 million km");
    expect(formatLength(LOG_AU).text).toBe("1 au");
    expect(formatLength(Math.log10(120 * M_PER_AU)).text).toBe("120 au");
    expect(formatLength(LOG_LY).text).toBe("1 light-year");
    expect(formatLength(Math.log10(4.24 * M_PER_LY)).text).toBe("4.24 light-years");
    expect(formatLength(Math.log10(100_000 * M_PER_LY)).text).toBe("100,000 light-years");
    expect(formatLength(Math.log10(2.5e6 * M_PER_LY)).text).toBe("2.5 million light-years");
    expect(formatLength(Math.log10(93e9 * M_PER_LY)).text).toBe("93 billion light-years");
    expect(formatLength(30).text).toBe("1.06 × 10¹⁴ light-years");
    expect(formatLength(100).text).toBe("1.06 × 10⁸⁴ light-years");
    expect(formatLength(1000).text).toBe("1.06 × 10⁹⁸⁴ light-years");
    expect(formatLength(Number.NaN).text).toBe("out of range");
  });

  test("writes scientific notation for 10^30 m, 10^100 m and 10^1000 as a log value", () => {
    expect(formatScientific(30).text).toBe("10³⁰ m");
    expect(formatScientific(100).text).toBe("10¹⁰⁰ m");
    expect(formatScientific(1000).text).toBe("10¹⁰⁰⁰ m");
    expect(formatScientific(1000 + Math.log10(3.16)).text).toBe("3.16 × 10¹⁰⁰⁰ m");
    expect(formatScientific(Math.log10(12_742e3)).text).toBe("1.27 × 10⁷ m");
    expect(formatScientific(2.999999).text).toBe("10³ m"); // 9.99... rounds up into the next power
    expect(formatScientific(30.5).speech).toBe("3.16 times 10 to the power of 30 metres");
    expect(scientificParts(1000.5)).toEqual({ mantissa: 3.16, exponent: 1000 });
    expect(superscript(-12)).toBe("⁻¹²");
    const huge = formatScientific(1e20).text;
    expect(huge).toContain("10^(");
    expect(huge).not.toMatch(/NaN|Infinity/);
    expect(formatScientific(Number.POSITIVE_INFINITY).text).toBe("out of range");
  });

  test("readouts stay finite at every zoom level", () => {
    const rng = createRng(1);
    const zooms = [MIN_ZOOM, 7.5, 15.976, 26.9, 27.6, 30, 60, 100, 1000, 123_456.789, 1e9, MAX_ZOOM];
    for (let i = 0; i < 300; i += 1) zooms.push(MIN_ZOOM + rng() * 200);
    const bad = [];
    for (const z of zooms) {
      const r = readout(z);
      const bar = scaleBar(z, 1280);
      const text = `${r.primary.text} ${r.metres.text} ${r.primary.speech} ${bar.label}`;
      if (/NaN|Infinity|undefined/.test(text) || !Number.isFinite(bar.px) || bar.px <= 0) bad.push(`${z}: ${text}`);
    }
    expect(bad).toEqual([]);
  });

  test("picks a 1-2-5 scale bar close to the requested width", () => {
    for (const z of [6.2, 7.555, 9.4, 11.7, 13.5, 16.6, 19, 21.3, 24.6, 27.2, 40, 1000]) {
      const bar = scaleBar(z, 1280, 140);
      expect(bar.px, `z=${z}`).toBeGreaterThan(140 / 2.6);
      expect(bar.px, `z=${z}`).toBeLessThan(140 * 2.6);
      expect(bar.label, `z=${z}`).toMatch(/^(10|[125]\b|[125][0-9,.]*|0\.[125]|[125] ×)/);
    }
    expect(scaleBar(7.555, 1280).label).toBe("2,000 km");
    expect(scaleBar(60, 1280).label).toBe("10⁵⁹ m");
    expect(scaleBar(Number.NaN, 1280)).toEqual({ px: 0, label: "", log: 0 });
  });

  test("clamps and parses zoom levels from untrusted input", () => {
    expect(clampZoom(Number.NaN, 7)).toBe(7);
    expect(clampZoom(Number.POSITIVE_INFINITY)).toBe(MAX_ZOOM);
    expect(clampZoom(Number.NEGATIVE_INFINITY)).toBe(MIN_ZOOM);
    expect(clampZoom(2)).toBe(MIN_ZOOM);
    expect(clampZoom("9")).toBe(MIN_ZOOM);
    expect(parseZoom("7.555")).toBe(7.555);
    expect(parseZoom("60")).toBe(60);
    expect(parseZoom("1000")).toBe(1000);
    for (const bad of ["", "abc", "NaN", "Infinity", "1e5", "5", "-10", "7.5.5", "<script>", "9".repeat(30), null, 7]) {
      expect(parseZoom(bad), String(bad)).toBeNull();
    }
  });

  test("procedural seeds are stable per scale band", () => {
    expect(bandSeed(31)).toBe(bandSeed(31));
    expect(bandSeed(31.9)).toBe(bandSeed(31));
    const seeds = new Set([28, 29, 30, 31, 32, 60, 100, 1000, 4294967296, 4294967297, 1e12].map(bandSeed));
    expect(seeds.size).toBe(11);
    for (const v of [0, -5, 1e12, 2 ** 40 + 3]) {
      const seed = bandSeed(v);
      expect(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32).toBe(true);
    }
    expect(bandSeed(Number.NaN)).toBe(0);
    expect(bandAt(60)).toBe(59);
    expect(bandAt(60.6)).toBe(60);
    const a = createRng(bandSeed(42));
    const b = createRng(bandSeed(42));
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  test("fades layers smoothly, including open-ended windows", () => {
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, 3)).toBe(1);
    expect(windowAlpha(5, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, 10, 11)).toBe(1);
    expect(windowAlpha(12, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, 10, 11)).toBe(0);
    expect(smoothstep(0, 1, Number.NaN)).toBe(0);
  });
});

test.describe("milestones", () => {
  test("are ordered by size and frame, with sources", () => {
    const ids = new Set();
    for (let i = 0; i < MILESTONES.length; i += 1) {
      const m = MILESTONES[i];
      expect(ids.has(m.id)).toBe(false);
      ids.add(m.id);
      expect(m.name && m.value && m.detail).toBeTruthy();
      expect(m.sources.length).toBeGreaterThan(0);
      for (const s of m.sources) expect(s.url).toMatch(/^https:\/\//);
      expect(Number.isFinite(m.frame)).toBe(true);
      if (i > 0) {
        expect(m.size, `${m.id} after ${MILESTONES[i - 1].id}`).toBeGreaterThan(MILESTONES[i - 1].size);
        expect(m.frame, `${m.id} frame`).toBeGreaterThan(MILESTONES[i - 1].frame);
      }
    }
    expect(MILESTONES.map((m) => m.id)).toEqual([
      "earth", "moon", "sun", "au", "inner", "neptune", "kuiper", "heliopause", "oort",
      "proxima", "neighbourhood", "milkyway", "andromeda", "localgroup", "virgo", "laniakea", "observable",
    ]);
  });

  test("hold the verified figures and flag uncertain ones", () => {
    expect(byId("earth").size).toBe(12_742_000);
    expect(byId("moon").size).toBe(2 * 384_400_000);
    expect(byId("au").size).toBe(2 * 149_597_870_700);
    expect(byId("heliopause").size / M_PER_AU).toBeCloseTo(240, 6);
    expect(byId("proxima").size / M_PER_LY).toBeCloseTo(8.48, 6);
    expect(byId("observable").size / M_PER_LY).toBeCloseTo(93e9, -3);
    expect(byId("oort").estimate).toBe(true);
    expect(byId("milkyway").approx).toBe(true);
    expect(byId("observable").approx).toBe(true);
    expect(byId("earth").approx || byId("earth").estimate).toBe(false);
  });

  test("lookup finds the nearest milestone and nothing beyond the observable universe", () => {
    for (const m of MILESTONES) expect(milestoneAt(m.frame)?.id).toBe(m.id);
    expect(milestoneAt(IMAGINED_FROM + 0.01)).toBeNull();
    expect(milestoneAt(60)).toBeNull();
    expect(milestoneAt(Number.NaN)).toBeNull();
    expect(milestoneAt(15)).toBeNull(); // between the heliopause and the Oort cloud
    expect(bracket(15)).toMatchObject({ below: { id: "heliopause" }, above: { id: "oort" } });
    expect(neighbours(byId("earth").frame)).toMatchObject({ previous: null, next: { id: "moon" } });
    expect(neighbours(byId("observable").frame)).toMatchObject({ previous: { id: "laniakea" }, next: null });
    expect(findMilestone("nope")).toBeNull();
    for (const j of IMAGINED_JUMPS) expect(j.frame).toBeGreaterThan(IMAGINED_FROM);
  });
});

// ---------------- Browser tests ----------------

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function open(page, hash = "") {
  await page.goto(`${URL}${hash}`);
  await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
}

const primary = (page) => page.locator("#readout-primary");
const metres = (page) => page.locator("#readout-metres");

async function canvasHasContent(page) {
  return page.evaluate(() => {
    const c = document.getElementById("sky");
    const g = c.getContext("2d");
    const { data } = g.getImageData(0, 0, c.width, c.height);
    let bright = 0;
    for (let i = 0; i < data.length; i += 4 * 97) if (data[i] + data[i + 1] + data[i + 2] > 200) bright += 1;
    return bright;
  });
}

test.describe("page", () => {
  test("starts at Earth without console errors", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page);
    await expect(page.getByRole("heading", { name: "Zoom out to infinity" })).toBeVisible();
    await expect(primary(page)).toHaveText("35,900 km");
    await expect(metres(page)).toHaveText("3.59 × 10⁷ m");
    await expect(page.locator("#info-title")).toHaveText("Earth");
    await expect(page.getByRole("link", { name: "NASA Earth Fact Sheet" })).toHaveAttribute("rel", "noopener noreferrer");
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    expect(await canvasHasContent(page)).toBeGreaterThan(20);
    await page.waitForTimeout(500);
    expect(problems).toEqual([]);
  });

  test("keys and buttons change the scale readout", async ({ page }) => {
    await open(page);
    const start = await metres(page).textContent();
    await page.locator("#sky").focus();
    await page.keyboard.press("-");
    await expect(metres(page)).not.toHaveText(start);
    await expect.poll(() => metres(page).textContent()).toBe("4.52 × 10⁷ m");
    await page.keyboard.press("+");
    await page.keyboard.press("+");
    await expect.poll(() => metres(page).textContent()).toBe("2.85 × 10⁷ m");

    await page.getByRole("button", { name: "Zoom out" }).click();
    await expect.poll(() => metres(page).textContent()).toBe("5.69 × 10⁷ m");
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(() => metres(page).textContent()).toBe("2.85 × 10⁷ m");

    await page.mouse.move(640, 360);
    await page.mouse.wheel(0, 400);
    await expect.poll(async () => (await metres(page).textContent()).endsWith("10⁸ m")).toBe(true);
  });

  test("milestone keys, Previous/Next and the hash", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("button", { name: /Previous/ })).toBeDisabled();
    await page.locator("#sky").focus();
    await page.keyboard.press("PageDown");
    await expect(page.locator("#info-title")).toHaveText("The Moon's orbit");
    await page.getByRole("button", { name: /Next/ }).click();
    await expect(page.locator("#info-title")).toHaveText("The Sun (to scale)");
    await page.keyboard.press("End");
    await expect(page.locator("#info-title")).toHaveText("The observable universe");
    await expect(page).toHaveURL(/#z=27\.194$/);
    await page.keyboard.press("Home");
    await expect(page.locator("#info-title")).toHaveText("Earth");
  });

  test("jumping to the observable universe shows its label", async ({ page }) => {
    await open(page);
    await page.getByLabel("Jump to a milestone").selectOption({ label: "The observable universe" });
    await expect(page.locator("#info-title")).toHaveText("The observable universe");
    await expect(page.locator("#info-value")).toHaveText("About 93 billion light-years across");
    await expect(page.locator("#info-badges")).toHaveText("Approximate");
    await expect(primary(page)).toHaveText(/billion light-years$/);
    await expect(page.getByRole("link", { name: /Gott et al\. 2005/ })).toBeVisible();
  });

  test("zooming far beyond keeps rendering with a finite readout", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page);
    await page.getByLabel("Jump to a milestone").selectOption({ label: "10⁶⁰ m (imagined)" });
    await expect(metres(page)).toHaveText("10⁶⁰ m");
    await expect(page.locator("#info-title")).toHaveText("Beyond what we can observe");
    await expect(page.locator("#info-badges")).toHaveText("Imagined");
    await expect(page.locator("#info-value")).toContainText("Scale band 10⁵⁹ m");
    expect(await canvasHasContent(page)).toBeGreaterThan(5);
    // Ten more powers of ten with Shift and the minus key.
    await page.locator("#sky").focus();
    for (let i = 0; i < 10; i += 1) await page.keyboard.press("Shift+Minus");
    await expect.poll(() => metres(page).textContent()).toBe("10⁷⁰ m");
    const text = `${await primary(page).textContent()} ${await metres(page).textContent()} ${await page.locator("#bar-label").textContent()}`;
    expect(text).not.toMatch(/NaN|Infinity|undefined/);

    await page.goto(`${URL}#z=1000`);
    await page.reload();
    await expect(metres(page)).toHaveText("10¹⁰⁰⁰ m");
    await expect(primary(page)).toHaveText("1.06 × 10⁹⁸⁴ light-years");
    expect(await canvasHasContent(page)).toBeGreaterThan(5);
    expect(problems).toEqual([]);
  });

  test.describe("imagined bands", () => {
    test.use({ reducedMotion: "reduce" }); // no twinkle or drift, so frames are comparable
    test("look the same when you come back", async ({ page }) => {
      await open(page, "#z=45.7");
      await page.reload();
      await expect(metres(page)).toHaveText("5.01 × 10⁴⁵ m");
      const pixels = () =>
        page.evaluate(() => {
          const c = document.getElementById("sky");
          const { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height);
          let hash = 0;
          for (let i = 0; i < data.length; i += 7) hash = (hash * 31 + data[i]) | 0;
          return hash;
        });
      const info = await page.locator("#info-value").textContent();
      const before = await pixels();
      await page.getByRole("button", { name: "Zoom out" }).click();
      await expect(metres(page)).toHaveText("10⁴⁶ m");
      expect(await pixels()).not.toBe(before);
      await page.getByRole("button", { name: "Zoom in" }).click();
      await expect(metres(page)).toHaveText("5.01 × 10⁴⁵ m");
      expect(await pixels()).toBe(before);
      await expect(page.locator("#info-value")).toHaveText(info);
      // A fresh visit builds the same structure from the band's seed.
      await page.reload();
      await expect(metres(page)).toHaveText("5.01 × 10⁴⁵ m");
      expect(await pixels()).toBe(before);
    });
  });

  test("auto-zoom plays and pauses", async ({ page }) => {
    await open(page);
    const play = page.getByRole("button", { name: "Play auto-zoom" });
    await play.click();
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#play")).toHaveText("Pause auto-zoom");
    const start = await metres(page).textContent();
    await expect.poll(() => metres(page).textContent(), { timeout: 10_000 }).not.toBe(start);
    await page.getByRole("button", { name: "Pause auto-zoom" }).click();
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "false");
    const paused = await metres(page).textContent();
    await page.waitForTimeout(800);
    await expect(metres(page)).toHaveText(paused);
    // P toggles too.
    await page.locator("#sky").focus();
    await page.keyboard.press("p");
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("p");
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "false");
  });

  test("a two-finger pinch zooms", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const c = document.getElementById("sky");
      const fire = (type, id, x) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: 300, bubbles: true, pointerType: "touch" }));
      fire("pointerdown", 11, 500);
      fire("pointerdown", 12, 700);
      fire("pointermove", 11, 590);
      fire("pointermove", 12, 610); // fingers move together: zoom out
      fire("pointerup", 11, 590);
      fire("pointerup", 12, 610);
    });
    await expect.poll(async () => (await metres(page).textContent()).endsWith("10⁹ m")).toBe(true);
  });

  test("invalid hashes fall back to Earth", async ({ page }) => {
    const problems = watchConsole(page);
    for (const hash of ["#z=abc", "#z=1e999", "#z=%3Cimg%20src%3Dx%3E", "#z=-4", "#z=99999999999999999999"]) {
      await page.goto(`${URL}${hash}`);
      await page.reload();
      await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
      await expect(page.locator("#info-title")).toHaveText("Earth");
    }
    await expect(page.locator("img")).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("disables auto-zoom and jumps instantly", async ({ page }) => {
      await open(page);
      await expect(page.locator("body")).toHaveAttribute("data-motion", "reduced");
      await expect(page.locator("#play")).toBeDisabled();
      await expect(page.locator("#motion-note")).toBeVisible();
      await page.locator("#sky").focus();
      await page.keyboard.press("p");
      await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "false");

      // Record every value the readout shows during the jump.
      await page.evaluate(() => {
        window.__readouts = [];
        const el = document.getElementById("readout-primary");
        new MutationObserver(() => window.__readouts.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
      });
      await page.getByLabel("Jump to a milestone").selectOption("milkyway");
      await expect(primary(page)).toHaveText("224,000 light-years");
      await page.waitForTimeout(400);
      // No animation: the readout went straight to the final value.
      const seen = await page.evaluate(() => [...new Set(window.__readouts)]);
      expect(seen.filter((text) => text !== "35,900 km")).toEqual(["224,000 light-years"]);
      await page.keyboard.press("-");
      expect(await page.evaluate(() => document.getElementById("readout-metres").textContent)).toBe("2.67 × 10²¹ m");
    });
  });

  test.describe("phone", () => {
    test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
    test("fits without horizontal scrolling and details can be expanded", async ({ page }) => {
      await open(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const toggle = page.getByRole("button", { name: "Show details" });
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await toggle.click();
      await expect(page.getByRole("button", { name: "Hide details" })).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator("#info-detail")).toBeVisible();
      for (const id of ["zoom-in", "zoom-out", "play", "prev", "next", "jump"]) {
        const box = await page.locator(`#${id}`).boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(360);
      }
    });
  });
});
