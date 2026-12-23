// The page in a real browser: every section used the way a visitor would.
import { expect, expectCleanText, open, slide, stored, test, NS } from "./helpers.mjs";
import { DINOSAURS, ENTRIES, SCENES, getEntry } from "../data/index.js";
import { rightOrder } from "../game.js";
import { QUIZ } from "../quiz.js";

const plain = (text) => text.replace(/\u00a0/g, " ");
const hashOf = (page) => page.evaluate(() => location.hash);

test.describe("timeline", () => {
  test("zoom with buttons, keys, bands and groups; the link follows", async ({ page }) => {
    await open(page);
    await expect(page.locator("#summary")).toHaveText(`The window: 4.6 billion years ago to today. It holds ${ENTRIES.length} of the ${ENTRIES.length} entries that match.`);
    await expect(page.locator("#zoom-out")).toBeDisabled();
    await page.locator("#jump").selectOption("jurassic");
    await expect(page.locator("#summary")).toContainText("201.4–143.1 million years ago");
    await expect(page.locator('.marker[data-entry="birds"]')).toBeVisible();
    await expect(page.locator('.marker[data-entry="goe"]')).toHaveCount(0);
    await expect.poll(() => hashOf(page)).toBe("#t=201.4-143.1");
    await page.locator("#zoom-out").click();
    await expect(page.locator("#jump")).toHaveValue("custom");
    await page.locator("#stage").focus();
    await page.keyboard.press("0");
    await expect(page.locator("#jump")).toHaveValue("whole");
    await expect.poll(() => hashOf(page)).toBe("");
    await page.keyboard.press("+");
    await page.keyboard.press("+");
    const before = await page.locator("#summary").textContent();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#summary")).not.toHaveText(before);
    await page.keyboard.press("0");
    await page.locator('[data-unit="cretaceous"]').click();
    await expect(page.locator("#jump")).toHaveValue("cretaceous");
    await page.keyboard.press("0");
    // Pressing the groups again and again ends with a window without groups.
    for (let i = 0; i < 12 && (await page.locator(".group").count()); i += 1) await page.locator(".group").first().click();
    await expect(page.locator(".group")).toHaveCount(0);
    expect(await page.locator(".marker").count()).toBeGreaterThan(0);
    await expectCleanText(page);
  });

  test("drag to move; a drag never opens an entry", async ({ page }) => {
    await open(page, { hash: "#t=252-66" });
    const marker = page.locator(".marker").first();
    const box = await marker.boundingBox();
    const before = await page.locator("#summary").textContent();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 24, { steps: 5 });
    await page.mouse.up();
    await expect(page.locator("#summary")).not.toHaveText(before);
    await expect(page.locator("#detail")).toBeHidden();
    // A short drag by the edge of a label, which follows along and is still under the pointer at the end.
    await page.evaluate(() => { location.hash = "#t=80-50"; });
    await expect(page.locator("#jump")).toHaveValue("custom");
    await expect(page.locator("#summary")).toContainText("80–50 million");
    const steady = page.locator('.marker[data-entry="ext-cretaceous"]');
    const at = await steady.boundingBox();
    const summary = await page.locator("#summary").textContent();
    await page.mouse.move(at.x + 2, at.y + 20);
    await page.mouse.down();
    await page.mouse.move(at.x + 14, at.y + 20, { steps: 4 });
    await expect(page.locator("#summary")).not.toHaveText(summary);
    await page.mouse.up();
    await expect.poll(async () => Math.round((await steady.boundingBox()).x - at.x), "the label follows the pointer").toBe(12);
    await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
    await expect(page.locator("#detail")).toBeHidden();
    await steady.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#detail-title")).toBeFocused();
    await page.keyboard.press("Escape");
    await page.locator(".marker").first().click();
    await expect(page.locator("#detail")).toBeVisible();
  });

  test("the true scale, filters, search and the table", async ({ page }) => {
    await open(page, { lang: "sv" });
    await page.locator('[data-scale="true"]').click();
    // On the true scale the Cenozoic is 66 / 4,600 of the width.
    const share = await page.evaluate(() => document.querySelector('[data-unit="cenozoic"]').getBoundingClientRect().width / document.getElementById("stage").clientWidth);
    expect(share).toBeCloseTo(66 / 4600, 2);
    await page.locator("#filters > summary").click();
    await page.locator('#cats input[value="sweden"]').check();
    await page.locator('[data-table="1"]').click();
    const swedish = ENTRIES.filter((e) => e.cat === "sweden");
    await expect(page.locator("#entry-rows tr")).toHaveCount(swedish.length);
    await expect(page.locator("#entry-rows tr").first()).toContainText(swedish[0].sv.title);
    await page.locator("#q").fill("MAMMUT");
    await expect(page.locator("#entry-rows tr")).toHaveCount(1);
    await page.locator("#q").fill("<img src=x onerror=alert(1)>");
    await expect(page.locator("#entry-rows")).toHaveText("Inga poster passar filtren.");
    await expect.poll(() => hashOf(page)).toContain("v=table");
    await page.locator("#filter-reset").click();
    await expect(page.locator("#entry-rows tr")).toHaveCount(ENTRIES.length);
    await page.locator("#cert").selectOption("hypothesis");
    await expect(page.locator("#entry-rows tr")).toHaveCount(ENTRIES.filter((e) => e.certainty === "hypothesis").length);
    await expectCleanText(page);
  });

  test("the entry dialog: from the timeline and back, step by step, sources, extinction facts", async ({ page }) => {
    await open(page, { hash: "#t=300-200" });
    const marker = page.locator('.marker[data-entry="ext-permian"]');
    await marker.focus();
    await page.keyboard.press("Enter");
    const dialog = page.locator("#detail");
    await expect(dialog).toBeVisible();
    await expect(page.locator("#detail-title")).toBeFocused();
    await expect(dialog).toContainText("251.94 million years ago");
    await expect(dialog).toContainText("Phanerozoic › Paleozoic › Permian");
    await expect(dialog).toContainText("81–96 per cent");
    await expect(dialog.locator('a[href^="https://doi.org/"]').first()).toBeVisible();
    await expect(dialog).toContainText("(summary)");
    await expect.poll(() => hashOf(page)).toContain("e=ext-permian");
    await page.locator("#detail-older").click();
    const older = ENTRIES[ENTRIES.indexOf(getEntry("ext-permian")) - 1];
    await expect(page.locator("#detail-title")).toHaveText(older.en.title);
    await page.locator("#detail-younger").click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(marker).toBeFocused();
    await expect.poll(() => hashOf(page)).toBe("#t=300-200");
    await marker.click();
    await page.locator("#detail-scene").click();
    await expect(page.locator("#scene-title")).toHaveText("Pangaea's dry interior");
    await page.locator('#near [data-entry="ext-permian"]').click();
    await page.locator("#detail-show").click();
    await expect(page.locator("#stage")).toBeFocused();
    await expect(marker).toBeVisible();
  });
});

