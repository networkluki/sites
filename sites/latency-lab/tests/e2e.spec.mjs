import { colours, expect, hud, k, NS, open, run, set, state, test } from "./helpers.mjs";

test("a calm day answers everybody", async ({ page }) => {
  await open(page);
  await run(page, 1200);
  await expect(page.locator("#say")).toHaveText("All is well. There is almost always a free server.");
  await expect(hud(page, "use")).toContainText("42%");
  await expect(hud(page, "lost")).toContainText(/^0%/);
  await expect(page.locator("#times polyline")).toHaveCount(2);
  await expect(page.locator("#bend circle")).toHaveCount(1);
  expect(await colours(page)).toBeGreaterThan(15);
});

test("the storm goes on until the visitor turns on protection", async ({ page }) => {
  await open(page, { url: "?scenario=storm" });
  await run(page, 780);
  await expect(page.locator("#say")).toContainText("five times as long");
  await expect(k(page, "slow")).toBeDisabled();
  await run(page, 1800);
  await expect(page.locator("#say")).toContainText("Retry storm! The visitors only need 66% of the servers");
  await expect(hud(page, "good")).toContainText("0 / 22");
  await k(page, "drop").check();
  await k(page, "budget").check();
  await run(page, 1200);
  await expect(page.locator("#say")).not.toContainText("Retry storm!");
  expect((await state(page)).good).toBeGreaterThan(15);
});

test("adding servers empties the queue", async ({ page }) => {
  await open(page);
  await k(page, "scenario-full").click();
  await expect(page.locator("#scenario-text")).toContainText("More visitors arrive");
  await run(page, 600);
  const before = (await state(page)).queue;
  expect(before).toBeGreaterThan(20);
  await set(page, "servers", 10);
  await expect(hud(page, "use")).toContainText("48%");
  await run(page, 900);
  expect((await state(page)).queue).toBeLessThan(5);
});

test("the cache can be used and emptied", async ({ page }) => {
  await open(page);
  await expect(k(page, "flush")).toBeDisabled();
  await set(page, "cache", 75);
  await run(page, 300);
  await k(page, "flush").click();
  expect((await state(page)).warm).toBe(0);
  await expect(page.locator("#say")).toContainText("The cache is nearly empty");
});

test("starting over gives the scenario back, and the choice is saved", async ({ page }) => {
  await open(page);
  await k(page, "scenario-busy").click();
  await set(page, "load", 100);
  await run(page, 120);
  await k(page, "restart").click();
  expect(await state(page)).toMatchObject({ scenario: "busy", now: 0, set: { load: 29 } });
  await page.reload();
  expect((await state(page)).scenario).toBe("busy");
});

test("an unknown scenario falls back to the calm day", async ({ page }) => {
  await open(page, { url: "?scenario=constructor", local: { [`${NS}scenario`]: "toString" } });
  expect((await state(page)).scenario).toBe("calm");
});

test("a page with many parts is often slow", async ({ page }) => {
  await open(page);
  await expect(page.locator("#tail")).toHaveText("63% of the page views become slow.");
  await set(page, "parts", 1);
  await expect(page.locator("#tail")).toHaveText("1% of the page views become slow.");
  await set(page, "share", 10);
  await expect(page.locator("#tail")).toHaveText("10% of the page views become slow.");
});

test("time goes by itself unless motion is unwanted", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(k(page, "play")).toHaveText("Pause");
  await expect.poll(async () => (await state(page)).now).toBeGreaterThan(0.5);
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Run");
});
