// Browser tests of the page: navigation, every demo with the numbers it must show, quizzes,
// progress, language, links with state, invalid input and failure paths.
import { readFileSync } from "node:fs";
import { CONTENT } from "../i18n.js";
import { MODULES, MODULE_IDS } from "../modules.js";
import { race } from "../optim.js";
import { BROKEN_TEXT, NS, PAGE, dataNumber, expect, open, setHidden, test } from "./helpers.mjs";

const FIX = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"));
const close = (actual, expected, tol = 1e-6) => expect(Math.abs(actual - expected), `${actual} vs ${expected}`).toBeLessThan(tol);

test.describe("browsing", () => {
  for (const lang of ["en", "sv"]) {
    test(`${lang}: every module opens with its text, demos, example, mistakes and quiz, and nothing broken on screen`, async ({ page }) => {
      test.slow();
      await open(page, { lang });
      for (const module of MODULES) {
        await page.goto(`${PAGE}#m=${module.id}`);
        await expect(page.locator("#view-title")).toHaveText(CONTENT[lang][module.id].title);
        await expect(page.locator("#content .demo")).toHaveCount(module.demos.length);
        for (const id of module.demos) await expect(page.locator(`#demo-${id} .demo-body`)).toBeVisible();
        await expect(page.locator("#content .example pre.code")).toHaveCount(1);
        await expect(page.locator("#content .example pre.output")).not.toBeEmpty();
        await expect(page.locator("#content .mistakes li")).toHaveCount(CONTENT[lang][module.id].mistakes.length);
        await expect(page.locator("#content .question")).toHaveCount(CONTENT[lang][module.id].quiz.length);
        await expect(page.locator("#content .error:visible")).toHaveCount(0);
        expect(await page.locator("#content").innerText(), module.id).not.toMatch(BROKEN_TEXT);
        await expect(page).toHaveTitle(new RegExp(CONTENT[lang][module.id].title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      }
    });
  }

  test("the module list, the pager and the address work together; focus moves to the new title", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await expect(page.locator("#view-title")).toHaveText("What deep learning is");
    await expect(page.locator('#nav-list a[aria-current="page"]')).toHaveText(/What deep learning is/);
    await page.locator('#nav-list a[data-view="backprop"]').click();
    await expect(page.locator("#view-title")).toHaveText("Backpropagation");
    await expect(page.locator("#view-title")).toBeFocused();
    await expect(page).toHaveURL(/#m=backprop$/);
    await page.locator(".pager .next").click();
    await expect(page.locator("#view-title")).toHaveText("Optimisers");
    await page.locator(".pager .prev").click();
    await page.locator(".pager .prev").click();
    await expect(page.locator("#view-title")).toHaveText("Forward pass and loss");
    await page.goBack();
    await expect(page.locator("#view-title")).toHaveText("Backpropagation");
    await expect(page.locator('#nav-list a[aria-current="page"]')).toHaveText(/Backpropagation/);
    // Keyboard: a link in the list is reachable and Enter opens it.
    await page.locator('#nav-list a[data-view="cnn"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#view-title")).toHaveText("Convolutional networks");
    // The last module leads on to the progress view.
    await page.goto(`${PAGE}#m=next`);
    await expect(page.locator(".pager .next")).toContainText("My progress");
  });

  test("on a narrow screen a select replaces the list", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await expect(page.locator("#nav-list")).toBeHidden();
    await expect(page.locator("#module-select")).toBeVisible();
    await page.locator("#module-select").selectOption("sequences");
    await expect(page.locator("#view-title")).toHaveText("Sequences and attention");
    await expect(page).toHaveURL(/#m=sequences$/);
    await page.locator("#module-select").selectOption("glossary");
    await expect(page.locator("#view-title")).toHaveText("Glossary");
  });

  test("the outside links are the official documentation, open in the same tab and carry rel=noopener", async ({ page }) => {
    await open(page, { hash: "#m=next" });
    const links = page.locator("#content .links a");
    await expect(links).toHaveCount(6);
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute("rel", "noopener");
      expect(await link.getAttribute("target")).toBeNull();
      expect(await link.getAttribute("href")).toMatch(/^https:\/\/(pytorch\.org|www\.tensorflow\.org|keras\.io|numpy\.org|www\.kaggle\.com|docs\.python\.org)\//);
    }
  });
});

test.describe("demo: one neuron", () => {
  test("shows z and a for the default values and follows the sliders (keyboard and pointer)", async ({ page }) => {
    await open(page, { hash: "#m=neuron" });
    const readout = page.locator("#neuron-readout");
    close(await dataNumber(readout.locator("[data-z]"), "z"), 0.5);
    close(await dataNumber(readout.locator("[data-a]"), "a"), 1 / (1 + Math.exp(-0.5)));
    await page.locator("#neuron-b").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(readout.locator("[data-z]")).toHaveAttribute("data-z", "0.700000");
    await expect(page.locator('output[for="neuron-b"]')).toHaveText("0.2");
    // Pointer: a click at the right end of the track sets the maximum.
    const box = await page.locator("#neuron-w1").boundingBox();
    await page.mouse.click(box.x + box.width - 2, box.y + box.height / 2);
    await expect(page.locator('output[for="neuron-w1"]')).toHaveText("3.0");
    await expect(readout.locator("[data-z]")).toHaveAttribute("data-z", "2.700000"); // 3*1 - 1*0.5 + 0.2
    await page.locator("#neuron-act").selectOption("relu");
    await expect(readout.locator("[data-a]")).toHaveAttribute("data-a", "2.700000");
    await expect(readout).toContainText("ReLU(2.700) = 2.700");
    // The chart has a name, a summary and its numbers as a table.
    await expect(page.locator("#demo-neuron svg.plot")).toHaveAttribute("aria-label", /ReLU/);
    await expect(page.locator("#demo-neuron .chart-summary")).toContainText("it is 2.700");
    const toggle = page.locator("#demo-neuron .table-toggle");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#demo-neuron .chart-table table tbody tr")).toHaveCount(5);
    await expect(page.locator("#demo-neuron .chart-table")).toContainText("8.200"); // relu(3*2 - 1*(-2) + 0.2)
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(readout.locator("[data-z]")).toHaveAttribute("data-z", "0.500000");
    await expect(page.locator("#neuron-act")).toHaveValue("sigmoid");
  });
});

test.describe("demo: activation functions", () => {
  test("function and derivative at x match PyTorch, and the choice is kept in the link", async ({ page }) => {
    await open(page, { hash: "#m=activations" });
    const at = (name, x) => FIX.activations[name][x === "f" ? "f" : "df"][FIX.activations.x.indexOf(1)];
    const readout = page.locator("#act-readout");
    close(await dataNumber(readout.locator("[data-f]"), "f"), at("relu", "f"));
    for (const name of ["sigmoid", "tanh", "leaky", "gelu"]) {
      await page.locator("#act-fn").selectOption(name);
      await expect(page).toHaveURL(new RegExp(`#m=activations&act=${name}$`));
      close(await dataNumber(readout.locator("[data-f]"), "f"), at(name, "f"));
      close(await dataNumber(readout.locator("[data-df]"), "df"), at(name, "df"));
    }
    await page.locator("#act-x").focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowLeft");
    await expect(readout).toContainText("f(0.0) = 0.0000");
    await expect(readout).toContainText("f′(0.0) = 0.5000"); // GELU'(0) = Phi(0)
    await page.locator("#demo-activations .table-toggle").click();
    await expect(page.locator("#demo-activations .chart-table tbody tr")).toHaveCount(11);
    await expect(page.locator("#demo-activations svg.plot")).toHaveAttribute("aria-label", /GELU.*derivative/);
  });

  test("a link with act= opens that function; an unknown one is ignored and reported", async ({ page }) => {
    await open(page, { hash: "#m=activations&act=tanh" });
    await expect(page.locator("#act-fn")).toHaveValue("tanh");
    await expect(page.locator("#act-readout")).toContainText("f(1.0) = 0.7616");
    await expect(page.locator("#notice")).toBeHidden();
    await page.goto(`${PAGE}#m=activations&act=swish`);
    await expect(page.locator("#notice")).toContainText("act");
    await expect(page.locator("#act-fn")).toHaveValue("tanh"); // unchanged
  });
});

test.describe("demo: softmax and cross-entropy", () => {
  test("probabilities, cross-entropy for each true class and the temperature", async ({ page }) => {
    await open(page, { hash: "#m=loss" });
    const row = (i) => page.locator(`#loss-table tr[data-cls="${i}"]`);
    const ref = FIX.losses.softmax.find((c) => String(c.logits) === "2,1,-1" && c.temperature === 1);
    for (let i = 0; i < 3; i++) close(await dataNumber(row(i), "p"), ref.softmax[i]);
    close(await dataNumber(page.locator("#loss-readout [data-ce]"), "ce"), ref.crossEntropy[0]);
    await expect(page.locator("#loss-readout")).toContainText("−ln(0.705) = 0.349");
    await expect(row(0).locator("th")).toHaveText("cat (true)");
    await page.locator("#loss-target-2").check();
    close(await dataNumber(page.locator("#loss-readout [data-ce]"), "ce"), ref.crossEntropy[2]);
    await expect(row(2).locator("th")).toHaveText("bird (true)");
    // Temperature 0.5 with the keyboard: five steps down from 1.0.
    await page.locator("#loss-temp").focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft");
    const sharp = FIX.losses.softmax.find((c) => String(c.logits) === "2,1,-1" && c.temperature === 0.5);
    await expect(page.locator('output[for="loss-temp"]')).toHaveText("0.5");
    for (let i = 0; i < 3; i++) close(await dataNumber(row(i), "p"), sharp.softmax[i]);
    close(await dataNumber(page.locator("#loss-readout [data-ce]"), "ce"), sharp.crossEntropy[2]);
    await expect(page.locator("#loss-readout")).toContainText("Sum of the probabilities: 1.000");
    await page.locator("#demo-loss").getByRole("button", { name: "Reset" }).click();
    await expect(page.locator("#loss-target-0")).toBeChecked();
    close(await dataNumber(page.locator("#loss-readout [data-ce]"), "ce"), ref.crossEntropy[0]);
  });
});

test.describe("demo: backpropagation stepper", () => {
  test("steps through the forward and backward pass and ends on the values autograd gives", async ({ page }) => {
    await open(page, { hash: "#m=backprop" });
    const demo = page.locator("#demo-backprop");
    const ref = FIX.graph[0];
    await expect(page.locator("#bp-count")).toHaveText("Step 0 of 20");
    await expect(demo.getByRole("button", { name: "Previous step" })).toBeDisabled();
    await expect(page.locator('#bp-table tr[data-node="u1"] td.value')).toHaveText("–");
    const next = demo.getByRole("button", { name: "Next step" });
    await next.click();
    await expect(page.locator("#bp-explain")).toHaveText("Forward 1 of 7: u₁ = w₁ · x₁ = 0.5000 · 2.0000 = 1.0000");
    await expect(page.locator('#bp-table tr[data-node="u1"] td.value')).toHaveText("1.0000");
    // Keyboard: the button is operated with Enter and Space.
    await next.focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
    for (let i = 0; i < 3; i++) await page.keyboard.press("Space");
    await expect(page.locator("#bp-explain")).toHaveText("Forward 7 of 7: L = e² = (−0.5622)² = 0.3160");
    await expect(page.locator('#bp-table tr[data-node="L"] td.grad')).toHaveText("–");
    await next.click();
    await expect(page.locator("#bp-explain")).toHaveText("Backward 1 of 13: ∂L/∂L = 1");
    await next.click();
    await expect(page.locator("#bp-explain")).toHaveText("Backward 2 of 13: ∂L/∂e = ∂L/∂L · 2·e = 1.0000 · (−1.1244) = −1.1244");
    await next.click();
    await next.click();
    await expect(page.locator("#bp-explain")).toContainText("∂L/∂z = ∂L/∂p · p·(1 − p) = (−1.1244) · 0.2461 = −0.2767");
    await expect(demo.locator("svg.graph g.node.current")).toHaveCount(1);
    await demo.getByRole("button", { name: "Show all steps" }).click();
    await expect(page.locator("#bp-count")).toHaveText("Step 20 of 20");
    await expect(page.locator("#bp-explain")).toContainText("All gradients are known.");
    await expect(next).toBeDisabled();
    for (const id of Object.keys(ref.values)) {
      const row = page.locator(`#bp-table tr[data-node="${id}"]`);
      close(await dataNumber(row.locator("td.value"), "value"), ref.values[id], 1e-9);
      close(await dataNumber(row.locator("td.grad"), "grad"), ref.grads[id], 1e-9);
    }
    await expect(page.locator('#bp-table tr[data-node="w1"] td.grad')).toHaveText("−0.5535");
    await demo.getByRole("button", { name: "Previous step" }).click();
    await expect(page.locator("#bp-count")).toHaveText("Step 19 of 20");
    await demo.getByRole("button", { name: "Reset" }).click();
    await expect(page.locator("#bp-count")).toHaveText("Step 0 of 20");
    await expect(demo.locator("svg.graph")).toHaveAttribute("aria-label", /Computation graph/);
  });
});

test.describe("demo: optimiser race", () => {
  const losses = async (page) => Object.fromEntries(await page.locator("#race-table tr[data-opt]").evaluateAll((rows) => rows.map((r) => [r.dataset.opt, Number(r.dataset.loss)])));

  test("stepping gives the same losses as the optimiser rules, for any settings", async ({ page }) => {
    await open(page, { hash: "#m=optimisers" });
    const demo = page.locator("#demo-race");
    await expect(demo.locator(".chart-summary")).toHaveText("All four optimisers are at the starting point.");
    await demo.getByRole("button", { name: "10 steps" }).click();
    await demo.getByRole("button", { name: "1 step", exact: true }).click();
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-steps", "11");
    const expected = race({ surface: "valley", lr: 0.05, steps: 11 });
    const shown = await losses(page);
    for (const id of Object.keys(shown)) close(shown[id], expected.losses[id].at(-1), 1e-7);
    await expect(page.locator("#race-table caption")).toHaveText("Loss after 11 steps");
    // Another surface, a schedule, noise and a seed: still the pure function's numbers.
    await page.locator("#race-surface").selectOption("banana");
    await page.locator("#race-schedule").selectOption("cosine");
    await page.locator("#race-noise").selectOption("some");
    await page.locator("#race-seed").fill("42");
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-steps", "0");
    for (let i = 0; i < 3; i++) await demo.getByRole("button", { name: "10 steps" }).click();
    const noisy = race({ surface: "banana", lr: 0.05, steps: 30, noise: 2, seed: 42, schedule: "cosine" });
    const shown2 = await losses(page);
    for (const id of Object.keys(shown2)) close(shown2[id], noisy.losses[id].at(-1), 1e-7);
    await expect(demo.locator("svg.plot").first()).toHaveAttribute("aria-label", /Rosenbrock/);
    await demo.locator(".table-toggle").click();
    await expect(demo.locator(".chart-table tbody tr")).toHaveCount(3); // steps 0, 10, 20
    expect(await demo.innerText()).not.toMatch(BROKEN_TEXT);
  });

  test("a learning rate above 0.1 makes plain SGD diverge in the valley, and it is reported, not drawn as NaN", async ({ page }) => {
    await open(page, { hash: "#m=optimisers" });
    const demo = page.locator("#demo-race");
    await page.locator("#race-lr").focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight"); // 0.05 -> 0.07 -> 0.09 -> 0.11
    await expect(page.locator('output[for="race-lr"]')).toHaveText("0.110");
    for (let i = 0; i < 20; i++) await demo.getByRole("button", { name: "10 steps" }).click();
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-steps", "200");
    await expect(page.locator('#race-table tr[data-opt="sgd"]')).toContainText(/diverged at step \d+/);
    await expect(page.locator('#race-table tr[data-opt="adam"]')).toContainText("running");
    expect(await demo.innerText()).not.toMatch(BROKEN_TEXT);
    expect(await demo.locator("svg.plot path.line").evaluateAll((paths) => paths.map((p) => p.getAttribute("d")).join(" "))).not.toMatch(/NaN|Infinity/);
    await expect(demo.getByRole("button", { name: "10 steps" })).toBeDisabled();
    // An invalid seed is refused with a message and changes nothing.
    await page.locator("#race-seed").fill("0");
    await expect(page.locator("#race-error")).toHaveText("The seed must be a whole number from 1 to 999999.");
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-steps", "200");
    await page.locator("#race-seed").fill("<b>7</b>");
    await expect(page.locator("#race-error")).toBeVisible();
    await page.locator("#race-seed").fill("7");
    await expect(page.locator("#race-error")).toBeHidden();
  });

  test("Run animates to the end, can be paused, and pauses by itself when the page is hidden", async ({ page }) => {
    await open(page, { hash: "#m=optimisers" });
    const demo = page.locator("#demo-race");
    const body = demo.locator(".demo-body");
    const steps = async () => Number(await body.getAttribute("data-steps"));
    await demo.getByRole("button", { name: "Run" }).click();
    await expect(demo.getByRole("button", { name: "Pause" })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(steps).toBeGreaterThan(4);
    await demo.getByRole("button", { name: "Pause" }).click();
    await expect(page.locator("#race-status")).toHaveText(/Paused at step \d+\./);
    const paused = await steps();
    expect(paused).toBeLessThan(200);
    await page.waitForTimeout(250);
    expect(await steps()).toBe(paused);
    await demo.getByRole("button", { name: "Run" }).click();
    await expect.poll(steps).toBeGreaterThan(paused);
    await setHidden(page, true);
    await expect(page.locator("#race-status")).toHaveText("Paused, because the page was hidden. Press Run to continue.");
    const hiddenAt = await steps();
    await page.waitForTimeout(250);
    expect(await steps()).toBe(hiddenAt);
    await setHidden(page, false);
    await page.waitForTimeout(150);
    expect(await steps(), "it does not start again by itself").toBe(hiddenAt);
    await demo.getByRole("button", { name: "Run" }).click();
    await expect(body).toHaveAttribute("data-steps", "200", { timeout: 20_000 });
    await expect(page.locator("#race-status")).toHaveText("Finished: 200 steps.");
    await expect(demo.getByRole("button", { name: "Run" })).toBeDisabled();
  });
});

test.describe("demo: training a network", () => {
  const fact = (page, prefix, name) => dataNumber(page.locator(`#${prefix}-facts dd[data-${name}]`), name);

  test("the default network reaches a low loss on the circles within the step limit", async ({ page }) => {
    await open(page, { hash: "#m=training" });
    const demo = page.locator("#demo-train");
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-status", "ready");
    expect(await fact(page, "train", "steps")).toBe(0);
    const initial = await fact(page, "train", "train");
    expect(Math.abs(initial - Math.LN2)).toBeLessThan(0.15);
    await demo.getByRole("button", { name: "1 step", exact: true }).click();
    expect(await fact(page, "train", "steps")).toBe(1);
    for (let i = 0; i < 3; i++) await demo.getByRole("button", { name: "100 steps" }).click();
    expect(await fact(page, "train", "steps")).toBe(301);
    expect(await fact(page, "train", "train")).toBeLessThan(0.05);
    expect(await fact(page, "train", "val")).toBeLessThan(0.05);
    expect(await fact(page, "train", "acc")).toBeGreaterThan(0.97);
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-status", "training");
    await expect(page.locator("#train-status")).toHaveText(/^Step 301: training loss 0\.0\d+, validation loss 0\.0\d+\.$/);
    await expect(page.locator("#train-grads tbody tr")).toHaveCount(3);
    await expect(demo.locator(".chart")).toHaveCount(2);
    await expect(demo.locator("svg.plot").nth(1)).toHaveAttribute("aria-label", /training loss \(solid\) and validation loss \(dashed\)/);
    await expect(demo.locator(".chart-summary").first()).toHaveText(/classifies 100% of the training points and \d+% of the validation points/);
    // The numbers behind both charts.
    for (const toggle of await demo.locator(".table-toggle").all()) await toggle.click();
    await expect(demo.locator(".chart-table").nth(1).locator("tbody tr").first()).toContainText("0");
    await expect(demo.locator(".chart-table").nth(0).locator("tbody tr")).toHaveCount(5);
    expect(await demo.innerText()).not.toMatch(BROKEN_TEXT);
  });

  test("a far too high learning rate is reported as diverged and never shows NaN", async ({ page }) => {
    await open(page, { hash: "#m=training" });
    const demo = page.locator("#demo-train");
    await page.locator("#train-lr").focus();
    await page.keyboard.press("End");
    await expect(page.locator('output[for="train-lr"]')).toHaveText("10.000");
    await demo.getByRole("button", { name: "100 steps" }).click();
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-status", "diverged");
    await expect(page.locator("#train-status")).toHaveText(/^Diverged at step \d+: the loss grew instead of shrinking/);
    await expect(demo.getByRole("button", { name: "100 steps" })).toBeDisabled();
    await expect(demo.getByRole("button", { name: "Run" })).toBeDisabled();
    expect(await demo.innerText()).not.toMatch(BROKEN_TEXT);
    const drawn = await demo.locator("svg.plot path.line").evaluateAll((paths) => paths.map((p) => p.getAttribute("d")).join(" "));
    expect(drawn).not.toMatch(/NaN|Infinity/);
    expect(Number.isFinite(await fact(page, "train", "train"))).toBe(true);
    // The same with SGD and ReLU.
    await page.locator("#train-opt").selectOption("sgd");
    await page.locator("#train-act").selectOption("relu");
    await page.locator("#train-layers").fill("3");
    await page.locator("#train-width").fill("16");
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-status", "ready");
    await demo.getByRole("button", { name: "100 steps" }).click();
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-status", "diverged");
    expect(await demo.innerText()).not.toMatch(BROKEN_TEXT);
    await page.locator("#train-lr").fill("3");
    await demo.getByRole("button", { name: "Start over" }).click();
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-status", "ready");
  });

  test("Run trains frame by frame, pauses on request and when the page is hidden, and does not restart by itself", async ({ page }) => {
    await open(page, { hash: "#m=training" });
    const demo = page.locator("#demo-train");
    const steps = () => fact(page, "train", "steps");
    await demo.getByRole("button", { name: "Run" }).click();
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-status", "running");
    await expect.poll(steps).toBeGreaterThan(5);
    await setHidden(page, true);
    await expect(demo.locator(".demo-body")).toHaveAttribute("data-status", "paused");
    await expect(page.locator("#train-status")).toHaveText("Paused, because the page was hidden. Press Run to continue.");
    const at = await steps();
    await page.waitForTimeout(300);
    expect(await steps()).toBe(at);
    await setHidden(page, false);
    await page.waitForTimeout(200);
    expect(await steps()).toBe(at);
    await demo.getByRole("button", { name: "Run" }).click();
    await expect.poll(steps).toBeGreaterThan(at + 5);
    await demo.getByRole("button", { name: "Pause" }).click();
    await expect(page.locator("#train-status")).toHaveText(/^Step \d+: training loss/);
    const stopped = await steps();
    await page.waitForTimeout(250);
    expect(await steps()).toBe(stopped);
    // Leaving the module stops the loop too.
    await demo.getByRole("button", { name: "Run" }).click();
    await page.goto(`${PAGE}#m=intro`);
    await expect(page.locator("#view-title")).toHaveText("What deep learning is");
    await page.goto(`${PAGE}#m=training`);
    await expect(page.locator("#demo-train .demo-body")).not.toHaveAttribute("data-status", "running");
  });

  test("data set and seed come from the link, are written back to it, and a bad seed shows no network", async ({ page }) => {
    await open(page, { hash: "#m=training&ds=xor&seed=12" });
    await expect(page.locator("#train-dataset")).toHaveValue("xor");
    await expect(page.locator("#train-seed")).toHaveValue("12");
    await expect(page.locator("#demo-train svg.plot").first()).toHaveAttribute("aria-label", /XOR/);
    const before = await page.locator("#train-facts dd[data-train]").getAttribute("data-train");
    await page.locator("#train-seed").fill("13");
    await expect(page).toHaveURL(/#m=training&ds=xor&seed=13$/);
    await expect(page.locator("#train-facts dd[data-train]")).not.toHaveAttribute("data-train", before);
    await page.locator("#train-dataset").selectOption("spirals");
    await expect(page).toHaveURL(/#m=training&ds=spirals&seed=13$/);
    for (const bad of ["", "0", "1.5", "1000000", "<img src=x onerror=alert(1)>"]) {
      await page.locator("#train-seed").fill(bad);
      await expect(page.locator("#train-error")).toHaveText("The seed must be a whole number from 1 to 999999.");
      await expect(page.locator("#demo-train .demo-body")).toHaveAttribute("data-status", "error");
      await expect(page.locator("#train-facts dd")).toHaveCount(0);
      await expect(page.locator("#demo-train").getByRole("button", { name: "100 steps" })).toBeDisabled();
    }
    await expect(page.locator("#content img")).toHaveCount(0);
    await page.locator("#train-seed").fill("7");
    await expect(page.locator("#train-error")).toBeHidden();
    await expect(page.locator("#demo-train .demo-body")).toHaveAttribute("data-status", "ready");
    // An invalid data set or seed in the link is ignored and reported.
    await page.goto(`${PAGE}#m=training&ds=moons&seed=99999999`);
    await expect(page.locator("#notice")).toContainText("ds, seed");
    await expect(page.locator("#train-dataset")).toHaveValue("spirals");
  });

  test("regularisation: weight decay keeps the validation loss far below the unregularised run", async ({ page }) => {
    await open(page, { hash: "#m=regularisation" });
    const demo = page.locator("#demo-reg");
    const run = async () => {
      for (let i = 0; i < 5; i++) await demo.getByRole("button", { name: "100 steps" }).click();
      return { train: await fact(page, "reg", "train"), val: await fact(page, "reg", "val"), best: await fact(page, "reg", "best") };
    };
    const plain = await run();
    expect(plain.train).toBeLessThan(0.1);
    expect(plain.val).toBeGreaterThan(1.5);
    expect(plain.best).toBeGreaterThan(0);
    expect(plain.best).toBeLessThan(200);
    await expect(demo.locator(".chart-summary").nth(1)).toContainText(`at step ${plain.best}`);
    await page.locator("#reg-decay").selectOption("0.01");
    await expect(page.locator("#reg-status")).toHaveText("New network with fresh random weights. Nothing trained yet.");
    expect(await fact(page, "reg", "steps")).toBe(0);
    const decayed = await run();
    expect(decayed.val).toBeLessThan(plain.val / 2);
    await page.locator("#reg-decay").selectOption("0");
    await page.locator("#reg-dropout").selectOption("0.3");
    const dropped = await run();
    expect(dropped.val).toBeLessThan(plain.val);
    expect(await demo.innerText()).not.toMatch(BROKEN_TEXT);
  });
});

test.describe("demo: convolution", () => {
  const values = async (page) => JSON.parse(await page.locator("#conv-output").getAttribute("data-values"));
  const fixture = (name, stride, padding) => FIX.conv.conv.find((c) => c.name === name && c.stride === stride && c.padding === padding).out;
  const same = (a, b) => {
    expect(a.length).toBe(b.length);
    a.forEach((row, i) => row.forEach((v, j) => close(v, b[i][j], 1e-6)));
  };

  test("the edge kernel's feature map matches torch.nn.functional.conv2d, as do stride, padding and the other kernels", async ({ page }) => {
    await open(page, { hash: "#m=cnn" });
    same(await values(page), fixture("edgeV", 1, 0));
    await expect(page.locator("#conv-size")).toHaveText("12 × 12 input, 3 × 3 kernel, stride 1, padding 0 → 10 × 10.");
    await expect(page.locator("#conv-output rect.heat")).toHaveCount(100);
    await page.locator("#conv-padding").selectOption("1");
    same(await values(page), fixture("edgeV", 1, 1));
    await expect(page.locator("#conv-size")).toContainText("→ 12 × 12.");
    await page.locator("#conv-stride").selectOption("2");
    same(await values(page), fixture("edgeV", 2, 1));
    await expect(page.locator("#conv-size")).toContainText("→ 6 × 6.");
    for (const name of ["edgeH", "outline", "blur", "sharpen", "identity"]) {
      await page.locator("#conv-preset").selectOption(name);
      same(await values(page), fixture(name, 2, 1));
    }
    await page.locator("#conv-pool").selectOption("max");
    await expect(page.locator("#conv-size")).toHaveText("12 × 12 input, 3 × 3 kernel, stride 2, padding 1 → 6 × 6. Max pooling 2 × 2 → 3 × 3.");
    expect((await values(page)).length).toBe(3);
    const figures = page.locator("#demo-conv .chart");
    await expect(figures).toHaveCount(2);
    await expect(figures.nth(0).locator("svg")).toHaveAttribute("aria-label", /12 by 12 greyscale picture/);
    await expect(figures.nth(1).locator("svg")).toHaveAttribute("aria-label", "Feature map of 3 by 3 values; blue is positive, orange negative.");
    await figures.nth(1).locator(".table-toggle").click();
    await expect(figures.nth(1).locator(".chart-table tbody tr")).toHaveCount(3);
  });

  test("an edited kernel is used; anything that is not a number in range hides the feature map and says why", async ({ page }) => {
    await open(page, { hash: "#m=cnn" });
    const cell = page.locator("#conv-k11");
    await cell.fill("3");
    await expect(page.locator("#conv-preset")).toHaveValue("custom");
    const out = await values(page);
    const base = fixture("edgeV", 1, 0);
    // Adding 3 to the centre weight adds 3 times the centre pixel: row 1, column 1 of the output sees pixel (2, 2) = 1.
    close(out[1][1], base[1][1] + 3 * 1, 1e-6);
    await cell.fill("0,5"); // a decimal comma is accepted
    close((await values(page))[1][1], base[1][1] + 0.5, 1e-6);
    for (const bad of ["", "abc", "1e9", "99", "<img src=x onerror=alert(1)>", "--1"]) {
      await cell.fill(bad);
      await expect(page.locator("#conv-error")).toHaveText("Every kernel weight must be a number from -20 to 20. The feature map is hidden until all nine are valid.");
      await expect(page.locator("#conv-output")).toHaveAttribute("data-values", "");
      await expect(page.locator("#conv-output rect")).toHaveCount(0);
      await expect(page.locator("#conv-size")).toBeHidden();
    }
    await expect(page.locator("#content img")).toHaveCount(0);
    await expect(cell).toHaveValue("--1"); // what was typed stays as text in the box
    await page.locator("#demo-conv").getByRole("button", { name: "Reset" }).click();
    await expect(page.locator("#conv-error")).toBeHidden();
    await expect(page.locator("#conv-preset")).toHaveValue("edgeV");
    same(await values(page), base);
  });

  test("the output-size calculator applies the formula and explains invalid input", async ({ page }) => {
    await open(page, { hash: "#m=cnn" });
    const result = page.locator("#outsize-result");
    await expect(result).toHaveText("⌊(32 + 2·1 − 3) / 1⌋ + 1 = 32");
    await page.locator("#outsize-n").fill("28");
    await page.locator("#outsize-k").fill("5");
    await page.locator("#outsize-p").fill("0");
    await expect(result).toHaveAttribute("data-out", "24");
    await page.locator("#outsize-s").fill("2");
    await expect(result).toHaveText("⌊(28 + 2·0 − 5) / 2⌋ + 1 = 12");
    await page.locator("#outsize-k").fill("40");
    await expect(result).toHaveText("The kernel is larger than the input plus its padding, so there is no output.");
    expect(await result.getAttribute("data-out")).toBeNull();
    await page.locator("#outsize-k").fill("3");
    for (const [bad, message] of [["0", "The stride must be a whole number from 1 to 64."], ["2.5", "The stride must be a whole number from 1 to 64."], ["", "The stride must be a whole number from 1 to 64."], ["1e2", "The stride must be a whole number from 1 to 64."], ["<i>", "The stride must be a whole number from 1 to 64."]]) {
      await page.locator("#outsize-s").fill(bad);
      await expect(result).toHaveText(message);
    }
    await page.locator("#outsize-s").fill("1");
    await expect(result).toHaveAttribute("data-out", "26");
  });
});

test.describe("demo: attention", () => {
  const weights = (page) => page.locator("#attention-weights tbody tr").evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll("td.weight")].map((c) => Number(c.dataset.w))));

  test("the weights match PyTorch, every row sums to 1, and the numbers are in the cells", async ({ page }) => {
    await open(page, { hash: "#m=sequences" });
    const shown = await weights(page);
    const ref = FIX.attention[0];
    expect(shown).toHaveLength(4);
    shown.forEach((row, i) => {
      row.forEach((w, j) => close(w, ref.weights[i][j], 1e-7));
      close(row.reduce((a, b) => a + b, 0), 1, 1e-6);
    });
    await expect(page.locator("#attention-weights tbody tr").nth(1).locator("td.weight").nth(1)).toHaveText("0.362");
    await expect(page.locator("#attention-weights td.sum")).toHaveText(["1.000", "1.000", "1.000", "1.000"]);
    await expect(page.locator("#attention-output tbody tr").first().locator("td").first()).toHaveText(ref.output[0][0].toFixed(3));
    // The tint follows the weight (set as a custom property), the value is text.
    const tint = await page.locator("#attention-weights td.weight").first().evaluate((cell) => cell.style.getPropertyValue("--w"));
    close(Number(tint), ref.weights[0][0], 1e-7);
  });

  test("editing a vector changes the weights; rows still sum to 1; invalid input hides them", async ({ page }) => {
    await open(page, { hash: "#m=sequences" });
    const before = await weights(page);
    const input = page.getByLabel("“cat”, component 1");
    await input.fill("3");
    const after = await weights(page);
    expect(after[1][1]).toBeGreaterThan(before[1][1] + 0.3); // "cat" now attends mostly to itself
    for (const row of after) close(row.reduce((a, b) => a + b, 0), 1, 1e-6);
    for (const bad of ["", "x", "4", "-3.5", "<img src=x onerror=alert(1)>"]) {
      await input.fill(bad);
      await expect(page.locator("#attention-error")).toHaveText("Every component must be a number from -3 to 3. The weights are hidden until all are valid.");
      await expect(page.locator("#attention-weights table")).toHaveCount(0);
      await expect(page.locator("#attention-output table")).toHaveCount(0);
    }
    await expect(page.locator("#content img")).toHaveCount(0);
    await page.locator("#demo-attention").getByRole("button", { name: "Reset" }).click();
    await expect(page.locator("#attention-error")).toBeHidden();
    expect(await weights(page)).toEqual(before);
  });
});

test.describe("demo: temperature and top-k", () => {
  const rows = (page) => page.locator("#sampling-table tr[data-token]").evaluateAll((list) => list.map((r) => ({ token: r.dataset.token, p: Number(r.dataset.p), count: Number(r.dataset.count) })));
  const reference = (temperature, topK) => FIX.sampling.find((c) => String(c.logits) === String(FIX.builtIns.nextLogits) && c.temperature === temperature && c.topK === topK).probabilities;

  test("probabilities match PyTorch for temperature and top-k, and the settings are kept in the link", async ({ page }) => {
    await open(page, { hash: "#m=transformers" });
    (await rows(page)).forEach((row, i) => close(row.p, reference(1, 8)[i], 1e-7));
    await page.locator("#sampling-k").focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft");
    await expect(page.locator('output[for="sampling-k"]')).toHaveText("3");
    let shown = await rows(page);
    shown.forEach((row, i) => close(row.p, reference(1, 3)[i], 1e-7));
    expect(shown.filter((r) => r.p > 0).map((r) => r.token)).toEqual(["mat", "sofa", "floor"]);
    await expect(page.locator('#sampling-table tr[data-token="roof"]')).toContainText("0 (removed by top-k)");
    await page.locator("#sampling-temp").focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft");
    await expect(page.locator('output[for="sampling-temp"]')).toHaveText("0.5");
    shown = await rows(page);
    shown.forEach((row, i) => close(row.p, reference(0.5, 3)[i], 1e-7));
    await expect(page).toHaveURL(/#m=transformers&temp=0\.5&k=3$/);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator('output[for="sampling-temp"]')).toHaveText("0.5");
    await expect(page.locator('output[for="sampling-k"]')).toHaveText("3");
    await page.goto(`${PAGE}#m=transformers&temp=7&k=0`);
    await expect(page.locator("#notice")).toContainText("temp, k");
  });

  test("draws are counted, follow the probabilities, are repeatable and stop at the limit", async ({ page }) => {
    await open(page, { hash: "#m=transformers&temp=1&k=3" });
    const demo = page.locator("#demo-sampling");
    await demo.getByRole("button", { name: "Draw 1 token" }).click();
    await expect(page.locator("#sampling-status")).toHaveText(/^Drew “(mat|sofa|floor)”\. 1 drawn in total\.$/);
    const first = await page.locator("#sampling-prompt strong").getAttribute("data-last");
    await expect(page.locator("#sampling-prompt")).toHaveText(`“The cat sat on the ${first}”`);
    await demo.getByRole("button", { name: "Draw 100 tokens" }).click();
    const shown = await rows(page);
    expect(shown.reduce((sum, r) => sum + r.count, 0)).toBe(101);
    expect(shown.filter((r) => r.p === 0).every((r) => r.count === 0)).toBe(true);
    for (const r of shown.filter((x) => x.p > 0)) expect(Math.abs(r.count / 101 - r.p)).toBeLessThan(0.15);
    // The same clicks give the same result after a reset.
    await demo.getByRole("button", { name: "Reset" }).click();
    await page.locator("#sampling-k").fill("3");
    await demo.getByRole("button", { name: "Draw 1 token" }).click();
    await expect(page.locator("#sampling-prompt strong")).toHaveAttribute("data-last", first);
    await demo.getByRole("button", { name: "Draw 100 tokens" }).click();
    expect((await rows(page)).map((r) => r.count)).toEqual(shown.map((r) => r.count));
    // Changing a setting clears the counts.
    await page.locator("#sampling-k").fill("2");
    await expect(page.locator("#sampling-status")).toHaveText("The setting changed, so the counts were cleared.");
    expect((await rows(page)).every((r) => r.count === 0)).toBe(true);
    for (let i = 0; i < 10; i++) await demo.getByRole("button", { name: "Draw 100 tokens" }).click();
    await expect(demo.getByRole("button", { name: "Draw 100 tokens" })).toBeDisabled();
    await expect(demo.getByRole("button", { name: "Draw 1 token" })).toBeDisabled();
    expect((await rows(page)).reduce((sum, r) => sum + r.count, 0)).toBe(1000);
  });
});

test.describe("quiz", () => {
  test("a wrong and a right answer both get an explanation; nothing chosen gets a prompt", async ({ page }) => {
    await open(page, { hash: "#m=neuron" });
    const q = page.locator(".question").first();
    const feedback = page.locator("#quiz-neuron-0-feedback");
    await expect(feedback).toHaveAttribute("aria-live", "polite");
    await q.getByRole("button", { name: "Check the answer" }).click();
    await expect(feedback).toHaveText("Choose an answer first.");
    await q.getByLabel("2.75").check();
    await q.getByRole("button", { name: "Check the answer" }).click();
    await expect(feedback).toHaveAttribute("data-result", "wrong");
    await expect(feedback).toHaveText("Not quite. 0.5·2 + 1.5·(−1) + 0.25 = 1 − 1.5 + 0.25 = −0.25.");
    await expect(page.locator("#quiz-score")).toHaveText("0 of 3 correct (1 answered).");
    // Keyboard: arrow to the next answer, Tab to the button, Enter.
    await q.getByLabel("2.75").focus();
    await page.keyboard.press("ArrowDown");
    await expect(q.getByLabel("−0.25", { exact: true })).toBeChecked();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(feedback).toHaveAttribute("data-result", "right");
    await expect(feedback).toContainText("Correct.");
    await expect(page.locator("#quiz-score")).toHaveText("1 of 3 correct (1 answered).");
  });

  test("answers survive a reload and count in the progress view", async ({ page }) => {
    await open(page, { hash: "#m=cnn" });
    const questions = page.locator(".question");
    for (let i = 0; i < 3; i++) {
      await questions.nth(i).locator("input").nth(CONTENT.en.cnn.quiz[i].correct).check();
      await questions.nth(i).getByRole("button", { name: "Check the answer" }).click();
    }
    await expect(page.locator("#quiz-score")).toHaveText("3 of 3 correct (3 answered).");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#quiz-cnn-1-feedback")).toHaveAttribute("data-result", "right");
    await expect(page.locator(".question").nth(1).locator("input").nth(1)).toBeChecked();
    await page.goto(`${PAGE}#m=progress`);
    await expect(page.locator('tr[data-module="cnn"]')).toContainText("3 of 3 correct");
    await expect(page.locator('tr[data-module="intro"]')).toContainText("Not started (3 questions)");
    await expect(page.locator("#meter-quiz")).toHaveAttribute("value", "3");
  });

  test("every question in every module can be answered correctly", async ({ page }) => {
    test.slow();
    await open(page);
    let total = 0;
    for (const id of MODULE_IDS) {
      await page.goto(`${PAGE}#m=${id}`);
      await expect(page.locator("#view-title")).toHaveText(CONTENT.en[id].title);
      const questions = page.locator(".question");
      for (let i = 0; i < CONTENT.en[id].quiz.length; i++) {
        await questions.nth(i).locator("input").nth(CONTENT.en[id].quiz[i].correct).check();
        await questions.nth(i).getByRole("button", { name: "Check the answer" }).click();
        await expect(page.locator(`#quiz-${id}-${i}-feedback`)).toHaveAttribute("data-result", "right");
        total += 1;
      }
    }
    await page.goto(`${PAGE}#m=progress`);
    await expect(page.locator("#meter-quiz")).toHaveAttribute("value", String(total));
    await expect(page.locator("#meter-quiz")).toHaveAttribute("max", String(total));
  });
});

test.describe("progress", () => {
  test("modules marked done show in the list, survive a reload and can be undone", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, { hash: "#m=activations" });
    await expect(page.locator("#nav-progress")).toHaveText("0 of 14 modules done");
    const done = page.locator("#mark-done");
    await expect(done).toHaveAttribute("aria-pressed", "false");
    await done.click();
    await expect(done).toHaveAttribute("aria-pressed", "true");
    await expect(done).toHaveText("✓ Done (click to undo)");
    await expect(page.locator('#nav-list a[data-view="activations"]')).toContainText("✓ done");
    await expect(page.locator("#nav-progress")).toHaveText("1 of 14 modules done");
    await expect(page.locator("#status")).toHaveText("“Activation functions” marked as done.");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#mark-done")).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), `${NS}.progress`))).toEqual({ v: 1, done: ["activations"], quiz: {}, roadmap: [] });
    await page.locator("#mark-done").click();
    await expect(page.locator("#nav-progress")).toHaveText("0 of 14 modules done");
  });

  test("the roadmap checklist is saved and shown in the progress view; clearing asks first, inside the page", async ({ page }) => {
    await open(page, { hash: "#m=next" });
    await page.getByLabel(/Use NumPy arrays/).check();
    await page.getByLabel(/Train an MLP/).check();
    await expect(page.locator("#roadmap-count")).toHaveText("2 of 12 steps ticked off.");
    await page.locator("#mark-done").click();
    await page.goto(`${PAGE}#m=progress`);
    await expect(page.locator("#meter-roadmap")).toHaveAttribute("value", "2");
    await expect(page.locator("#meter-modules")).toHaveAttribute("value", "1");
    await expect(page.locator('tr[data-module="next"]')).toHaveAttribute("data-done", "true");
    await expect(page.locator('tr[data-module="next"]')).toContainText("✓ Done");
    await page.locator("#clear-progress").click();
    await expect(page.locator("#clear-question")).toHaveText("Clear all progress, quiz answers and roadmap marks? This cannot be undone.");
    await expect(page.locator("#clear-yes")).toBeFocused();
    await page.locator("#clear-no").click();
    await expect(page.locator("#clear-question")).toHaveCount(0);
    await expect(page.locator("#meter-roadmap")).toHaveAttribute("value", "2");
    await page.locator("#clear-progress").click();
    await page.locator("#clear-yes").click();
    await expect(page.locator("#status")).toHaveText("Your progress has been cleared.");
    await expect(page.locator("#meter-roadmap")).toHaveAttribute("value", "0");
    await expect(page.locator("#meter-modules")).toHaveAttribute("value", "0");
    await expect(page.locator('tr[data-module="next"]')).toHaveAttribute("data-done", "false");
    expect(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), `${NS}.progress`))).toEqual({ v: 1, done: [], quiz: {}, roadmap: [] });
    await page.goto(`${PAGE}#m=next`);
    await expect(page.getByLabel(/Use NumPy arrays/)).not.toBeChecked();
  });

  test("corrupt saved progress is set aside, not lost, and the page still works", async ({ page }) => {
    await open(page, { hash: "#m=intro", local: { [`${NS}.progress`]: '{"v":1,"done":"<img src=x onerror=alert(1)>"' } });
    await expect(page.locator("#notice")).toContainText("The saved progress could not be read.");
    const keys = await page.evaluate((ns) => Object.keys(localStorage).filter((k) => k.startsWith(`${ns}.progress.backup-`)), NS);
    expect(keys).toHaveLength(1);
    expect(await page.evaluate((key) => localStorage.getItem(key), keys[0])).toBe('{"v":1,"done":"<img src=x onerror=alert(1)>"');
    await page.locator("#mark-done").click();
    await expect(page.locator("#nav-progress")).toHaveText("1 of 14 modules done");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice")).toBeHidden();
    expect(await page.evaluate((ns) => Object.keys(localStorage).filter((k) => k.startsWith(`${ns}.progress.backup-`)).length, NS)).toBe(1);
    await page.locator("#notice-close").evaluate((b) => b.click());
  });

  test("stored progress with unknown or impossible entries keeps only the valid ones", async ({ page }) => {
    await open(page, { hash: "#m=progress", local: { [`${NS}.progress`]: JSON.stringify({ v: 1, done: ["intro", "hacking"], quiz: { "intro.0": 1, "intro.1": 99, "x.0": 0 }, roadmap: ["numpy", "<b>"] }) } });
    await expect(page.locator("#notice")).toBeHidden();
    await expect(page.locator("#meter-modules")).toHaveAttribute("value", "1");
    await expect(page.locator("#meter-quiz")).toHaveAttribute("value", "1");
    await expect(page.locator("#meter-roadmap")).toHaveAttribute("value", "1");
  });

  test("blocked storage: the course still works for the visit, with a notice", async ({ page }) => {
    await page.addInitScript(() => {
      const refuse = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Object.defineProperty(window, "localStorage", { configurable: true, get: refuse });
    });
    await page.goto(`${PAGE}#m=loss`);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice")).toContainText("does not let the page store anything");
    await page.locator("#mark-done").click();
    await expect(page.locator("#nav-progress")).toHaveText("1 of 14 modules done");
    const q = page.locator(".question").first();
    await q.locator("input").nth(1).check();
    await q.getByRole("button", { name: "Check the answer" }).click();
    await expect(page.locator("#quiz-loss-0-feedback")).toHaveAttribute("data-result", "right");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("#view-title")).toHaveText("Framåtpass och förlust");
  });
});

