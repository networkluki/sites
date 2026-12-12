// End-to-end tests of the editor page.
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const URL = "/sites/markdown-editor/";
const KEY = "sites.markdown-editor.document";

const source = (page) => page.locator("#source");
const preview = (page) => page.locator("#preview");

async function setSource(page, text) {
  await source(page).fill(text);
}

async function select(page, start, end) {
  await source(page).evaluate((el, [s, e]) => {
    el.focus();
    el.setSelectionRange(s, e);
  }, [start, end]);
}

test.beforeEach(async ({ page }) => {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(msg.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("dialog", (dialog) => {
    problems.push(`dialog: ${dialog.message()}`);
    dialog.dismiss();
  });
  page.problems = problems;
  // Never touch the real network: any non-local request fails the test.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => {
    problems.push(`network: ${route.request().url()}`);
    route.abort();
  });
});

test.afterEach(async ({ page }) => {
  expect(page.problems).toEqual([]);
});

test("shows the starter document and statistics", async ({ page }) => {
  await page.goto(URL);
  await expect(preview(page).locator("h1")).toHaveText("Welcome to the Markdown editor");
  await expect(preview(page).locator("table")).toBeVisible();
  await expect(preview(page).locator('img[src="img/sample.svg"]')).toBeVisible();
  await expect(preview(page).locator("a.remote-image")).toHaveAttribute("href", "https://example.com/photo.jpg");
  await expect(preview(page).locator("input[type=checkbox]").first()).toBeDisabled();
  await expect(page.locator("#stat-words")).toHaveText(/^\d[\d,]* words$/);
  await expect(page.locator("#stat-reading")).toHaveText(/^\d+ min read$/);
  await expect(page.locator("#save-status")).toHaveText("Sample document: your edits are saved automatically");
});

test("the preview updates live while typing", async ({ page }) => {
  await page.goto(URL);
  await setSource(page, "");
  await expect(preview(page)).toBeEmpty();
  await expect(page.locator("#stat-words")).toHaveText("0 words");
  await expect(page.locator("#stat-reading")).toHaveText("No reading time");
  await source(page).pressSequentially("# Live\n\nSome *text* and `code`.");
  await expect(preview(page).locator("h1")).toHaveText("Live");
  await expect(preview(page).locator("em")).toHaveText("text");
  await expect(preview(page).locator("code")).toHaveText("code");
  await expect(page.locator("#stat-words")).toHaveText("5 words");
  await expect(page.locator("#stat-chars")).toHaveText("31 characters");
  await expect(page.locator("#stat-reading")).toHaveText("1 min read");
});

test("toolbar buttons and keyboard shortcuts format the selection", async ({ page }) => {
  await page.goto(URL);
  await setSource(page, "make this bold");
  await select(page, 10, 14);
  await page.getByRole("button", { name: "Bold" }).click();
  await expect(source(page)).toHaveValue("make this **bold**");
  await expect(source(page)).toBeFocused();
  await expect(preview(page).locator("strong")).toHaveText("bold");
  // The selection still covers the word, so the same button toggles it off.
  await page.getByRole("button", { name: "Bold" }).click();
  await expect(source(page)).toHaveValue("make this bold");

  await select(page, 5, 9);
  await page.keyboard.press("ControlOrMeta+i");
  await expect(source(page)).toHaveValue("make *this* bold");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(source(page)).toHaveValue("make this bold");

  await select(page, 10, 14);
  await page.keyboard.press("ControlOrMeta+b");
  await expect(source(page)).toHaveValue("make this **bold**");

  await select(page, 0, 4);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(source(page)).toHaveValue("[make](https://) this **bold**");
  await page.keyboard.type("https://example.com");
  await expect(source(page)).toHaveValue("[make](https://example.com) this **bold**");
  await expect(preview(page).locator("a")).toHaveAttribute("href", "https://example.com");
  await expect(preview(page).locator("a")).toHaveAttribute("rel", "noopener noreferrer");

  await setSource(page, "Title\nfirst\nsecond");
  await select(page, 2, 2);
  await page.getByRole("button", { name: "Heading" }).click();
  await expect(source(page)).toHaveValue("# Title\nfirst\nsecond");
  await select(page, 8, 19);
  await page.getByRole("button", { name: "List" }).click();
  await expect(source(page)).toHaveValue("# Title\n- first\n- second");
  await expect(preview(page).locator("li")).toHaveText(["first", "second"]);
  await page.getByRole("button", { name: "Quote" }).click();
  await expect(source(page)).toHaveValue("# Title\n> - first\n> - second");
  await expect(preview(page).locator("blockquote li")).toHaveCount(2);

  await setSource(page, "x = 1");
  await select(page, 0, 5);
  await page.getByRole("button", { name: "Code block" }).click();
  await expect(source(page)).toHaveValue("```\nx = 1\n```");
  await expect(preview(page).locator("pre code")).toHaveText("x = 1\n");
  await setSource(page, "run ls");
  await select(page, 4, 6);
  await page.getByRole("button", { name: "Inline code" }).click();
  await expect(source(page)).toHaveValue("run `ls`");
  await page.getByRole("button", { name: "Italic" }).click();
  await expect(source(page)).toHaveValue("run `*ls*`");
});

