// What every page here must manage: language, appearance, blocked storage, quiz and small screens.
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { expect, k, layout, NS, open, test } from "./helpers.mjs";

test("the quiz explains every answer and counts", async ({ page }) => {
  await open(page);
  const { items } = EN.quiz;
  for (const [i, [, truth, why]] of items.entries()) {
    const given = i === 0 ? !truth : truth;
    await k(page, `q${i}-${given}`).click();
    await expect(page.locator(".quiz li").nth(i)).toContainText(`${i === 0 ? EN.quiz.wrong : EN.quiz.right} ${why}`);
  }
  await expect(page.locator("#score")).toHaveText(`${items.length - 1} of ${items.length} right`);
});

test("switches language everywhere and remembers it", async ({ page }) => {
  await open(page);
  await expect(page).toHaveTitle(EN.title);
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page).toHaveTitle(SV.title);
  expect(await page.locator("main").evaluate((el) => el.innerText)).not.toMatch(/undefined|NaN|\[object|\{\w+\}/);
  await page.reload();
  await expect(page.locator("h1")).toHaveText(SV.h1);
});

test("theme and text size are applied and remembered", async ({ page }) => {
  await open(page);
  await page.locator("#display summary").click();
  await page.locator('[data-set="theme"]').selectOption("light");
  await page.locator('[data-set="size"]').selectOption("l");
  await page.keyboard.press("Escape");
  await expect(page.locator("#display summary")).toBeFocused();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-size", "l");
});

test("works when storage is blocked or holds nonsense", async ({ page }) => {
  await open(page, { local: { [`${NS}theme`]: "x", [`${NS}size`]: "{" } });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "auto");
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("h1")).toHaveText(SV.h1);
});

for (const lang of ["sv", "en"]) {
  for (const [width, size] of [[320, "m"], [360, "l"], [820, "m"], [1280, "l"]]) {
    test(`no sideways scrolling and large enough controls: ${lang}, ${width} px, text ${size}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await open(page, { lang, local: { [`${NS}size`]: size } });
      await k(page, "q1-true").click();
      expect(await layout(page)).toEqual({ wide: [], small: [], over: 0 });
    });
  }
}
