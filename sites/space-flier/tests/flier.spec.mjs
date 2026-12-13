import { expect, test } from "@playwright/test";
import { BIG_DIPPER, projectDipper, seeded } from "../art.js";
import { FIELDS, defaults, normalizeText, parsePrefs, parseStoredFields, serializeFields, serializePrefs, validateField } from "../fields.js";

const URL = "/sites/space-flier/";
const KEY_FIELDS = "sites.space-flier.fields.v1";
const KEY_PREFS = "sites.space-flier.prefs.v1";
// A4 at 96 dpi with 10 mm margins, and US Letter with 0.5 in margins, in CSS pixels.
const MM = 96 / 25.4;
const A4_PRINTABLE = { width: 190 * MM, height: 277 * MM };
const LETTER_PRINTABLE = { width: 7.5 * 96, height: 10 * 96 };

// --- unit tests (no browser) ---------------------------------------------------------

test.describe("field validation", () => {
  test("accepts and normalises good values", () => {
    expect(validateField("title", "  Moon   party  ")).toEqual({ ok: true, value: "Moon party" });
    expect(validateField("date", "Friday 3 April · 20:00")).toEqual({ ok: true, value: "Friday 3 April · 20:00" });
    expect(validateField("place", "Café Étoile, Rue des Étoiles")).toEqual({ ok: true, value: "Café Étoile, Rue des Étoiles" });
    expect(validateField("title", "x".repeat(60)).ok).toBe(true);
    // Length counts characters, not UTF-16 units.
    expect(validateField("title", "🔭".repeat(60)).ok).toBe(true);
    expect(normalizeText(" a \t b ")).toBe("a b");
  });

  test("rejects empty, too long, control and bidi-override characters", () => {
    expect(validateField("title", "   ")).toEqual({ ok: false, error: "Title is required." });
    expect(validateField("title", "x".repeat(61)).error).toMatch(/at most 60 characters \(now 61\)/);
    expect(validateField("place", "y".repeat(81)).error).toMatch(/at most 80/);
    expect(validateField("date", "line\nbreak").ok).toBe(false);
    expect(validateField("date", "tab\u0007bell").ok).toBe(false);
    expect(validateField("place", "evil‮oof").ok).toBe(false);
    expect(validateField("title", 42).ok).toBe(false);
    expect(validateField("__proto__", "x").ok).toBe(false);
    expect(validateField("colour", "x").ok).toBe(false);
  });

  test("defaults are valid and clearly fictional", () => {
    for (const [name, value] of Object.entries(defaults())) {
      expect(validateField(name, value)).toEqual({ ok: true, value });
    }
    expect(FIELDS.place.fallback).toMatch(/fictional/i);
  });

  test("parses stored data defensively", () => {
    expect(parseStoredFields(null)).toEqual({ fields: defaults(), invalid: [], error: null });
    expect(parseStoredFields("{broken").error).toBe("not valid JSON");
    expect(parseStoredFields("[1,2]").error).toBe("not an object");
    expect(parseStoredFields('{"version":2,"title":"x"}').error).toMatch(/version/);
    const mixed = parseStoredFields(JSON.stringify({ version: 1, title: "Good title", date: "", place: "z".repeat(500) }));
    expect(mixed.fields).toEqual({ ...defaults(), title: "Good title" });
    expect(mixed.invalid).toEqual(["date", "place"]);
    const fields = { title: "A", date: "B", place: "C" };
    expect(parseStoredFields(serializeFields(fields))).toEqual({ fields, invalid: [], error: null });
  });

  test("preferences fall back to safe values", () => {
    expect(parsePrefs(null)).toEqual({ inkSaver: false, paper: "a4" });
    expect(parsePrefs("nope")).toEqual({ inkSaver: false, paper: "a4" });
    expect(parsePrefs('{"inkSaver":"yes","paper":"tabloid"}')).toEqual({ inkSaver: false, paper: "a4" });
    expect(parsePrefs(serializePrefs({ inkSaver: true, paper: "letter" }))).toEqual({ inkSaver: true, paper: "letter" });
  });
});

