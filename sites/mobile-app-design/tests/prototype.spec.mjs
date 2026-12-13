import { expect, test } from "@playwright/test";
import {
  BREAKPOINTS,
  PRESETS,
  addDays,
  addPlant,
  clampWidth,
  comingUp,
  dayNumber,
  daysBetween,
  deletePlant,
  dueIn,
  dueLabel,
  dueToday,
  fitScale,
  frameSize,
  isISODate,
  layoutFor,
  parsePlants,
  parseSettings,
  parseUi,
  samplePlants,
  searchPlants,
  serializePlants,
  summary,
  updatePlant,
  validatePlantDraft,
  validateUserName,
  waterPlant,
} from "../state.js";
import {
  TEXT_PAIRS,
  TOKENS,
  UI_PAIRS,
  bestOnColor,
  contrastRatio,
  contrastReport,
  cssVars,
  normalizeHex,
  parseHex,
  rating,
  themeColors,
} from "../tokens.js";

const URL = "/sites/mobile-app-design/";
const NS = "sites.mobile-app-design";
const KEY_PLANTS = `${NS}.plants.v1`;
const KEY_UI = `${NS}.ui.v1`;
const TODAY = "2026-12-13";

const goodDraft = (extra = {}) => ({
  name: "Basil",
  species: "Ocimum basilicum",
  room: "Kitchen",
  everyDays: "2",
  light: "bright",
  lastWatered: TODAY,
  notes: "",
  ...extra,
});

// ---------------------------------------------------------------------------
// Unit tests (Node, no browser)
// ---------------------------------------------------------------------------

test.describe("layout rules", () => {
  test("width picks the navigation pattern", () => {
    expect([320, 599, 600, 959, 960, 1280].map(layoutFor)).toEqual(["mobile", "mobile", "tablet", "tablet", "web", "web"]);
    expect(layoutFor(Number.NaN)).toBe("mobile");
    expect(BREAKPOINTS).toEqual({ tablet: 600, web: 960 });
    for (const [kind, width] of Object.entries(PRESETS)) expect(layoutFor(width)).toBe(kind);
  });

  test("widths are clamped and frames sized", () => {
    expect(clampWidth("800")).toBe(800);
    expect(clampWidth(100)).toBe(320);
    expect(clampWidth(5000)).toBe(1280);
    expect(clampWidth(375.6)).toBe(376);
    expect(clampWidth("abc")).toBe(375);
    expect(clampWidth("", 768)).toBe(768);
    expect(frameSize(1200)).toEqual({ w: 1200, h: 740, kind: "web" });
    expect(frameSize(700)).toEqual({ w: 700, h: 960, kind: "tablet" });
  });

  test("frames scale down to fit but never up", () => {
    expect(fitScale(400, 800, 900, 1000)).toBe(1);
    expect(fitScale(1200, 780, 360, 900)).toBe(0.3);
    expect(fitScale(400, 800, 900, 400)).toBe(0.5);
    expect(fitScale(4000, 800, 100, 900)).toBe(0.2);
    expect(fitScale(0, 800, 100, 900)).toBe(1);
    expect(fitScale(400, 800, Number.NaN, 900)).toBe(1);
  });
});

test.describe("dates", () => {
  test("parses real calendar dates only", () => {
    expect(isISODate("2026-12-13")).toBe(true);
    expect(isISODate("2024-02-29")).toBe(true);
    for (const bad of ["2026-02-30", "2025-02-29", "2026-1-1", "2026-13-01", "13/12/2026", "", null, 20261213]) {
      expect(isISODate(bad), String(bad)).toBe(false);
    }
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-01", "2026-12-13")).toBe(12);
    expect(dayNumber("1970-01-02")).toBe(1);
    expect(() => addDays("nope", 1)).toThrow(RangeError);
  });

  test("due labels", () => {
    expect([-3, -1, 0, 1, 5].map(dueLabel)).toEqual(["Overdue by 3 days", "Overdue by 1 day", "Due today", "Due tomorrow", "In 5 days"]);
    expect(dueLabel(Number.NaN)).toBe("Unknown");
  });
});

