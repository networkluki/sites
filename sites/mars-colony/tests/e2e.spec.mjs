import { colours, expect, hud, k, NS, open, run, state, test } from "./helpers.mjs";

test("days pass, and the stores and the diary follow", async ({ page }) => {
  await open(page);
  await expect(hud(page, "sol")).toContainText("0 / 500");
  await run(page, 60 * 14);
  await expect(hud(page, "sol")).toContainText("14 / 500");
  await expect(k(page, "store-food")).toContainText(/8\d\d kg/);
  await expect(k(page, "store-food")).toContainText(/lasts \d+ days/);
});

test("the crew is moved between jobs", async ({ page }) => {
  await open(page);
  await expect(k(page, "repair-more")).toBeDisabled();
  await k(page, "science-less").click();
  await expect(page.locator("#rest")).toHaveText("1 people are free.");
  await k(page, "repair-more").click();
  await expect(k(page, "job-repair")).toHaveText("2");
  expect((await state(page)).jobs).toEqual({ repair: 2, sweep: 1, build: 2, science: 1 });
});

test("a battery is built, and the queue can be changed", async ({ page }) => {
  await open(page);
  await k(page, "build-battery").click();
  await k(page, "build-solar").click();
  await expect(page.locator("#queue")).toContainText("Battery (0 %), Solar field.");
  await k(page, "cancel").click();
  await expect(page.locator("#queue")).toHaveText("In the queue: Battery (0 %).");
  await run(page, 60 * 9);
  await expect(k(page, "part-battery")).toContainText("4 of 4 working");
  await expect(page.locator("#queue")).toContainText("Nothing is being built.");
});

test("switching the oxygen maker off is noticed", async ({ page }) => {
  await open(page);
  await k(page, "on-oxygen").uncheck();
  await k(page, "on-greenhouse").uncheck();
  await expect(k(page, "part-oxygen")).toContainText("switched off");
  await run(page, 60 * 4);
  await expect(page.locator("#say")).toContainText(/oxygen will last only \d+ more days/);
  await expect(k(page, "store-oxygen").locator(".value")).toHaveClass(/bad/);
});

test("a choice stops time until it is answered", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(k(page, "play")).toHaveText("Pause");
  await page.evaluate(() => window.__site.ask("flare"));
  await expect(page.locator("#choice")).toBeVisible();
  await expect(page.locator("#status")).toContainText("Solar storm on its way!");
  await expect(k(page, "play")).toBeDisabled();
  await k(page, "answer-hide").click();
  await expect(page.locator("#choice")).toBeHidden();
  await expect(k(page, "play")).toBeFocused();
  await expect(page.locator("#rest")).toHaveText("Everyone is staying inside right now.");
  await expect(k(page, "play")).toHaveText("Pause");
  const { sol } = await state(page);
  await expect.poll(async () => (await state(page)).sol).toBeGreaterThan(sol);
});

test("a lost base can be started over, or with a new story", async ({ page }) => {
  await open(page, { url: "?start=tough" });
  await expect(k(page, "start-tough")).toHaveAttribute("aria-pressed", "true");
  for (const id of ["oxygen", "water", "recycler"]) await k(page, `on-${id}`).uncheck();
  for (let i = 0; i < 12 && (await state(page)).crew > 0; i += 1) {
    await run(page, 60 * 20);
    const answer = page.locator("#choice button");
    if (await answer.count()) await answer.first().click();
  }
  await expect(page.locator("#say")).toContainText("Nobody made it.");
  await expect(k(page, "start-tough")).toContainText("☆☆☆");
  await k(page, "restart").click();
  expect((await state(page)).crew).toBe(6);
  await k(page, "fresh").click();
  expect((await state(page)).start).toBe("tough");
});

test("saved results that make no sense are ignored", async ({ page }) => {
  await open(page, { local: { [`${NS}best`]: '{"normal":"3","dusty":2}' } });
  await expect(k(page, "start-normal")).not.toContainText("★");
  await expect(k(page, "start-dusty")).toContainText("★★☆");
});

test("the base is drawn on a wide and a narrow screen, and the language keeps the game", async ({ page }) => {
  await open(page);
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await run(page, 30);
    expect(await colours(page)).toBeGreaterThan(200);
  }
  await page.evaluate(() => window.__site.ask("cargo"));
  const { sol } = await state(page);
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("#choice")).toContainText("Vad ska lastskeppet ta med?");
  expect((await state(page)).sol).toBe(sol);
});

test("rests when motion is unwanted", async ({ page }) => {
  await open(page);
  await expect(k(page, "play")).toHaveText("Run");
  await page.waitForTimeout(150);
  expect((await state(page)).sol).toBe(0);
});
