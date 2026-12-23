// The page in a browser: few, broad walks through each scene and each section.
import { CHALLENGES } from "../challenges.js";
import { QUESTIONS } from "../quiz.js";
import { SCENES, TIMED } from "../settings.js";
import { parseHash } from "../urlstate.js";
import { NS, PAGE, expect, expectNoBrokenNumbers, frames, open, out, picture, playing, step, stored, test, time } from "./helpers.mjs";

const look = (page) => page.locator("#look");
const scene = (page, id) => page.locator(`[data-scene="${id}"].btn`).click();
const atom = (page, el) => page.locator(`[data-el="${el}"]`).click();
test.describe("the lab", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 900 } });

  test("starts paused with a note; every scene paints both pictures and has its own controls", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-playing", "false");
    const seen = new Set();
    for (const id of SCENES) {
      await scene(page, id);
      await frames(page, 2);
      for (const name of ["view", "side"]) {
        const { sum, colours } = await picture(page, name);
        expect(colours, `${id} ${name}`).toBeGreaterThan(3);
        seen.add(sum);
      }
      await expect(page.locator("#transport")).toBeVisible({ visible: TIMED.includes(id) });
      await expect(page.locator(`[data-scene="${id}"].btn`)).toHaveAttribute("aria-pressed", "true");
      expect(await page.locator("#table tbody tr").count()).toBeGreaterThan(0);
      await expect(page.locator("#view-label")).toHaveText(/\S: \S/);
      await expectNoBrokenNumbers(page);
    }
    expect(seen.size, "twelve different pictures").toBe(12);
  });

  test("builder: draw ethanol with buttons, get its name, undo, and see its shape", async ({ page }) => {
    await open(page);
    await expect(look(page)).toContainText("H₂O, 18.02 g/mol: water.");
    expect(await out(page, "shape")).toBe("bent, about 104.5°");
    await page.locator("#empty").click();
    await expect(look(page)).toContainText("Empty paper");
    for (const el of ["C", "C", "O"]) await atom(page, el);
    await expect(look(page)).toContainText("still lack bonds");
    await page.locator("#complete").click();
    await expect(look(page)).toContainText("C₂H₅OH, 46.07 g/mol: ethanol.");
    await expect(page.locator("#toast")).toHaveText("✓ Challenge solved: Ethanol!");
    expect(await out(page, "mass")).toBe("46.069 g/mol");
    await page.locator("#undo").click();
    await expect(look(page)).toContainText("C₂O");
    expect(await out(page, "atoms")).toBe("3 / 48");
    await page.locator("#example").selectOption("caffeine");
    await expect(look(page)).toContainText("C₈H₁₀N₄O₂, 194.19 g/mol: caffeine.");
    await expect(page).toHaveURL(/mol=caffeine/);
    // A known molecule is not one's own drawing.
    await page.locator("#example").selectOption("cyclohexane");
    await expect(page.locator("#challenges-score")).toHaveText("1 of 15 solved");
    await page.locator("#complete").click();
    await expect(look(page)).toContainText("Not possible: no atom lacks hydrogen.");
  });

  test("builder: valence rules, double bonds, joining into a ring and more elements", async ({ page }) => {
    await open(page);
    await atom(page, "H");
    await expect(look(page)).toContainText("Not possible: O1 (oxygen) can have at most 2 bonds.");
    await page.locator("#empty").click();
    await atom(page, "C");
    await page.locator('[data-order="2"]').click();
    await atom(page, "O");
    await page.locator("#previous").click();
    await atom(page, "O");
    await expect(look(page)).toContainText("CO₂, 44.01 g/mol: carbon dioxide.");
    await page.locator("#empty").click();
    await page.locator('[data-order="1"]').click();
    for (let i = 0; i < 6; i += 1) await atom(page, "C");
    await page.locator("#partner").selectOption("0");
    await page.locator("#join-1").click();
    await page.locator("#complete").click();
    await expect(look(page)).toContainText("cyclohexane");
    await expect(page.locator("#challenge-list .done")).toHaveCount(1);
    await page.locator("#empty").click();
    await page.locator("#more-atoms").selectOption("Br");
    await page.locator("#complete").click();
    await expect(look(page)).toContainText("HBr, 80.91 g/mol: complete, but not one of the substances");
  });

  test("builder: with the keyboard on the drawing, and Tab is left alone", async ({ page }) => {
    await open(page);
    await page.locator("#empty").click();
    await page.locator("#view").focus();
    for (const key of ["n", "3", "n"]) await page.keyboard.press(key);
    await expect(look(page)).toContainText("N₂, 28.01 g/mol: nitrogen.");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#selected-name")).toHaveText("N1 (nitrogen)");
    await page.keyboard.press("Delete");
    expect(await out(page, "atoms")).toBe("1 / 48");
    await page.keyboard.press("z");
    expect(await out(page, "atoms")).toBe("2 / 48");
    await page.keyboard.press("Tab");
    await expect(page.locator("#side")).toBeFocused();
    const before = await picture(page, "side");
    await page.keyboard.press("ArrowRight");
    await frames(page, 2);
    expect((await picture(page, "side")).sum).not.toBe(before.sum);
  });

  test("builder: with the mouse: tap for an atom, drag to bond, tap a bond to change it", async ({ page }) => {
    await open(page);
    await page.locator("#empty").click();
    const box = await page.locator("#view").boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(look(page)).toContainText("C, 12.01 g/mol");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 70, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    expect(await out(page, "atoms")).toBe("2 / 48");
    // Two atoms side by side, one bond length apart: the middle of the picture is the middle of the bond.
    for (const n of [2, 3, 1]) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      expect(parseHash(await page.evaluate(() => window.location.hash)).settings.mol.bonds, `bond ${n}`).toEqual([{ a: 0, b: 1, n }]);
    }
  });

  test("equations: the buttons balance propane, the scales level out, and an own equation is solved", async ({ page }) => {
    await open(page, { hash: "#s=balance" });
    await expect(look(page)).toContainText("Not balanced: C 3 ≠ 1, H 8 ≠ 2, O 2 ≠ 3");
    const more = (i, n) => page.evaluate(([k, count]) => { for (let j = 0; j < count; j += 1) document.querySelector(`[data-step="${k} 1"]`).click(); }, [i, n]);
    await more(2, 2);
    await more(3, 3);
    await more(1, 4);
    await expect(look(page)).toContainText("Balanced. In a camping stove.");
    await expect(page.locator("#toast")).toHaveText("✓ Challenge solved: Camping stove!");
    expect(await out(page, "leftMass")).toBe(await out(page, "rightMass"));
    expect(await out(page, "equation")).toBe("C₃H₈ + 5 O₂ → 3 CO₂ + 4 H₂O");
    await page.locator("#own").fill("Fe + O2 -> Fe2O3x");
    await page.locator("#use").click();
    await expect(look(page)).toContainText("Cannot read it:");
    await page.locator("#own").fill("Fe2(SO4)3 + NaOH -> Fe(OH)3 + Na2SO4");
    await page.locator("#own").press("Enter");
    await expect(look(page)).toContainText("Not balanced:");
    await page.locator("#answer").click();
    expect(await out(page, "equation")).toBe("Fe₂(SO₄)₃ + 6 NaOH → 2 Fe(OH)₃ + 3 Na₂SO₄");
    await expect(page.locator("#challenges-score")).toHaveText("1 of 15 solved");
    await page.locator("#own").fill("H2 -> O2");
    await page.locator("#use").click();
    await expect(page.locator("#answer")).toBeDisabled();
    // What is typed is only ever text.
    await page.locator("#own").fill("<img src=x onerror=alert(1)> -> H2");
    await page.locator("#use").click();
    await expect(look(page)).toContainText("Cannot read it:");
    expect(await page.locator("#lab img").count()).toBe(0);
  });

  test("pH: titrate with drops to the first pink, and read a household liquid", async ({ page }) => {
    await open(page, { hash: "#s=ph&sample=acetic&i=phenolphthalein&ml=24.9" });
    expect(await out(page, "ph")).toBe("7.14");
    await expect(look(page)).toContainText("The indicator is colourless.");
    await page.locator('[data-drop="0.1"]').click();
    expect(await out(page, "ph")).toBe("8.72");
    await expect(look(page)).toContainText("yet basic");
    await expect(page.locator("#toast")).toHaveText("✓ Challenge solved: Stop in time!");
    await page.locator("#slider-ml").fill("12.5");
    expect(await out(page, "ph")).toBe("4.75");
    await page.locator("#sample").selectOption("hcl");
    await page.locator("#slider-exponent").fill("-8");
    expect([await out(page, "ph"), await out(page, "simple")]).toEqual(["6.98", "8"]);
    await expect(page.locator("#challenges-score")).toHaveText("3 of 15 solved");
    await page.locator("#sample").selectOption("bleach");
    await page.locator("#indicator").selectOption("bromothymol");
    await expect(look(page)).toContainText("pH ≈ 12.0: usually 11.0 to 13.0");
    await expect(look(page)).toContainText("The indicator is blue.");
    await expect(page.locator("#slider-ml")).toBeDisabled();
    await expect(page.locator("#table tbody tr")).toHaveCount(14);
  });

  test("speed: a catalyst helps, the clock is exact, and Reset starts over", async ({ page }) => {
    await open(page, { hash: "#s=rate&cat=1&pairs=60" });
    await step(page, 2);
    expect(await time(page)).toBe(0.5);
    await step(page, 78);
    expect(await time(page)).toBe(20);
    await expect(page.locator("#toast")).toHaveText("✓ Challenge solved: Help from a catalyst!");
    expect(Number((await out(page, "done")).split("/")[0])).toBeGreaterThanOrEqual(45);
    await page.locator("#reset").click();
    expect(await time(page)).toBe(0);
    expect(await out(page, "done")).toBe("0 / 60");
    await page.locator("#catalyst").uncheck();
    await expect(page).not.toHaveURL(/cat=/);
    await page.locator("#slider-temperature").fill("500");
    await expect(page.locator("#label-temperature")).toHaveText("Temperature: 500 K (227 °C)");
    await page.locator("#view").evaluate((el) => el.closest("#lab").focus());
    await page.keyboard.press(".");
    expect(await time(page)).toBe(0.25);
  });

  test("the bottle: warming drives gas out, opening makes it flat; the pot: half melted", async ({ page }) => {
    await open(page, { hash: "#s=soda" });
    await expect(look(page)).toContainText("In balance ⇌");
    await page.locator("#slider-celsius").fill("35");
    await expect(look(page)).toContainText("← Gas leaves");
    await step(page, 60);
    await expect(look(page)).toContainText("In balance ⇌");
    await page.locator("#cap").click();
    await expect(page.locator("#gas")).toBeDisabled();
    await step(page, 60);
    await page.locator("#cap").click();
    await expect(page.locator("#toast")).toHaveText("✓ Challenge solved: Flat soda!");
    await scene(page, "heat");
    await page.locator("#slider-mass").fill("0.1");
    await page.locator("#slider-power").fill("100");
    await step(page, 31); // 23.25 kJ into 0.1 kg: 232.5 kJ/kg, of which 62.7 warmed the ice
    await expect(look(page)).toContainText("0 °C: 51 % has melted.");
    await expect(page.locator("#toast")).toHaveText("✓ Challenge solved: Half ice, half water!");
    expect(await out(page, "heatIn")).toContain("23");
  });
});

