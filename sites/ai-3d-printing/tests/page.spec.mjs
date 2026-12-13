// End-to-end tests for the page: language, the simulator, the showcase, every AI demo, the
// combinations explorer, glossary and sources. The page never uses the network.
import { expect, test } from "@playwright/test";

const URL = "/sites/ai-3d-printing/";
const KEY_LANG = "sites.ai-3d-printing.lang";

function watchConsole(page) {
  const problems = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`requestfailed: ${r.url()}`));
  return problems;
}

/** Does a canvas have pixels that differ from its top-left corner (i.e. something painted)? */
async function painted(page, selector) {
  return page.locator(selector).evaluate((canvas) => {
    const ctx = canvas.getContext("2d");
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const [r, g, b] = data;
    let differing = 0;
    for (let i = 0; i < data.length; i += 16) if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) > 40) differing += 1;
    return differing;
  });
}

/** Count canvas pixels close to a colour. */
async function countColour(page, selector, [r0, g0, b0], tolerance = 40) {
  return page.locator(selector).evaluate(
    (canvas, [r1, g1, b1, tol]) => {
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - r1) + Math.abs(data[i + 1] - g1) + Math.abs(data[i + 2] - b1) < tol) n += 1;
      return n;
    },
    [r0, g0, b0, tolerance],
  );
}

