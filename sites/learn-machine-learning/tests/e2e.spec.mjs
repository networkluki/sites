// Browser tests: every page, every demo with the numbers expected for its preset, quiz and
// progress, language, the URL hash, storage failures, typed input, copying and printing.
import { NS, PAGE, expect, open, setControl, status, test } from "./helpers.mjs";

const PAGES = ["intro", "data", "gd", "logistic", "knn", "trees", "eval", "regularisation", "nn", "unsupervised", "beyond", "next", "glossary", "progress"];
const progressOf = (page) => page.evaluate((key) => JSON.parse(window.localStorage.getItem(key)), `${NS}.progress`);

test.describe("pages and navigation", () => {
  test("every page opens from its link, with one heading, a title and no problems", async ({ page }) => {
    await open(page);
    await expect(page.locator("h1")).toHaveText("Learn machine learning");
    for (const id of PAGES) {
      await page.locator(`#nav-list a[data-page="${id}"]`).click();
      await expect(page.locator("#content")).toHaveAttribute("data-page", id);
      await expect(page.locator("#content h2")).toHaveCount(1);
      if (id !== "intro") await expect(page.locator("#page-title")).toBeFocused(); // focus moves when the page changes
      await expect(page.locator(`#nav-list a[data-page="${id}"]`)).toHaveAttribute("aria-current", "page");
      expect(new URL(page.url()).hash).toBe(`#m=${id}`);
      expect(await page.title()).toContain("Learn machine learning");
      await expect(page.locator(".demo-error:not([hidden])")).toHaveCount(0);
    }
    // Modules have a demo where the course says so, and every module has a quiz.
    await page.goto(`${PAGE}#m=beyond`);
    await expect(page.locator("#content[data-page=beyond] .quiz fieldset")).toHaveCount(2);
    await expect(page.locator(".demo")).toHaveCount(0);
  });

  test("previous and next walk through the course; the phone menu is a select", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, { hash: "#m=gd" });
    await expect(page.locator("#nav-list")).toBeHidden();
    await expect(page.locator("#pager-prev-name")).toHaveText("Data and features");
    await page.locator("#pager-next").click();
    await expect(page.locator("#content")).toHaveAttribute("data-page", "logistic");
    await page.locator("#pager-prev").click();
    await expect(page.locator("#content")).toHaveAttribute("data-page", "gd");
    await page.locator("#page-select").selectOption("eval");
    await expect(page.locator("#content h2")).toHaveText("Model evaluation");
    await expect(page.locator("#page-select")).toHaveValue("eval");
    await page.goto(`${PAGE}#m=intro`);
    await expect(page.locator("#pager-prev")).toBeHidden();
    await page.goBack();
    await expect(page.locator("#content")).toHaveAttribute("data-page", "eval");
  });

  test("invalid parts of a link are ignored and reported as text", async ({ page }) => {
    await open(page, { hash: "#m=knn&k=99&zzz=1" });
    await expect(page.locator("#content")).toHaveAttribute("data-page", "knn");
    await expect(page.locator("#notice")).toContainText("k=99");
    await expect(page.locator("#notice")).toContainText("zzz=1");
    await expect(page.locator("[data-control=k]")).toHaveValue("5");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    // Markup in the hash stays text.
    await page.goto(`${PAGE}#m=<img src=x onerror=document.body.dataset.pwned=1>`);
    await expect(page.locator("#notice")).toContainText("<img src=x");
    await expect(page.locator("#content")).toHaveAttribute("data-page", "intro");
    expect(await page.evaluate(() => document.body.dataset.pwned ?? "no")).toBe("no");
    await expect(page.locator("main img")).toHaveCount(0);
    // A valid link carries a demo setting.
    await page.goto(`${PAGE}#m=knn&k=9`);
    await expect(page.locator("[data-control=k]")).toHaveValue("9");
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("language: switch, remembered, and the browser language decides the first time", async ({ page, browser }) => {
    await open(page, { hash: "#m=trees" });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.locator("[data-ui-lang=sv]").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#content h2")).toHaveText("Beslutsträd och ensembler");
    await expect(page.locator("h1")).toHaveText("Lär dig maskininlärning");
    await expect(page.locator("[data-ui-lang=sv]")).toHaveAttribute("aria-pressed", "true");
    await expect(status(page)).toContainText("Djup 0: 1 löv. Träffsäkerhet på träning 60,0 %, på test 68,8 %.");
    await page.reload();
    await expect(page.locator("#content h2")).toHaveText("Beslutsträd och ensembler");
    for (const [locale, lang] of [["sv-SE", "sv"], ["de-DE", "en"]]) {
      const context = await browser.newContext({ locale });
      const fresh = await context.newPage();
      await fresh.goto(PAGE);
      await expect(fresh.locator("html")).toHaveAttribute("data-ready", "true");
      await expect(fresh.locator("html")).toHaveAttribute("lang", lang);
      await context.close();
    }
  });
});

