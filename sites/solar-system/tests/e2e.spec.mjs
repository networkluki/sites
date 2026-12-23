// Browser tests for "Solar system 3D". The page never uses the network beyond its own
// files, so nothing needs mocking; every test fails on console errors.
import { expect, test } from "@playwright/test";

const URL = "/sites/solar-system/";
const KEY_LANG = "sites.solar-system.lang";
const KEY_PREFS = "sites.solar-system.prefs";
const FIXED_NOW = new Date("2026-12-13T12:00:00Z");

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    const text = msg.text();
    // Headless Chrome's software GL warns about pixel read-back; that is not from the page.
    if (msg.type() === "error" || (msg.type() === "warning" && !text.includes("GPU stall due to ReadPixels"))) problems.push(`${msg.type()}: ${text}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function ready(page, { fixed = true } = {}) {
  if (fixed) await page.clock.setFixedTime(FIXED_NOW);
  await page.goto(URL);
  await expect(page.locator("#viewer")).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
}

async function pause(page) {
  if ((await page.locator("#play").getAttribute("aria-pressed")) === "true") await page.locator("#play").click();
  await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "false");
}

async function setDate(page, date, time = "00:00") {
  await page.locator("#time-input").fill(time);
  await page.locator("#date-input").fill(date);
  await page.locator("#date-input").dispatchEvent("change");
}

const simMs = async (page) => Number(await page.locator("#sim-date").getAttribute("data-ms"));
const auOf = async (page, id, col = 2) => Number(await page.locator(`#positions-table tr[data-body=${id}] td:nth-child(${col})`).getAttribute("data-au"));
const camera = async (page) => page.locator("#canvas").getAttribute("data-camera");

// Clicks an element in the page and counts animation frames until a canvas attribute
// changes. A jump shows on the very next drawn frame; a flight or transition takes over a second
// of frames. Counting frames instead of milliseconds keeps this true on a slow machine,
// where a single software-rendered frame can take hundreds of milliseconds. The elapsed time is
// measured in the page as well: a slow machine can only make it longer, never shorter.
const framesUntilChange = (page, selector, attribute) =>
  page.evaluate(([selector, attribute]) => new Promise((resolve, reject) => {
    const canvas = document.getElementById("canvas");
    const before = canvas.getAttribute(attribute);
    let frames = 0;
    let done = false;
    const observer = new MutationObserver(() => {
      if (done || canvas.getAttribute(attribute) === before) return;
      done = true;
      observer.disconnect();
      resolve({ frames, ms: performance.now() - started, value: canvas.getAttribute(attribute) });
    });
    observer.observe(canvas, { attributes: true, attributeFilter: [attribute] });
    const started = performance.now();
    const tick = () => {
      if (done) return;
      frames += 1;
      if (frames > 600) {
        done = true;
        observer.disconnect();
        reject(new Error(`${attribute} never changed`));
      } else requestAnimationFrame(tick);
    };
    document.querySelector(selector).click();
    requestAnimationFrame(tick);
  }), [selector, attribute]);

test.describe("page", () => {
  test.use({ locale: "en-GB" });

  test("loads without console errors, in English, with time running", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Solar system 3D");
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    await expect(page.locator("#body-list button[data-body]")).toHaveCount(23);
    await expect(page.locator("#overlay .label")).toHaveCount(42);
    await expect(page.locator("#overlay .label[data-id=jupiter]")).toBeVisible();
    await expect(page.locator("#fallback")).toBeHidden();
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "true");
    const first = await simMs(page);
    await expect.poll(() => simMs(page)).toBeGreaterThan(first + 0.2 * 86_400_000);
    await expect(page.locator("#positions-table tbody tr")).toHaveCount(13);
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.locator("#canvas")).toHaveAttribute("data-textures", "done", { timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test("the language toggle switches, updates <html lang> and persists", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await page.getByRole("button", { name: "SV", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Solsystemet i 3D");
    await expect(page).toHaveTitle(/Solsystemet i 3D/);
    await expect(page.getByRole("button", { name: "SV", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#body-list button[data-body=earth]")).toHaveText("Jorden");
    await expect(page.locator("#overlay .label[data-id=sun]")).toHaveText("Solen");
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY_LANG)).toBe("sv");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#play")).toHaveText(/Pausa|Spela/);
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY_LANG)).toBe("en");
    expect(problems).toEqual([]);
  });

  test("corrupt or hostile stored data is ignored safely and backed up", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript(
      ([kl, kp]) => {
        if (sessionStorage.getItem("seeded")) return;
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem(kl, '<img src=x onerror="window.pwned=1">');
        localStorage.setItem(kp, "{not json <script>window.pwned=1</script>");
      },
      [KEY_LANG, KEY_PREFS],
    );
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator('input[name="scale"][value="visible"]')).toBeChecked();
    await expect(page.locator("img, script:not([src])")).toHaveCount(0);
    expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    const stored = await page.evaluate(() => ({ prefs: localStorage.getItem("sites.solar-system.prefs"), backup: localStorage.getItem("sites.solar-system.prefs.backup") }));
    expect(stored.backup).toContain("{not json");
    expect(JSON.parse(stored.prefs).scale).toBe("visible");
    expect(problems).toEqual([]);
  });

  test("the date picker moves the planets (Earth at perihelion and aphelion)", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    await setDate(page, "2026-01-03", "17:00");
    await expect(page.locator("#sim-date")).toHaveAttribute("data-ms", String(Date.UTC(2026, 0, 3, 17)));
    await expect(page.locator("#sim-date")).toHaveText("3 Jan 2026, 17:00 UTC");
    expect(await auOf(page, "earth")).toBeCloseTo(0.9833, 3);
    const marsBefore = await page.locator("#positions-table tr[data-body=mars] td:nth-child(4)").getAttribute("data-deg");
    await setDate(page, "2026-07-06", "17:00");
    expect(await auOf(page, "earth")).toBeCloseTo(1.0167, 3);
    expect(await page.locator("#positions-table tr[data-body=mars] td:nth-child(4)").getAttribute("data-deg")).not.toBe(marsBefore);
    // Out of range or impossible dates are rejected with a message.
    await page.locator("#date-input").fill("1700-01-01");
    await page.locator("#date-input").dispatchEvent("change");
    await expect(page.locator("#date-error")).toBeVisible();
    await expect(page.locator("#date-input")).toHaveAttribute("aria-invalid", "true");
    expect(await simMs(page)).toBe(Date.UTC(2026, 6, 6, 17));
    await page.locator("#today").click();
    await expect(page.locator("#sim-date")).toHaveAttribute("data-ms", String(FIXED_NOW.getTime()));
    expect(problems).toEqual([]);
  });

  test("an invalid date stays flagged while the scene keeps rendering", async ({ page }) => {
    // No fixed clock here: the periodic clock refresh only runs with real time.
    const problems = watchConsole(page);
    await ready(page, { fixed: false });
    await pause(page);
    await page.locator("#date-input").fill("1700-01-01");
    await page.locator("#date-input").dispatchEvent("change");
    await expect(page.locator("#date-error")).toBeVisible();
    const box = await page.locator("#canvas").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 4; i += 1) {
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(600);
    await expect(page.locator("#date-error")).toBeVisible();
    await expect(page.locator("#date-input")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#date-input")).toHaveValue("1700-01-01");
    expect(problems).toEqual([]);
  });

  test("view from Earth aims at the selected body using true-scale positions", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    await setDate(page, "2026-12-13", "12:00");
    await page.locator('#body-list button[data-body="jupiter"]').click();
    await page.locator("#sky").click();
    await expect(page.locator("#canvas")).toHaveAttribute("data-camera", /^sky\|/);
    const parse = (value) => value.split("|")[1].split(",").slice(0, 2).map(Number);
    const first = parse(await camera(page));
    // Aim again once a frame has updated the positions: both aims must agree.
    await page.waitForTimeout(300);
    await page.locator('#body-list button[data-body="jupiter"]').click();
    await expect.poll(async () => (await camera(page)).startsWith("sky|")).toBe(true);
    const second = parse(await camera(page));
    expect(Math.abs(first[0] - second[0])).toBeLessThan(0.02);
    expect(Math.abs(first[1] - second[1])).toBeLessThan(0.02);
    expect(problems).toEqual([]);
  });

  test("time and rendering stop while the tab is hidden", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "true");
    const setHidden = (hidden) =>
      page.evaluate((h) => {
        Object.defineProperty(document, "hidden", { value: h, configurable: true });
        Object.defineProperty(document, "visibilityState", { value: h ? "hidden" : "visible", configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await setHidden(true);
    const frozen = await simMs(page);
    await page.waitForTimeout(500);
    expect(await simMs(page)).toBe(frozen);
    await setHidden(false);
    await expect.poll(() => simMs(page)).toBeGreaterThan(frozen);
    expect(problems).toEqual([]);
  });

  test("play, pause, speed and reverse", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    const paused = await simMs(page);
    await page.waitForTimeout(400);
    expect(await simMs(page)).toBe(paused);
    await page.locator("#speed").selectOption("1y");
    await page.locator("#play").click();
    await expect(page.locator("#play")).toHaveText("Pause");
    await expect.poll(() => simMs(page)).toBeGreaterThan(paused + 60 * 86_400_000);
    await page.locator("#reverse").click();
    await expect(page.locator("#reverse")).toHaveAttribute("aria-pressed", "true");
    const forward = await simMs(page);
    await expect.poll(() => simMs(page)).toBeLessThan(forward - 30 * 86_400_000);
    await pause(page);
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY_PREFS)).speed).toBe("1y");
    expect(problems).toEqual([]);
  });

  test("selecting a body opens the right facts and flies the camera there", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    // The flight is animated (no reduced motion): the camera arrives after more than a second.
    expect(await camera(page)).toMatch(/^overview\|/);
    const flight = await framesUntilChange(page, "#body-list button[data-body=mars]", "data-camera");
    expect(flight.value).toMatch(/^mars\|/);
    expect(flight.ms).toBeGreaterThan(1000);
    await expect(page.locator("#body-list button[data-body=mars]")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#info")).toHaveAttribute("data-body", "mars");
    await expect(page.locator("#info-name")).toHaveText("Mars");
    await expect(page.locator("#info-kind")).toHaveText("Planet");
    await expect(page.locator("#info-stats")).toContainText("6,792 km");
    await expect(page.locator("#info-stats")).toContainText("2 (according to NASA as of 18 March 2025)");
    await expect(page.locator("#info-stats")).toContainText("25.19°");
    await expect(page.locator("#info-fact")).toContainText("Olympus Mons");
    await expect(page.locator("#interior-list li")).toHaveCount(2);
    await expect(page.locator("#interior-list li").first()).toHaveText("Core: 0–1,830 km from the centre");
    await page.locator("#body-list button[data-body=jupiter]").click();
    await expect(page.locator("#info-stats")).toContainText("95 (according to NASA as of 18 March 2025)");
    await expect(page.locator("#info-interior")).toBeHidden();
    await expect.poll(() => camera(page)).toMatch(/^jupiter\|/);
    // Clicking a label in the 3D view selects that body too.
    await page.locator("#overlay .label[data-id=io]").click();
    await expect(page.locator("#info-name")).toHaveText("Io");
    await expect(page.locator("#info-kind")).toHaveText("Moon of Jupiter");
    await expect(page.locator("#info-note")).toContainText("simplified");
    await expect(page.locator("#info-stats")).toContainText("computed from mass and radius");
    // Sources are https links from the list.
    for (const href of await page.locator("#info-sources a").evaluateAll((as) => as.map((a) => a.href))) expect(href).toMatch(/^https:\/\//);
    // Keyboard: Escape on the 3D view returns to the overview.
    await page.locator("#canvas").focus();
    await page.keyboard.press("Escape");
    await expect(page.locator("#info-empty")).toBeVisible();
    await expect.poll(() => camera(page)).toMatch(/^overview\|/);
    expect(problems).toEqual([]);
  });

  test("comets: Halley at its 1986 perihelion", async ({ page }) => {
    await ready(page);
    await pause(page);
    await setDate(page, "1986-02-09", "11:00");
    await page.locator("#body-list button[data-body=halley]").click();
    await expect(page.locator("#info-name")).toHaveText("Halley's Comet (1P)");
    await expect(page.locator("#info-stats")).toContainText("9 February 1986");
    await expect(page.locator("#info-stats")).toContainText("28 July 2061");
    expect(Number(await page.locator("#info-sun-distance").getAttribute("data-au"))).toBeCloseTo(0.587, 2);
  });

  test("the scale toggle switches between visible and true scale", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#canvas")).toHaveAttribute("data-t", "0.00");
    await page.locator('input[name="scale"][value="true"]').check();
    await expect(page.locator("#viewer")).toHaveAttribute("data-scale", "true");
    await expect(page.locator("#scale-text")).toContainText("True scale");
    await expect(page.locator("#opt-highlight")).toBeChecked();
    await expect(page.locator("#canvas")).toHaveAttribute("data-t", "1.00", { timeout: 5000 });
    await expect(page.locator("#overlay .marker-planet:not([hidden])").first()).toBeVisible();
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY_PREFS)).scale).toBe("true");
    await page.reload();
    await expect(page.locator('input[name="scale"][value="true"]')).toBeChecked();
    await page.locator('input[name="scale"][value="visible"]').check();
    await expect(page.locator("#canvas")).toHaveAttribute("data-t", "0.00", { timeout: 5000 });
    await expect(page.locator("#scale-text")).toContainText("Visible scale");
    expect(problems).toEqual([]);
  });

  test("light and travel time between two bodies", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    await page.locator("#travel-from").selectOption("earth");
    await page.locator("#travel-to").selectOption("moon");
    await expect(page.locator('#travel-results dd[data-mode="light"]')).toHaveText("1.3 s");
    await expect(page.locator('#travel-results dd[data-mode="car"]')).toHaveText("160 days");
    await setDate(page, "2026-01-03", "17:00");
    await page.locator("#travel-from").selectOption("sun");
    await page.locator("#travel-to").selectOption("earth");
    await expect(page.locator('#travel-results dd[data-mode="light"]')).toHaveText("8 min 11 s");
    await page.locator("#travel-to").selectOption("sun");
    await expect(page.locator("#travel-error")).toHaveText("Choose two different bodies.");
    expect(problems).toEqual([]);
  });

  test("age and weight on other worlds", async ({ page }) => {
    const problems = watchConsole(page);
    await page.clock.setFixedTime(new Date("2026-01-01T00:00:00Z"));
    await ready(page, { fixed: false });
    await page.locator("#birth").fill("2000-01-01");
    await page.locator("#weight").fill("70");
    await page.locator("#weight").dispatchEvent("input");
    await expect(page.locator("#age-table tr[data-body=earth] .age")).toHaveText("26.00 years");
    await expect(page.locator("#age-table tr[data-body=mars] .age")).toHaveText("13.82 years");
    await expect(page.locator("#age-table tr[data-body=mars] .weight")).toHaveText("26.4 kg");
    await expect(page.locator("#age-table tr[data-body=jupiter] .weight")).toHaveText("165.0 kg");
    await expect(page.locator("#age-table tr[data-body=moon] .age")).toHaveText("–");
    await page.locator("#weight").fill("abc");
    await page.locator("#weight").dispatchEvent("input");
    await expect(page.locator("#weight-error")).toBeVisible();
    await expect(page.locator("#weight")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#age-table tr[data-body=mars] .weight")).toHaveText("–");
    await page.locator("#birth").fill("2030-05-05");
    await page.locator("#birth").dispatchEvent("input");
    await expect(page.locator("#birth-error")).toBeVisible();
    await expect(page.locator("#age-table tr[data-body=earth] .age")).toHaveText("–");
    expect(problems).toEqual([]);
  });

  test("mission planner: Hohmann transfer Earth → Mars and a launch", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    await expect(page.locator("#mission-transfer")).toHaveAttribute("data-days", /^258\.\d+$/);
    expect(Number(await page.locator("#mission-synodic").getAttribute("data-days"))).toBeCloseTo(779.9, 0);
    expect(Number(await page.locator("#mission-dv1").getAttribute("data-kms"))).toBeCloseTo(2.94, 1);
    const windowMs = Number(await page.locator("#mission-window").getAttribute("data-ms"));
    expect(new Date(windowMs).toISOString() > "2028-11-01").toBe(true);
    expect(new Date(windowMs).toISOString() < "2029-02-28").toBe(true);
    // Launch and read the clock in the same task: the launch also starts time at a week per
    // second, so a later read would include however long a busy machine took to sample it.
    const launchedAt = await page.evaluate(() => {
      document.getElementById("launch").click();
      return document.getElementById("sim-date").dataset.ms;
    });
    expect(launchedAt).toBe(String(Math.round(windowMs)));
    await expect(page.locator("#probe-status")).toHaveAttribute("data-phase", "flying");
    await expect(page.locator("#overlay .label[data-id=probe]")).toBeVisible();
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => Number(await page.locator("#probe-status").getAttribute("data-r"))).toBeGreaterThan(1.01);
    await page.locator("#mission-to").selectOption("earth");
    await expect(page.locator("#mission-error")).toBeVisible();
    await page.locator("#remove-probe").click();
    await expect(page.locator("#probe-status")).toHaveText("");
    expect(problems).toEqual([]);
  });

  test("events finder lists Mars's 2027 opposition and jumps there", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    const item = page.locator('#event-list li[data-type="opposition"][data-body="mars"]').first();
    await expect(item).toHaveAttribute("data-date", "2027-02-19");
    await expect(page.locator('#event-list li[data-type="elongation"][data-body="venus"]').first()).toHaveAttribute("data-date", "2027-01-03");
    await item.getByRole("button").click();
    await expect(page.locator("#info-name")).toHaveText("Mars");
    expect(new Date(await simMs(page)).toISOString().slice(0, 10)).toBe("2027-02-19");
    await setDate(page, "2024-12-01");
    await expect(page.locator('#event-list li[data-type="opposition"][data-body="mars"]').first()).toHaveAttribute("data-date", "2025-01-16");
    expect(problems).toEqual([]);
  });

  test("Lagrange points, JWST and the view from Earth", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    await page.locator("#opt-lagrange").check();
    await expect(page.locator("#lagrange-panel")).toBeVisible();
    await expect(page.locator("#lagrange-panel")).toContainText("1.5 million kilometres");
    await page.locator("#body-list button[data-body=earth]").click();
    await expect.poll(() => camera(page)).toMatch(/^earth\|/);
    await expect(page.locator("#overlay .label[data-id=L1]")).toBeVisible();
    await expect(page.locator("#overlay .label[data-id=jwst]")).toBeVisible();
    await page.locator("#sky").click();
    await expect(page.locator("#sky")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#sky-panel")).toBeVisible();
    await expect.poll(() => camera(page)).toMatch(/^sky\|/);
    await page.locator("#body-list button[data-body=sun]").click();
    await expect(page.locator("#overlay .label[data-id=sun]")).toBeVisible();
    await expect(page.locator("#overlay .label-tick:not([hidden])").first()).toBeVisible();
    await expect(page.locator("#overlay .label[data-id=L1]")).toBeHidden();
    await page.locator("#canvas").focus();
    await page.keyboard.press("Escape");
    await expect(page.locator("#sky")).toHaveAttribute("aria-pressed", "false");
    expect(problems).toEqual([]);
  });

  test("seasons: the Sun overhead at 23.4° N at the June solstice", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    await setDate(page, "2026-06-21", "08:24");
    expect(Number(await page.locator("#subsolar").getAttribute("data-deg"))).toBeCloseTo(23.44, 1);
    await expect(page.locator("#season-north")).toHaveText("summer");
    await expect(page.locator("#daylength-60n")).toHaveText("18 h 29 min");
    await setDate(page, "2026-12-21", "20:50");
    await expect(page.locator("#season-north")).toHaveText("winter");
    expect(Number(await page.locator("#subsolar").getAttribute("data-deg"))).toBeCloseTo(-23.44, 1);
    expect(problems).toEqual([]);
  });

  test("keyboard camera controls and the guided tour", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await pause(page);
    const before = await camera(page);
    await page.locator("#canvas").focus();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(() => camera(page)).not.toBe(before);
    const zoomOf = async () => Number((await camera(page)).split(",")[2]);
    const z = await zoomOf();
    await page.keyboard.press("+");
    await expect.poll(zoomOf).toBeLessThan(z);
    await page.keyboard.press(" ");
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "true");
    await pause(page);
    await page.locator("#tour-next").click();
    await expect(page.locator("#info-name")).toHaveText("Sun");
    await expect(page.locator("#tour-step")).toContainText("Stop 1 of 17");
    await page.locator("#tour-next").click();
    await expect(page.locator("#info-name")).toHaveText("Mercury");
    await page.locator("#tour-prev").click();
    await expect(page.locator("#info-name")).toHaveText("Sun");
    await page.locator("#tour-end").click();
    await expect(page.locator("#tour-step")).toHaveText("");
    expect(problems).toEqual([]);
  });
});

