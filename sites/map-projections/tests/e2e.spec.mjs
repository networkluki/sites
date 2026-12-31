import { colours, expect, hud, k, NS, open, run, set, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");
const at = async (page, lon, lat) => {
  const box = await page.locator("#canvas").boundingBox();
  const [x, y] = await page.evaluate(([a, b]) => window.__site.find(a, b), [lon, lat]);
  return [box.x + x, box.y + y];
};

test("Greenland shrinks when it is dragged to the equator", async ({ page }) => {
  await open(page);
  await expect(say(page)).toContainText("times too large here, as if it were 36 million km²");
  await page.locator("#canvas").scrollIntoViewIfNeeded();
  await page.mouse.move(...await at(page, -40, 72));
  await page.mouse.down();
  await page.mouse.move(...await at(page, -20, 40), { steps: 5 });
  await page.mouse.move(...await at(page, 20, 0), { steps: 5 });
  await page.mouse.up();
  await expect(say(page)).toContainText("Greenland has the right size here");
  await expect(page.locator("#goal-greenland")).toHaveClass("done");
  await k(page, "home").click();
  expect((await state(page)).moved).toEqual({});
  await expect(k(page, "home")).toBeDisabled();
  expect(await colours(page)).toBeGreaterThan(8);
});

test("maps turn into each other, and the chosen one is remembered", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await k(page, "map-equal").click();
  await run(page, 30);
  const half = (await state(page)).t;
  expect(half).toBeGreaterThan(0);
  expect(half).toBeLessThan(1);
  await run(page, 60);
  expect((await state(page)).t).toBe(1);
  await expect(hud(page, "looks")).toContainText("1.00 ×");
  await expect(page.locator("#row-equal")).toHaveClass("now");
  await expect(page.locator("#row-equal td").first()).toHaveText("0%");
  await page.reload();
  expect(await state(page)).toMatchObject({ map: "equal", goals: ["size"] });
});

test("a country can be chosen and moved without a pointer", async ({ page }) => {
  await open(page);
  await k(page, "country").selectOption({ label: "Sweden" });
  await expect(hud(page, "real")).toContainText("450,000 km²");
  await expect(hud(page, "place")).toContainText("63° north");
  await set(page, "lat", "0");
  await set(page, "lon", "-60");
  expect((await state(page)).moved.SE).toEqual([-60, 0]);
  await expect(hud(page, "place")).toContainText("60° west");
});

test("the shortest way becomes straight from the middle of the right map", async ({ page }) => {
  await open(page);
  await k(page, "route").check();
  await expect(page.locator("#way")).toContainText("km longer");
  await k(page, "map-azimuth").click();
  await set(page, "clon", "18");
  await set(page, "clat", "59");
  await expect(page.locator("#way")).toContainText("just as short");
  await expect(page.locator("#goal-route")).toHaveClass("done");
  await k(page, "map-globe").click();
  await set(page, "clon", "60");
  await set(page, "clat", "0"); // Los Angeles is now on the far side
  await expect(page.locator("#way")).toContainText("leaves the map");
});

test("the sea can be dragged to put another place in the middle", async ({ page }) => {
  await open(page);
  await k(page, "map-globe").click();
  await page.locator("#canvas").scrollIntoViewIfNeeded();
  await page.mouse.move(...await at(page, -20, -20));
  await page.mouse.down();
  await page.mouse.move(...await at(page, 20, -20), { steps: 5 });
  await page.mouse.up();
  expect((await state(page)).centre[0]).toBeLessThan(-25);
  await k(page, "country").selectOption({ label: "Australia" });
  await expect(say(page)).toContainText("on the other side of the Earth");
  await k(page, "here").click();
  await expect(page.locator("#goal-middle")).toHaveClass("done");
  await k(page, "zero").click();
  expect((await state(page)).centre).toEqual([0, 0]);
});

test("circles stay round only on Mercator", async ({ page }) => {
  await open(page, { local: { [`${NS}map`]: "robinson" } });
  await k(page, "circles").check();
  await expect(page.locator("#goal-round")).not.toHaveClass("done");
  await k(page, "map-mercator").click();
  await expect(page.locator("#goal-round")).toHaveClass("done");
});

test("odd saved values are ignored", async ({ page }) => {
  await open(page, { local: { [`${NS}map`]: "constructor", [`${NS}goals`]: "moon,round" } });
  expect(await state(page)).toMatchObject({ map: "mercator", goals: ["round"] });
});

test("a finger chooses first and drags afterwards", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await open(page);
  await page.locator("#canvas").scrollIntoViewIfNeeded();
  await page.touchscreen.tap(...await at(page, -55, -10));
  expect(await state(page)).toMatchObject({ chosen: "BR", moved: {} });
  await context.close();
});
