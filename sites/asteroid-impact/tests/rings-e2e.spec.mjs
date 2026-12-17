// Browser tests of version 2: ring detail (all levels, categories, single levels), the legend's
// highlight, the damage levels table and the energy ladder, the close-up with zoom and "Fit rings",
// probe mode by mouse, touch and keyboard, the animation lighting the rings, and old share links.
import { capArea, ringLevels } from "../effects.js";
import * as F from "../format.js";
import { countWithin, distance } from "../geo.js";
import { ladderRows } from "../ladder.js";
import { computeImpact } from "../physics.js";
import { CITIES } from "../places.js";
import { fitKm } from "../rings.js";
import { PAGE, expect, open, snapshot, test } from "./helpers.mjs";

const KM1 = "#type=stony&d=1000&p=stockholm";
const ringCount = async (page) => ((await page.locator("#map").getAttribute("data-rings")) || "").split(" ").filter(Boolean).length;

/** Clicks the Nordic map at a longitude/latitude. */
async function clickNordic(page, lon, lat) {
  await page.locator("#map").scrollIntoViewIfNeeded();
  const box = await page.locator("#map").boundingBox();
  await page.mouse.click(box.x + ((lon - 3) / 30) * box.width, box.y + ((71.5 - lat) / 18.5) * box.height);
}

test("ring detail: all levels, a whole category and a single level switch the rings; the link keeps them", async ({ page }) => {
  await open(page, { hash: `${KM1}&map=nordic` });
  const map = page.locator("#map");
  await expect(map).toHaveAttribute("data-zones", "shaking windows collapse burns fireball crater");
  await page.locator("#rings-all").click();
  await expect(page.locator("#rings-all")).toHaveAttribute("aria-pressed", "true");
  // 40 levels, of which three do not occur for this impact (a cavity in water, Mercalli X–XI and X–XII).
  await expect.poll(() => ringCount(page)).toBe(37);
  await expect(map).toHaveAttribute("data-zones", "");
  await expect(map).toHaveAttribute("data-view", "nordic");
  await expect(map).toHaveAttribute("data-labels", /\S/);
  await expect(page.locator("#legend .zone-item").first()).toBeHidden();
  await expect(page.locator("#layer-cities")).toBeVisible();
  await expect(page.locator('#levels li[data-level="crater-cavity"]')).toContainText("Does not occur: only for impacts into water.");
  await expect(page.locator("#lv-crater-cavity")).toBeDisabled();
  await page.locator("#cat-blast").uncheck();
  await expect(map).not.toHaveAttribute("data-rings", /blast-/);
  await expect.poll(() => ringCount(page)).toBe(23);
  await expect(page.locator("#lv-blast-windows")).toBeDisabled();
  await page.locator("#lv-quake-m2").uncheck();
  await expect(map).not.toHaveAttribute("data-rings", /quake-m2/);
  await expect(map).toHaveAttribute("data-rings", /quake-m3/);
  await expect(page.locator("#ring-note")).toHaveText(/^22 rings on the map, from 5\.11 km to [\d,]+ km from the impact\./);
  await expect.poll(() => new URL(page.url()).hash).toContain("map=nordic&rings=all&cats=crater.heat.quake.ejecta");
  await page.locator("#cat-blast").check();
  await expect(map).toHaveAttribute("data-rings", /blast-trees30/);
  await page.locator("#rings-main").click();
  await expect(map).toHaveAttribute("data-zones", "shaking windows collapse burns fireball crater");
  await expect(page.locator("#levels")).toBeHidden();
});

test("pointing at or focusing a legend row highlights its ring and dims the others", async ({ page }) => {
  await open(page, { hash: `${KM1}&map=nordic&rings=all` });
  const map = page.locator("#map");
  await page.locator('#levels li[data-level="blast-windows"]').hover();
  await expect(map).toHaveAttribute("data-highlight", "blast-windows");
  // The highlighted ring keeps its label first.
  await expect(map).toHaveAttribute("data-labels", /^blast-windows/);
  await page.mouse.move(1, 1);
  await expect(map).toHaveAttribute("data-highlight", "");
  await page.locator("#lv-heat-burns3").focus();
  await expect(map).toHaveAttribute("data-highlight", "heat-burns3");
  await page.locator("#lv-heat-burns3").blur();
  await expect(map).toHaveAttribute("data-highlight", "");
  await page.locator("#rings-main").click();
  await page.locator('#legend li[data-legend="windows"]').hover();
  await expect(map).toHaveAttribute("data-highlight", "windows");
});

