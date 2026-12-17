// Browser tests: loading, scenarios, the map, keyboard use, language, the URL hash, the
// animation (reduced motion, hidden tab, off screen), map data failure and sharing.
import { NS, PAGE, canvasColours, drawnAfter, expect, open, pixelAt, snapshot, test } from "./helpers.mjs";

/** Presses Tab until `selector` has focus (keyboard-only navigation). */
async function tabTo(page, selector, max = 250) {
  for (let i = 0; i < max; i += 1) {
    if (await page.evaluate((sel) => document.activeElement && document.activeElement.matches(sel), selector)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`could not reach ${selector} with Tab`);
}

/** Clicks the map at a longitude/latitude (Nordic or world projection, read from the page). */
async function clickMap(page, lon, lat) {
  await page.locator("#map").scrollIntoViewIfNeeded();
  const view = await page.locator("#map").getAttribute("data-view");
  const box = await page.locator("#map").boundingBox();
  const [u, v] = view === "nordic" ? [(lon - 3) / 30, (71.5 - lat) / 18.5] : [(lon + 180) / 360, (90 - lat) / 180];
  await page.mouse.click(box.x + u * box.width, box.y + v * box.height);
}

const hide = (page, hidden) =>
  page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { value: h, configurable: true });
    Object.defineProperty(document, "visibilityState", { value: h ? "hidden" : "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

test("loads only its own files, each once with the current version token, and nothing else", async ({ page }) => {
  const { computeToken } = await import("./version.mjs");
  const token = computeToken();
  const own = [];
  const all = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    all.push(url.pathname);
    if (url.pathname.startsWith(PAGE) && /\.(js|css|json)$/.test(url.pathname)) own.push(url.pathname.slice(PAGE.length) + url.search);
  });
  await open(page);
  expect(own.filter((u) => u.includes(".json?")).sort()).toEqual([`nordic.json?v=${token}`, `sweden-counties.json?v=${token}`, `world.json?v=${token}`]);
  expect(own.length).toBeGreaterThanOrEqual(18);
  expect(own.filter((u) => !u.endsWith(`?v=${token}`))).toEqual([]);
  expect(new Set(own).size).toBe(own.length);
  expect(all.every((p) => p.startsWith(PAGE))).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("data-maps", "ready");
});

test("first visit: a 100 m stony asteroid hits Stockholm; results, zones and cities are shown", async ({ page }) => {
  await open(page);
  await expect(page.locator("#summary")).toHaveText(/^A 100 m stony asteroid hits Stockholm with \d+ megatons of TNT and makes a crater [\d.]+ km across\. Windows break up to \d+ km away\.$/);
  await expect(page.locator("#cards .card")).toHaveCount(7);
  await expect(page.locator("#zone-list li")).toHaveCount(6);
  await expect(page.locator('#zone-list li[data-zone="windows"]')).toHaveText(/Windows break radius \d+ km/);
  await expect(page.locator("#city-body tr")).toHaveCount(15);
  await expect(page.locator("#city-body tr").first()).toHaveAttribute("data-city", "stockholm");
  await expect(page.locator('#city-body tr[data-city="stockholm"]')).toHaveAttribute("data-severity", "crater");
  await expect(page.locator("#map")).toHaveAttribute("data-view", "nordic");
  await expect.poll(() => canvasColours(page)).toBeGreaterThan(20);
  // Nothing is stored and the address bar is untouched before the visitor does anything.
  expect(new URL(page.url()).hash).toBe("");
  const keys = await page.evaluate((ns) => Object.keys(localStorage).filter((k) => k.startsWith(ns) && k !== `${ns}.lang`), NS);
  expect(keys).toEqual([]);
  // The model's numbers on the page are finite.
  await expect(page.locator("main")).not.toContainText(/NaN|Infinity|undefined/);
});

