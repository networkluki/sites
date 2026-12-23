// The page in a browser. Most tests ask for reduced motion, so animations start paused and are moved
// with the Step buttons; the tests that need them playing wait for a state, never for a time.
import { getPart, partsOf } from "../parts.js";
import { QUESTIONS } from "../quiz.js";
import { NS, expect, expectNoBrokenNumbers, frames, open, partPoint, playing, press, stored, test, time } from "./helpers.mjs";

const view = (page, id) => page.locator(`#views [data-view="${id}"]`);
const layer = (page, id) => page.locator(`[data-layer="${id}"]`);
const hash = (page) => page.evaluate(() => window.location.hash);
const pressed = (locator, value) => expect(locator).toHaveAttribute("aria-pressed", String(value));

test.describe("paused start (reduced motion)", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });

  test("explore: click the figure, the list and Next; the card, the outline and the address follow", async ({ page }) => {
    await open(page);
    await expect(page.locator("#part-list button")).toHaveCount(partsOf("skeleton").length);
    const point = await partPoint(page, "figure", "femur");
    await page.mouse.click(point.x, point.y);
    await expect(page.locator("#detail h4")).toHaveText("Thigh bone");
    await expect(page.locator("#detail")).toContainText(getPart("femur").en.size);
    await expect(page.locator("#detail i")).toHaveText("femur");
    await expect(page.locator("#detail .ref").first()).toHaveAttribute("href", /^#src-/);
    await expect(page.locator('#figure [data-part="femur"]')).toHaveClass(/\bsel\b/);
    await expect(page.locator("#figure")).toHaveAccessibleName(/Skeleton\. Thigh bone\./);
    await expect(page.locator("#live")).toContainText("Thigh bone");
    await pressed(page.locator('[data-choose="femur"]'), true);
    expect(await hash(page)).toBe("#v=explore&p=femur");
    await page.locator("#part-next").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#detail h4")).toHaveText("Kneecap");
    await expect(page.locator("#part-next")).toBeFocused();
    await page.locator('[data-choose="skull"]').click();
    await expect(page.locator("#figure-caption")).toHaveText("Skull");
    await expectNoBrokenNumbers(page);
  });

  test("explore: one layer at a time or several, and another layer hides what was chosen", async ({ page }) => {
    await open(page, { hash: "#v=explore&p=femur" });
    await layer(page, "nerves").click();
    await pressed(layer(page, "skeleton"), false);
    await expect(page.locator("#detail")).toContainText("Click on the figure");
    await expect(page.locator('#figure [data-part="femur"]')).toBeHidden();
    await expect(page.locator('#figure [data-part="cerebrum"]')).toBeVisible();
    await page.locator("#combine").check();
    await layer(page, "skeleton").click();
    for (const id of ["nerves", "skeleton"]) await pressed(layer(page, id), true);
    await expect(page.locator('#figure [data-part="femur"]')).toBeVisible();
    expect(await hash(page)).toBe("#v=explore&l=skeleton,nerves");
    await layer(page, "nerves").click();
    await layer(page, "skeleton").click(); // the last one cannot be taken away
    await pressed(layer(page, "skeleton"), true);
    await layer(page, "digestion").click();
    await page.locator("#combine").uncheck();
    expect(await page.locator('[data-layer][aria-pressed="true"]').count()).toBe(1);
  });

  test("explore: search in three languages opens the right layer and turns the figure when needed", async ({ page }) => {
    await open(page);
    for (const word of ["gluteus", "Buttock", "säte"]) {
      await page.locator("#part-q").fill(word);
      await expect(page.locator('[data-choose="gluteus"]')).toBeVisible();
    }
    await page.locator('[data-choose="gluteus"]').click();
    await pressed(layer(page, "muscles"), true);
    await expect(page.locator("#figure")).toHaveClass(/is-back/);
    await expect(page.locator("#turn")).toHaveText("Turn: front");
    await expect(page.locator('#figure [data-part="gluteus"]')).toBeVisible();
    await page.locator("#part-q").fill("qqqq");
    await expect(page.locator("#part-count")).toHaveText(/\S/);
    await expect(page.locator("#part-list button")).toHaveCount(0);
    // From the front it cannot be seen, so turning lets go of it.
    await page.locator("#turn").focus();
    await page.keyboard.press("t");
    await expect(page.locator("#figure")).not.toHaveClass(/is-back/);
    await expect(page.locator("#detail")).toContainText("Click on the figure");
  });

  test("explore: zoom, and a part outside the zoomed region brings the whole body back", async ({ page }) => {
    await open(page);
    const box = () => page.locator("#figure").getAttribute("viewBox");
    const whole = await box();
    await page.locator("#region").selectOption("head");
    expect(await box()).not.toBe(whole);
    await page.locator('[data-choose="skull"]').click();
    expect(await page.locator("#region").inputValue()).toBe("head");
    await page.locator('[data-choose="patella"]').click();
    expect(await page.locator("#region").inputValue()).toBe("whole");
    expect(await box()).toBe(whole);
  });

  test("journeys: Step, Back, the list of stops and Restart move the marker and the text", async ({ page }) => {
    await open(page);
    await view(page, "journey").click();
    expect(await playing(page)).toBe("false");
    await expect(page.locator("#reduced-note")).toBeVisible();
    const marker = () => page.locator("#jo-figure .marker").getAttribute("transform");
    await expect(page.locator("#jo-n")).toHaveText("Stop 1 of 9");
    await press(page, "jo-step");
    await expect(page.locator("#jo-name")).toHaveText("Right half of the heart");
    const first = await marker();
    await press(page, "jo-step");
    await expect(page.locator("#jo-name")).toHaveText("To the lungs");
    expect(await marker()).not.toBe(first);
    expect(await hash(page)).toBe("#v=journey&j=blood&n=2");
    await press(page, "jo-previous");
    expect(await marker()).toBe(first);
    await page.locator('[data-stop="6"]').click();
    await expect(page.locator("#jo-name")).toContainText("capillary");
    await expect(page.locator('[data-stop="6"]')).toHaveAttribute("aria-current", "step");
    await press(page, "jo-step", 9);
    await expect(page.locator("#jo-n")).toHaveText("Stop 9 of 9");
    await expect(page.locator("#jo-total")).toContainText("23–65");
    await press(page, "jo-reset");
    await expect(page.locator("#jo-n")).toHaveText("Stop 1 of 9");
    expect(await time(page, "journey")).toBe(0);
    for (const id of ["breath", "sandwich", "nerve", "reflex"]) {
      await page.locator(`[data-journey="${id}"]`).click();
      await expect(page.locator("#jo-figure")).toHaveAccessibleName(/Stop 1 of/);
      await expect(page.locator("#jo-figure .marker")).toBeVisible();
      await expectNoBrokenNumbers(page);
    }
  });

  test("journeys: the nerve signal follows the fibre and the height, and the reflex beats a decision", async ({ page }) => {
    await open(page, { hash: "#v=journey&j=nerve&n=2" });
    await expect(page.locator("#jo-name")).toHaveText("Up the arm");
    await expect(page.locator("#jo-time")).toHaveText("11–24\u00a0ms");
    await expect(page.locator("#jo-calc")).toContainText("0.83 m");
    await page.locator("#jo-height").fill("200");
    await expect(page.locator("#jo-calc")).toContainText("0.98 m");
    await expect(page.locator("#jo-time")).toHaveText("13–28\u00a0ms");
    await page.locator("#fibre").selectOption("slow");
    await expect(page.locator("#jo-calc")).toContainText("Longest part: up the arm");
    await expect(page.locator("#jo-time")).toHaveText("0.49–2\u00a0s");
    expect(await hash(page)).toBe("#v=journey&j=nerve&n=2"); // the height is not in the link
    await page.locator('[data-journey="reflex"]').click();
    await expect(page.locator("#fibre")).toBeHidden();
    await expect(page.locator("#jo-calc")).toContainText("decide in the brain");
    await page.locator('[data-journey="blood"]').click();
    await expect(page.locator("#jo-height")).toBeHidden();
  });

  test("heart: Step goes through all phases, the chambers and valves change, and the sliders calculate", async ({ page }) => {
    await open(page, { hash: "#v=heart&bpm=70&sv=70" });
    const phases = new Set();
    const shapes = new Set();
    for (let i = 0; i < 18; i += 1) {
      await press(page, "he-step");
      phases.add(await page.locator("#view-heart").getAttribute("data-phase"));
      shapes.add(await page.locator("#he-figure .chamber").last().getAttribute("transform"));
      expect(await page.locator("#phase-list .now").count()).toBe(1);
    }
    expect([...phases].sort()).toEqual(["atria", "eject", "filling", "relax", "squeeze"]);
    expect(shapes.size).toBeGreaterThan(5);
    expect(await time(page, "heart")).toBeCloseTo(0.9, 3);
    await expect(page.locator("#he-figure")).toHaveAccessibleName(/Pulse 70/);
    await expect(page.locator("#he-output")).toHaveText("4.9 l/min");
    const before = await page.locator("#ecg .trace").getAttribute("d");
    await page.locator("#rate").fill("140");
    await page.locator("#stroke").fill("100");
    await expect(page.locator("#he-output")).toHaveText("14.0 l/min");
    await expect(page.locator("#he-formula")).toContainText("140 × 100 ml = 14.0");
    await expect(page.locator("#he-period")).toHaveText("0.43\u00a0s");
    expect(await hash(page)).toBe("#v=heart&bpm=140&sv=100");
    await press(page, "he-reset");
    expect(await page.locator("#ecg .trace").getAttribute("d")).not.toBe(before);
    await page.locator('[data-preset="rest"]').click();
    await pressed(page.locator('[data-preset="rest"]'), true);
    await expect(page.locator("#rate")).toHaveValue("70");
    await page.locator("#rate").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#he-controls label").first()).toHaveText("Pulse: 71 beats/min");
    await expectNoBrokenNumbers(page);
  });

  test("heart: tapping gives a pulse that can be used, and it is neither saved nor linked by itself", async ({ page }) => {
    await open(page, { hash: "#v=heart&bpm=70&sv=70" });
    await expect(page.locator("#tap-use")).toBeDisabled();
    // Clicks with times of their own: 0.6 s apart is 100 a minute, whatever the computer is doing.
    await page.evaluate(() => {
      for (let i = 0; i < 6; i += 1) {
        const event = new MouseEvent("click", { bubbles: true });
        Object.defineProperty(event, "timeStamp", { value: 1000 + i * 600 });
        document.getElementById("tap").dispatchEvent(event);
      }
    });
    await expect(page.locator("#tap-out")).toHaveText("About 100 beats a minute, from 6 beats.");
    expect(await hash(page)).toBe("#v=heart&bpm=70&sv=70");
    expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toContain("100");
    await page.locator("#tap-use").click();
    await expect(page.locator("#rate")).toHaveValue("100");
    await page.locator("#tap-reset").click();
    await expect(page.locator("#tap-out")).toHaveText("No beats yet.");
  });

  test("numbers: ranges for what is written, clear errors, and nothing is kept unless the box is ticked", async ({ page }) => {
    await open(page, { hash: "#v=numbers" });
    await expect(page.locator("#results-empty")).toBeVisible();
    await page.locator("#n-age").fill("35");
    await expect(page.locator("#r-pulse")).toHaveText("60–100 beats/min");
    await expect(page.locator("#r-blood")).toHaveCount(0);
    await page.locator("#n-height").fill("170");
    await page.locator("#n-weight").fill("70,0");
    await page.locator("#n-formula").selectOption("male");
    await expect(page.locator("#r-blood")).toHaveText("4.2–5.1 litres"); // Nadler 4.66, ten per cent either way
    await expect(page.locator("#r-skin")).toHaveText("1.7–1.9 m²");
    await page.locator("#n-weight").fill("abc");
    await expect(page.locator("#n-weight-error")).toContainText("Write a number");
    await expect(page.locator("#n-weight")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#r-blood")).toHaveCount(0);
    await page.locator("#n-age").fill("500");
    await expect(page.locator("#n-age-error")).toContainText("0–120");
    await page.locator("#n-age").fill("41");
    await page.keyboard.press("Enter");
    expect(await stored(page, "numbers")).toBeNull();
    expect(await hash(page)).toBe("#v=numbers");
    await page.locator("#n-weight").fill("70");
    await page.locator("#remember").check();
    await page.reload();
    await expect(page.locator("#n-age")).toHaveValue("41");
    await expect(page.locator("#remember")).toBeChecked();
    await expect(page.locator("#r-blood")).toBeVisible();
    await page.locator("#n-clear").click();
    expect(await stored(page, "numbers")).toBeNull();
    await expect(page.locator("#n-age")).toHaveValue("");
    await expect(page.locator("#n-age")).toBeFocused();
    await expect(page.locator("#remember")).not.toBeChecked();
  });

  test("senses: the blind spot distance follows the gap, the card and the eye", async ({ page }) => {
    await open(page, { hash: "#v=senses" });
    const result = page.locator("#blind-result");
    const distance = async () => Number(/about ([\d.]+) cm/.exec(await result.textContent())[1]);
    const gap = async () => Number(/gap is ([\d.]+) cm/.exec(await result.textContent())[1]);
    const far = await distance();
    expect(Math.abs(far - (await gap()) / Math.tan((15.5 * Math.PI) / 180))).toBeLessThan(1);
    const places = () => page.locator("#blind-svg").evaluate((svg) => [svg.querySelector("path").getBBox().x, svg.querySelector("circle").getBBox().x]);
    let [cross, dot] = await places();
    expect(dot).toBeGreaterThan(cross); // right eye: the blind spot is to the right
    await page.locator("#blind-gap").fill("40");
    expect(await distance()).toBeLessThan(far);
    await page.locator("#blind-swap").click();
    [cross, dot] = await places();
    expect(dot).toBeLessThan(cross);
    await expect(page.locator("#blind-how")).toContainText("Cover your right eye");
    const small = await distance();
    await page.locator("#ex-blind summary").click();
    await page.locator("#card-width").fill("240");
    expect(await distance()).toBeGreaterThan(small);
  });

  test("senses: reaction time waits, refuses a false start and gives the middle of five", async ({ page }) => {
    await open(page, { hash: "#v=senses&e=reaction" });
    const pad = page.locator("#reaction-pad");
    await page.locator("#reaction-start").click();
    await expect(pad).toBeFocused();
    await expect(pad).toHaveAttribute("data-phase", "waiting");
    await pad.click();
    await expect(page.locator("#reaction-text")).toContainText("Too early");
    // The page answers the signal itself, 150 ms later, so that the result does not depend on the test's speed.
    await page.evaluate(() => {
      const target = document.getElementById("reaction-pad");
      new MutationObserver(() => {
        if (target.dataset.phase !== "signal") return;
        const start = performance.now();
        const wait = () => (performance.now() - start < 150 ? setTimeout(wait, 5) : target.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })));
        wait();
      }).observe(target, { attributes: true, attributeFilter: ["data-phase"] });
    });
    await page.locator("#reaction-start").click();
    await expect(pad).toHaveAttribute("data-phase", "result", { timeout: 15_000 });
    const ms = Number((await page.locator("#reaction-text").textContent()).match(/\d+/)[0]);
    expect(ms).toBeGreaterThanOrEqual(149);
    await expect(page.locator("#reaction-list")).toContainText("1/5");
    await page.locator("#reaction-start").click();
    await page.locator('[data-experiment="arrows"]').click(); // leaving stops the waiting
    await expect(pad).toHaveAttribute("data-phase", "idle");
  });

  test("senses: the afterimage can be stopped and shown, and the arrow illusion measures the error", async ({ page }) => {
    await open(page, { hash: "#v=senses&e=afterimage" });
    const paper = page.locator("#after-paper");
    await page.locator("#after-start").click();
    await expect(page.locator("#after-count")).toContainText(/\b(20|1\d) s/);
    await page.locator("#after-start").click();
    await expect(paper).toHaveAttribute("data-phase", "idle");
    await page.locator("#after-show").click();
    await expect(paper).toHaveAttribute("data-phase", "grey");
    await expect(page.locator("#after-out")).toHaveText(/\S/);
    await page.locator('[data-experiment="arrows"]').click();
    await page.locator("#arrows-range").fill("89");
    await page.locator("#arrows-more").click();
    await page.locator("#arrows-check").click();
    await expect(page.locator("#arrows-out")).toContainText("10");
    await page.locator("#arrows-less").click();
    await expect(page.locator("#arrows-out")).toHaveText("");
    expect(await hash(page)).toBe("#v=senses&e=arrows");
  });

  test("game: name the part, a whole round with one mistake", async ({ page }) => {
    await open(page, { hash: "#v=game" });
    for (let i = 0; i < 10; i += 1) {
      const right = await page.locator("#view-game").getAttribute("data-asked");
      await expect(page.locator(`#ga-figure [data-part="${right}"]`)).toHaveClass(/\bsel\b/);
      if (i) await page.locator(`[data-option="${right}"]`).click();
      else await page.locator(`#ga-options button:not([data-option="${right}"])`).first().click();
      await expect(page.locator("#ga-feedback")).toContainText(getPart(right).en.name);
      await expect(page.locator("#ga-next")).toBeFocused();
      if (i < 9) await page.locator("#ga-next").click();
    }
    await expect(page.locator("#ga-feedback")).toContainText("9 right of 10");
    await page.locator("#ga-next").click();
    await expect(page.locator("#ga-score")).toHaveText("0 right of 0");
  });

  test("game: find the part on the figure, or with the numbered choices", async ({ page }) => {
    await open(page, { hash: "#v=game" });
    await page.locator("#ga-layer").selectOption("skeleton");
    await page.locator("#ga-mode").selectOption("find");
    const asked = () => page.locator("#view-game").getAttribute("data-asked");
    await expect(page.locator("#ga-options button")).toHaveCount(0);
    const right = await asked();
    await expect(page.locator("#ga-q")).toContainText(getPart(right).en.name);
    const wrong = right === "skull" ? "femur" : "skull";
    const point = await partPoint(page, "ga-figure", wrong);
    await page.mouse.click(point.x, point.y);
    await expect(page.locator("#ga-feedback")).toContainText(`That was ${getPart(wrong).en.name}`);
    await expect(page.locator(`#ga-figure [data-part="${right}"]`)).toHaveClass(/\bsel\b/);
    await page.locator("#ga-next").click();
    await page.locator("#ga-hint").click();
    await expect(page.locator("#ga-figure .tags text")).toHaveText(["1", "2", "3", "4"]);
    await page.locator(`[data-option="${await asked()}"]`).click();
    await expect(page.locator("#ga-score")).toHaveText("1 right of 2");
    await expect(page.locator("#ga-figure .tags")).toHaveCount(0);
  });

  test("game: every number lies on its own part, or has a line to it, and none covers another", async ({ page }) => {
    await open(page, { hash: "#v=game" });
    await page.locator("#ga-mode").selectOption("find");
    const lost = await page.evaluate(() => {
      const $ = (id) => document.getElementById(id);
      const toScreen = (el, x, y) => new DOMPoint(x, y).matrixTransform(el.getScreenCTM());
      const wrong = [];
      $("view-game").scrollIntoView();
      const check = () => {
        const tags = [...document.querySelectorAll("#ga-figure .tag")].map((tag) => {
          const circle = tag.querySelector("circle");
          const line = tag.querySelector("path");
          const at = toScreen(circle, Number(circle.getAttribute("cx")), Number(circle.getAttribute("cy")));
          return { at, r: circle.getBoundingClientRect().width / 2, on: line ? toScreen(line, Number(line.dataset.x), Number(line.dataset.y)) : at };
        });
        [...document.querySelectorAll("#ga-options button")].forEach((button, i) => {
          const { at, r, on } = tags[i];
          if (!document.elementsFromPoint(on.x, on.y).some((el) => el.closest("[data-part]")?.dataset.part === button.dataset.option)) wrong.push(`${button.dataset.option} not at its number`);
          if (tags.some((c, j) => j > i && Math.hypot(c.at.x - at.x, c.at.y - at.y) < 1.8 * r)) wrong.push(`${button.dataset.option} covered`);
        });
      };
      for (const layer of [...$("ga-layer").options].map((o) => o.value)) {
        $("ga-layer").value = layer;
        $("ga-layer").dispatchEvent(new Event("change"));
        for (let k = 0; k < 5; k += 1) {
          $("ga-hint").click();
          check();
          document.querySelector("#ga-options button").click();
          $("ga-next").click();
        }
      }
      return wrong;
    });
    expect(lost).toEqual([]);
  });

  test("the quiz, the myths and the glossary", async ({ page }) => {
    await open(page);
    const [first, second] = QUESTIONS;
    await page.locator(`#${first.id}-${first.answer}`).check();
    await page.locator(`#${second.id}-${(second.answer + 1) % 4}`).check();
    await expect(page.locator(`#quiz-${first.id} .feedback`)).toHaveClass(/ok/);
    await expect(page.locator(`#quiz-${second.id} .feedback`)).toContainText(second.en.options[second.answer]);
    await expect(page.locator("#quiz-score")).toContainText("1 right of 2");
    await page.reload();
    await expect(page.locator("#quiz-score")).toContainText("1 right of 2");
    await page.locator("#quiz-reset").click();
    expect(await stored(page, "progress")).toBeNull();
    await expect(page.locator(".feedback")).toHaveCount(0);
    await page.locator("#myth-list summary").first().click();
    await expect(page.locator("#myth-list .badge").first()).toBeVisible();
    await page.locator('[data-ui-lang="sv"]').click(); // an open answer stays open
    await expect(page.locator("#myth-list details").first()).toHaveAttribute("open", "");
    await page.locator("#glossary-q").fill("aorta");
    expect(await page.locator("#glossary-list dt").count()).toBeLessThan(6);
    await page.locator("#glossary-q").fill("qqqq");
    await expect(page.locator("#glossary-list dt")).toHaveCount(0);
  });

  test("links: a shared link, a bad one, a changed one and a plain one", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, { hash: "#v=explore&l=circulation&p=heart&z=chest" });
    await expect(page.locator("#detail h4")).toHaveText("Heart");
    expect(await page.locator("#region").inputValue()).toBe("chest");
    await page.locator("#share").click();
    await expect(page.locator("#notice-text")).toHaveText("The link is copied.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("#v=explore&l=circulation&p=heart&z=chest");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.evaluate(() => { window.location.hash = "#v=heart&bpm=999&sv=90"; });
    await expect(page.locator("#view-heart")).toBeVisible();
    await expect(page.locator("#view-explore")).toBeHidden();
    await expect(page.locator("#notice")).toContainText("left out");
    await expect(page.locator("#stroke")).toHaveValue("90");
    await expect(page.locator("#rate")).toHaveValue("70");
    await page.locator('.page-nav a[href="#quiz"]').click();
    await expect(page.locator("#quiz-title")).toBeInViewport();
    await expect(page.locator("#view-heart")).toBeVisible();
  });

  test("storage: corrupt answers are backed up, and with storage blocked everything works for the visit", async ({ page }) => {
    await open(page, { local: { [`${NS}.progress`]: "{broken" } });
    await expect(page.locator("#notice")).toContainText("could not be read");
    expect(await stored(page, "progress.backup")).toBe("{broken");
    await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice")).toContainText("does not let the page save");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("h1")).toHaveText("Människokroppen");
    await page.locator(`#${QUESTIONS[0].id}-0`).check();
    await expect(page.locator(`#quiz-${QUESTIONS[0].id} .feedback`)).toBeVisible();
  });

  test("the language changes every view, keeps what is shown and is remembered", async ({ page }) => {
    await open(page, { hash: "#v=explore&p=femur" });
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#detail h4")).toHaveText("Lårbenet");
    await expect(page).toHaveTitle("Människokroppen");
    expect(await hash(page)).toBe("#v=explore&p=femur");
    // Nothing on the page is left in English, except names in the other language (marked with lang).
    const english = await page.evaluate(() => {
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement.closest('[lang="en"], [lang="la"], #source-list, #more-list a, noscript, script')) continue;
        if (/\b(the|and|with|your|you)\b/i.test(node.nodeValue)) out.push(node.nodeValue.trim().slice(0, 60));
      }
      return out;
    });
    expect(english).toEqual([]);
    await page.reload();
    await expect(page.locator("h1")).toHaveText("Människokroppen");
    await view(page, "heart").click();
    await expect(page.locator("#he-output")).toHaveText("4,9 l/min");
  });

  test("shortcuts can be switched off, and do not fire while typing or on a button", async ({ page }) => {
    await open(page, { hash: "#v=journey&j=blood" });
    await page.locator("#lab").focus();
    await page.keyboard.press(".");
    await expect(page.locator("#jo-n")).toHaveText("Stop 1 of 9");
    await page.keyboard.press(".");
    await expect(page.locator("#jo-n")).toHaveText("Stop 2 of 9");
    await page.locator("#glossary-q").focus();
    await page.keyboard.type("r.");
    await expect(page.locator("#jo-n")).toHaveText("Stop 2 of 9");
    await page.locator("#lab").focus();
    await page.keyboard.press("r");
    await expect(page.locator("#jo-n")).toHaveText("Stop 1 of 9");
    await page.locator("#jo-play").focus();
    await page.keyboard.press("Space"); // the button itself, once
    expect(await playing(page)).toBe("true");
    await page.locator("#help summary").click();
    await page.locator("#shortcuts").uncheck();
    await page.locator("#lab").focus();
    await page.keyboard.press("Space");
    expect(await playing(page)).toBe("true");
    expect(await stored(page, "shortcuts")).toBe("0");
  });

  test("one h1, headings in order, unique ids, and every control and picture has a name", async ({ page }) => {
    await open(page);
    for (const id of ["explore", "journey", "heart", "numbers", "senses", "game"]) {
      await view(page, id).click();
      const wrong = await page.evaluate(() => {
        const out = [];
        const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
        for (const one of new Set(ids)) if (ids.filter((x) => x === one).length > 1) out.push(`id ${one}`);
        if (document.querySelectorAll("h1").length !== 1) out.push("h1");
        let last = 0;
        for (const el of document.querySelectorAll("h1, h2, h3, h4")) {
          if (el.closest("[hidden]")) continue;
          const level = Number(el.tagName[1]);
          if (level > last + 1) out.push(`${el.tagName} ${el.textContent}`);
          last = level;
        }
        for (const el of document.querySelectorAll("[aria-labelledby]")) {
          if (!el.closest("[hidden]") && !document.getElementById(el.getAttribute("aria-labelledby"))?.textContent.trim()) out.push(`label of ${el.id}`);
        }
        for (const el of document.querySelectorAll("[aria-describedby]")) for (const ref of el.getAttribute("aria-describedby").split(" ")) if (!document.getElementById(ref)) out.push(`description of ${el.id}`);
        return out;
      });
      expect(wrong, id).toEqual([]);
      for (const el of await page.locator("main :is(button, input, select, summary, svg[role=img]):visible").all()) await expect(el).toHaveAccessibleName(/\S/);
    }
  });
});