test("the damage levels table and the energy ladder for a 1 km stony asteroid on Stockholm", async ({ page }) => {
  await open(page, { hash: KM1 });
  const res = computeImpact({ diameter: 1000, density: 3000, speed: 17, angle: 45, target: "crystalline" });
  const levels = Object.fromEntries(ringLevels(res).map((l) => [l.id, l]));
  const rows = page.locator("#level-body tr");
  await expect(rows).toHaveCount(40);
  await expect(page.locator("#level-head th")).toHaveText(["Kind", "What happens", "Threshold", "Radius", "Area", "Arrives after", "Swedish cities inside"]);
  await expect(rows.first()).toHaveAttribute("data-level", "crater-transient");
  await expect(rows.last()).toHaveAttribute("data-status", "none");
  const cells = (id) => page.locator(`#level-body tr[data-level="${id}"] td`);
  // Category, threshold, radius, area, arrival, cities (the "what happens" cell is the row header).
  const w = levels["blast-windows"];
  await expect(cells("blast-windows")).toHaveText(["Air blast", "6.9 kPa", "442 km", F.area(capArea(w.radius), "en"), "22 min", `${countWithin([18.1, 59.35], w.radius, CITIES)} of 15`]);
  await expect(page.locator('#level-body tr[data-level="blast-windows"] th')).toHaveText("Glass windows shatter");
  await expect(cells("blast-trees30").nth(1)).toHaveText("wind 40 m/s (18.2 kPa)");
  await expect(cells("quake-m6").nth(1)).toHaveText("effective magnitude 6");
  await expect(cells("ejecta-e1mm").nth(1)).toHaveText("1 mm thick");
  await expect(cells("heat-burns3").nth(4)).toHaveText(`strongest after ${F.duration(res.fireball.peakTime, "en", { ms: "ms", s: "s" })}`);
  await expect(page.locator('#level-body tr[data-level="crater-cavity"] th')).toContainText("Does not occur: only for impacts into water.");
  // Sorted by radius.
  const radii = await page.locator('#level-body tr[data-status="ok"] td:nth-child(4)').allTextContents();
  const metres = radii.map((t) => Number(t.replace(/[^\d.]/g, "")) * (t.endsWith(" km") ? 1000 : 1));
  expect(metres).toEqual([...metres].sort((a, b) => a - b));
  await expect(page.locator("#levels-sources li")).toHaveCount(3);
  // The ladder: every reference event in order of energy, with this impact among them.
  const order = ladderRows(res.energyMt).map((r) => r.id);
  expect(await page.locator("#ladder li").evaluateAll((els) => els.map((e) => e.dataset.ladder))).toEqual(order);
  await expect(page.locator('#ladder li[data-ladder="this"]')).toContainText("This impact: 54,000 megatons of TNT");
  await expect(page.locator('#ladder li[data-ladder="chelyabinsk"]')).toContainText("400–600 kilotons of TNT (500 ± 100 kilotons)");
  await expect(page.locator('#ladder li[data-ladder="chicxulub"]')).toContainText("24 million megatons of TNT");
  await expect(page.locator("#ladder-sources a")).toHaveCount(7);
});

test("close-up: zoom buttons, + and − on the map, fit the rings; a click moves the impact but not the map", async ({ page }) => {
  await open(page, { hash: "#s=yr4" });
  const map = page.locator("#map");
  await page.locator("#view-close").click();
  await expect(map).toHaveAttribute("data-view", "close");
  await expect(page.locator("#zoom-bar")).toBeVisible();
  const windows = (await snapshot(page)).zones.windows;
  await expect(map).toHaveAttribute("data-zoom", String(fitKm(windows)));
  await expect(map).toHaveAttribute("data-scale", /^\d/);
  const fitted = fitKm(windows);
  await page.locator("#zoom-in").click();
  await expect(map).toHaveAttribute("data-zoom", String(fitted / 2));
  await map.focus();
  await page.keyboard.press("-");
  await expect(map).toHaveAttribute("data-zoom", String(fitted));
  await page.keyboard.press("+");
  await page.keyboard.press("+");
  await expect(map).toHaveAttribute("data-zoom", String(fitted / 4));
  await expect(page.locator("#zoom-state")).toContainText(`${fitted / 4} km from the centre to each edge`);
  await expect.poll(() => new URL(page.url()).hash).toContain(`map=close&z=${fitted / 4}`);
  const before = await snapshot(page);
  const box = await map.boundingBox();
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.5);
  await expect.poll(async () => (await snapshot(page)).lon).toBeGreaterThan(before.lon);
  const after = await snapshot(page);
  expect(after.close).toEqual(before.close);
  await expect(map).toHaveAttribute("data-view", "close");
  await page.locator("#zoom-fit").click();
  await expect.poll(async () => (await snapshot(page)).close.centre).toEqual([after.lon, after.lat]);
  await expect(map).toHaveAttribute("data-zoom", String(fitKm((await snapshot(page)).zones.windows)));
});

