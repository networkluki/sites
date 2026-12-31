import { colours, expect, hud, k, NS, open, run, set, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");

test("the engine is drawn in 3D and goes through its strokes", async ({ page }) => {
  await open(page);
  expect(await state(page)).toMatchObject({ kind: "petrol", gl: true, stroke: "power" });
  await expect.poll(() => colours(page)).toBeGreaterThan(200);
  await set(page, "deg", 100);
  await expect(say(page)).toContainText("draws in air");
  await expect(page.locator("#strokes [aria-current]")).toHaveText("1. Intake");
  await run(page, 60); // one second: 2000 rpm, 60 times slower, is 200 degrees
  expect((await state(page)).deg).toBeCloseTo(300, 0);
  await expect(page.locator("#strokes [aria-current]")).toHaveText("2. Compression");
});

test("speed, pedal and compression change the gauges", async ({ page }) => {
  await open(page);
  await set(page, "gas", 1);
  await set(page, "rpm", 6500);
  await expect(hud(page, "power")).toContainText("kW");
  expect((await state(page)).power).toBeGreaterThan(100);
  await expect(page.locator("#goal-pulse")).toHaveClass("done");
  await set(page, "rpm", 3000);
  await set(page, "ratio", 14);
  await expect(say(page)).toContainText("knocking");
  await set(page, "rpm", 12000);
  expect((await state(page)).rpm).toBe(6500);
});

test("the diesel stays cold with little compression", async ({ page }) => {
  await open(page, { url: "?engine=diesel" });
  await set(page, "ratio", 11);
  await expect(say(page)).toContainText("not enough for the diesel to light");
  expect((await state(page)).torque).toBeLessThan(0);
  await expect(page.locator("#share-moves")).toHaveText("0%");
});

test("the electric motor has full force from standstill", async ({ page }) => {
  await open(page);
  await k(page, "kind-electric").click();
  await expect(k(page, "ratio")).toBeHidden();
  await expect(page.locator("#strokes")).toBeHidden();
  await set(page, "gas", 1);
  await set(page, "rpm", 0);
  await expect(hud(page, "torque")).toContainText("310 Nm");
  await expect(page.locator("#goal-low")).toHaveClass("done");
  await page.reload();
  expect(await state(page)).toMatchObject({ kind: "electric", goals: ["low"] });
});

test("the view turns by buttons and by dragging, and goes back", async ({ page }) => {
  await open(page);
  const { look } = await state(page);
  await k(page, "look-left").click();
  await k(page, "look-near").click();
  const now = (await state(page)).look;
  expect(now.yaw).toBeLessThan(look.yaw);
  expect(now.zoom).toBeGreaterThan(look.zoom);
  await page.locator("#view").evaluate((el) => el.scrollIntoView({ block: "center" }));
  const box = await page.locator("#view").boundingBox();
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 130);
  await page.mouse.up();
  expect((await state(page)).look.yaw).toBeLessThan(now.yaw);
  await k(page, "look-home").click();
  expect((await state(page)).look).toEqual(look);
});

test("without WebGL the numbers and charts still work", async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function get(kind, ...rest) {
      return kind === "webgl" ? null : real.call(this, kind, ...rest);
    };
  });
  await open(page);
  await expect(page.locator("#nogl")).toBeVisible();
  await set(page, "rpm", 4000);
  await expect(hud(page, "torque")).toContainText("Nm");
  expect(await colours(page, "pull")).toBeGreaterThan(5);
});

test("the engine starts by itself only when motion is welcome", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(k(page, "play")).toHaveText("Pause");
});

test("saved values are checked", async ({ page }) => {
  await open(page, { url: "?engine=constructor", local: { [`${NS}kind`]: "steam", [`${NS}goals`]: "low,moon" } });
  expect(await state(page)).toMatchObject({ kind: "petrol", goals: ["low"] });
});
