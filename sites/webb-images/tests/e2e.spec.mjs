// Browser tests: gallery, lazy images, filters, search, sort, viewer (keyboard, focus, deep link),
// credits and licence, demos, timeline, quiz and storage, language switch. Every test fails on
// console problems or requests to other hosts.
import { IMAGES } from "../images.js";
import { filterImages } from "../logic.js";
import { QUESTIONS } from "../quiz.js";
import { defaultState } from "../urlstate.js";
import { NS, expect, expectNoBrokenNumbers, open, stored, test } from "./helpers.mjs";

const cards = (page) => page.locator("#grid > li.card");
const cardIds = (page) => cards(page).evaluateAll((nodes) => nodes.map((n) => n.dataset.id));
const viewer = (page) => page.locator("#viewer");
const expected = (over) => filterImages({ ...defaultState(), ...over }).map((x) => x.id);

test.describe("gallery", () => {
  test("shows every image newest first, with credits and no broken text", async ({ page }) => {
    await open(page);
    await expect(cards(page)).toHaveCount(IMAGES.length);
    expect(await cardIds(page)).toEqual(expected({}));
    await expect(page.locator("#shown")).toHaveText(`${IMAGES.length} of ${IMAGES.length} images shown.`);
    for (const x of IMAGES) {
      const credit = page.locator(`#grid li[data-id="${x.id}"] .credit a`);
      await expect(credit).toHaveText(x.credit);
      await expect(credit).toHaveAttribute("href", `https://esawebb.org/images/${x.id}/`);
    }
    await expectNoBrokenNumbers(page);
  });

  test("thumbnails are lazy, async, local and have width and height", async ({ page }) => {
    await open(page);
    const imgs = await page.locator("#grid img").evaluateAll((nodes) => nodes.map((n) => ({ src: n.getAttribute("src"), w: n.getAttribute("width"), h: n.getAttribute("height"), lazy: n.loading, dec: n.decoding })));
    expect(imgs).toHaveLength(IMAGES.length);
    for (const [i, img] of imgs.entries()) {
      const x = IMAGES.find((y) => img.src === `img/${y.id}-t.webp`);
      expect(x, img.src).toBeTruthy();
      expect([Number(img.w), Number(img.h)], img.src).toEqual(x.thumb.slice(0, 2));
      expect(img.lazy, String(i)).toBe("lazy");
      expect(img.dec).toBe("async");
    }
    // The first thumbnail really loads from this site.
    await page.locator("#grid").scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator("#grid img").first().evaluate((n) => n.complete && n.naturalWidth)).toBeGreaterThan(0);
  });

  test("type, instrument and year filters, reset", async ({ page }) => {
    await open(page);
    await page.selectOption("#f-type", "solar");
    await expect.poll(() => cardIds(page)).toEqual(expected({ type: "solar" }));
    await page.selectOption("#f-type", "galaxy");
    await page.selectOption("#f-ins", "MIRI");
    await expect.poll(() => cardIds(page)).toEqual(expected({ type: "galaxy", ins: "MIRI" }));
    await page.selectOption("#f-y", "2024");
    await expect.poll(() => cardIds(page)).toEqual(expected({ type: "galaxy", ins: "MIRI", y: 2024 }));
    await expect(page).toHaveURL(/#type=galaxy&ins=MIRI&y=2024$/);
    await page.selectOption("#f-type", "exoplanet");
    await page.selectOption("#f-y", "2022");
    await expect(page.locator("#shown")).toHaveText("No images match these filters.");
    await page.click("#reset");
    await expect(cards(page)).toHaveCount(IMAGES.length);
    await expect(page.locator("#f-type")).toHaveValue("all");
  });

  test("search is diacritics-insensitive, in both languages, and renders as text", async ({ page }) => {
    await open(page);
    await page.fill("#f-q", "hasthuvud");
    await expect.poll(() => cardIds(page)).toEqual(["weic2411a"]);
    await page.fill("#f-q", "Hästhuvud");
    await expect.poll(() => cardIds(page)).toEqual(["weic2411a"]);
    await page.fill("#f-q", "saturn methane");
    await expect.poll(() => cardIds(page)).toEqual(["saturn1"]);
    await page.fill("#f-q", "<img src=x onerror=alert(1)>");
    await expect(page.locator("#shown")).toHaveText("No images match these filters.");
    await expect(page.locator("main img[src='x']")).toHaveCount(0);
    expect(decodeURIComponent(page.url())).not.toContain("<");
  });

  test("sort oldest first", async ({ page }) => {
    await open(page);
    await page.selectOption("#f-sort", "asc");
    await expect.poll(() => cardIds(page)).toEqual(expected({ sort: "asc" }));
    expect((await cardIds(page))[0]).toBe(expected({ sort: "asc" })[0]);
  });

  test("filters come back from the hash", async ({ page }) => {
    await open(page, { hash: "#type=nebula&ins=NIRCam&sort=asc" });
    await expect.poll(() => cardIds(page)).toEqual(expected({ type: "nebula", ins: "NIRCam", sort: "asc" }));
    await expect(page.locator("#f-type")).toHaveValue("nebula");
  });

  test("a bad hash is ignored with a notice", async ({ page }) => {
    await open(page, { hash: "#type=planetX&q=%3Cb%3E" });
    await expect(page.locator("#notice")).toBeVisible();
    await expect(page.locator("#notice-text")).toHaveText("Parts of the link were not understood and were ignored: type, q.");
    await expect(cards(page)).toHaveCount(IMAGES.length);
  });
});

