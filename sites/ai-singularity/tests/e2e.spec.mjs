import { expect, NS, open, run, state, test } from "./helpers.mjs";

const IDS = ["loop", "double", "chain", "futures", "goal"];
const k = (page, key) => page.locator(`[data-k="${key}"]`);
const hud = (page, key) => page.locator(`#hud-${key} dd`);
const set = (page, key, value) => k(page, key).evaluate((el, v) => {
  el.value = String(v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, value);
/** How many different colours the canvas shows; an empty one shows a single colour. */
const colours = (page) => page.locator("#canvas").evaluate((c) => {
  const copy = new OffscreenCanvas(c.width, c.height).getContext("2d", { willReadFrequently: true });
  copy.drawImage(c, 0, 0);
  const { data } = copy.getImageData(0, 0, c.width, c.height);
  const seen = new Set();
  for (let i = 0; i < data.length; i += 4 * 7) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  return seen.size;
});

test("the loop reaches a wall, and a ceiling takes the wall away", async ({ page }) => {
  await open(page);
  await expect(hud(page, "wall")).toContainText("Year 14.2");
  await run(page, 500);
  await expect(page.locator("#say")).toContainText("this is the singularity");
  await expect(page.locator("#status")).toHaveText("The model has reached the singularity.");
  await expect(hud(page, "ability")).toContainText("> 1 · 10⁹");
  await k(page, "roof-yes").click();
  await expect(k(page, "roof-yes")).toHaveAttribute("aria-pressed", "true");
  await expect(hud(page, "wall")).toContainText("No wall");
  await run(page, 900);
  await expect(page.locator("#say")).toContainText("became an S");
  await k(page, "scale-tens").click();
  await expect(k(page, "scale-plain")).toHaveAttribute("aria-pressed", "false");
});

test("the returns decide how the loop ends", async ({ page }) => {
  await open(page);
  await set(page, "returns", 0.7);
  await expect(k(page, "returns")).toHaveAttribute("aria-valuetext", "0.7 – the next step gets harder");
  await run(page, 1200);
  await expect(page.locator("#say")).toContainText("levels off");
  await set(page, "help", 0);
  await expect(page.locator("#say")).toContainText("there is no loop");
  await k(page, "play").click(); // finished, so it starts over with the same choices
  await expect(k(page, "play")).toHaveText("Pause");
  await expect(k(page, "returns")).toHaveValue("0.7");
  await k(page, "returns").focus();
  await page.keyboard.press("ArrowRight");
  await expect(k(page, "returns")).toHaveValue("0.75");
});

test("the pond fills at the very end, and more ponds hardly help", async ({ page }) => {
  await open(page, { url: "?x=double" });
  await expect(k(page, "answer")).toBeHidden();
  await k(page, "guess-15").click();
  await expect(k(page, "answer")).toHaveText(/^Not quite\. Half the pond is covered on day 29/);
  await k(page, "guess-29").click();
  await expect(k(page, "answer")).toHaveText(/^Yes, that is right\./);
  await set(page, "day", 29);
  await expect(hud(page, "covered")).toContainText("50%");
  await expect(hud(page, "left")).toContainText("1 day");
  await k(page, "ponds-1024").click();
  await expect(hud(page, "covered")).toContainText("1 / 2,000");
  await expect(hud(page, "full")).toContainText("10 days later than one pond");
  await run(page, 460);
  await expect(page.locator("#status")).toHaveText("The whole area is covered.");
});

test("a faster AI does not help past the ceiling, one more step does", async ({ page }) => {
  await open(page, { url: "?x=chain" });
  await expect(hud(page, "limit")).toContainText("2.22 ×");
  await set(page, "power", 4);
  await expect(hud(page, "gain")).toContainText("2.22 ×");
  await expect(page.locator("#say")).toContainText("Close to the ceiling");
  await k(page, "on-experiments").check();
  await expect(hud(page, "limit")).toContainText("5 ×");
  await expect(hud(page, "slowest")).toContainText("Building computers");
  await k(page, "on-machines").check();
  await k(page, "on-review").check();
  await expect(hud(page, "limit")).toContainText("No ceiling");
  await run(page, 600);
  await expect(hud(page, "found")).toContainText("1 without AI");
});

test("the futures count endings and show where the view ends", async ({ page }) => {
  await open(page, { url: "?x=futures" });
  const counts = async () => Promise.all(["wall", "roof", "steady"].map(async (key) => Number(await hud(page, key).locator("span").textContent())));
  const before = await counts();
  expect(before.reduce((a, b) => a + b)).toBe(200);
  await run(page, 700);
  await expect(page.locator("#say")).toContainText("mostly a guess");
  await set(page, "returns", 1.4);
  expect((await counts())[0]).toBeGreaterThan(before[0]);
  await set(page, "roof", 0);
  await set(page, "spread", 0);
  await expect(hud(page, "horizon")).toContainText("All the way");
  await run(page, 200);
  await expect(page.locator("#say")).toContainText("where your assumptions lead");
});

test("the robot breaks things for points unless it may ask", async ({ page }) => {
  await open(page, { url: "?x=goal" });
  await run(page, 900);
  await expect(page.locator("#say")).toContainText("You managed to stop it");
  await expect(hud(page, "react")).toContainText("you pressed stop");
  expect(parseInt(await hud(page, "whole").locator("span").textContent(), 10)).toBeLessThan(7);
  await k(page, "goal-ask").click(); // a new goal starts a new room, and the focus stays
  await expect(k(page, "goal-ask")).toBeFocused();
  await expect(hud(page, "points")).toContainText("0");
  await run(page, 900);
  await expect(page.locator("#say")).toContainText("stops and asks");
  await expect(hud(page, "whole")).toContainText("7 of 7");
  await set(page, "power", 20);
  await k(page, "goal-points").click();
  await run(page, 600);
  await expect(page.locator("#say")).toContainText("You were too late");
  await expect(hud(page, "whole")).toContainText("0 of 7");
});

test("every experiment draws something, in both layouts", async ({ page }) => {
  await open(page);
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const id of IDS) {
      await page.locator(`#tab-${id}`).click();
      await run(page, 90);
      expect(await colours(page), `${id} at ${width}`).toBeGreaterThan(25);
    }
  }
});

