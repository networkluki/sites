import { colours, expect, hud, k, NS, open, run, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");

test("nothing happens until the player starts, and the wound can be won", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(say(page)).toContainText("Choose what to send out");
  await expect(k(page, "play")).toHaveText("Run");
  expect((await state(page)).time).toBe(0);
  for (let i = 0; i < 3; i += 1) await k(page, "neutrophil").click();
  await expect(k(page, "neutrophil")).toBeDisabled();
  await k(page, "dose").click();
  await expect(k(page, "dose")).toContainText("2 left");
  await run(page, 3000);
  await expect(say(page)).toContainText("The infection is gone");
  await expect(page.locator("#result")).toBeVisible();
  expect((await state(page)).best).toEqual({ cut: 3 });
  await expect(k(page, "case-cut").locator(".stars")).toHaveText("★★★");
  await k(page, "next").click();
  expect((await state(page)).id).toBe("cold");
  await expect(page.locator("#result")).toBeHidden();
  await page.reload();
  expect((await state(page)).best).toEqual({ cut: 3 });
});

test("antibiotics against a virus are wasted, and doing nothing loses", async ({ page }) => {
  await open(page, { url: "?case=cold" });
  await k(page, "dose").click();
  await run(page, 60);
  await expect(say(page)).toHaveText("The antibiotic does nothing to viruses.");
  await run(page, 9000);
  await expect(say(page)).toContainText("Antibiotics do not help against viruses.");
  expect(await state(page)).toMatchObject({ over: "lost", stars: 0, best: {} });
  await k(page, "again").click();
  expect(await state(page)).toMatchObject({ over: null, time: 0 });
});

test("the messenger opens the learned defence", async ({ page }) => {
  await open(page, { url: "?case=again" });
  await expect(k(page, "killer")).toBeDisabled();
  await run(page, 10);
  await expect(say(page)).toContainText("Send the messenger!");
  await k(page, "messenger").click();
  await expect(k(page, "messenger")).toBeDisabled();
  await k(page, "warn").click();
  await expect.poll(async () => {
    await run(page, 60);
    return (await state(page)).ready;
  }, { intervals: [10] }).toBe(true);
  await run(page, 200);
  await k(page, "plasma").click();
  expect((await state(page)).immune).toContain("plasma");
  expect(await colours(page)).toBeGreaterThan(50);
});

test("the vaccine is only offered for the flu and starts the case over", async ({ page }) => {
  await open(page);
  await expect(k(page, "vaccine")).toBeHidden();
  await k(page, "case-flu").click();
  await run(page, 60);
  await k(page, "vaccine").check();
  expect(await state(page)).toMatchObject({ id: "flu", vaccine: true, time: 0 });
});

test("a flag is set and removed with mouse and keyboard", async ({ page }) => {
  await open(page);
  const box = await page.locator("#canvas").boundingBox();
  const spot = { position: { x: box.width / 2, y: box.height / 2 } };
  await page.locator("#canvas").click(spot);
  const { flag } = await state(page);
  expect(flag[0]).toBeCloseTo(80, 0);
  expect(flag[1]).toBeCloseTo(45, 0);
  await page.locator("#canvas").click(spot);
  expect((await state(page)).flag).toBe(null);
  await page.locator("#canvas").focus();
  for (const key of ["ArrowRight", "ArrowDown", "Enter"]) await page.keyboard.press(key);
  expect((await state(page)).flag).toEqual([88, 53]);
});

test("fever can be switched on and off", async ({ page }) => {
  await open(page, { url: "?case=cold" });
  await k(page, "fever").check();
  await run(page, 300);
  expect((await state(page)).fever).toBe(true);
  await k(page, "fever").uncheck();
  expect((await state(page)).fever).toBe(false);
  await expect(hud(page, "day")).toContainText("1");
});

test("saved stars are checked before use", async ({ page }) => {
  await open(page, { url: "?case=constructor", local: { [`${NS}best`]: "{\"cut\":9,\"cold\":2,\"flu\":\"3\",\"x\":3}" } });
  expect(await state(page)).toMatchObject({ id: "cut", best: { cold: 2 } });
});

test("on a phone the tissue stays in view next to the defenders", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await k(page, "dose").scrollIntoViewIfNeeded();
  await expect(page.locator("#canvas")).toBeInViewport();
  await expect(k(page, "dose")).toBeInViewport();
});
