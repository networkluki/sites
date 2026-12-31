import { colours, expect, hud, k, NS, open, run, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");

test("the first line is won by setting the switch in time", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(say(page)).toContainText("press Run");
  await expect(k(page, "press-1")).toContainText("upwards");
  await run(page, 480);
  await k(page, "press-1").click();
  await expect(k(page, "press-1")).toContainText("downwards");
  await run(page, 840);
  await k(page, "press-1").click();
  await run(page, 360);
  await k(page, "press-1").click();
  await run(page, 1200);
  await expect(say(page)).toContainText("All 5 trains arrived");
  expect(await state(page)).toMatchObject({ over: "won", best: { fork: 3 } });
  await expect(k(page, "level-fork").locator(".stars")).toHaveText("★★★");
  expect(await colours(page)).toBeGreaterThan(20);
  await page.locator("#next").click();
  expect(await state(page)).toMatchObject({ level: "three", time: 0 });
  await page.reload();
  expect(await state(page)).toMatchObject({ level: "three", best: { fork: 3 } });
});

test("the wrong station and the collision are explained", async ({ page }) => {
  await open(page);
  await run(page, 2400);
  await expect(say(page)).toContainText("The train to B came to A");
  await k(page, "level-cross").click();
  await k(page, "press-1").click();
  await k(page, "press-2").click();
  await run(page, 2400);
  await expect(say(page)).toContainText("Two trains collided");
  await expect(k(page, "press-1")).toBeDisabled();
  await k(page, "play").click();
  await expect(k(page, "press-1")).toBeEnabled();
});

test("the computer controls the traffic but earns no stars", async ({ page }) => {
  await open(page, { url: "?level=single" });
  await k(page, "computer").check();
  await expect(k(page, "press-1")).toBeDisabled();
  await run(page, 600);
  await expect(say(page)).toHaveText("The computer is in charge.");
  await run(page, 3600);
  expect(await state(page)).toMatchObject({ over: "won", done: 6, best: {} });
  await expect(page.locator("#got")).toHaveText("☆☆☆");
  await expect(page.locator("#got-text")).toContainText("Try it yourself");
});

test("switches and signals answer in the picture and to the number keys", async ({ page }) => {
  await open(page, { url: "?level=knot" });
  const box = await page.locator("#canvas").boundingBox();
  const s = Math.min(box.width / 41, box.height / 21);
  await page.locator("#canvas").click({ position: { x: (box.width - 40 * s) / 2 + 24 * s, y: (box.height - 20 * s) / 2 + 10 * s } });
  expect((await state(page)).set).toEqual({ m: 0, s: 1 });
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  expect((await state(page)).green).toEqual({ g: true, h: true });
  await k(page, "speed").focus();
  await page.keyboard.press("1");
  expect((await state(page)).green).toEqual({ g: true, h: true });
});

test("the clock runs the trains and the list tells what comes", async ({ page }) => {
  await open(page, { url: "?level=pass" });
  await expect(page.locator("#table li").nth(1)).toHaveText("O comes in 5 s, fast");
  await k(page, "speed").selectOption("2");
  await k(page, "play").click();
  await expect(hud(page, "here")).toContainText("4 more to come");
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Run");
});

test("saved values are checked", async ({ page }) => {
  await open(page, { url: "?level=constructor", local: { [`${NS}stars.fork`]: "9", [`${NS}stars.three`]: "2" } });
  expect(await state(page)).toMatchObject({ level: "fork", best: { three: 2 } });
});
