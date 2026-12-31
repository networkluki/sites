import { colours, expect, hud, k, NS, open, run, set, state, test } from "./helpers.mjs";

test("the wing lifts and the page says why", async ({ page }) => {
  await open(page);
  await expect(page.locator("#say")).toHaveText("The air is finding its new way …");
  await run(page, 500);
  expect((await state(page)).lift).toBeGreaterThan(0.15);
  await expect(hud(page, "lift")).toContainText(/0\.[2-4]/);
  await expect(page.locator("#time polyline")).toHaveCount(2);
  expect(await colours(page)).toBeGreaterThan(300);
});

test("tilting far gives a stall", async ({ page }) => {
  await open(page);
  await set(page, "angle", 20);
  await run(page, 800);
  await expect(page.locator("#say")).toContainText("Stall!");
  await expect(page.locator("#curve circle")).toHaveCount(1);
  await set(page, "angle", 0);
  await expect(page.locator("#say")).toHaveText("The air is finding its new way …");
  await expect(page.locator("#curve circle")).toHaveCount(1);
  await set(page, "thick", 20);
  await expect(page.locator("#curve circle")).toHaveCount(0);
});

test("all angles are measured one after the other", async ({ page }) => {
  await open(page);
  await k(page, "sweep").click();
  await expect(page.locator("#say")).toContainText("Measuring at -4°. 13 angles left.");
  await expect(k(page, "sweep")).toBeDisabled();
  await run(page, 700);
  expect((await state(page)).points.map(([a]) => a)).toEqual([-4]);
  await set(page, "camber", 4);
  await expect(k(page, "sweep")).toBeEnabled();
});

test("a ball sheds swirls, and spin lifts it", async ({ page }) => {
  await open(page, { url: "?shape=ball" });
  await expect(k(page, "angle")).toBeHidden();
  await k(page, "air-thick").click();
  await k(page, "view-swirl").click();
  await set(page, "spin", 1);
  await expect(page.locator("label[for=c-spin] + output")).toHaveText("backspin 1.0");
  await run(page, 700);
  await expect(page.locator("#say")).toContainText("the ball rises");
  expect((await state(page)).lift).toBeGreaterThan(1);
});

test("an own shape is drawn, erased and saved", async ({ page }) => {
  await open(page, { url: "?shape=own" });
  await expect(page.locator("#say")).toHaveText("The tunnel is empty. Draw something in the air.");
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.6, { steps: 6 });
  await page.mouse.up();
  const { own } = await state(page);
  expect(own).toBeGreaterThan(100);
  await run(page, 400);
  expect((await state(page)).drag).toBeGreaterThan(1);
  await page.reload();
  expect((await state(page)).own).toBe(own);
  await k(page, "erase").check();
  await page.locator("#canvas").focus();
  for (const key of ["ArrowLeft", "ArrowRight", "Enter"]) await page.keyboard.press(key);
  expect((await state(page)).own).toBeLessThan(own);
  await k(page, "wipe").click();
  expect((await state(page)).own).toBe(0);
});

test("a saved drawing is checked before use", async ({ page }) => {
  await open(page, { local: { [`${NS}own`]: "[1,-5,99999999,\"x\",12070,12071]", [`${NS}shape`]: "\"dragon\"", [`${NS}air`]: "thick" } });
  expect(await state(page)).toMatchObject({ own: 2, shape: "wing" });
  await expect(k(page, "air-thick")).toHaveAttribute("aria-pressed", "true");
});

test("twice the speed gives four times the drag in reality", async ({ page }) => {
  await open(page);
  await set(page, "kmh", 50);
  await expect(k(page, "real-car")).toContainText("71 N, 1.0 kW");
  await set(page, "kmh", 100);
  await expect(k(page, "real-car")).toContainText("285 N, 7.9 kW");
  await expect(k(page, "real-truck")).toContainText("2,778 N");
});

test("every object and every view can be shown", async ({ page }) => {
  await open(page);
  for (const id of ["drop", "box", "car", "truck", "ball", "wing"]) {
    await k(page, `shape-${id}`).click();
    await run(page, 10);
    await expect(k(page, `shape-${id}`)).toHaveAttribute("aria-pressed", "true");
    expect(await colours(page)).toBeGreaterThan(100);
  }
  for (const id of ["pressure", "swirl", "speed"]) {
    await k(page, `view-${id}`).click();
    expect(await colours(page)).toBeGreaterThan(20);
  }
});

test("the wind blows by itself unless motion is unwanted", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(k(page, "play")).toHaveText("Pause");
  await expect.poll(async () => (await state(page)).steps).toBeGreaterThan(30);
  await k(page, "play").click();
  const { steps } = await state(page);
  await page.waitForTimeout(150);
  expect((await state(page)).steps).toBe(steps);
});
