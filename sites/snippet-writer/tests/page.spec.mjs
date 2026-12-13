// End-to-end tests for the core editor: starters, blanks, free text, reorder, undo,
// custom snippets, export/import, storage failures and rendering of user text.
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { STARTERS } from "../library-data.js";

const URL = "/sites/snippet-writer/";
const DOC_KEY = "sites.snippet-writer.document";
const LIB_KEY = "sites.snippet-writer.library";

const insertButton = (page, title) => page.getByRole("button", { name: `Insert “${title}”`, exact: true });
const blocks = (page) => page.locator("#blocks > li.block");
const preview = (page) => page.locator("#preview-doc");

// The page scrolls smoothly unless reduced motion is set (html { scroll-behavior: smooth },
// and a moved block is scrolled into view). Pointer actions compute their coordinates up
// front, so scroll first and wait until every block has kept its position for a few frames.
async function layoutSettled(page) {
  await page.waitForFunction(() => new Promise((resolve) => {
    const snapshot = () => [...document.querySelectorAll("#blocks > li.block")].map((li) => {
      const r = li.getBoundingClientRect();
      return `${r.top},${r.height}`;
    }).join("|");
    let last = snapshot();
    let still = 0;
    const tick = () => {
      const now = snapshot();
      still = now === last ? still + 1 : 0;
      last = now;
      if (still >= 5) resolve(true);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

async function fresh(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") errors.push(m.text());
  });
  await page.goto(URL);
  return errors;
}

// Playwright scrolls a target into view before a pointer action and picks the point at
// once. With html { scroll-behavior: smooth } that scroll is animated, so under load the
// click or drop can land on whatever is passing by. Turn the CSS property off here; the
// page's own scrollIntoView calls are unchanged, and layout.spec.mjs checks the property.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("scroll-behavior", "auto"));
  });
});