test.describe("language", () => {
  test("switching to Swedish translates the page, keeps code in English and demo state, and is remembered", async ({ page }) => {
    await open(page, { hash: "#m=training" });
    const demo = page.locator("#demo-train");
    await demo.getByRole("button", { name: "100 steps" }).click();
    const loss = await page.locator("#train-facts dd[data-train]").getAttribute("data-train");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("h1")).toHaveText("Lär dig djupinlärning");
    await expect(page.locator("#view-title")).toHaveText("Träning i praktiken");
    await expect(page.locator('[data-ui-lang="sv"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#status")).toHaveText("Sidan är nu på svenska.");
    // The trained network is still there, now with a decimal comma.
    await expect(page.locator("#train-facts dd[data-train]")).toHaveAttribute("data-train", loss);
    await expect(page.locator("#train-facts dd[data-steps]")).toHaveText("100 / 2000");
    await expect(page.locator("#train-facts dd[data-train]")).toHaveText(/^0,\d{4}$/);
    await expect(demo.getByRole("button", { name: "100 steg" })).toBeVisible();
    await expect(page.locator(".example pre.code")).toContainText("# XOR-like data: the label is 1 when the two coordinates have different signs.");
    await expect(page.locator(".example code")).toHaveAttribute("lang", "en");
    await expect(page.locator(".example .verified")).toContainText(/Kördes \d{4}-\d{2}-\d{2} med Python 3\.\d+\.\d+, PyTorch \d+\.\d+\.\d+ och NumPy \d+\.\d+\.\d+/);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#view-title")).toHaveText("Träning i praktiken");
    expect(await page.evaluate((key) => localStorage.getItem(key), `${NS}.lang`)).toBe("sv");
    await page.locator('[data-ui-lang="en"]').click();
    await expect(page.locator("#view-title")).toHaveText("Training in practice");
  });

  test("without a saved choice the browser language decides", async ({ browser }) => {
    for (const [locale, title] of [["sv-SE", "Vad djupinlärning är"], ["de-DE", "What deep learning is"]]) {
      const context = await browser.newContext({ locale });
      const page = await context.newPage();
      await page.goto(PAGE);
      await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
      await expect(page.locator("#view-title")).toHaveText(title);
      await context.close();
    }
  });

  test("an invalid stored language falls back instead of breaking", async ({ page }) => {
    await open(page, { lang: "<script>alert(1)</script>" });
    await expect(page.locator("#view-title")).toHaveText("What deep learning is");
  });
});

test.describe("links with state", () => {
  test("invalid parts of a link are ignored and reported; HTML in the link stays text", async ({ page }) => {
    await open(page, { hash: "#m=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&evil=%3Cscript%3Ealert(1)%3C/script%3E" });
    await expect(page.locator("#view-title")).toHaveText("What deep learning is");
    await expect(page.locator("#notice-text")).toHaveText("Part of the link was not valid and has been ignored: m, evil.");
    await expect(page.locator("main img, main script")).toHaveCount(0);
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("editing the hash by hand redraws the page; the skip link does not change the view", async ({ page }) => {
    await open(page, { hash: "#m=cnn" });
    await page.evaluate(() => {
      window.location.hash = "#m=glossary";
    });
    await expect(page.locator("#view-title")).toHaveText("Glossary");
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);
    await expect(page.locator("#view-title")).toHaveText("Glossary");
  });
});

test.describe("glossary", () => {
  test("lists 50+ terms in both languages and searches without diacritics", async ({ page }) => {
    await open(page, { hash: "#m=glossary", lang: "sv" });
    expect(await page.locator(".term").count()).toBeGreaterThanOrEqual(50);
    const search = page.locator("#glossary-search");
    await search.fill("karna");
    await expect(page.locator('.term[data-term="kernel"] dt')).toContainText("Kärna (filter)");
    await expect(page.locator('.term[data-term="kernel"] .other')).toHaveText("Kernel (filter)");
    await expect(page.locator('.term[data-term="kernel"] .other')).toHaveAttribute("lang", "en");
    await expect(page.locator("#glossary-count")).toHaveText(/^\d+ termer$/);
    await search.fill("OVERFITTING");
    await expect(page.locator(".term")).toHaveCount(1);
    await expect(page.locator("#glossary-count")).toHaveText("1 term");
    await search.fill("zzzz");
    await expect(page.locator("#glossary-count")).toHaveText("Ingen term matchar.");
    await expect(page.locator(".term")).toHaveCount(0);
    await search.fill("<img src=x onerror=alert(1)>");
    await expect(page.locator("#glossary-count")).toHaveText("Ingen term matchar.");
    await expect(page.locator("#content img")).toHaveCount(0);
    await search.fill("dropout");
    await page.locator('.term[data-term="dropout"] a').click();
    await expect(page.locator("#view-title")).toHaveText("Regularisering och generalisering");
  });
});

test.describe("code examples", () => {
  test("the copy button copies the exact code and says so", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, { hash: "#m=backprop" });
    await page.getByRole("button", { name: "Copy the code" }).click();
    await expect(page.locator("#status")).toHaveText("The code was copied to the clipboard.");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(readFileSync(new URL("./python/backprop.py", import.meta.url), "utf8").trimEnd());
    await expect(page.locator(".example pre.output")).toContainText("dL/dw1 = -0.5535");
    await expect(page.locator(".example .tok-keyword").first()).toHaveText("import");
    await expect(page.locator(".example .tok-comment").first()).toContainText("# forward pass");
  });

  test("when the clipboard is blocked, the code is selected and the visitor is told how to copy", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("denied")) } });
    });
    await open(page, { hash: "#m=neuron" });
    await page.getByRole("button", { name: "Copy the code" }).click();
    await expect(page.locator(".copy-status")).toHaveText(/Copying was blocked, so the code is selected/);
    const selected = await page.evaluate(() => window.getSelection().toString());
    expect(selected).toContain("layer = torch.nn.Linear(in_features=2, out_features=3)");
  });
});