test.describe("the rest of the page", () => {
  test.use({ reducedMotion: "reduce" });

  test("challenges open their bench, and solved ones stay solved after a reload", async ({ page }) => {
    await open(page, { local: { [`${NS}.progress`]: '{"v":1,"answers":{},"solved":["water","fizz"]}' } });
    await expect(page.locator("#challenges-score")).toHaveText("2 of 15 solved");
    for (const id of ["balance", "ph", "rate", "soda", "heat"]) {
      const { id: name } = CHALLENGES.find((c) => c.scene === id);
      await page.locator(`[data-go="${name}"]`).click();
      await expect(page.locator(`[data-scene="${id}"].btn`)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#lab")).toBeFocused();
      await expect(page.locator("#view")).toBeInViewport();
    }
    await page.reload();
    await expect(page.locator("#challenges-score")).toHaveText("2 of 15 solved");
  });

  test("the quiz is counted, kept and cleared; the glossary searches", async ({ page }) => {
    await open(page);
    await page.locator(`#q1-${QUESTIONS[0].answer}`).check();
    await page.locator(`#q2-${(QUESTIONS[1].answer + 1) % 3}`).check();
    await expect(page.locator("#quiz-score")).toHaveText("1 right of 2 answered, 12 questions in all");
    await expect(page.locator("#quiz-list")).toContainText("The answer is: Isomers.");
    await page.reload();
    await expect(page.locator("#quiz-score")).toHaveText("1 right of 2 answered, 12 questions in all");
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-score")).toHaveText("0 right of 0 answered, 12 questions in all");
    await page.locator("#glossary-q").fill("lone");
    await expect(page.locator("#glossary-list dt")).toHaveCount(1);
    await page.locator("#glossary-q").fill("zzz");
    await expect(page.locator("#glossary-count")).toHaveText("No words match.");
  });

  test("a link carries what was built; bad links are reported; a changed hash is followed", async ({ page, context }) => {
    await open(page, { hash: "#s=build&a=C.O&b=0_1_2" });
    await expect(look(page)).toContainText("CO, 28.01 g/mol: some atoms");
    await page.locator("#complete").click();
    const url = page.url();
    const other = await context.newPage();
    await other.goto(url);
    await expect(other.locator("#out-atoms")).toHaveText("4 / 48");
    await other.close();
    await page.evaluate(() => (window.location.hash = "#s=ph&sample=milk&ml=99&zz=1"));
    await expect(look(page)).toContainText("pH ≈ 6.6");
    await expect(page.locator("#notice-text")).toHaveText("Part of the link was not valid and was skipped: zz, ml.");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.locator("#share").click();
    await expect(page.locator("#notice")).toBeVisible();
  });

  test("a plain link goes to its place on the page", async ({ page }) => {
    await open(page, { hash: "#safety" });
    await expect(page.locator("#safety-title")).toBeInViewport();
    await expect(page.locator("#emergency")).toContainText("010-456 67 00");
    await expect(page.locator("#notice")).toBeHidden();
    await page.locator('.page-nav a[href="#glossary"]').click();
    await expect(page.locator("#glossary-title")).toBeInViewport();
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("corrupt progress is backed up and the page starts afresh", async ({ page }) => {
    await open(page, { local: { [`${NS}.progress`]: '{"v":1,"answers":[' } });
    await expect(page.locator("#notice")).toBeVisible();
    expect(await stored(page, "progress.backup")).toBe('{"v":1,"answers":[');
    expect(JSON.parse(await stored(page, "progress"))).toEqual({ v: 1, answers: {}, solved: [] });
  });

  test("with blocked storage everything works for the visit", async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ["getItem", "setItem"]) Storage.prototype[name] = function blocked() { throw new DOMException("blocked", "SecurityError"); };
    });
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await page.locator("#q1-0").check();
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("h1")).toHaveText("Kemilabbet");
    await expect(page.locator("#quiz-score")).toContainText("1 besvarade");
  });

  test("the language changes every part, keeps the state, and is remembered", async ({ page }) => {
    await open(page, { hash: "#s=soda&celsius=5" });
    await step(page, 2);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Kemilabbet");
    expect(await time(page)).toBe(0.5);
    await expect(page.locator("#out-pressure")).toContainText(",");
    await expect(page.locator("#label-celsius")).toHaveText("Temperatur: 5 °C");
    await expect(page.locator("#safety-list h3").first()).toHaveText("Blanda aldrig klorblekmedel med syra");
    await scene(page, "balance");
    await page.locator("#reaction").selectOption("yeast");
    await expect(look(page)).toContainText("Inte balanserad:");
    await expectNoBrokenNumbers(page);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  });

  test("one h1, headings in order, unique ids, and every control has a name", async ({ page }) => {
    await open(page);
    for (const id of SCENES) {
      await scene(page, id);
      const result = await page.evaluate(() => {
        const levels = [...document.querySelectorAll("h1, h2, h3, h4")].map((el) => Number(el.tagName[1]));
        const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
        const dangling = [...document.querySelectorAll("[aria-labelledby], [aria-describedby]")].flatMap((el) => `${el.getAttribute("aria-labelledby") ?? ""} ${el.getAttribute("aria-describedby") ?? ""}`.trim().split(/\s+/)).filter((x) => !document.getElementById(x));
        return { h1: levels.filter((l) => l === 1).length, jumps: levels.filter((l, i) => i && l > levels[i - 1] + 1).length, twice: ids.filter((x, i) => ids.indexOf(x) !== i), dangling };
      });
      expect(result, id).toEqual({ h1: 1, jumps: 0, twice: [], dangling: [] });
      for (const el of await page.locator("#lab :is(button, select, input, canvas):visible").all()) await expect(el).toHaveAccessibleName(/\S/);
    }
  });
});

