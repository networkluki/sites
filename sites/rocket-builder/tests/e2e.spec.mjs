import { colours, expect, hud, k, NS, open, run, set, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");

test("the first mission is flown and won, and the next one opens", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(say(page)).toHaveText("Ready for launch.");
  expect((await state(page)).time).toBe(0);
  await run(page, 200);
  expect((await state(page)).height).toBeGreaterThan(500);
  await expect(k(page, "play")).toHaveText("Continue");
  await run(page, 3000);
  await expect(say(page)).toContainText("You reached space");
  await expect(hud(page, "height")).toContainText("in space");
  await expect(page.locator("#result")).toBeVisible();
  await expect(k(page, "mission-space").locator(".stars")).toHaveText("★☆☆");
  expect(await colours(page)).toBeGreaterThan(8);
  await page.locator("#next").click();
  expect(await state(page)).toMatchObject({ mission: "orbit", time: 0, best: { space: 1 } });
  await page.reload();
  expect(await state(page)).toMatchObject({ mission: "orbit", best: { space: 1 } });
});

test("one stage is not enough, a second one is", async ({ page }) => {
  await open(page, { url: "?mission=orbit" });
  await expect(say(page)).toContainText("The rocket can gain 8,615 m/s");
  await run(page, 6000);
  await expect(say(page)).toContainText("The fuel ran out too early");
  await k(page, "preset-little").click();
  await expect(page.locator(".part")).toHaveCount(2);
  expect((await state(page)).time).toBe(0);
  await run(page, 6000);
  await expect(say(page)).toContainText("In orbit between");
  await expect(page.locator("#got")).toHaveText("★★☆");
});

test("the workshop changes the rocket and the sums", async ({ page }) => {
  await open(page, { url: "?mission=orbit" });
  await set(page, "engines-0", 1);
  await expect(say(page)).toContainText("cannot lift the rocket");
  await run(page, 200);
  await expect(say(page)).toContainText("The rocket stays put");
  await k(page, "add").click();
  await k(page, "add").click();
  await k(page, "add").click();
  await expect(page.locator(".part")).toHaveCount(4);
  await expect(k(page, "add")).toBeDisabled();
  await k(page, "drop-0").click();
  await k(page, "engine-0").selectOption("hydrogen");
  await expect(page.locator("#about-0")).toContainText("most speed per kilo");
  expect((await state(page)).rocket.stages).toEqual([{ engine: "hydrogen", engines: 1, fuel: 5 }, { engine: "vacuum", engines: 1, fuel: 5 }, { engine: "vacuum", engines: 1, fuel: 5 }]);
  await page.reload();
  await expect(page.locator(".part")).toHaveCount(3);
});

test("without the autopilot the rocket goes where it is pointed", async ({ page }) => {
  await open(page);
  await expect(k(page, "tilt-right")).toBeDisabled();
  await k(page, "auto").uncheck();
  await run(page, 60);
  await k(page, "tilt-right").click();
  await page.locator("#canvas").focus();
  await page.keyboard.press("ArrowRight");
  expect((await state(page)).angle).toBeCloseTo((80 * Math.PI) / 180, 5);
  await page.keyboard.press("ArrowLeft");
  expect((await state(page)).angle).toBeCloseTo((85 * Math.PI) / 180, 5);
  await k(page, "auto").check();
  await run(page, 6);
  expect((await state(page)).angle).not.toBeCloseTo((85 * Math.PI) / 180, 3);
});

test("the clock flies by itself and can be paused", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await k(page, "speed").selectOption("5");
  await k(page, "play").click();
  await expect.poll(async () => (await state(page)).height).toBeGreaterThan(2000);
  await k(page, "play").click();
  const { time } = await state(page);
  await expect(k(page, "play")).toHaveText("Continue");
  expect((await state(page)).time).toBe(time);
  await k(page, "restart").click();
  expect(await state(page)).toMatchObject({ time: 0, stage: 0 });
});

test("a broken saved rocket is not used", async ({ page }) => {
  await open(page, { url: "?mission=space", local: { [`${NS}rocket.space`]: "{\"stages\":[{\"engine\":\"constructor\",\"engines\":1,\"fuel\":5}]}", [`${NS}stars.space`]: "7" } });
  expect(await state(page)).toMatchObject({ rocket: { stages: [{ engine: "small", engines: 1, fuel: 40 }] }, best: {} });
});