test.describe("playing", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 1280, height: 800 } });

  test("a journey starts by itself, moves on to the next stop, and pause and leaving hold it", async ({ page }) => {
    await open(page);
    expect(await playing(page)).toBe("false"); // nothing to play in Explore
    await page.locator("#jo-speed").evaluate((el) => { el.value = "4"; el.dispatchEvent(new Event("change")); });
    await view(page, "journey").click();
    await expect(page.locator("#jo-n")).toHaveText("Stop 2 of 9", { timeout: 15_000 });
    expect(await playing(page)).toBe("true");
    await expect(page.locator("#jo-play .play-label")).toHaveText("Pause");
    await page.locator("#jo-play").click();
    const held = await time(page, "journey");
    await frames(page, 6);
    expect(await time(page, "journey")).toBe(held);
    await page.locator("#lab").focus();
    await page.keyboard.press("Space");
    await expect.poll(() => time(page, "journey")).toBeGreaterThan(held);
    await view(page, "explore").click();
    expect(await playing(page)).toBe("false");
    expect(await stored(page, "speed")).toBe("4");
  });

  test("the heart beats, keeps its place when the pulse changes, rests off the screen and stops with the setting", async ({ page }) => {
    await open(page, { hash: "#v=heart&bpm=60&sv=70" });
    await expect.poll(() => time(page, "heart")).toBeGreaterThan(0.1);
    await expect(page.locator("#phase-note")).toContainText("Pause, step or slow down"); // no text that changes every beat
    await page.locator("#he-speed").selectOption("0.25");
    await expect(page.locator("#phase-list .now")).toHaveCount(1);
    await page.locator("#sources").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    let last = -1;
    await expect.poll(async () => { const now = await time(page, "heart"); const same = now === last; last = now; return same; }, { intervals: [300] }).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => time(page, "heart")).toBeGreaterThan(last);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => playing(page)).toBe("false");
    await expect(page.locator("#reduced-note")).toBeVisible();
  });

  test("a journey stops at its end and starts over with Play", async ({ page }) => {
    await open(page, { hash: "#v=journey&j=reflex&n=5", local: { [`${NS}.speed`]: "4" } });
    await expect.poll(() => playing(page), { timeout: 15_000 }).toBe("false");
    await expect(page.locator("#jo-n")).toHaveText("Stop 5 of 5");
    await page.locator("#jo-play").click();
    await expect(page.locator("#jo-n")).toHaveText("Stop 1 of 5");
  });
});

test.describe("touch", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 390, height: 844 }, hasTouch: true });

  test("a finger chooses a part, also when it lands beside a small one", async ({ page }) => {
    await open(page, { hash: "#v=explore&l=hormones" });
    const box = await page.locator('#figure [data-part="pituitary"]').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height + 4);
    await expect(page.locator("#detail h4")).toHaveText(getPart("pituitary").en.name);
  });
});