test.describe("demos", () => {
  test("1 intro: a hand-set threshold against the learned one", async ({ page }) => {
    await open(page);
    await expect(status(page)).toHaveText("Rule: busy when warmer than 17.00 °C. Right on 14 of 18 days (77.8 %).");
    await page.getByRole("button", { name: "Learn the threshold from the data" }).click();
    await expect(status(page)).toHaveText("Rule: busy when warmer than 21.25 °C. Right on 16 of 18 days (88.9 %).");
    await expect(page.locator("[data-control=threshold]")).toHaveValue("21.25");
    await page.locator("[data-control=threshold]").focus();
    await page.keyboard.press("ArrowRight");
    await expect(status(page)).toContainText("21.50 °C");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(status(page)).toContainText("17.00 °C");
    await expect(page.locator(".demo .plot svg .pt")).toHaveCount(18);
  });

  test("2 data: scaling changes the k-NN answer", async ({ page }) => {
    await open(page, { hash: "#m=data" });
    await expect(status(page)).toHaveText("No scaling: the 3 nearest are 3 × does not buy and 0 × buys → prediction: does not buy.");
    await setControl(page, "scaling", "standard");
    await expect(status(page)).toHaveText("Standardisation: the 3 nearest are 0 × does not buy and 3 × buys → prediction: buys.");
    await setControl(page, "scaling", "minmax");
    await expect(status(page)).toHaveAttribute("data-label", "1");
    await expect(page.locator(".demo .plot svg .ring")).toHaveCount(3);
    await page.locator(".demo details summary").click();
    await expect(page.locator(".demo details tbody tr")).toHaveCount(12);
    await expect(page.locator(".demo details tbody tr").first()).toContainText("31000");
  });

  test("3 gradient descent: converges, crawls, and diverges above the limit and says so", async ({ page }) => {
    await open(page, { hash: "#m=gd" });
    await expect(status(page)).toHaveAttribute("data-kind", "start");
    await page.getByRole("button", { name: "10 steps" }).click();
    await expect(status(page)).toContainText("Step 10: w = 1.278, b = 0.686, loss = 0.2736 (lowest possible 0.2562). The loss is going down.");
    for (let i = 0; i < 9; i += 1) await page.getByRole("button", { name: "10 steps" }).click();
    await expect(status(page)).toHaveAttribute("data-kind", "converged");
    await expect(status(page)).toContainText("w = 1.350, b = 0.794");
    await expect(page.locator(".chart-summary").first()).toHaveText("Current line: ŷ = 1.350·x + 0.794. Closed form: ŷ = 1.350·x + 0.794.");

    await page.getByRole("button", { name: "Reset" }).click();
    await setControl(page, "lr", 0.9);
    expect(new URL(page.url()).hash).toBe("#m=gd&lr=0.9");
    await page.getByRole("button", { name: "Step", exact: true }).click();
    await page.getByRole("button", { name: "Step", exact: true }).click();
    await page.getByRole("button", { name: "Step", exact: true }).click();
    await expect(status(page)).toHaveAttribute("data-kind", "diverged");
    await expect(status(page)).toContainText("Diverged: the loss grows with every step");
    await expect(status(page)).toContainText("about 0.73");
    // It never shows NaN or Infinity, however long it runs.
    for (let i = 0; i < 30; i += 1) await page.getByRole("button", { name: "10 steps" }).click();
    await expect(status(page)).toHaveAttribute("data-kind", "diverged");
    await expect(page.locator(".demo")).not.toContainText(/NaN|Infinity/);

    await page.getByRole("button", { name: "Reset" }).click();
    await setControl(page, "lr", 0.01);
    for (let i = 0; i < 4; i += 1) await page.getByRole("button", { name: "10 steps" }).click();
    await expect(status(page)).toHaveAttribute("data-kind", "crawling");
    // The link carries the learning rate.
    await page.goto(`${PAGE}#m=gd&lr=0.3`);
    await expect(page.locator("[data-control=lr]")).toHaveValue("0.3");
  });

  test("4 logistic regression: the boundary appears and the loss falls towards the optimum", async ({ page }) => {
    await open(page, { hash: "#m=logistic" });
    await expect(page.locator(".demo .plot svg .boundary")).toHaveCount(0);
    await expect(status(page)).toContainText("Step 0: w₁ = 0.000, w₂ = 0.000, b = 0.000. Log loss 0.6931");
    await page.getByRole("button", { name: "10 steps" }).click();
    await expect(status(page)).toContainText("Step 10: w₁ = 1.110, w₂ = 0.805, b = -0.045. Log loss 0.2285 (lowest possible on this data: 0.1628), accuracy 95.0 %.");
    await expect(page.locator(".demo .plot svg .boundary")).toHaveCount(1);
    for (let i = 0; i < 12; i += 1) await page.getByRole("button", { name: "100 steps" }).click();
    await expect(status(page)).toContainText("Log loss 0.1628");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.locator(".demo .plot svg .boundary")).toHaveCount(0);
  });

  test("5 k-NN: k by slider and keyboard, the point by keyboard and pointer", async ({ page }) => {
    await open(page, { hash: "#m=knn" });
    await expect(status(page)).toHaveText("Point (0.50, 0.25), k = 5: 3 × class A and 2 × class B among the neighbours → Class A.");
    await expect(page.locator(".demo .plot svg .link-line")).toHaveCount(5);
    const jagged = await page.locator(".demo .plot svg .region.r1").count();
    await setControl(page, "k", 1);
    await expect(status(page)).toHaveText("Point (0.50, 0.25), k = 1: 0 × class A and 1 × class B among the neighbours → Class B.");
    const k1 = await page.locator(".demo .plot svg .region.r1").count();
    await setControl(page, "k", 4);
    await expect(status(page)).toContainText("2 × class A and 2 × class B");
    await expect(status(page)).toContainText("The vote is tied; the lowest label (class A) wins.");
    await setControl(page, "k", 25);
    await expect(status(page)).toHaveAttribute("data-votes", "16,9");
    const k25 = await page.locator(".demo .plot svg .region.r1").count();
    expect(new Set([jagged, k1, k25]).size).toBe(3);
    expect(new URL(page.url()).hash).toBe("#m=knn&k=25");

    await page.locator("[data-control=k]").focus();
    for (let i = 0; i < 20; i += 1) await page.keyboard.press("ArrowLeft");
    await expect(page.locator("[data-control=k]")).toHaveValue("5");
    // Keyboard: the chart itself takes the arrow keys.
    const plot = page.locator(".demo .plot-interactive");
    await plot.focus();
    await page.keyboard.press("ArrowRight");
    await expect(status(page)).toHaveText("Point (0.60, 0.25), k = 5: 4 × class A and 1 × class B among the neighbours → Class A.");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowUp");
    await expect(status(page)).toContainText("Point (0.50, 0.35)");
    await page.keyboard.press("Shift+ArrowRight");
    await expect(status(page)).toContainText("Point (1.00, 0.35)");
    for (let i = 0; i < 12; i += 1) await page.keyboard.press("Shift+ArrowRight");
    await expect(status(page)).toContainText("Point (2.70, 0.35)"); // clamped to the chart
    // Pointer: a click places the point there.
    const box = await plot.boundingBox();
    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.3);
    await expect(status(page)).not.toContainText("Point (2.70, 0.35)");
    const text = await status(page).textContent();
    const [, qx, qy] = text.match(/Point \((-?[\d.]+), (-?[\d.]+)\)/).map(Number);
    expect(qx).toBeGreaterThan(-1.7);
    expect(qx).toBeLessThan(0.5);
    expect(qy).toBeGreaterThan(0.25);
    await page.locator(".demo details summary").click();
    await expect(page.locator(".demo details tbody tr")).toHaveCount(80);
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(status(page)).toContainText("Point (0.50, 0.25), k = 5");
  });

  test("6 decision tree: regions and accuracy by depth", async ({ page }) => {
    await open(page, { hash: "#m=trees" });
    const expected = [[0, 1, "60.0", "68.8"], [1, 2, "62.5", "47.5"], [2, 4, "75.8", "56.3"], [3, 7, "85.0", "66.3"], [4, 11, "90.0", "87.5"]];
    for (const [depth, leaves, train, testAcc] of expected) {
      await expect(status(page)).toHaveText(`Depth ${depth}: ${leaves} leaves. Training accuracy ${train} %, test accuracy ${testAcc} %.`);
      await expect(page.locator(".demo .plot svg .region")).toHaveCount(leaves);
      await page.getByRole("button", { name: "Grow one level" }).click();
    }
    await setControl(page, "depth", 8);
    await expect(status(page)).toHaveText("Depth 8: 29 leaves. Training accuracy 98.3 %, test accuracy 83.8 %.");
    await expect(page.locator(".chart-summary").nth(1)).toContainText("Test accuracy is highest at depth 4 (87.5 %)");
    expect(new URL(page.url()).hash).toBe("#m=trees&depth=8");
    await expect(page.locator(".demo .plot svg .pt.hollow")).toHaveCount(0);
    await page.getByLabel("Show the test points instead").check();
    await expect(page.locator(".demo .plot svg .pt.hollow")).toHaveCount(80);
    await page.locator(".demo details summary").nth(1).click();
    await expect(page.locator(".demo details").nth(1).locator("tbody tr")).toHaveCount(9);
    await expect(page.locator(".demo details").nth(1).locator("tbody tr").nth(4)).toHaveText("41190.0 %87.5 %");
  });

  test("7 evaluation: the threshold moves the confusion matrix, the metrics and the ROC point", async ({ page }) => {
    await open(page, { hash: "#m=eval" });
    const metric = (name) => page.locator(`[data-metric=${name}]`);
    await expect(status(page)).toHaveText("Threshold 0.50: TP 15, FP 5, TN 15, FN 5. Precision 0.750, recall 0.750, F1 0.750.");
    await expect(metric("auc")).toHaveText("0.875");
    await setControl(page, "threshold", 0.62);
    await expect(status(page)).toHaveText("Threshold 0.62: TP 12, FP 0, TN 20, FN 8. Precision 1.000, recall 0.600, F1 0.750.");
    await expect(page.locator("[data-cell=tp]")).toHaveText("TP 12");
    await expect(page.locator("[data-cell=fn]")).toHaveText("FN 8");
    await expect(metric("accuracy")).toHaveText("0.800");
    await expect(metric("fpr")).toHaveText("0.000");
    await setControl(page, "threshold", 0.3);
    await expect(metric("precision")).toHaveText("0.613");
    await expect(metric("recall")).toHaveText("0.950");
    await expect(metric("f1")).toHaveText("0.745");
    await expect(metric("fpr")).toHaveText("0.600");
    await expect(page.locator(".chart-summary").nth(1)).toHaveText("At this threshold the false positive rate is 0.600 and the true positive rate is 0.950. AUC is 0.875 whatever the threshold.");
    await setControl(page, "threshold", 1);
    await expect(metric("precision")).toHaveText("undefined");
    await expect(metric("recall")).toHaveText("0.000");
    await expect(metric("auc")).toHaveText("0.875");
    await setControl(page, "threshold", 0);
    await expect(status(page)).toContainText("TP 20, FP 20, TN 0, FN 0");
    await expect(page.locator(".demo")).not.toContainText("NaN");
    // k-fold drawing.
    await expect(page.locator(".fold-row")).toHaveCount(5);
    await setControl(page, "folds", 3);
    await expect(page.locator(".fold-row")).toHaveCount(3);
    await expect(page.locator(".folds + .chart-summary")).toHaveText("3 folds of 20 rows: fold sizes 7, 7, 6. Every row is validated on exactly once.");
    await expect(page.locator(".fold-cell.is-test")).toHaveCount(20);
    await expect(page.locator(".fold-row").first()).toHaveAttribute("aria-label", "Round 1: validate on rows 1–7, train on the other 13.");
  });

  test("8 regularisation: a stronger ridge shrinks the coefficients and the test error falls, then rises", async ({ page }) => {
    await open(page, { hash: "#m=regularisation" });
    await expect(status(page)).toContainText("λ = 0 (no regularisation): training MSE 0.027");
    await expect(status(page)).toContainText("largest |coefficient| 272.24.");
    const read = async () => ({ test: Number(await status(page).getAttribute("data-test")), largest: Number(await status(page).getAttribute("data-largest")) });
    const seen = [await read()];
    for (let i = 1; i <= 7; i += 1) {
      await setControl(page, "lambda", i);
      await expect(page.locator("[data-control=lambda] + output")).toContainText("λ = ");
      await expect.poll(async () => (await read()).largest).toBeLessThan(seen[i - 1].largest);
      seen.push(await read());
    }
    expect(seen[0].test).toBeGreaterThan(100);
    expect(seen[3].test).toBeCloseTo(0.1088, 3);
    expect(seen[7].test).toBeGreaterThan(seen[3].test);
    await setControl(page, "lambda", 3);
    await expect(status(page)).toHaveText("λ = 0.01: training MSE 0.056, test MSE 0.109, largest |coefficient| 3.27.");
    await expect(page.locator(".demo .plot svg .bar")).toHaveCount(9);
    expect(new URL(page.url()).hash).toBe("#m=regularisation&lambda=3");
  });

  test("9 neural network: reaches a low loss on XOR from the default seed within the cap", async ({ page }) => {
    await open(page, { hash: "#m=nn" });
    await expect(status(page)).toContainText("Epoch 0: log loss");
    await expect(status(page)).toHaveAttribute("data-state", "paused");
    await page.getByRole("button", { name: "1 epoch", exact: true }).click();
    await expect(status(page)).toHaveAttribute("data-epochs", "1");
    await page.locator("[data-control=run]").click();
    await expect(status(page)).toContainText("Stopped: the loss is below 0.02.", { timeout: 20000 });
    await expect(status(page)).toHaveAttribute("data-state", "paused");
    expect(Number(await status(page).getAttribute("data-loss"))).toBeLessThanOrEqual(0.02);
    const epochs = Number(await status(page).getAttribute("data-epochs"));
    expect(epochs).toBeGreaterThan(50);
    expect(epochs).toBeLessThan(1000);
    await expect(status(page)).toContainText("accuracy 100.0 %");
    await expect(page.locator("[data-control=run]")).toHaveText("Run");
    await expect(page.locator(".demo .plot svg .region")).toHaveCount(2 * 576 / 2);
    // The worked example shows the checked numbers.
    await expect(page.locator(".worked-table tbody tr")).toHaveCount(17);
    await expect(page.locator(".worked-table tbody tr").nth(3)).toHaveText("p = σ(z₂)0.3512");
    await expect(page.locator(".worked-table tbody tr").nth(4)).toContainText("1.0465");
    await expect(page.locator(".worked-table tbody tr").nth(16)).toContainText("0.5946");
  });

  test("9 neural network: training pauses when the page is hidden, and can be paused by hand", async ({ page }) => {
    await open(page, { hash: "#m=nn" });
    await setControl(page, "dataset", "circles");
    await page.locator("[data-control=run]").click();
    await expect(status(page)).toHaveAttribute("data-state", "running");
    await expect.poll(async () => Number(await status(page).getAttribute("data-epochs"))).toBeGreaterThan(0);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(status(page)).toHaveAttribute("data-state", "paused");
    await expect(status(page)).toContainText("Paused because the page was hidden.");
    const at = await status(page).getAttribute("data-epochs");
    await page.waitForTimeout(400);
    expect(await status(page).getAttribute("data-epochs")).toBe(at);
    await page.evaluate(() => {
      delete document.hidden;
      delete document.visibilityState;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(200);
    await expect(status(page)).toHaveAttribute("data-state", "paused"); // it does not restart by itself
    await page.locator("[data-control=run]").click();
    await expect(status(page)).toHaveAttribute("data-state", "running");
    await expect(page.locator("[data-control=run]")).toHaveText("Pause");
    await page.locator("[data-control=run]").click();
    await expect(status(page)).toHaveAttribute("data-state", "paused");
    // Leaving the page stops the training too.
    await page.locator("[data-control=run]").click();
    await page.locator("#pager-next").click();
    await expect(page.locator("#content")).toHaveAttribute("data-page", "unsupervised");
  });

  test("9 neural network: with reduced motion nothing animates unless asked, and a typed seed is checked", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, { hash: "#m=nn" });
    await expect(page.locator("[data-control=animate]")).not.toBeChecked();
    // Count how often the chart is rebuilt while training runs.
    await page.evaluate(() => {
      window.__draws = 0;
      new MutationObserver((list) => { window.__draws += list.length; }).observe(document.querySelector(".demo .plot"), { childList: true });
    });
    await page.locator("[data-control=run]").click();
    await expect(status(page)).toContainText("Stopped: the loss is below 0.02.", { timeout: 20000 });
    expect(await page.evaluate(() => window.__draws)).toBeLessThanOrEqual(2); // once at the start, once at the end
    await page.getByRole("button", { name: "Reset" }).click();
    await page.locator("[data-control=animate]").check();
    await page.evaluate(() => { window.__draws = 0; });
    await page.locator("[data-control=run]").click();
    await expect(status(page)).toContainText("Stopped", { timeout: 20000 });
    expect(await page.evaluate(() => window.__draws)).toBeGreaterThan(5);

    const seed = page.locator("[data-control=seed]");
    for (const bad of ["abc", "-3", "1.5", "123456", "<img src=x onerror=document.body.dataset.pwned=1>"]) {
      await seed.fill(bad);
      await seed.press("Enter");
      await expect(page.locator(".field-error")).toHaveText("The seed must be a whole number from 0 to 9999. The network was not changed.");
      await expect(seed).toHaveAttribute("aria-invalid", "true");
      await expect(status(page)).toContainText("(seed 1)");
    }
    expect(await page.evaluate(() => document.body.dataset.pwned ?? "no")).toBe("no");
    await expect(page.locator("main img")).toHaveCount(0);
    await seed.fill("7");
    await seed.press("Enter");
    await expect(page.locator(".field-error")).toBeHidden();
    await expect(status(page)).toContainText("Epoch 0:");
    await expect(status(page)).toContainText("(seed 7)");
    await page.getByRole("button", { name: "100 epochs" }).click();
    await expect(status(page)).toHaveAttribute("data-epochs", "100");
  });

  test("10 unsupervised: k-means step by step, new starts, and the principal axis", async ({ page }) => {
    await open(page, { hash: "#m=unsupervised" });
    const step = page.locator("[data-control=kmeans-step]");
    await expect(status(page)).toHaveText("3 centroids placed on randomly chosen points (start number 39). Nothing is assigned yet.");
    await expect(page.locator(".demo .plot svg .pt.unassigned")).toHaveCount(90);
    await expect(step).toHaveText("Step: assign the points");
    await step.click();
    await expect(status(page)).toContainText("Round 1: points assigned, 90 changed cluster.");
    await expect(step).toHaveText("Step: move the centroids");
    const first = Number(await status(page).getAttribute("data-inertia"));
    await step.click();
    await expect(status(page)).toContainText("Round 1: centroids moved");
    await expect.poll(async () => Number(await status(page).getAttribute("data-inertia"))).toBeLessThan(first);
    await page.getByRole("button", { name: "Run to the end" }).click();
    await expect(status(page)).toContainText("no point changed cluster. Inertia 125.5.");
    await expect(step).toBeDisabled();
    await expect(page.locator(".demo .plot svg .pt.centroid")).toHaveCount(3);
    await page.getByRole("button", { name: "New start" }).click();
    await expect(status(page)).toContainText("start number 40");
    await expect(step).toBeEnabled();
    // One of the next starts ends in a worse solution (a local optimum).
    await page.getByRole("button", { name: "New start" }).click();
    await page.getByRole("button", { name: "Run to the end" }).click();
    await expect(status(page)).toContainText("Inertia 545.5.");
    await setControl(page, "clusters", 5);
    await expect(status(page)).toContainText("5 centroids placed");
    await expect(page.locator(".demo .plot svg .pt.centroid")).toHaveCount(5);
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(status(page)).toContainText("3 centroids placed on randomly chosen points (start number 39).");

    const pca = page.locator(".demo .demo-status").nth(1);
    await expect(pca).toHaveText("The first principal axis is at 28.7° from the x-axis and holds 95.3 % of the variance (variances along the two axes: 4.59 and 0.22).");
    await setControl(page, "angle", -60);
    await expect(pca).toContainText("The first principal axis is at -61.3° from the x-axis and holds 95.3 %");
    await setControl(page, "angle", 0);
    await expect(pca).toContainText("is at -1.3° from");
  });

  test("touch: a tap in the k-NN chart places the point", async ({ browser }) => {
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript((key) => window.localStorage.setItem(key, "en"), `${NS}.lang`);
    await page.goto(`${PAGE}#m=knn`);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    const plot = page.locator(".demo .plot-interactive");
    await plot.scrollIntoViewIfNeeded();
    const box = await plot.boundingBox();
    await page.touchscreen.tap(box.x + box.width * 0.8, box.y + box.height * 0.5);
    await expect(status(page)).not.toContainText("Point (0.50, 0.25)");
    await expect(status(page)).toContainText("k = 5");
    expect(errors).toEqual([]);
    await context.close();
  });
});

