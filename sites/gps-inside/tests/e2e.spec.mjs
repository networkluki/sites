import { colours, expect, hud, k, NS, open, run, set, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");

test("two rings are enough only when the clock is right", async ({ page }) => {
  await open(page);
  await expect(say(page)).toContainText("Good!");
  await expect(page.locator("#goal-two")).toHaveClass("done");
  await set(page, "clock", "1");
  await expect(say(page)).toContainText("The phone's clock makes the position");
  await k(page, "is-solve").check();
  await expect(say(page)).toHaveText("Two rings are only enough if the clock is exactly right. Now 3 are needed.");
  await k(page, "add").click();
  await expect(say(page)).toContainText("Good!");
  expect((await state(page)).goals).toEqual(["two", "clock"]);
  expect(await colours(page)).toBeGreaterThan(8);
});

test("a satellite can be dragged across the sky", async ({ page }) => {
  await open(page);
  await k(page, "case-shape").click();
  await expect(say(page)).toContainText("too close together");
  const canvas = page.locator("#canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  // The slice is at the left: its middle and scale follow from the size of the canvas.
  const side = Math.min(box.height, box.width * 0.54);
  const at = (deg) => {
    const r = side / 2 / 1.13;
    return [box.x + side / 2 + r * Math.sin((deg * Math.PI) / 180), box.y + box.height / 2 - r * Math.cos((deg * Math.PI) / 180)];
  };
  await page.mouse.move(...at(4));
  await page.mouse.down();
  await page.mouse.move(...at(-20), { steps: 4 });
  await page.mouse.move(...at(-55), { steps: 4 });
  await page.mouse.up();
  expect((await state(page)).sats[0]).toBeGreaterThan(-58);
  expect((await state(page)).sats[0]).toBeLessThan(-52);
  await expect(say(page)).toContainText("Good!");
});

test("without relativity the place drifts away while time passes", async ({ page }) => {
  await open(page);
  await k(page, "case-time").click();
  await run(page, 720);
  await expect(hud(page, "days")).toContainText("1.0");
  await expect(say(page)).toContainText("because the clocks of the satellites do not agree");
  await expect(page.locator("#drift")).toContainText("38.6 µs");
  await k(page, "is-solve").check();
  await expect(say(page)).toContainText("All the clocks have drifted equally");
  await expect(hud(page, "time")).toContainText("-38.6 µs");
  await k(page, "is-mixed").check();
  await expect(page.locator("#goal-time")).toHaveClass("done");
  await k(page, "is-speed").check();
  await k(page, "is-gravity").check();
  await expect(say(page)).toContainText("Good!");
});

test("in the city the bounces spoil the place until better satellites are chosen", async ({ page }) => {
  await open(page);
  await k(page, "case-city").click();
  await expect(say(page)).toContainText("bounced off a wall");
  await k(page, "is-echo").uncheck();
  await expect(page.locator("#why-0")).toHaveText("behind a building");
  await set(page, "sat0", "-22");
  await set(page, "sat1", "0");
  await set(page, "sat3", "36");
  await expect(page.locator("#goal-city")).toHaveClass("done");
});

test("the signal can be watched on its way", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await k(page, "send").click();
  await expect(say(page)).toContainText("on their way");
  await run(page, 200);
  await expect(say(page)).toContainText("Good!");
  expect((await state(page)).hours).toBe(0);
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Pause");
  await expect.poll(async () => (await state(page)).hours).toBeGreaterThan(0.3);
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Let time pass");
});

test("the situation is remembered, and odd saved values are ignored", async ({ page }) => {
  await open(page);
  await k(page, "case-city").click();
  await page.reload();
  expect((await state(page)).kind).toBe("city");
});
test("odd saved values are ignored", async ({ page }) => {
  await open(page, { local: { [`${NS}case`]: "constructor", [`${NS}goals`]: "moon,city" } });
  expect(await state(page)).toMatchObject({ kind: "rings", goals: ["city", "two"] });
});