test.describe("plant state", () => {
  test("validates drafts field by field", () => {
    const ok = validatePlantDraft(goodDraft({ name: "  Big   Basil ", notes: "a\r\nb " }), { today: TODAY });
    expect(ok).toEqual({
      ok: true,
      value: { name: "Big Basil", species: "Ocimum basilicum", room: "Kitchen", everyDays: 2, light: "bright", notes: "a\nb", lastWatered: TODAY },
    });
    const bad = validatePlantDraft(
      { name: " ", species: "x".repeat(61), room: "Garage", everyDays: "0", light: "dark", lastWatered: "2026-12-14", notes: "n".repeat(281) },
      { today: TODAY },
    );
    expect(bad.ok).toBe(false);
    expect(Object.keys(bad.errors).sort()).toEqual(["everyDays", "lastWatered", "light", "name", "notes", "room", "species"]);
    expect(bad.errors.lastWatered).toBe("The date cannot be in the future.");
    for (const days of ["61", "7.5", "abc", "-2", "", "1e1"]) {
      expect(validatePlantDraft(goodDraft({ everyDays: days }), { today: TODAY }).errors?.everyDays, days).toBeTruthy();
    }
    expect(validatePlantDraft(goodDraft({ everyDays: 60 }), { today: TODAY }).ok).toBe(true);
    expect(validatePlantDraft(goodDraft({ lastWatered: addDays(TODAY, -366) }), { today: TODAY }).errors.lastWatered).toMatch(/365/);
    expect(validatePlantDraft(goodDraft({ name: "x".repeat(41) }), { today: TODAY }).errors.name).toMatch(/40/);
    expect(validatePlantDraft(null, { today: TODAY }).ok).toBe(false);
  });

  test("add, update, water and delete without mutating the input", () => {
    const start = Object.freeze([]);
    const { plants, plant } = addPlant(start, goodDraft(), { today: TODAY, id: "plant-0001", now: 5 });
    expect(start).toEqual([]);
    expect(plant).toMatchObject({ id: "plant-0001", name: "Basil", everyDays: 2, createdAt: 5 });
    const updated = updatePlant(plants, "plant-0001", goodDraft({ name: "Thai basil", everyDays: 3, lastWatered: "2026-12-10" }), { today: TODAY });
    expect(updated[0]).toMatchObject({ id: "plant-0001", name: "Thai basil", everyDays: 3, createdAt: 5 });
    expect(plants[0].name).toBe("Basil");
    expect(() => updatePlant(plants, "missing-01", goodDraft(), { today: TODAY })).toThrow(/no longer exists/);
    expect(() => updatePlant(plants, "plant-0001", goodDraft({ name: "" }), { today: TODAY })).toThrow(/name/);
    const watered = waterPlant(updated, "plant-0001", TODAY);
    expect(watered[0].lastWatered).toBe(TODAY);
    expect(updated[0].lastWatered).toBe("2026-12-10");
    expect(() => waterPlant(updated, "plant-0001", "today")).toThrow(RangeError);
    expect(deletePlant(watered, "plant-0001")).toEqual([]);
  });

  test("sample plants produce today's tasks and the week ahead", () => {
    const plants = samplePlants(TODAY);
    expect(plants).toHaveLength(5);
    expect(summary(plants, TODAY)).toEqual({ total: 5, due: 2, overdue: 1, week: 2 });
    expect(dueToday(plants, TODAY).map((p) => p.name)).toEqual(["Gus", "Pip"]);
    expect(comingUp(plants, TODAY).map((p) => p.name)).toEqual(["Fern Gully", "Figaro"]);
    expect(dueIn(plants[0], TODAY)).toBe(-1);
    const afterWatering = waterPlant(plants, plants[0].id, TODAY);
    expect(summary(afterWatering, TODAY).due).toBe(1);
  });

  test("search by text and room", () => {
    const plants = samplePlants(TODAY);
    expect(searchPlants(plants).map((p) => p.name)).toEqual(["Fern Gully", "Figaro", "Gus", "Pip", "Spike"]);
    expect(searchPlants(plants, "FICUS").map((p) => p.name)).toEqual(["Figaro"]);
    expect(searchPlants(plants, "", "Kitchen").map((p) => p.name)).toEqual(["Pip"]);
    expect(searchPlants(plants, "steam", "Kitchen")).toEqual([]);
  });
});