test.describe("playing", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 1280, height: 900 } });

  test("starts by itself; pause freezes the state, Space starts it, typing does not", async ({ page }) => {
    await open(page, { hash: "#s=rate" });
    expect(await playing(page)).toBe("true");
    await expect.poll(() => time(page)).toBeGreaterThan(0.3);
    await page.locator("#play").click();
    const stopped = await time(page);
    const image = await picture(page);
    await frames(page, 5);
    expect(await time(page)).toBe(stopped);
    expect(await picture(page)).toEqual(image);
    await page.locator("#glossary-q").focus();
    await page.keyboard.type(". r");
    expect(await time(page)).toBe(stopped);
    await page.locator("#lab").focus();
    await page.keyboard.press("Space");
    await expect.poll(() => time(page)).toBeGreaterThan(stopped);
  });

  test("the shape turns by itself until Rotate is switched off", async ({ page }) => {
    await open(page);
    const first = await picture(page, "side");
    await expect.poll(async () => (await picture(page, "side")).sum).not.toBe(first.sum);
    await page.locator("#spin").click();
    await frames(page, 2);
    const still = await picture(page, "side");
    await frames(page, 5);
    expect(await picture(page, "side")).toEqual(still);
  });

  test("it rests while the lab is off the screen", async ({ page }) => {
    await open(page, { hash: "#s=heat" });
    await expect.poll(() => time(page)).toBeGreaterThan(0);
    await page.locator("#sources").scrollIntoViewIfNeeded();
    await expect(page.locator("#stages")).not.toBeInViewport();
    await frames(page, 4);
    const rested = await time(page);
    await frames(page, 6);
    expect(await time(page)).toBe(rested);
    await page.locator("#lab").scrollIntoViewIfNeeded();
    await expect.poll(() => time(page)).toBeGreaterThan(rested);
  });
});