test.describe("links, language and storage", () => {
  test("a deep link restores everything, in the browser's language, and a bad part is reported", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE" });
    const page = await context.newPage();
    await page.goto("/sites/life-on-earth/#t=66-0&s=true&w=150&d=stegosaurus.allosaurus&p=human.banana&y=k40.1000000000&e=pakicetus&hm=1");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#detail-title")).toHaveText("Valar med ben");
    await page.keyboard.press("Escape");
    await expect(page.locator("#notice-text")).toHaveText("En del av länken var ogiltig och har hoppats över: hm.");
    await expect(page.locator("#jump")).toHaveValue("cenozoic");
    await expect(page.locator("#scene-title")).toHaveText("Jättarnas skogar");
    await expect(page.locator("#dino")).toHaveValue("stegosaurus");
    await expect(page.locator("#dino2")).toHaveValue("allosaurus");
    await expect(page.locator("#tree-answer")).toHaveText("Människa och banan: den senaste gemensamma förfadern levde för ungefär 1,58 miljarder år sedan.");
    await expect(page.locator("#isotope")).toHaveValue("k40");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.locator('[data-ui-lang="en"]').click();
    await expect(page).toHaveTitle("Life on Earth");
    await expect(page.locator("#scene-title")).toHaveText("Forests of giants");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    // A new hash in the same page is read at once.
    await page.evaluate(() => { location.hash = "#w=0.0215"; });
    await expect(page.locator("#scene-title")).toHaveText("The ice age");
    await expectCleanText(page);
    await context.close();
  });

  test("damaged answers are set aside, and the page works without storage", async ({ page, browser }) => {
    await open(page, { local: { [`${NS}.progress`]: "{broken" } });
    await expect(page.locator("#notice-text")).toContainText("could not be read");
    expect(await stored(page, "progress.backup")).toBe("{broken");
    const context = await browser.newContext({ locale: "en-GB" });
    const blocked = await context.newPage();
    const errors = [];
    blocked.on("pageerror", (e) => errors.push(e.message));
    await blocked.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("no", "SecurityError"); } }));
    await blocked.goto("/sites/life-on-earth/");
    await expect(blocked.locator("html")).toHaveAttribute("data-ready", "true");
    await blocked.locator("#quiz-list input").first().check();
    await expect(blocked.locator("#quiz-score")).toContainText("1 answered");
    expect(errors).toEqual([]);
    await context.close();
  });
});