test.describe("artwork", () => {
  test("the Big Dipper is projected with north up and east to the left", () => {
    const stars = Object.fromEntries(projectDipper({ x: 0, y: 0, width: 300, height: 150 }).map((s) => [s.name, s]));
    expect(Object.keys(stars)).toHaveLength(BIG_DIPPER.length);
    // The handle (Alkaid) is east of the bowl, so it appears on the left.
    expect(stars.Alkaid.x).toBeLessThan(stars.Mizar.x);
    expect(stars.Mizar.x).toBeLessThan(stars.Megrez.x);
    expect(stars.Megrez.x).toBeLessThan(stars.Dubhe.x);
    // Dubhe is the northernmost star, so it is highest (smallest y).
    expect(Math.min(...Object.values(stars).map((s) => s.y))).toBe(stars.Dubhe.y);
    expect(seeded(1)()).toBe(seeded(1)());
  });
});

// --- end-to-end -----------------------------------------------------------------------

function collectProblems(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function openEditor(page) {
  await page.getByRole("button", { name: "Edit text" }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toBeVisible();
}

async function measurePrint(page) {
  return page.evaluate(() => {
    const flier = document.getElementById("flier");
    const box = flier.getBoundingClientRect();
    const children = [...flier.querySelectorAll(".flier-headline, .flier-body > section, .flier-footer")].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.className, top: r.top - box.top, bottom: r.bottom - box.top };
    });
    return { width: box.width, height: box.height, scrollHeight: flier.scrollHeight, clientHeight: flier.clientHeight, children };
  });
}