test.describe("reduced motion", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("time starts paused and the camera jumps instead of flying", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#play")).toHaveAttribute("aria-pressed", "false");
    const start = await simMs(page);
    await page.waitForTimeout(500);
    expect(await simMs(page)).toBe(start);
    const jump = await framesUntilChange(page, "#body-list button[data-body=saturn]", "data-camera");
    expect(jump.value).toMatch(/^saturn\|/);
    expect(jump.frames).toBeLessThanOrEqual(1);
    const scale = await framesUntilChange(page, 'input[name="scale"][value="true"]', "data-t");
    expect(scale.value).toBe("1.00");
    expect(scale.frames).toBeLessThanOrEqual(1);
    await expect(page.locator('input[name="scale"][value="true"]')).toBeChecked();
    expect(problems).toEqual([]);
  });
});

test.describe("without WebGL", () => {
  test.use({ locale: "en-GB" });

  test("shows a clear fallback and does not load three.js", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
        if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
        return original.call(this, type, ...rest);
      };
    });
    await page.clock.setFixedTime(FIXED_NOW);
    await page.goto(URL);
    await expect(page.locator("#viewer")).toHaveAttribute("data-state", "unsupported");
    await expect(page.getByRole("heading", { name: "The 3D view needs WebGL 2" })).toBeVisible();
    await expect(page.locator("#sky")).toBeDisabled();
    await expect(page.locator('input[name="scale"][value="true"]')).toBeDisabled();
    // Everything else still works.
    await page.locator("#body-list button[data-body=neptune]").click();
    await expect(page.locator("#info-name")).toHaveText("Neptune");
    await expect(page.locator("#info-stats")).toContainText("16 (according to NASA as of 18 March 2025)");
    await expect(page.locator("#mission-transfer")).toHaveAttribute("data-days", /^258\./);
    const resources = await page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name));
    expect(resources.some((name) => name.includes("three.module.js") || name.includes("scene.js"))).toBe(false);
    expect(problems).toEqual([]);
  });
});

