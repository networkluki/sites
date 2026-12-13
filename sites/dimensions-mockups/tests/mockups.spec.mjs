// Unit tests for the contrast maths, review data and figures (Node, no browser), and
// end-to-end tests for the review page: screens, annotations, themes, compare mode,
// keyboard use, the live token table, the checker, stored view and phone widths.
import { expect, test } from "@playwright/test";
import { THRESHOLDS, contrastRatio, formatRatio, parseColor, relativeLuminance, toHex, verdict, wcagLevels } from "../contrast.js";
import { DEFAULT_VIEW, DEVICES, SCREENS, SCREEN_IDS, THEMES, TOKENS, VIEW_KEY, nextTabIndex, parseView, screenById, serializeView } from "../screens.js";
import { figureSegments } from "../figures.js";

const URL = "/sites/dimensions-mockups/";

// --- unit: contrast --------------------------------------------------------------------

test.describe("contrast ratio (WCAG 2)", () => {
  test("black on white is 21:1 and identical colours are 1:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBe(21);
    expect(contrastRatio("#ffffff", "#000000")).toBe(21); // order does not matter
    expect(contrastRatio("#fff", "#000")).toBe(21);
    expect(contrastRatio("#4f46e5", "#4f46e5")).toBe(1);
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBe(21);
    expect(formatRatio(21)).toBe("21.00:1");
  });

  test("known pairs: greys around the 4.5:1 line, pure blue and pure red on white", () => {
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
    expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
    expect(wcagLevels(contrastRatio("#777777", "#fff")).aaNormal).toBe(false);
    expect(wcagLevels(contrastRatio("#767676", "#fff")).aaNormal).toBe(true);
    expect(contrastRatio("#0000ff", "#ffffff")).toBeCloseTo(8.59, 2);
    expect(contrastRatio("#ff0000", "#ffffff")).toBeCloseTo(4.0, 2);
  });

  test("relative luminance uses the sRGB curve and the 0.2126/0.7152/0.0722 weights", () => {
    expect(relativeLuminance([255, 255, 255])).toBe(1);
    expect(relativeLuminance([0, 0, 0])).toBe(0);
    expect(relativeLuminance([0, 255, 0])).toBeCloseTo(0.7152, 10);
    expect(relativeLuminance([10, 10, 10])).toBeCloseTo(10 / 255 / 12.92, 10); // linear segment
    expect(relativeLuminance([128, 128, 128])).toBeCloseTo(((128 / 255 + 0.055) / 1.055) ** 2.4, 10);
  });

  test("parses hex and rgb() but rejects names, transparency and junk", () => {
    expect(parseColor("#FFF")).toEqual([255, 255, 255]);
    expect(parseColor(" #4f46e5 ")).toEqual([79, 70, 229]);
    expect(parseColor("rgb(20, 23, 43)")).toEqual([20, 23, 43]);
    expect(parseColor("rgb(20 23 43)")).toEqual([20, 23, 43]);
    expect(parseColor("rgba(1, 2, 3, 1)")).toEqual([1, 2, 3]);
    for (const bad of ["red", "#12", "#1234567", "#ggg", "rgb(256, 0, 0)", "rgba(0, 0, 0, 0.5)", "rgb(1,2)", "<img src=x>", "", null, 42, `#${"f".repeat(80)}`]) {
      expect(parseColor(bad), String(bad)).toBeNull();
    }
    expect(contrastRatio("nope", "#fff")).toBeNull();
    expect(toHex([79, 70, 229])).toBe("#4f46e5");
  });

  test("thresholds are not rounded and the display rounds down", () => {
    expect(wcagLevels(4.499).aaNormal).toBe(false);
    expect(wcagLevels(4.5).aaNormal).toBe(true);
    expect(wcagLevels(2.99).nonText).toBe(false);
    expect(wcagLevels(Number.NaN).aaLarge).toBe(false);
    expect(formatRatio(4.4999)).toBe("4.49:1");
    expect(formatRatio(null)).toBe("–");
    expect(THRESHOLDS).toEqual({ aaNormal: 4.5, aaLarge: 3, aaaNormal: 7, aaaLarge: 4.5, nonText: 3 });
    expect(verdict(8, "text")).toMatchObject({ pass: true, label: "AAA" });
    expect(verdict(5, "text")).toMatchObject({ pass: true, label: "AA" });
    expect(verdict(4, "text")).toMatchObject({ pass: false });
    expect(verdict(3.2, "ui")).toMatchObject({ pass: true });
    expect(verdict(2.5, "ui")).toMatchObject({ pass: false });
    expect(verdict(1.2, "decorative")).toMatchObject({ pass: true, label: "Decorative" });
  });
});

