// End-to-end tests for code mode: editing updates the live preview, console capture,
// formatting, project search and replace, the diff viewer, dependencies with SRI, importing
// a zip, and custom code injection.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { canvas, downloadZip, mockCdn, openEditor, pageText, runFrame, URL as EDITOR } from "./helpers.mjs";
import { CATALOG } from "../js/core/deps.js";

async function openCode(page) {
  await page.locator("#mode-code").click();
  await expect(page.locator(".CodeMirror")).toBeVisible();
}

/** Replace the whole content of the current CodeMirror document by typing. */
async function typeInEditor(page, text) {
  await page.locator(".CodeMirror-code").click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(text);
}

/** Build a zip with Python's zipfile (a standard tool) for import tests. */
async function pythonZip(entries) {
  const dir = await mkdtemp(path.join(tmpdir(), "site-editor-import-"));
  const script = path.join(dir, "make_zip.py");
  const out = path.join(dir, "site.zip");
  await writeFile(script, [
    "import json, sys, zipfile, base64",
    "entries = json.loads(sys.argv[2])",
    "with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as z:",
    "    for name, b64 in entries:",
    "        z.writestr(name, base64.b64decode(b64))",
  ].join("\n"));
  const arg = JSON.stringify(entries.map(([n, d]) => [n, Buffer.from(d).toString("base64")]));
  await new Promise((resolve, reject) => execFile("python3", ["-I", script, out, arg], (e) => (e ? reject(e) : resolve())));
  const bytes = await readFile(out);
  await rm(dir, { recursive: true, force: true });
  return bytes;
}

