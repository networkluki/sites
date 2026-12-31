import { colours, expect, hud, k, NS, open, run, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");

test("the crawler fetches page by page until the queue is empty", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(say(page)).toContainText("Press Run");
  await run(page, 45);
  await expect(say(page)).toHaveText("Fetched Start page. New links: 7.");
  await expect(page.locator("#queue li")).toHaveCount(6);
  await run(page, 1200);
  await expect(say(page)).toContainText("was never found");
  expect(await state(page)).toMatchObject({ queue: 0, goals: ["crawl"] });
  await expect(hud(page, "kept")).toContainText("23");
  await expect(k(page, "play")).toBeDisabled();
  await k(page, "restart").click();
  expect((await state(page)).kept).toEqual([]);
  expect(await colours(page)).toBeGreaterThan(8);
});

test("the junk page is beaten by changing how the hits are sorted", async ({ page }) => {
  await open(page, { url: "?q=cheese" });
  await expect(say(page)).toContainText("The junk page is first");
  await k(page, "way-careful").click();
  await expect(say(page)).toContainText("First: Cheese house.");
  await expect(page.locator("#results li").first()).toContainText("osthuset.example");
  await expect(page.locator("#results li").first().locator("mark").first()).toHaveText("cheese");
  await expect(page.locator("#goal-clean")).toHaveClass("done");
  await k(page, "clean").uncheck();
  await expect(k(page, "way-careful")).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  expect((await state(page)).goals).toEqual(["crawl", "spam", "clean"]);
});

test("the forgotten page appears when somebody links to it", async ({ page }) => {
  await open(page);
  await k(page, "all").click();
  await k(page, "extra").check();
  await expect(say(page)).toContainText("the page about craters was found too");
  await k(page, "view-search").click();
  await k(page, "tip-4").click();
  expect((await state(page)).results[0]).toBe("hidden");
});

test("a misspelt search is corrected, and an unknown word gives nothing", async ({ page }) => {
  await open(page, { url: "?q=footbal" });
  await expect(page.locator("#fixed")).toHaveText("Showing hits for “football”.");
  await page.locator("#query").fill("xylophone");
  await page.keyboard.press("Enter");
  await expect(say(page)).toHaveText("No hits. The word is not in the index.");
  await expect(page.locator("#results li")).toHaveCount(0);
});

test("the index can be filtered, and shows what became of a text", async ({ page }) => {
  await open(page);
  await k(page, "all").click();
  await k(page, "view-index").click();
  await page.locator("#filter").fill("football");
  await expect(page.locator("#rows tr")).toHaveCount(1);
  await page.locator("#rows button", { hasText: "Football" }).click();
  await expect(page.locator("#page h3")).toHaveText("The village football team");
  await expect(page.locator("#page s").first()).toHaveText("the");
});

test("trust changes which pages are important", async ({ page }) => {
  await open(page);
  await k(page, "all").click();
  await k(page, "view-links").click();
  await expect(page.locator("#ranks li").nth(1)).toContainText("Super cheap");
  await k(page, "trust2").check();
  await expect(page.locator("#ranks li").first()).toContainText("Library");
  await page.locator("#canvas").click({ position: { x: 5, y: 5 } });
  expect((await state(page)).chosen).toBe("portal");
});

test("markup in the address is only text", async ({ page }) => {
  await open(page, { url: "?q=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E", local: { [`${NS}goals`]: "moon,typo" } });
  await expect(page.locator("#query")).toHaveValue("<img src=x onerror=alert(1)>");
  await expect(page.locator("#app img")).toHaveCount(0);
  expect((await state(page)).goals).toEqual(expect.arrayContaining(["typo"]));
});