test.describe("storage parsing", () => {
  test("missing, corrupt and wrong-version data", () => {
    expect(parsePlants(null, { today: TODAY })).toEqual({ plants: null, dropped: 0, error: null });
    expect(parsePlants("{oops", { today: TODAY }).error).toBe("not valid JSON");
    expect(parsePlants('{"plants":5}', { today: TODAY }).error).toBe("no plant list");
    expect(parsePlants('{"version":9,"plants":[]}', { today: TODAY }).error).toMatch(/version/);
  });

  test("keeps valid plants, drops invalid and duplicate ones", () => {
    const good = samplePlants(TODAY);
    const old = { ...good[1], id: "old-plant-1", lastWatered: addDays(TODAY, -400) };
    const raw = {
      version: 1,
      plants: [
        good[0],
        { ...good[0] },
        old,
        { ...good[2], id: "x" },
        { ...good[3], id: "future-01", lastWatered: addDays(TODAY, 1) },
        { ...good[4], id: "bad-room-1", room: "<script>" },
        { ...good[4], id: "no-time-01", createdAt: -1 },
        "junk",
        null,
      ],
    };
    const result = parsePlants(JSON.stringify(raw), { today: TODAY });
    expect(result.error).toBeNull();
    expect(result.plants.map((p) => p.id)).toEqual([good[0].id, "old-plant-1"]);
    expect(result.plants[1].lastWatered).toBe(addDays(TODAY, -400));
    expect(result.dropped).toBe(7);
    expect(parsePlants(serializePlants(good), { today: TODAY }).plants).toEqual(good);
  });

  test("settings and ui fall back per field", () => {
    expect(parseSettings(null)).toEqual({ userName: "Sam", textSize: "default", reminders: true, reminderTime: "08:30" });
    expect(parseSettings('{"userName":"  Ana  ","textSize":"huge","reminders":"yes","reminderTime":"25:00"}')).toEqual({
      userName: "Ana", textSize: "default", reminders: true, reminderTime: "08:30",
    });
    expect(parseSettings('{"userName":"' + "n".repeat(31) + '"}').userName).toBe("Sam");
    expect(parseSettings("[1,2]").textSize).toBe("default");
    expect(parseSettings("{bad").userName).toBe("Sam");
    expect(validateUserName("x".repeat(31)).ok).toBe(false);
    expect(parseUi('{"width":99999,"theme":"dark","guides":true}')).toEqual({ width: 1280, theme: "dark", guides: true });
    expect(parseUi('{"width":"wide","theme":"neon","guides":1}')).toEqual({ width: 375, theme: "light", guides: false });
  });
});

test.describe("design tokens", () => {
  test("both themes define the same tokens", () => {
    expect(Object.keys(TOKENS.color.dark).sort()).toEqual(Object.keys(TOKENS.color.light).sort());
  });

  test("every text pair meets 4.5:1 and every UI pair 3:1 in both themes", () => {
    for (const theme of ["light", "dark"]) {
      for (const r of contrastReport(TOKENS.color[theme], TEXT_PAIRS, 4.5)) expect(r.pass, `${theme} ${r.fg} on ${r.bg}: ${r.ratio}`).toBe(true);
      for (const r of contrastReport(TOKENS.color[theme], UI_PAIRS, 3)) expect(r.pass, `${theme} ${r.fg} on ${r.bg}: ${r.ratio}`).toBe(true);
    }
    expect(TOKENS.size.target).toBeGreaterThanOrEqual(44);
  });

  test("contrast maths follows the WCAG formula", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#fff", "#fff")).toBe(1);
    expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
    expect(rating(7)).toBe("AAA");
    expect(rating(4.5)).toBe("AA");
    expect(rating(4.499)).toBe("AA large");
    expect(rating(2.9)).toBe("Fail");
    expect(parseHex("#AbC")).toEqual([170, 187, 204]);
    expect(parseHex("red")).toBeNull();
    expect(parseHex("#12345")).toBeNull();
    expect(normalizeHex(" #ABCDEF ")).toBe("#abcdef");
    expect(normalizeHex("url(x)")).toBeNull();
    expect(bestOnColor("#ffff00")).toBe("#0b1a12");
    expect(bestOnColor("#202020")).toBe("#ffffff");
  });

  test("css variables cover every token and scale the type", () => {
    const vars = cssVars("dark", { textSize: "large" });
    expect(vars["--mb-color-bg"]).toBe(TOKENS.color.dark.bg);
    expect(vars["--mb-font-md"]).toBe("18px");
    expect(vars["--mb-space-4"]).toBe("16px");
    expect(vars["--mb-radius-pill"]).toBe("999px");
    expect(vars["--mb-size-target"]).toBe("44px");
    const count = Object.keys(TOKENS.color.dark).length + Object.keys(TOKENS.type).length + Object.keys(TOKENS.space).length
      + Object.keys(TOKENS.radius).length + Object.keys(TOKENS.size).length;
    expect(Object.keys(vars)).toHaveLength(count);
    expect(cssVars("light")["--mb-font-md"]).toBe("16px");
    const custom = themeColors("light", { primary: "#FFFF00" });
    expect(custom.primary).toBe("#ffff00");
    expect(custom["on-primary"]).toBe("#0b1a12");
    expect(themeColors("light", { primary: "javascript:alert(1)" }).primary).toBe(TOKENS.color.light.primary);
    expect(() => cssVars("sepia")).toThrow(RangeError);
  });
});

// ---------------------------------------------------------------------------
// Browser tests
// ---------------------------------------------------------------------------

async function guardNetwork(page, baseURL) {
  const requests = [];
  await page.route("**/*", (route) => {
    const url = route.request().url();
    requests.push(url);
    return url.startsWith(baseURL) ? route.continue() : route.abort();
  });
  return requests;
}

