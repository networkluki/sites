// The page in a real browser: the stage with mouse, keyboard and touch-sized buttons, what is drawn against
// what is said, links and storage, both languages, the tools, the games and the quiz.
import { ANIMALS, EXTINCT, getAnimal } from "../animals.js";
import { getPlace, project } from "../finds.js";
import { rightOrder } from "../games.js";
import { MAX_ITEMS } from "../lineup.js";
import { MYTHS } from "../myths.js";
import { QUESTIONS } from "../quiz.js";
import { SOURCES } from "../sources.js";
import { drawn, expect, expectNoBrokenText, item, lineup, open, ready, stored, test, NS } from "./helpers.mjs";

const FAMOUS = ["human", "velociraptor", "stegosaurus", "triceratops", "tyrannosaurus"];
const fact = (page, key) => page.locator(`#about [data-fact="${key}"]`).textContent();
const metresIn = (text) => [...text.matchAll(/([\d.]+)\u00a0(c?m)/g)].map((m) => Number(m[1]) / (m[2] === "cm" ? 100 : 1));
/** Pixels per metre, worked out from the person, whose height is known. */
const scaleOf = async (page, height = 1.7) => (await drawn(page, "human")).height / height;

test.describe("the stage", () => {
  test("starts with a person and four dinosaurs, says what is there, and has no broken text", async ({ page }) => {
    await open(page);
    expect(await lineup(page)).toEqual(FAMOUS);
    await expect(page.locator("#stage-summary")).toHaveText(/Person, 170 cm; Velociraptor, 1\.79 m; .*Tyrannosaurus, 12\.4 m\./);
    await expect(page.locator("#about-name")).toHaveText("Velociraptor");
    await expectNoBrokenText(page);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("#stage-summary")).toContainText("12,4 m");
    await expectNoBrokenText(page);
  });

  test("what is drawn is as large as the text says, for every animal, beside the same person", async ({ page }) => {
    await open(page);
    // In groups of nine beside the person; the outline is measured on the screen.
    for (let i = 0; i < ANIMALS.length; i += 9) {
      const ids = ANIMALS.slice(i, i + 9).map((a) => a.id);
      await page.evaluate((hash) => { window.location.hash = hash; }, `#s=human,${ids.join(",")}`);
      await expect.poll(() => lineup(page)).toEqual(["human", ...ids]);
      for (const id of ids) {
        await page.locator("#chosen").selectOption(id);
        await page.locator("#near").click();
        const seen = metresIn(await page.locator("#zoom-value").textContent())[0];
        const perMetre = (await page.locator("#stage svg").evaluate((el) => el.getBoundingClientRect().width)) / seen;
        const text = metresIn(await fact(page, "drawn"));
        const box = await drawn(page, id);
        const by = await page.locator('#about [data-fact="wingspan"], #about [data-fact="height"], #about [data-fact="length"]').getAttribute("data-fact");
        const [ground, high] = by === "length" ? [text[1], text[2]] : by === "height" ? [text[1], text[0]] : [text[0], null];
        // 2 % and the rounding of the printed figures (never more than half a centimetre in the last place).
        const near = (px, m, what) => expect(Math.abs(px / perMetre / m - 1), `${id} ${what}: ${px / perMetre} m drawn, ${m} m said`).toBeLessThan(0.02 + 0.03);
        near(box.width, ground, "ground");
        if (high) near(box.height, high, "height");
        const [low, top] = getAnimal(id).size;
        expect(Math.abs(text[0] - (low + top) / 2), `${id}: the middle of the range`).toBeLessThan(0.051);
      }
    }
  });

  test("the exact outline on the screen keeps the scale of the person within 2 %", async ({ page }) => {
    await open(page, { hash: "#s=human,car,bus,stegosaurus,tyrannosaurus,diplodocus" });
    const k = await scaleOf(page);
    for (const id of ["stegosaurus", "tyrannosaurus", "diplodocus", "car", "bus"]) {
      const box = await drawn(page, id);
      const data = await item(page, id).evaluate((el) => [Number(el.dataset.width), Number(el.dataset.height)]);
      expect(Math.abs(box.width / k / data[0] - 1), id).toBeLessThan(0.02);
      expect(Math.abs(box.height / k / data[1] - 1), id).toBeLessThan(0.02);
    }
    const bus = await drawn(page, "bus");
    expect(Math.abs(bus.width / k / 12 - 1)).toBeLessThan(0.02);
    expect(Math.abs((await drawn(page, "stegosaurus")).width / k / 7.3 - 1)).toBeLessThan(0.02);
  });

  test("the person's height changes only the person, and the lowest and highest figures change the animals", async ({ page }) => {
    await open(page);
    const ratio = async () => (await drawn(page, "human")).height / (await drawn(page, "stegosaurus")).height;
    const before = await ratio();
    await page.locator("#human").fill("85");
    await expect(page.locator("#human-value")).toHaveText("85 cm");
    expect(await ratio()).toBeCloseTo(before / 2, 2);
    await page.locator("#human").fill("170");
    await page.locator('#sizes input[value="high"]').check({ force: true });
    await page.locator("#chosen").selectOption("stegosaurus");
    expect(await fact(page, "drawn")).toContain("9\u00a0m along");
    expect(await ratio()).toBeCloseTo((before * 7.3) / 9, 2);
    await page.locator('#sizes input[value="low"]').check({ force: true });
    expect(await fact(page, "drawn")).toContain("5.6\u00a0m along");
  });

  test("adding, removing and the limit", async ({ page }) => {
    await open(page);
    await page.locator("#pick").selectOption("giraffatitan");
    await page.locator("#add").click();
    expect(await lineup(page)).toEqual([...FAMOUS, "giraffatitan"]);
    await expect(page.locator("#live")).toHaveText("Giraffatitan was added.");
    await expect(page.locator("#about-name")).toHaveText("Giraffatitan");
    await page.locator("#remove").click();
    expect(await lineup(page)).toEqual(FAMOUS);
    for (const id of ANIMALS.map((a) => a.id).filter((x) => !FAMOUS.includes(x)).slice(0, MAX_ITEMS - FAMOUS.length)) { await page.locator("#pick").selectOption(id); await page.locator("#add").click(); }
    expect((await lineup(page)).length).toBe(MAX_ITEMS);
    await page.locator("#pick").selectOption("bus");
    await page.locator("#add").click();
    await expect(page.locator("#notice")).toContainText(`room for ${MAX_ITEMS}`);
    expect((await lineup(page)).length).toBe(MAX_ITEMS);
    for (let i = 0; i < MAX_ITEMS; i += 1) await page.locator("#remove").click();
    await expect(page.locator("#stage-summary")).toHaveText("Nothing is on the ground. Add an animal.");
    await expect(page.locator("#about")).toBeHidden();
    await expect(page.locator("#turn")).toBeDisabled();
  });

  test("ready-made line-ups, turning, feathers and the older pictures", async ({ page }) => {
    await open(page);
    await page.locator("#ready").selectOption("raptors");
    expect(await lineup(page)).toEqual(["human", "velociraptor", "deinonychus", "utahraptor"]);
    await expect(item(page, "deinonychus").locator(".feather.inferred")).toHaveCount(1);
    await expect(item(page, "velociraptor").locator(".feather.sure")).toHaveCount(1);
    await page.locator("#chosen").selectOption("deinonychus");
    await expect(page.locator("#about")).toContainText("inferred from close relatives, not found");
    await page.locator("#view-then").check({ force: true });
    await expect(item(page, "deinonychus").locator(".feather")).toHaveCount(0);
    await expect(page.locator("#view-then")).toBeFocused();
    await page.locator("#view-now").check({ force: true });
    await page.locator("#feathers").uncheck();
    await expect(page.locator("#stage .feather")).toHaveCount(0);
    const transform = () => item(page, "deinonychus").locator(".figure-body").getAttribute("transform");
    expect(await transform()).not.toContain("scale(-");
    await page.locator("#turn").click();
    expect(await transform()).toContain("scale(-");
    await page.locator("#pick").selectOption("tyrannosaurus");
    await page.locator("#add").click();
    const low = metresIn(await fact(page, "drawn"))[2];
    await page.locator("#view-then").check({ force: true });
    expect(metresIn(await fact(page, "drawn"))[2]).toBeGreaterThan(low * 1.3);
  });

  test("zoom from the largest to a chicken", async ({ page }) => {
    await open(page, { hash: "#s=chicken,human,argentinosaurus" });
    expect((await drawn(page, "chicken")).width).toBeLessThan(25);
    await page.locator("#chosen").selectOption("chicken");
    await page.locator("#near").click();
    expect((await drawn(page, "chicken")).height).toBeGreaterThan(120);
    await expect(item(page, "chicken")).toBeInViewport();
    await page.locator("#fit").click();
    await expect(page.locator("#zoom")).toHaveValue("0");
    await page.locator("#zoom").fill("60");
    const before = (await drawn(page, "chicken")).left;
    await page.locator("#pan-right").click();
    expect((await drawn(page, "chicken")).left).toBeLessThan(before);
    await page.locator("#pan-left").click();
    expect((await drawn(page, "chicken")).left).toBeCloseTo(before, 0);
  });

  test("the keyboard moves, chooses and removes, and the focus stays on the animal", async ({ page }) => {
    await open(page);
    await item(page, "triceratops").focus();
    await expect(page.locator("#about-name")).toHaveText("Triceratops");
    await expect(item(page, "triceratops")).toHaveAttribute("aria-pressed", "true");
    const gap = async () => (await drawn(page, "triceratops")).left - (await drawn(page, "stegosaurus")).left;
    const before = await gap();
    await page.keyboard.press("ArrowRight");
    const one = await gap();
    expect(one).toBeGreaterThan(before + 5);
    await page.keyboard.press("ArrowLeft");
    expect(await gap()).toBeCloseTo(before, 0);
    await page.keyboard.press("Shift+ArrowLeft");
    expect(await gap()).toBeLessThan(before - (one - before) * 3);
    await expect(item(page, "triceratops")).toBeFocused();
    await page.keyboard.press("Delete");
    expect(await lineup(page)).toEqual(FAMOUS.filter((id) => id !== "triceratops"));
    await expect(item(page, "tyrannosaurus")).toBeFocused();
    await page.locator("#left").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#left")).toBeFocused();
  });

  test("dragging follows the pointer, and dragging the background pans when zoomed in", async ({ page }) => {
    await open(page);
    const box = await drawn(page, "stegosaurus");
    const stage = await page.locator("#stage").boundingBox();
    const start = [box.left + box.width / 2, stage.y + stage.height - 53 - box.height * 0.45];
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(start[0] + 30, start[1], { steps: 3 });
    await page.mouse.move(start[0] + 60, start[1] + 4, { steps: 3 });
    expect((await drawn(page, "stegosaurus")).left - box.left).toBeCloseTo(60, 0);
    await page.mouse.up();
    await expect(page.locator("#about-name")).toHaveText("Stegosaurus");
    expect(JSON.parse(await stored(page, "lineup")).items.find((i) => i.id === "stegosaurus").move).toBeGreaterThan(0.5);
    await page.locator("#zoom").fill("40");
    const before = (await drawn(page, "stegosaurus")).left;
    await page.mouse.move(stage.x + 400, stage.y + 20);
    await page.mouse.down();
    await page.mouse.move(stage.x + 350, stage.y + 20, { steps: 4 });
    await page.mouse.up();
    expect((await drawn(page, "stegosaurus")).left - before).toBeCloseTo(-50, 0);
  });
});