test.describe("code mode", () => {
  test("a code edit updates the live preview and the canvas", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await openCode(page);
    await expect(page.locator(".file-tab[aria-current=true]")).toContainText("index.html");
    await expect(runFrame(page).locator("h1")).toHaveText("My new site");
    // Find the text with Ctrl+F, close the find bar and type over the selection.
    await page.locator(".CodeMirror-code").click();
    await page.keyboard.press("Control+F");
    await expect(page.locator("#find-q")).toBeFocused();
    await page.keyboard.type("new site");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await page.keyboard.type("edited site");
    await expect(runFrame(page).locator("h1")).toHaveText("My edited site");
    await expect.poll(() => pageText(page)).toContain("<h1>My edited site</h1>");
    await page.locator("#mode-design").click();
    await expect(canvas(page).locator("h1")).toHaveText("My edited site");
  });

  test("the console shows console.log and an uncaught error from the preview, with file:line", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await openCode(page);
    await page.locator("#left-tab-files").click();
    await page.locator('[data-file="js/main.js"] .name').click();
    await expect(page.locator(".file-tab[aria-current=true]")).toContainText("main.js");
    await typeInEditor(page, 'console.log("hello from main", { n: 2 });\nnull.boom;\n');
    const log = page.locator(".console-list li", { hasText: "hello from main" });
    await expect(log).toContainText('hello from main {n: 2}');
    await expect(log.locator(".src")).toHaveText("js/main.js:1");
    const err = page.locator(".console-list li.error", { hasText: "Cannot read properties of null" });
    await expect(err).toContainText("uncaught");
    await expect(err.locator(".src")).toHaveText("js/main.js:2");
    // Filters and evaluation in the sandbox.
    await page.locator("#con-error").uncheck();
    await expect(page.locator(".console-list li.error")).toHaveCount(0);
    await page.locator("#con-error").check();
    await page.locator("#console-eval").fill("document.title + ' / ' + (1 + 2)");
    await page.locator("#console-eval").press("Enter");
    await expect(page.locator(".console-list li", { hasText: "My new site / 3" })).toBeVisible();
    // Clicking the source opens the file at that line.
    await err.locator(".src").click();
    await expect(page.locator(".file-tab[aria-current=true]")).toContainText("main.js");
    await page.getByRole("button", { name: "Clear" }).click();
    await expect(page.locator(".console-list li")).toHaveCount(0);
  });

  test("an edit is kept when you switch files right away and type in the other one", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await openCode(page);
    await page.locator("#left-tab-files").click();
    await page.locator('[data-file="css/style.css"] .name').click();
    await typeInEditor(page, ".kept-a { color: red; }");
    // The text is on screen, but CodeMirror applies it to its document up to 80 ms later and
    // the write-back to the project waits 250 ms: switch and type in the other file now.
    await expect(page.locator(".CodeMirror-line").first()).toHaveText(".kept-a { color: red; }");
    await page.locator('[data-file="js/main.js"] .name').click();
    await typeInEditor(page, "const keptB = 1;");
    await expect.poll(() => pageText(page, "js/main.js")).toBe("const keptB = 1;");
    await expect.poll(() => pageText(page, "css/style.css")).toBe(".kept-a { color: red; }");
    await page.locator('[data-file="css/style.css"] .name').click();
    await expect(page.locator(".CodeMirror-line").first()).toHaveText(".kept-a { color: red; }");
  });

  test("format a file and the whole project", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await openCode(page);
    await page.locator("#left-tab-files").click();
    await page.locator('[data-file="css/style.css"] .name').click();
    await typeInEditor(page, "body{color:red;margin:0}\n.a  >  .b{padding:1px}");
    await expect.poll(() => pageText(page, "css/style.css")).toContain("body{color:red;margin:0}");
    await page.getByRole("button", { name: "Format file" }).click();
    await expect.poll(() => pageText(page, "css/style.css")).toBe("body {\n  color: red;\n  margin: 0\n}\n\n.a>.b {\n  padding: 1px\n}\n");
    await expect(page.locator(".CodeMirror-line").first()).toHaveText("body {");
    await page.locator('[data-file="js/main.js"] .name').click();
    await typeInEditor(page, "function a(){return 1}");
    await expect.poll(() => pageText(page, "js/main.js")).toBe("function a(){return 1}");
    await page.getByRole("button", { name: "Format project" }).click();
    await expect.poll(() => pageText(page, "js/main.js")).toBe("function a() {\n  return 1\n}\n");
    await page.locator("#btn-undo").click();
    await expect.poll(() => pageText(page, "js/main.js")).toBe("function a(){return 1}");
  });

  test("search and replace across files, with regex guards, undo and the diff view", async ({ page }) => {
    await openEditor(page, { template: "saas" });
    await openCode(page);
    await page.getByRole("button", { name: "Search project" }).click();
    await page.locator("#search-q").fill("Brightloom");
    await page.locator("#search-q").press("Enter");
    const status = page.locator(".search-panel > p.hint");
    await expect(status).toContainText(/\d+ matches in \d+ files/);
    await expect(page.locator(".search-results .file-group")).toContainText(["contact.html", "index.html", "pricing.html"]);
    // A catastrophic pattern is refused before it runs.
    await page.locator("#search-regex").check();
    await page.locator("#search-q").fill("(a+)+$");
    await page.locator("#search-q").press("Enter");
    await expect(page.locator(".search-panel .hint.error")).toContainText("nested repetition");
    // Regex with groups, whole word, replace all.
    await page.locator("#search-q").fill("Bright(loom)");
    await page.locator("#search-r").fill("Glow$1");
    await page.getByRole("button", { name: "Replace all" }).click();
    await expect(page.locator(".toast", { hasText: "Replaced" })).toBeVisible();
    for (const p of ["index.html", "pricing.html", "contact.html"]) {
      await expect.poll(() => pageText(page, p)).not.toContain("Brightloom");
      expect(await pageText(page, p)).toContain("Glowloom");
    }
    // The diff viewer compares a file with the snapshot taken before Replace all.
    await page.locator(".dock-head [role=tab]", { hasText: "Diff" }).click();
    await page.locator("#diff-a").selectOption("pricing.html");
    await expect(page.locator(".diff-summary")).toHaveText(/\d+ lines? added, \d+ removed/);
    await expect(page.locator(".diff-table td.del", { hasText: "Brightloom" }).first()).toBeVisible();
    await expect(page.locator(".diff-table td.ins", { hasText: "Glowloom" }).first()).toBeVisible();
    await expect(page.locator('.diff-table td.mk[aria-label="removed"]').first()).toHaveText("−");
    await page.locator("#diff-view").selectOption("unified");
    await expect(page.locator(".diff-table tr.hunk").first()).toContainText("@@ -");
    await page.locator("#diff-mode").selectOption("files");
    await page.locator("#diff-a").selectOption("index.html");
    await page.locator("#diff-b").selectOption("contact.html");
    await expect(page.locator(".diff-summary")).toContainText("added");
    // One undo step reverts every file.
    await page.locator("#btn-undo").click();
    for (const p of ["index.html", "pricing.html", "contact.html"]) await expect.poll(() => pageText(page, p)).toContain("Brightloom");
  });

  test("dependencies: add and remove with integrity in the export", async ({ page }) => {
    await openEditor(page, { template: "blank", name: "Deps" });
    await page.locator("#right-tab-site").click();
    const chart = CATALOG.find((c) => c.id === "chartjs");
    await page.locator("#dep-add").selectOption("chartjs");
    await page.locator("#dep-add").locator("..").locator("..").getByRole("button", { name: "Add" }).click();
    await expect(page.locator('[data-dep="chartjs"]')).toContainText("Chart.js");
    // Bootstrap CSS from the CDN instead of bundled.
    await page.locator('[data-dep="bootstrap-css"] select').selectOption("cdn");
    // A custom library is validated.
    await page.locator("summary", { hasText: "Custom library" }).click();
    await page.locator("#cdep-name").fill("Widget");
    await page.locator("#cdep-url").fill("http://cdn.example.com/widget.js");
    await page.getByRole("button", { name: "Add custom library" }).click();
    await expect(page.locator("#cdep-url").locator("..").locator("..").locator(".hint.error")).toContainText("https");
    await page.locator("#cdep-url").fill("https://cdn.example.com/widget.js");
    await page.locator("#cdep-sri").fill("sha384-tooShort");
    await page.getByRole("button", { name: "Add custom library" }).click();
    await expect(page.locator(".hint.error", { hasText: "sha384" })).toBeVisible();
    await page.locator("#cdep-sri").fill("sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=");
    await page.getByRole("button", { name: "Add custom library" }).click();
    await expect(page.locator("[data-dep^=custom-]")).toContainText("Widget");

    let zip = await downloadZip(page, () => page.locator("#btn-export").click());
    let html = zip.text["index.html"];
    expect(html).toContain(`<script src="${chart.url}" integrity="${chart.integrity}" crossorigin="anonymous"></script>`);
    expect(html).toContain(`<link rel="stylesheet" href="${CATALOG[0].url}" integrity="${CATALOG[0].integrity}" crossorigin="anonymous">`);
    expect(html).toContain('<script src="https://cdn.example.com/widget.js" integrity="sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=" crossorigin="anonymous"></script>');
    expect(zip.names).not.toContain("vendor/bootstrap/bootstrap.min.css");
    expect(zip.names).toContain("vendor/bootstrap/bootstrap.bundle.min.js");
    expect(zip.names).toContain("vendor/bootstrap/LICENSE");

    await page.locator('[data-dep="chartjs"]').getByRole("button", { name: "Remove Chart.js" }).click();
    await expect(page.locator('[data-dep="chartjs"]')).toHaveCount(0);
    zip = await downloadZip(page, () => page.locator("#btn-export").click());
    html = zip.text["index.html"];
    expect(html).not.toContain("chart.js");
    expect(html).toContain(CATALOG[0].integrity);
  });

  test("root-relative links and file names with spaces and brackets work in the preview", async ({ page }) => {
    await mockCdn(page);
    await page.goto(EDITOR);
    await page.waitForSelector("html[data-ready]");
    await page.getByRole("button", { name: "Import a website" }).click();
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082", "hex");
    const zip = await pythonZip([
      ["site/index.html", '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Home</title></head><body><h1>Home</h1><img src="img/my dot (1).png" alt="Dot"></body></html>'],
      ["site/blog/post.html", '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Post</title><link rel="stylesheet" href="/css/site.css"></head><body><h1>Post</h1><img src="../img/my%20dot%20(1).png" alt="Dot"></body></html>'],
      ["site/css/site.css", "h1 { color: rgb(4, 5, 6); }"],
      ["site/img/my dot (1).png", png],
    ]);
    await page.locator("#import-zip").setInputFiles({ name: "site.zip", mimeType: "application/zip", buffer: zip });
    await expect(page.locator("#dialog")).not.toBeVisible();
    await expect(canvas(page).locator("h1")).toHaveText("Home");
    await expect.poll(() => canvas(page).locator("img").evaluate((img) => img.naturalWidth)).toBe(1);
    await page.locator("#page-select").selectOption("blog/post.html");
    await expect(canvas(page).locator("h1")).toHaveText("Post");
    await expect(canvas(page).locator("h1")).toHaveCSS("color", "rgb(4, 5, 6)");
    await expect.poll(() => canvas(page).locator("img").evaluate((img) => img.naturalWidth)).toBe(1);
  });

  test("import a small zip; unsafe zips are refused", async ({ page }) => {
    await mockCdn(page);
    await page.goto(EDITOR);
    await page.waitForSelector("html[data-ready]");
    await page.getByRole("button", { name: "Import a website" }).click();
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082", "hex");
    const good = await pythonZip([
      ["old-site/index.html", '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Old site</title><link rel="stylesheet" href="css/site.css"></head><body><h1>Imported heading</h1><img src="img/dot.png" alt="A dot"></body></html>'],
      ["old-site/css/site.css", "h1 { color: rgb(1, 2, 3); }"],
      ["old-site/img/dot.png", png],
      ["old-site/notes.exe", "MZ"],
      ["__MACOSX/old-site/._index.html", "junk"],
    ]);
    await page.locator("#import-zip").setInputFiles({ name: "old-site.zip", mimeType: "application/zip", buffer: good });
    await expect(page.locator("#dialog")).not.toBeVisible();
    await expect(page.locator("#project-name")).toHaveText("old-site");
    await expect(canvas(page).locator("h1")).toHaveText("Imported heading");
    await expect(canvas(page).locator("h1")).toHaveCSS("color", "rgb(1, 2, 3)");
    await expect.poll(() => canvas(page).locator("img").evaluate((img) => img.naturalWidth)).toBe(1);
    const files = await page.evaluate(() => Object.keys(window.__siteEditor.app.project.files).sort());
    expect(files).toEqual(["css/site.css", "img/dot.png", "index.html"]);
    await expect(page.locator(".toast", { hasText: "Imported 3 file(s)" })).toContainText("notes.exe");

    // A zip with a path that escapes the folder is refused as a whole.
    await page.locator("#btn-projects").click();
    await page.getByRole("button", { name: "Import a website" }).click();
    const evil = await pythonZip([["index.html", "<h1>x</h1>"], ["../evil.html", "<h1>evil</h1>"]]);
    await page.locator("#import-zip").setInputFiles({ name: "evil.zip", mimeType: "application/zip", buffer: evil });
    await expect(page.locator("#dialog [role=status].error")).toContainText("Unsafe path");
  });

  test("custom code runs only in the preview and can be turned off", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await page.locator("#right-tab-site").click();
    const box = page.locator("#inject-project-bodyEnd");
    await box.fill('<script src="http://insecure.example/x.js"></script>');
    await box.locator("..").getByRole("button", { name: "Apply" }).click();
    await expect(page.locator("#inject-project-bodyEnd-hint")).toContainText("https://");
    await box.fill('<script>document.body.dataset.injected = "yes"; console.log("injected code ran");</script>');
    await box.locator("..").getByRole("button", { name: "Apply" }).click();
    await expect(page.locator("#inject-project-bodyEnd-hint")).toContainText("Saved");
    await page.locator("#mode-preview").click();
    await expect(runFrame(page).locator("body")).toHaveAttribute("data-injected", "yes");
    await expect(page.locator(".console-list li", { hasText: "injected code ran" })).toBeVisible();
    // Never in the editor itself, and not on the design canvas.
    expect(await page.evaluate(() => document.body.dataset.injected)).toBeUndefined();
    await page.locator("#mode-design").click();
    expect(await canvas(page).locator("body").getAttribute("data-injected")).toBeNull();
    // Turn it off for the preview: the export still has it.
    await page.locator("#right-tab-site").click();
    await page.locator("#inject-preview").uncheck();
    await page.locator("#mode-preview").click();
    await expect(runFrame(page).locator("h1")).toHaveText("My new site");
    await expect.poll(() => runFrame(page).locator("body").getAttribute("data-injected")).toBeNull();
    const zip = await downloadZip(page, () => page.locator("#btn-export").click());
    expect(zip.text["index.html"]).toContain('<script>document.body.dataset.injected = "yes"; console.log("injected code ran");</script>');
  });
});