function pdfInfo(buffer) {
  const text = buffer.toString("latin1");
  const pages = (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
  const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(text);
  return { pages, width: Number(box[1]), height: Number(box[2]) };
}

test.describe("page", () => {
  test("loads with the example text and no console problems", async ({ page }) => {
    const problems = collectProblems(page);
    await page.goto(URL);
    await expect(page.locator("#flier-title")).toHaveText(FIELDS.title.fallback);
    await expect(page.locator("#flier-date")).toHaveText(FIELDS.date.fallback);
    await expect(page.locator("#flier-place")).toHaveText(FIELDS.place.fallback);
    await expect(page.locator("#art circle").first()).toBeAttached();
    expect(await page.locator("#art .art-dipper circle").count()).toBe(7);
    await expect(page.locator("#flier")).toContainText("fictional");
    expect(problems).toEqual([]);
  });

  test("editable fields update the flier live and persist", async ({ page }) => {
    await page.goto(URL);
    await openEditor(page);
    await page.getByRole("textbox", { name: "Title" }).fill("Comet Watch at Hilltop");
    await expect(page.locator("#flier-title")).toHaveText("Comet Watch at Hilltop");
    await page.getByRole("textbox", { name: "Date" }).fill("Friday 9 October");
    await page.getByRole("textbox", { name: "Place" }).fill("The old observatory lawn");
    await expect(page.locator("#flier-date")).toHaveText("Friday 9 October");
    await expect(page.locator("#flier-place")).toHaveText("The old observatory lawn");
    await expect(page.locator("#save-status")).toHaveText("Saved in this browser.");
    await expect(page).toHaveTitle("Comet Watch at Hilltop · Space flier");

    const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), KEY_FIELDS));
    expect(stored).toEqual({ version: 1, title: "Comet Watch at Hilltop", date: "Friday 9 October", place: "The old observatory lawn" });

    await page.reload();
    await expect(page.locator("#flier-title")).toHaveText("Comet Watch at Hilltop");
    await expect(page.locator("#flier-place")).toHaveText("The old observatory lawn");
    await openEditor(page);
    await expect(page.getByRole("textbox", { name: "Date" })).toHaveValue("Friday 9 October");

    await page.getByRole("button", { name: "Reset to the example text" }).click();
    await expect(page.locator("#flier-title")).toHaveText(FIELDS.title.fallback);
    await page.reload();
    await expect(page.locator("#flier-title")).toHaveText(FIELDS.title.fallback);
  });

  test("user text renders as text, not HTML", async ({ page }) => {
    await page.goto(URL);
    await openEditor(page);
    const payload = '<img src=x onerror="window.__xss=1">';
    await page.getByRole("textbox", { name: "Title" }).fill(payload);
    await expect(page.locator("#flier-title")).toHaveText(payload);
    await expect(page.locator("#flier img")).toHaveCount(0);
    await page.reload();
    await expect(page.locator("#flier-title")).toHaveText(payload);
    await expect(page.locator("#flier img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("invalid input shows an error and is not saved", async ({ page }) => {
    await page.goto(URL);
    await openEditor(page);
    const title = page.getByRole("textbox", { name: "Title" });
    await title.fill("Valid name");
    await expect(page.locator("#flier-title")).toHaveText("Valid name");

    await title.fill("   ");
    await expect(title).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#title-error")).toHaveText("Title is required. The flier keeps the last valid text.");
    await expect(page.locator("#flier-title")).toHaveText("Valid name");

    await title.fill("x".repeat(61));
    await expect(page.locator("#title-error")).toContainText("at most 60 characters");
    await expect(page.locator("#flier-title")).toHaveText("Valid name");

    await page.getByRole("textbox", { name: "Place" }).fill("Evil‮place");
    await expect(page.locator("#place-error")).toContainText("cannot be printed");

    await title.fill("Valid again");
    await expect(title).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#title-error")).toBeHidden();
    await page.reload();
    await expect(page.locator("#flier-title")).toHaveText("Valid again");
    await expect(page.locator("#flier-place")).toHaveText(FIELDS.place.fallback);
  });

  test("corrupt stored text is backed up, and the page still works", async ({ page }) => {
    await page.addInitScript((key) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, "{not json");
        sessionStorage.setItem("seeded", "1");
      }
    }, KEY_FIELDS);
    const problems = collectProblems(page);
    await page.goto(URL);
    await expect(page.locator("#notice-text")).toContainText("could not be used (not valid JSON)");
    await expect(page.locator("#flier-title")).toHaveText(FIELDS.title.fallback);
    const backups = await page.evaluate((key) => {
      const out = {};
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k.startsWith(`${key}.backup-`)) out[k] = localStorage.getItem(k);
      }
      return out;
    }, KEY_FIELDS);
    expect(Object.values(backups)).toEqual(["{not json"]);
    await page.reload();
    await expect(page.locator("#notice")).toBeHidden();
    expect(problems).toEqual([]);
  });

  test("partly invalid stored text keeps the valid fields", async ({ page }) => {
    await page.addInitScript((key) => {
      localStorage.setItem(key, JSON.stringify({ version: 1, title: "Kept title", date: "bad\u0000date", place: "" }));
    }, KEY_FIELDS);
    await page.goto(URL);
    await expect(page.locator("#flier-title")).toHaveText("Kept title");
    await expect(page.locator("#flier-date")).toHaveText(FIELDS.date.fallback);
    await expect(page.locator("#notice-text")).toContainText("invalid date, place");
  });

  test("a full or blocked storage does not stop live editing", async ({ page }) => {
    await page.goto(URL);
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
    });
    await openEditor(page);
    await page.getByRole("textbox", { name: "Title" }).fill("Still works");
    await expect(page.locator("#flier-title")).toHaveText("Still works");
    await expect(page.locator("#save-status")).toContainText("Could not save");
  });

  test("the print-friendly toggle switches to a light flier and persists", async ({ page }) => {
    await page.goto(URL);
    const flier = page.locator("#flier");
    const button = page.getByRole("button", { name: "Print-friendly (light)" });
    await expect(button).toHaveAttribute("aria-pressed", "false");
    expect(await flier.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(10, 15, 44)");
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(flier).toHaveClass(/ink-saver/);
    expect(await flier.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");
    // The sky in the artwork turns white too, so no ink is wasted.
    expect(await page.locator("#art .sky-0").evaluate((el) => getComputedStyle(el).stopColor)).toBe("rgb(255, 255, 255)");
    await page.reload();
    await expect(flier).toHaveClass(/ink-saver/);
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await button.click();
    await expect(flier).not.toHaveClass(/ink-saver/);
    expect(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), KEY_PREFS)).inkSaver).toBe(false);
  });

  test("the print button opens the print dialog", async ({ page }) => {
    await page.addInitScript(() => {
      window.__prints = 0;
      window.print = () => {
        window.__prints += 1;
      };
    });
    await page.goto(URL);
    await page.getByRole("button", { name: "Print / Save as PDF" }).click();
    expect(await page.evaluate(() => window.__prints)).toBe(1);
  });

  for (const ink of [false, true]) {
    test(`print media hides the controls and fits one A4 page${ink ? " (print-friendly)" : ""}`, async ({ page }) => {
      await page.setViewportSize({ width: 794, height: 1123 });
      await page.goto(URL);
      if (ink) await page.getByRole("button", { name: "Print-friendly (light)" }).click();
      await openEditor(page);
      // A long title that wraps must still fit.
      await page.getByRole("textbox", { name: "Title" }).fill("A very long title for our big night of stars and planets!");
      await page.emulateMedia({ media: "print" });
      for (const selector of [".toolbar", "#editor", ".site-header", ".back", ".page-intro", ".sources", "#print"]) {
        await expect(page.locator(selector)).toBeHidden();
      }
      await expect(page.locator("#flier")).toBeVisible();
      const m = await measurePrint(page);
      expect(m.width).toBeLessThanOrEqual(A4_PRINTABLE.width + 0.5);
      expect(m.height).toBeLessThanOrEqual(A4_PRINTABLE.height);
      expect(m.height).toBeGreaterThan(A4_PRINTABLE.height * 0.95);
      expect(m.scrollHeight).toBeLessThanOrEqual(m.clientHeight);
      for (const child of m.children) {
        expect(child.top, child.name).toBeGreaterThanOrEqual(0);
        expect(child.bottom, child.name).toBeLessThanOrEqual(m.height + 0.5);
      }
      // The headline must not run into the text below the artwork.
      const art = await page.locator(".flier-art").boundingBox();
      const headline = await page.locator(".flier-headline").boundingBox();
      expect(headline.y).toBeGreaterThanOrEqual(art.y);
    });
  }

  test("US Letter: print media fits the shorter page", async ({ page }) => {
    await page.setViewportSize({ width: 816, height: 1056 });
    await page.goto(URL);
    await page.getByLabel("Paper").selectOption("letter");
    await page.emulateMedia({ media: "print" });
    const m = await measurePrint(page);
    expect(m.width).toBeLessThanOrEqual(LETTER_PRINTABLE.width + 0.5);
    expect(m.height).toBeLessThanOrEqual(LETTER_PRINTABLE.height);
    expect(m.scrollHeight).toBeLessThanOrEqual(m.clientHeight);
    await page.emulateMedia({ media: "screen" });
    await page.reload();
    await expect(page.getByLabel("Paper")).toHaveValue("letter");
  });

  test("printing to PDF gives exactly one page of the chosen size", async ({ page }) => {
    await page.goto(URL);
    await openEditor(page);
    await page.getByRole("textbox", { name: "Title" }).fill("A very long title for our big night of stars and planets!");
    const a4 = pdfInfo(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
    expect(a4.pages).toBe(1);
    expect(a4.width).toBeCloseTo(595.3, 0);
    expect(a4.height).toBeCloseTo(841.9, 0);

    await page.getByLabel("Paper").selectOption("letter");
    await page.getByRole("button", { name: "Print-friendly (light)" }).click();
    const letter = pdfInfo(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
    expect(letter.pages).toBe(1);
    expect(letter.width).toBeCloseTo(612, 0);
    expect(letter.height).toBeCloseTo(792, 0);
  });

  for (const width of [360, 320]) {
    test(`on screen it fits ${width} px without horizontal scrolling`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto(URL);
      await openEditor(page);
      const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      expect(sizes[0]).toBeLessThanOrEqual(sizes[1]);
      for (const selector of ["#flier", "#editor", ".toolbar"]) {
        const box = await page.locator(selector).boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, selector).toBeLessThanOrEqual(width);
      }
      await expect(page.getByRole("button", { name: "Print / Save as PDF" })).toBeVisible();
    });
  }
});