test("a toolbar edit that would pass the length limit is refused and nothing oversized is saved", async ({ page }) => {
  await page.goto(URL);
  const limit = await source(page).evaluate((el) => el.maxLength);
  expect(limit).toBe(500000);
  const doc = "a" + "x".repeat(limit - 1);
  await source(page).evaluate((el, text) => {
    el.value = text;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, doc);
  await select(page, 0, 1);
  await page.getByRole("button", { name: "Bold" }).click();
  await expect(page.locator("#notice")).toBeVisible();
  await expect(page.locator("#notice")).toContainText("limit");
  expect(await source(page).evaluate((el) => el.value.length)).toBe(limit);
  await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}").text?.length ?? 0, KEY)).toBe(limit);
  await page.reload();
  expect(await source(page).evaluate((el) => el.value.length)).toBe(limit);
});

test("the toolbar is one tab stop with arrow-key navigation", async ({ page }) => {
  await page.goto(URL);
  await page.getByRole("button", { name: "Bold" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Italic" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("button", { name: "Quote" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Bold" })).toBeFocused();
  expect(await page.locator("#toolbar [tabindex='0']").count()).toBe(1);
  await page.keyboard.press("Tab");
  await expect(page.locator("#import")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Bold" })).toBeFocused();
});

test("autosave keeps the document after a reload", async ({ page }) => {
  await page.goto(URL);
  await setSource(page, "# Saved\n\nkeep me");
  await expect(page.locator("#save-status")).toHaveText("All changes saved");
  const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), KEY));
  expect(stored).toMatchObject({ version: 1, text: "# Saved\n\nkeep me" });
  await page.reload();
  await expect(source(page)).toHaveValue("# Saved\n\nkeep me");
  await expect(preview(page).locator("h1")).toHaveText("Saved");
  await expect(page.locator("#save-status")).toHaveText("All changes saved");

  // An empty document stays empty instead of bringing the sample back.
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(source(page)).toHaveValue("");
  await page.reload();
  await expect(source(page)).toHaveValue("");
});

test("clear and sample can be undone", async ({ page }) => {
  await page.goto(URL);
  await setSource(page, "mine");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(source(page)).toHaveValue("");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(source(page)).toHaveValue("mine");
  await page.getByRole("button", { name: "Sample" }).click();
  await expect(preview(page).locator("h1")).toHaveText("Welcome to the Markdown editor");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(source(page)).toHaveValue("mine");
});