test("probe mode by mouse and keyboard: the effects at a point and the rings it is inside", async ({ page }) => {
  await open(page, { hash: KM1 });
  await expect(page.locator("#map")).toHaveAttribute("data-view", "nordic");
  await expect(page.locator("#map-auto")).toBeChecked();
  await page.locator("#click-probe").click();
  await expect(page.locator("#click-probe")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#probe-where")).toContainText("Click or tap the map");
  await clickNordic(page, 17.64, 59.86); // Uppsala
  await expect(page.locator("#probe-where")).toContainText("km from the impact");
  let snap = await snapshot(page);
  expect([snap.lon, snap.lat]).toEqual([18.1, 59.35]); // the impact stays
  expect(distance(snap.probe, [17.64, 59.86])).toBeLessThan(15e3);
  const d = distance([18.1, 59.35], snap.probe);
  await expect(page.locator("#r-num")).toHaveValue(String(Math.round(d / 100) / 10));
  await expect(page.locator("#probe-effects")).toContainText(/Air blast\d/);
  await expect(page.locator('#probe-inside li[data-cat="blast"]')).toContainText("Glass windows shatter");
  await expect(page.locator('#probe-inside li[data-cat="heat"]')).toContainText("First-degree burns on bare skin");
  await expect(page.locator('#probe-inside li[data-cat="crater"]')).toHaveCount(0);
  await expect(page.locator("#map")).toHaveAttribute("data-probe", /^17\.\d+,59\.\d+$/);
  // Keyboard: the arrow keys move a cursor from the marked point, Enter marks the cursor.
  const start = snap.probe;
  await page.locator("#map").focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await snapshot(page)).probe[0]).toBeCloseTo(start[0] + 1, 6);
  snap = await snapshot(page);
  expect(snap.probe[1]).toBeCloseTo(start[1] + 0.2, 6);
  expect([snap.lon, snap.lat]).toEqual([18.1, 59.35]);
  await page.locator("#probe-remove").click();
  await expect(page.locator("#probe-where")).toContainText("Click or tap the map");
  await expect(page.locator("#map")).toHaveAttribute("data-probe", "");
  // Back to moving the impact: a click moves it again.
  await page.locator("#click-move").click();
  await expect(page.locator("#probe")).toBeHidden();
  await clickNordic(page, 15, 62);
  await expect.poll(async () => (await snapshot(page)).lat).toBeCloseTo(62, 0);
  // A click on the map is not a click on a map tab: automatic switching stays on.
  await expect(page.locator("#map-auto")).toBeChecked();
  await expect(page.locator("#map")).not.toHaveAttribute("aria-pressed", /./);
});

test.describe("on a touch phone", () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  test("a tap marks a point in the close-up, in Swedish; nothing scrolls sideways and targets stay large", async ({ page }) => {
    await open(page, { hash: `${KM1}&rings=all&map=close&z=400`, lang: "sv" });
    await page.locator("#click-probe").tap();
    const box = await page.locator("#map").boundingBox();
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.2);
    await expect(page.locator("#probe-where")).toContainText("från nedslaget");
    const snap = await snapshot(page);
    // 30 % of the way from the centre to the top edge: about 0.3 × 400 km north.
    const d = distance([18.1, 59.35], snap.probe);
    expect(Math.abs(d - 0.6 * 400e3)).toBeLessThan(10e3);
    expect(snap.probe[1]).toBeGreaterThan(59.35);
    await expect(page.locator("#level-head th").first()).toHaveText("Slag");
    await expect(page.locator('#probe-inside li[data-cat="quake"]')).toContainText("Jordskalv");
    const layout = await page.evaluate(() => {
      const small = [];
      for (const el of document.querySelectorAll("button, input, select, summary")) {
        const r = el.getBoundingClientRect();
        if (el.disabled || !r.width || el.closest("[hidden]")) continue;
        let { width, height } = r;
        const label = el.closest("label");
        if (label && el.matches("input[type=checkbox], input[type=radio]")) {
          width = Math.max(width, label.getBoundingClientRect().width);
          height = Math.max(height, label.getBoundingClientRect().height);
        }
        if (width < 43.5 || height < 43.5) small.push(`${el.id || el.tagName} ${Math.round(width)}x${Math.round(height)}`);
      }
      return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, small };
    });
    expect(layout).toEqual({ overflow: 0, small: [] });
  });
});

