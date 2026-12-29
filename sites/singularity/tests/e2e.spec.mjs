import { expect, NS, open, run, state, test } from "./helpers.mjs";

const IDS = ["collapse", "fall", "light", "zoom", "spin"];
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

test("the star collapses into a singularity", async ({ page }) => {
  await open(page);
  await expect(hud(page, "horizon")).toContainText("Not there yet");
  await run(page, 340);
  await expect(page.locator("#say")).toContainText("The horizon has formed in the centre");
  await expect(page.locator("#status")).toHaveText("The event horizon has formed in the centre.");
  await run(page, 100);
  await expect(page.locator("#say")).toContainText("whole star is inside");
  await expect(hud(page, "horizon")).toContainText("59.1 km");
  await run(page, 300);
  await expect(hud(page, "density")).toContainText("∞");
  await expect(hud(page, "left")).toContainText("0 s");
  await k(page, "play").click(); // starts over from the beginning
  await expect(k(page, "play")).toHaveText("Pause");
  await expect(page.locator("#say")).toContainText("falling freely");
});

test("time can be dragged, and the mass changes the numbers", async ({ page }) => {
  await open(page);
  await set(page, "moment", 100);
  await expect(page.locator("#say")).toContainText("that is the singularity");
  await set(page, "moment", 10);
  const before = await hud(page, "left").textContent();
  await k(page, "hole-m87").click();
  await expect(k(page, "hole-m87")).toHaveAttribute("aria-pressed", "true");
  await expect(hud(page, "left")).not.toHaveText(before);
  await expect(hud(page, "left")).toContainText("days");
  await k(page, "moment").focus();
  await page.keyboard.press("ArrowRight");
  await expect(k(page, "moment")).toHaveValue("10.5");
  await expect(k(page, "moment")).toHaveAttribute("aria-valuetext", /days|hours/);
});

test("without an engine the ship falls in; with one it can get away in time", async ({ page }) => {
  await open(page, { url: "?x=fall" });
  await run(page, 380);
  await expect(page.locator("#say")).toContainText("You are inside");
  await k(page, "engine-out").click();
  await run(page, 900);
  await expect(page.locator("#say")).toContainText(/You reached the singularity.*\d+% of the longest possible/);
  await expect(hud(page, "left")).toContainText("0 s");
  await k(page, "restart").click();
  await expect(k(page, "restart")).toBeFocused();
  await expect(k(page, "engine-out")).toHaveAttribute("aria-pressed", "true");
  await run(page, 900);
  await expect(page.locator("#say")).toContainText("You got away");
});

test("the best attempt lasts almost as long as physics allows", async ({ page }) => {
  await open(page, { url: "?x=fall" });
  await k(page, "engine-auto").click();
  await expect(k(page, "power")).toBeDisabled();
  await run(page, 2000);
  const share = Number((await hud(page, "inside").textContent()).match(/(\d+)% of/)[1]);
  expect(share).toBeGreaterThan(90);
  expect(share).toBeLessThanOrEqual(100);
});

test("the engine follows the arrow keys on the picture", async ({ page }) => {
  await open(page, { url: "?x=fall" });
  await page.locator("#canvas").focus();
  await page.keyboard.press("ArrowUp");
  await expect(k(page, "engine-out")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowDown");
  await expect(k(page, "engine-in")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Space");
  await expect(k(page, "engine-off")).toHaveAttribute("aria-pressed", "true");
});

test("light stops getting out when the lamp passes the horizon", async ({ page }) => {
  await open(page, { url: "?x=light" });
  await expect(hud(page, "share")).toContainText("9.2%");
  await set(page, "lamp", 1);
  await expect(hud(page, "out")).toContainText("light stands still");
  await set(page, "lamp", 0.5);
  await expect(hud(page, "share")).toContainText("0%");
  await expect(hud(page, "out")).toContainText("−0.41 × c");
  await run(page, 200);
  expect((await state(page)).rays.every((x) => x.ray.r < 1)).toBe(true);
  await k(page, "again").click();
  expect((await state(page)).clock).toBe(0);
});

test("the zoom reaches the limit, and the other guess changes the ending", async ({ page }) => {
  await open(page, { url: "?x=zoom" });
  await run(page, 100);
  await expect(page.locator("#say")).toContainText("Inside the horizon");
  await run(page, 900);
  await expect(page.locator("#say")).toContainText("cannot be trusted");
  await expect(hud(page, "tide")).toContainText("?");
  await k(page, "core-core").click();
  await expect(page.locator("#say")).toContainText("stops growing");
  await expect(hud(page, "share")).toContainText(/^1/);
});

test("the ring turns, grows with the spin and loses its horizon", async ({ page }) => {
  await open(page, { url: "?x=spin" });
  const canvas = page.locator("#canvas");
  await canvas.scrollIntoViewIfNeeded();
  const before = await state(page);
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 180, box.y + 130, { steps: 4 });
  await page.mouse.up();
  expect((await state(page)).turn).toBeGreaterThan(before.turn + 0.5);
  await canvas.focus();
  await page.keyboard.press("ArrowLeft");
  expect((await state(page)).turn).toBeLessThan(before.turn + 0.8);
  await set(page, "a", 0);
  await expect(hud(page, "ring")).toContainText("a point");
  await set(page, "a", 110);
  await expect(hud(page, "outer")).toContainText("Does not exist");
  await expect(page.locator("#say")).toContainText("No horizon is left");
  await k(page, "show-outer").uncheck();
  expect((await state(page)).show.outer).toBe(false);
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
  await expect.poll(async () => (await state(page)).eta).toBeGreaterThan(0.05);
  await k(page, "play").click();
  const { eta } = await state(page);
  await page.waitForTimeout(200);
  expect((await state(page)).eta).toBe(eta);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(k(page, "play")).toHaveText("Run");
  expect((await state(page)).eta).toBe(0);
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
  await page.locator("#tab-collapse").focus();
  for (const id of [...IDS.slice(1), "collapse"]) {
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(`#tab-${id}`)).toBeFocused();
    await expect(page.locator(`#tab-${id}`)).toHaveAttribute("aria-selected", "true");
  }
  await k(page, "next").click();
  await expect(page.locator("#exp-title")).toBeFocused();
  await expect(page).toHaveURL(/\?x=fall$/);
  await page.reload();
  await expect(page.locator("#exp-title")).toHaveText("Try to get away");
});

test("the quiz explains every answer and counts", async ({ page }) => {
  await open(page);
  await k(page, "q0-true").click();
  await expect(page.locator(".quiz li").first()).toContainText("Not quite. It is not an object.");
  await k(page, "q0-false").click();
  await k(page, "q2-true").click();
  await expect(page.locator("#score")).toHaveText("2 of 6 right");
});

test("switches language everywhere and keeps the state", async ({ page }) => {
  await open(page, { url: "?x=spin" });
  await set(page, "a", 50);
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page).toHaveTitle("Singulariteten – en simulator");
  await expect(k(page, "a")).toHaveValue("50");
  for (const id of IDS) {
    await page.locator(`#tab-${id}`).click();
    expect(await page.locator("#panel").evaluate((el) => el.innerText)).not.toMatch(/undefined|NaN|\bfalse\b|\bnull\b|\[object|\{\w+\}|horizon\b|What you/);
  }
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Singulariteten");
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
  await expect(page.locator("h1")).toHaveText("Singulariteten");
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
