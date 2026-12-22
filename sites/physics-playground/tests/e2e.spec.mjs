// The page in a browser. Most tests ask for reduced motion, so the playground starts paused and is
// moved with the Step button; the tests that need it playing wait for a state, never for a time.
import { CHALLENGES } from "../challenges.js";
import { SCENES, SCENE_LAWS, defaultLaws, switchLaw } from "../laws.js";
import { QUESTIONS } from "../quiz.js";
import { CARDS } from "../whatif.js";
import { makeWorld, setupsOf } from "../worlds.js";
import { NS, expect, expectNoBrokenNumbers, frames, open, out, picture, playing, screenPoint, step, stored, test, time } from "./helpers.mjs";

const law = (page, id) => page.locator(`[data-law="${id}"]`);
const scene = (page, id) => page.locator(`[data-scene="${id}"]`);
const number = (text) => Number(text.replace(/[^\d.\-−]/g, "").replace("−", "-"));

test.describe("paused start (reduced motion)", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });

  test("starts paused with a note, and both Step and Play work", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeVisible();
    expect(await playing(page)).toBe("false");
    await frames(page, 5);
    expect(await time(page)).toBe(0);
    await page.locator("#step").click();
    expect(await time(page)).toBe(0.05);
    await page.locator("#play").click();
    await expect.poll(() => time(page)).toBeGreaterThan(0.2);
    await expect(page.locator("#play-label")).toHaveText("Pause");
  });

  for (const id of SCENES) {
    test(`${id}: paints, and looks different with each law off`, async ({ page }) => {
      await open(page, { hash: `#s=${id}` });
      if (id === "gas") await page.locator("#wall").click();
      const start = await picture(page);
      expect(start.colours).toBeGreaterThan(3);
      expect(start.width).toBeGreaterThan(400);
      await expect(page.locator("#view")).toHaveAccessibleName(/.{15,}/);
      await expect(page.locator("#look")).toContainText("All laws are on.");
      const n = id === "orbit" ? 60 : 40;
      await step(page, n);
      await frames(page);
      const normal = await picture(page);
      expect(normal.sum).not.toBe(start.sum);
      for (const { id: name } of SCENE_LAWS[id]) {
        await law(page, name).click();
        await expect(law(page, name)).toHaveAttribute("aria-checked", "false");
        await expect(page.locator("#look")).toContainText("Switched off:");
        await page.locator("#reset").click();
        if (id === "gas" && name !== "second") await page.locator("#wall").click();
        await step(page, n);
        await frames(page);
        expect((await picture(page)).sum, name).not.toBe(normal.sum);
        await expectNoBrokenNumbers(page);
        await law(page, name).click();
      }
      await expect(page.locator("#look")).toContainText("All laws are on.");
    });
  }

  test("only the laws of the scene are shown", async ({ page }) => {
    await open(page);
    for (const id of SCENES) {
      await scene(page, id).click();
      await expect(scene(page, id)).toHaveAttribute("aria-pressed", "true");
      expect(await page.locator("[data-law]").evaluateAll((els) => els.map((el) => el.dataset.law))).toEqual(SCENE_LAWS[id].map((l) => l.id));
      expect(await page.locator("#setup option").evaluateAll((els) => els.map((el) => el.value))).toEqual([...setupsOf(id)]);
      for (const name of await page.locator("[data-law]").all()) await expect(name).toHaveAccessibleDescription(/.{5,}/);
    }
    await expect(page.locator("#compare")).toBeHidden();
    await expect(page.locator("#add")).toBeHidden();
    await expect(page.locator("#flash")).toBeVisible();
  });

  test("a switch works with the mouse, Space and Enter, and tells its state", async ({ page }) => {
    await open(page);
    const gravity = page.getByRole("switch", { name: "Gravity" });
    await expect(gravity).toHaveAttribute("aria-checked", "true");
    await gravity.click();
    await expect(gravity).toHaveAttribute("aria-checked", "false");
    await expect(gravity).toContainText("Off");
    await expect(page.locator("#look")).toContainText("Switched off: Gravity.");
    await page.keyboard.press("Space");
    await expect(gravity).toHaveAttribute("aria-checked", "true");
    expect(await playing(page), "Space on a switch does not start the playground").toBe("false");
    await page.keyboard.press("Enter");
    await expect(gravity).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("switch", { name: "Friction" })).toBeFocused();
  });

  test("a slider sets the strength, flips the switch where it counts, and a preset does too", async ({ page }) => {
    await open(page, { hash: "#s=sandbox&off=gravity" });
    await page.locator("#slider-gravity").focus();
    await page.keyboard.press("ArrowRight");
    await expect(law(page, "gravity")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator('label[for="slider-gravity"]')).toContainText("9.9");
    await page.locator('[data-gravity="moon"]').click();
    await expect(page.locator('[data-gravity="moon"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#look")).toContainText("Changed: Gravity.");
    expect(new URL(page.url()).hash).toBe("#s=sandbox&v=gravity:1.6");
    await page.locator('[data-gravity="up"]').click();
    await expect(page.locator('label[for="slider-gravity"]')).toContainText(/up/);
    await page.locator("#slider-energy").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(law(page, "energy")).toHaveAttribute("aria-checked", "false");
  });

  test("Restore all laws puts everything back, also with the L key", async ({ page }) => {
    await open(page, { hash: "#s=sandbox&off=gravity,friction,solid,inertia&v=air:5" });
    await expect(page.locator("#look")).toContainText("Gravity, Friction and 2 more");
    await page.locator("#restore").click();
    for (const { id } of SCENE_LAWS.sandbox) await expect(law(page, id)).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#restore")).toBeDisabled();
    await expect(page.locator("#slider-air")).toHaveValue("1");
    expect(new URL(page.url()).hash).toBe("");
    await law(page, "air").click();
    await page.locator("#view").focus();
    await page.keyboard.press("l");
    await expect(law(page, "air")).toHaveAttribute("aria-checked", "true");
  });

  test("Step moves the clock by 0.05 s, Reset goes back to the start and keeps the laws", async ({ page }) => {
    await open(page);
    const start = await picture(page);
    await law(page, "friction").click();
    await step(page, 30);
    expect(await time(page)).toBeCloseTo(1.5, 5);
    await page.keyboard.press(".");
    expect(await time(page)).toBeCloseTo(1.55, 5);
    await page.locator("#reset").click();
    expect(await time(page)).toBe(0);
    await expect(law(page, "friction")).toHaveAttribute("aria-checked", "false");
    await law(page, "friction").click();
    await expect.poll(async () => (await picture(page)).sum).toBe(start.sum);
  });

  test("the choice of start, adding, removing and clearing", async ({ page }) => {
    await open(page);
    await page.locator("#setup").selectOption("empty");
    await expect(page.locator("#selected-name")).toHaveText("nothing");
    await expect(page.locator("#remove")).toBeDisabled();
    await page.locator("#add-what").selectOption("beach");
    await page.locator("#add").click();
    await expect(page.locator("#selected-name")).toHaveText("Beach ball");
    await page.locator("#add-what").selectOption("hammer");
    await page.locator("#add").click();
    await expect(page.locator("#view-summary")).toContainText("2 things");
    await page.locator("#previous").click();
    await expect(page.locator("#selected-name")).toHaveText("Beach ball");
    await page.locator("#remove").click();
    await expect(page.locator("#selected-name")).toHaveText("Hammer");
    await page.locator("#clear").click();
    await expect(page.locator("#view-summary")).toContainText("0 things");
    for (let i = 0; i < 41; i += 1) await page.locator("#add").click();
    await expect(page.locator("#view-summary")).toContainText("40 things");
    await expect(page.locator("#live")).toContainText(/full|40|room/i);
  });

  test("the keyboard selects a thing on the canvas and pushes it", async ({ page }) => {
    await open(page, { hash: "#s=sandbox&set=feather&off=gravity,air" });
    await page.locator("#view").focus();
    await expect(page.locator("#selected-name")).toHaveText("Feather");
    await page.keyboard.press("n");
    await expect(page.locator("#selected-name")).toHaveText("Hammer");
    const top = await page.evaluate(() => window.scrollY);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    expect(await page.evaluate(() => window.scrollY), "arrows do not scroll the page").toBe(top);
    await step(page, 10);
    // Two pushes of 2 m/s for half a second, from (7.6, 6.36).
    await expect(page.locator("#view-summary")).toContainText("8.6");
    await expect(page.locator("#view-summary")).toContainText("5.4");
    await expect(page.locator("#view-summary")).toContainText("2.83");
    await page.keyboard.press("Delete");
    await expect(page.locator("#view-summary")).toContainText("1 thing");
    await page.locator('[data-push="-1 0"]').click();
    await step(page, 10);
    await expect(page.locator("#view-summary")).toContainText("3.4"); // the feather, from 4.4
  });

  test("dragging puts a thing somewhere else, and letting go in motion throws it", async ({ page }) => {
    await open(page, { hash: "#s=sandbox&set=slide&off=gravity,air,friction" });
    await page.locator("#stage").scrollIntoViewIfNeeded();
    const world = makeWorld("sandbox", "slide");
    const from = await screenPoint(page, world, world.objects[1]);
    const to = await screenPoint(page, world, { x: 6, y: 4 });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await expect(page.locator("#selected-name")).toHaveText("Rubber ball");
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await expect(page.locator("#view-summary")).toContainText("6.0");
    await expect(page.locator("#view-summary")).toContainText("4.0");
    // The last quick move and the release happen in one go inside the page: only the last tenth of a
    // second counts for a throw, and a busy machine could otherwise pause between them.
    await page.locator("#view").evaluate((canvas, { x, y }) => {
      const send = (type, dx) => {
        const until = performance.now() + 15;
        while (performance.now() < until);
        canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: x + dx, clientY: y }));
      };
      for (const dx of [5, 10, 15]) send("pointermove", dx);
      send("pointerup", 20);
    }, to);
    await page.mouse.up();
    const speed = async () => number((await page.locator("#view-summary").textContent()).match(/([\d.]+) m\/s\D*$/)[1]);
    expect(await speed()).toBeGreaterThan(0.5);
    await step(page, 2);
    expect(await speed(), "without gravity, air and friction it keeps that speed").toBeGreaterThan(0.5);
    // A hand that has stood still before it lets go does not throw.
    await page.locator("#reset").click();
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 2 });
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 150)));
    await page.mouse.up();
    expect(await speed()).toBe(0);
    // Nothing is under the pointer in an empty corner: the selection stays.
    const empty = await screenPoint(page, world, { x: 11, y: 7 });
    await page.mouse.click(empty.x, empty.y);
    await expect(page.locator("#selected-name")).toHaveText("Rubber ball");
  });

  test("the planet and the charges can be dragged and pushed as well", async ({ page }) => {
    await open(page, { hash: "#s=orbit" });
    await page.locator("#stage").scrollIntoViewIfNeeded();
    const planet = makeWorld("orbit", "ellipse");
    const from = await screenPoint(page, planet, planet);
    const to = await screenPoint(page, planet, { x: 0, y: 0.8 });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await expect.poll(async () => number(await out(page, "distance"))).toBeCloseTo(0.8, 1);
    await page.mouse.up();
    await scene(page, "charges").click();
    const before = await out(page, "kinetic");
    await page.locator('[data-push="0 1"]').click();
    expect(await out(page, "kinetic")).not.toBe(before);
    await page.locator("#add-what").selectOption("minus");
    await page.locator("#add").click();
    await expect(page.locator("#selected-name")).toHaveText("Minus charge");
  });

  test("the energy law off: the total rises in the readings, the chart and its table", async ({ page }) => {
    await open(page, { hash: "#s=sandbox&set=bouncy" });
    const total = async () => number(await out(page, "total"));
    const start = await total();
    await step(page, 60);
    expect(await total()).toBeCloseTo(start, 1);
    await expect(page.locator("#out-created")).toHaveText(/^0\.00/);
    await law(page, "energy").click();
    await step(page, 60);
    expect(await total()).toBeGreaterThan(1.5 * start);
    await page.locator("#table-details summary").click();
    const rows = page.locator("#table tbody tr");
    await expect(rows).toHaveCount(7);
    await expect(rows.first().locator("th")).toHaveText("6");
    const totals = (await rows.locator("td:last-child").allTextContents()).map(number);
    expect(totals[0]).toBeGreaterThan(totals.at(-1));
    expect(await page.locator("#charts canvas").evaluate((c) => c.width)).toBeGreaterThan(200);
  });

  test("compare mode: the same start on both sides, and only yours changes", async ({ page }) => {
    await open(page, { hash: "#s=sandbox&set=feather" });
    await page.locator("#compare").check();
    await expect(page.locator("#stage-ref")).toBeVisible();
    await expect(page.locator("#view-ref")).toHaveAccessibleName("All laws on");
    await step(page, 10);
    await frames(page);
    expect((await picture(page)).sum).toBe((await picture(page, "view-ref")).sum);
    await law(page, "air").click();
    await step(page, 14);
    await frames(page);
    expect((await picture(page)).sum).not.toBe((await picture(page, "view-ref")).sum);
    // The hand does the same on both sides.
    await page.locator("#clear").click();
    await page.locator("#add").click();
    await law(page, "air").click();
    await frames(page);
    expect((await picture(page)).sum).toBe((await picture(page, "view-ref")).sum);
    expect(new URL(page.url()).hash).toContain("cmp=1");
    await scene(page, "gas").click();
    await expect(page.locator("#stage-ref")).toBeHidden();
  });

  test("four challenges are solved through the page and stay solved after a reload", async ({ page }) => {
    await open(page);
    await expect(page.locator("#challenges-score")).toHaveText("0 of 12 solved");
    for (const [id, name, steps] of [["tangent", "gravity", 100], ["feather", "air", 30], ["frozen", null, 2], ["instant", "light", 2]]) {
      await page.locator(`[data-go="${id}"]`).click();
      await expect(page.locator("#sim")).toBeFocused();
      const challenge = CHALLENGES.find((c) => c.id === id);
      await expect(scene(page, challenge.scene)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#setup")).toHaveValue(challenge.setup);
      expect(await page.locator(`[data-challenge="${id}"]`).getAttribute("class")).not.toContain("done");
      for (const off of name ? [name] : ["gravity", "inertia"]) await law(page, off).click();
      await step(page, steps);
      await expect(page.locator(`[data-challenge="${id}"]`)).toHaveClass(/done/);
      await expect(page.locator("#toast")).toBeVisible();
    }
    await expect(page.locator("#challenges-score")).toHaveText("4 of 12 solved");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#challenges-score")).toHaveText("4 of 12 solved");
    expect(await page.locator(".challenge.done").count()).toBe(4);
  });

  test("every Try it button opens its scene with that law off", async ({ page }) => {
    await open(page);
    for (const card of CARDS.filter((c) => c.tryIt)) {
      await page.locator(`[data-try="${card.id}"]`).click();
      await expect(scene(page, card.tryIt.scene)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#setup")).toHaveValue(card.tryIt.setup);
      expect(await page.locator('[data-law][aria-checked="false"]').evaluateAll((els) => els.map((el) => el.dataset.law))).toEqual([card.tryIt.off]);
      await expect(page.locator("#stage")).toBeInViewport();
    }
    await expect(page.locator("#law-strong button")).toHaveCount(0);
  });

  test("the wall and the demon in the gas, and a flash of light", async ({ page }) => {
    await open(page, { hash: "#s=gas" });
    const gap = async () => number(await out(page, "left")) - number(await out(page, "right"));
    await step(page, 20);
    expect(await gap()).toBe(450);
    await page.locator("#wall").click();
    await expect(page.locator("#wall")).toHaveText(/back/i);
    await step(page, 200);
    expect(await gap()).toBeLessThan(250);
    await law(page, "second").click();
    await expect(page.locator("#wall")).toBeDisabled();
    await step(page, 240);
    expect(await gap()).toBeGreaterThan(300);
    await scene(page, "light").click();
    await expect(page.locator("#out-delay")).toHaveText(/1\.28/);
    await page.locator("#setup").selectOption("sun");
    await expect(page.locator("#out-delay")).toHaveText(/8.min 19.s/);
    await expect(page.locator("#out-seen")).not.toContainText(/\d/);
    await page.locator("#flash").click();
    await law(page, "light").click();
    await step(page, 1);
    await expect(page.locator("#out-seen")).toContainText(/\d/);
    await expect(page.locator("#chart-card")).toBeHidden();
  });

  test("the quiz: answers get an explanation, are counted, kept and cleared", async ({ page }) => {
    await open(page);
    await expect(page.locator(".question")).toHaveCount(QUESTIONS.length);
    const right = page.locator(`#${QUESTIONS[0].id}-${QUESTIONS[0].answer}`);
    await right.check();
    await expect(right).toBeFocused();
    await expect(page.locator(`#quiz-${QUESTIONS[0].id} .feedback`)).toContainText(QUESTIONS[0].en.explain);
    await page.locator(`#${QUESTIONS[1].id}-${(QUESTIONS[1].answer + 1) % 3}`).check();
    await expect(page.locator(`#quiz-${QUESTIONS[1].id} .feedback`)).toHaveClass(/bad/);
    await expect(page.locator("#quiz-score")).toHaveText("1 right of 2 answered (10 questions)");
    await page.reload();
    await expect(page.locator("#quiz-score")).toHaveText("1 right of 2 answered (10 questions)");
    await expect(right).toBeChecked();
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-score")).toContainText("0 right of 0");
    await expect(page.locator(".feedback")).toHaveCount(0);
  });

  test("the glossary search shows matches, and says when there are none", async ({ page }) => {
    await open(page);
    await page.locator("#glossary-q").fill("entropy");
    await expect(page.locator("#glossary-list dt").first()).toContainText("entropy");
    await page.locator("#glossary-q").fill("<img src=x onerror=alert(1)>");
    await expect(page.locator("#glossary-list dt")).toHaveCount(0);
    await expect(page.locator("#glossary-count")).not.toHaveText("");
  });

  test("a link carries the scene, the start, the laws and the strengths", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await scene(page, "orbit").click();
    await page.locator("#setup").selectOption("circle");
    await page.locator("#slider-inverse").focus();
    await page.keyboard.press("ArrowRight");
    await page.locator("#compare").check();
    await page.locator("#share").click();
    await expect(page.locator("#notice")).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(link).hash).toBe("#s=orbit&set=circle&off=inverse&v=inverse:2.25&cmp=1");
    // Opened by someone else: another page with nothing stored but the language.
    const other = await context.newPage();
    await other.goto(link);
    await expect(other.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(scene(other, "orbit")).toHaveAttribute("aria-pressed", "true");
    await expect(other.locator("#setup")).toHaveValue("circle");
    await expect(law(other, "inverse")).toHaveAttribute("aria-checked", "false");
    await expect(other.locator("#slider-inverse")).toHaveValue("2.25");
    await expect(other.locator("#compare")).toBeChecked();
    await expect(other.locator("#notice")).toBeHidden();
    await other.close();
  });

  test("a bad link is reported and the good parts are used; a changed hash is followed", async ({ page }) => {
    await open(page, { hash: "#s=gas&off=second,<script>&v=energy:NaN" });
    await expect(page.locator("#notice")).toContainText("off");
    await expect(law(page, "second")).toHaveAttribute("aria-checked", "false");
    await expect(law(page, "energy")).toHaveAttribute("aria-checked", "true");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.evaluate(() => (window.location.hash = "#s=nowhere"));
    await expect(page.locator("#notice")).toBeVisible();
    await expect(scene(page, "gas")).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => (window.location.hash = "#s=light&set=star"));
    await expect(scene(page, "light")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#setup")).toHaveValue("star");
  });

  test("a plain link goes to its place on the page", async ({ page }) => {
    await open(page, { hash: "#quiz" });
    await expect(page.locator("#quiz-title")).toBeInViewport();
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
    await expect(page.locator("#challenges-score")).toHaveText("0 of 12 solved");
  });

  test("with blocked storage everything works for the visit", async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ["getItem", "setItem"]) Storage.prototype[name] = function blocked() { throw new DOMException("blocked", "SecurityError"); };
    });
    await page.goto("/sites/physics-playground/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await page.locator(`#${QUESTIONS[0].id}-0`).check();
    await expect(page.locator("#quiz-score")).toContainText("1 answered");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("h1")).toHaveText("Fysiklekplatsen");
    await expect(page.locator("#quiz-score")).toContainText("1 ");
  });

  test("the language changes every part, keeps the state, and is remembered", async ({ page }) => {
    await open(page, { hash: "#s=orbit&off=gravity" });
    await step(page, 5);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Fysiklekplatsen");
    await expect(law(page, "gravity")).toHaveAttribute("aria-checked", "false");
    await expect(law(page, "gravity")).toContainText("Av");
    await expect(page.locator("#look")).toContainText("Avstängt: Tyngdkraft.");
    expect(await time(page)).toBeCloseTo(0.25, 5);
    await expect(page.locator("#out-speed")).toContainText(",");
    await expect(page.locator("#law-gravity h3")).toHaveText("Tyngdkraften");
    await expectNoBrokenNumbers(page);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  });

  test("shortcuts can be switched off, and do not fire while typing", async ({ page }) => {
    await open(page);
    await page.locator("#glossary-q").focus();
    await page.keyboard.type("l r.");
    await expect(page.locator("#glossary-q")).toHaveValue("l r.");
    expect(await time(page)).toBe(0);
    await page.locator("#help summary").click();
    await page.locator("#shortcuts").uncheck();
    await page.locator("#view").focus();
    await page.keyboard.press(".");
    await page.keyboard.press("Space");
    expect(await time(page)).toBe(0);
    expect(await playing(page)).toBe("false");
    expect(await stored(page, "shortcuts")).toBe("0");
  });

  test("one h1, headings in order, unique ids, and every control has a name", async ({ page }) => {
    await open(page);
    const result = await page.evaluate(() => {
      const levels = [...document.querySelectorAll("h1, h2, h3, h4")].map((el) => Number(el.tagName[1]));
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      const dangling = [...document.querySelectorAll("[aria-labelledby], [aria-describedby]")].flatMap((el) => `${el.getAttribute("aria-labelledby") ?? ""} ${el.getAttribute("aria-describedby") ?? ""}`.trim().split(/\s+/)).filter((id) => !document.getElementById(id));
      return { h1: levels.filter((l) => l === 1).length, jumps: levels.filter((l, i) => i && l > levels[i - 1] + 1).length, twice: ids.filter((id, i) => ids.indexOf(id) !== i), dangling };
    });
    expect(result).toEqual({ h1: 1, jumps: 0, twice: [], dangling: ["table-caption"] });
    for (const el of await page.locator("button:visible, select:visible, input:visible, canvas:visible").all()) await expect(el).toHaveAccessibleName(/\S/);
  });
});