test("Chicxulub: one click sets every input, switches to the world map and draws the zones", async ({ page }) => {
  await open(page);
  await page.locator('[data-scenario="chicxulub"]').click();
  await expect(page.locator('[data-scenario="chicxulub"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#d-num")).toHaveValue("17500");
  await expect(page.locator("#rho-num")).toHaveValue("2700");
  await expect(page.locator("#v-num")).toHaveValue("20");
  await expect(page.locator("#a-num")).toHaveValue("45");
  await expect(page.locator("#target")).toHaveValue("water");
  await expect(page.locator("#depth")).toHaveValue("100");
  await expect(page.locator("#lat")).toHaveValue("21.3");
  await expect(page.locator("#map")).toHaveAttribute("data-view", "world");
  await expect(page.locator("#view-world")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#map")).toHaveAttribute("data-zones", "shaking windows collapse burns fireball crater");
  await expect(page.locator("#cards")).toContainText("Tsunami");
  await expect(page.locator("#cards")).toContainText("does not calculate tsunamis");
  await expect(page.locator("#summary")).toContainText("hits the Yucatán peninsula, Mexico with 360 million megatons of TNT");
  await expect(page.locator("#scenario-note")).toContainText("Chicxulub");
  await expect(page.locator("#scenario-note a").first()).toHaveAttribute("href", /^https:\/\//);
  const snap = await snapshot(page);
  expect(snap.result.crater.diameter).toBeGreaterThan(150e3);
  await expect.poll(() => new URL(page.url()).hash).toContain("s=chicxulub");
  // The point is painted in a zone colour on the world map.
  const box = await page.locator("#map").boundingBox();
  const px = await pixelAt(page, ((-89.5 + 180) / 360) * box.width, ((90 - 21.3) / 180) * box.height);
  expect(px[3]).toBe(255);
});

test("imagined impacts say the object will not hit Earth and give the current status with dates", async ({ page }) => {
  await open(page);
  await page.locator('[data-scenario="yr4"]').click();
  const note = page.locator("#scenario-note");
  await expect(note).toContainText("This object will not hit Earth.");
  await expect(note).toContainText("26 February 2026");
  await expect(note).toContainText("estimates");
  await expect(page.locator('#city-body tr[data-city="stockholm"]')).toHaveAttribute("data-severity", "collapse");
  await expect(page.locator("#summary")).toContainText("bursts in the air");
  await page.locator('[data-scenario="apophis"]').click();
  await expect(note).toContainText("13 April 2029");
  await expect(page.locator('[data-scenario="yr4"]')).toHaveAttribute("aria-pressed", "false");
  // Changing any input leaves the scenario.
  await page.locator("#a-num").fill("60");
  await page.locator("#a-num").press("Tab");
  await expect(page.locator('[data-scenario="apophis"]')).toHaveAttribute("aria-pressed", "false");
  await expect(note).toBeHidden();
});

test("keyboard only: choose a place, a scenario and play the impact", async ({ page }) => {
  await open(page);
  // A place by coordinates.
  await tabTo(page, "#lat");
  await page.keyboard.press("Control+A");
  await page.keyboard.type("63.83");
  await page.keyboard.press("Tab");
  await expect(page.locator("#lon")).toBeFocused();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("20.24");
  await page.keyboard.press("Tab");
  await expect.poll(async () => (await snapshot(page)).lat).toBe(63.83);
  expect((await snapshot(page)).lon).toBe(20.24);
  await expect(page.locator("#city-body tr").first()).toHaveAttribute("data-city", "umea");
  // A preset from the list.
  await tabTo(page, "#preset");
  await page.keyboard.type("Kir");
  await expect(page.locator("#preset")).toHaveValue("kiruna");
  await expect(page.locator("#city-body tr").first()).toHaveAttribute("data-city", "kiruna");
  // The map itself: arrow keys move the point.
  await tabTo(page, "#map");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowUp");
  await expect.poll(async () => (await snapshot(page)).lon).toBeCloseTo(20.32, 5);
  expect((await snapshot(page)).lat).toBeCloseTo(68.85, 5);
  // A scenario.
  await tabTo(page, '[data-scenario="tunguska"]');
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-scenario="tunguska"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#d-num")).toHaveValue("60");
  // A slider with the arrow keys (no frame delay may lose a key press).
  await tabTo(page, "#a-range");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#a-num")).toHaveValue("43");
  // Play.
  await tabTo(page, "#play");
  await page.keyboard.press("Enter");
  await expect(page.locator("#map")).toHaveAttribute("data-anim", /playing|done/);
  await expect(page.locator("#play")).toHaveText(/Pause|Play again/);
});

test("language switch: Swedish text, Swedish numbers, html lang, remembered after reload", async ({ page }) => {
  await open(page);
  await page.locator('button[data-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page.locator("h1")).toHaveText("Om en asteroid träffade Sverige?");
  await expect(page).toHaveTitle("Asteroidnedslag – om den träffade Sverige?");
  await expect(page.locator("#summary")).toHaveText(/^En stenasteroid på 100 m träffar Stockholm med \d+ megaton trotyl och gör en krater som är \d+,\d+ km bred\./);
  await expect(page.locator("#surface")).toContainText("59,35° N, 18,10° Ö");
  await expect(page.locator('#city-body tr[data-city="kiruna"] td').first()).toHaveText(/^\d\u00a0\d{3} km$|^\d{3} km$/);
  await expect(page.locator("#learn")).toContainText("Torinoskalan");
  await expect(page.locator("#play")).toHaveText("Spela upp nedslaget");
  expect(await page.evaluate((k) => localStorage.getItem(k), `${NS}.lang`)).toBe("sv");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page.locator('button[data-lang="sv"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('button[data-lang="en"]').click();
  await expect(page.locator("h1")).toHaveText("What if an asteroid hit Sweden?");
});

test("a broken stored language falls back to the browser language without errors", async ({ page }) => {
  await open(page, { lang: null, local: { [`${NS}.lang`]: '{"broken' } });
  await expect(page.locator("html")).toHaveAttribute("lang", /sv|en/);
  await expect(page.locator("h1")).not.toBeEmpty();
});

test("invalid values in the link are ignored with a notice; valid ones are used", async ({ page }) => {
  await open(page, { hash: "#d=abc&v=999&a=1e2&type=iron&lat=59.86&lon=17.64&t=lava&evil=%3Cscript%3E&p=%3Cimg%3E" });
  await expect(page.locator("#notice")).toBeVisible();
  await expect(page.locator("#notice-text")).toHaveText("Some values in the link were not valid and were ignored (d, v, a, t, p).");
  await expect(page.locator("#type-iron")).toBeChecked();
  await expect(page.locator("#rho-num")).toHaveValue("8000");
  await expect(page.locator("#d-num")).toHaveValue("100");
  await expect(page.locator("#lat")).toHaveValue("59.86");
  await expect(page.locator("body")).not.toContainText("<script>");
  expect(await page.locator("img").count()).toBe(0);
  await page.locator("#notice-close").click();
  await expect(page.locator("#notice")).toBeHidden();
  // A plain fragment link is not a scenario and gives no notice.
  await page.goto(`${PAGE}#main`);
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.locator("#notice")).toBeHidden();
});

test("the share link holds every setting and opens the same impact", async ({ page, context }) => {
  await open(page);
  await page.locator('[data-scenario="lockne"]').click();
  await page.locator("#r-num").fill("250");
  await page.locator("#r-num").press("Tab");
  await page.locator("#copy-link").click();
  await expect(page.locator("#share-box")).toBeVisible();
  await expect(page.locator("#share-status")).toHaveText(/Link copied\.|Copy the link below\./);
  const url = await page.locator("#share-url").inputValue();
  expect(url).toContain("s=lockne");
  expect(url).toContain("w=500");
  expect(url).toContain("r=250");
  const summary = await page.locator("#summary").textContent();
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(other.locator("#summary")).toHaveText(summary);
  await expect(other.locator("#r-num")).toHaveValue("250");
  await expect(other.locator('[data-scenario="lockne"]')).toHaveAttribute("aria-pressed", "true");
});

test("unticking the cities and impact-structure layers removes their markers from the map", async ({ page }) => {
  await open(page);
  await expect(page.locator("#map")).toHaveAttribute("data-view", "nordic");
  await page.locator("#map").scrollIntoViewIfNeeded();
  const box = await page.locator("#map").boundingBox();
  const at = (lon, lat) => [((lon - 3) / 30) * box.width, ((71.5 - lat) / 18.5) * box.height];
  // Kiruna's dot and the Siljan triangle, both far outside the default zones round Stockholm.
  const [kx, ky] = at(20.22, 67.85);
  const [sx, sy] = at(14.87, 61.03);
  const kiruna = await pixelAt(page, kx, ky);
  const siljan = await pixelAt(page, sx, sy + 1);
  for (const [layer, x, y, shown] of [["cities", kx, ky, kiruna], ["craters", sx, sy + 1, siljan]]) {
    await page.locator(`#layer-${layer}`).uncheck();
    await expect.poll(() => pixelAt(page, x, y), `${layer} hidden`).not.toEqual(shown);
    await page.locator(`#layer-${layer}`).check();
    await expect.poll(() => pixelAt(page, x, y), `${layer} shown again`).toEqual(shown);
  }
});

test("a preset city is land even where the simplified coastline puts it in the sea", async ({ page }) => {
  await open(page);
  // Stockholm is the default place; the maps load after the first render.
  await expect(page.locator("html")).toHaveAttribute("data-maps", "ready");
  await expect(page.locator("#surface")).toContainText("the map shows land here");
  for (const id of ["stockholm", "karlstad", "lulea", "goteborg"]) {
    await page.locator("#preset").selectOption(id);
    await expect(page.locator("#surface"), id).toContainText("the map shows land here");
    await expect(page.locator("#target"), id).toHaveValue("crystalline");
    await expect(page.locator("#depth-field"), id).toBeHidden();
  }
  // "Detect from the map" at a preset city keeps rock, not water.
  await page.locator("#target").selectOption("auto");
  await expect(page.locator("#depth-field")).toBeHidden();
  await expect(page.locator("#cards")).not.toContainText("Tsunami");
  // A sea preset is water.
  await page.locator("#preset").selectOption("vanern");
  await expect(page.locator("#surface")).toContainText("the map shows water here");
  await expect(page.locator("#depth-field")).toBeVisible();
  // The same check when the place comes from a shared link with automatic ground.
  await page.goto(`${PAGE}#p=lulea&t=auto`);
  await expect(page.locator("html")).toHaveAttribute("data-maps", "ready");
  await expect(page.locator("#surface")).toContainText("the map shows land here");
  await expect(page.locator("#depth-field")).toBeHidden();
});

test("clicking the map picks the point; water is detected and shows the depth and the tsunami note", async ({ page }) => {
  await open(page);
  const before = Number(await page.locator("#map").getAttribute("data-drawn"));
  await clickMap(page, 19.9, 57.3);
  await drawnAfter(page, before);
  const snap = await snapshot(page);
  expect(snap.lat).toBeCloseTo(57.3, 0);
  expect(snap.lon).toBeCloseTo(19.9, 0);
  await expect(page.locator("#surface")).toContainText("the map shows water here");
  await expect(page.locator("#target")).toHaveValue("auto");
  await expect(page.locator("#depth-field")).toBeVisible();
  await expect(page.locator("#cards")).toContainText("Tsunami");
  await expect(page.locator("#preset")).toHaveValue("");
  // A click on land in Sweden: crystalline rock, no tsunami; the map view never changes on a click.
  await clickMap(page, 15.0, 62.0);
  await expect(page.locator("#surface")).toContainText("the map shows land here");
  await expect(page.locator("#depth-field")).toBeHidden();
  await expect(page.locator("#cards")).not.toContainText("Tsunami");
  await expect(page.locator("#map")).toHaveAttribute("data-view", "nordic");
});

test("map views: automatic switching, manual choice and a point outside the Nordic map", async ({ page }) => {
  await open(page);
  await page.locator("#preset").selectOption("tokyo");
  await expect(page.locator("#map")).toHaveAttribute("data-view", "world");
  await page.locator("#view-nordic").click();
  await expect(page.locator("#map")).toHaveAttribute("data-view", "nordic");
  await expect(page.locator("#map-auto")).not.toBeChecked();
  await expect(page.locator("#map-msg")).toHaveText("The impact point is outside this map. Switch to the world map to see it.");
  await page.locator("#preset").selectOption("malmo");
  await expect(page.locator("#map")).toHaveAttribute("data-view", "nordic");
  await expect(page.locator("#map-msg")).toBeHidden();
  // Zones too big for the Nordic map switch to the world map when automatic is on again.
  await page.locator("#map-auto").check();
  await page.locator("#d-num").fill("8000");
  await page.locator("#d-num").press("Tab");
  await expect(page.locator("#map")).toHaveAttribute("data-view", "world");
});

test("layer toggles hide zones on the map; the zone list stays as the text alternative", async ({ page }) => {
  await open(page);
  await expect(page.locator("#map")).toHaveAttribute("data-zones", /windows/);
  await page.locator("#layer-windows").uncheck();
  await expect(page.locator("#map")).not.toHaveAttribute("data-zones", /windows/);
  await expect(page.locator('#zone-list li[data-zone="windows"]')).toBeVisible();
  await page.locator("#layer-windows").check();
  await expect(page.locator("#map")).toHaveAttribute("data-zones", /windows/);
});

test("the type sets the density, and out-of-range numbers are refused with a message", async ({ page }) => {
  await open(page);
  await page.locator('label[for="type-comet"]').click();
  await expect(page.locator("#rho-num")).toHaveValue("1000");
  await expect(page.locator("#rho-help")).toContainText("MPa");
  await page.locator("#d-num").fill("0");
  await page.locator("#d-num").press("Tab");
  await expect(page.locator("#input-error")).toBeVisible();
  await expect(page.locator("#d-num")).toHaveValue("100");
  await page.locator("#lat").fill("95");
  await page.locator("#lat").press("Tab");
  await expect(page.locator("#input-error")).toHaveText(/Latitude must be from −90 to 90/);
  await expect(page.locator("#lat")).toHaveValue("59.35");
  await page.locator("#d-num").fill("250");
  await page.locator("#d-num").press("Tab");
  await expect(page.locator("#input-error")).toBeHidden();
  await expect(page.locator("#d-out")).toHaveText("250 m");
});

test("the distance tool shows the effects at any distance and draws the circle", async ({ page }) => {
  await open(page, { hash: "#s=apophis" });
  await page.locator("#r-num").fill("1000");
  await page.locator("#r-num").press("Tab");
  const dl = page.locator("#dist-effects");
  await expect(dl).toContainText("Earthquake");
  await expect(dl).toContainText(/Mercalli|Not felt/);
  await expect(dl).toContainText(/after \d+ min/);
  await page.locator("#r-range").focus();
  const before = await page.locator("#r-num").inputValue();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#r-num")).not.toHaveValue(before);
});

test("the city table lists Swedish cities by distance with arrival times", async ({ page }) => {
  await open(page, { hash: "#s=siljan" });
  const rows = page.locator("#city-body tr");
  await expect(rows).toHaveCount(15);
  const distances = await rows.locator("td:nth-child(2)").allTextContents();
  const km = distances.map((t) => Number(t.replace(/[^\d]/g, "")));
  expect(km).toEqual([...km].sort((a, b) => a - b));
  const first = rows.first();
  await expect(first.locator("td").nth(3)).toContainText(/Mercalli/);
  await expect(first.locator("td").nth(4)).toContainText(/kPa|MPa/);
  await expect(page.locator("#city-head th")).toHaveText(["City", "Distance", "Worst effect", "Heat", "Earthquake", "Air blast", "Ejecta"]);
});

test("reduced motion: the animation is off and says why", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await expect(page.locator("#play")).toBeDisabled();
  await expect(page.locator("#anim-note")).toHaveText(/reduced motion/);
  await expect(page.locator("#map")).not.toHaveAttribute("data-anim", "playing");
});

test("the animation runs on a clock and pauses while the tab is hidden, without drawing", async ({ page }) => {
  await open(page, { hash: "#s=apophis" });
  await page.locator("#play").click();
  await expect(page.locator("#map")).toHaveAttribute("data-anim", "playing");
  await expect.poll(async () => Number(await page.locator("#map").getAttribute("data-anim-time")), { timeout: 10_000 }).toBeGreaterThan(0);
  await hide(page, true);
  await expect(page.locator("#map")).toHaveAttribute("data-anim", "waiting");
  const time = await page.locator("#map").getAttribute("data-anim-time");
  const drawn = await page.locator("#map").getAttribute("data-drawn");
  await page.waitForTimeout(600);
  expect(await page.locator("#map").getAttribute("data-anim-time")).toBe(time);
  expect(await page.locator("#map").getAttribute("data-drawn")).toBe(drawn);
  await hide(page, false);
  await expect(page.locator("#map")).toHaveAttribute("data-anim", /playing|done/);
  await page.locator("#play").click();
  await expect(page.locator("#map")).toHaveAttribute("data-anim", /paused|done/);
});

test("the animation waits while the map is scrolled off screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await open(page, { hash: "#s=chicxulub" });
  await page.locator("#play").click();
  await expect(page.locator("#map")).toHaveAttribute("data-anim", "playing");
  await page.locator("#about-title").scrollIntoViewIfNeeded();
  await expect(page.locator("#map")).toHaveAttribute("data-anim", "waiting");
  const time = await page.locator("#map").getAttribute("data-anim-time");
  await page.waitForTimeout(500);
  expect(await page.locator("#map").getAttribute("data-anim-time")).toBe(time);
  await page.locator("#map").scrollIntoViewIfNeeded();
  await expect(page.locator("#map")).toHaveAttribute("data-anim", /playing|done/);
});

test("if the map data cannot be read, the page still works and says so", async ({ page }) => {
  await page.route("**/nordic.json*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"countries":[{"code":"SE","rings":[[[0,0],[1,1]]]}],"lakes":[]}' }));
  await open(page);
  await expect(page.locator("html")).toHaveAttribute("data-maps", "failed");
  await expect(page.locator("#notice-text")).toContainText("The map data could not be loaded");
  await expect(page.locator("#map-msg")).toContainText("could not be loaded");
  await expect(page.locator("#summary")).toContainText("Stockholm");
  await page.locator("#preset").selectOption("visby");
  await expect(page.locator("#city-body tr").first()).toHaveAttribute("data-city", "visby");
});

test("learn more: every section has sources; the crater table and the model checks are filled in", async ({ page }) => {
  await open(page);
  const items = page.locator("#learn .learn-item");
  await expect(items).toHaveCount(6);
  for (let i = 0; i < 6; i += 1) await expect(items.nth(i).locator(".sources li").first()).toBeVisible();
  await expect(page.locator("table.craters tbody tr")).toHaveCount(8);
  await expect(page.locator('table.craters tr[data-crater="siljan"]')).toContainText("52 km");
  await expect(page.locator("#about .checks li")).toHaveCount(6);
  await expect(page.locator("#about .checks")).toContainText(/Meteor Crater \(Barringer\): model crater 1\.\d+ km; observed about 1\.2 km\./);
  await expect(page.locator("#learn-defence")).toContainText("November 2026");
  await expect(page.locator("#learn-defence")).toContainText("September 2027");
  await expect(page.locator("#about")).toContainText("no estimates of deaths or injuries");
});

test("the play button keeps its size when its label changes, in both languages", async ({ page }) => {
  await open(page, { lang: "sv" });
  for (const lang of ["sv", "en"]) {
    await page.locator(`button[data-lang="${lang}"]`).click();
    const play = page.locator("#play");
    const before = await play.boundingBox();
    await play.click();
    await expect(page.locator("#map")).toHaveAttribute("data-anim", /playing|waiting/);
    const during = await play.boundingBox();
    expect(during.width).toBe(before.width);
    expect(during.x).toBe(before.x);
    await play.click();
    await expect(page.locator("#map")).toHaveAttribute("data-anim", /paused|done/);
    expect((await play.boundingBox()).width).toBe(before.width);
  }
});

test("dragging a slider updates the results at once and the address bar once it stops", async ({ page }) => {
  await open(page);
  const slider = page.locator("#d-range");
  await slider.focus();
  for (let i = 0; i < 60; i += 1) await page.keyboard.press("ArrowRight");
  await expect(page.locator("#d-out")).not.toHaveText("100 m");
  const value = await page.locator("#d-num").inputValue();
  await expect.poll(() => new URL(page.url()).hash).toContain(`d=${value}`);
});
