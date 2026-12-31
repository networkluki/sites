import { colours, expect, hud, k, NS, open, run, set, state, test } from "./helpers.mjs";

test("the day runs, and the winter overloads crossing 2", async ({ page }) => {
  await open(page, { url: "?day=winter" });
  await expect(k(page, "day-winter")).toHaveAttribute("aria-pressed", "true");
  await run(page, 5600);
  await expect(page.locator("#say")).toContainText("Crossing 2 is overloaded");
  await run(page, 600);
  await expect(page.locator("#say")).toContainText("No power in SE3, SE4");
  await expect(page.locator("#log")).toContainText("Crossing 2 was overloaded and broke.");
  await expect(k(page, "join-2")).toBeDisabled();
  await k(page, "join-1").click();
  await run(page, 30);
  await k(page, "join-2").click();
  await run(page, 600);
  const s = await state(page);
  expect(s.areas.every((a) => a.alive)).toBe(true);
});

test("without the autopilot the frequency is in the player's hands", async ({ page }) => {
  await open(page);
  await k(page, "auto").uncheck();
  const { set: before } = await state(page);
  await set(page, "hydro", before.hydro - 2000);
  await run(page, 500);
  await expect(page.locator("#say")).toHaveClass(/bad|warn/);
  expect(parseFloat(await hud(page, "freq").textContent())).toBeLessThan(49.9);
  await k(page, "auto").check();
  await run(page, 900);
  await expect(hud(page, "freq")).toContainText(/^(49.9|50.0)/);
});

test("trouble can be caused, and the log tells about it", async ({ page }) => {
  await open(page);
  await k(page, "make-reactor").click();
  await expect(page.locator("#log")).toContainText("Reactor O3 stopped: 1400 MW gone.");
  await k(page, "make-gust").click();
  await k(page, "make-line2").click();
  await k(page, "make-factory").click();
  await expect(page.locator("#log li")).toHaveCount(4);
  for (let i = 0; i < 5; i += 1) await k(page, "make-reactor").click();
  await expect(k(page, "make-reactor")).toBeDisabled();
});

test("a finished day gives stars that are remembered", async ({ page }) => {
  await open(page);
  await run(page, 30 * 600);
  await expect(page.locator("#say")).toContainText("Three stars!");
  await expect(k(page, "day-calm")).toContainText("★★★");
  await page.reload();
  await expect(k(page, "day-calm")).toContainText("★★★");
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Pause");
  expect((await state(page)).hour).toBeLessThan(2);
});

test("saved results that make no sense are ignored", async ({ page }) => {
  await open(page, { local: { [`${NS}best`]: '{"calm":99,"wind":2,"x":1}' } });
  await expect(k(page, "day-calm")).not.toContainText("★");
  await expect(k(page, "day-wind")).toContainText("★★☆");
});

test("starts by itself, can be paused, and rests when motion is unwanted", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(k(page, "play")).toHaveText("Pause");
  await expect.poll(async () => (await state(page)).t).toBeGreaterThan(0.1);
  await k(page, "play").click();
  const { t } = await state(page);
  await page.waitForTimeout(200);
  expect((await state(page)).t).toBe(t);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(k(page, "play")).toHaveText("Run");
});

test("the first seconds can be tried with other numbers", async ({ page }) => {
  await open(page);
  const verdict = page.locator("#more .say");
  await expect(verdict).toContainText("The reserve caught up.");
  await set(page, "energy", 60);
  await expect(verdict).toContainText("cut off automatically");
  await set(page, "reach", 1);
  await expect(verdict).toContainText("The reserve caught up.");
});

test("the map is drawn on a wide and a narrow screen, and the language keeps the day", async ({ page }) => {
  await open(page, { url: "?day=wind" });
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await run(page, 60);
    expect(await colours(page)).toBeGreaterThan(40);
  }
  const { minute } = await state(page);
  await page.locator('[data-lang="sv"]').click();
  await expect(k(page, "day-wind")).toHaveText("Vinden dör");
  expect((await state(page)).minute).toBe(minute);
});