test.describe("playing", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 1280, height: 900 } });

  test("starts by itself; pause freezes the state and Space starts it again", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeHidden();
    expect(await playing(page)).toBe("true");
    await expect.poll(() => time(page)).toBeGreaterThan(0.3);
    await page.locator("#play").click();
    expect(await playing(page)).toBe("false");
    const t = await time(page);
    const frozen = await picture(page);
    await frames(page, 12);
    expect(await time(page)).toBe(t);
    expect((await picture(page)).sum).toBe(frozen.sum);
    await page.locator("#view").focus();
    await page.keyboard.press("Space");
    await expect.poll(() => time(page)).toBeGreaterThan(t);
  });

  test("the speed is used and remembered", async ({ page }) => {
    await open(page, { local: { [`${NS}.speed`]: "0.1" } });
    await expect(page.locator("#speed")).toHaveValue("0.1");
    await page.locator("#speed").selectOption("4");
    expect(await stored(page, "speed")).toBe("4");
    // At 4× a frame of at most 100 ms gives at most 0.4 s, and a few frames give more than 0.1× could.
    await expect.poll(() => time(page)).toBeGreaterThan(2);
  });

  test("a thing follows the hand while it plays, and flies on when let go", async ({ page }) => {
    await open(page, { hash: "#s=sandbox&set=feather&off=gravity,air" });
    await page.locator("#stage").scrollIntoViewIfNeeded();
    const world = makeWorld("sandbox", "feather", switchLaw("sandbox", defaultLaws("sandbox"), "air", false));
    const from = await screenPoint(page, world, world.objects[1]);
    const to = await screenPoint(page, world, { x: 9, y: 2 });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await expect(page.locator("#view-summary")).toContainText(/Hammer.*9\.0.*2\.0/);
    await page.mouse.up();
    await expect(page.locator("#view")).not.toHaveClass(/is-grabbing/);
  });

  test("it rests while the playground is off the screen, and goes on when it is back", async ({ page }) => {
    await open(page);
    await page.locator("#sources").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    let last = -1;
    await expect.poll(async () => {
      const now = await time(page);
      const still = now === last;
      last = now;
      return still;
    }, { intervals: [300] }).toBe(true);
    expect(await playing(page)).toBe("true");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => time(page)).toBeGreaterThan(last);
  });
});

test.describe("touch", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 390, height: 844 }, hasTouch: true });

  test("a finger drags a thing, and a finger beside it leaves the page free to scroll", async ({ page }) => {
    await open(page, { hash: "#s=sandbox&set=slide" });
    await page.locator("#stage").scrollIntoViewIfNeeded();
    const world = makeWorld("sandbox", "slide");
    const from = await screenPoint(page, world, world.objects[1]);
    const to = await screenPoint(page, world, { x: 6, y: 5 });
    const empty = await screenPoint(page, world, { x: 10, y: 6 });
    // Whether the page keeps the touch for itself is what decides if the browser may scroll.
    await page.evaluate(() => {
      window.kept = [];
      window.addEventListener("touchstart", (event) => window.kept.push(event.defaultPrevented));
    });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
    await touch("touchStart", from);
    for (const k of [0.3, 0.6, 1]) await touch("touchMove", { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
    await expect(page.locator("#view-summary")).toContainText(/Rubber ball.*6\.0.*5\.0/);
    await touch("touchEnd");
    await touch("touchStart", empty);
    await touch("touchEnd");
    expect(await page.evaluate(() => window.kept)).toEqual([true, false]);
  });
});
