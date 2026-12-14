// End-to-end tests for more editor tools: drag to reorder in the tree, moving absolutely
// positioned elements with smart guides and snapping, view modes and zoom, long-press on
// touch, code completion, the file explorer, and importing a folder.
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { box as boxOf, canvas, canvasPoint, center, expectSelected, mockCdn, openEditor, pageText, URL as EDITOR } from "./helpers.mjs";

test.describe("editor tools", () => {
  test("drag to reorder in the DOM tree", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await page.locator("#left-tab-layers").click();
    const h1 = page.locator("#dom-tree .tree-row", { has: page.locator(".tname", { hasText: /^<h1>/ }) });
    const p = page.locator("#dom-tree .tree-row", { has: page.locator(".tname", { hasText: /^<p>/ }) });
    const from = await center(h1.locator(".tname"));
    const pb = await boxOf(p);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y + 10, { steps: 3 });
    await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height * 0.9, { steps: 8 });
    await expect(page.locator("#dom-tree .drop-after")).toHaveCount(1);
    await page.mouse.up();
    await expect.poll(() => canvas(page).locator("main > *").evaluateAll((els) => els.map((e) => e.localName))).toEqual(["p", "h1"]);
  });

  test("move an absolutely positioned element with guides and snapping", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await page.locator('[data-block="positioned"]').click();
    const box = canvas(page).locator(".position-absolute.bg-primary");
    await box.click();
    await expectSelected(page, "Drag me");
    const handle = page.locator("#overlay .handle");
    await expect(handle).toBeVisible();
    const start = await center(handle);
    const parent = await boxOf(canvas(page).locator(".position-relative"));
    const b = await boxOf(box);
    // Drag so the box's left edge comes within a few pixels of the container's left edge.
    const dx = parent.x + 3 - b.x;
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + dx / 2, start.y + 5, { steps: 4 });
    await page.mouse.move(start.x + dx, start.y + 5, { steps: 4 });
    await expect(page.locator("#overlay .guide").first()).toBeVisible();
    await page.mouse.up();
    // Left snapped to the container's edge; top snapped to the 0.5rem (8px) spacing step.
    await expect.poll(() => pageText(page)).toMatch(/bg-primary text-white rounded shadow" style="left: 0px; top: 32px; width: 180px"/);
    await expect(page.locator("#overlay .guide")).toHaveCount(0);
  });

  test("view modes, zoom and device widths", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await page.getByRole("button", { name: "Outline view: show element outlines" }).click();
    await expect(canvas(page).locator("html")).toHaveClass(/se-outline/);
    await page.getByRole("button", { name: "X-ray view: show nesting" }).click();
    await expect(canvas(page).locator("html")).toHaveClass(/se-xray/);
    await canvas(page).locator("h1").click();
    await expectSelected(page, "h1");
    await page.getByRole("button", { name: "Spacing view: show margins and padding" }).click();
    await expect(page.locator("#overlay .spacing-m").first()).toBeAttached();
    const label = page.locator(".zoom-label");
    const before = await label.textContent();
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(label).not.toHaveText(before);
    await page.getByRole("button", { name: "Fit" }).click();
    await page.locator('[data-device="phone"]').click();
    await expect(page.locator(".bp-badge")).toHaveText("xs · 390px");
    await page.locator("#canvas-width").fill("800");
    await page.locator("#canvas-width").press("Enter");
    await expect(page.locator(".bp-badge")).toHaveText("md · 800px");
    await expect.poll(() => canvas(page).locator("body").evaluate(() => innerWidth)).toBe(800);
  });

  test("long-press on touch opens the context menu", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
    const page = await context.newPage();
    await openEditor(page, { template: "blank" });
    const pt = await canvasPoint(page, "h1", 0.3, 0.5);
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pt.x, y: pt.y, id: 1 }] });
    await page.waitForTimeout(800);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.locator("#context-menu")).toBeVisible();
    await expect(page.locator("#context-menu .menu-title")).toContainText("h1");
    await page.locator("#context-menu").getByRole("menuitem", { name: "Delete" }).tap();
    await expect(canvas(page).locator("h1")).toHaveCount(0);
    await context.close();
  });

  test("code completion: Bootstrap classes, CSS properties with design variables, JS APIs", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await page.locator("#mode-code").click();
    await page.locator(".CodeMirror-code").click();
    await page.keyboard.press("Control+End");
    // Closing tags are added automatically.
    await page.keyboard.type("<section>");
    await expect.poll(() => page.evaluate(() => window.__siteEditor.code.cm.getValue())).toContain("<section></section>");
    await page.keyboard.type('<div class="btn-outl');
    const hints = page.locator(".CodeMirror-hints");
    await expect(hints).toBeVisible();
    await expect(hints.locator("li", { hasText: "btn-outline-primary" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator("#left-tab-files").click();
    await page.locator('[data-file="css/style.css"] .name').click();
    await page.locator(".CodeMirror-code").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("h1 { color: var(--bs-pri");
    await expect(hints.locator("li", { hasText: "--bs-primary" })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect.poll(() => pageText(page, "css/style.css")).toContain("color: var(--bs-primary");
    await page.locator('[data-file="js/main.js"] .name').click();
    await page.locator(".CodeMirror-code").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("document.query");
    await expect(hints.locator("li", { hasText: "document.querySelector" }).first()).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test("file explorer: new file, rename, delete with undo, upload an image", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await page.locator("#left-tab-files").click();
    await page.getByRole("button", { name: "File" }).click();
    await page.locator("#prompt-input").fill("js/../evil.js");
    await page.locator("#dialog").getByRole("button", { name: "Create" }).click();
    await expect(page.locator("#prompt-hint")).toContainText(". or ..");
    await page.locator("#prompt-input").fill("css/extra.css");
    await page.locator("#dialog").getByRole("button", { name: "Create" }).click();
    await expect(page.locator(".file-tab[aria-current=true]")).toContainText("extra.css");
    await page.locator("#left-tab-files").click();
    await page.locator('[data-file="css/extra.css"]').getByRole("button", { name: /Rename or move/ }).click();
    await page.locator("#prompt-input").fill("styles/more.css");
    await page.locator("#dialog").getByRole("button", { name: "Rename" }).click();
    await expect(page.locator('[data-file="styles/more.css"]')).toBeVisible();
    await expect(page.locator('[data-folder="styles"]')).toBeVisible();
    await page.locator('[data-file="styles/more.css"]').getByRole("button", { name: /Delete/ }).click();
    await expect(page.locator('[data-file="styles/more.css"]')).toHaveCount(0);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator('[data-file="styles/more.css"]')).toBeVisible();
    // Upload a PNG into assets/ (binary) and a fake one (rejected).
    const png = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
    await page.locator("#file-upload").setInputFiles([{ name: "logo.png", mimeType: "image/png", buffer: png }, { name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<script>") }]);
    await page.locator("#dialog").getByRole("button", { name: "Upload" }).click();
    await expect(page.locator('[data-file="assets/logo.png"]')).toBeVisible();
    await expect(page.locator(".toast.error")).toContainText("fake.png");
    const kind = await page.evaluate(() => { const f = window.__siteEditor.app.project.files["assets/logo.png"]; return [f.data instanceof Uint8Array, f.mime, f.data.length]; });
    expect(kind).toEqual([true, "image/png", png.length]);
  });

  test("import a folder of files", async ({ page }) => {
    const dir = await mkdtemp(path.join(tmpdir(), "site-editor-folder-"));
    const site = path.join(dir, "folder-site");
    await mkdir(path.join(site, "css"), { recursive: true });
    await writeFile(path.join(site, "index.html"), '<!DOCTYPE html><html lang="en"><head><title>Folder</title><link rel="stylesheet" href="css/a.css"></head><body><h1>From a folder</h1></body></html>');
    await writeFile(path.join(site, "about.html"), '<!DOCTYPE html><html lang="en"><head><title>About</title></head><body><h1>About</h1></body></html>');
    await writeFile(path.join(site, "css", "a.css"), "h1 { letter-spacing: 3px; }");
    await mockCdn(page);
    await page.goto(EDITOR);
    await page.waitForSelector("html[data-ready]");
    await page.getByRole("button", { name: "Import a website" }).click();
    await page.locator("#import-folder").setInputFiles(site);
    await expect(canvas(page).locator("h1")).toHaveText("From a folder");
    await expect(canvas(page).locator("h1")).toHaveCSS("letter-spacing", "3px");
    await expect(page.locator("#page-select option")).toHaveText(["index.html", "about.html"]);
    await rm(dir, { recursive: true, force: true });
  });
});