test.describe("starters and the editor", () => {
  test("inserts each starter, fills its blank and shows the result in the preview", async ({ page }) => {
    const errors = await fresh(page);
    for (const [i, starter] of STARTERS.entries()) {
      await insertButton(page, starter.text).click();
      const block = blocks(page).nth(i);
      const input = block.getByRole("textbox", { name: `${starter.placeholder}, blank in block ${i + 1}` });
      await expect(input).toBeFocused();
      await input.fill(`value ${i + 1}`);
    }
    await expect(blocks(page)).toHaveCount(13);
    for (const [i, starter] of STARTERS.entries()) {
      await expect(preview(page).locator("p").nth(i)).toHaveText(`${starter.text} value ${i + 1}`);
    }
    await expect(page.locator("#doc-stats")).toContainText("13 blocks");
    await expect(page.locator("#doc-stats")).not.toContainText("still empty");
    expect(errors).toEqual([]);
  });

  test("unfilled blanks are marked in the preview and counted", async ({ page }) => {
    await fresh(page);
    await insertButton(page, "Draw a diagram of").click();
    await expect(preview(page).locator("mark.blank")).toHaveText("[system]");
    await expect(page.locator("#doc-stats")).toContainText("1 blank still empty");
    await page.keyboard.type("the water cycle");
    await expect(preview(page)).toHaveText("Draw a diagram of the water cycle");
    await expect(preview(page).locator("mark.blank")).toHaveCount(0);
  });

  test("links to the example sites exist for eleven starters and not for the other two", async ({ page }) => {
    await fresh(page);
    const starters = page.locator("#cat-starters");
    for (const s of STARTERS) {
      const link = starters.getByRole("link", { name: `Example site for “${s.text}”` });
      if (s.link) await expect(link).toHaveAttribute("href", s.link);
      else await expect(link).toHaveCount(0);
    }
    await expect(starters.getByRole("link", { name: /^Example site for/ })).toHaveCount(11);
    await starters.getByRole("link", { name: "Example site for “Make a résumé for”" }).click();
    await expect(page).toHaveURL(/\/sites\/resume\/$/);
  });

  test("free-text paragraphs and headings go between snippets and build an outline", async ({ page }) => {
    await fresh(page);
    await page.getByRole("button", { name: "Add heading" }).click();
    await page.keyboard.type("Project brief");
    await insertButton(page, "Make a flier for").click();
    await page.keyboard.type("a stargazing evening");
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("Keep it to one page.\nUse large type.");
    await page.getByRole("button", { name: "Add heading" }).click();
    await page.keyboard.type("Details");
    await blocks(page).nth(3).getByRole("combobox", { name: "Heading level, block 4" }).selectOption("3");

    await expect(preview(page).locator("h5.pv-h3")).toHaveText("Details");
    await expect(preview(page).locator("h4.pv-h2")).toHaveText("Project brief");
    await expect(preview(page).locator("p").nth(1)).toHaveText("Keep it to one page.\nUse large type.");
    await page.locator("#outline summary").click();
    await expect(page.locator("#outline-list li")).toHaveText(["Project brief", "Details"]);
    await page.locator("#outline-list").getByRole("button", { name: "Details" }).click();
    await expect(page.getByRole("textbox", { name: "Heading text, block 4" })).toBeFocused();
    await expect(page.locator("#doc-stats")).toHaveText("4 blocks · 18 words · 99 characters");
  });

  test("keyboard reorder with Alt+arrows keeps focus and survives a reload", async ({ page }) => {
    await fresh(page);
    await insertButton(page, "Animate").click();
    await page.keyboard.type("first");
    await insertButton(page, "Make UI mockups for").click();
    await page.keyboard.type("second");
    await insertButton(page, "Draw a diagram of").click();
    const third = page.getByRole("textbox", { name: "system, blank in block 3" });
    await third.fill("third");
    await third.press("Alt+ArrowUp");
    await expect(page.getByRole("textbox", { name: "system, blank in block 2" })).toBeFocused();
    await page.keyboard.press("Alt+ArrowUp");
    await expect(page.getByRole("textbox", { name: "system, blank in block 1" })).toBeFocused();
    await page.keyboard.press("Alt+ArrowUp"); // already first: no change
    await page.keyboard.type("!");
    await expect(page.locator("#announcer")).toHaveText("Moved to position 1 of 3.");
    await expect(preview(page).locator("p")).toHaveText(["Draw a diagram of third!", "Animate first", "Make UI mockups for second"]);

    // Move the second block down with the keyboard while a button has focus; the move
    // itself must be saved (wait for the typing autosave first, so it cannot hide a bug).
    await expect(page.locator("#save-status")).toHaveText("All changes saved in this browser.");
    await blocks(page).nth(1).getByRole("button", { name: "Duplicate block 2" }).focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(blocks(page).nth(2).getByRole("button", { name: "Duplicate block 3" })).toBeFocused();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).blocks.map((b) => b.values.subject ?? b.values.product ?? b.values.system), DOC_KEY);
    expect(stored).toEqual(["third!", "second", "first"]);

    await page.reload();
    await expect(preview(page).locator("p")).toHaveText(["Draw a diagram of third!", "Make UI mockups for second", "Animate first"]);
    await expect(page.getByRole("textbox", { name: "system, blank in block 1" })).toHaveValue("third!");
  });

  test("move buttons and drag and drop reorder blocks", async ({ page }) => {
    await fresh(page);
    for (const t of ["one", "two", "three"]) await page.getByRole("button", { name: "Add paragraph" }).click().then(() => page.keyboard.type(t));
    await page.getByRole("button", { name: "Move block 1 down" }).click();
    await expect(preview(page).locator("p")).toHaveText(["two", "one", "three"]);
    await expect(page.getByRole("button", { name: "Move block 2 down" })).toBeFocused();
    await expect(page.getByRole("button", { name: "Move block 1 up" })).toHaveAttribute("aria-disabled", "true");

    const target = blocks(page).nth(2);
    await target.scrollIntoViewIfNeeded();
    await layoutSettled(page);
    const box = await target.boundingBox();
    await blocks(page).nth(0).locator(".handle").dragTo(target, { targetPosition: { x: 40, y: box.height - 6 } });
    await expect(preview(page).locator("p")).toHaveText(["one", "three", "two"]);
    await page.reload();
    await expect(preview(page).locator("p")).toHaveText(["one", "three", "two"]);
  });

  test("delete, duplicate and clear can be undone", async ({ page }) => {
    await fresh(page);
    await insertButton(page, "Make a résumé for").click();
    await page.keyboard.type("a data analyst");
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("Notes");

    await page.getByRole("button", { name: "Delete block 1" }).click();
    await expect(blocks(page)).toHaveCount(1);
    await expect(page.locator("#toast-text")).toHaveText("Deleted block 1.");
    // Typing elsewhere after the delete must not be lost by the undo.
    await page.getByRole("textbox", { name: "Paragraph text, block 1" }).fill("Notes, edited");
    await page.locator("#toast").getByRole("button", { name: "Undo" }).click();
    await expect(blocks(page)).toHaveCount(2);
    await expect(page.getByRole("textbox", { name: "person, blank in block 1" })).toHaveValue("a data analyst");
    await expect(page.getByRole("textbox", { name: "Paragraph text, block 2" })).toHaveValue("Notes, edited");

    await page.getByRole("button", { name: "Duplicate block 1" }).click();
    await expect(blocks(page)).toHaveCount(3);
    await expect(page.getByRole("textbox", { name: "person, blank in block 2" })).toHaveValue("a data analyst");
    await page.getByRole("textbox", { name: "person, blank in block 2" }).fill("a designer");
    await expect(page.getByRole("textbox", { name: "person, blank in block 1" })).toHaveValue("a data analyst");

    await page.getByRole("button", { name: "Delete block 3" }).click();
    await page.locator("body").click({ position: { x: 2, y: 2 } });
    await page.keyboard.press("Control+z");
    await expect(blocks(page)).toHaveCount(3);

    await page.getByRole("button", { name: "Clear document" }).click();
    await expect(blocks(page)).toHaveCount(0);
    await expect(page.locator("#doc-empty")).toBeVisible();
    await page.getByRole("button", { name: "Undo clear" }).click();
    await expect(blocks(page)).toHaveCount(3);
    await page.reload();
    await expect(blocks(page)).toHaveCount(3);
  });

  test("a delete or clear toast never undoes a later change", async ({ page }) => {
    await fresh(page);
    for (const t of ["one", "two"]) await page.getByRole("button", { name: "Add paragraph" }).click().then(() => page.keyboard.type(t));

    // Delete, then add a block while the toast is still up: the toast must go, so its
    // Undo cannot remove the new block instead of restoring the deleted one.
    await page.getByRole("button", { name: "Delete block 1" }).click();
    await expect(page.locator("#toast-text")).toHaveText("Deleted block 1.");
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("three");
    await expect(page.locator("#toast")).toBeHidden();
    await expect(preview(page).locator("p")).toHaveText(["two", "three"]);

    // The same for clear followed by a new block, and for delete followed by a duplicate.
    await page.getByRole("button", { name: "Clear document" }).click();
    await expect(page.locator("#toast-text")).toHaveText("Cleared the document.");
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("four");
    await expect(page.locator("#toast")).toBeHidden();
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("five");
    await page.getByRole("button", { name: "Delete block 2" }).click();
    await expect(page.locator("#toast-text")).toHaveText("Deleted block 2.");
    await page.getByRole("button", { name: "Duplicate block 1" }).click();
    await expect(page.locator("#toast")).toBeHidden();
    await expect(preview(page).locator("p")).toHaveText(["four", "four"]);

    // The undo stack itself still works in order: undo the duplicate (an insert), then the delete.
    await page.getByRole("button", { name: "Undo insert" }).click();
    await page.getByRole("button", { name: "Undo delete" }).click();
    await expect(preview(page).locator("p")).toHaveText(["four", "five"]);
  });

  test("user text in blanks is rendered as text, never as HTML", async ({ page }) => {
    await fresh(page);
    const payload = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
    await insertButton(page, "Write a document:").click();
    await page.keyboard.type(payload);
    await page.getByRole("button", { name: "Add heading" }).click();
    await page.keyboard.type(payload);
    await expect(preview(page).locator("p")).toHaveText(`Write a document: ${payload}`);
    await expect(preview(page).locator("h4")).toHaveText(payload);
    await page.locator('input[name="view"][value="markdown"]').check();
    await expect(page.locator("#preview-src")).toContainText(`## ${payload}`);
    await page.reload();
    await expect(page.locator("img, script:not([src])")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });
});

