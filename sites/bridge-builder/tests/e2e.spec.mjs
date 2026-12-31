import { colours, expect, hud, k, NS, open, run, set, state, test } from "./helpers.mjs";

const at = async (page, x, y) => {
  const p = await page.evaluate(([a, b]) => window.__site.spot(a, b), [x, y]);
  const box = await page.locator("#canvas").boundingBox();
  return [box.x + 1 + p.x, box.y + 1 + p.y];
};
const tap = async (page, x, y) => page.mouse.click(...await at(page, x, y));
const top = (page) => page.locator("#canvas").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));

test("the first bridge stands and holds, and the result is saved", async ({ page }) => {
  await open(page);
  await expect(page.locator("#say")).toHaveText("The bridge stands. Drive the truck and see if it holds.");
  await k(page, "play").click();
  await run(page, 60 * 6);
  await expect(page.locator("#say")).toContainText("Three stars!");
  await expect(page.locator("#status")).toContainText("Three stars!");
  await expect(k(page, "level-brook")).toContainText("★★★");
  await page.reload();
  await expect(k(page, "level-brook")).toContainText("★★★");
});

test("bars are drawn by tapping, by dragging and with the keyboard", async ({ page }) => {
  await open(page, { url: "?level=ravine" });
  await top(page);
  await tap(page, 0, 0);
  await expect(page.locator("#say")).toHaveText("From 0:0. Choose the next point.");
  await tap(page, 1, 1);
  expect((await state(page)).bars).toEqual([["wood", 0, 0, 1, 1]]);
  await page.mouse.move(...await at(page, 1, 1));
  await page.mouse.down();
  await page.mouse.move(...await at(page, 1, 0), { steps: 4 });
  await page.mouse.up();
  expect((await state(page)).bars).toContainEqual(["wood", 1, 1, 1, 0]);
  await page.locator("#canvas").focus();
  for (const key of ["ArrowRight", "ArrowRight", "ArrowUp", "Enter", "ArrowRight", "Enter"]) await page.keyboard.press(key);
  expect((await state(page)).bars).toContainEqual(["wood", 1, 1, 2, 1]);
  await expect(page.locator("#hud-weight")).toContainText("3 bars");
});

test("bars are replaced, removed, undone and refused", async ({ page }) => {
  await open(page, { url: "?level=ravine" });
  await top(page);
  const draw = async (a, b) => {
    await tap(page, ...a);
    await tap(page, ...b);
  };
  await draw([0, 0], [1, 1]);
  await k(page, "kind-steel").click();
  await top(page);
  await draw([0, 0], [1, 1]);
  expect((await state(page)).bars).toEqual([["steel", 0, 0, 1, 1]]);
  await draw([1, 1], [0, 0]);
  expect((await state(page)).bars).toEqual([]);
  await k(page, "undo").click();
  await top(page);
  await draw([1, 0], [2, 0]);
  await expect(page.locator("#say")).toHaveText("The road is already there.");
  await k(page, "kind-remove").click();
  await top(page);
  await tap(page, 0.5, 0.5);
  expect((await state(page)).bars).toEqual([]);
  await expect(k(page, "clear")).toBeDisabled();
});

test("wood is not enough over the ravine, and the page says what broke", async ({ page }) => {
  await open(page, { url: "?level=ravine" });
  await k(page, "example-pratt").click();
  await expect(page.locator("#say")).toContainText("Pratt, from 1844");
  await k(page, "play").click();
  await run(page, 60 * 8);
  await expect(page.locator("#say")).toContainText(/First wood 0:0–1:1 buckled under a push of \d+ tonnes/);
  await expect(k(page, "level-ravine")).toContainText("☆☆☆");
  expect(await colours(page)).toBeGreaterThan(30);
  await k(page, "restart").click();
  expect((await state(page)).phase).toBe("edit");
  await k(page, "kind-steel").click();
  await k(page, "example-pratt").click();
  await k(page, "play").click();
  await run(page, 60 * 8);
  await expect(page.locator("#say")).toContainText("It held, at a fair price.");
});

test("a bridge without triangles falls by itself", async ({ page }) => {
  await open(page);
  await k(page, "clear").click();
  await expect(page.locator("#say")).toContainText("Something can move freely.");
  await k(page, "play").click();
  await run(page, 60);
  await expect(page.locator("#say")).toContainText("It was not steady to begin with.");
});

test("the truck can be placed and made heavier", async ({ page }) => {
  await open(page, { url: "?level=sound" });
  await k(page, "example-cables").click();
  await set(page, "at", 22);
  await expect(hud(page, "use").first()).toContainText("31");
  await expect(page.locator("#rows tr").first()).toContainText("cable 4:0–0:4");
  await set(page, "tons", 120);
  await expect(hud(page, "use").first()).toContainText(/6\d %/);
  await k(page, "bend").check();
  expect(await colours(page)).toBeGreaterThan(30);
});

test("saved bridges are checked before use", async ({ page }) => {
  await open(page, { url: "?level=ships", local: { [`${NS}bridge.ships`]: '[["wood",0,0,1,1],["gold",1,0,1,1],["wood",0,0,9,9],["steel",0,0,1,1],"x",["wood",1,0,1.5,1]]', [`${NS}best`]: '{"brook":9,"ships":2}' } });
  expect((await state(page)).bars).toEqual([["wood", 0, 0, 1, 1]]);
  await expect(k(page, "level-brook")).not.toContainText("★");
  await expect(k(page, "level-ships")).toContainText("★★☆");
});

test("the truck drives by itself when started, and can be paused", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Pause");
  await expect.poll(async () => (await state(page)).x).toBeGreaterThan(-5);
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Continue");
  const { x } = await state(page);
  await page.waitForTimeout(150);
  expect((await state(page)).x).toBe(x);
});
