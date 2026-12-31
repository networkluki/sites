import { colours, expect, k, NS, open, run, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");

test("the wolf disappears, and the guesses are checked against what happened", async ({ page }) => {
  await open(page, { url: "?test=wolf" });
  await expect(say(page)).toContainText("In 6 years the wolves disappear");
  await k(page, "guess-deer-more").click();
  await k(page, "guess-trees-more").click();
  await expect(k(page, "guess-deer-more")).toHaveAttribute("aria-pressed", "true");
  await run(page, 1920);
  expect((await state(page)).now.wolf).toBe(0);
  await expect(k(page, "guess-deer-fewer")).toBeDisabled();
  await run(page, 5200);
  expect(await state(page)).toMatchObject({ done: true, guess: { deer: "more", trees: "more" } });
  await expect(page.locator("#fact-deer")).toContainText("more. Good guess!");
  await expect(page.locator("#fact-trees")).toContainText("fewer. Not what you thought.");
  await expect(page.locator("#got-text")).toContainText("1 of 4 right");
  expect(await colours(page)).toBeGreaterThan(30);
  await k(page, "play").click();
  await expect(page.locator("#result")).toBeHidden();
  await expect(k(page, "guess-deer-fewer")).toBeEnabled();
});

test("a forest of your own is filled and emptied from the table", async ({ page }) => {
  await open(page);
  await k(page, "start").selectOption("plants");
  await expect(say(page)).toHaveText("No animals. The trees take over.");
  await k(page, "plus-wolf").click();
  expect((await state(page)).now.wolf).toBe(5);
  await expect(say(page)).toHaveText("The predators have nothing to eat.");
  await k(page, "minus-wolf").click();
  expect((await state(page)).now.wolf).toBe(0);
  await expect(k(page, "minus-wolf")).toBeDisabled();
  await expect(page.locator("#news")).toContainText("the wolves are gone");
  await k(page, "winter").check();
  expect((await state(page)).winter).toBe(true);
});

test("a press on the map lets out animals or burns the forest", async ({ page }) => {
  await open(page);
  await k(page, "start").selectOption("plants");
  await k(page, "tool").selectOption("deer");
  await page.locator("#canvas").click({ position: { x: 60, y: 60 } });
  expect((await state(page)).now.deer).toBe(5);
  const before = (await state(page)).now.trees;
  await k(page, "tool").selectOption("fire");
  await page.locator("#canvas").click({ position: { x: 60, y: 60 } });
  expect((await state(page)).now.trees).toBeLessThan(before);
});

test("the clock lets the weeks pass, and a new forest starts from the beginning", async ({ page }) => {
  await open(page);
  await k(page, "speed").selectOption("8");
  await k(page, "play").click();
  await expect.poll(async () => (await state(page)).week).toBeGreaterThan(40);
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Run");
  await k(page, "restart").click();
  expect((await state(page)).week).toBe(14);
});

test("the experiment is remembered, and unknown ones are ignored", async ({ page }) => {
  await open(page);
  await k(page, "test-fox").click();
  await page.reload();
  expect((await state(page)).test).toBe("fox");
});
test("a saved experiment that does not exist gives the free forest", async ({ page }) => {
  await open(page, { url: "?test=constructor", local: { [`${NS}test`]: "bear" } });
  expect((await state(page)).test).toBe("free");
});