async function navGeometry(page) {
  return page.evaluate(() => {
    const app = document.getElementById("app").getBoundingClientRect();
    const navEl = document.getElementById("app-nav");
    const nav = navEl.getBoundingClientRect();
    return {
      relLeft: (nav.left - app.left) / app.width,
      relTop: (nav.top - app.top) / app.height,
      relWidth: nav.width / app.width,
      relHeight: nav.height / app.height,
      navWidth: navEl.offsetWidth,
      brand: getComputedStyle(document.querySelector(".app-brand")).display,
      kind: document.getElementById("device").dataset.kind,
    };
  });
}

const app = (page) => page.locator("#app");
const nav = (page) => page.getByRole("navigation", { name: "Mossbell" });
const title = (page) => page.locator("#app-title");

async function chooseDevice(page, name) {
  await page.locator(".segmented-options label", { hasText: name }).click();
}

test.describe("page", () => {
  test("loads only its own files and logs no errors", async ({ page, baseURL }) => {
    const problems = [];
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") problems.push(m.text());
    });
    page.on("pageerror", (e) => problems.push(e.message));
    const requests = await guardNetwork(page, baseURL);
    await page.goto(URL);
    await expect(title(page)).toHaveText("Today");
    for (const device of ["Tablet", "Web", "Mobile"]) await chooseDevice(page, device);
    await page.waitForLoadState("networkidle");
    for (const url of requests) expect(url.startsWith(`${baseURL}${URL}`), url).toBe(true);
    expect(problems).toEqual([]);
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
  });

  test("switching Mobile, Tablet and Web changes the navigation pattern", async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByRole("radio", { name: "Mobile" })).toBeChecked();
    let g = await navGeometry(page);
    expect(g.kind).toBe("mobile");
    expect(g.relTop).toBeGreaterThan(0.8); // bottom tab bar
    expect(g.relWidth).toBeGreaterThan(0.98);
    expect(g.brand).toBe("none");
    await expect(page.locator("#layout-status")).toHaveText("Layout: bottom tab bar, app 375 px wide.");

    await chooseDevice(page, "Tablet");
    await expect(page.getByRole("radio", { name: "Tablet" })).toBeChecked();
    g = await navGeometry(page);
    expect(g.kind).toBe("tablet");
    expect(g.relLeft).toBeCloseTo(0, 2); // rail on the left
    expect(g.navWidth).toBe(88);
    expect(g.relHeight).toBeGreaterThan(0.9);
    expect(g.brand).toBe("none");
    await expect(page.locator("#layout-status")).toHaveText("Layout: navigation rail, app 768 px wide.");

    await chooseDevice(page, "Web");
    g = await navGeometry(page);
    expect(g.kind).toBe("web");
    expect(g.relLeft).toBeCloseTo(0, 2);
    expect(g.navWidth).toBe(248); // labelled sidebar
    expect(g.brand).toBe("flex");
    await expect(page.locator("#layout-status")).toHaveText("Layout: sidebar, app 1200 px wide.");
    await expect(page.locator("#frame-width-out")).toHaveText("1200 px");

    // The layout really comes from the app's width (container queries): the
    // same breakpoints apply when the width slider crosses them.
    const setWidth = (w) => page.locator("#frame-width").evaluate((el, value) => {
      el.value = String(value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, w);
    // CSS container queries and the JavaScript layout rules must agree on both
    // sides of each breakpoint.
    for (const w of [320, 599, 600, 700, 959, 960, 1280, 599]) {
      await setWidth(w);
      const kind = layoutFor(w);
      const geo = await navGeometry(page);
      expect(geo.kind, `${w}`).toBe(kind);
      if (kind === "mobile") expect(geo.relTop, `${w}`).toBeGreaterThan(0.8);
      else expect(geo.navWidth, `${w}`).toBe(kind === "tablet" ? 88 : 248);
      await expect(page.getByRole("radio", { name: kind[0].toUpperCase() + kind.slice(1) })).toBeChecked();
    }

    // Survives a reload.
    await page.locator("#frame-width").dispatchEvent("change");
    await page.reload();
    await expect(page.locator("#frame-width-out")).toHaveText("599 px");
  });

  test("navigates between screens", async ({ page }) => {
    await page.goto(URL);
    await expect(nav(page).getByRole("button", { name: "Today" })).toHaveAttribute("aria-current", "page");
    await expect(app(page).locator(".greeting")).toHaveText("Hello, Sam");

    await nav(page).getByRole("button", { name: "Plants" }).click();
    await expect(title(page)).toHaveText("Plants");
    await expect(nav(page).getByRole("button", { name: "Plants" })).toHaveAttribute("aria-current", "page");
    await expect(nav(page).getByRole("button", { name: "Today" })).not.toHaveAttribute("aria-current", "page");
    await expect(app(page).locator(".plant-list .row-button")).toHaveCount(5);
    await expect(app(page).locator("[data-count]")).toHaveText("5 plants");

    await app(page).getByLabel("Search plants").fill("fig");
    await expect(app(page).locator(".plant-list .row-button")).toHaveCount(1);
    await expect(app(page).locator("[data-count]")).toHaveText("1 of 5 plants match");
    await app(page).getByLabel("Search plants").fill("");
    await app(page).getByLabel("Room").selectOption("Kitchen");
    await expect(app(page).locator(".plant-list .row-title")).toHaveText(["Pip"]);
    await app(page).getByLabel("Room").selectOption("all");

    await app(page).locator(".plant-list .row-button", { hasText: "Spike" }).click();
    await expect(app(page).getByRole("heading", { name: "Spike" })).toBeFocused();
    await expect(app(page).locator(".plant-list")).toBeHidden(); // mobile: one pane at a time
    await expect(app(page).locator("[data-species]")).toHaveText("Dracaena trifasciata");
    await expect(app(page).locator("[data-due]")).toHaveText("In 11 days");

    await page.getByRole("button", { name: "Back to all plants" }).click();
    await expect(app(page).locator(".plant-list")).toBeVisible();
    await expect(title(page)).toBeFocused();

    await nav(page).getByRole("button", { name: "Settings" }).click();
    await expect(title(page)).toHaveText("Settings");
    await nav(page).getByRole("button", { name: "Add plant" }).click();
    await expect(title(page)).toHaveText("Add plant");
    await nav(page).getByRole("button", { name: "Today" }).click();
    await expect(title(page)).toHaveText("Today");
  });

  test("web layout shows list and details side by side", async ({ page }) => {
    await page.goto(URL);
    await chooseDevice(page, "Web");
    await nav(page).getByRole("button", { name: "Plants" }).click();
    await expect(app(page).locator(".detail-empty")).toBeVisible();
    await app(page).locator(".plant-list .row-button", { hasText: "Gus" }).click();
    await expect(app(page).locator(".plant-list")).toBeVisible();
    await expect(app(page).getByRole("heading", { name: "Gus" })).toBeVisible();
    await expect(app(page).locator(".plant-list .row-button", { hasText: "Gus" })).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#app-back")).toBeHidden();
    const [list, detail] = await Promise.all([
      app(page).locator(".list-pane").boundingBox(),
      app(page).locator(".detail-pane").boundingBox(),
    ]);
    expect(detail.x).toBeGreaterThan(list.x + list.width - 1);
  });

  test("adds a plant with validation and keeps it after reload", async ({ page }) => {
    await page.goto(URL);
    await nav(page).getByRole("button", { name: "Add plant" }).click();
    const form = app(page).locator("form.plant-form");
    await form.getByRole("button", { name: "Save plant" }).click();
    await expect(form.locator("[data-summary]")).toHaveText("Please fix 2 fields before saving.");
    await expect(form.locator("#f-name-error")).toHaveText("Give the plant a name.");
    await expect(form.locator("#f-room-error")).toHaveText("Choose a room.");
    await expect(form.getByLabel("Name")).toHaveAttribute("aria-invalid", "true");
    await expect(form.getByLabel("Name")).toBeFocused();

    await form.getByLabel("Name").fill("Basil");
    await form.getByLabel("Room").selectOption("Kitchen");
    await form.getByLabel("Water every (days)").fill("0");
    await form.getByRole("button", { name: "Save plant" }).click();
    await expect(form.locator("#f-everyDays-error")).toHaveText("Enter a whole number of days from 1 to 60.");
    await expect(form.locator("#f-name-error")).toBeHidden();
    await expect(form.getByLabel("Water every (days)")).toBeFocused();

    await form.getByLabel("Water every (days)").fill("2");
    await form.getByLabel("Species (optional)").fill("Ocimum basilicum");
    await form.locator(".choice", { hasText: "Bright" }).click();
    await form.getByLabel("Notes (optional)").fill("By the window");
    await expect(form.locator("#f-notes-count")).toHaveText("13 / 280 characters");
    await form.getByRole("button", { name: "Save plant" }).click();

    await expect(app(page).getByRole("heading", { name: "Basil" })).toBeFocused();
    await expect(app(page).locator("[data-light]")).toHaveText("Bright light");
    await expect(app(page).locator("[data-every]")).toHaveText("2 days");
    await expect(page.locator("#app-toast-text")).toHaveText("Added Basil.");

    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY_PLANTS);
    expect(stored.version).toBe(1);
    expect(stored.plants.map((p) => p.name)).toContain("Basil");
    await page.reload();
    await nav(page).getByRole("button", { name: "Plants" }).click();
    await expect(app(page).locator(".plant-list .row-button")).toHaveCount(6);
  });

  test("edits a plant, cancel keeps the old values", async ({ page }) => {
    await page.goto(URL);
    await nav(page).getByRole("button", { name: "Plants" }).click();
    await app(page).locator(".plant-list .row-button", { hasText: "Pip" }).click();
    await app(page).getByRole("button", { name: "Edit Pip" }).click();
    await expect(title(page)).toHaveText("Edit Pip");
    const form = app(page).locator("form.plant-form");
    await expect(form.getByLabel("Name")).toHaveValue("Pip");
    await expect(form.getByLabel("Room")).toHaveValue("Kitchen");
    await expect(form.getByRole("radio", { name: "Low" })).toBeChecked();

    await form.getByLabel("Name").fill("Changed");
    await form.getByRole("button", { name: "Cancel" }).click();
    await expect(app(page).getByRole("heading", { name: "Pip" })).toBeVisible();

    await app(page).getByRole("button", { name: "Edit Pip" }).click();
    await form.getByLabel("Name").fill("Pip the Pothos");
    await form.getByLabel("Water every (days)").fill("8");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(app(page).getByRole("heading", { name: "Pip the Pothos" })).toBeVisible();
    await expect(app(page).locator("[data-every]")).toHaveText("8 days");
    await expect(page.locator("#app-toast-text")).toHaveText("Saved changes to Pip the Pothos.");
    await page.getByRole("button", { name: "Undo" }).click();
    await nav(page).getByRole("button", { name: "Plants" }).click();
    await expect(app(page).locator(".plant-list .row-title", { hasText: "Pip" })).toHaveText("Pip");
  });

  test("watering and deleting can be undone", async ({ page }) => {
    await page.goto(URL);
    const due = app(page).locator('[data-stat="due"]');
    await expect(due).toHaveText("2");
    await app(page).getByRole("button", { name: "Water Gus" }).click();
    await expect(due).toHaveText("1");
    await expect(page.locator("#app-toast-text")).toHaveText("Gus watered.");
    await expect(app(page).getByRole("button", { name: "Water Pip" })).toBeFocused();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(due).toHaveText("2");
    await expect(page.locator("#app-toast")).toBeHidden();

    await nav(page).getByRole("button", { name: "Plants" }).click();
    await app(page).locator(".plant-list .row-button", { hasText: "Figaro" }).click();
    await app(page).getByRole("button", { name: "Delete Figaro" }).click();
    await expect(app(page).locator(".plant-list .row-button")).toHaveCount(4);
    await expect(page.locator("#app-toast-text")).toHaveText("Deleted Figaro.");
    await page.reload();
    await nav(page).getByRole("button", { name: "Plants" }).click();
    await expect(app(page).locator(".plant-list .row-button")).toHaveCount(4);
    await app(page).locator(".plant-list .row-button", { hasText: "Gus" }).click();
    await app(page).getByRole("button", { name: "Delete Gus" }).click();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(app(page).getByRole("heading", { name: "Gus" })).toBeVisible();
  });

  test("prototype theme toggle swaps the token set and persists", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(URL);
    const toggle = page.getByRole("button", { name: "Dark theme" });
    const pageBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const appBg = () => app(page).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await appBg()).toBe("rgb(245, 246, 240)"); // light --mb-color-bg #f5f6f0
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(app(page)).toHaveAttribute("data-theme", "dark");
    expect(await appBg()).toBe("rgb(14, 19, 17)"); // dark --mb-color-bg #0e1311
    await expect(page.locator("#tokens-theme")).toHaveText("dark");
    await expect(page.locator(".swatch", { hasText: "--mb-color-bg" }).locator(".swatch-value")).toHaveText(TOKENS.color.dark.bg);
    // The page around the prototype keeps its own scheme.
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(pageBg);
    await page.reload();
    await expect(app(page)).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: "Dark theme" })).toHaveAttribute("aria-pressed", "true");
  });

  test("is fully keyboard operable", async ({ page }) => {
    await page.goto(URL);
    // Device switch: arrow keys move between radios.
    await page.getByRole("radio", { name: "Mobile" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Tablet" })).toBeChecked();
    expect((await navGeometry(page)).navWidth).toBe(88);
    // Width slider responds to arrow keys.
    await page.getByLabel("Frame width").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#frame-width-out")).toHaveText("769 px");
    // Theme toggle with Space.
    await page.getByRole("button", { name: "Dark theme" }).focus();
    await page.keyboard.press("Space");
    await expect(app(page)).toHaveAttribute("data-theme", "dark");

    // Tab from the guides toggle reaches the app navigation.
    await page.getByRole("button", { name: /Show touch targets/ }).focus();
    await page.keyboard.press("Tab");
    await expect(nav(page).getByRole("button", { name: "Today" })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(title(page)).toHaveText("Plants");
    await expect(page.locator("#app-announcer")).toHaveText("Plants screen");

    // Open a plant from the list with the keyboard.
    await app(page).locator(".plant-list .row-button").first().focus();
    await page.keyboard.press("Enter");
    await expect(app(page).getByRole("heading", { name: "Fern Gully" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(app(page).getByRole("button", { name: "Water Fern Gully" })).toBeFocused();

    // Fill and submit the add form with Enter.
    await nav(page).getByRole("button", { name: "Add plant" }).focus();
    await page.keyboard.press("Enter");
    const form = app(page).locator("form.plant-form");
    await form.getByLabel("Name").focus();
    await page.keyboard.type("Keyboard cactus");
    await form.getByLabel("Room").focus();
    await page.keyboard.press("ArrowDown"); // first room
    await form.getByLabel("Name").press("Enter");
    await expect(app(page).getByRole("heading", { name: "Keyboard cactus" })).toBeFocused();
  });

  test("every touch target in the prototype is at least 44 px", async ({ page }) => {
    await page.goto(URL);
    const tooSmall = () => app(page).evaluate((root) => {
      const targets = root.querySelectorAll("button, input:not([type=radio]), select, textarea, a[href], .choice span");
      return [...targets]
        .filter((el) => el.offsetParent !== null)
        .filter((el) => el.offsetWidth < 44 || el.offsetHeight < 44)
        .map((el) => `${el.tagName.toLowerCase()}.${el.className} ${el.offsetWidth}x${el.offsetHeight}`);
    });
    for (const device of ["Mobile", "Tablet", "Web"]) {
      await chooseDevice(page, device);
      for (const screen of ["Today", "Plants", "Add plant", "Settings"]) {
        await nav(page).getByRole("button", { name: screen }).click();
        expect(await tooSmall(), `${device} ${screen}`).toEqual([]);
      }
      await nav(page).getByRole("button", { name: "Plants" }).click();
      await app(page).locator(".plant-list .row-button").first().click();
      expect(await tooSmall(), `${device} detail`).toEqual([]);
    }
    // Guides outline the targets and hatch the safe areas.
    await chooseDevice(page, "Mobile");
    await page.getByRole("button", { name: /Show touch targets/ }).click();
    await expect(app(page)).toHaveClass(/show-guides/);
    expect(await page.locator(".status-bar").evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("repeating-linear-gradient");
    expect(await page.locator(".status-bar").evaluate((el) => el.offsetHeight)).toBe(44);
  });

  test("settings change the greeting, text size and reminders", async ({ page }) => {
    await page.goto(URL);
    await nav(page).getByRole("button", { name: "Settings" }).click();
    const name = app(page).getByLabel("Your name");
    await name.fill("Ana");
    // maxlength stops typing past 30; a value set another way is still validated.
    await name.evaluate((el) => {
      el.value = "x".repeat(31);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect(app(page).locator("#s-name-error")).toHaveText("Use at most 30 characters.");
    await name.fill("Ana");
    await expect(app(page).locator("#s-name-error")).toBeHidden();

    await app(page).locator(".choice", { hasText: "Large" }).click();
    expect(await app(page).evaluate((el) => el.style.getPropertyValue("--mb-font-md"))).toBe("18px");

    const reminders = app(page).getByRole("switch", { name: "Watering reminders" });
    await expect(reminders).toHaveAttribute("aria-checked", "true");
    await reminders.click();
    await expect(reminders).toHaveAttribute("aria-checked", "false");
    await expect(app(page).getByLabel("Remind me at")).toBeDisabled();

    await page.reload();
    await expect(app(page).locator(".greeting")).toHaveText("Hello, Ana");
    expect(await app(page).evaluate((el) => el.style.getPropertyValue("--mb-font-md"))).toBe("18px");
    const settings = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), `${NS}.settings.v1`);
    expect(settings).toEqual({ userName: "Ana", textSize: "large", reminders: false, reminderTime: "08:30" });
  });

  test("reset restores sample data and can be undone", async ({ page }) => {
    await page.goto(URL);
    await app(page).getByRole("button", { name: "Water Gus" }).click();
    await nav(page).getByRole("button", { name: "Settings" }).click();
    await app(page).getByRole("button", { name: "Reset sample data" }).click();
    await expect(page.locator("#app-toast-text")).toHaveText("Sample plants restored.");
    await nav(page).getByRole("button", { name: "Today" }).click();
    await expect(app(page).locator('[data-stat="due"]')).toHaveText("2");
  });

  test("user content renders as text, not HTML", async ({ page }) => {
    await page.goto(URL);
    const payload = '<img src=x onerror="window.__xss=1">';
    await nav(page).getByRole("button", { name: "Add plant" }).click();
    const form = app(page).locator("form.plant-form");
    await form.getByLabel("Name").fill(payload.slice(0, 40));
    await form.getByLabel("Room").selectOption("Office");
    await form.getByLabel("Notes (optional)").fill(payload);
    await form.getByRole("button", { name: "Save plant" }).click();
    await expect(app(page).locator("#detail-name")).toHaveText(payload.slice(0, 40));
    await expect(app(page).locator("[data-notes]")).toHaveText(payload);
    await expect(app(page).locator("img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("corrupt stored plants are backed up, not overwritten", async ({ page }) => {
    await page.goto(URL);
    await page.evaluate((k) => localStorage.setItem(k, "{corrupt"), KEY_PLANTS);
    await page.reload();
    await expect(page.locator("#notice-text")).toContainText("could not be read (not valid JSON)");
    await expect(app(page).locator('[data-stat="total"]')).toHaveText("5");
    const backups = await page.evaluate(
      (k) => Object.keys(localStorage).filter((key) => key.startsWith(`${k}.corrupt-`)).map((key) => localStorage.getItem(key)),
      KEY_PLANTS,
    );
    expect(backups).toEqual(["{corrupt"]);
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("partly invalid data keeps the good plants and backs up the original", async ({ page }) => {
    await page.goto(URL);
    const raw = JSON.stringify({
      version: 1,
      plants: [
        { id: "kept-plant-1", name: "Kept", species: "", room: "Office", everyDays: 4, light: "low", notes: "", lastWatered: "2026-01-01", createdAt: 1 },
        { id: "bad", name: "Bad id" },
      ],
    });
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY_PLANTS, raw]);
    await page.reload();
    await expect(page.locator("#notice-text")).toContainText("1 saved plant was invalid and skipped");
    await expect(app(page).locator('[data-stat="total"]')).toHaveText("1");
    const backups = await page.evaluate(
      (k) => Object.keys(localStorage).filter((key) => key.startsWith(`${k}.corrupt-`)).map((key) => localStorage.getItem(key)),
      KEY_PLANTS,
    );
    expect(backups).toEqual([raw]);
  });

  test("invalid ui settings fall back safely and storage keys are namespaced", async ({ page }) => {
    await page.goto(URL);
    await page.evaluate((k) => localStorage.setItem(k, '{"width":"<b>","theme":"x","guides":"yes"}'), KEY_UI);
    await page.reload();
    await expect(page.getByRole("radio", { name: "Mobile" })).toBeChecked();
    await expect(app(page)).toHaveAttribute("data-theme", "light");
    await chooseDevice(page, "Web");
    await page.getByRole("button", { name: "Dark theme" }).click();
    await app(page).getByRole("button", { name: "Water Gus" }).click();
    const keys = await page.evaluate(() => Object.keys(localStorage));
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(key.startsWith(`${NS}.`), key).toBe(true);
  });

  test("tokens panel reflects the running prototype and the primary picker", async ({ page }) => {
    await page.goto(URL);
    const swatches = page.locator(".swatch");
    await expect(swatches).toHaveCount(Object.keys(TOKENS.color.light).length);
    await expect(page.locator("#contrast-body tr")).toHaveCount(TEXT_PAIRS.length);
    await expect(page.locator("#contrast-body .result-fail")).toHaveCount(0);

    await page.locator("#primary-picker").fill("#ffff00");
    expect(await app(page).evaluate((el) => el.style.getPropertyValue("--mb-color-primary"))).toBe("#ffff00");
    expect(await app(page).evaluate((el) => el.style.getPropertyValue("--mb-color-on-primary"))).toBe("#0b1a12");
    await expect(page.locator("#primary-report")).toContainText("too low for text");
    await expect(page.locator('#contrast-body tr[data-pair="primary/surface"] .result-fail')).toHaveCount(1);
    const addButton = nav(page).getByRole("button", { name: "Add plant" }).locator(".nav-icon");
    expect(await addButton.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 0)");

    await page.getByRole("button", { name: "Reset" }).click();
    expect(await app(page).evaluate((el) => el.style.getPropertyValue("--mb-color-primary"))).toBe(TOKENS.color.light.primary);
    await expect(page.locator("#contrast-body .result-fail")).toHaveCount(0);
  });

  test("screen transitions respect reduced motion", async ({ browser, baseURL }) => {
    const reduced = await browser.newContext({ baseURL, reducedMotion: "reduce" });
    const page = await reduced.newPage();
    await page.goto(URL);
    expect(await page.locator(".screen").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    await reduced.close();
    const moving = await browser.newContext({ baseURL, reducedMotion: "no-preference" });
    const page2 = await moving.newPage();
    await page2.goto(URL);
    expect(await page2.locator(".screen").evaluate((el) => getComputedStyle(el).animationName)).toBe("screen-in");
    await moving.close();
  });

  for (const width of [360, 320]) {
    test(`no horizontal scrolling at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 760 });
      await page.goto(URL);
      for (const device of ["Mobile", "Tablet", "Web"]) {
        await chooseDevice(page, device);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, device).toBe(0);
        const box = await page.locator("#device-box").boundingBox();
        expect(box.x + box.width, device).toBeLessThanOrEqual(width);
      }
      // The scaled frame still works.
      await nav(page).getByRole("button", { name: "Plants" }).click();
      await expect(title(page)).toHaveText("Plants");
      await expect(page.locator("#stage-note")).toContainText("Shown at");
    });
  }
});
