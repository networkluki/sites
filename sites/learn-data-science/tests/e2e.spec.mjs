// Browser tests: every module, every demo with pointer, touch and keyboard, the numbers shown for
// the presets (compared with the independent fixtures), quizzes, progress, language, links with
// state, invalid input, safety (typed markup stays text), print and reduced motion.
import { readFileSync } from "node:fs";
import { NS, PAGE, expect, open, out, overflow, setSlider, stored, test } from "./helpers.mjs";

const FIX = JSON.parse(readFileSync(new URL("fixtures.json", import.meta.url), "utf8"));
const statsFix = (name) => FIX.stats.find((c) => c.name === name).expect;
const regFix = (name) => FIX.regression.find((c) => c.name === name).expect;
const MODULES = ["intro", "data", "stats", "charts", "probability", "regression", "ml", "classification", "clustering", "practice", "next"];
const DEMOS = { stats: "#demo-stats", charts: "#demo-axis", probability: "#demo-clt", regression: "#demo-regression", ml: "#demo-overfit", classification: "#demo-threshold", clustering: "#demo-kmeans" };
const title = (page) => page.locator("#view-title");
const XSS = '<img src=x onerror="window.__xss = 1">';

test.describe("browsing", () => {
  test("every module opens with its parts, and the two extra views too", async ({ page }) => {
    await open(page);
    await expect(title(page)).toHaveText("What data science is");
    await expect(page.locator(".kicker").nth(1)).toHaveText("Module 1 of 11");
    for (const [i, id] of MODULES.entries()) {
      await page.goto(`${PAGE}#m=${id}`);
      const view = page.locator(`article[data-view="${id}"]`);
      await expect(view).toBeVisible();
      await expect(view.locator(".kicker")).toHaveText(`Module ${i + 1} of 11`);
      await expect(view.locator(".worked h3")).toHaveText("Worked example");
      await expect(view.locator(".mistakes li").first()).toBeVisible();
      expect(await view.locator(".question").count()).toBeGreaterThanOrEqual(2);
      expect(await view.locator(".example pre.code").count()).toBeGreaterThanOrEqual(1);
      await expect(view.locator(".demo")).toHaveCount(DEMOS[id] ? 1 : 0);
      if (DEMOS[id]) await expect(view.locator(`${DEMOS[id]} svg.chart-svg`).first()).toBeVisible();
      await expect(page).toHaveTitle(/ – Learn data science$/);
    }
    await page.goto(`${PAGE}#m=glossary`);
    await expect(title(page)).toHaveText("Glossary");
    await page.goto(`${PAGE}#m=progress`);
    await expect(title(page)).toHaveText("Your progress");
  });

  test("only the opened module is built", async ({ page }) => {
    await open(page);
    await expect(page.locator("article.view")).toHaveCount(1);
    await expect(page.locator("svg.chart-svg")).toHaveCount(0);
    await page.goto(`${PAGE}#m=clustering`);
    await expect(page.locator("article.view")).toHaveCount(1);
    await expect(page.locator(".demo")).toHaveCount(1);
  });

  test("the module list, the pager and the select navigate; focus and the address follow", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await page.locator('#nav-list a[data-view="stats"]').click();
    await expect(title(page)).toHaveText("Descriptive statistics");
    await expect(title(page)).toBeFocused();
    await expect(page).toHaveURL(/#m=stats$/);
    await expect(page.locator('#nav-list a[data-view="stats"]')).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#nav-list a[aria-current]")).toHaveCount(1);
    await page.locator(".pager.next").click();
    await expect(title(page)).toHaveText("Visualisation");
    await page.locator(".pager.prev").click();
    await expect(title(page)).toHaveText("Descriptive statistics");
    await page.goBack();
    await expect(title(page)).toHaveText("Visualisation");

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("#nav-list")).toBeHidden();
    await page.locator("#nav-select").selectOption("clustering");
    await expect(title(page)).toHaveText("Clustering");
    await expect(page.locator("#nav-select")).toHaveValue("clustering");
    // The first module has no previous link and the last view no next link.
    await page.goto(`${PAGE}#m=intro`);
    await expect(page.locator(".pager.prev")).toHaveCount(0);
    await page.goto(`${PAGE}#m=progress`);
    await expect(page.locator(".pager.next")).toHaveCount(0);
  });

  test("a link carries the state of a demo, and the address follows the controls", async ({ page }) => {
    await open(page, { hash: "#m=classification&t=35" });
    await expect(page.locator("#thr-slider")).toHaveValue("35");
    await expect(page.locator("#notice")).toBeHidden();
    await setSlider(page, "#thr-slider", 70);
    await expect(page).toHaveURL(/#m=classification&t=70$/);
    await setSlider(page, "#thr-slider", 50);
    await expect(page).toHaveURL(/#m=classification$/);
    await page.goto(`${PAGE}#m=regression&data=anscombe2`);
    await expect(page.locator("#reg-preset")).toHaveValue("anscombe2");
    await page.goto(`${PAGE}#m=clustering&k=5&ks=3`);
    await expect(page.locator("#km-k")).toHaveValue("5");
    await expect(page.locator("#km-chart .centroid")).toHaveCount(5);
    await page.goto(`${PAGE}#m=ml&deg=7&os=3`);
    await expect(page.locator("#overfit-degree")).toHaveValue("7");
    await page.goto(`${PAGE}#m=probability&n=30&seed=2`);
    await expect(page.locator("#clt-size")).toHaveValue("30");
    await expect(page.locator("#clt-seed")).toContainText("seed 2");
    await page.goto(`${PAGE}#m=charts&axis=truncated`);
    await expect(page.locator("#axis-truncated")).toBeChecked();
    await page.goto(`${PAGE}#m=stats&set=scores`);
    await expect(page.locator("#stats-preset")).toHaveValue("scores");
  });

  test("invalid parts of a link are ignored and reported", async ({ page }) => {
    await open(page, { hash: `#m=classification&t=33&evil=${encodeURIComponent(XSS)}&k=99` });
    await expect(title(page)).toHaveText("Classification and evaluation");
    await expect(page.locator("#thr-slider")).toHaveValue("50");
    await expect(page.locator("#notice")).toBeVisible();
    await expect(page.locator("#notice-text")).toHaveText("Part of the link was not valid and has been ignored: t, evil and k.");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.goto(`${PAGE}#m=nowhere`);
    await expect(title(page)).toHaveText("What data science is");
    await expect(page.locator("#notice-text")).toContainText("ignored: m.");
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    // A plain fragment is an ordinary in-page link.
    await page.goto(`${PAGE}#m=stats`);
    await page.locator(".skip").focus();
    await page.keyboard.press("Enter");
    await expect(title(page)).toHaveText("Descriptive statistics");
  });
});

test.describe("language", () => {
  test("the switch changes every text, is remembered, and keeps the demo state", async ({ page }) => {
    await open(page, { hash: "#m=classification&t=35" });
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(title(page)).toHaveText("Klassificering och utvärdering");
    await expect(page.locator("h1")).toHaveText("Lär dig data science");
    await expect(page.locator('[data-ui-lang="sv"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#thr-slider")).toHaveValue("35");
    await expect(out(page, "accuracy")).toHaveText("0,650");
    await expect(page.locator(".confusion caption")).toHaveText("Förväxlingsmatris med tröskeln på 35");
    await expect(page.locator("#status")).toHaveText("Sidan är nu på svenska.");
    expect(await stored(page, "lang")).toBe("sv");
    await page.reload();
    await expect(title(page)).toHaveText("Klassificering och utvärdering");
    await expect(page.locator(".back")).toContainText("Översikt");
    await page.locator('[data-ui-lang="en"]').click();
    await expect(out(page, "accuracy")).toHaveText("0.650");
  });

  test("custom values in a demo survive a language switch", async ({ page }) => {
    await open(page, { hash: "#m=stats" });
    await page.locator("#stats-values").fill("1 2 3 4.5");
    await expect(out(page, "mean")).toHaveText("2.63");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(out(page, "mean")).toHaveText("2,63");
    await expect(page.locator("#stats-values")).toHaveValue("1 2 3 4,5");
  });

  test.describe("a Swedish browser", () => {
    test.use({ locale: "sv-SE" });
    test("gets Swedish without a stored choice, and an invalid stored choice is ignored", async ({ page }) => {
      await open(page, { lang: null });
      await expect(page.locator("html")).toHaveAttribute("lang", "sv");
      await expect(title(page)).toHaveText("Vad data science är");
      await page.evaluate((key) => window.localStorage.setItem(key, "<b>"), `${NS}.lang`);
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    });
  });
});

test.describe("statistics demo", () => {
  test("shows the reference numbers for every preset", async ({ page }) => {
    await open(page, { hash: "#m=stats" });
    for (const name of ["salaries", "ages", "scores", "commute"]) {
      const e = statsFix(name);
      await page.locator("#stats-preset").selectOption(name);
      await expect(out(page, "n")).toHaveText(String(e.n));
      await expect(out(page, "mean")).toHaveText(e.mean.toFixed(2));
      await expect(out(page, "median")).toHaveText(e.median.toFixed(2));
      await expect(out(page, "range")).toHaveText(e.range.toFixed(2));
      await expect(out(page, "q1")).toHaveText(e.q1.toFixed(2));
      await expect(out(page, "q3")).toHaveText(e.q3.toFixed(2));
      await expect(out(page, "iqr")).toHaveText(e.iqr.toFixed(2));
      await expect(out(page, "var-sample")).toHaveText(e.varianceSample.toFixed(2));
      await expect(out(page, "sd-sample")).toHaveText(e.sdSample.toFixed(2));
      await expect(out(page, "var-pop")).toHaveText(e.variancePopulation.toFixed(2));
      await expect(out(page, "sd-pop")).toHaveText(e.sdPopulation.toFixed(2));
      await expect(page.locator("#stats-dots circle.dot")).toHaveCount(e.n);
      await expect(page.locator("#stats-dots .box-outlier")).toHaveCount(e.outliers.length);
    }
    await expect(out(page, "mode")).toHaveText("15 (3 times)");
    await expect(page).toHaveURL(/#m=stats&set=commute$/);
    await page.locator("#stats-preset").selectOption("salaries");
    await expect(out(page, "mode")).toHaveText("none (every value occurs once)");
    await expect(out(page, "mean")).toHaveText("42.56");
    await expect(out(page, "sd-sample")).toHaveText("29.21");
    await expect(out(page, "sd-pop")).toHaveText("27.54");
  });

  test("an outlier moves the mean but not the median (slider with the keyboard)", async ({ page }) => {
    await open(page, { hash: "#m=stats" });
    await expect(out(page, "mean")).toHaveText("42.56");
    await expect(out(page, "median")).toHaveText("33.00");
    const slider = page.locator("#stats-largest");
    await expect(slider).toHaveValue("120");
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveValue("121");
    await expect(out(page, "mean")).toHaveText("42.67");
    await expect(out(page, "median")).toHaveText("33.00");
    await setSlider(page, "#stats-largest", 200);
    await expect(out(page, "mean")).toHaveText("51.44");
    await expect(out(page, "median")).toHaveText("33.00");
    await expect(page.locator("#stats-values")).toHaveValue("28 30 31 32 33 35 36 38 200");
    // Pulled back among the others it is no outlier, and the mean returns to the median's side.
    await page.keyboard.press("Home");
    await expect(slider).toHaveValue("38");
    await expect(out(page, "mean")).toHaveText("33.44");
    await expect(out(page, "median")).toHaveText("33.00");
    await expect(page.locator("#stats-dots .box-outlier")).toHaveCount(0);
    await expect(page.locator("#stats-summary")).toContainText("The box plot marks no value as an outlier.");
  });

  test("typed numbers update everything; invalid input says why and changes nothing", async ({ page }) => {
    await open(page, { hash: "#m=stats" });
    const input = page.locator("#stats-values");
    await input.fill("2 4 4 5 10");
    await expect(out(page, "mean")).toHaveText("5.00");
    await expect(out(page, "median")).toHaveText("4.00");
    await expect(out(page, "mode")).toHaveText("4 (2 times)");
    await expect(out(page, "var-pop")).toHaveText("7.20");
    await expect(out(page, "var-sample")).toHaveText("9.00");
    await expect(out(page, "sd-sample")).toHaveText("3.00");
    await expect(out(page, "iqr")).toHaveText("1.00");
    await expect(page.locator("#stats-error")).toBeHidden();

    await input.fill(`2 4 ${XSS}`);
    await expect(page.locator("#stats-error")).toBeVisible();
    await expect(page.locator("#stats-error")).toContainText("“<img” is not a number");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(out(page, "mean")).toHaveText("5.00");
    await expect(page.locator("#demo-stats img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();

    await input.fill("");
    await expect(page.locator("#stats-error")).toHaveText("Type at least one number.");
    await input.fill("5 99999999");
    await expect(page.locator("#stats-error")).toContainText("outside the allowed range");
    await input.fill("NaN Infinity 1e9");
    await expect(page.locator("#stats-error")).toContainText("“NaN” is not a number");
    await expect(out(page, "mean")).toHaveText("5.00");
    await input.fill(Array.from({ length: 201 }, (_, i) => i).join(" "));
    await expect(page.locator("#stats-error")).toHaveText("There are more than 200 values; remove some.");

    await input.fill("7");
    await expect(page.locator("#stats-error")).toBeHidden();
    await expect(out(page, "sd-sample")).toHaveText("needs at least two values");
    await expect(out(page, "sd-pop")).toHaveText("0.00");
    await expect(page.locator("#stats-largest")).toBeDisabled();
    await input.fill("3 3 3");
    await expect(out(page, "sd-sample")).toHaveText("0.00");
    await expect(out(page, "mode")).toHaveText("3 (3 times)");
    for (const cell of await page.locator("#demo-stats dd").allTextContents()) expect(cell).not.toMatch(/NaN|Infinity|undefined/);

    await page.getByRole("button", { name: "Reset" }).click();
    await expect(input).toHaveValue("28 30 31 32 33 35 36 38 120");
    await expect(out(page, "mean")).toHaveText("42.56");
    await expect(page.locator("#status")).toHaveText("The demo has been reset.");
  });

  test("charts have names, a text summary and the data as a table", async ({ page }) => {
    await open(page, { hash: "#m=stats" });
    await expect(page.locator("#stats-dots svg")).toHaveAttribute("aria-label", "Dot plot of the values with a box plot below it");
    await expect(page.locator("#stats-hist svg")).toHaveAttribute("aria-label", "Histogram of the values");
    await expect(page.locator("#stats-summary")).toHaveText("9 values from 28.00 to 120.00. The mean is 42.56 and the median 33.00: the mean is 9.56 above the median. The box plot marks 1 value as an outlier.");
    const details = page.locator("#demo-stats details.as-table");
    await expect(details.locator("table").first()).toBeHidden();
    await details.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(details.locator("table").first().locator("tbody tr")).toHaveCount(9);
    await expect(details.locator("table").first().locator("tbody tr").last()).toHaveText("9120");
    const counts = await details.locator("table").nth(1).locator("tbody td").allTextContents();
    expect(counts.map(Number).reduce((a, b) => a + b, 0)).toBe(9);
    // The table stays open when the data changes.
    await page.locator("#stats-values").fill("1 2 3");
    await expect(details.locator("table").first().locator("tbody tr")).toHaveCount(3);
  });
});

test.describe("axis demo", () => {
  test("the truncated axis changes the picture, not the numbers", async ({ page }) => {
    await open(page, { hash: "#m=charts" });
    const height = (id) => page.locator(`#axis-chart rect[data-bar="${id}"]`).evaluate((el) => Number(el.getAttribute("height")));
    expect((await height("D")) / (await height("A"))).toBeCloseTo(87 / 82, 1);
    await expect(page.locator("#axis-summary")).toHaveText("With the axis starting at 0, bar D is drawn 1.06 times as long as bar A, which is the true ratio: 6 % higher.");
    await page.locator("#axis-honest").focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#axis-truncated")).toBeChecked();
    expect((await height("D")) / (await height("A"))).toBeCloseTo(3.5, 1);
    await expect(page.locator("#axis-summary")).toHaveText("With the axis starting at 80, bar D is drawn 3.5 times as long as bar A, although its value is only 6 % higher.");
    await expect(page.locator("#axis-chart .warn-label")).toHaveText("Axis starts at 80");
    await expect(page).toHaveURL(/#m=charts&axis=truncated$/);
    await page.locator('label[for="axis-honest"]').click();
    await expect(page.locator("#axis-chart .warn-label")).toHaveCount(0);
    await page.locator("#demo-axis summary").click();
    await expect(page.locator("#demo-axis details tbody tr")).toHaveText(["Product A82", "Product B84", "Product C85", "Product D87"]);
  });
});

test.describe("central limit theorem demo", () => {
  test("is seeded: the reference numbers, a new sample, and the same again after a reload", async ({ page }) => {
    await open(page, { hash: "#m=probability" });
    const ref = FIX.rng.clt.find((c) => c.seed === 1 && c.size === 5);
    await expect(out(page, "clt-mean")).toHaveText(ref.mean.toFixed(3));
    await expect(out(page, "clt-sd")).toHaveText(ref.sdSample.toFixed(3));
    await expect(out(page, "clt-theory")).toHaveText((1 / Math.sqrt(5)).toFixed(3));
    await page.getByRole("button", { name: "New sample" }).click();
    await expect(page.locator("#clt-seed")).toContainText("seed 2");
    await expect(out(page, "clt-mean")).not.toHaveText(ref.mean.toFixed(3));
    await expect(page).toHaveURL(/#m=probability&seed=2$/);
    await setSlider(page, "#clt-size", 30);
    const ref30 = FIX.rng.clt.find((c) => c.seed === 2 && c.size === 30);
    await expect(out(page, "clt-mean")).toHaveText(ref30.mean.toFixed(3));
    await expect(out(page, "clt-sd")).toHaveText(ref30.sdSample.toFixed(3));
    await page.reload();
    await expect(out(page, "clt-sd")).toHaveText(ref30.sdSample.toFixed(3));
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.locator("#clt-size")).toHaveValue("5");
    await expect(out(page, "clt-mean")).toHaveText(ref.mean.toFixed(3));
  });

  test("larger samples give a narrower distribution, close to the theory (keyboard)", async ({ page }) => {
    await open(page, { hash: "#m=probability&n=1" });
    const sd = async () => Number(await out(page, "clt-sd").textContent());
    const wide = await sd();
    expect(wide).toBeGreaterThan(0.85);
    await expect(page.locator("#clt-chart .curve")).toHaveCount(0);
    await expect(page.locator("#clt-summary")).toContainText("above 4 and not shown");
    await page.locator("#clt-size").focus();
    await page.keyboard.press("End");
    await expect(page.locator("#clt-size")).toHaveValue("50");
    const narrow = await sd();
    expect(narrow).toBeLessThan(0.17);
    expect(Math.abs(narrow - 1 / Math.sqrt(50))).toBeLessThan(0.02);
    await expect(page.locator("#clt-chart .curve")).toHaveCount(1);
    const total = await page.locator("#demo-clt details tbody td").evaluateAll((cells) => cells.reduce((t, c) => t + Number(c.textContent), 0));
    expect(total).toBe(400);
  });
});

/** Returns a function from data coordinates to page coordinates, from two points of the study preset. */
async function mapper(page) {
  const centre = async (i) => {
    const box = await page.locator("#reg-chart .pt").nth(i).locator(".dot").boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const [x0, y0] = await centre(0); // (1, 2.5)
  const [x1, y1] = await centre(11); // (16, 12.5)
  return (x, y) => [x0 + ((x - 1) / 15) * (x1 - x0), y0 + ((y - 2.5) / 10) * (y1 - y0)];
}

test.describe("regression demo", () => {
  test("shows the reference numbers for every preset; Anscombe's four share r and the line", async ({ page }) => {
    await open(page, { hash: "#m=regression" });
    for (const name of ["study", "none", "anscombe1", "anscombe2", "anscombe3", "anscombe4"]) {
      const e = regFix(name);
      await page.locator("#reg-preset").selectOption(name);
      await expect(out(page, "reg-n")).toHaveText(String(e.n));
      await expect(out(page, "reg-r")).toHaveText(e.r.toFixed(3));
      await expect(out(page, "reg-r2")).toHaveText(e.r2.toFixed(3));
      await expect(out(page, "reg-line")).toHaveText(`y = ${e.intercept.toFixed(2)} + ${e.slope.toFixed(3)} · x`);
      await expect(page.locator("#reg-chart .pt")).toHaveCount(e.n);
      if (name.startsWith("anscombe")) {
        expect(Math.abs(Number(await out(page, "reg-r").textContent()) - 0.816)).toBeLessThanOrEqual(0.0011);
        await expect(out(page, "reg-line")).toHaveText("y = 3.00 + 0.500 · x");
        await expect(out(page, "reg-r2")).toHaveText(/^0\.66[67]$/);
        await expect(out(page, "reg-n")).toHaveText("11");
      }
    }
    await expect(page).toHaveURL(/#m=regression&data=anscombe4$/);
    await page.locator("#demo-regression summary").click();
    await expect(page.locator("#demo-regression details tbody tr")).toHaveCount(11);
    await expect(page.locator("#demo-regression details tbody tr").nth(7)).toHaveText("819.0012.5012.500.00");
  });

  test("mouse: a click adds a point and a drag moves one", async ({ page }) => {
    await open(page, { hash: "#m=regression" });
    await page.locator("#reg-chart").scrollIntoViewIfNeeded();
    const at = await mapper(page);
    await expect(out(page, "reg-r")).toHaveText("0.992");
    await page.mouse.click(...at(18, 2));
    await expect(page.locator("#reg-chart .pt")).toHaveCount(13);
    await expect(page.locator("#reg-chart .pt").last()).toHaveAttribute("aria-label", "Point 13 of 13: x 18.00, y 2.00");
    await expect(page.locator("#status")).toHaveText("Point added at x 18.00, y 2.00. 13 points.");
    const r = Number(await out(page, "reg-r").textContent());
    expect(r).toBeLessThan(0.8);

    await page.mouse.move(...at(18, 2));
    await page.mouse.down();
    await page.mouse.move(...at(18, 8), { steps: 4 });
    await page.mouse.move(...at(18, 13), { steps: 4 });
    await page.mouse.up();
    await expect(page.locator("#reg-chart .pt").last()).toHaveAttribute("aria-label", "Point 13 of 13: x 18.00, y 13.00");
    await expect(page.locator("#reg-chart .pt")).toHaveCount(13);
    expect(Number(await out(page, "reg-r").textContent())).toBeGreaterThan(0.97);
    await expect(page.locator("#status")).toHaveText("Point moved to x 18.00, y 13.00.");
    // A drag that leaves the chart keeps the point inside it.
    await page.mouse.move(...at(18, 13));
    await page.mouse.down();
    await page.mouse.move(...at(30, 30), { steps: 3 });
    await page.mouse.up();
    await expect(page.locator("#reg-chart .pt").last()).toHaveAttribute("aria-label", "Point 13 of 13: x 20.00, y 14.00");
  });

  test("keyboard: arrows move a point, Delete removes it, and the form adds one", async ({ page }) => {
    await open(page, { hash: "#m=regression" });
    const first = page.locator("#reg-chart .pt").first();
    await first.focus();
    await expect(first).toHaveAttribute("aria-label", "Point 1 of 12: x 1.00, y 2.50");
    await expect(first).toHaveAttribute("role", "button");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowRight");
    await expect(first).toHaveAttribute("aria-label", "Point 1 of 12: x 1.50, y 3.00");
    await expect(first).toBeFocused();
    await page.keyboard.press("Shift+ArrowDown");
    await expect(first).toHaveAttribute("aria-label", "Point 1 of 12: x 1.50, y 2.90");
    for (let i = 0; i < 6; i += 1) await page.keyboard.press("ArrowLeft");
    await expect(first).toHaveAttribute("aria-label", "Point 1 of 12: x 0.00, y 2.90");
    await expect(out(page, "reg-r")).not.toHaveText("0.992");
    await page.keyboard.press("Enter");
    await expect(page.locator("#status")).toHaveText("Point 1 of 12: x 0.00, y 2.90");
    await page.keyboard.press("Delete");
    await expect(page.locator("#reg-chart .pt")).toHaveCount(11);
    await expect(page.locator("#reg-chart .pt").first()).toBeFocused();
    await expect(page.locator("#status")).toHaveText("Point removed. 11 points left.");

    await page.locator("#reg-x").fill("19,5");
    await page.locator("#reg-y").fill("1");
    await page.keyboard.press("Enter");
    await expect(page.locator("#reg-chart .pt")).toHaveCount(12);
    await expect(page.locator("#reg-chart .pt").last()).toHaveAttribute("aria-label", "Point 12 of 12: x 19.50, y 1.00");
    await expect(page.locator("#reg-x")).toHaveValue("");
    await page.getByRole("button", { name: "Remove the last point" }).click();
    await expect(page.locator("#reg-chart .pt")).toHaveCount(11);
  });

  test("invalid coordinates and too few points give messages, never NaN", async ({ page }) => {
    await open(page, { hash: "#m=regression" });
    await page.locator("#reg-x").fill(XSS);
    await page.locator("#reg-y").fill("3");
    await page.getByRole("button", { name: "Add point" }).click();
    await expect(page.locator("#reg-add-error")).toHaveText("“<img src=x o” is not a valid x value. Type a number from 0 to 20."); // the field takes 12 characters
    await expect(page.locator("#reg-x")).toBeFocused();
    await expect(page.locator("#reg-x")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#reg-chart .pt")).toHaveCount(12);
    await expect(page.locator("#demo-regression img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    await page.locator("#reg-x").fill("5");
    await page.locator("#reg-y").fill("99");
    await page.getByRole("button", { name: "Add point" }).click();
    await expect(page.locator("#reg-add-error")).toContainText("is not a valid y value. Type a number from 0 to 14.");

    for (let i = 0; i < 11; i += 1) await page.getByRole("button", { name: "Remove the last point" }).click();
    await expect(page.locator("#reg-chart .pt")).toHaveCount(1);
    await expect(page.locator("#reg-error")).toHaveText("At least two points are needed to fit a line.");
    await expect(out(page, "reg-r")).toHaveText("–");
    await expect(page.locator("#reg-chart .fit-line")).toHaveCount(0);
    await page.locator("#reg-x").fill("1");
    await page.locator("#reg-y").fill("9");
    await page.getByRole("button", { name: "Add point" }).click();
    await expect(page.locator("#reg-error")).toHaveText("All points have the same x, so no line can be fitted and r is not defined.");
    await page.locator("#reg-chart .pt").last().focus();
    for (let i = 0; i < 4; i += 1) await page.keyboard.press("ArrowRight");
    await expect(page.locator("#reg-error")).toBeHidden();
    await expect(out(page, "reg-r")).toHaveText("1.000");
    for (let i = 0; i < 13; i += 1) await page.keyboard.press("ArrowDown");
    await expect(page.locator("#reg-summary")).toHaveText("All points have the same y (2.50): the line is flat and fits exactly, but r and R² are not defined.");
    await expect(out(page, "reg-r")).toHaveText("–");
    for (const cell of await page.locator("#demo-regression dd").allTextContents()) expect(cell).not.toMatch(/NaN|Infinity|undefined/);
    await page.getByRole("button", { name: "Remove the last point" }).click();
    await page.getByRole("button", { name: "Remove the last point" }).click();
    await expect(page.locator("#reg-chart .pt")).toHaveCount(0);
    await expect(out(page, "reg-n")).toHaveText("0");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(out(page, "reg-r")).toHaveText("0.992");
  });

  test("the chart holds at most 60 points, and residuals can be hidden", async ({ page }) => {
    await open(page, { hash: "#m=regression" });
    await expect(page.locator("#reg-chart .residual")).toHaveCount(12);
    await page.locator('label[for="reg-residuals"]').click();
    await expect(page.locator("#reg-chart .residual")).toHaveCount(0);
    for (let i = 0; i < 49; i += 1) {
      await page.locator("#reg-x").fill(String((i % 20) + 0.5));
      await page.locator("#reg-y").fill(String(i % 14));
      await page.locator("#reg-y").press("Enter");
    }
    await expect(page.locator("#reg-chart .pt")).toHaveCount(60);
    await expect(page.locator("#status")).toHaveText("The chart holds at most 60 points.");
  });

  test.describe("touch", () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    test("a tap adds a point and a finger drags one without scrolling the page", async ({ page }) => {
      await open(page, { hash: "#m=regression" });
      await page.locator("#reg-chart").scrollIntoViewIfNeeded();
      const at = await mapper(page);
      await page.touchscreen.tap(...at(18, 3));
      await expect(page.locator("#reg-chart .pt")).toHaveCount(13);
      await expect(page.locator("#reg-chart .pt").last()).toHaveAttribute("aria-label", /^Point 13 of 13: x 1[78]\.\d0, y [23]\.\d0$/);
      const hit = await page.locator("#reg-chart .pt").first().boundingBox();
      expect(Math.min(hit.width, hit.height)).toBeGreaterThanOrEqual(44);

      const client = await page.context().newCDPSession(page);
      const scrollBefore = await page.evaluate(() => window.scrollY);
      const [sx, sy] = at(16, 12.5).map(Math.round);
      const [ex, ey] = at(16, 4).map(Math.round);
      const touch = (type, x, y) => client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
      await touch("touchStart", sx, sy);
      for (let i = 1; i <= 5; i += 1) await touch("touchMove", sx + ((ex - sx) * i) / 5, sy + ((ey - sy) * i) / 5);
      await touch("touchEnd");
      await expect(page.locator("#reg-chart .pt").nth(11)).toHaveAttribute("aria-label", /^Point 12 of 13: x 1[56]\.\d0, y [34]\.\d0$/);
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
      expect(await overflow(page)).toBe(0);
    });
  });
});

test.describe("overfitting demo", () => {
  test("the training error falls with the degree, and the test error rises again", async ({ page }) => {
    await open(page, { hash: "#m=ml" });
    const ref = FIX.overfit[0].degrees;
    await expect(out(page, "of-train")).toHaveText(ref[1].trainMse.toFixed(3));
    await expect(out(page, "of-test")).toHaveText(ref[1].testMse.toFixed(3));
    const best = ref.reduce((a, b) => (b.testMse < a.testMse ? b : a));
    await expect(out(page, "of-best")).toHaveText(String(best.degree));
    const seen = [];
    await page.locator("#overfit-degree").focus();
    await page.keyboard.press("Home");
    for (let degree = 0; degree <= 9; degree += 1) {
      await expect(page.locator("#overfit-degree")).toHaveValue(String(degree));
      await expect(out(page, "of-train")).toHaveText(ref[degree].trainMse.toFixed(3));
      await expect(out(page, "of-test")).toHaveText(ref[degree].testMse.toFixed(3));
      await expect(page.locator("#overfit-table tr.current")).toHaveAttribute("data-degree", String(degree));
      seen.push({ train: Number(await out(page, "of-train").textContent()), test: Number(await out(page, "of-test").textContent()) });
      await page.keyboard.press("ArrowRight");
    }
    for (let i = 1; i < seen.length; i += 1) expect(seen[i].train).toBeLessThanOrEqual(seen[i - 1].train);
    const lowest = Math.min(...seen.map((s) => s.test));
    expect(seen[9].test).toBeGreaterThan(lowest * 10);
    expect(seen[9].train).toBeLessThan(seen[best.degree].train);
    await expect(page.locator("#overfit-summary")).toContainText(`The lowest test error is at degree ${best.degree}: this model follows the training points too closely.`);
    await expect(page).toHaveURL(/#m=ml&deg=9$/);
    await setSlider(page, "#overfit-degree", best.degree);
    await expect(page.locator("#overfit-summary")).toContainText("This degree has the lowest test error.");
    await setSlider(page, "#overfit-degree", 0);
    await expect(page.locator("#overfit-summary")).toContainText("this model is too simple");
    await expect(page.locator("#overfit-table tbody tr")).toHaveCount(10);
    await expect(page.locator(`#overfit-table tr[data-degree="${best.degree}"] td`).last()).toHaveText("lowest test error");
  });

  test("new data is seeded, and reset restores the first data set", async ({ page }) => {
    await open(page, { hash: "#m=ml&deg=3" });
    const first = await out(page, "of-test").textContent();
    await expect(page.locator("#overfit-chart circle.series-a")).toHaveCount(12);
    await expect(page.locator("#overfit-chart rect.series-b")).toHaveCount(12);
    await page.getByRole("button", { name: "New data" }).click();
    await expect(page).toHaveURL(/#m=ml&deg=3&os=13$/);
    await expect(out(page, "of-test")).not.toHaveText(first);
    await expect(page.locator("#status")).toHaveText("New points drawn with seed 13.");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.locator("#overfit-degree")).toHaveValue("1");
    await expect(out(page, "of-test")).toHaveText(FIX.overfit[0].degrees[1].testMse.toFixed(3));
    await page.locator("#demo-overfit summary").click();
    await expect(page.locator("#demo-overfit details tbody tr")).toHaveCount(24);
    for (const cell of await page.locator("#demo-overfit td, #demo-overfit dd").allTextContents()) expect(cell).not.toMatch(/NaN|Infinity|undefined/);
  });
});

test.describe("threshold demo", () => {
  const ref = (t) => FIX.metrics.cases.find((c) => c.threshold === t);
  const show = (v) => (v === null ? "not defined (0 / 0)" : v.toFixed(3));

  test("the confusion matrix and the measures follow the threshold", async ({ page }) => {
    await open(page, { hash: "#m=classification" });
    await expect(out(page, "tp")).toHaveText("6");
    await expect(out(page, "fp")).toHaveText("3");
    await expect(out(page, "fn")).toHaveText("2");
    await expect(out(page, "tn")).toHaveText("29");
    await expect(out(page, "accuracy")).toHaveText("0.875");
    await expect(out(page, "precision")).toHaveText("0.667");
    await expect(out(page, "recall")).toHaveText("0.750");
    await expect(out(page, "f1")).toHaveText("0.706");
    await expect(page.locator("#thr-chart .wrong")).toHaveCount(5);
    for (const t of [0, 20, 35, 60, 75, 90, 100]) {
      const e = ref(t);
      await setSlider(page, "#thr-slider", t);
      for (const key of ["tp", "fp", "fn", "tn"]) await expect(out(page, key)).toHaveText(String(e[key]));
      for (const key of ["accuracy", "precision", "recall", "f1"]) await expect(out(page, key)).toHaveText(show(e[key]));
      await expect(page.locator("#thr-chart .wrong")).toHaveCount(e.fp + e.fn);
      await expect(page.locator(".confusion caption")).toHaveText(`Confusion matrix with the threshold at ${t}`);
    }
    // Nothing is called spam: accuracy still looks good, and precision is not a number at all.
    await expect(out(page, "accuracy")).toHaveText("0.800");
    await expect(out(page, "recall")).toHaveText("0.000");
    await expect(out(page, "precision")).toHaveText("not defined (0 / 0)");
    await expect(page.locator("#thr-summary")).toContainText("precision is not defined, because nothing is called spam");
  });

  test("the slider works with the keyboard in steps of five, and reset returns to 50", async ({ page }) => {
    await open(page, { hash: "#m=classification" });
    const slider = page.locator("#thr-slider");
    await slider.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(slider).toHaveValue("45");
    await expect(slider).toHaveAttribute("aria-valuetext", "45");
    await expect(out(page, "recall")).toHaveText(ref(45).recall.toFixed(3));
    await expect(out(page, "precision")).toHaveText(ref(45).precision.toFixed(3));
    await page.keyboard.press("Home");
    await expect(out(page, "recall")).toHaveText("1.000");
    await expect(out(page, "accuracy")).toHaveText("0.200");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(slider).toHaveValue("50");
    await expect(out(page, "f1")).toHaveText("0.706");
    await page.locator("#demo-threshold summary").click();
    await expect(page.locator("#demo-threshold details tbody tr")).toHaveCount(40);
    await expect(page.locator("#thr-chart polygon.series-b")).toHaveCount(8);
    await expect(page.locator("#thr-chart circle.series-a")).toHaveCount(32);
  });
});

test.describe("k-means demo", () => {
  const ref = (k, seed) => FIX.kmeans.cases.find((c) => c.k === k && c.seed === seed);

  test("steps alternate between assigning and moving until it converges on the reference result", async ({ page }) => {
    await open(page, { hash: "#m=clustering" });
    const step = page.locator("#km-step");
    await expect(step).toHaveText("Step: assign the points");
    await expect(page.locator("#km-chart .unassigned")).toHaveCount(60);
    await expect(page.locator("#km-chart .centroid")).toHaveCount(3);
    await expect(out(page, "km-inertia")).toHaveText("–");
    await expect(page.locator("#km-status")).toContainText("No point belongs to a cluster yet.");
    // Nothing happens by itself: there is no autoplay.
    await page.waitForTimeout(300);
    await expect(page.locator("#km-chart .unassigned")).toHaveCount(60);

    await step.click();
    await expect(page.locator("#km-chart .unassigned")).toHaveCount(0);
    await expect(step).toHaveText("Step: move the centroids");
    await expect(out(page, "km-iterations")).toHaveText("0");
    const first = Number(await out(page, "km-inertia").textContent());
    await step.focus();
    await page.keyboard.press("Enter");
    await expect(step).toHaveText("Step: assign the points");
    await expect(out(page, "km-iterations")).toHaveText("1");
    await expect(page.locator("#km-status")).toHaveText("The centroids have moved (iteration 1). Next: assign the points again.");
    expect(Number(await out(page, "km-inertia").textContent())).toBeLessThan(first);

    let last = Infinity;
    for (let i = 0; i < 100 && !(await step.isDisabled()); i += 1) {
      await page.keyboard.press("Space");
      const now = Number(await out(page, "km-inertia").textContent());
      expect(now).toBeLessThanOrEqual(last);
      last = now;
    }
    await expect(step).toBeDisabled();
    await expect(page.locator("#km-run")).toBeDisabled();
    await expect(out(page, "km-state")).toHaveText("converged");
    await expect(page.locator("#km-status")).toContainText("Converged: no point changed cluster.");
    const e = ref(3, 1);
    await expect(out(page, "km-inertia")).toHaveText(e.inertia.toFixed(2));
    const rows = page.locator("#km-table tbody tr");
    for (let i = 0; i < 3; i += 1) {
      await expect(rows.nth(i).locator("td").nth(1)).toHaveText(e.centroids[i][0].toFixed(2));
      await expect(rows.nth(i).locator("td").nth(2)).toHaveText(e.centroids[i][1].toFixed(2));
      await expect(rows.nth(i).locator("td").nth(3)).toHaveText(String(e.labels.filter((l) => l === i).length));
    }
  });

  test("run to the end, another k and new starting positions", async ({ page }) => {
    await open(page, { hash: "#m=clustering" });
    await page.locator("#km-run").click();
    await expect(out(page, "km-state")).toHaveText("converged");
    await expect(out(page, "km-inertia")).toHaveText(ref(3, 1).inertia.toFixed(2));
    const iterations = Number(await out(page, "km-iterations").textContent());
    expect(iterations).toBeGreaterThan(1);
    expect(iterations).toBeLessThan(50);
    await expect(page.locator("#km-summary")).toContainText("The algorithm has converged.");

    await page.locator("#km-k").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#km-k")).toHaveValue("4");
    await expect(page.locator("#km-chart .centroid")).toHaveCount(4);
    await expect(page.locator("#km-chart .unassigned")).toHaveCount(60);
    await expect(page.locator("#km-step")).toBeEnabled();
    await expect(page).toHaveURL(/#m=clustering&k=4$/);
    await page.locator("#km-step").click();
    await page.locator("#km-run").click();
    await expect(out(page, "km-inertia")).toHaveText(ref(4, 1).inertia.toFixed(2));

    await page.getByRole("button", { name: "New starting positions" }).click();
    await expect(page).toHaveURL(/#m=clustering&k=4&ks=2$/);
    await expect(out(page, "km-iterations")).toHaveText("0");
    await page.locator("#km-run").click();
    // Another start, another answer: the result depends on where the centroids begin.
    await expect(out(page, "km-inertia")).toHaveText(ref(4, 2).inertia.toFixed(2));
    expect(ref(4, 2).inertia.toFixed(2)).not.toBe(ref(4, 1).inertia.toFixed(2));
    // Clusters differ by shape, not only by colour.
    const shapes = await page.locator("#km-chart .centroid").evaluateAll((els) => els.map((el) => `${el.tagName}:${(el.getAttribute("points") ?? "").split(" ").length}`));
    expect(new Set(shapes).size).toBe(4);
    await page.locator("#demo-kmeans summary").click();
    await expect(page.locator("#demo-kmeans details tbody tr")).toHaveCount(60);

    await setSlider(page, "#km-k", 1);
    await page.locator("#km-run").click();
    await expect(out(page, "km-inertia")).toHaveText(ref(1, 2).inertia.toFixed(2));
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.locator("#km-k")).toHaveValue("3");
    await expect(page).toHaveURL(/#m=clustering$/);
  });
});

test.describe("quiz and progress", () => {
  test("right and wrong answers get feedback with an explanation; no answer gets a hint", async ({ page }) => {
    await open(page, { hash: "#m=stats" });
    const q = page.locator('.question[data-question="stats.0"]');
    const feedback = q.locator(".feedback");
    await expect(feedback).toHaveAttribute("role", "status");
    await q.getByRole("button", { name: "Check answer" }).click();
    await expect(feedback).toHaveText("Choose an answer first.");
    expect(await stored(page, "progress")).toBeNull();
    await q.getByLabel("The mean").check();
    await q.getByRole("button", { name: "Check answer" }).click();
    await expect(feedback).toHaveClass(/wrong/);
    await expect(feedback).toHaveText("✗ Not quite. The right answer is “The median”. The one very high value pulls the mean far up. The median stays with the nine.");
    await q.getByLabel("The median").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Enter");
    await expect(feedback).toHaveClass(/right/);
    await expect(feedback).toHaveText("✓ Correct. The one very high value pulls the mean far up. The median stays with the nine.");
    expect(JSON.parse(await stored(page, "progress")).quiz).toEqual({ "stats.0": 1 });
    // The other questions are untouched.
    await expect(page.locator('.question[data-question="stats.1"] .feedback')).toBeEmpty();
  });

  test("progress persists across reloads, shows in the list and the progress view, and can be cleared", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, { hash: "#m=stats" });
    const q = page.locator('.question[data-question="stats.1"]');
    await q.getByLabel("n = 20").check();
    await q.getByRole("button", { name: "Check answer" }).click();
    const q2 = page.locator('.question[data-question="stats.2"]');
    await q2.getByLabel("The middle half of the values").check();
    await q2.getByRole("button", { name: "Check answer" }).click();
    await page.getByLabel("I have finished this module").check();
    await expect(page.locator('#nav-list a[data-view="stats"] .done-mark')).toHaveText(" ✓");
    await expect(page.locator("#status")).toHaveText("“Descriptive statistics” is marked as done.");
    await page.goto(`${PAGE}#m=next`);
    await page.getByLabel(/^SQL /).check();
    await page.getByLabel(/^Python /).check();
    await expect(page.locator("#roadmap-count")).toHaveText("2 of 8 ticked.");

    await page.reload();
    await expect(page.getByLabel(/^SQL /)).toBeChecked();
    await expect(page.getByLabel(/^Mathematics /)).not.toBeChecked();
    await page.goto(`${PAGE}#m=stats`);
    await expect(page.getByLabel("I have finished this module")).toBeChecked();
    await expect(q.getByLabel("n = 20")).toBeChecked();
    await expect(q.locator(".feedback")).toHaveClass(/wrong/);
    await expect(q2.locator(".feedback")).toHaveClass(/right/);

    await page.goto(`${PAGE}#m=progress`);
    await expect(out(page, "modules")).toHaveText("1 of 11");
    await expect(out(page, "correct")).toHaveText("1 of 35");
    await expect(out(page, "answered")).toHaveText("2 of 35");
    await expect(out(page, "roadmap")).toHaveText("2 of 8");
    await expect(page.locator('tr[data-module="stats"] td')).toHaveText(["done", "1 of 3 correct"]);
    await expect(page.locator('tr[data-module="intro"] td')).toHaveText(["not done", "not started (3 questions)"]);

    // Clearing asks inside the page (a dialog would fail this test) and can be cancelled.
    const clear = page.getByRole("button", { name: "Clear my progress" });
    await expect(page.locator("#clear-confirm")).toBeHidden();
    await clear.click();
    await expect(page.locator("#clear-confirm")).toBeVisible();
    await expect(clear).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("button", { name: "No, keep it" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#clear-confirm")).toBeHidden();
    await expect(clear).toBeFocused();
    await expect(out(page, "modules")).toHaveText("1 of 11");
    await clear.click();
    await page.getByRole("button", { name: "Yes, clear it" }).click();
    await expect(out(page, "modules")).toHaveText("0 of 11");
    await expect(out(page, "answered")).toHaveText("0 of 35");
    await expect(out(page, "roadmap")).toHaveText("0 of 8");
    await expect(page.locator("#status")).toHaveText("Your progress has been cleared.");
    await expect(page.locator("#nav-list .done-mark")).toHaveCount(0);
    expect(await stored(page, "progress")).toBeNull();
    expect(await stored(page, "lang")).toBe("en");
    await page.reload();
    await expect(out(page, "modules")).toHaveText("0 of 11");
  });

  test("corrupt stored progress is backed up once, reported, and replaced", async ({ page }) => {
    await open(page, { local: { [`${NS}.progress`]: '{"v":1,"done":"<img src=x onerror=alert(1)>"' } });
    await expect(page.locator("#notice-text")).toHaveText("Your stored progress could not be read. A copy of it has been kept in this browser, and you start from an empty list.");
    expect(await stored(page, "progress.backup")).toBe('{"v":1,"done":"<img src=x onerror=alert(1)>"');
    expect(JSON.parse(await stored(page, "progress"))).toEqual({ v: 1, done: [], quiz: {}, roadmap: [] });
    await expect(title(page)).toHaveText("What data science is");
    // A second corrupt value does not overwrite the first backup, and a clean load gives no notice.
    await page.reload();
    await expect(page.locator("#notice")).toBeHidden();
    await page.evaluate((key) => window.localStorage.setItem(key, "second"), `${NS}.progress`);
    await page.reload();
    await expect(page.locator("#notice")).toBeVisible();
    expect(await stored(page, "progress.backup")).toBe('{"v":1,"done":"<img src=x onerror=alert(1)>"');
    // Unknown ids from another version are dropped quietly.
    await page.evaluate((key) => window.localStorage.setItem(key, '{"v":1,"done":["stats","gone"],"quiz":{"stats.0":1,"gone.0":0},"roadmap":["sql"]}'), `${NS}.progress`);
    await page.goto(`${PAGE}#m=progress`);
    await page.reload();
    await expect(page.locator("#notice")).toBeHidden();
    await expect(out(page, "modules")).toHaveText("1 of 11");
    await expect(out(page, "correct")).toHaveText("1 of 35");
  });

  test("with storage blocked the page still works and says that nothing is kept", async ({ page }) => {
    await page.addInitScript(() => {
      const deny = () => {
        throw new DOMException("The operation is insecure.", "SecurityError");
      };
      Storage.prototype.getItem = deny;
      Storage.prototype.setItem = deny;
      Storage.prototype.removeItem = deny;
    });
    await page.goto(`${PAGE}#m=stats`);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice-text")).toContainText("does not allow the page to store anything");
    await page.getByLabel("I have finished this module").check();
    const q = page.locator('.question[data-question="stats.0"]');
    await q.getByLabel("The median").check();
    await q.getByRole("button", { name: "Check answer" }).click();
    await expect(q.locator(".feedback")).toHaveClass(/right/);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(title(page)).toHaveText("Beskrivande statistik");
    await page.locator('[data-ui-lang="en"]').click();
    // Kept in memory while the page is open.
    await page.locator("#nav-select, #nav-list a[data-view=progress]").first().evaluate(() => (window.location.hash = "#m=progress"));
    await expect(out(page, "modules")).toHaveText("1 of 11");
    await expect(out(page, "correct")).toHaveText("1 of 35");
    await page.getByRole("button", { name: "Clear my progress" }).click();
    await page.getByRole("button", { name: "Yes, clear it" }).click();
    await expect(out(page, "modules")).toHaveText("0 of 11");
  });
});

test.describe("glossary", () => {
  test("search ignores case and dots over letters, in both languages; typed markup stays text", async ({ page }) => {
    await open(page, { hash: "#m=glossary" });
    const terms = page.locator("#glossary-list .term");
    expect(await terms.count()).toBeGreaterThanOrEqual(40);
    await expect(page.locator("#glossary-count")).toHaveText(`${await terms.count()} terms.`);
    await page.locator("#glossary-search").fill("OVERANPASSNING");
    await expect(terms).toHaveCount(1);
    await expect(terms.locator("dt")).toHaveText("Overfitting Överanpassning");
    await expect(page.locator("#glossary-count")).toHaveText("1 term matches “OVERANPASSNING”.");
    await page.locator("#glossary-search").fill(XSS);
    await expect(terms).toHaveCount(0);
    await expect(page.locator("#glossary-count")).toHaveText(`No term matches “${XSS}”.`);
    await expect(page.locator("article img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    await page.locator("#glossary-search").fill("medelvarde");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("#glossary-search")).toHaveValue("medelvarde");
    await expect(page.locator('.term[data-term="mean"] dt span').first()).toHaveText("Medelvärde");
    await expect(page.locator('.term[data-term="mean"] dt .other')).toHaveText(" Mean");
    await expect(terms.first().locator("dt .other")).toHaveAttribute("lang", "en");
    await page.locator("#glossary-search").fill("");
    await expect(terms.last().locator("dt span").first()).toHaveText("Övervakad inlärning");
  });
});

test.describe("code examples", () => {
  test("show highlighted code, the real output and the versions it was run with", async ({ page }) => {
    await open(page, { hash: "#m=stats" });
    const example = page.locator('.example[data-example="stats"]');
    await expect(example.locator("pre.code")).toContainText("np.std(pay, ddof=1)");
    await expect(example.locator(".tok-keyword").first()).toHaveText("import");
    await expect(example.locator(".tok-comment").first()).toContainText("# Monthly pay");
    await expect(example.locator("pre.out")).toContainText("mean:   42.56\nmedian: 33.00");
    await expect(example.locator(".verify.ok")).toHaveText(/^Run on \d{4}-\d\d-\d\d with Python \d+\.\d+\.\d+, NumPy \d+\.\d+\.\d+, pandas [\d.]+, Matplotlib [\d.]+, SciPy [\d.]+, scikit-learn [\d.]+; the output above is what it printed\.$/);
    await expect(page.locator(".verify.no")).toHaveCount(0);
    await page.goto(`${PAGE}#m=practice`);
    await expect(page.locator(".example")).toHaveCount(2);
    const sql = page.locator('.example[data-example="queries"]');
    await expect(sql.locator(".tok-keyword").first()).toHaveText("CREATE");
    await expect(sql.locator(".output-label")).toHaveText("Result");
    await expect(sql.locator("pre.out")).toContainText("Lund | 3 | 597.0");
    await expect(sql.locator(".verify.ok")).toHaveText(/with SQLite \d+\.\d+/);
    // The code is text: nothing in it became an element other than the highlight spans.
    expect(await page.locator("pre.code code").first().evaluate((el) => [...el.querySelectorAll("*")].every((n) => n.tagName === "SPAN" && n.children.length === 0))).toBe(true);
  });

  test("the copy button copies the code, and falls back to selecting it", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, { hash: "#m=regression" });
    await page.getByRole("button", { name: "Copy regression.py" }).click();
    await expect(page.locator("#status")).toHaveText("Copied regression.py to the clipboard.");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("slope, intercept = np.polyfit(x, y, deg=1)");
    expect(copied).toBe(await page.locator('.example[data-example="regression"] pre.code').textContent());

    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
    });
    await page.getByRole("button", { name: "Copy regression.py" }).click();
    await expect(page.locator("#status")).toContainText("Copying was blocked, so the code is selected");
    expect(await page.evaluate(() => window.getSelection().toString())).toContain("np.corrcoef(x, y)");
    await expect(page.locator('.example[data-example="regression"] pre.code')).toBeFocused();
  });
});

test.describe("links, print, motion and resizing", () => {
  test("the only links out are seven documentation sites, in the same tab", async ({ page }) => {
    await open(page, { hash: "#m=next" });
    const links = page.locator(".links a");
    await expect(links).toHaveCount(7);
    const hosts = [];
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute("rel", "noopener");
      expect(await link.getAttribute("target")).toBeNull();
      const url = new URL(await link.getAttribute("href"));
      expect(url.protocol).toBe("https:");
      hosts.push(url.hostname);
    }
    expect(hosts).toEqual(["docs.python.org", "pandas.pydata.org", "numpy.org", "scikit-learn.org", "matplotlib.org", "jupyter.org", "www.kaggle.com"]);
    expect(await page.locator('a[href^="http"]').count()).toBe(7);
  });

  test("print shows the module with its charts and without the controls", async ({ page }) => {
    await open(page, { hash: "#m=classification" });
    await page.emulateMedia({ media: "print" });
    for (const selector of [".site-header", ".course-nav", ".controls", ".pagers", ".question .btn", ".code-head .btn", ".done-row"]) await expect(page.locator(selector).first()).toBeHidden();
    await expect(page.locator("#thr-chart svg")).toBeVisible();
    await expect(page.locator(".confusion")).toBeVisible();
    await expect(page.locator("#thr-summary")).toBeVisible();
    await expect(page.locator(".example pre.code")).toBeVisible();
    await expect(title(page)).toBeVisible();
    expect(await overflow(page)).toBe(0);
    // Long code lines wrap on paper instead of being cut off.
    expect(await page.locator("pre.code").first().evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("pre-wrap");
    expect(await page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("nothing animates, and the step-by-step demo works as before", async ({ page }) => {
      await open(page, { hash: "#m=clustering" });
      expect(await page.locator("#km-step").evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
      await page.locator("#km-step").click();
      await page.locator("#km-step").click();
      await expect(out(page, "km-iterations")).toHaveText("1");
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
    });
  });

  test("nothing animates or scrolls smoothly for anyone, and charts follow the width", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, { hash: "#m=regression" });
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    const widths = async () => page.locator("#reg-chart").evaluate((host) => [host.clientWidth, Number(host.querySelector("svg").getAttribute("width"))]);
    const [hostWide, svgWide] = await widths();
    expect(svgWide).toBe(hostWide);
    await page.locator("#reg-chart .pt").nth(3).focus();
    await page.setViewportSize({ width: 420, height: 800 });
    await expect.poll(async () => (await widths())[1]).toBeLessThan(400);
    const [hostNarrow, svgNarrow] = await widths();
    expect(svgNarrow).toBe(hostNarrow);
    expect(await overflow(page)).toBe(0);
    // The redraw keeps the points and the focus.
    await expect(page.locator("#reg-chart .pt")).toHaveCount(12);
    await expect(page.locator("#reg-chart .pt").nth(3)).toBeFocused();
    await expect(out(page, "reg-r")).toHaveText("0.992");
  });
});