test("exports Markdown and a standalone HTML file", async ({ page }) => {
  await page.goto(URL);
  const text = "# Trip notes\n\n**Day 1**: <script>window.__xss=1</script> [map](https://example.com/map)\n\n| a | b |\n|:-:|--:|\n| 1 | 2 |\n";
  await setSource(page, text);

  const [mdDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export .md" }).click()]);
  expect(mdDownload.suggestedFilename()).toBe("trip-notes.md");
  expect(await readFile(await mdDownload.path(), "utf8")).toBe(text);

  const [htmlDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export .html" }).click()]);
  expect(htmlDownload.suggestedFilename()).toBe("trip-notes.html");
  const exported = await readFile(await htmlDownload.path(), "utf8");
  expect(exported.startsWith("<!DOCTYPE html>")).toBe(true);
  expect(exported).toContain("<title>Trip notes</title>");
  expect(exported).toContain("<style>");
  expect(exported).toContain("<h1>Trip notes</h1>");
  expect(exported).toContain("<strong>Day 1</strong>");
  expect(exported).toContain("&lt;script&gt;window.__xss=1&lt;/script&gt;");
  expect(exported).toContain('<a href="https://example.com/map" rel="noopener noreferrer" target="_blank">map</a>');
  expect(exported).toContain('<th class="align-center">a</th>');
  expect(exported).not.toMatch(/<script/i);

  // Opening the exported file runs nothing and shows the content.
  const viewer = await page.context().newPage();
  const viewerProblems = [];
  viewer.on("dialog", (d) => {
    viewerProblems.push(d.message());
    d.dismiss();
  });
  await viewer.setContent(exported);
  await expect(viewer.locator("h1")).toHaveText("Trip notes");
  expect(await viewer.locator("script").count()).toBe(0);
  expect(await viewer.evaluate(() => window.__xss)).toBeUndefined();
  expect(viewerProblems).toEqual([]);
  await viewer.close();
});

test("imports a Markdown file and rejects bad files", async ({ page }) => {
  await page.goto(URL);
  await setSource(page, "before import");
  const input = page.locator("#import");

  await input.setInputFiles({ name: "notes.md", mimeType: "text/markdown", buffer: Buffer.from("\ufeff# Imported\r\n\r\nHello", "utf8") });
  await expect(source(page)).toHaveValue("# Imported\n\nHello");
  await expect(preview(page).locator("h1")).toHaveText("Imported");
  await expect(page.locator("#toast-text")).toHaveText('Imported "notes.md".');
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(source(page)).toHaveValue("before import");

  await input.setInputFiles({ name: "bad.md", mimeType: "text/markdown", buffer: Buffer.from([0x23, 0x20, 0xff, 0xfe, 0x41]) });
  await expect(page.locator("#notice-text")).toHaveText("Import failed: The file is not valid UTF-8 text.");
  await expect(source(page)).toHaveValue("before import");

  await input.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("x") });
  await expect(page.locator("#notice-text")).toHaveText("Import failed: Only .md, .markdown and .txt files can be imported.");

  await input.setInputFiles({ name: "huge.txt", mimeType: "text/plain", buffer: Buffer.alloc(1024 * 1024 + 1, 0x61) });
  await expect(page.locator("#notice-text")).toContainText('Import refused: "huge.txt" is larger than 1,048,576 bytes.');
  await expect(source(page)).toHaveValue("before import");

  const name = '<img src=x onerror="window.__xss=1">.md';
  await input.setInputFiles({ name, mimeType: "text/markdown", buffer: Buffer.from("ok") });
  await expect(page.locator("#toast-text")).toHaveText(`Imported "${name}".`);
  expect(await page.locator("#toast img").count()).toBe(0);
});

test("nothing from the document ever runs", async ({ page }) => {
  await page.goto(URL);
  const violations = [];
  await page.exposeFunction("reportViolation", (v) => violations.push(v));
  await page.evaluate(() => document.addEventListener("securitypolicyviolation", (e) => window.reportViolation(e.violatedDirective)));
  const payload = [
    "<script>window.__xss = 1</script>",
    '<img src=x onerror="window.__xss = 2">',
    '<svg onload="window.__xss = 3"></svg>',
    "<iframe src=\"javascript:window.__xss = 4\"></iframe>",
    "[click](javascript:window.__xss=5) [case](JaVaScRiPt:window.__xss=6) [entity](java&#115;cript:window.__xss=7)",
    "[space]( javascript:window.__xss=8) [data](data:text/html,<script>parent.__xss=9</script>) [vb](vbscript:x)",
    "![img](javascript:window.__xss=10) ![svg](data:image/svg+xml,<svg onload=parent.__xss=11>)",
    "<javascript:window.__xss=12>",
    '[title](https://example.com "x\\" onmouseover=\\"window.__xss=13")',
    "```html\n<script>window.__xss = 14</script>\n```",
    "| <b onclick=window.__xss=15>cell</b> |\n|---|",
    "- [ ] <a href=javascript:window.__xss=16>task</a>",
    "> <style>body{display:none}</style><object data=x></object>",
  ].join("\n\n");
  await setSource(page, payload);
  await expect(preview(page).locator("pre code")).toContainText("<script>window.__xss = 14</script>");

  const report = await preview(page).evaluate((root) => {
    const all = [...root.querySelectorAll("*")];
    return {
      tags: [...new Set(all.map((el) => el.tagName.toLowerCase()))].sort(),
      handlers: all.flatMap((el) => [...el.attributes].filter((a) => /^on/i.test(a.name) || a.name === "style").map((a) => a.name)),
      hrefs: [...root.querySelectorAll("[href]")].map((el) => el.getAttribute("href")),
      srcs: [...root.querySelectorAll("[src]")].map((el) => el.getAttribute("src")),
    };
  });
  for (const tag of ["script", "iframe", "svg", "object", "style", "embed"]) expect(report.tags).not.toContain(tag);
  expect(report.handlers).toEqual([]);
  expect(report.srcs).toEqual([]);
  expect(report.hrefs).toEqual(["https://example.com"]);

  // Hover and click everything in the preview.
  const links = preview(page).locator("a, th, li, code");
  for (let i = 0; i < (await links.count()); i += 1) await links.nth(i).hover();
  await preview(page).locator("th").click();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  expect(violations).toEqual([]);

  // Still safe after a reload from storage.
  await expect(page.locator("#save-status")).toHaveText("All changes saved");
  await page.reload();
  await expect(preview(page).locator("pre code")).toContainText("window.__xss = 14");
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});