test.describe("quiz, progress and storage", () => {
  test("a quiz answer gets an explanation whether right or wrong, and is remembered", async ({ page }) => {
    await open(page, { hash: "#m=eval" });
    const q = (n) => page.locator(".quiz fieldset").nth(n);
    const feedback = (n) => q(n).locator(".quiz-feedback");
    await expect(page.locator(".quiz fieldset")).toHaveCount(4);
    await q(0).getByRole("button", { name: "Check" }).click();
    await expect(feedback(0)).toHaveText("Choose an answer first.");
    await q(0).getByLabel("0.60").check();
    await q(0).getByRole("button", { name: "Check" }).click();
    await expect(feedback(0)).toHaveText("Not quite. The right answer: 0.75. Precision = TP / (TP + FP) = 30 / 40 = 0.75. (Recall is 30 / 50 = 0.60.)");
    await expect(feedback(0)).toHaveAttribute("data-result", "wrong");
    await expect(feedback(0)).toHaveAttribute("role", "status");
    await q(1).getByLabel("0 %", { exact: true }).check();
    await q(1).getByRole("button", { name: "Check" }).click();
    await expect(feedback(1)).toContainText("Right. It finds none of the fraud cases");
    await expect(feedback(1)).toHaveAttribute("data-result", "right");
    expect((await progressOf(page)).quiz.eval).toEqual([0, 1, null, null]);
    // Keyboard only: arrow keys choose, Enter on the button checks.
    await q(3).locator("input").first().focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(feedback(3)).toHaveAttribute("data-result", "right");

    await page.reload();
    await expect(feedback(0)).toHaveAttribute("data-result", "wrong");
    await expect(q(0).getByLabel("0.60")).toBeChecked();
    await expect(feedback(1)).toHaveAttribute("data-result", "right");
    await expect(feedback(2)).toHaveText("");
    // A corrected answer replaces the old one.
    await q(0).getByLabel("0.75").check();
    await q(0).getByRole("button", { name: "Check" }).click();
    await expect(feedback(0)).toHaveAttribute("data-result", "right");
    await page.goto(`${PAGE}#m=progress`);
    await expect(page.locator("[data-sum=quiz]")).toHaveText("3 of 35 quiz questions answered correctly");
    await expect(page.locator("tr[data-module=eval] td").last()).toHaveText("3 of 4 right");
  });

  test("modules marked done, the roadmap and clearing with a confirmation inside the page", async ({ page }) => {
    await open(page, { hash: "#m=intro" });
    const done = page.locator("[data-control=done]");
    await expect(done).toHaveAttribute("aria-pressed", "false");
    await done.click();
    await expect(done).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('#nav-list a[data-page="intro"]')).toContainText("✓ done");
    await page.goto(`${PAGE}#m=next`);
    await expect(page.locator(".checklist input")).toHaveCount(10);
    await page.getByLabel("NumPy arrays and vectorised calculations").check();
    await page.getByLabel(/^Python basics/).check();
    await page.locator("[data-control=done]").click();
    expect(await progressOf(page)).toEqual({ v: 1, done: ["intro", "next"], quiz: {}, checklist: ["python", "numpy"] });

    await page.reload();
    await expect(page.getByLabel("NumPy arrays and vectorised calculations")).toBeChecked();
    await expect(page.locator("[data-control=done]")).toHaveAttribute("aria-pressed", "true");
    await page.locator('#nav-list a[data-page="progress"]').click();
    await expect(page.locator("[data-sum=modules]")).toHaveText("2 of 12 modules marked as done");
    await expect(page.locator("[data-sum=checklist]")).toHaveText("2 of 10 roadmap items ticked off");
    await expect(page.locator("#progress-bar")).toHaveAttribute("value", "2");
    await expect(page.locator("tr[data-module=intro] td").first()).toHaveText("✓ Done");
    await expect(page.locator("tr[data-module=gd] td").first()).toHaveText("Not done");

    await expect(page.locator(".confirm")).toBeHidden();
    await page.locator("[data-control=clear]").click();
    await expect(page.locator(".confirm")).toBeVisible();
    await expect(page.locator("[data-control=clear-no]")).toBeFocused();
    await page.locator("[data-control=clear-no]").click();
    await expect(page.locator(".confirm")).toBeHidden();
    expect((await progressOf(page)).done).toEqual(["intro", "next"]);
    await page.locator("[data-control=clear]").click();
    await page.locator("[data-control=clear-yes]").click();
    await expect(page.locator("#progress-status")).toHaveText("Your progress was cleared.");
    await expect(page.locator("[data-sum=modules]")).toHaveText("0 of 12 modules marked as done");
    expect(await progressOf(page)).toEqual({ v: 1, done: [], quiz: {}, checklist: [] });
    await expect(page.locator('#nav-list a[data-page="intro"]')).not.toContainText("✓");
    // Undo of "done" on a module.
    await page.goto(`${PAGE}#m=intro`);
    await page.locator("[data-control=done]").click();
    await page.locator("[data-control=done]").click();
    expect((await progressOf(page)).done).toEqual([]);
  });

  test("corrupt stored progress is backed up once and the page starts empty", async ({ page }) => {
    await open(page, { hash: "#m=progress", local: { [`${NS}.progress`]: '{"v":1,"done":"<img src=x onerror=1>"' } });
    await expect(page.locator("#notice")).toContainText("The saved progress could not be read. A copy of it was kept");
    await expect(page.locator("[data-sum=modules]")).toHaveText("0 of 12 modules marked as done");
    const stored = await page.evaluate((ns) => [window.localStorage.getItem(`${ns}.progress.backup`), window.localStorage.getItem(`${ns}.progress`)], NS);
    expect(stored).toEqual(['{"v":1,"done":"<img src=x onerror=1>"', null]);
    // A second corrupt value does not overwrite the first backup.
    await page.evaluate((ns) => window.localStorage.setItem(`${ns}.progress`, "[]"), NS);
    await page.reload();
    await expect(page.locator("#notice")).toContainText("could not be read");
    expect(await page.evaluate((ns) => window.localStorage.getItem(`${ns}.progress.backup`), NS)).toBe('{"v":1,"done":"<img src=x onerror=1>"');
    // Valid but tampered values are cleaned, not trusted.
    await page.evaluate((ns) => window.localStorage.setItem(`${ns}.progress`, JSON.stringify({ v: 1, done: ["gd", "x"], quiz: {}, checklist: ["nope"] })), NS);
    await page.reload();
    await expect(page.locator("#notice")).toBeHidden();
    await expect(page.locator("[data-sum=modules]")).toHaveText("1 of 12 modules marked as done");
    await expect(page.locator("[data-sum=checklist]")).toHaveText("0 of 10 roadmap items ticked off");
  });

  test("with storage blocked the page still works and says that nothing is saved", async ({ page }) => {
    await page.addInitScript(() => {
      const refuse = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Storage.prototype.getItem = refuse;
      Storage.prototype.setItem = refuse;
      Storage.prototype.removeItem = refuse;
    });
    await page.goto(`${PAGE}#m=intro`);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice")).toContainText("does not let the page save anything");
    await page.locator("[data-control=done]").click();
    await expect(page.locator("[data-control=done]")).toHaveAttribute("aria-pressed", "true");
    await page.locator('#nav-list a[data-page="progress"]').click();
    await expect(page.locator("[data-sum=modules]")).toHaveText("1 of 12 modules marked as done");
    await page.locator("[data-ui-lang=sv]").click();
    await expect(page.locator("#content h2")).toHaveText("Mina framsteg");
    await expect(page.locator("#notice")).toContainText("låter inte sidan spara");
  });
});

