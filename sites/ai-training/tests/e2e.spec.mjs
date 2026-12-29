import { expect, NS, open, run, state, test } from "./helpers.mjs";

const IDS = ["net", "hill", "tokens", "words", "focus", "teach", "game"];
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

test("the network learns the ring, but a single neuron cannot", async ({ page }) => {
  await open(page);
  await expect(page.locator("#say")).toContainText("untrained and guesses");
  await expect(hud(page, "rounds")).toContainText("17 numbers to change");
  await run(page, 600);
  await expect(page.locator("#say")).toContainText("dots it has never seen");
  expect(parseInt(await hud(page, "fresh").locator("span").textContent(), 10)).toBeGreaterThan(94);
  await set(page, "hidden", 1);
  await expect(hud(page, "rounds")).toContainText("5 numbers to change");
  await run(page, 1300);
  await expect(page.locator("#say")).toContainText("Too few neurons");
  await expect(page.locator("#status")).toHaveText("The training is finished.");
  await k(page, "kind-sides").click();
  await expect(k(page, "kind-sides")).toBeFocused();
  await run(page, 1300);
  await expect(page.locator("#say")).toContainText("That is the goal");
  await k(page, "play").click(); // finished, so it starts over with the same choices
  await expect(k(page, "play")).toHaveText("Pause");
  await expect(k(page, "hidden")).toHaveValue("1");
});

test("wrong labels and too big changes ruin the training", async ({ page }) => {
  await open(page);
  await set(page, "hidden", 10);
  await set(page, "wrong", 30);
  await expect(k(page, "wrong")).toHaveAttribute("aria-valuetext", "30%");
  await run(page, 1300);
  await expect(page.locator("#say")).toContainText("wrong labels mislead");
  await set(page, "wrong", 0);
  await set(page, "hidden", 4);
  await k(page, "rate-wild").click();
  await run(page, 1300);
  await expect(page.locator("#say")).toContainText("changes are too big");
});

test("the ball ends in the valley that its start and step lead to", async ({ page }) => {
  await open(page, { url: "?x=hill" });
  await run(page, 1300);
  await expect(page.locator("#status")).toHaveText("The ball got stuck in the worse valley.");
  await set(page, "start", -2.5);
  await expect(hud(page, "steps")).toContainText("0");
  await run(page, 1300);
  await expect(page.locator("#say")).toContainText("In the best valley");
  await set(page, "start", 2.8);
  await set(page, "size", 0.7);
  await run(page, 1300);
  await expect(page.locator("#say")).toContainText("In the best valley");
  await set(page, "start", 2.8);
  await set(page, "size", 1.6);
  await run(page, 1300);
  await expect(page.locator("#say")).toContainText("bounces between the sides");
});

test("your own text becomes tokens, and the model carries on from them", async ({ page }) => {
  await open(page, { url: "?x=tokens" });
  await expect(page.locator("#say")).toHaveText("You write ordinary text.");
  await expect(k(page, "list")).toHaveText(/^The model gets: cats = \d+, ·drink = \d+$/);
  await run(page, 400);
  await expect(page.locator("#say")).toContainText("The model writes: “cats drink");
  await run(page, 1500);
  await expect(page.locator("#say")).toContainText("The full stop is its sign to end");
  await expect(page.locator("#status")).toHaveText("The model has stopped writing.");
  await expect(k(page, "one")).toHaveAttribute("aria-disabled", "true");
  await k(page, "text").fill("<b>Zebra</b> 🙂");
  await expect(k(page, "example-a")).toHaveAttribute("aria-pressed", "false");
  await expect(k(page, "list")).toContainText("< = 60, b = 98, > = 62, Z = 90");
  await expect(k(page, "list")).toContainText("F0 = 240, 9F = 159");
  await k(page, "one").click();
  await k(page, "one").click();
  await expect(hud(page, "seen")).toContainText("it has forgotten the rest");
  await k(page, "text").fill("");
  await expect(page.locator("#say")).toHaveText("Write something and it will be split.");
  await run(page, 200);
  await k(page, "example-c").click();
  await expect(k(page, "text")).toHaveValue("Hello 🙂 2026");
  await expect(k(page, "example-c")).toBeFocused();
});

