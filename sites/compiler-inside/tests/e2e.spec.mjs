import { colours, expect, hud, k, NS, open, run, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");
const source = (page) => page.locator("#source");

test("play follows the code through all four steps", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(say(page)).toContainText("Press Play");
  await run(page, 12);
  await expect(say(page)).toHaveText("let is a word that belongs to the language.");
  const seen = new Set();
  for (let i = 0; i < 60 && (await state(page)).over === null; i += 1) {
    await run(page, 30);
    seen.add((await state(page)).view);
  }
  expect([...seen]).toEqual(["words", "tree", "code", "run"]);
  await expect(say(page)).toHaveText("Finished after 10 steps.");
  await expect(page.locator("#out")).toHaveText("14");
  await expect(k(page, "play")).toHaveText("Run again");
  expect((await state(page)).goals).toEqual(["run"]);
});

test("brackets change the tree and the answer", async ({ page }) => {
  await open(page);
  await source(page).fill("let a = (2 + 3) * 4;\nprint a;\n");
  await k(page, "end").click();
  await expect(page.locator("#out")).toHaveText("20");
  await expect(page.locator("#goal-order")).toHaveClass("done");
  await k(page, "view-tree").click();
  expect(await colours(page)).toBeGreaterThan(8);
});

test("a misspelt name is pointed out and can be mended", async ({ page }) => {
  await open(page);
  await k(page, "ex-wrong").click();
  await expect(say(page)).toHaveText("Line 3: prise does not exist. Did you mean price?");
  await expect(source(page)).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#paint .error")).toHaveText("prise");
  await expect(k(page, "end")).toBeDisabled();
  await source(page).fill("let price = 20;\nlet amount = 3;\nprint price * amount;\n");
  await k(page, "end").click();
  await expect(page.locator("#out")).toHaveText("60");
  await page.reload();
  await expect(source(page)).toHaveValue(/price \* amount/);
  expect((await state(page)).goals).toEqual(["run", "fix"]);
});

test("the cursor, a word and an instruction show where they belong", async ({ page }) => {
  await open(page);
  await k(page, "view-words").click();
  await page.locator("#tokens button").nth(3).click();
  await expect(page.locator("#paint .lit")).toHaveText("2");
  await k(page, "view-tree").click();
  await source(page).evaluate((el) => {
    el.focus();
    el.setSelectionRange(14, 14);
  });
  await page.keyboard.press("ArrowRight");
  expect((await state(page)).picked).toBe("binary");
  await expect(page.locator("#part")).toContainText("3 * 4");
  await k(page, "view-code").click();
  await page.locator("#code button", { hasText: "MUL" }).click();
  await expect(page.locator("#paint .lit").first()).toHaveText("3");
  await expect(say(page)).toContainText("MUL: take two numbers");
});

test("the letters of the editor lie exactly over the coloured ones", async ({ page }) => {
  await open(page);
  await k(page, "ex-primes").click();
  const size = await page.evaluate(() => ["source", "paint"].map((id) => {
    const el = document.getElementById(id);
    const c = getComputedStyle(el);
    return [c.fontFamily, c.fontSize, c.lineHeight, c.paddingLeft, c.letterSpacing, c.tabSize, el.offsetWidth, el.offsetHeight].join("|");
  }));
  expect(size[0]).toBe(size[1]);
  await source(page).evaluate((el) => {
    el.scrollTop = 60;
  });
  await expect.poll(() => page.locator("#paint").evaluate((el) => el.scrollTop)).toBe(60);
});

test("shortening halves a wasteful program", async ({ page }) => {
  await open(page);
  await k(page, "ex-waste").click();
  await expect(hud(page, "bytes")).toContainText("64");
  await k(page, "optimise").check();
  await expect(page.locator("#saved")).toHaveText("From 64 to 24 bytes.");
  await expect(page.locator("#goal-small")).toHaveClass("done");
});

test("an endless program does not freeze the page", async ({ page }) => {
  await open(page);
  await source(page).fill("while (1) { }");
  await k(page, "end").click();
  await expect(say(page)).toContainText("Perhaps the program never ends?");
  await source(page).fill("while (1) { print 1 / 0; }");
  await k(page, "end").click();
  await expect(say(page)).toContainText("Stopped on line 1");
  await expect(page.locator("#goal-late")).toHaveClass("done");
});

test("markup in the code is only text, and odd saved values are ignored", async ({ page }) => {
  await open(page, { local: { [`${NS}source`]: 'print "<img src=x onerror=alert(1)>";', [`${NS}from`]: "constructor", [`${NS}goals`]: "moon,fix" } });
  await k(page, "end").click();
  await expect(page.locator("#out")).toHaveText("<img src=x onerror=alert(1)>");
  await expect(page.locator("#app img")).toHaveCount(0);
  expect((await state(page)).goals).toEqual(["fix", "run"]);
});