test.describe("custom snippets", () => {
  test("create with validation, edit, delete with undo, and hide a built-in", async ({ page }) => {
    await fresh(page);
    await page.getByText("Create your own snippet").click();
    const text = page.getByLabel("Snippet text");
    const save = page.getByRole("button", { name: "Save snippet" });

    await save.click();
    await expect(page.locator("#c-error")).toHaveText("The snippet text is required.");
    await text.fill("Plan a trip to {city");
    await expect(page.locator("#c-preview")).toContainText("Problem: Unclosed");
    await save.click();
    await expect(page.locator("#c-error")).toContainText("Unclosed “{” at position 16");
    await expect(text).toHaveAttribute("aria-invalid", "true");
    await text.fill("Plan a trip to {the city}");
    await save.click();
    await expect(page.locator("#c-error")).toContainText("Placeholder “{the city}” is not allowed");
    await text.fill("Design a mobile app for {subject}");
    await save.click();
    await expect(page.locator("#c-error")).toContainText("already exists in “Starter snippets”");

    await text.fill("Plan a trip to {city} for {people}");
    await expect(page.locator("#c-preview")).toHaveText("Blanks: {city}, {people}");
    await page.getByLabel("Category").last().selectOption("Writing");
    await page.getByLabel("Description (optional)").fill("Travel plans");
    await save.click();
    await expect(page.locator("#c-error")).toBeHidden();
    const custom = page.locator("#cat-custom");
    await expect(custom.locator(".card")).toHaveCount(1);
    await expect(custom.locator(".card-text")).toHaveText("Plan a trip to {city} for {people}");

    await insertButton(page, "Plan a trip to {city} for {people}").click();
    await page.keyboard.type("Lisbon");
    await page.getByRole("textbox", { name: "people, blank in block 1" }).fill("two");
    await expect(preview(page)).toHaveText("Plan a trip to Lisbon for two");

    await page.getByRole("button", { name: "Edit “Plan a trip to {city} for {people}”" }).click();
    await expect(text).toHaveValue("Plan a trip to {city} for {people}");
    await text.fill("Plan a weekend in {city}");
    await page.getByRole("button", { name: "Update snippet" }).click();
    await expect(custom.locator(".card-text")).toHaveText("Plan a weekend in {city}");
    // Blocks already in the document keep the wording they were inserted with.
    await expect(preview(page)).toHaveText("Plan a trip to Lisbon for two");

    await page.getByRole("button", { name: "Delete “Plan a weekend in {city}”" }).click();
    await expect(custom.locator(".card")).toHaveCount(0);
    await page.locator("#toast").getByRole("button", { name: "Undo" }).click();
    await expect(custom.locator(".card")).toHaveCount(1);

    // Built-in snippets cannot be deleted, but can be hidden and shown again.
    const starters = page.locator("#cat-starters");
    await expect(starters.getByRole("button", { name: /^Delete/ })).toHaveCount(0);
    await starters.getByRole("button", { name: "Hide “Animate”" }).click();
    await expect(insertButton(page, "Animate")).toHaveCount(0);
    await expect(page.locator("#hidden-count")).toHaveText("1");
    await page.reload();
    await expect(insertButton(page, "Animate")).toHaveCount(0);
    await expect(page.locator("#cat-custom .card")).toHaveCount(1);
    await page.getByLabel(/Show hidden snippets/).check();
    await page.getByRole("button", { name: "Unhide “Animate”" }).click();
    await page.getByLabel(/Show hidden snippets/).uncheck();
    await expect(insertButton(page, "Animate")).toHaveCount(1);
  });

  test("a custom snippet with markup in it is shown as text", async ({ page }) => {
    await fresh(page);
    await page.getByText("Create your own snippet").click();
    const payload = '<img src=x onerror="window.__xss=1"> about {topic}';
    await page.getByLabel("Snippet text").fill(payload);
    await page.getByRole("button", { name: "Save snippet" }).click();
    await expect(page.locator("#cat-custom .card-text")).toHaveText(payload);
    await page.locator("#cat-custom").getByRole("button", { name: /^Insert/ }).click();
    await expect(preview(page)).toHaveText('<img src=x onerror="window.__xss=1"> about [topic]');
    await expect(page.locator("img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });
});

test.describe("export and import", () => {
  test("downloads Markdown and plain text, and copies to the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await fresh(page);
    await page.getByRole("button", { name: "Add heading" }).click();
    await page.keyboard.type("Launch plan");
    await insertButton(page, "Put together a research report on").click();
    await page.keyboard.type("password managers");
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("Cite *every* source.");
    await insertButton(page, "Make a slide deck about").click();

    const expected = "## Launch plan\n\nPut together a research report on password managers\n\nCite *every* source.\n\nMake a slide deck about [topic]\n";
    const [md] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download .md" }).click()]);
    expect(md.suggestedFilename()).toMatch(/^document-\d{4}-\d{2}-\d{2}\.md$/);
    expect(await readFile(await md.path(), "utf8")).toBe(expected);

    const [txt] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download .txt" }).click()]);
    expect(await readFile(await txt.path(), "utf8")).toBe(
      "Launch plan\n-----------\n\nPut together a research report on password managers\n\nCite *every* source.\n\nMake a slide deck about [topic]\n",
    );

    await page.getByRole("button", { name: "Copy Markdown" }).click();
    await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);

    await page.locator('input[name="view"][value="markdown"]').check();
    await expect(page.locator("#preview-src")).toHaveText(expected);
    await page.locator('input[name="view"][value="plain"]').check();
    await expect(page.locator("#preview-src")).toContainText("Launch plan\n-----------");
  });

  test("custom snippets round-trip through JSON export and import, merging without overwriting", async ({ page }) => {
    await fresh(page);
    await page.getByText("Create your own snippet").click();
    await page.getByLabel("Snippet text").fill("Review the code of {project}");
    await page.getByRole("button", { name: "Save snippet" }).click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export my snippets (.json)" }).click()]);
    const exported = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(exported).toMatchObject({ format: "snippet-writer.snippets", version: 1, snippets: [{ template: "Review the code of {project}", kind: "Other" }] });

    // The same id with different text, the same text under another id, and a new snippet.
    const own = exported.snippets[0];
    const file = {
      ...exported,
      snippets: [
        { ...own, template: "Review the tests of {project}" },
        { ...own, id: "c-import-0002" },
        { id: "c-import-0003", template: "Summarise {paper}", description: "", example: "", kind: "Research" },
      ],
    };
    await page.locator("#import-snippets").setInputFiles({ name: "s.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
    await expect(page.locator("#toast-text")).toHaveText("Imported 2 snippets, skipped 1 already in the library, gave 1 a new id.");
    await expect(page.locator("#cat-custom .card-text")).toHaveText(["Review the code of {project}", "Review the tests of {project}", "Summarise {paper}"]);

    await page.reload();
    await expect(page.locator("#cat-custom .card")).toHaveCount(3);
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), LIB_KEY);
    expect(new Set(stored.custom.map((s) => s.id)).size).toBe(3);
  });

  test("refuses invalid and oversized imports without changing anything", async ({ page }) => {
    await fresh(page);
    await page.getByText("Create your own snippet").click();
    const bad = { format: "snippet-writer.snippets", version: 1, snippets: [{ id: "c-good-0001", template: "Fine {x}" }, { id: "c-bad-0002", template: "Broken {x" }] };
    await page.locator("#import-snippets").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(bad)) });
    await expect(page.locator("#notice-text")).toContainText("Import failed: snippet 2: Unclosed “{” at position 8");
    await expect(page.locator("#cat-custom .card")).toHaveCount(0);
    await page.getByRole("button", { name: "Dismiss" }).click();
    await page.locator("#import-snippets").setInputFiles({ name: "big.json", mimeType: "application/json", buffer: Buffer.alloc(600 * 1024, 0x20) });
    await expect(page.locator("#notice-text")).toHaveText("Import refused: “big.json” is larger than 512 KB.");
    await page.getByRole("button", { name: "Dismiss" }).click();
    await page.locator("#import-snippets").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("not json") });
    await expect(page.locator("#notice-text")).toHaveText("Import failed: the file is not valid JSON. Nothing was imported.");
  });

  test("printing shows only the assembled document", async ({ page }) => {
    await fresh(page);
    await insertButton(page, "Make a flier for").click();
    await page.keyboard.type("a book swap");
    await page.locator('input[name="view"][value="markdown"]').check();
    await page.emulateMedia({ media: "print" });
    await expect(preview(page)).toBeVisible();
    await expect(preview(page)).toHaveText("Make a flier for a book swap");
    for (const selector of ["#library", "#document", "#builder", ".site-header", ".exports", ".view-switch", "#preview-src", ".app-head"]) {
      await expect(page.locator(selector).first()).toBeHidden();
    }
  });
});