test("more pairs give fewer tokens, and a small window forgets", async ({ page }) => {
  await open(page, { url: "?x=tokens" });
  const count = async () => Number(await hud(page, "count").locator("span").textContent());
  await set(page, "pairs", 0);
  expect(await count()).toBe(10);
  await expect(hud(page, "size")).toContainText("256");
  await set(page, "pairs", 100);
  expect(await count()).toBe(2);
  await expect(hud(page, "seen")).toContainText("2 of 2");
  await set(page, "window", 1);
  await expect(hud(page, "seen")).toContainText("1 of 2");
  await page.locator('[data-lang="sv"]').click();
  await expect(k(page, "text")).toHaveValue("katten dricker");
  await expect(k(page, "window")).toHaveValue("1");
});

test("the language model writes better the more it reads", async ({ page }) => {
  await open(page, { url: "?x=words" });
  await expect(hud(page, "top")).toContainText("all words equally likely");
  const quality = async () => parseFloat(await hud(page, "quality").locator("span").textContent());
  const before = await quality();
  await set(page, "read", 36);
  expect(await quality()).toBeGreaterThan(before * 5);
  await k(page, "start-b").click();
  await set(page, "temperature", 0);
  const safe = await page.locator("#say").textContent();
  expect(safe).toMatch(/^The model writes: ”Dogs .+\.”$/);
  await k(page, "again").click();
  await expect(page.locator("#say")).toHaveText(safe); // no surprises at temperature 0
  await set(page, "temperature", 1.5);
  const seen = new Set();
  for (let i = 0; i < 6; i += 1) {
    await k(page, "again").click();
    seen.add(await page.locator("#say").textContent());
  }
  expect(seen.size).toBeGreaterThan(2);
});

test("the last word decides who it is about", async ({ page }) => {
  await open(page, { url: "?x=focus" });
  await k(page, "at-w6").click();
  await expect(page.locator("#say")).toContainText("Who is “it”?");
  await expect(hud(page, "hidden")).toContainText("2");
  await k(page, "at-w8").click();
  await expect(hud(page, "most")).toContainText("cat");
  await k(page, "end-rotten").click();
  await expect(hud(page, "most")).toContainText("fish");
  await k(page, "restart").click();
  await run(page, 900);
  await expect(page.locator("#status")).toHaveText("Rotten belongs with the fish.");
});

test("you teach the model, and it answers the way you taught it", async ({ page }) => {
  await open(page, { url: "?x=teach" });
  await expect(k(page, "play")).toBeHidden(); // it waits for you
  for (const i of [0, 1, 0, 0, 1, 0, 1, 1, 1, 0]) await k(page, `answer-${i}`).click();
  await expect(k(page, "final")).toContainText("A savings account is safer");
  await expect(page.locator("#status")).toContainText("answers a new question");
  await expect(k(page, "answer-0")).toBeHidden();
  await expect(page.locator("#exp-title")).toBeFocused(); // the focus is not lost with the buttons
  await k(page, "teacher-hurried").click();
  await expect(k(page, "play")).toBeVisible();
  await expect(k(page, "answer-0")).toHaveAttribute("aria-disabled", "true");
  await run(page, 1000);
  await expect(k(page, "final")).toContainText("What a brilliant plan!");
  await expect(page.locator("#say")).toContainText("The model flatters");
});

const playGame = async (page, choose) => {
  for (let i = 0; i < 60; i += 1) {
    const s = await state(page);
    if (s.ending) return s.ending;
    if (s.event) await k(page, `event-${choose.event(s)}`).click();
    else {
      if (s.ability >= 50 && s.self !== choose.self(s)) await k(page, "self").click();
      await k(page, `do-${choose.act(s)}`).click();
    }
  }
  throw new Error("the game never ended");
};