test.describe("viewer", () => {
  test("opens from a card, shows image, credit, facts and link, closes with Esc and returns focus", async ({ page }) => {
    await open(page);
    const opener = page.locator('#grid [data-open="weic2205a"]');
    await opener.click();
    await expect(viewer(page)).toBeVisible();
    await expect(page).toHaveURL(/#img=weic2205a$/);
    await expect(page.locator("#v-title")).toHaveText("The Cosmic Cliffs in Carina");
    await expect(page.locator("#v-img")).toHaveAttribute("src", "img/weic2205a-l.webp");
    await expect(page.locator("#v-img")).toHaveAttribute("width", "1280");
    await expect(page.locator("#v-credit")).toContainText("Credit: NASA, ESA, CSA, and STScI · CC BY 4.0");
    await expect(page.locator("#v-link")).toHaveAttribute("href", "https://esawebb.org/images/weic2205a/");
    await expect(page.locator("#v-facts")).toContainText("about 7,600 light-years");
    await expect(page.locator("#v-facts")).toContainText("NIRCam");
    await expect(page.locator("#v-close")).toBeFocused();
    await expect.poll(() => page.locator("#v-img").evaluate((n) => n.complete && n.naturalWidth)).toBe(1280);
    await page.keyboard.press("Escape");
    await expect(viewer(page)).toBeHidden();
    await expect(opener).toBeFocused();
    expect(new URL(page.url()).hash).toBe("");
  });

  test("arrow keys step through the filtered list, wrapping around", async ({ page }) => {
    await open(page, { hash: "#type=solar" });
    const order = expected({ type: "solar" });
    await page.locator(`#grid [data-open="${order[0]}"]`).click();
    await expect(page.locator("#v-pos")).toHaveText(`1 of ${order.length}`);
    await page.keyboard.press("ArrowRight");
    await expect(viewer(page)).toHaveAttribute("data-id", order[1]);
    await expect(page).toHaveURL(new RegExp(`img=${order[1]}$`));
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(viewer(page)).toHaveAttribute("data-id", order.at(-1));
    await page.click("#v-next");
    await expect(viewer(page)).toHaveAttribute("data-id", order[0]);
    await page.click("#v-close");
    await expect(page.locator(`#grid [data-open="${order[0]}"]`)).toBeFocused();
  });

  test("focus stays inside the viewer", async ({ page }) => {
    await open(page);
    await page.locator('#grid [data-open="weic2209a"]').click();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest("#viewer")))).toBe(true);
    }
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Shift+Tab");
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest("#viewer")))).toBe(true);
    }
  });

  test("#img= deep link opens the viewer", async ({ page }) => {
    await open(page, { hash: "#img=sunrisearc1" });
    await expect(viewer(page)).toBeVisible();
    await expect(page.locator("#v-title")).toHaveText("Sunrise Arc and the star Earendel");
  });

  test("a bad #img= id is ignored with a notice", async ({ page }) => {
    await open(page, { hash: "#img=weic9999z" });
    await expect(viewer(page)).toBeHidden();
    await expect(page.locator("#notice-text")).toContainText("img");
  });

  test("timeline and colour examples open the viewer; a quiz link too", async ({ page }) => {
    await open(page);
    const groups = page.locator("#years > li.year");
    await expect(groups.first()).toHaveAttribute("data-year", "2022");
    await expect(page.locator("#years [data-open]")).toHaveCount(IMAGES.length);
    await page.locator('#years [data-open="weic2427a"]').click();
    await expect(viewer(page)).toHaveAttribute("data-id", "weic2427a");
    await page.keyboard.press("Escape");
    await expect(page.locator('#years [data-open="weic2427a"]')).toBeFocused();
    await page.locator('#examples [data-open="weic2310a"]').click();
    await expect(page.locator("#v-text")).toContainText("1.4 and 3.0 microns");
    await page.keyboard.press("Escape");
  });
});