test("the animation lights up the rings its fronts have reached; with reduced motion all stays still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, { hash: `${KM1}&map=nordic&rings=all` });
  const map = page.locator("#map");
  await expect(page.locator("#play")).toBeDisabled();
  await expect.poll(() => ringCount(page)).toBe(37);
  await expect(map).toHaveAttribute("data-lit", "");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-maps", "ready");
  await page.locator("#play").click();
  await expect(map).toHaveAttribute("data-anim", "playing");
  // Some rings lit, others not yet: the blast front is on its way out.
  await expect.poll(async () => {
    const lit = Number((await map.getAttribute("data-lit")) || 0);
    return lit > 0 && lit < 37;
  }, { timeout: 10_000 }).toBe(true);
  await page.locator("#play").click();
  await expect(map).toHaveAttribute("data-anim", /paused|done/);
});

test("a link without view options shows their defaults, whatever the previous link set", async ({ page }) => {
  const map = page.locator("#map");
  const zoomOf = async () => Number(await map.getAttribute("data-zoom"));
  // Categories: blast only, then a link with "all levels" and no categories means all of them.
  await open(page, { hash: `${KM1}&rings=all&cats=blast` });
  await expect(page.locator("#cat-heat")).not.toBeChecked();
  await page.goto(`${PAGE}${KM1}&rings=all`);
  for (const cat of ["crater", "heat", "blast", "quake", "ejecta"]) await expect(page.locator(`#cat-${cat}`), cat).toBeChecked();
  // Ring detail: a link without "rings" is the main zones.
  await page.goto(`${PAGE}${KM1}&map=nordic`);
  await expect(page.locator("#rings-main")).toHaveAttribute("aria-pressed", "true");
  // Map: a link without "map" switches automatically again.
  await page.goto(`${PAGE}${KM1}`);
  await expect(page.locator("#map-auto")).toBeChecked();
  // Zoom: a close-up link without "z" fits the rings, the same as opening it fresh.
  await page.goto(`${PAGE}${KM1}&map=close&z=1`);
  await expect(map).toHaveAttribute("data-zoom", "1");
  // The view is already the close-up, so wait for the zoom itself to change.
  await page.goto(`${PAGE}${KM1}&map=close`);
  await expect.poll(zoomOf).not.toBe(1);
  const followed = await zoomOf();
  await page.reload();
  await expect(map).toHaveAttribute("data-view", "close");
  await expect.poll(zoomOf).toBe(followed);
  // A value that is present but invalid still keeps the current one (and is reported).
  await page.goto(`${PAGE}${KM1}&rings=all&cats=blast`);
  await page.goto(`${PAGE}${KM1}&rings=all&cats=lava`);
  await expect(page.locator("#notice-text")).toContainText("cats");
  await expect(page.locator("#cat-heat")).not.toBeChecked();
  await expect(page.locator("#cat-blast")).toBeChecked();
});

test("old share links still load; the new link keys are checked", async ({ page }) => {
  // A link made by version 1: the six main zones on the world map, every value used.
  await open(page, { hash: "#type=iron&d=40&rho=8000&v=20&a=45&lat=35.03&lon=-111.02&t=sedimentary&r=250&map=world" });
  const map = page.locator("#map");
  await expect(map).toHaveAttribute("data-view", "world");
  await expect(map).toHaveAttribute("data-zones", /windows/);
  await expect(page.locator("#rings-main")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#notice")).toBeHidden();
  await expect(page.locator("#r-num")).toHaveValue("250");
  await expect(page.locator("#summary")).toContainText("A 40 m iron asteroid hits");
  // A version-2 link.
  await page.goto(`${PAGE}#s=yr4&rings=all&cats=blast&map=close&z=50`);
  await expect(map).toHaveAttribute("data-view", "close");
  await expect(map).toHaveAttribute("data-zoom", "50");
  await expect.poll(async () => ((await map.getAttribute("data-rings")) || "").split(" ").every((id) => id.startsWith("blast-"))).toBe(true);
  await expect(page.locator("#cat-heat")).not.toBeChecked();
  await expect(page.locator('[data-scenario="yr4"]')).toHaveAttribute("aria-pressed", "true");
  // Invalid new values are ignored and reported; valid ones are used.
  await page.goto(`${PAGE}#rings=most&cats=heat.lava&z=0&map=zoom&d=200`);
  await expect(page.locator("#notice-text")).toHaveText("Some values in the link were not valid and were ignored (rings, cats, z, map).");
  await expect(page.locator("#d-num")).toHaveValue("200");
  await expect(map).toHaveAttribute("data-view", "close");
});