test("starts by itself, can be paused, and rests when motion is unwanted", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(k(page, "play")).toHaveText("Pause");
  await expect.poll(async () => (await state(page)).year).toBeGreaterThan(0.05);
  await k(page, "play").click();
  const { year } = await state(page);
  await page.waitForTimeout(200);
  expect((await state(page)).year).toBe(year);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(k(page, "play")).toHaveText("Run");
  expect((await state(page)).year).toBe(0);
});

test("switching experiments while one is running keeps a single animation loop", async ({ page }) => {
  await page.addInitScript(() => {
    window.perFrame = {};
    const real = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (run) => real((now) => {
      window.perFrame[now] = (window.perFrame[now] ?? 0) + 1;
      run(now);
    });
  });
  await open(page, { motion: "no-preference" });
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    for (const i of [1, 0, 1, 0, 1, 0]) tabs[i].click();
    window.perFrame = {};
  });
  await expect.poll(() => page.evaluate(() => Object.keys(window.perFrame).length)).toBeGreaterThan(5);
  expect(await page.evaluate(() => Math.max(...Object.values(window.perFrame)))).toBe(1);
});

test("tabs follow the keyboard, the address and the next button", async ({ page }) => {
  await open(page, { url: "?x=nonsense" });
  await page.locator("#tab-loop").focus();
  for (const id of [...IDS.slice(1), "loop"]) {
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(`#tab-${id}`)).toBeFocused();
    await expect(page.locator(`#tab-${id}`)).toHaveAttribute("aria-selected", "true");
  }
  await k(page, "next").click();
  await expect(page.locator("#exp-title")).toBeFocused();
  await expect(page).toHaveURL(/\?x=double$/);
  await page.reload();
  await expect(page.locator("#exp-title")).toHaveText("Why it comes so suddenly");
});

test("the quiz explains every answer and counts", async ({ page }) => {
  await open(page);
  await k(page, "q0-true").click();
  await expect(page.locator(".quiz li").first()).toContainText("Not quite. It is about how good AI is");
  await k(page, "q0-false").click();
  await k(page, "q2-true").click();
  await expect(page.locator("#score")).toHaveText("2 of 6 right");
});

test("switches language everywhere and keeps the state", async ({ page }) => {
  await open(page, { url: "?x=chain" });
  await set(page, "power", 2);
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page).toHaveTitle("AI-singulariteten – en simulator");
  await expect(k(page, "power")).toHaveValue("2");
  for (const id of IDS) {
    await page.locator(`#tab-${id}`).click();
    expect(await page.locator("#panel").evaluate((el) => el.innerText)).not.toMatch(/undefined|NaN|\bfalse\b|\bnull\b|\[object|\{\w+\}|research\b|What you/);
  }
  await page.reload();
  await expect(page.locator("h1")).toHaveText("AI-singulariteten");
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
  await expect(page.locator("h1")).toHaveText("AI-singulariteten");
});

for (const lang of ["sv", "en"]) {
  for (const [width, size] of [[320, "m"], [360, "l"], [820, "m"], [1280, "l"]]) {
    test(`no sideways scrolling and large enough controls: ${lang}, ${width} px, text ${size}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await open(page, { lang, local: { [`${NS}size`]: size } });
      await k(page, "q1-true").click();
      for (const id of IDS) {
        await page.locator(`#tab-${id}`).click();
        await run(page, 330);
        const found = await page.evaluate(() => {
          const wide = [...document.querySelectorAll("main *, header *")].filter((el) => el.checkVisibility() && !el.closest(".sr") && el.getBoundingClientRect().right > innerWidth + 0.5).map((el) => `${el.tagName}.${el.className}`);
          const small = [...document.querySelectorAll("button, select, input, summary, .back, .go")].filter((el) => el.checkVisibility()).filter((el) => {
            const b = (el.type === "checkbox" ? el.closest("label") : el).getBoundingClientRect();
            return b.height < 43.5 || b.width < 43.5;
          }).map((el) => `${el.tagName} ${el.dataset.k ?? el.className}`);
          return { wide, small, over: document.documentElement.scrollWidth - innerWidth };
        });
        expect(found, id).toEqual({ wide: [], small: [], over: 0 });
      }
    });
  }
}
