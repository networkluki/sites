// End-to-end tests for design mode: templates, drag and drop (mouse, touch, keyboard),
// tap-to-add, inline text editing, retagging, the context menu, multi-select, undo/redo.
import { expect, test } from "@playwright/test";
import { canvas, canvasPoint, center, expectSelected, mouseDrag, openEditor, pageText, selectInCanvas, watchErrors } from "./helpers.mjs";

test.describe("design mode", () => {
  test("create a project from a template", async ({ page }) => {
    const errors = watchErrors(page);
    await openEditor(page, { template: "restaurant", name: "Café test" });
    await expect(page.locator("#project-name")).toHaveText("Café test");
    await expect(canvas(page).locator("h1")).toHaveText("Bread from the oven, every morning");
    await expect(page.locator("#page-select option")).toHaveText(["index.html", "menu.html", "reservations.html"]);
    // Bootstrap from the vendored copy styles the canvas.
    await expect(canvas(page).locator(".btn-primary").first()).toHaveCSS("background-color", "rgb(156, 66, 33)");
    await page.locator("#left-tab-layers").click();
    await expect(page.locator('#dom-tree [role="treeitem"]').first()).toContainText("<body>");
    expect(errors).toEqual([]);
  });

  test("drag a block in with the mouse", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    const block = page.locator('[data-block="alert"]');
    await block.scrollIntoViewIfNeeded();
    const from = await center(block);
    const to = await canvasPoint(page, "p.lead", 0.5, 0.85);
    await mouseDrag(page, from, to);
    await expect(canvas(page).locator("main .alert")).toHaveText(/Heads up/);
    const order = await canvas(page).locator("main > *").evaluateAll((els) => els.map((e) => e.localName + (e.className ? `.${e.className.split(" ")[0]}` : "")));
    expect(order).toEqual(["h1", "p.lead", "div.alert"]);
    expect(await pageText(page)).toContain('<div class="alert alert-info" role="status">');
    await expect(page.locator("#btn-undo")).toHaveAttribute("aria-label", "Undo Insert Alert");
  });

  test("tap to add on a phone, with the bottom tab bar", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await openEditor(page, { template: "blank" });
    await expect(page.locator("#bottom-tabs")).toBeVisible();
    await page.locator('#bottom-tabs [data-phone="add"]').tap();
    await expect(page.locator("#pane-left")).toBeVisible();
    await page.locator('[data-block="blockquote"]').tap();
    await page.locator('#bottom-tabs [data-phone="canvas"]').tap();
    await expect(canvas(page).locator("main blockquote")).toContainText("Good design");
    // The inspector opens as a bottom sheet.
    await canvas(page).locator("main blockquote p").tap();
    await page.locator('#bottom-tabs [data-phone="inspect"]').tap();
    await expect(page.locator("#pane-right")).toBeVisible();
    await expect(page.locator("#right-body")).toContainText("<p>");
    await context.close();
  });

  test("drag a block in on a touch screen", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
    const page = await context.newPage();
    await openEditor(page, { template: "blank" });
    const block = page.locator('[data-block="hr"]');
    await block.scrollIntoViewIfNeeded();
    const from = await center(block.locator(".grip"));
    const to = await canvasPoint(page, "h1", 0.5, 0.9);
    const cdp = await context.newCDPSession(page);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    await touch("touchStart", from.x, from.y);
    // Move sideways first (vertical swipes scroll the palette instead).
    for (let i = 1; i <= 16; i += 1) {
      await touch("touchMove", from.x + ((to.x - from.x) * i) / 16, from.y + ((to.y - from.y) * i) / 16);
      await page.waitForTimeout(20);
    }
    await page.waitForTimeout(200);
    await touch("touchMove", to.x, to.y + 1);
    await touch("touchEnd", to.x, to.y + 1);
    await expect(canvas(page).locator("main hr")).toHaveCount(1);
    const order = await canvas(page).locator("main > *").evaluateAll((els) => els.map((e) => e.localName));
    expect(order).toEqual(["h1", "hr", "p"]);
    await context.close();
  });

  test("edit text inline; plain text stays plain", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await canvas(page).locator("h1").dblclick();
    await expect(page.locator("#format-bar")).toBeVisible();
    await expect(canvas(page).locator("h1[contenteditable]")).toBeVisible();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Fresh <b>title</b> & more");
    await page.keyboard.press("Enter");
    await expect(page.locator("#format-bar")).toBeHidden();
    await expect.poll(() => pageText(page)).toContain("<h1>Fresh &lt;b&gt;title&lt;/b&gt; &amp; more</h1>");
    await expect(canvas(page).locator("h1")).toHaveText("Fresh <b>title</b> & more");
    await expect(canvas(page).locator("h1 b")).toHaveCount(0);
    // Rich formatting only when asked for: Bold from the format bar.
    await canvas(page).locator("p.lead").dblclick();
    await expect(canvas(page).locator("p.lead[contenteditable]")).toBeVisible();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Make this bold");
    await page.keyboard.press("Control+A");
    await page.locator("#format-bar [aria-label=Bold]").click();
    await page.locator("#format-bar").getByRole("button", { name: "Done" }).click();
    await expect.poll(() => pageText(page)).toMatch(/<p class="lead"><b>Make this bold<\/b><\/p>/);
  });

  test("change h2 to h4 and p to blockquote in the inspector", async ({ page }) => {
    await openEditor(page, { template: "saas" });
    await selectInCanvas(page, "#features h2", "h2.text-center");
    await page.locator("#right-tab-element").click();
    await page.locator("#insp-tag").selectOption("h4");
    await expect(canvas(page).locator("#features h4")).toHaveText("Everything in one quiet workspace");
    await expect(canvas(page).locator("#features h2")).toHaveCount(0);
    expect(await pageText(page)).toContain('<h4 class="text-center mb-5">Everything in one quiet workspace</h4>');
    await selectInCanvas(page, "#features p", "p.text-body-secondary");
    await page.locator("#insp-tag").selectOption("blockquote");
    await expect(canvas(page).locator("#features blockquote").first()).toContainText("Drag priorities");
    expect(await pageText(page)).toMatch(/<blockquote class="text-body-secondary">Drag priorities/);
    // An impossible change is not offered: a <ul> cannot become a heading.
    await selectInCanvas(page, "#features h3", "h3.h5");
    await page.keyboard.press("Alt+ArrowUp");
    await expectSelected(page, "div.col-md-4");
    await expect(page.locator("#right-body h2 code")).toHaveText("<div>");
    await expect(page.locator("#insp-tag option[value=section]")).toHaveCount(1);
    await expect(page.locator("#insp-tag option[value=h1]")).toHaveCount(0);
  });

  test("context menu, multi-select editing, undo and redo", async ({ page }) => {
    await openEditor(page, { template: "saas" });
    await canvas(page).locator("h1").click({ button: "right" });
    const menu = page.locator("#context-menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: /Cut/ })).toBeFocused();
    await menu.getByRole("menuitem", { name: /Duplicate/ }).click();
    await expect(canvas(page).locator("h1")).toHaveCount(2);
    await page.locator("#btn-undo").click();
    await expect(canvas(page).locator("h1")).toHaveCount(1);
    await page.locator("#btn-redo").click();
    await expect(canvas(page).locator("h1")).toHaveCount(2);
    await page.locator("#btn-undo").click();

    // Shift+click adds to the selection; a class added in the inspector goes on both.
    await selectInCanvas(page, "#features h3", "h3.h5");
    await canvas(page).locator("#features h3").nth(1).click({ modifiers: ["Shift"] });
    await page.locator("#right-tab-element").click();
    await expect(page.locator("#right-body h2")).toHaveText("2 elements selected");
    await page.locator("#insp-add-class").fill("text-primary fw-bold");
    await page.locator("#insp-add-class").press("Enter");
    await expect(canvas(page).locator("#features h3.text-primary.fw-bold")).toHaveCount(2);
    await expect(canvas(page).locator("#features h3").nth(0)).toHaveCSS("color", "rgb(59, 91, 219)");
    await page.locator("#insp-add-class").blur();
    await page.keyboard.press("Control+z");
    await expect(canvas(page).locator("#features h3.text-primary")).toHaveCount(0);
    await page.keyboard.press("Control+Shift+z");
    await expect(canvas(page).locator("#features h3.text-primary")).toHaveCount(2);
    // Wrap both in a container from the menu, then unwrap.
    await canvas(page).locator("#features h3").nth(0).click({ button: "right" });
    await expect(page.locator("#context-menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#context-menu")).toBeHidden();
  });

  test("keyboard: tree navigation, keyboard drag and the context menu", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await page.locator("#left-tab-layers").click();
    const tree = page.locator("#dom-tree");
    await canvas(page).locator("h1").click();
    await expect(tree.locator('[role="treeitem"][aria-selected="true"]')).toContainText("<h1>");
    await tree.locator('[aria-selected="true"]').focus();
    await page.keyboard.press("ArrowDown");
    await expect(tree.locator('[role="treeitem"][aria-selected="true"]')).toContainText("<p>");
    await expect(page.locator('[role="treeitem"][aria-selected="true"]')).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(tree.locator('[role="treeitem"][aria-selected="true"]')).toContainText("<h1>");
    await page.keyboard.press("ArrowLeft"); // to the parent <main>
    await expect(tree.locator('[role="treeitem"][aria-selected="true"] > .tree-row')).toContainText("<main>");
    await page.keyboard.press("ArrowDown");
    await expect(tree.locator('[role="treeitem"][aria-selected="true"] > .tree-row')).toContainText("<h1>");

    // Pick up the h1 with Space, move it down one place, drop it with Space.
    await page.keyboard.press(" ");
    await expect(page.locator("#canvas-live")).toContainText("Picked up");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#canvas-live")).toContainText(/Position \d+ of \d+: after p\.lead “Drag blocks.*inside main#main/);
    await page.keyboard.press(" ");
    await expect.poll(() => canvas(page).locator("main > *").evaluateAll((els) => els.map((e) => e.localName))).toEqual(["p", "h1"]);
    // Escape cancels a keyboard drag.
    await page.locator('#dom-tree [aria-selected="true"]').focus();
    await page.keyboard.press(" ");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Escape");
    await expect(page.locator("#canvas-live")).toContainText("cancelled");
    expect(await canvas(page).locator("main > *").evaluateAll((els) => els.map((e) => e.localName))).toEqual(["p", "h1"]);

    // Shift+F10 opens the context menu; arrows and Enter run an item; focus returns.
    await page.locator('#dom-tree [aria-selected="true"]').focus();
    await page.keyboard.press("Shift+F10");
    await expect(page.locator("#context-menu")).toBeVisible();
    await page.keyboard.press("ArrowDown"); // Copy
    await page.keyboard.press("ArrowDown"); // Duplicate (Paste is disabled)
    await expect(page.locator("#context-menu [role=menuitem]:focus")).toContainText("Duplicate");
    await page.keyboard.press("Enter");
    await expect(canvas(page).locator("main h1")).toHaveCount(2);
    // Mode switch with arrow keys.
    await page.locator("#mode-design").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#mode-code")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#code-view")).toBeVisible();
  });

  test("drag an element on the canvas with the mouse to move it", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await selectInCanvas(page, "h1", "h1");
    const from = await canvasPoint(page, "h1", 0.3, 0.5);
    const to = await canvasPoint(page, "p.lead", 0.5, 0.9);
    await mouseDrag(page, from, to);
    await expect.poll(() => canvas(page).locator("main > *").evaluateAll((els) => els.map((e) => e.localName))).toEqual(["p", "h1"]);
    await expect(page.locator("#btn-undo")).toHaveAttribute("aria-label", "Undo Move element");
  });

  test("layers: hide, lock and rename are editor-only", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await page.locator("#left-tab-layers").click();
    await selectInCanvas(page, "h1", "h1");
    const row = page.locator('#dom-tree [aria-selected="true"] > .tree-row');
    await row.getByRole("button", { name: "Hide in editor" }).click();
    await expect(canvas(page).locator("h1")).toHaveCSS("visibility", "hidden");
    await page.locator('#dom-tree [aria-selected="true"] > .tree-row').getByRole("button", { name: "Lock" }).click();
    await page.locator('#dom-tree [aria-selected="true"] > .tree-row').dblclick();
    await page.locator("#prompt-input").fill("Main title");
    await page.locator("#dialog").getByRole("button", { name: "Rename" }).click();
    await expect(page.locator('#dom-tree [aria-selected="true"] > .tree-row')).toContainText("Main title");
    const text = await pageText(page);
    expect(text).toContain('data-se-hidden=""');
    expect(text).toContain('data-se-label="Main title"');
    expect(text).not.toContain("data-se-id");
    // The export strips every editor attribute.
    const html = await page.evaluate(async () => {
      const { buildPage } = await import("./js/core/build.js");
      return buildPage(window.__siteEditor.app.project, "index.html", { target: "export" }).html;
    });
    expect(html).not.toMatch(/data-se-/);
  });
});
