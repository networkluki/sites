import { expect, NS, open, state, test } from "./helpers.mjs";

const TABS = ["simulator", "weapons", "effects", "history", "countries", "protection", "peace", "sources"];
const reach = (page, zone) => page.locator(`#zone-${zone} dd`).first();
const drawn = (page) => page.locator("#map").getAttribute("data-drawn").then(Number);

test("starts with Little Boy over Stockholm and shows zones and numbers", async ({ page }) => {
  await open(page);
  await expect(page.locator("#summary")).toHaveText(/Little Boy, 15\skilotons, Stockholm, in the air/);
  await expect(page.locator(".zone")).toHaveCount(9);
  await expect(reach(page, "psi5")).toHaveText(/1\.5\skm/);
  await expect(page.locator("#result-stats dd").first()).toHaveText("21,000");
  await expect.poll(() => drawn(page)).toBeGreaterThan(0);
});

test("choosing weapon, place and burst changes the result and the address", async ({ page }) => {
  await open(page);
  await page.locator("#weapon").selectOption("tsar");
  await expect(page.locator("#kt")).toHaveValue("50000");
  await expect(reach(page, "psi5")).toHaveText(/23\skm/);
  await expect(reach(page, "radiation")).toHaveText("does not reach the ground");
  await page.locator("#place").selectOption("Malmö");
  await expect(page.locator("#abroad")).toContainText("neighbouring countries");
  await page.locator("#weapon").selectOption("w87");
  await page.getByText("At the ground", { exact: true }).click();
  await expect(page.locator("#wind")).toBeVisible();
  await page.locator("#wind").selectOption("0");
  await expect(page.locator("#fallout .legend li")).toHaveCount(3);
  await expect.poll(() => page.url()).toContain("w=w87&at=55.606,13.001&b=ground&v=0#simulator");
  await page.reload();
  await expect(page.locator("#summary")).toHaveText(/W87, 300\skilotons, Malmö, at the ground/);
});

test("very large ground bursts explain why no pattern is drawn", async ({ page }) => {
  await open(page, { url: "?w=bravo&b=ground" });
  await expect(page.locator("#fallout")).toContainText("Above 2");
  await expect(page.locator("#fit-fallout")).toBeHidden();
});

test("own yield by slider and number field, with limits", async ({ page }) => {
  await open(page);
  await page.locator("#kt-range").fill("1000");
  await expect(page.locator("#weapon")).toHaveValue("tsar");
  await page.locator("#kt").fill("100");
  await expect(page.locator("#weapon")).toHaveValue("custom");
  await expect(page.locator("#summary")).toHaveText(/Your own yield, 100\skilotons/);
  await page.locator("#kt").fill("999999");
  await page.locator("#kt").press("Tab");
  await expect(page.locator("#kt")).toHaveValue("50000");
  await page.locator("#kt").fill("");
  await page.locator("#kt").press("Tab");
  await expect(page.locator("#kt")).toHaveValue("50000");
});

test("a click on the map moves the place; a drag moves only the map", async ({ page }) => {
  await open(page);
  await page.locator("#fit-all").click();
  const map = page.locator("#map");
  await expect(map).toHaveAttribute("data-height", "1720.00");
  await map.scrollIntoViewIfNeeded();
  const spot = () => page.evaluate(() => window.__nuclear.toPx(63.18, 14.64));
  const [x, y] = await spot();
  await map.click({ position: { x, y } });
  const s = await state(page);
  expect(await page.evaluate(([a, b]) => window.__nuclear.distanceKm(a, b, 63.18, 14.64), [s.lat, s.lon])).toBeLessThan(6);
  await expect(page.locator("#place")).toHaveValue("");
  await expect(page.locator("#place-near")).toContainText("Östersund");

  const box = await map.boundingBox();
  await page.mouse.move(box.x + 100, box.y + 150);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 200, { steps: 4 });
  await page.mouse.up();
  const after = await state(page);
  expect([after.lat, after.lon]).toEqual([s.lat, s.lon]);
  await expect.poll(async () => Math.round((await spot())[0] - x)).toBeGreaterThan(40);
});

test("the map works from the keyboard and with the zoom buttons", async ({ page }) => {
  await open(page);
  const map = page.locator("#map");
  const height = async () => Number(await map.getAttribute("data-height"));
  const h0 = await height();
  await page.locator("#zoom-out").click();
  await expect.poll(height).toBeCloseTo(h0 * 1.6, 1);
  await map.focus();
  await page.keyboard.press("+");
  await expect.poll(height).toBeCloseTo(h0, 1);
  const before = await state(page);
  await page.keyboard.press("ArrowUp");
  expect((await state(page)).lat).toBeGreaterThan(before.lat);
  await expect(map).toBeFocused();
  await expect(map).toHaveAttribute("aria-label", /from Stockholm/);
  await page.locator("#fit").click();
  await expect.poll(async () => (await page.evaluate(() => window.__nuclear.view())).lat).toBeCloseTo((await state(page)).lat, 6);
});

test("rings can be hidden and stay hidden after a reload", async ({ page }) => {
  await open(page);
  const box = page.locator('[data-zone="psi1"]');
  await expect(box).toBeChecked();
  const n = await drawn(page);
  await box.uncheck();
  await expect.poll(() => drawn(page)).toBeGreaterThan(n);
  await page.reload();
  await expect(page.locator('[data-zone="psi1"]')).not.toBeChecked();
  await expect(page.locator('[data-zone="psi2"]')).toBeChecked();
});