test.describe("storage failures", () => {
  test("corrupt saved data is backed up under a separate key and the user is told", async ({ page }) => {
    await page.goto(URL);
    await page.evaluate(
      ([docKey, libKey]) => {
        localStorage.setItem(docKey, "{corrupt");
        localStorage.setItem(libKey, JSON.stringify({ version: 1, custom: [{ id: "c-ok-00001", template: "Fine {x}" }, { id: "bad" }] }));
      },
      [DOC_KEY, LIB_KEY],
    );
    await page.reload();
    await expect(page.locator("#notice-text")).toContainText("Your saved document was unreadable (not valid JSON)");
    await expect(page.locator("#notice-text")).toContainText("Your saved snippet library was partly unreadable (1 entry skipped)");
    const backups = await page.evaluate(() =>
      Object.keys(localStorage)
        .filter((k) => k.includes(".corrupt-"))
        .sort()
        .map((k) => [k.replace(/\d+$/, "N"), localStorage.getItem(k)]),
    );
    expect(backups).toEqual([
      [`${DOC_KEY}.corrupt-N`, "{corrupt"],
      [`${LIB_KEY}.corrupt-N`, JSON.stringify({ version: 1, custom: [{ id: "c-ok-00001", template: "Fine {x}" }, { id: "bad" }] })],
    ]);
    await expect(page.locator("#cat-custom .card")).toHaveCount(1);
    // The page still works and saves a fresh document.
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("new start");
    await expect(page.locator("#save-status")).toHaveText("All changes saved in this browser.");
  });

  test("when the backup cannot be written, nothing overwrites the original", async ({ page }) => {
    await page.goto(URL);
    await page.evaluate((key) => localStorage.setItem(key, '{"version":1,"blocks":"oops"}'), DOC_KEY);
    await page.addInitScript(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (String(key).includes(".corrupt-")) throw new DOMException("full", "QuotaExceededError");
        return original.call(this, key, value);
      };
    });
    await page.reload();
    await expect(page.locator("#notice-text")).toContainText("could not be backed up");
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("x");
    await expect(page.locator("#save-status")).toContainText("Not saving");
    expect(await page.evaluate((key) => localStorage.getItem(key), DOC_KEY)).toBe('{"version":1,"blocks":"oops"}');
  });

  test("a full storage is reported instead of failing silently", async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
    });
    await page.goto(URL);
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("hello");
    await expect(page.locator("#save-status")).toHaveText("Not saved: browser storage is full or blocked. Export to keep a copy.");
  });
});