test.describe("links, storage and language", () => {
  test("the line-up and the language are remembered", async ({ page }) => {
    await open(page);
    await page.locator("#ready").selectOption("horns");
    await page.locator("#human").fill("120");
    await page.locator('[data-ui-lang="sv"]').click();
    await page.reload();
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Dinosaurier i rätt skala");
    expect((await lineup(page))[1]).toBe("psittacosaurus");
    await expect(page.locator("#human")).toHaveValue("120");
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("a link shows another line-up without touching the stored one", async ({ page }) => {
    const mine = JSON.stringify({ v: 1, items: [{ id: "bus" }, { id: "spinosaurus", old: true }], size: "high", human: 150, feathers: true });
    await open(page, { hash: "#s=human,ostrich&h=99", local: { [`${NS}.lineup`]: mine } });
    expect(await lineup(page)).toEqual(["human", "ostrich"]);
    await expect(page.locator("#notice")).toContainText("has not been changed");
    await page.locator("#human").fill("111");
    await expect.poll(() => page.evaluate(() => window.location.hash)).toContain("h=111");
    expect(await stored(page, "lineup")).toBe(mine);
    await page.locator("#notice-mine").click();
    expect(await lineup(page)).toEqual(["bus", "spinosaurus"]);
    await expect(page.locator("#human")).toHaveValue("150");
    expect(await page.evaluate(() => window.location.hash)).toBe("");
    expect(await stored(page, "lineup")).toBe(mine);
    // A second link in the same tab, this time kept.
    await page.evaluate(() => { window.location.hash = "#s=chicken"; });
    await expect.poll(() => lineup(page)).toEqual(["chicken"]);
    await page.locator("#notice-keep").click();
    expect(JSON.parse(await stored(page, "lineup")).items.map((i) => i.id)).toEqual(["chicken"]);
    await expect(page.locator("#notice")).toContainText("your own");
  });

  test("the copied link opens the same picture", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await page.locator("#ready").selectOption("giants");
    await page.locator('#sizes input[value="high"]').check({ force: true });
    await page.locator("#share").click();
    await expect(page.locator("#notice")).toContainText("copied");
    const url = await page.evaluate(() => navigator.clipboard.readText());
    expect(url).toMatch(/\/sites\/dinosaurs\/#s=human,bus,giraffatitan,diplodocus,argentinosaurus&size=high$/);
    await page.goto("about:blank");
    await page.goto(url);
    await ready(page);
    expect((await lineup(page)).length).toBe(5);
    // It is the reader's own line-up too, so nothing is said about a link.
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("a broken link says what was left out", async ({ page }) => {
    await open(page, { hash: "#s=human,dragon&h=3&x=<b>" });
    expect(await lineup(page)).toEqual(["human"]);
    await expect(page.locator("#notice-text")).toContainText("left out: x, s, h");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("broken storage is backed up and said", async ({ page }) => {
    await open(page, { local: { [`${NS}.lineup`]: "{broken", [`${NS}.progress`]: "[]" } });
    expect(await lineup(page)).toEqual(FAMOUS);
    await expect(page.locator("#notice")).toContainText("A copy has been kept");
    expect(await stored(page, "lineup.backup")).toBe("{broken");
    expect(await stored(page, "progress.backup")).toBe("[]");
  });

  test("with blocked storage everything works for the visit", async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ["getItem", "setItem"]) if (!window.name) Storage.prototype[name] = function blocked() { throw new DOMException("blocked", "SecurityError"); };
    });
    await page.goto("/sites/dinosaurs/");
    await ready(page);
    await expect(page.locator("#notice")).toContainText("nothing is remembered");
    await page.locator('[data-ui-lang="sv"]').click();
    await page.locator("#ready").selectOption("small");
    expect((await lineup(page))[0]).toBe("chicken");
    await expect(page.locator("#notice")).toContainText("inget blir ihågkommet");
  });

  test("the browser's language is used the first time", async ({ browser }) => {
    for (const [locale, lang] of [["sv-SE", "sv"], ["de-DE", "en"]]) {
      const context = await browser.newContext({ locale });
      const page = await context.newPage();
      await page.goto(`${test.info().project.use.baseURL}/sites/dinosaurs/`);
      await ready(page);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await context.close();
    }
  });

  test("a change of language keeps what is open, chosen and typed", async ({ page }) => {
    await open(page);
    await page.locator('details[data-branch="theropods"] > summary').click();
    await page.locator("#why-mass > summary").click();
    await page.locator("#meet-a").selectOption("triceratops");
    await page.locator("#filter-group").selectOption("horns");
    await page.locator("#glossary-search").fill("zir");
    await page.locator("#quiz-list input").nth(1).check();
    const pick = await page.locator("#pick").inputValue();
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator('[data-ui-lang="sv"]')).toBeFocused();
    await expect(page.locator('details[data-branch="theropods"]')).toHaveAttribute("open", "");
    await expect(page.locator("#why-mass")).toHaveAttribute("open", "");
    await expect(page.locator("#meet-a")).toHaveValue("triceratops");
    await expect(page.locator("#filter-group")).toHaveValue("horns");
    await expect(page.locator("#pick")).toHaveValue(pick);
    await expect(page.locator("#glossary-list dt")).toHaveText(["Zirkon (Zircon)"]);
    await expect(page.locator("#quiz-list input").nth(1)).toBeChecked();
    await expect(page.locator("#gallery li")).toHaveCount(ANIMALS.filter((a) => a.group === "horns").length);
  });

  test("a link to a place in the page goes there", async ({ page }) => {
    await open(page, { hash: "#quiz" });
    await expect(page.locator("#quiz-title")).toBeInViewport();
    expect(await lineup(page)).toEqual(FAMOUS);
    expect(await page.evaluate(() => window.location.hash)).toBe("#quiz");
  });
});

test.describe("the animals, time, map and tree", () => {
  test("the gallery filters, and its buttons put animals in and take them away", async ({ page }) => {
    await open(page);
    await expect(page.locator("#gallery li")).toHaveCount(ANIMALS.length);
    await page.locator("#filter-period").selectOption("triassic");
    await page.locator("#filter-group").selectOption("sauropod");
    await expect(page.locator("#gallery .tile-name")).toHaveText(["Eoraptor", /Plateo.?saurus/]);
    const tile = page.locator('#gallery [data-toggle="plateosaurus"]');
    await tile.click();
    await expect(tile).toHaveAttribute("aria-pressed", "true");
    expect(await lineup(page)).toContain("plateosaurus");
    await tile.click();
    await expect(tile).toHaveAttribute("aria-pressed", "false");
    expect(await lineup(page)).not.toContain("plateosaurus");
    await expect(tile).toBeFocused();
  });

  test("could they have met: figures from the data", async ({ page }) => {
    await open(page);
    await expect(page.locator("#meet-text")).toHaveText(/^No\. At least 77 million years.*Tyrannosaurus is closer in time to us, at 68–66|^No\. At least 77 million years.*Tyrannosaurus is closer in time to us, at 66–68/);
    await page.locator("#meet-b").selectOption("triceratops");
    await expect(page.locator("#meet-text")).toContainText("overlap by 2 million years");
    await page.locator("#meet-b").selectOption("tyrannosaurus");
    await expect(page.locator("#meet-text")).toHaveText("Choose two different animals.");
  });

  test("the timeline draws every bar at its age, and the slider says who was alive", async ({ page }) => {
    await open(page);
    const width = await page.locator("#timeline svg").evaluate((el) => el.viewBox.baseVal.width);
    const x = (age) => 6 + ((252 - age) / 186) * (width - 12);
    for (const a of EXTINCT) {
      const bar = await page.locator(`#timeline [data-animal="${a.id}"] .bar`).evaluate((el) => [el.x.baseVal.value, el.width.baseVal.value]);
      expect(bar[0], a.id).toBeLessThan(x(a.age[0]) + 0.1);
      expect(bar[0] + bar[1], a.id).toBeCloseTo(x(a.age[1]), 0);
    }
    await page.locator("#moment").fill("67");
    await expect(page.locator("#moment-text")).toContainText("Late Cretaceous. Of our dinosaurs: Ankylosaurus");
    await expect(page.locator('#timeline .line.on[data-animal="tyrannosaurus"]')).toHaveCount(1);
    await expect(page.locator('#timeline .line.on[data-animal="stegosaurus"]')).toHaveCount(0);
    for (const end of ["min", "max"]) {
      await page.locator("#moment").fill(await page.locator("#moment").getAttribute(end));
      await expect(page.locator("#moment-text")).toContainText(end === "min" ? "Late Cretaceous" : "Early Triassic");
    }
    await page.locator("#moment").fill("245");
    await expect(page.locator("#moment-text")).toContainText("not proof that there were none");
  });

  test("the map: a click on a dot, the list and Sweden", async ({ page }) => {
    await open(page);
    const p = getPlace("kemkem");
    await page.locator("#world").scrollIntoViewIfNeeded();
    const box = await page.locator("#world svg").boundingBox();
    const [x, y] = project([p.lon, p.lat]);
    await page.locator("#world").click({ position: { x: x * box.width, y: y * box.height } });
    await expect(page.locator("#place")).toHaveValue("kemkem");
    await expect(page.locator("#place-text")).toContainText("Spinosaurus");
    await page.locator("#place").selectOption("kristianstad");
    await expect(page.locator("#place-text")).toContainText("See the text about Sweden");
    await expect(page.locator("#sweden-cards article")).toHaveCount(3);
    await expect(page.locator("#sweden-cards")).toContainText("no scientific description");
  });

  test("the tree opens, changes shape and puts animals in the picture", async ({ page }) => {
    await open(page);
    await expect(page.locator('#branches [data-branch="dinosaurs"] > summary')).toContainText("50 here");
    await page.locator("#tree-open").click();
    await expect(page.locator("#branches details:not([open])")).toHaveCount(0);
    await expect(page.locator("#branches [data-toggle]")).toHaveCount(ANIMALS.filter((a) => a.dinosaur).length);
    await page.locator('#branches [data-toggle="maiasaura"]').click();
    expect(await lineup(page)).toContain("maiasaura");
    await page.locator('#tree-kind input[value="proposal"]').check({ force: true });
    await expect(page.locator('#tree-kind input[value="proposal"]')).toBeFocused();
    await expect(page.locator('[data-branch="ornithoscelida"] > .twig > [data-branch="theropods"]')).toHaveCount(1);
    await expect(page.locator("#tree-text")).toContainText("not settled");
    await page.locator("#tree-close").click();
    await expect(page.locator("#branches details[open]")).toHaveCount(0);
  });
});

test.describe("how do we know", () => {
  test("the chain of odds: the product, a try and the way back", async ({ page }) => {
    await open(page);
    await expect(page.locator("#odds-total")).toHaveText("All together: 1 in 80,000,000");
    await page.locator("#fossil-run").click();
    await expect(page.locator("#fossil-text")).toHaveText(/^This time \d+ became a find\. On average it is 31(\.3)?\.$/);
    await page.locator("#odds-found").selectOption("1");
    await expect(page.locator("#odds-total")).toHaveText("All together: 1 in 4,000,000");
    await expect(page.locator("#fossil-text")).toHaveText("Press the button to try.");
    await page.locator("#fossil-reset").click();
    await expect(page.locator("#odds-found")).toHaveValue("20");
  });

  test("ash: the range appears when both layers are measured, and the answer is the hidden age", async ({ page }) => {
    await open(page);
    await page.locator('[data-measure="above"]').click();
    await expect(page.locator("#dating-text")).toHaveText("Measure crystals in both layers.");
    for (let i = 0; i < 4; i += 1) for (const layer of ["above", "below"]) await page.locator(`[data-measure="${layer}"]`).click();
    await expect(page.locator('[data-layer="above"]')).toContainText("15 crystals");
    const [young, old] = (await page.locator("#dating-text").textContent()).match(/[\d.]+/g).map(Number);
    expect(old).toBeGreaterThan(young);
    const truth = Number(await page.locator("#sandwich").getAttribute("data-truth"));
    await page.locator("#dating-show").click();
    await expect(page.locator("#dating-text")).toContainText(`it is ${truth.toFixed(1)} million years old`);
    await expect(page.locator("#dating-text")).toContainText(/holds|missed/);
    await page.locator("#dating-new").click();
    await expect(page.locator("#dating-text")).toHaveText("Measure crystals in both layers.");
  });

  test("growth rings: as many circles as rings, and the answer adds the lost ones", async ({ page }) => {
    await open(page);
    const age = Number(await page.locator("#rings").getAttribute("data-age"));
    const shown = await page.locator("#ring-picture .ring").count();
    expect(age).toBeGreaterThan(shown);
    await page.locator("#ring-check").click();
    await expect(page.locator("#ring-text")).toContainText("from 1 to 60");
    await page.locator("#ring-guess").fill(String(age));
    await page.locator("#ring-guess").press("Enter");
    await expect(page.locator("#ring-text")).toHaveText(`Right on. ${shown} rings show, and ${age - shown} are gone in the hollow: ${age} years.`);
    await page.locator("#ring-new").click();
    await expect(page.locator("#ring-guess")).toHaveValue("");
  });

  test("speed and mass: the examples give the published figures, and the sliders follow", async ({ page }) => {
    await open(page);
    await page.locator('[data-track="latorre6b"]').click();
    await expect(page.locator('[data-out="alexander"]')).toHaveText("11.6 m/s, 42 km/h");
    await expect(page.locator('[data-out="ruiz"]')).toHaveText("10.5 m/s, 38 km/h");
    await expect(page.locator("#speed-text")).toContainText("a run");
    await expect(page.locator("#speed-text")).toContainText("11.6 and 10.5 m/s, with a range of 8.8 to 12.4");
    await page.locator("#stride").fill("150");
    await expect(page.locator("#speed-text")).toContainText("a walk");
    await expect(page.locator('#track-examples [aria-pressed="true"]')).toHaveCount(0);
    await page.locator("#foot").fill("10");
    await page.locator("#stride").fill("900");
    await expect(page.locator("#speed-text")).toContainText("does not fit any track");
    await page.locator('[data-mass="giraffe"]').click();
    await expect(page.locator('#mass-kind input[value="four"]')).toBeChecked();
    await expect(page.locator("#mass-text")).toContainText(/About 35\.8.tonnes/);
    await expect(page.locator("#mass-text")).toContainText(/animal: 35\.78.tonnes/);
    await page.locator("#girth").fill("300");
    await expect(page.locator("#mass-text")).not.toContainText("Published");
    await expect(page.locator("#bite-chart svg")).toHaveAttribute("aria-label", /3 studies/);
  });
});

test.describe("games, quiz, words and sources", () => {
  test("guess the size: eight rounds, points and the best result", async ({ page }) => {
    await open(page);
    let points = 0;
    for (let round = 0; round < 8; round += 1) {
      const a = getAnimal(await page.locator("#guess").getAttribute("data-animal"));
      const middle = (a.size[0] + a.size[1]) / 2;
      if (round) await page.locator("#guess-size").fill(String(Math.round((1000 * Math.log(middle / 0.2)) / Math.log(45 / 0.2))));
      else await page.locator("#guess-size").fill("0");
      await page.locator("#guess-go").click();
      const got = Number((await page.locator("#guess-text").textContent()).match(/^\d/)[0]);
      if (round) expect(got, a.id).toBeGreaterThanOrEqual(2);
      points += got;
      await expect(page.locator("#guess-round")).toContainText(`Points: ${points}`);
      if (round < 7) await page.locator("#guess-go").click();
    }
    await expect(page.locator("#guess-text")).toContainText(`Done: ${points} of 24`);
    expect(JSON.parse(await stored(page, "progress")).guess).toBe(points);
    await expect(page.locator("#guess-best")).toHaveText(`Best so far: ${points} of 24.`);
    await page.locator("#guess-go").click();
    await expect(page.locator("#guess-round")).toHaveText("Round 1 of 8. Points: 0");
  });

  test("who came first: sorted with the keyboard, the focus follows, and a full score", async ({ page }) => {
    await open(page);
    const ids = () => page.locator("#order-list li").evaluateAll((list) => list.map((li) => li.dataset.animal));
    const second = (await ids())[1];
    const up = page.locator(`#order-list [data-animal="${second}"] [data-step="-1"]`);
    await up.focus();
    await page.keyboard.press("Enter");
    expect((await ids())[0]).toBe(second);
    await expect(page.locator(`#order-list [data-animal="${second}"] button:focus`)).toHaveCount(1);
    for (let round = 0; round < 4; round += 1) {
      const right = rightOrder(await ids());
      for (let to = 0; to < 5; to += 1) while ((await ids()).indexOf(right[to]) > to) await page.locator(`#order-list [data-animal="${right[to]}"] [data-step="-1"]`).click();
      await page.locator("#order-go").click();
      await expect(page.locator("#order-text")).toContainText("5 of 5 in the right place.");
      if (round < 3) await page.locator("#order-go").click();
    }
    await expect(page.locator("#order-text")).toContainText("Done: 20 of 20");
    expect(JSON.parse(await stored(page, "progress")).order).toBe(20);
  });

  test("the quiz: right and wrong answers, kept, and cleared", async ({ page }) => {
    await open(page);
    for (const [i, q] of QUESTIONS.entries()) await page.locator(`#${q.id}-${i === 0 ? (q.answer + 1) % 3 : q.answer}`).check();
    await expect(page.locator("#quiz-score")).toHaveText("11 right of 12 answered. 12 questions.");
    await expect(page.locator(`#quiz-${QUESTIONS[0].id} .feedback`)).toContainText("The answer is:");
    await expect(page.locator(`#${QUESTIONS[11].id}-${QUESTIONS[11].answer}`)).toBeFocused();
    await page.reload();
    await ready(page);
    await expect(page.locator("#quiz-score")).toContainText("11 right");
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-score")).toContainText("0 right of 0");
  });

  test("myths, the table, words and sources are all there, and the numbers lead to the sources", async ({ page }) => {
    await open(page);
    await expect(page.locator("#myth-cards article")).toHaveCount(MYTHS.length);
    await page.locator("#names-fold > summary").click();
    await expect(page.locator("#names-table tbody tr")).toHaveCount(ANIMALS.length);
    await expect(page.locator('[data-row="stegosaurus"]')).toContainText("5.6–9");
    await expect(page.locator("#source-list li")).toHaveCount(SOURCES.length);
    await page.locator("#glossary-search").fill("nothing like it");
    await expect(page.locator("#glossary-count")).toHaveText("No word fits.");
    const link = page.locator("#myth-cards .ref").first();
    const target = await link.getAttribute("href");
    await link.click();
    await expect(page.locator(target)).toBeInViewport();
    expect(await page.locator("a.ref").evaluateAll((list) => list.filter((a) => !document.querySelector(a.getAttribute("href"))).length)).toBe(0);
    await expectNoBrokenText(page);
  });

  test("every control has a name, and headings go down one step at a time", async ({ page }) => {
    await open(page);
    const bad = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll("button, select, input, summary, a[href], [role=button], svg[role=img]")) {
        const name = el.getAttribute("aria-label") || (el.labels && [...el.labels].map((l) => l.textContent).join("").trim()) || el.textContent.trim();
        if (!name) out.push(`${el.tagName}#${el.id}`);
      }
      let level = 0;
      for (const h of document.querySelectorAll("h1, h2, h3, h4")) { const n = Number(h.tagName[1]); if (n > level + 1) out.push(`${h.tagName} ${h.textContent} after h${level}`); level = n; }
      return out;
    });
    expect(bad).toEqual([]);
  });
});

test("sentences on the cards start with a capital letter in both languages", async ({ page }) => {
  await open(page);
  for (const lang of ["en", "sv"]) {
    await page.locator(`[data-ui-lang="${lang}"]`).click();
    // The source list is left out: a journal is really called eLife.
    const small = await page.evaluate(() => [...document.querySelectorAll("main p, main li:not(#source-list li), main dd")].map((el) => el.textContent.match(/[a-zåäö]{3,}\. [a-zåäö]\S*/)?.[0]).filter(Boolean));
    expect(small, lang).toEqual([]);
  }
});