test.describe("page in English", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("loads cleanly with every section, the back link and the CSP", async ({ page }) => {
    const problems = watchConsole(page);
    const external = [];
    page.on("request", (r) => {
      if (!r.url().startsWith("http://127.0.0.1")) external.push(r.url());
    });
    await page.goto(URL);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("3D printing meets AI");
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    const toc = page.locator(".toc a");
    await expect(toc).toHaveCount(9);
    for (const href of await toc.evaluateAll((links) => links.map((a) => a.getAttribute("href")))) await expect(page.locator(href)).toHaveCount(1);
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute("content", /default-src 'self'/);
    await expect(page.locator("#build-cards > li")).toHaveCount(14);
    await expect(page.locator("#tech-cards > li")).toHaveCount(4);
    await expect(page.locator("#risk-cards > li")).toHaveCount(8);
    await page.waitForTimeout(300);
    expect(problems).toEqual([]);
    expect(external).toEqual([]);
  });

  test("the language switch translates the page, updates <html lang> and persists", async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto(URL);
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("3D-utskrift möter AI");
    await expect(page.getByRole("button", { name: "Svenska" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "false");
    await expect(page).toHaveTitle(/3D-utskrift möter AI/);
    await expect(page.locator("#read-time")).toHaveText(/min/);
    await expect(page.locator("#build-count")).toHaveText("Visar 14 av 14 exempel");
    await expect(page.locator("#print-object option").first()).toHaveText("Kub 20 mm");
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY_LANG)).toBe("sv");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#risks-title")).toContainText("Risker och ansvar");
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("#risks-title")).toContainText("Risks and responsibility");
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY_LANG)).toBe("en");
    expect(problems).toEqual([]);
  });

  test("corrupt stored language and a hostile hash are ignored safely", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript((key) => localStorage.setItem(key, '<img src=x onerror="window.pwned=1">'), KEY_LANG);
    await page.goto(`${URL}#%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("main img")).toHaveCount(0);
    expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    expect(problems).toEqual([]);
  });

  test("works when storage is blocked", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new Error("blocked");
        },
      });
    });
    await page.goto(URL);
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await page.getByRole("button", { name: "Lägg till favorit: Create a parametric engineering model for..." }).click();
    await expect(page.getByRole("button", { name: "Ta bort favorit: Create a parametric engineering model for..." })).toHaveAttribute("aria-pressed", "true");
    expect(problems).toEqual([]);
  });
});

test.describe("simulator", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("settings update the slice, estimates and warnings", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator("#print-reduced")).toBeVisible();
    await expect(page.locator("#read-layer")).toHaveText("1 of 100 (z = 0.20 mm)");
    await expect(page.locator("#read-filament")).toHaveText("1.30 m");
    await expect(page.locator("#read-mass")).toHaveText("3.9 g");
    await expect(page.locator("#print-pattern")).toHaveValue("grid");
    await page.locator("#print-object").selectOption("bracket");
    await expect(page.locator("#read-layer")).toHaveText("1 of 150 (z = 0.20 mm)");
    await page.locator("#print-layer").fill("0.08");
    await expect(page.locator("#print-layer-out")).toHaveText("0.08 mm");
    await expect(page.locator("#read-layer")).toHaveText("1 of 375 (z = 0.08 mm)");
    await page.locator("#print-object").selectOption("cube");
    await page.locator("#print-layer").fill("0.2");
    await page.locator("#print-infill").fill("100");
    await expect(page.locator("#read-mass")).not.toHaveText("3.9 g");
    await expect(page.locator('#print-warnings li[data-warning]')).toHaveCount(0);
    await page.locator("#print-temp").fill("185");
    await expect(page.locator('#print-warnings li[data-warning="tempLow"]')).toBeVisible();
    await page.locator("#print-temp").fill("200");
    await page.locator("#print-speed").fill("150");
    await page.locator("#print-layer").fill("0.32");
    await expect(page.locator('#print-warnings li[data-warning="flow"]')).toBeVisible();
    await expect(page.locator("#print-gcode")).toHaveText(/^G[01] X\d+\.\d\d Y\d+\.\d\d/);
  });

  test("step, scrub and restart are keyboard operable; the canvases are painted", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#print-next").focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await expect(page.locator("#read-layer")).toHaveText("3 of 100 (z = 0.60 mm)");
    await page.locator("#print-prev").click();
    await expect(page.locator("#read-layer")).toHaveText("2 of 100 (z = 0.40 mm)");
    await page.locator("#print-scrub").focus();
    await page.keyboard.press("End");
    await expect(page.locator("#read-layer")).toHaveText("100 of 100 (z = 20.00 mm)");
    await expect(page.locator("#read-elapsed")).toHaveText(/^13\smin\s37\ss of 13\smin\s37\ss$/);
    await expect(page.locator("#print-iso")).toHaveAttribute("aria-label", /100 of 100 layers done/);
    await expect.poll(() => painted(page, "#print-iso")).toBeGreaterThan(500);
    await expect.poll(() => painted(page, "#print-layerview")).toBeGreaterThan(200);
    await page.locator("#print-restart").click();
    await expect(page.locator("#read-layer")).toHaveText("1 of 100 (z = 0.20 mm)");
  });

  test("reduced motion: nothing plays by itself; Play is still available", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#print-iso").scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    await expect(page.locator("#read-elapsed")).toHaveText(/^0\ss of/);
    await page.locator("#print-play").click();
    await expect(page.locator("#print-play")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#read-elapsed")).not.toHaveText(/^0\ss of/);
    await page.locator("#print-play").click();
    await expect(page.locator("#print-play")).toHaveText("Play");
  });
});

test.describe("simulator with normal motion", () => {
  test.use({ locale: "en-GB", reducedMotion: "no-preference" });

  test("plays automatically once visible and pauses on request", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator("#print-reduced")).toBeHidden();
    await page.locator("#print-iso").scrollIntoViewIfNeeded();
    await expect(page.locator("#print-play")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#read-elapsed")).not.toHaveText(/^0\ss of/);
    await page.locator("#print-play").click();
    const frozen = await page.locator("#read-elapsed").textContent();
    await page.waitForTimeout(400);
    await expect(page.locator("#read-elapsed")).toHaveText(frozen);
  });
});

test.describe("showcase", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("filters by scale and maturity, and the goal picker suggests a process", async ({ page }) => {
    await page.goto(URL);
    const cards = page.locator("#build-cards > li");
    await page.locator("#build-scale").getByText("Industry", { exact: true }).click();
    await expect(cards).toHaveCount(2);
    for (const scale of await cards.evaluateAll((els) => els.map((e) => e.dataset.scale))) expect(scale).toBe("industry");
    await page.locator("#build-maturity").getByText("Hobby", { exact: true }).click();
    await expect(cards).toHaveCount(0);
    await expect(page.locator("#build-count")).toContainText("No examples match");
    await page.locator("#build-scale").getByText("All", { exact: true }).click();
    await expect(cards).toHaveCount(4);
    // Keyboard: arrow keys move within the radio group.
    await page.locator('#build-maturity input[value="hobby"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('#build-maturity input[value="established"]')).toBeChecked();
    await expect(page.locator("#build-cards > li[data-maturity='established']")).toHaveCount(await cards.count());
    await page.locator("#goal-select").selectOption("metal");
    await expect(page.locator('#goal-result dd[data-process="metal"]')).toHaveText("Metal L-PBF (powder bed fusion, metal)");
    await expect(page.locator("#goal-result a")).toHaveCount(2);
    await expect(cards).toHaveCount(14); // filters reset so related cards are visible
    await page.locator("#goal-result a").first().click();
    await expect(page).toHaveURL(/#build-brackets$/);
  });
});

test.describe("showcase cards", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("details are collapsed, open on demand, survive a language switch and open from a link", async ({ page }) => {
    await page.goto(URL);
    const card = page.locator("#build-surgical");
    const more = card.locator("details");
    await expect(card.getByRole("heading", { level: 3 })).toBeVisible();
    await expect(card.getByText("What it is")).toBeVisible();
    await expect(more).not.toHaveAttribute("open");
    await expect(card.getByText("How AI changes it")).toBeHidden();
    await more.locator("summary").click();
    await expect(card.getByText("How AI changes it")).toBeVisible();

    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("#build-surgical").getByText("Så ändrar AI det")).toBeVisible();
    await page.getByRole("button", { name: "English" }).click();

    // A link to a card (from the goal picker) opens that card's details.
    await page.locator("#goal-select").selectOption("metal");
    await page.locator("#goal-result a").first().click();
    await expect(page).toHaveURL(/#build-brackets$/);
    await expect(page.locator("#build-brackets details")).toHaveAttribute("open", "");
  });
});

test.describe("AI demos", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("topology: optimise a preset, record the result and edit with the keyboard", async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto(URL);
    await page.locator("#ai-topology").scrollIntoViewIfNeeded();
    await page.locator("#topo-preset").selectOption("bridge");
    await page.locator("#topo-run").click();
    await expect(page.locator("#topo-status")).toHaveText(/^Done after \d+ iterations\.$/);
    await expect(page.locator("#topo-printable")).toBeVisible();
    const stiff = Number((await page.locator("#topo-stiff").textContent()).replace("%", ""));
    expect(stiff).toBeGreaterThan(40);
    await expect(page.locator("#topo-results li")).toHaveCount(1);
    await expect(page.locator("#topo-results li")).toHaveText(/^40% material → \d+% stiffness$/);
    await expect.poll(() => painted(page, "#topo-chart")).toBeGreaterThan(50);
    // Clear everything, then build a load case with the keyboard only.
    await page.locator("#topo-clear").click();
    await expect(page.locator("#topo-status")).toHaveText("Add at least two supports – otherwise the part can slide or rotate.");
    await page.locator("#topo-canvas").focus();
    for (let i = 0; i < 16; i += 1) await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    for (let i = 0; i < 8; i += 1) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await expect(page.locator("#topo-status")).toHaveText("Add at least one load.");
    await page.locator('#topo-tools input[value="load"]').check();
    await page.locator("#topo-canvas").focus();
    for (let i = 0; i < 32; i += 1) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(page.locator("#topo-status")).toHaveText("");
    await page.locator("#topo-step").click();
    await expect(page.locator("#topo-iter")).toHaveText("1");
    await expect(page.locator("#topo-status")).toHaveText("Optimising …");
    // A tap on the grid places a mark too.
    await page.locator('#topo-tools input[value="erase"]').check();
    const box = await page.locator("#topo-canvas").boundingBox();
    await page.locator("#topo-canvas").click({ position: { x: box.width / 2, y: box.height / 2 } });
    await expect(page.locator("#topo-iter")).toHaveText("0");
    expect(problems).toEqual([]);
  });

  test("detector: an injected failure pauses the print with a named alarm", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#ai-detect").scrollIntoViewIfNeeded();
    await expect(page.locator("#cam-status")).toHaveText("Press Start. Try injecting a failure during the print.");
    await page.locator("#cam-noise").fill("0");
    await page.locator("#cam-failure").selectOption("shift");
    await page.locator("#cam-inject").click();
    await expect(page.locator("#cam-injected")).toHaveText("“Layer shift” starts at layer 7.");
    await expect(page.locator("#cam-inject")).toBeDisabled();
    await page.locator("#cam-step").focus();
    for (let i = 0; i < 60 && !(await page.locator("#cam-resume").isVisible()); i += 1) await page.keyboard.press("Enter");
    await expect(page.locator("#cam-status")).toHaveText(/^Paused by the detector: Layer shift \(\d+% confidence\) at layer \d+\./);
    await expect(page.locator("#cam-resume")).toBeVisible();
    await expect(page.locator('#cam-meters li[data-kind="shift"] .meter-value')).not.toHaveText("0%");
    await expect.poll(() => countColour(page, "#cam-canvas", [245, 158, 11])).toBeGreaterThan(100);
    await page.locator("#cam-restart").click();
    await expect(page.locator("#cam-resume")).toBeHidden();
    await expect(page.locator("#cam-inject")).toBeEnabled();
  });

  test("control: closed loop has a smaller error; zero gains equal open loop", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#ai-control").scrollIntoViewIfNeeded();
    const rms = async (id) => Number((await page.locator(id).textContent()).replace(/[^\d.]/g, ""));
    expect(await rms("#ctl-rms-closed")).toBeLessThan((await rms("#ctl-rms-open")) / 5);
    await page.locator("#ctl-kp").focus();
    await page.keyboard.press("Home");
    await page.locator("#ctl-ki").focus();
    await page.keyboard.press("Home");
    await expect(page.locator("#ctl-kp-out")).toHaveText("0.00");
    await expect(page.locator("#ctl-rms-closed")).toHaveText(await page.locator("#ctl-rms-open").textContent());
    await page.locator("#ctl-mode").selectOption("flow");
    await expect(page.locator("#ctl-dist .check")).toHaveCount(2);
    await expect(page.locator("#ctl-rms-open")).toHaveText(/%$/);
    expect(await rms("#ctl-rms-closed")).toBeLessThan(await rms("#ctl-rms-open"));
    await page.locator("#ctl-d-clog").uncheck();
    await page.locator("#ctl-d-diameter").uncheck();
    await page.locator("#ctl-noise").uncheck();
    await expect(page.locator("#ctl-rms-open")).toHaveText("0.0 %");
    await expect.poll(() => painted(page, "#ctl-chart")).toBeGreaterThan(100);
  });

  test("optimiser: search finds a faster setting and can apply it", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#ai-optimise").scrollIntoViewIfNeeded();
    await expect(page.locator("#opt-yours")).toContainText("Your settings meet the requirements.");
    await page.locator("#opt-search").click();
    await expect(page.locator("#opt-status")).toHaveText(/^Best that meets the requirements: .* faster than your settings\) with .*/);
    await expect(page.locator("#opt-apply")).toBeEnabled();
    const before = await page.locator("#opt-speed").inputValue();
    await page.locator("#opt-apply").click();
    await expect(page.locator("#opt-yours")).toContainText("Your settings meet the requirements.");
    expect(await page.locator("#opt-speed").inputValue()).not.toBe(before);
    await page.locator("#opt-quality").fill("95");
    await page.locator("#opt-strength").fill("80");
    await expect(page.locator("#opt-yours")).toContainText("do not meet");
    // A result found for the old requirements must not be offered for the new ones.
    await expect(page.locator("#opt-status")).toHaveText("The requirements changed. Search again to find settings that meet them.");
    await expect(page.locator("#opt-apply")).toBeDisabled();
    await page.locator("#opt-search").click();
    await expect(page.locator("#opt-status")).not.toHaveText(/changed/);
  });

  test("text to 3D: Swedish and English prompts, hostile input stays text", async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto(URL);
    await page.locator("#ai-text3d").scrollIntoViewIfNeeded();
    await expect(page.locator("#t3d-shape")).toHaveText("vase");
    await page.locator("#t3d-input").fill("en hög vriden vas 15 cm");
    await page.locator("#t3d-input").press("Enter");
    await expect(page.locator("#t3d-understood")).toHaveText("hög, vriden, vas, 15 cm");
    await expect(page.locator("#t3d-size")).toContainText("150 mm");
    await page.getByRole("button", { name: "sphere", exact: true }).click();
    await expect(page.locator("#t3d-shape")).toHaveText("sphere");
    await expect(page.locator('#t3d-checks li[data-check="overhang"]')).toHaveAttribute("data-ok", "false");
    await expect(page.locator('#t3d-checks li[data-check="base"]')).toHaveAttribute("data-ok", "false");
    await page.locator("#t3d-input").fill('<img src=x onerror="window.pwned=1"> dragon');
    await page.getByRole("button", { name: "Make shape" }).click();
    await expect(page.locator("#t3d-shape")).toHaveText("–");
    await expect(page.locator("#t3d-ignored")).toHaveText("img, src, x, onerror, window, pwned, 1, dragon");
    await expect(page.locator('#t3d-notes li[data-note="noShape"]')).toBeVisible();
    await expect(page.locator("#ai-text3d img")).toHaveCount(0);
    expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    expect(problems).toEqual([]);
  });

  test("self-driving lab: steps through the loop, runs experiments and races", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#ai-lab").scrollIntoViewIfNeeded();
    await expect(page.locator('#lab-loop li[aria-current="step"]')).toHaveAttribute("data-stage", "propose");
    await page.locator("#lab-step").click();
    await expect(page.locator("#lab-status")).toHaveText(/^Proposed experiment: parameter \d\.\d\d$/);
    await expect(page.locator('#lab-loop li[aria-current="step"]')).toHaveAttribute("data-stage", "print");
    await page.locator("#lab-step").click();
    await page.locator("#lab-step").click();
    await expect(page.locator("#lab-status")).toHaveText(/^Measured at /);
    await page.locator("#lab-step").click();
    await expect(page.locator("#lab-count")).toHaveText("1 / 30");
    await page.locator("#lab-run").click();
    await expect(page.locator("#lab-count")).toHaveText("6 / 30");
    await expect(page.locator("#lab-share")).toHaveText(/^\d+%$/);
    await page.locator("#lab-strategy").getByText("Chance").click();
    await expect(page.locator("#lab-count")).toHaveText("0 / 30");
    await page.locator("#lab-reveal").check();
    await expect.poll(() => painted(page, "#lab-chart")).toBeGreaterThan(100);
    await page.locator("#lab-race").click();
    await expect(page.locator("#lab-race-result")).toHaveText(/^After 10 experiments the AI found on average \d+% of the best possible value, chance \d+%\.$/);
  });
});

test.describe("combinations explorer", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("pairs, written trios, composed trios and the three-field limit", async ({ page }) => {
    await page.goto(URL);
    const result = page.locator("#combo-result");
    await expect(result).toHaveAttribute("data-key", "ai+print");
    await expect(result.locator("h3")).toHaveText("AI-assisted 3D printing");
    await page.locator("#combo-robot").check();
    await expect(result).toHaveAttribute("data-key", "ai+print+robot");
    await expect(page.locator("#combo-space")).toBeDisabled();
    await expect(page.locator("#combo-hint")).toHaveText("You have picked three. Untick one to change.");
    await expect(result.getByRole("button", { name: "Show in the prompt library" })).toBeVisible();
    await page.locator("#combo-robot").uncheck();
    await expect(page.locator("#combo-robot")).toBeFocused();
    await page.locator("#combo-ai").uncheck();
    await page.locator("#combo-print").uncheck();
    await expect(result).toContainText("Pick two or three fields");
    await page.locator("#combo-bio").check();
    await page.locator("#combo-space").check();
    await expect(result.locator("h3")).toHaveText("Biology in space");
    await page.locator("#combo-twin").check();
    await expect(result).toHaveAttribute("data-key", "bio+space+twin");
    await expect(result).toContainText("No single scenario is written for this trio");
    await expect(result.locator(".pair")).toHaveCount(3);
    await expect(result.locator(".tag.spec").first()).toHaveText("Speculative");
    // Keyboard: Space toggles a focused checkbox.
    await page.locator("#combo-twin").focus();
    await page.keyboard.press("Space");
    await expect(result).toHaveAttribute("data-key", "bio+space");
  });
});

test.describe("glossary and sources", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("glossary filter and safe source links", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#glossary-filter").fill("g-code");
    await expect(page.locator("#glossary-list dt")).toHaveText(["G-code", "Slicer"]); // Slicer's definition mentions G-code
    await page.locator("#glossary-filter").fill("qqqq");
    await expect(page.locator("#glossary-none")).toBeVisible();
    const links = page.locator("#source-groups a");
    expect(await links.count()).toBeGreaterThan(20);
    for (const a of await links.evaluateAll((els) => els.map((e) => ({ href: e.getAttribute("href"), rel: e.getAttribute("rel") })))) {
      expect(a.href).toMatch(/^https:\/\//);
      expect(a.rel).toBe("noreferrer");
    }
  });
});

test.describe("high-DPI screens", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce", deviceScaleFactor: 2 });

  test("canvases use device pixels and follow their container's size", async ({ page }) => {
    await page.goto(URL);
    for (const id of ["print-iso", "topo-canvas", "ctl-chart", "lab-chart"]) {
      const { cssWidth, pixelWidth } = await page.locator(`#${id}`).evaluate((c) => ({ cssWidth: c.getBoundingClientRect().width, pixelWidth: c.width }));
      expect(Math.abs(pixelWidth - cssWidth * 2), id).toBeLessThanOrEqual(2);
    }
    await page.setViewportSize({ width: 700, height: 800 });
    await expect.poll(() => page.locator("#ctl-chart").evaluate((c) => Math.abs(c.width - c.getBoundingClientRect().width * 2))).toBeLessThanOrEqual(2);
  });
});

test.describe("keyboard only", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("optimiser, lab and language switch work with the keyboard", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("button", { name: "Svenska" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await page.getByRole("button", { name: "English" }).focus();
    await page.keyboard.press("Space");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.locator("#opt-speed").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#opt-speed-out")).toHaveText("60");
    await page.locator("#opt-search").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#opt-apply")).toBeEnabled();
    await page.locator("#opt-apply").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#opt-yours")).toContainText("meet the requirements");
    await page.locator("#lab-run").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#lab-count")).toHaveText("5 / 30");
    await page.locator("#lab-strategy input[value='ai']").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#lab-strategy input[value='random']")).toBeChecked();
    await expect(page.locator('#lab-loop li[data-stage="propose"]')).toHaveText("1. Chance picks the next experiment");
  });
});

test.describe("Swedish browser", () => {
  test.use({ locale: "sv-SE", reducedMotion: "reduce" });

  test("starts in Swedish with Swedish number formats", async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto(URL);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("3D-utskrift möter AI");
    await expect(page.locator("#read-filament")).toHaveText("1,30 m");
    await expect(page.locator("#print-infill-out")).toHaveText("20 %");
    await expect(page.locator("#t3d-shape")).toHaveText("vas");
    expect(problems).toEqual([]);
  });
});