test("the distance slider names what happens there", async ({ page }) => {
  await open(page);
  await expect(page.locator("#probe-out")).toContainText("The fireball");
  await page.locator("#probe").fill("1000");
  await expect(page.locator("#probe-out")).toContainText("Outside every zone");
  await page.locator("#probe").fill("600");
  await expect(page.locator("#probe-out")).toContainText("Heavy damage");
});

test("tabs work with mouse, arrow keys and links", async ({ page }) => {
  await open(page);
  for (const id of TABS) {
    await page.locator(`#tab-${id}`).click();
    await expect(page.locator(`#panel-${id}`)).toBeVisible();
    await expect(page.locator('[role="tabpanel"]:visible')).toHaveCount(1);
  }
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#tab-simulator")).toBeFocused();
  await expect(page.locator("#panel-simulator")).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.locator("#panel-sources")).toBeVisible();
  await expect.poll(() => page.url()).toContain("#sources");
  await page.keyboard.press("Home");
  await page.locator("[data-goto]").click();
  await expect(page.locator("#panel-protection")).toBeFocused();
});

test("a weapon card opens the simulator with that weapon", async ({ page }) => {
  await open(page, { url: "#weapons" });
  await expect(page.locator(".weapon")).toHaveCount(10);
  await page.locator('[data-weapon="mike"]').click();
  await expect(page.locator("#panel-simulator")).toBeVisible();
  await expect(page.locator("#weapon")).toHaveValue("mike");
  await expect(page.locator("#hero-stats dd").first()).toHaveText("12,187");
});

test("the timeline filter and the fallout slider", async ({ page }) => {
  await open(page, { url: "#history" });
  await expect(page.locator(".tl")).toHaveCount(22);
  await page.locator('[data-filter="sweden"]').click();
  await expect(page.locator(".tl")).toHaveCount(2);
  await expect(page.locator('[data-filter="sweden"]')).toBeFocused();
  await page.locator("#tab-effects").click();
  await expect(page.locator("#panel-effects .readout")).toContainText("After 7 hours, about 9.7");
  await page.locator("#decay").fill("0");
  await expect(page.locator("#panel-effects .readout")).toContainText("After 1 hour, about 100");
  await page.locator("#decay").fill("100");
  await expect(page.locator("#panel-effects .readout")).toContainText("After 14 days");
});

test("switches language everywhere and remembers it", async ({ page }) => {
  await open(page);
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page).toHaveTitle(/Kärnvapen/);
  await expect(page.locator("#summary")).toHaveText(/Little Boy, 15\skiloton, Stockholm, i luften/);
  await page.reload();
  await expect(page.locator("h1")).toContainText("Kärnvapen");
  const text = await page.locator("main").evaluate((el) => el.textContent);
  expect(text).not.toMatch(/undefined|NaN|\[object|Damage zones/);
});

test("theme, text size and colour are applied and remembered", async ({ page }) => {
  await open(page);
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.locator("#display summary").click();
  await page.locator("#set-theme").selectOption("dark");
  const dark = await bg();
  await page.locator("#set-theme").selectOption("light");
  expect(await bg()).not.toBe(dark);
  await page.locator("#set-size").selectOption("l");
  await page.locator("#set-accent").selectOption("blue");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-size", "l");
  await expect(page.locator("html")).toHaveAttribute("data-accent", "blue");
});

test("copies a link to exactly this scenario", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, { url: "?w=b83&at=57.707,11.967&b=air" });
  await page.locator("#share").click();
  await expect(page.locator("#share-status")).toHaveText("The link has been copied.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("?w=b83&at=57.707,11.967&b=air#simulator");
});

test("without map data the zones still work", async ({ page, problems }) => {
  await page.route("**/places.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await open(page, { ready: "partial" });
  await expect(page.locator("#map-fail")).toBeVisible();
  await expect(reach(page, "psi5")).toHaveText(/1\.5\skm/);
  await page.locator("#weapon").selectOption("w88");
  await expect(reach(page, "psi5")).toHaveText(/4\.8\skm/);
  expect(problems).toEqual([]);
});

test("works when storage is blocked", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/sites/nuclear-weapons/");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
});

for (const lang of ["sv", "en"]) {
  for (const [width, size] of [[320, "m"], [360, "l"], [820, "m"]]) {
    test(`no sideways scrolling and large enough controls: ${lang}, ${width} px, text ${size}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await open(page, { url: "?w=w87&b=ground", lang, local: { [`${NS}size`]: size } });
      for (const id of TABS) {
        await page.locator(`#tab-${id}`).click();
        const found = await page.evaluate(() => {
          const wide = [...document.querySelectorAll("main *")].filter((el) => el.checkVisibility() && !el.closest("svg, .sr") && el.getBoundingClientRect().right > innerWidth + 0.5).map((el) => `${el.tagName}.${el.className}`);
          const small = [...document.querySelectorAll("button, select, input, summary, .btn")].filter((el) => el.checkVisibility()).filter((el) => {
            const b = (["checkbox", "radio"].includes(el.type) ? el.closest("label") : el).getBoundingClientRect();
            return b.height < 43.5 || b.width < 43.5;
          }).map((el) => `${el.tagName}#${el.id}`);
          return { wide, small, over: document.documentElement.scrollWidth - innerWidth };
        });
        expect(found, id).toEqual({ wide: [], small: [], over: 0 });
      }
    });
  }
}

test("on a phone a tap picks a place", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: "reduce", locale: "sv-SE" });
  const page = await context.newPage();
  await page.goto("/sites/nuclear-weapons/");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  const before = await state(page);
  await page.locator("#map").tap({ position: { x: 90, y: 120 } });
  await expect.poll(async () => (await state(page)).lon).toBeLessThan(before.lon);
  await context.close();
});