// --- unit: review data -------------------------------------------------------------------

test.describe("review data", () => {
  test("5 to 7 screens, each with phone and desktop notes placed on the screen", () => {
    expect(SCREENS.length).toBeGreaterThanOrEqual(5);
    expect(SCREENS.length).toBeLessThanOrEqual(7);
    expect(new Set(SCREEN_IDS).size).toBe(SCREENS.length);
    for (const s of SCREENS) {
      for (const device of ["phone", "desktop"]) {
        expect(s.notes[device].length, `${s.id} ${device}`).toBeGreaterThanOrEqual(3);
        for (const n of s.notes[device]) {
          expect(n.x).toBeGreaterThanOrEqual(0);
          expect(n.x).toBeLessThanOrEqual(100);
          expect(n.y).toBeGreaterThanOrEqual(0);
          expect(n.y).toBeLessThanOrEqual(100);
          expect(n.title.length).toBeGreaterThan(3);
          expect(n.text.length).toBeGreaterThan(10);
        }
      }
    }
    expect(screenById("viewer").live).toBe("../dimensions/#d=4");
    expect(screenById("nope")).toBeNull();
    for (const t of TOKENS) expect(["text", "ui", "decorative"]).toContain(t.use);
  });

  test("stored view is validated field by field", () => {
    expect(parseView(null)).toEqual({ view: DEFAULT_VIEW, error: null });
    expect(parseView("{oops").error).toBe("not valid JSON");
    expect(parseView("[]").view).toEqual(DEFAULT_VIEW);
    expect(parseView("x".repeat(600)).error).toBe("too long");
    const mixed = parseView(JSON.stringify({ screen: "learn", device: "tablet", theme: "dark", annotations: "yes" }));
    expect(mixed.view).toEqual({ screen: "learn", device: DEFAULT_VIEW.device, theme: "dark", annotations: DEFAULT_VIEW.annotations });
    expect(mixed.error).not.toBeNull();
    expect(parseView('{"screen":"nope","theme":"<b>"}').view).toEqual(DEFAULT_VIEW);
    const good = { screen: "settings", device: "compare", theme: "dark", annotations: false };
    expect(parseView(JSON.stringify(good))).toEqual({ view: good, error: null });
    expect(JSON.parse(serializeView({ ...good, extra: "<script>" }))).toEqual(good);
    expect(DEVICES).toEqual(["phone", "desktop", "compare"]);
    expect(THEMES).toEqual(["light", "dark"]);
  });

  test("tab keys move with wrap-around, Home and End", () => {
    expect(nextTabIndex(0, "ArrowRight", 6)).toBe(1);
    expect(nextTabIndex(5, "ArrowRight", 6)).toBe(0);
    expect(nextTabIndex(0, "ArrowLeft", 6)).toBe(5);
    expect(nextTabIndex(3, "Home", 6)).toBe(0);
    expect(nextTabIndex(3, "End", 6)).toBe(5);
    expect(nextTabIndex(3, "a", 6)).toBe(3);
  });

  test("figures draw every edge of the n-cube inside the unit box", () => {
    for (let n = 0; n <= 5; n += 1) {
      const { lines, points } = figureSegments(n);
      expect(points).toHaveLength(2 ** n);
      expect(lines).toHaveLength(n === 0 ? 0 : n * 2 ** (n - 1));
      for (const p of points) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(0.87);
        expect(Math.abs(p.y)).toBeLessThanOrEqual(0.87);
      }
    }
    expect(figureSegments(9)).toEqual({ lines: [], points: [] });
  });
});

// --- end-to-end -----------------------------------------------------------------------