test("the game can be won with care", async ({ page }) => {
  await open(page, { url: "?x=game" });
  await expect(k(page, "play")).toBeHidden();
  await expect(k(page, "self")).toBeHidden();
  const ending = await playGame(page, {
    event: (s) => ({ rival: 1, leak: 1, power: 0, report: 0, offer: 1, award: 1 })[s.event],
    self: (s) => s.control > 68,
    act: (s) => {
      const want = s.compute + s.data < 7 ? (s.compute <= s.data ? "compute" : "data") : s.control < (s.ability > 50 ? 80 : 62) ? "safe" : "train";
      return s.money >= { compute: 4, data: 3, train: 3, safe: 2 }[want] ? want : "sell";
    },
  });
  expect(ending).toBe("good");
  await expect(page.locator("#say")).toContainText("it does what you meant");
  await expect(page.locator("#status")).toHaveText("You won.");
  await k(page, "new").click();
  await expect(hud(page, "turn")).toContainText("24");
  await expect(k(page, "do-train")).toBeVisible();
});

test("rushing loses the control, and what you cannot afford does nothing", async ({ page }) => {
  await open(page, { url: "?x=game" });
  while ((await state(page)).money >= 4) await k(page, "do-compute").click();
  await expect(k(page, "do-compute")).toHaveAttribute("aria-disabled", "true");
  const { turn } = await state(page);
  await k(page, "do-compute").click({ force: true }); // it can be focused and pressed, but nothing happens
  expect((await state(page)).turn).toBe(turn);
  const ending = await playGame(page, { event: () => 0, self: () => true, act: (s) => (s.money >= 3 ? "train" : "sell") });
  expect(["bad", "lost"]).toContain(ending);
  await expect(page.locator("#status")).toContainText("The game is over");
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
  await expect.poll(async () => (await state(page)).rounds).toBeGreaterThan(3);
  await k(page, "play").click();
  const { rounds } = await state(page);
  await page.waitForTimeout(200);
  expect((await state(page)).rounds).toBe(rounds);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(k(page, "play")).toHaveText("Run");
  expect((await state(page)).rounds).toBe(0);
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
  await page.locator("#tab-net").focus();
  for (const id of [...IDS.slice(1), "net"]) {
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(`#tab-${id}`)).toBeFocused();
    await expect(page.locator(`#tab-${id}`)).toHaveAttribute("aria-selected", "true");
  }
  await k(page, "next").click();
  await expect(page.locator("#exp-title")).toBeFocused();
  await expect(page).toHaveURL(/\?x=hill$/);
  await page.reload();
  await expect(page.locator("#exp-title")).toHaveText("Downhill, blindfolded");
});

test("the quiz explains every answer and counts", async ({ page }) => {
  await open(page);
  await k(page, "q0-true").click();
  await expect(page.locator(".quiz li").first()).toContainText("Not quite. People decide how it is trained");
  await k(page, "q0-false").click();
  await k(page, "q1-true").click();
  await expect(page.locator("#score")).toHaveText("2 of 7 right");
});

test("switches language everywhere and keeps the state", async ({ page }) => {
  await open(page, { url: "?x=words" });
  await set(page, "read", 12);
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page).toHaveTitle("Så tränas AI – prova själv");
  await expect(k(page, "read")).toHaveValue("12");
  for (const id of IDS) {
    await page.locator(`#tab-${id}`).click();
    expect(await page.locator("#panel").evaluate((el) => el.innerText)).not.toMatch(/undefined|NaN|\bfalse\b|\bnull\b|\[object|\{\w+\}|training\b|What you/);
  }
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Så tränas AI");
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
  await expect(page.locator("h1")).toHaveText("Så tränas AI");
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