for (const width of [360, 320]) {
  test.describe(`phone ${width} px`, () => {
    test.use({ locale: "sv-SE", viewport: { width, height: 740 } });

    test(`starts in Swedish and has no horizontal scroll at ${width} px`, async ({ page }) => {
      const problems = watchConsole(page);
      await ready(page);
      await expect(page.locator("html")).toHaveAttribute("lang", "sv");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Solsystemet i 3D");
      await page.locator("#body-list button[data-body=saturn]").click();
      for (const id of ["sim", "tools", "mission", "events", "earth", "positions", "sources"]) {
        await page.locator(`#${id}`).scrollIntoViewIfNeeded();
        const { overflow, offenders } = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const found = [];
          for (const el of document.querySelectorAll("body *")) {
            if (el.closest(".overlay, .table-wrap")) continue;
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.right > vw + 0.5) found.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${[...el.classList].join(".")} (${Math.round(r.right)})`);
          }
          return { overflow: document.documentElement.scrollWidth - window.innerWidth, offenders: found.slice(0, 6) };
        });
        expect(overflow, `${id}: ${offenders.join("; ")}`).toBeLessThanOrEqual(0);
        expect(offenders, id).toEqual([]);
      }
      const canvas = await page.locator("#canvas").boundingBox();
      expect(canvas.width).toBeLessThanOrEqual(width);
      expect(problems).toEqual([]);
    });
  });
}
