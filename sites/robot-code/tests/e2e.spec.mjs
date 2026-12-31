import { colours, expect, k, NS, open, run, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");
const line = (page, text) => page.locator(".rows button", { hasText: text });

test("a first program is built, crashes, is corrected and wins", async ({ page }) => {
  await open(page);
  await expect(say(page)).toHaveText("Add blocks to the program and press Run.");
  for (let i = 0; i < 4; i += 1) await k(page, "add-forward").click();
  await k(page, "remove").click();
  await k(page, "remove").click();
  expect((await state(page)).program).toBe("ff");
  await run(page, 200);
  await expect(say(page)).toHaveText("The program ended before the robot got there.");
  await k(page, "add-forward").click();
  expect((await state(page)).state).toBe("ready");
  await run(page, 200);
  await expect(say(page)).toHaveText("Course finished!");
  await expect(page.locator("#got")).toHaveText("★★★");
  await expect(k(page, "level-first").locator(".stars")).toHaveText("★★★");
  expect(await colours(page)).toBeGreaterThan(8);
  await page.locator("#next").click();
  expect(await state(page)).toMatchObject({ level: "corner", program: "", state: "ready" });
  await expect(page.locator("#result")).toBeHidden();
  await page.reload();
  expect(await state(page)).toMatchObject({ level: "corner", best: { first: 3 } });
  await k(page, "level-first").click();
  expect((await state(page)).program).toBe("fff");
});

test("the clock runs the program by itself", async ({ page }) => {
  await open(page, { url: "?level=long&p=9[f]", motion: "no-preference" });
  await k(page, "speed").selectOption("5");
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Pause");
  await expect(say(page)).toHaveText("Course finished!", { timeout: 15000 });
  await expect(k(page, "play")).toHaveText("Run");
  expect(await state(page)).toMatchObject({ x: 10, moves: 9, best: { long: 3 } });
});

test("one step at a time marks the block that ran, also in the code", async ({ page }) => {
  await open(page, { url: "?level=corner&p=frf" });
  await k(page, "step").click();
  expect(await state(page)).toMatchObject({ x: 2, moves: 1 });
  await expect(page.locator(".rows .now")).toHaveText("Forward");
  await k(page, "step").click();
  await expect(page.locator(".rows .now")).toHaveText("Turn right");
  await k(page, "view-python").click();
  await expect(page.locator("#code pre")).toHaveText("forward()\nturn_right()\nforward()\n");
  await expect(page.locator("#code .now")).toHaveText("turn_right()");
  await k(page, "step").click();
  await expect(say(page)).toContainText("drove into a wall");
});

test("loops are set, blocks are moved in and out, and changes are undone", async ({ page }) => {
  await open(page, { url: "?level=stairs" });
  await k(page, "add-repeat").click();
  await k(page, "more").click();
  await k(page, "more").click();
  await expect(line(page, "Repeat")).toHaveText("Repeat 4 times");
  await k(page, "add-forward").click();
  expect((await state(page)).program).toBe("4[f]");
  await k(page, "down").click();
  expect((await state(page)).program).toBe("4[]f");
  await k(page, "up").click();
  expect((await state(page)).program).toBe("4[f]");
  await k(page, "up").click();
  expect((await state(page)).program).toBe("f4[]");
  await expect(line(page, "Forward")).toBeFocused();
  await k(page, "undo").click();
  await k(page, "undo").click();
  expect((await state(page)).program).toBe("4[]f");
  await k(page, "empty").click();
  expect((await state(page)).program).toBe("");
  await expect(k(page, "empty")).toBeDisabled();
});

test("the question of a condition is chosen from a list", async ({ page }) => {
  await open(page, { url: "?level=maybe" });
  await k(page, "add-while").click();
  await k(page, "add-forward").click();
  await k(page, "add-if").click();
  await expect(k(page, "ask").locator("option")).toHaveCount(4);
  await k(page, "ask").selectOption("gem");
  await k(page, "add-pick").click();
  expect((await state(page)).program).toBe("w:goal[fi:gem[p]]");
  await run(page, 1200);
  await expect(say(page)).toHaveText("The same program managed all 3 maps!");
  await expect(k(page, "map-2")).toHaveText("Map 3 ✓");
});

test("a program that fits one map but not the next stops there", async ({ page }) => {
  await open(page, { url: "?level=unknown&p=fff" });
  await run(page, 400);
  expect(await state(page)).toMatchObject({ map: 1, passed: [0], state: "end", best: {} });
  await expect(page.locator("#result")).toBeHidden();
});

test("the ready-made solution works but gives no stars, and the maze can be random", async ({ page }) => {
  await open(page, { url: "?level=maze" });
  await page.locator("#help summary").click();
  await k(page, "solution").click();
  await run(page, 7000);
  await expect(page.locator("#got")).toHaveText("☆☆☆");
  expect(await state(page)).toMatchObject({ passed: [0, 1, 2, 3, 4], best: {} });
  await k(page, "new-maze").click();
  expect(await state(page)).toMatchObject({ wide: 15, state: "ready" });
  await run(page, 9000);
  expect((await state(page)).state).toBe("won");
  await expect(page.locator("#maps")).toBeHidden();
  await k(page, "old-maze").click();
  expect((await state(page)).wide).toBe(11);
});

test("the rows can be chosen with the keyboard, and new blocks land there", async ({ page }) => {
  await open(page, { url: "?level=teeth&p=af;l" });
  await line(page, "Function a").last().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#where")).toHaveText("New blocks go first in: Function a");
  await k(page, "add-pick").click();
  expect((await state(page)).program).toBe("af;pl");
});

test("bad programs and blocks from other levels are ignored", async ({ page }) => {
  await open(page, { url: "?level=first&p=w:goal[f]", local: { [`${NS}program.first`]: "<b>", [`${NS}stars.first`]: "99" } });
  expect(await state(page)).toMatchObject({ level: "first", program: "", best: {} });
});