function watchErrors(page) {
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") errors.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

async function open(page) {
  await page.goto(URL);
  await expect(page.locator("#stage")).toHaveAttribute("data-ready", "true");
}

const phoneFrame = (page) => page.locator("#phone-figure");
const desktopFrame = (page) => page.locator("#desktop-figure");

test.describe("review page", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      // Start every test from the defaults, but keep what the test stores during reloads.
      if (!sessionStorage.getItem("cleared")) {
        localStorage.clear();
        sessionStorage.setItem("cleared", "1");
      }
    });
  });

  test("opens on the viewer screen in the phone frame with numbered notes", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await expect(page.getByRole("tab")).toHaveCount(6);
    await expect(page.getByRole("tab", { name: "Viewer" })).toHaveAttribute("aria-selected", "true");
    await expect(phoneFrame(page)).toBeVisible();
    await expect(desktopFrame(page)).toBeHidden();
    await expect(phoneFrame(page)).toHaveAttribute("aria-label", "Phone mockup of the Viewer screen");
    await expect(page.locator('.screen[data-device="phone"] .m-app--viewer')).toBeVisible();
    await expect(page.locator('.screen[data-device="phone"] .pin')).toHaveCount(4);
    await expect(page.locator('.note-list[data-device="phone"] li')).toHaveCount(4);
    await expect(page.locator('.note-list[data-device="phone"] li strong').first()).toHaveText("Canvas first");
    // The mockups are real HTML: an SVG tesseract with 32 edges, not an image.
    await expect(page.locator('.screen[data-device="phone"] .fig-large svg line')).toHaveCount(32);
    await expect(page.locator(".screen img")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("switches screens by clicking tabs", async ({ page }) => {
    await open(page);
    const expected = { onboarding: "Onboarding", picker: "Dimension picker", learn: "Learn card", settings: "Settings", achievements: "Achievements" };
    for (const [id, label] of Object.entries(expected)) {
      await page.getByRole("tab", { name: label }).click();
      await expect(page.getByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("#stage")).toHaveAttribute("aria-labelledby", `tab-${id}`);
      await expect(page.locator("#screen-title")).toHaveText(label);
      await expect(page.locator(`.screen[data-device="phone"] .m-app--${id}`)).toBeVisible();
      const notes = screenById(id).notes.phone;
      await expect(page.locator('.screen[data-device="phone"] .pin')).toHaveCount(notes.length);
      await expect(page.locator('.note-list[data-device="phone"] li strong')).toHaveText(notes.map((n) => n.title));
    }
    await expect(page.getByRole("tab", { name: "Viewer" })).toHaveAttribute("aria-selected", "false");
    await expect(page.locator(".m-nav-item.is-active")).toHaveText(["Badges", "Badges"]);
  });

  test("annotations can be turned off and on, by mouse and keyboard", async ({ page }) => {
    await open(page);
    const toggle = page.getByRole("button", { name: "Annotations" });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#stage")).toHaveAttribute("data-annotations", "off");
    await expect(page.locator('.screen[data-device="phone"] .pin').first()).toBeHidden();
    await expect(page.locator('.note-list[data-device="phone"]')).toBeHidden();
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('.screen[data-device="phone"] .pin').first()).toBeVisible();
    // Hovering a note highlights its pin.
    await page.locator('.note-list[data-device="phone"] li').nth(1).hover();
    await expect(page.locator('.screen[data-device="phone"] .pin[data-note="2"]')).toHaveClass(/is-active/);
  });

  test("light and dark variants change the mockup tokens", async ({ page }) => {
    await open(page);
    const bg = () => page.locator('.screen[data-device="phone"] .m-app').evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.getByRole("radio", { name: "Light", exact: true }).check();
    await expect(page.locator('.screen[data-device="phone"]')).toHaveClass(/theme-light/);
    expect(await bg()).toBe("rgb(246, 247, 251)");
    await page.getByRole("radio", { name: "Dark", exact: true }).check();
    await expect(page.locator("#stage")).toHaveAttribute("data-mock-theme", "dark");
    await expect(page.locator('.screen[data-device="phone"]')).toHaveClass(/theme-dark/);
    await expect(page.locator('.screen[data-device="desktop"]')).toHaveClass(/theme-dark/);
    expect(await bg()).toBe("rgb(12, 14, 25)");
    // The design-system scales follow the mockup theme too.
    await expect(page.locator("#type-scale")).toHaveClass(/theme-dark/);
  });

  test("compare mode shows phone and desktop side by side", async ({ page }) => {
    await open(page);
    await page.getByRole("radio", { name: "Compare", exact: true }).check();
    await expect(page.locator('input[name="device"][value="compare"]')).toBeChecked();
    await expect(phoneFrame(page)).toBeVisible();
    await expect(desktopFrame(page)).toBeVisible();
    const phone = await phoneFrame(page).boundingBox();
    const desk = await desktopFrame(page).boundingBox();
    expect(phone.x + phone.width).toBeLessThanOrEqual(desk.x);
    expect(Math.abs(phone.y - desk.y)).toBeLessThan(40);
    await expect(page.locator('.note-list[data-device="desktop"] li')).toHaveCount(screenById("viewer").notes.desktop.length);
    await expect(page.locator('.screen[data-device="desktop"] .m-nav')).toBeVisible(); // sidebar on desktop
    await page.getByRole("radio", { name: "Desktop", exact: true }).check();
    await expect(phoneFrame(page)).toBeHidden();
    await expect(desktopFrame(page)).toBeVisible();
  });

  test("keyboard: arrow keys move between tabs and focus never enters the mockups", async ({ page }) => {
    await open(page);
    await page.getByRole("tab", { name: "Viewer" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Learn card" })).toBeFocused();
    await expect(page.getByRole("tab", { name: "Learn card" })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Achievements" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Onboarding" })).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "Onboarding" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#screen-title")).toHaveText("Onboarding");

    // Only one tab is in the tab order; Tab moves on to the device switch.
    await page.keyboard.press("Tab");
    await expect(page.locator('input[name="device"][value="phone"]')).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('input[name="device"][value="desktop"]')).toBeChecked();
    await expect(desktopFrame(page)).toBeVisible();

    // Walk the whole tab order in compare mode (both frames shown): mockup content and
    // state samples are inert, so focus never lands inside them.
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('input[name="device"][value="compare"]')).toBeChecked();
    await expect(page.locator(".screen-content button").first()).toBeAttached();
    await page.locator(".back").focus();
    const inside = [];
    for (let i = 0; i < 50; i += 1) {
      await page.keyboard.press("Tab");
      inside.push(await page.evaluate(() => Boolean(document.activeElement?.closest(".screen-content, .spec-cell"))));
    }
    expect(inside.every((x) => !x)).toBe(true);
  });

  test("links to the live explainer", async ({ page }) => {
    await open(page);
    const link = page.locator("#live-link");
    await expect(link).toHaveAttribute("href", "../dimensions/");
    await link.click();
    await expect(page).toHaveURL(/\/sites\/dimensions\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jump between dimensions");

    await open(page);
    const live = page.getByRole("link", { name: "Open this screen's live version" });
    await expect(live).toHaveAttribute("href", "../dimensions/#d=4");
    await live.click();
    await expect(page.locator("#viewer")).toHaveAttribute("data-dim", "4");
    await open(page);
    await page.getByRole("tab", { name: "Settings" }).click();
    await expect(page.locator("#screen-live")).toBeHidden();
  });

  test("remembers the review view and survives corrupt storage", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await page.getByRole("tab", { name: "Learn card" }).click();
    await page.getByRole("radio", { name: "Compare", exact: true }).check();
    await page.getByRole("radio", { name: "Dark", exact: true }).check();
    await page.getByRole("button", { name: "Annotations" }).click();
    await page.reload();
    await expect(page.getByRole("tab", { name: "Learn card" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#stage")).toHaveAttribute("data-device", "compare");
    await expect(page.locator("#stage")).toHaveAttribute("data-mock-theme", "dark");
    await expect(page.getByRole("button", { name: "Annotations" })).toHaveAttribute("aria-pressed", "false");
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), VIEW_KEY))).toEqual({ screen: "learn", device: "compare", theme: "dark", annotations: false });

    await page.evaluate((k) => localStorage.setItem(k, '{"screen":"<img src=x onerror=alert(1)>","device":'), VIEW_KEY);
    await page.reload();
    await expect(page.getByRole("tab", { name: "Viewer" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#stage")).toHaveAttribute("data-device", "phone");
    await expect(page.locator('.screen[data-device="phone"] .m-app--viewer')).toBeVisible();
    await expect(page.locator("img")).toHaveCount(0);

    await page.evaluate((k) => localStorage.setItem(k, '{"screen":"settings","device":"watch","theme":"neon"}'), VIEW_KEY);
    await page.reload();
    await expect(page.getByRole("tab", { name: "Settings" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#stage")).toHaveAttribute("data-device", "phone");
    expect(errors).toEqual([]);
  });
});

test.describe("design system", () => {
  test("the token table computes every contrast ratio from the CSS", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const rows = page.locator("#token-table tbody tr");
    await expect(rows).toHaveCount(TOKENS.length);
    const text = rows.filter({ has: page.locator("code", { hasText: "--c-text" }) }).first();
    await expect(text.locator('td[data-theme="light"] .ratio')).toHaveText("16.52:1");
    await expect(text.locator('td[data-theme="light"] .badge-pass')).toHaveText("AAA");
    await expect(page.locator("#token-summary")).toHaveText("All 26 checked pairs meet their threshold in both themes.");
    await expect(page.locator("#type-scale li").first().locator(".type-meta")).toHaveText("--fs-3xl · 39 px · 2.438 rem");
    await expect(page.locator("#space-scale li").last().locator(".space-meta")).toHaveText("--sp-7 · 48 px");
    await expect(page.locator("#components-light .spec")).toHaveCount(4);
    await expect(page.locator("#components-dark .spec")).toHaveCount(4);
    expect(errors).toEqual([]);
  });

  test("a weaker token in the stylesheet shows up as a failing pair", async ({ page }) => {
    await page.route("**/sites/dimensions-mockups/style.css", async (route) => {
      const response = await route.fetch();
      const css = (await response.text()).replace("--c-muted: #555b73;", "--c-muted: #a0a4b0;");
      await route.fulfill({ response, body: css });
    });
    await open(page);
    const muted = page.locator("#token-table tbody tr").filter({ has: page.locator("code", { hasText: "--c-muted" }) }).first();
    await expect(muted.locator('td[data-theme="light"] .badge-fail')).toHaveText("Fails 4.5:1");
    await expect(page.locator("#token-summary")).toHaveText("1 of 26 checked pairs fail their threshold.");
  });

  test("the contrast checker handles valid, failing and invalid input", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await expect(page.locator("#checker-ratio")).toHaveText("17.68:1");
    await page.getByLabel("Text colour", { exact: true }).fill("#000");
    await page.getByLabel("Background colour", { exact: true }).fill("#ffffff");
    await expect(page.locator("#checker-ratio")).toHaveText("21.00:1");
    await expect(page.locator("#checker-levels li.pass")).toHaveCount(5);
    await expect(page.locator("#fg-picker")).toHaveValue("#000000");

    await page.getByLabel("Text colour", { exact: true }).fill("#777777");
    await expect(page.locator("#checker-ratio")).toHaveText("4.47:1");
    await expect(page.locator('#checker-levels li[data-level="aaNormal"]')).toHaveText("Fail: AA text (4.5:1)");
    await expect(page.locator('#checker-levels li[data-level="aaLarge"]')).toHaveText("Pass: AA large text (3:1)");

    await page.getByLabel("Text colour", { exact: true }).fill("#12");
    await expect(page.locator("#checker-error")).toBeVisible();
    await expect(page.locator("#checker-error")).toHaveText("The text colour is not valid. Use #rgb, #rrggbb or rgb(r, g, b).");
    await expect(page.getByLabel("Text colour", { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#checker-ratio")).toHaveText("–");

    await page.getByLabel("Text colour", { exact: true }).fill('<img src=x onerror="window.__xss=1">');
    await expect(page.locator("#checker-error")).toBeVisible();
    await expect(page.locator("img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();

    await page.getByLabel("Text colour", { exact: true }).fill("rgb(255, 255, 255)");
    await page.getByLabel("Background colour", { exact: true }).fill("#4f46e5");
    await expect(page.locator("#checker-error")).toBeHidden();
    await expect(page.locator("#checker-ratio")).toHaveText("6.28:1");
    await page.getByRole("button", { name: "Swap" }).click();
    await expect(page.getByLabel("Text colour", { exact: true })).toHaveValue("#4f46e5");
    await expect(page.locator("#checker-ratio")).toHaveText("6.28:1");

    await page.locator("#bg-picker").fill("#ffffff");
    await expect(page.getByLabel("Background colour", { exact: true })).toHaveValue("#ffffff");
    expect(errors).toEqual([]);
  });
});

for (const [width, height] of [
  [360, 740],
  [320, 640],
]) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height } });

    test("no horizontal scrolling in any device mode", async ({ page }) => {
      const errors = watchErrors(page);
      await open(page);
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      for (const device of ["Phone", "Desktop", "Compare"]) {
        await page.getByRole("radio", { name: device, exact: true }).check();
        expect(await overflow(), device).toBeLessThanOrEqual(0);
        for (const frame of [phoneFrame(page), desktopFrame(page)]) {
          if (!(await frame.isVisible())) continue;
          const box = await frame.boundingBox();
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
        }
      }
      for (const tab of await page.getByRole("tab").all()) {
        const box = await tab.boundingBox();
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      await page.getByRole("tab", { name: "Achievements" }).click();
      await page.locator("#components-dark").scrollIntoViewIfNeeded();
      expect(await overflow()).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  });
}