test.describe("the other sections", () => {
  test("the day and the pitch: slider, play and pause", async ({ page }) => {
    await open(page);
    await expect(page.locator("#day-now")).toHaveText("24:00:00 is today.");
    const row = page.locator("#day-rows tr", { hasText: getEntry("ext-cretaceous").en.title });
    await expect(row).toContainText("23:39:03");
    await expect(row).toContainText("20 min 56 s");
    await expect(row).toContainText("1.53 m");
    await slide(page, "day-slider", 43200);
    await expect(page.locator("#day-now")).toHaveText("12:00:00 is 2.27 billion years ago.");
    await expect(page.locator("#pitch-box svg")).toHaveAttribute("aria-label", /52\.5 m from the goal line/);
    await expect(page.locator("#day-last")).toHaveText("Latest: The Great Oxidation");
    await page.locator("#day-play").click();
    await expect(page.locator("#day-play")).toHaveText("Pause");
    await expect.poll(async () => Number(await page.locator("#day-slider").inputValue())).toBeGreaterThan(43500);
    await page.locator("#day-play").click();
    const at = await page.locator("#day-slider").inputValue();
    await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
    expect(await page.locator("#day-slider").inputValue()).toBe(at);
    // Hiding the tab stops the clock.
    await page.locator("#day-play").click();
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await expect(page.locator("#day")).toHaveAttribute("data-playing", "false");
  });

  test("with reduced motion nothing plays by itself, and playing goes in jumps", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await expect(page.locator("#day")).toHaveAttribute("data-playing", "false");
    await slide(page, "day-slider", 0);
    await page.locator("#day-play").click();
    await expect.poll(async () => Number(await page.locator("#day-slider").inputValue()), { timeout: 15000 }).toBeGreaterThan(0);
    await page.locator("#day-play").click();
    expect(Number(await page.locator("#day-slider").inputValue()) % 1800).toBe(0);
  });

  test("what lived then: every scene has a picture, facts and sources", async ({ page }) => {
    await open(page, { hash: `#w=${SCENES[0].at}` });
    await expect(page.locator("#then-prev")).toBeDisabled();
    for (const [i, scene] of SCENES.entries()) {
      if (i) await page.locator("#then-next").click();
      await expect(page.locator("#scene-title")).toHaveText(scene.en.title);
      await expect(page.locator("#scene svg")).toHaveAttribute("aria-label", new RegExp(`Schematic picture of ${scene.en.title}`));
      await expect(page.locator("#cast li")).toHaveCount(scene.cast.length);
      expect(await page.locator("#then-facts > div").count()).toBe(8);
      expect(await page.locator("#then-sources a").count()).toBeGreaterThan(0);
      await expectCleanText(page);
    }
    await expect(page.locator("#then-next")).toBeDisabled();
    await expect(page.locator("#then-facts")).toContainText("about 21 per cent (today 21)");
    await slide(page, "then-slider", 0);
    await expect(page.locator("#scene-title")).toHaveText("The young Earth");
    await expect(page.locator("#then-facts")).toContainText("no measurements reach this far back");
    // The dinosaurs offered for a time lived then.
    await page.evaluate(() => { location.hash = "#w=67"; });
    await expect(page.locator('#then-dinos [data-dino="triceratops"]')).toBeVisible();
    await expect(page.locator('#then-dinos [data-dino="stegosaurus"]')).toHaveCount(0);
    await page.locator('#then-dinos [data-dino="triceratops"]').click();
    await expect(page.locator("#dino")).toHaveValue("triceratops");
  });

  test("dinosaurs are drawn to scale next to a person of 180 cm", async ({ page }) => {
    await open(page);
    const scale = () => page.evaluate(() => { const box = (s) => document.querySelector(`#dino-stage ${s}`).getBBox(); const t = (s) => document.querySelector(`#dino-stage ${s}`).transform.baseVal.consolidate().matrix.a; return { person: box(".person").height * t(".person"), dino: box(".dino-a").width * t(".dino-a") }; });
    for (const d of DINOSAURS) {
      await page.locator("#dino").selectOption(d.id);
      const { person, dino } = await scale();
      expect(person, d.id).toBeGreaterThan(1.7);
      expect(person, d.id).toBeLessThan(1.85);
      expect(Math.abs(dino / d.length[1] - 1), `${d.id} ${dino} m`).toBeLessThan(0.03);
    }
    await page.locator("#dino").selectOption("velociraptor");
    await page.locator("#dino2").selectOption("deinonychus");
    await expect(page.locator("#dino-stage svg").first()).toHaveAttribute("aria-label", "Velociraptor, about 1.5–2.07 m long, next to a person 180 cm tall and Deinonychus, about 3.4 m long.");
    await expect(page.locator("#dino-facts")).toContainText("7–20 kg");
    await page.locator("#dino-next").click();
    await expect(page.locator("#dino")).toHaveValue("yutyrannus");
    await expect(page.locator("#dino-facts")).toContainText("Yes, found with feathers");
    await page.locator("#m-trex summary").click();
    await expect(page.locator("#m-trex")).toContainText("83 million years");
    expect(await page.locator("#dino-rows tr").count()).toBe(DINOSAURS.length);
  });

  test("the tree: choose with the lists or on the tree", async ({ page }) => {
    await open(page);
    await expect(page.locator("#tree-answer")).toHaveText("Human and chimpanzee last shared an ancestor about 6 million years ago.");
    await page.locator('[data-leaf="mouse"]').click();
    await expect(page.locator("#tree-answer")).toContainText("84 million years ago");
    await expect(page.locator("#tree-more")).toContainText("102–66 million years");
    await page.locator("#leaf-b").selectOption("banana");
    await expect(page.locator("#tree-answer")).toContainText("Human and banana last shared an ancestor about 1.58 billion years ago");
    expect(await page.locator(".branch.on").count()).toBeGreaterThan(5);
    await page.locator("#leaf-a").selectOption("banana");
    await expect(page.locator("#tree-answer")).toHaveText("Choose two different living things.");
    await expect(page.locator(".branch.on")).toHaveCount(0);
  });

  test("the half-life calculator, both ways", async ({ page }) => {
    await open(page);
    await expect(page.locator("#half-facts")).toContainText("50%");
    await page.locator("#share").fill("25");
    await page.locator("#share").press("Enter");
    await expect(page.locator("#share-out")).toHaveText("25 per cent left of C-14 means 11,500 years.");
    await expect(page.locator("#half-facts")).toContainText("25%");
    for (const bad of ["0", "101", "abc", ""]) { await page.locator("#share").fill(bad); await page.locator("#share-form button").click(); await expect(page.locator("#share-out")).toHaveText("Enter a number above 0 and up to 100."); }
    await page.locator('[data-preset="rex"]').click();
    await expect(page.locator("#isotope")).toHaveValue("u238");
    await expect(page.locator("#half-verdict")).toHaveText("This clock works for that age.");
    await page.locator("#isotope").selectOption("c14");
    await expect(page.locator("#half-verdict")).toContainText("Too old");
    await expect(page.locator("#half-facts")).toContainText("less than 0.001%");
    await expect(page.locator("#c14-text")).toContainText("11,700 half-lives");
    await expectCleanText(page);
  });

  test("the ordering game can be solved with the keyboard, and the solved round is remembered", async ({ page }) => {
    await open(page);
    const ids = () => page.locator("#cards [data-card]").evaluateAll((els) => els.map((el) => el.dataset.card));
    await page.locator("#game-check").click();
    await expect(page.locator("#game-out")).toContainText("of 5 are in the right place");
    const right = rightOrder((await ids()).map(getEntry)).map((e) => e.id);
    for (let i = 0; i < right.length; i += 1) {
      for (let at = (await ids()).indexOf(right[i]); at > i; at -= 1) { await page.locator(`[data-move="${right[i]}:-1"]`).focus(); await page.keyboard.press("Enter"); }
    }
    expect(await ids()).toEqual(right);
    await page.locator("#game-check").click();
    await expect(page.locator("#game-out")).toHaveText("All five are right!");
    await expect(page.locator("#game-new")).toBeFocused();
    expect(JSON.parse(await stored(page, "progress")).solved).toBe(1);
    await page.locator("#game-new").click();
    await expect(page.locator("#game-out")).toHaveText("");
    await expect(page.locator("#game-solved")).toHaveText("Rounds solved: 1");
  });

  test("quiz, glossary, sources and links to other pages", async ({ page }) => {
    await open(page);
    for (const q of QUIZ) await page.locator(`[data-question="${q.id}"] input[value="${q.id === "q-trex" ? 1 : q.right}"]`).check();
    await expect(page.locator("#quiz-score")).toHaveText("11 right out of 12 answered. 12 questions in all.");
    await expect(page.locator('[data-question="q-trex"]')).toContainText("Not quite. The right answer is: You. About 83 million years");
    await page.reload();
    await expect(page.locator("#quiz-score")).toContainText("11 right");
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-score")).toContainText("0 answered");
    await page.locator("#glossary-q").fill("half-life");
    await expect(page.locator("#glossary-count")).toHaveText("1 words");
    await page.locator('#dino-sources [data-source="nhm-dino"]').click();
    await expect(page.locator("#src-nhm-dino")).toBeVisible();
    const links = await page.locator("#related a").evaluateAll((els) => els.map((el) => el.href));
    expect(links).toHaveLength(5);
    for (const link of links) expect((await page.request.get(link)).status(), link).toBe(200);
    for (const id of await page.locator(".page-nav a").evaluateAll((els) => els.map((el) => el.hash))) await expect(page.locator(id)).toHaveCount(1);
  });

  test("everything reads well in Swedish too", async ({ page }) => {
    await open(page, { lang: "sv", hash: "#e=sapiens" });
    expect(plain(await page.locator("#detail-body").textContent())).toContain("för 315 000 år sedan");
    await page.keyboard.press("Escape");
    const text = await page.evaluate(() => { for (const el of document.querySelectorAll("details")) el.open = true; document.querySelector("#sources").remove(); return document.querySelector("main").innerText; });
    for (const english of ["million years", "per cent", "Uncertainty", "Established", "Choose"]) expect(text).not.toContain(english);
    await expectCleanText(page);
  });
});
