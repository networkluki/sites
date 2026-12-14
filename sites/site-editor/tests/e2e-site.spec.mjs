// End-to-end tests for site-level features: meta tags and title in the export, pages, global
// components, your own components, design variables, the flex/grid/spacing/animation
// editors, and the downloaded zip (unpacked with Python's zipfile).
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { canvas, downloadZip, expectSelected, openEditor, pageText, selectInCanvas } from "./helpers.mjs";

const SITE = new URL("../", import.meta.url);
const sha256 = (b) => createHash("sha256").update(b).digest("hex");

test.describe("site features", () => {
  test("edit title and meta tags; they are in the downloaded zip", async ({ page }) => {
    await openEditor(page, { template: "saas", name: "Meta test" });
    await page.locator("#right-tab-page").click();
    await page.locator("#meta-title").fill("Brightloom – calm planning for small teams");
    await expect(page.locator("#meta-title-hint")).toContainText("good length");
    await expect(page.locator(".serp-title")).toHaveText("Brightloom – calm planning for small teams");
    await page.locator("#meta-description").fill('Plans, notes & progress in one "calm" place <for> small teams.');
    await page.locator("#meta-canonical").fill("http://insecure.example/");
    await page.locator("#meta-canonical").press("Tab");
    await expect(page.locator("#meta-canonical-hint")).toHaveText("Use a full https:// address.");
    await page.locator("#meta-canonical").fill("https://brightloom.example/");
    await page.locator("#meta-canonical").press("Tab");
    await page.locator("#meta-robots").selectOption("noindex, follow");
    await page.locator("summary", { hasText: "Social sharing" }).click();
    await page.locator("#meta-ogTitle").fill("Brightloom");
    await page.locator("#meta-ogTitle").press("Tab");
    await page.locator("#meta-ogImage").selectOption("assets/hero.svg");
    await page.locator("#meta-twitterCard").selectOption("summary");
    await expect(page.locator(".social-card strong")).toHaveText("Brightloom");
    await expect(page.locator(".social-card img")).toBeVisible();
    await expect.poll(() => pageText(page)).toContain('<meta name="robots" content="noindex, follow">');

    const zip = await downloadZip(page, () => page.locator("#btn-export").click());
    expect(zip.filename).toBe("meta-test.zip");
    expect(zip.bad).toBeNull(); // every CRC-32 checked by Python's zipfile
    for (const f of ["index.html", "pricing.html", "contact.html", "css/style.css", "js/main.js", "assets/logo.svg", "assets/hero.svg", "css/generated/theme.css", "vendor/bootstrap/bootstrap.min.css", "vendor/bootstrap/bootstrap.bundle.min.js", "vendor/bootstrap/LICENSE", "README.txt"]) {
      expect(zip.names, f).toContain(f);
    }
    const index = zip.text["index.html"];
    expect(index).toContain("<title>Brightloom – calm planning for small teams</title>");
    // Attribute values are escaped as in the HTML serialisation algorithm (& and " ).
    expect(index).toContain('<meta name="description" content="Plans, notes &amp; progress in one &quot;calm&quot; place <for> small teams.">');
    expect(index).toContain('<link rel="canonical" href="https://brightloom.example/">');
    expect(index).toContain('<meta property="og:title" content="Brightloom">');
    expect(index).toContain('<meta property="og:image" content="assets/hero.svg">');
    expect(index).toContain('<meta name="twitter:card" content="summary">');
    expect(index).toContain('<meta name="author" content="Brightloom">');
    expect(index).toContain('<link rel="stylesheet" href="vendor/bootstrap/bootstrap.min.css">');
    expect(index).toContain('<script src="vendor/bootstrap/bootstrap.bundle.min.js"></script>');
    for (const [name, text] of Object.entries(zip.text)) if (name.endsWith(".html")) expect(text, name).not.toMatch(/data-se-|se-file:/);
    expect(zip.text["README.txt"]).toContain("Bootstrap 5.3.9");
    expect(zip.text["README.txt"]).toContain("MIT licence");
    // The bundled Bootstrap files are the vendored bytes, unchanged.
    const unzipped = zip.text["vendor/bootstrap/bootstrap.min.css"];
    expect(sha256(Buffer.from(unzipped, "utf8"))).toBe(sha256(await readFile(new URL("vendor/bootstrap/bootstrap.min.css", SITE))));
  });

  test("add a page; a global footer change updates every page", async ({ page }) => {
    await openEditor(page, { template: "saas" });
    await page.locator("#left-tab-pages").click();
    await page.getByRole("button", { name: "Add page" }).click();
    await page.locator("#page-name").fill("team");
    await page.locator("#page-title").fill("Our team");
    await page.locator("#dialog").getByRole("button", { name: "Add page" }).click();
    await expect(page.locator("#page-select")).toHaveValue("team.html");
    await expect(canvas(page).locator("h1")).toHaveText("Our team");
    await expect(canvas(page).locator("footer")).toContainText("Made for calm teams.");

    // Edit the footer on the new page: every page follows.
    await canvas(page).locator("footer p").dblclick();
    await expect(canvas(page).locator("footer p[contenteditable]")).toBeVisible();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("© 2026 Brightloom. Now with a team page.");
    await page.keyboard.press("Enter");
    for (const p of ["index.html", "pricing.html", "contact.html", "team.html"]) {
      await expect.poll(() => pageText(page, p), { message: p }).toContain("Now with a team page.");
    }
    await page.locator("#page-select").selectOption("pricing.html");
    await expect(canvas(page).locator("footer p")).toHaveText("© 2026 Brightloom. Now with a team page.");
    // Instances are marked in the tree, and one undo step reverts every page.
    await page.locator("#left-tab-layers").click();
    await expect(page.locator("#dom-tree .badge").first()).toHaveText("G");
    await page.locator("#btn-undo").click();
    for (const p of ["index.html", "pricing.html", "team.html"]) await expect.poll(() => pageText(page, p)).not.toContain("Now with a team page.");
    // Undo returns to the page where the change was made.
    await expect(page.locator("#page-select")).toHaveValue("team.html");
    // Detach a copy: it no longer follows the master.
    await canvas(page).locator("footer").click({ position: { x: 5, y: 5 } });
    await expectSelected(page, "footer");
    await page.locator("#right-tab-element").click();
    await page.getByRole("button", { name: "Detach this copy" }).click();
    await expect.poll(() => pageText(page, "team.html")).not.toMatch(/<footer[^>]*data-se-global/);
    expect(await pageText(page, "index.html")).toMatch(/<footer[^>]*data-se-global/);
  });

  test("save your own component and insert it", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await canvas(page).locator("p.lead").click({ button: "right" });
    await page.locator("#context-menu").getByRole("menuitem", { name: /Save as component/ }).click();
    await page.locator("#comp-name").fill("Intro line");
    await page.locator("#comp-cat").fill("Mine");
    await page.locator("#dialog").getByRole("button", { name: "Save component" }).click();
    await page.locator("#left-tab-library").click();
    const item = page.locator('[data-user-block]', { hasText: "Intro line" });
    await expect(item).toBeVisible();
    // The thumbnail renders the markup only inside a sandboxed iframe.
    const thumb = item.locator("iframe");
    await expect(thumb).toHaveAttribute("sandbox", "allow-scripts");
    expect(await thumb.getAttribute("sandbox")).not.toContain("allow-same-origin");
    await selectInCanvas(page, "h1", "h1");
    await item.click();
    await expect(canvas(page).locator("main p.lead")).toHaveCount(2);
    // Export and re-import as JSON, with validation.
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export", exact: true }).click()]);
    const json = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(json).toMatchObject({ format: "site-editor-blocks", version: 1, blocks: [{ name: "Intro line", category: "Mine" }] });
    expect(json.blocks[0].html).not.toContain("data-se-id");
    await page.locator("#blocks-import").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from('{"format":"other"}') });
    await expect(page.locator(".toast.error")).toContainText("not a Site editor blocks export");
    await page.locator("#blocks-import").setInputFiles({ name: "good.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ format: "site-editor-blocks", version: 1, blocks: [{ name: "Imported card", category: "Shared", html: '<div class="card"><div class="card-body">Hi</div></div>' }] })) });
    await expect(page.locator('[data-user-block]', { hasText: "Imported card" })).toBeVisible();
  });

  test("design variables change Bootstrap colours in the canvas and the preview", async ({ page }) => {
    await openEditor(page, { template: "saas" });
    await expect(canvas(page).locator(".btn-primary").first()).toHaveCSS("background-color", "rgb(59, 91, 219)");
    await page.locator("#right-tab-theme").click();
    const primary = page.locator(".var-row", { hasText: "Primary" }).locator('input[type="text"]');
    await primary.fill("#c92a2a");
    await primary.press("Enter");
    await expect(canvas(page).locator(".btn-primary").first()).toHaveCSS("background-color", "rgb(201, 42, 42)");
    await expect(canvas(page).locator(".badge.text-bg-primary")).toHaveCSS("background-color", "rgb(201, 42, 42)");
    await page.locator("#var-font-body").selectOption("old-style");
    await expect(canvas(page).locator("body")).toHaveCSS("font-family", /Iowan Old Style/);
    await page.locator("#mode-preview").click();
    const run = page.frameLocator('iframe[name="se-run"]').last();
    await expect(run.locator(".btn-primary").first()).toHaveCSS("background-color", "rgb(201, 42, 42)");
    await expect(run.locator("a.btn-outline-primary").first()).toHaveCSS("color", "rgb(201, 42, 42)");
  });

  test("flex, grid, spacing and animation editors change the output", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await selectInCanvas(page, "h1", "h1");
    await page.keyboard.press("Alt+ArrowUp"); // select <main>
    await expectSelected(page, "main#main");
    await page.locator("#right-tab-layout").click();
    await page.locator("summary", { hasText: "Flexbox" }).click();
    await page.locator("#flex-on").check();
    await page.locator("label", { hasText: "Direction" }).locator("..").locator("select").selectOption("column");
    await page.locator("label", { hasText: "Justify content" }).locator("..").locator("select").selectOption("center");
    await page.locator("#flex-gap").fill("2rem");
    await page.locator("#flex-gap").press("Tab");
    await expect(canvas(page).locator("main")).toHaveCSS("flex-direction", "column");
    await expect(canvas(page).locator("main")).toHaveCSS("row-gap", "32px");
    expect(await pageText(page)).toMatch(/<main id="main" class="container py-5" style="display: flex; flex-direction: column; justify-content: center; gap: 2rem">/);

    // Grid: 2 columns for all sizes, 3 from md up (exported as a media query).
    await page.locator("#flex-on").uncheck();
    await page.locator("summary", { hasText: "CSS grid" }).click();
    await page.getByLabel("How many").fill("2");
    await page.getByRole("button", { name: "Make grid" }).click();
    await expect(canvas(page).locator("main")).toHaveCSS("display", "grid");
    await expect.poll(() => pageText(page)).toMatch(/grid-template-columns: repeat\(2, 1fr\)/);
    await page.locator("label", { hasText: "Apply styles to" }).locator("..").locator("select").selectOption("md");
    await page.locator("summary", { hasText: "CSS grid" }).click();
    await page.getByLabel("How many").fill("3");
    await page.getByRole("button", { name: /Make grid|Update grid/ }).click();
    await expect.poll(() => pageText(page)).toMatch(/data-bp-md="display: grid; grid-template-columns: repeat\(3, 1fr\); gap: 1rem"/);
    // The canvas is 1280px wide, so the md rule applies there.
    await expect.poll(() => canvas(page).locator("main").evaluate((m) => getComputedStyle(m).gridTemplateColumns.split(" ").length)).toBe(3);
    await page.locator('[data-device="phone"]').click();
    await expect.poll(() => canvas(page).locator("main").evaluate((m) => getComputedStyle(m).gridTemplateColumns.split(" ").length)).toBe(2);
    await page.locator('[data-device="laptop"]').click();
    await page.locator("label", { hasText: "Apply styles to" }).locator("..").locator("select").selectOption("base");

    // Spacing: typed values snap to the spacing scale.
    await selectInCanvas(page, "h1", "h1");
    await page.locator("#bm-padding-top").fill("13px");
    await page.locator("#bm-padding-top").press("Enter");
    await expect.poll(() => pageText(page)).toContain('<h1 style="padding-top: 1rem">');
    await expect(canvas(page).locator("h1")).toHaveCSS("padding-top", "16px");

    // Animation, triggered on scroll.
    await page.locator("#right-tab-motion").click();
    await page.locator("#anim-name").selectOption("fade-up");
    await page.locator("#anim-trigger").selectOption("scroll");
    await page.locator("#anim-duration").fill("900");
    await page.locator("#anim-duration").press("Tab");
    await expect.poll(() => pageText(page)).toMatch(/<h1 style="[^"]*--anim-duration: 900ms[^"]*" data-anim="fade-up" data-anim-trigger="scroll">/);
    expect(await pageText(page)).toMatch(/<h1 style="padding-top: 1rem; [^"]*--anim-easing: ease-out/);
    const zip = await downloadZip(page, () => page.locator("#btn-export").click());
    expect(zip.bad).toBeNull();
    const css = zip.text["css/generated/animations.css"];
    expect(css).toContain("@media (prefers-reduced-motion: no-preference) {");
    expect(css.indexOf("@keyframes se-fade-up")).toBeGreaterThan(css.indexOf("@media (prefers-reduced-motion"));
    expect(zip.names).toContain("js/generated/animate.js");
    expect(zip.text["index.html"]).toContain('<script src="js/generated/animate.js"></script>');
    expect(zip.text["css/generated/responsive.css"]).toMatch(/@media \(min-width: 768px\) \{\n {2}\.r-[a-z0-9]+ \{ display: grid !important; grid-template-columns: repeat\(3, 1fr\) !important; gap: 1rem !important; \}/);
    expect(zip.text["index.html"]).toMatch(/<main id="main" class="container py-5 r-[a-z0-9]+"/);
    expect(zip.text["index.html"]).not.toContain("data-bp-");
  });
});