test.describe("glossary, code and print", () => {
  test("the glossary search ignores accents and case, and typed markup stays text", async ({ page }) => {
    await open(page, { hash: "#m=glossary" });
    await expect(page.locator("#glossary-list dt")).toHaveCount(74);
    await expect(page.locator("#glossary-count")).toHaveText("Showing 74 of 74 terms.");
    const search = page.getByLabel("Search the glossary");
    await search.fill("OVERANPASSNING");
    await expect(page.locator("#glossary-list dt[data-term=overfitting]")).toBeVisible();
    await expect(page.locator("#glossary-list dt[data-term=overfitting]")).toContainText("Overfitting · Swedish: Överanpassning");
    await expect(page.locator("#glossary-count")).toHaveText("Showing 3 of 74 terms.");
    expect(new URL(page.url()).hash).toBe("#m=glossary&q=OVERANPASSNING");
    await search.fill("<img src=x onerror=document.body.dataset.pwned=1>");
    await expect(page.locator("#glossary-count")).toHaveText("No term matches.");
    await expect(page.locator("#glossary-list dt")).toHaveCount(0);
    expect(await page.evaluate(() => document.body.dataset.pwned ?? "no")).toBe("no");
    await expect(page.locator("main img")).toHaveCount(0);
    await expect(search).toHaveAttribute("maxlength", "40");
    // A link with a search opens with it; in Swedish the terms are Swedish first.
    await page.goto(`${PAGE}#m=glossary&q=roc`);
    await expect(page.getByLabel("Search the glossary")).toHaveValue("roc");
    await expect(page.locator("#glossary-list dt")).toHaveCount(2);
    await page.locator("[data-ui-lang=sv]").click();
    await expect(page.locator("#glossary-list dt").first()).toContainText("AUC");
    await page.getByLabel("Sök i ordlistan").fill("träd");
    await expect(page.locator("#glossary-list dt[data-term=decision-tree]")).toContainText("Beslutsträd · Engelska: Decision tree");
  });

  test("Python examples: highlighted as text, real output and versions shown, and copied", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, { hash: "#m=gd" });
    await expect(page.locator(".example pre.code").first()).toContainText("import numpy as np");
    await expect(page.locator(".example .tok-keyword").first()).toHaveText("import");
    await expect(page.locator(".example .tok-comment").first()).toContainText("# Gradient of the mean squared error");
    await expect(page.locator(".example pre.output")).toContainText("closed form: w = 1.4300, b = 1.0000");
    await expect(page.locator(".example .small-print")).toContainText(/Run for real with Python \d+\.\d+\.\d+, NumPy \d+\.\d+\.\d+ and scikit-learn \d+\.\d+\.\d+/);
    await page.locator("[data-control=copy]").click();
    await expect(page.locator(".copy-status")).toHaveText("Copied");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("slope, intercept = np.polyfit(x, y, 1)");
    expect(copied).toBe(await page.locator(".example pre.code code").first().textContent());
    for (const id of ["intro", "data", "logistic", "knn", "trees", "eval", "regularisation", "nn", "unsupervised"]) {
      await page.goto(`${PAGE}#m=${id}`);
      await expect(page.locator("#content")).toHaveAttribute("data-page", id);
      await expect(page.locator(".example pre.output code")).not.toBeEmpty();
    }
  });

  test("copying falls back when the clipboard API is missing, and reports a failure", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, get: () => undefined });
      document.execCommand = () => {
        window.__execCalls = (window.__execCalls ?? 0) + 1;
        return window.__execResult ?? true;
      };
    });
    await open(page, { hash: "#m=knn" });
    await page.locator("[data-control=copy]").click();
    await expect(page.locator(".copy-status")).toHaveText("Copied");
    expect(await page.evaluate(() => [window.__execCalls, window.getSelection().toString().includes("KNeighborsClassifier")])).toEqual([1, true]);
    await page.evaluate(() => { window.__execResult = false; });
    await page.locator("[data-control=copy]").click();
    await expect(page.locator(".copy-status")).toHaveText("Could not copy; select the text instead");
  });

  test("links to documentation are https, open in the same tab and carry rel=noopener", async ({ page }) => {
    await open(page, { hash: "#m=next" });
    const links = await page.locator("a.doc-link").evaluateAll((list) => list.map((a) => [a.href, a.rel, a.target]));
    expect(links).toEqual([
      ["https://scikit-learn.org/stable/", "noopener noreferrer", ""],
      ["https://numpy.org/doc/stable/", "noopener noreferrer", ""],
      ["https://pytorch.org/tutorials/", "noopener noreferrer", ""],
      ["https://www.tensorflow.org/learn", "noopener noreferrer", ""],
      ["https://www.kaggle.com/learn", "noopener noreferrer", ""],
      ["https://docs.python.org/3/tutorial/", "noopener noreferrer", ""],
    ]);
    const outside = await page.locator("a[href^='http']").evaluateAll((list) => list.filter((a) => !a.classList.contains("doc-link")).length);
    expect(outside).toBe(0);
    await expect(page.locator(".back")).toHaveAttribute("href", "../../");
  });

  test("printing shows the module and its charts without the navigation and controls", async ({ page }) => {
    await open(page, { hash: "#m=trees&depth=4" });
    await page.emulateMedia({ media: "print" });
    for (const hidden of [".site-header", ".side", ".pager", ".controls", ".done-row", ".data-table"]) await expect(page.locator(hidden).first()).toBeHidden();
    await expect(page.locator("#content h2")).toBeVisible();
    await expect(page.locator(".demo .plot svg").first()).toBeVisible();
    await expect(page.locator(".demo .plot svg")).toHaveCount(2);
    await expect(status(page)).toBeVisible();
    await expect(page.locator(".example pre.code").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test("every chart has a name, a text summary and a data table", async ({ page }) => {
    await open(page);
    for (const id of ["intro", "data", "gd", "logistic", "knn", "trees", "eval", "regularisation", "nn", "unsupervised"]) {
      await page.goto(`${PAGE}#m=${id}`);
      await expect(page.locator("#content")).toHaveAttribute("data-page", id);
      const charts = page.locator(".demo figure.chart");
      const count = await charts.count();
      expect(count, id).toBeGreaterThanOrEqual(1);
      for (let i = 0; i < count; i += 1) {
        const chart = charts.nth(i);
        await expect(chart.locator("figcaption")).not.toBeEmpty();
        await expect(chart.locator(".chart-summary")).not.toBeEmpty();
        const svg = chart.locator("svg.plot-svg");
        await expect(svg).toHaveAttribute("aria-label", /.+/);
        expect(await chart.locator(".plot").evaluate((host) => host.getAttribute("role") === "application" ? host.getAttribute("aria-label").length > 10 : host.querySelector("svg").getAttribute("role") === "img")).toBe(true);
        await chart.locator("details summary").click();
        await expect(chart.locator("details table tbody tr").first()).toBeVisible();
        expect(await chart.locator("details table thead th").count()).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