test.describe("sections", () => {
  test("infrared and colour diagrams, demos update with the sliders", async ({ page }) => {
    await open(page);
    await expect(page.locator("#spectrum svg[role=img]")).toHaveAttribute("aria-label", /0.6 to 28 microns/);
    await expect(page.locator("#colour-diagram svg[role=img]")).toBeAttached();
    await expect(page.locator("#dust-out")).toHaveText("0.4 µm (visible light)");
    await page.locator("#dust-w").fill("100");
    await expect(page.locator("#dust-out")).toHaveText("28 µm (mid-infrared)");
    await expect(page.locator("#dust-pic svg")).toHaveAttribute("aria-label", /about 99 %/);
    await page.locator("#z-in").fill("9");
    await expect(page.locator("#z-out")).toHaveText("At z = 9, light sent out at 0.656 µm arrives at 6.56 µm: mid-infrared.");
  });

  test("licence section with CC BY 4.0, change notice and sources", async ({ page }) => {
    await open(page);
    await expect(page.locator("#licence")).toContainText("Creative Commons Attribution 4.0");
    await expect(page.locator("#licence")).toContainText("resized and recompressed");
    await expect(page.locator("#licence-link")).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
    await expect(page.locator("#source-list > li")).toHaveCount(10);
    const hrefs = await page.locator("#source-list a").evaluateAll((nodes) => nodes.map((n) => n.href));
    expect(hrefs.every((h) => h.startsWith("https://"))).toBe(true);
    await page.locator('#facts a[data-src="mirrors"]').click();
    await expect(page.locator("#src-mirrors")).toBeFocused();
    await expect(page.locator('.related a[href="../exoplanet-timeline/"]')).toBeVisible();
    await expect(page.locator('.related a[href="../big-bang/"]')).toBeVisible();
  });

  test("glossary search", async ({ page }) => {
    await open(page);
    await expect(page.locator("#glossary-list dt")).toHaveCount(26);
    await page.fill("#g-q", "koronagraf");
    await expect(page.locator("#glossary-list dt")).toHaveCount(2);
    await expect(page.locator("#g-coronagraph")).toBeVisible();
    await page.fill("#g-q", "zzqx");
    await expect(page.locator("#glossary-count")).toHaveText("No terms match.");
  });
});

test.describe("quiz and storage", () => {
  test("answers are scored, saved and survive a reload; clearing needs confirmation", async ({ page }) => {
    await open(page);
    const q = QUESTIONS[0];
    await page.check(`#${q.id}-${q.answer}`);
    await expect(page.locator(`#quiz-${q.id} .feedback`)).toContainText("Correct!");
    await page.check(`#${QUESTIONS[1].id}-0`);
    await expect(page.locator("#quiz-score")).toHaveText(`1 of 2 answered correctly (${QUESTIONS.length} questions).`);
    expect(JSON.parse(await stored(page, "quiz"))).toEqual({ v: 1, answers: { [q.id]: q.answer, [QUESTIONS[1].id]: 0 } });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator(`#${q.id}-${q.answer}`)).toBeChecked();
    await page.click("#quiz-clear");
    await expect(page.locator("#quiz-no")).toBeFocused();
    await page.click("#quiz-no");
    expect(await stored(page, "quiz")).not.toBeNull();
    await page.click("#quiz-clear");
    await page.click("#quiz-yes");
    expect(await stored(page, "quiz")).toBeNull();
    await expect(page.locator("#quiz-score")).toHaveText(`0 of 0 answered correctly (${QUESTIONS.length} questions).`);
  });

  test("corrupt progress is backed up, not lost, and the page still works", async ({ page }) => {
    await open(page, { local: { [`${NS}.quiz`]: "{not json<script>" } });
    await expect(page.locator("#notice-text")).toHaveText("Saved quiz answers could not be read. They were kept as a backup and the quiz starts over.");
    expect(await stored(page, "quiz.backup")).toBe("{not json<script>");
    expect(await stored(page, "quiz")).toBeNull();
    await expect(cards(page)).toHaveCount(IMAGES.length);
  });

  test("blocked storage does not break the page", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    });
    await page.goto("/sites/webb-images/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await page.check(`#${QUESTIONS[0].id}-0`);
    await expect(page.locator("#notice-text")).toContainText("does not allow saving");
  });
});

test.describe("language", () => {
  test("switching to Swedish translates everything and is remembered", async ({ page }) => {
    await open(page);
    await page.click('[data-ui-lang="sv"]');
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("h1")).toHaveText("Webbs bilder");
    await expect(page.locator("#shown")).toHaveText(`${IMAGES.length} av ${IMAGES.length} bilder visas.`);
    await expect(page.locator('#grid li[data-id="weic2411a"] h3')).toHaveText("Hästhuvudnebulosan");
    await expect(page.locator('#grid li[data-id="weic2411a"] .credit')).toContainText("Bild: ESA/Webb, NASA, CSA");
    expect(await stored(page, "lang")).toBe("sv");
    await page.locator('#grid [data-open="weic2205a"]').click();
    await expect(page.locator("#v-facts")).toContainText("omkring 7\u2009600 ljusår");
    await page.keyboard.press("Escape");
    await expectNoBrokenNumbers(page);
    await page.reload();
    await expect(page.locator("h1")).toHaveText("Webbs bilder");
  });

  test("the browser language is used when nothing is stored", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE" });
    const page = await context.newPage();
    await page.goto("/sites/webb-images/");
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await context.close();
  });
});