test.describe("print and reduced motion", () => {
  test("print shows the module with its charts and tables, without the controls", async ({ page }) => {
    await open(page, { hash: "#m=sequences" });
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("#view-title")).toBeVisible();
    await expect(page.locator("#attention-weights table")).toBeVisible();
    await expect(page.locator(".example pre.code")).toBeVisible();
    for (const hidden of [".site-header", ".course-nav", "#demo-attention .controls", ".pager", "#mark-done", ".copy", ".question .btn"]) await expect(page.locator(hidden).first()).toBeHidden();
    await page.goto(`${PAGE}#m=activations`);
    await expect(page.locator("#demo-activations svg.plot")).toBeVisible();
    await expect(page.locator("#demo-activations .table-toggle")).toBeHidden();
  });

  test("with reduced motion nothing runs by itself: training has only step buttons and the race jumps to the end", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, { hash: "#m=training" });
    const demo = page.locator("#demo-train");
    await expect(demo.getByRole("button", { name: "Run" })).toHaveCount(0);
    await expect(demo.locator(".hint").last()).toHaveText("Reduced motion is on, so there is no continuous run: use the step buttons.");
    await page.waitForTimeout(200);
    await expect(page.locator("#train-facts dd[data-steps]")).toHaveAttribute("data-steps", "0");
    await demo.getByRole("button", { name: "100 steps" }).click();
    await expect(page.locator("#train-facts dd[data-steps]")).toHaveAttribute("data-steps", "100");
    await page.goto(`${PAGE}#m=optimisers`);
    const race = page.locator("#demo-race");
    await expect(race.locator(".demo-body")).toHaveAttribute("data-steps", "0");
    await race.getByRole("button", { name: "Run" }).click();
    await expect(race.locator(".demo-body")).toHaveAttribute("data-steps", "200");
    await expect(page.locator("#race-status")).toHaveText("Finished: 200 steps.");
  });
});