test("relative links in the preview do not navigate away", async ({ page }) => {
  await page.goto(URL);
  await setSource(page, "[other page](other.md)");
  await preview(page).getByRole("link", { name: "other page" }).click();
  await expect(page.locator("#toast-text")).toHaveText('Relative link "other.md" is not opened from the preview.');
  await expect(page).toHaveURL(new RegExp(`${URL}$`));
});

test("narrow screens switch between Edit and Preview tabs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL);
  const tabs = page.getByRole("tablist", { name: "View" });
  await expect(tabs).toBeVisible();
  await expect(source(page)).toBeVisible();
  await expect(preview(page)).toBeHidden();
  await setSource(page, "# Small screen");

  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByRole("tab", { name: "Preview" })).toHaveAttribute("aria-selected", "true");
  await expect(preview(page)).toBeVisible();
  await expect(source(page)).toBeHidden();
  await expect(preview(page).locator("h1")).toHaveText("Small screen");
  await expect(page.getByRole("tabpanel")).toHaveCount(1);

  await page.getByRole("tab", { name: "Preview" }).press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Edit" })).toBeFocused();
  await expect(source(page)).toBeVisible();

  // A toolbar action from the preview tab returns to the editor.
  await page.getByRole("tab", { name: "Preview" }).click();
  await page.getByRole("button", { name: "Bold" }).click();
  await expect(source(page)).toBeVisible();
  await expect(source(page)).toBeFocused();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(tabs).toBeHidden();
  await expect(source(page)).toBeVisible();
  await expect(preview(page)).toBeVisible();
  await expect(page.getByRole("tabpanel")).toHaveCount(0);
});

test("corrupt saved data is backed up and the sample is shown", async ({ page }) => {
  await page.goto(URL);
  await page.evaluate((key) => localStorage.setItem(key, '{"version":1,"text":42'), KEY);
  await page.reload();
  await expect(page.locator("#notice-text")).toContainText("unreadable (not valid JSON)");
  await expect(preview(page).locator("h1")).toHaveText("Welcome to the Markdown editor");
  const backups = await page.evaluate(
    (key) =>
      Object.keys(localStorage)
        .filter((k) => k.startsWith(`${key}.corrupt-`))
        .map((k) => localStorage.getItem(k)),
    KEY,
  );
  expect(backups).toEqual(['{"version":1,"text":42']);
});

test("a full storage is reported instead of failing silently", async ({ page }) => {
  await page.goto(URL);
  await page.evaluate(() => {
    window.__realSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem() {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });
  await setSource(page, "not saved");
  await expect(page.locator("#save-status")).toHaveText("Not saved: storage is full or unavailable");
  await expect(page.locator("#notice-text")).toContainText("Your changes could not be saved");

  await page.evaluate(() => {
    Storage.prototype.setItem = window.__realSetItem;
  });
  await source(page).press("End");
  await page.keyboard.type("!");
  await expect(page.locator("#save-status")).toHaveText("All changes saved");
  await expect(page.locator("#notice")).toBeHidden();
  await page.reload();
  await expect(source(page)).toHaveValue("not saved!");
});

test("an edit in another tab is picked up", async ({ page, context }) => {
  await page.goto(URL);
  const other = await context.newPage();
  await other.goto(URL);
  await setSource(page, "# From tab one");
  await expect(page.locator("#save-status")).toHaveText("All changes saved");
  await expect(other.locator("#preview h1")).toHaveText("From tab one");
  await other.close();
});
