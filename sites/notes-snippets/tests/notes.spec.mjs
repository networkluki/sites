import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { createSnippet, mergeImport, parseStore, searchSnippets, serialize, validateDraft } from "../snippets.js";

const URL = "/sites/notes-snippets/";
const KEY_SNIPPETS = "sites.notes-snippets.snippets.v1";

test.describe("snippet logic", () => {
  test("validates drafts", () => {
    expect(validateDraft({ title: " a ", lang: "Bash", body: "ls\r\n" })).toEqual({
      ok: true,
      value: { title: "a", lang: "bash", body: "ls\n" },
    });
    expect(validateDraft({ title: "", body: "x" }).ok).toBe(false);
    expect(validateDraft({ title: "t", body: "   " }).ok).toBe(false);
    expect(validateDraft({ title: "t", lang: "no spaces", body: "x" }).ok).toBe(false);
    expect(validateDraft({ title: "x".repeat(121), body: "x" }).ok).toBe(false);
  });

  test("parses stored data defensively", () => {
    expect(parseStore(null)).toEqual({ snippets: [], dropped: 0, error: null });
    expect(parseStore("{broken").error).toBe("not valid JSON");
    expect(parseStore('{"version":2,"snippets":[]}').error).toMatch(/version/);
    const good = createSnippet({ title: "a", body: "b" }, { id: "id-00000001", now: 1 });
    const text = JSON.stringify({ version: 1, snippets: [good, { ...good }, { id: "x", title: "" }, "junk"] });
    const result = parseStore(text);
    expect(result.snippets).toEqual([good]);
    expect(result.dropped).toBe(3);
    expect(parseStore(serialize([good])).snippets).toEqual([good]);
  });

  test("rejects timestamps outside the Date range", () => {
    const good = createSnippet({ title: "a", body: "b" }, { id: "id-00000001", now: 1 });
    const bad = { ...good, id: "id-00000002", updatedAt: Number.MAX_SAFE_INTEGER };
    const result = parseStore(JSON.stringify({ version: 1, snippets: [good, bad] }));
    expect(result.snippets).toEqual([good]);
    expect(result.dropped).toBe(1);
  });

  test("merges imports without losing data", () => {
    const a = createSnippet({ title: "a", body: "1" }, { id: "id-0000000a", now: 1 });
    const b = createSnippet({ title: "b", body: "2" }, { id: "id-0000000b", now: 2 });
    const changedA = { ...a, body: "changed" };
    const result = mergeImport([a], [a, changedA, b], { makeId: () => "id-00000new" });
    expect(result.added).toBe(2);
    expect(result.skipped).toBe(1);
    expect(result.snippets.map((s) => s.id)).toEqual(["id-0000000a", "id-00000new", "id-0000000b"]);
  });

  test("searches newest first with every term", () => {
    const a = createSnippet({ title: "nft list", lang: "bash", body: "nft list ruleset" }, { id: "id-0000000a", now: 1 });
    const b = createSnippet({ title: "reload apache", lang: "bash", body: "apachectl -t" }, { id: "id-0000000b", now: 2 });
    expect(searchSnippets([a, b], "").map((s) => s.id)).toEqual(["id-0000000b", "id-0000000a"]);
    expect(searchSnippets([a, b], "BASH nft").map((s) => s.id)).toEqual(["id-0000000a"]);
  });
});

test.describe("page", () => {
  async function addSnippet(page, title, body, lang = "") {
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Language").fill(lang);
    await page.getByLabel("Content").fill(body);
    await page.getByRole("button", { name: "Save snippet" }).click();
  }

  test("notes autosave in session mode and survive a reload", async ({ page, context }) => {
    await page.goto(URL);
    await expect(page.getByLabel("Keep")).toHaveValue("session");
    await page.getByRole("textbox", { name: "Scratch notes" }).fill("temporary thought");
    await expect(page.locator("#notes-status")).toHaveText("17 characters · saved, cleared when this tab closes");
    await page.reload();
    await expect(page.getByRole("textbox", { name: "Scratch notes" })).toHaveValue("temporary thought");

    // A new tab has its own sessionStorage, so session-only notes do not appear there.
    const other = await context.newPage();
    await other.goto(URL);
    await expect(other.getByRole("textbox", { name: "Scratch notes" })).toHaveValue("");
  });

  test("notes in browser mode are shared with new tabs, and clear can be undone", async ({ page, context }) => {
    await page.goto(URL);
    await page.getByRole("textbox", { name: "Scratch notes" }).fill("keep me");
    await page.getByLabel("Keep").selectOption("local");
    await expect(page.locator("#notes-status")).toContainText("kept in this browser");

    const other = await context.newPage();
    await other.goto(URL);
    await expect(other.getByRole("textbox", { name: "Scratch notes" })).toHaveValue("keep me");

    await page.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Scratch notes" })).toHaveValue("");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("textbox", { name: "Scratch notes" })).toHaveValue("keep me");
  });

  test("a failed switch of storage mode keeps the notes where they were", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("textbox", { name: "Scratch notes" }).fill("do not lose me");
    await expect(page.locator("#notes-status")).toContainText("saved, cleared when this tab closes");
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (this === window.localStorage && key.endsWith(".notes")) throw new DOMException("full", "QuotaExceededError");
        return original.call(this, key, value);
      };
    });
    await page.getByLabel("Keep").selectOption("local");
    await expect(page.getByLabel("Keep")).toHaveValue("session");
    await expect(page.locator("#notice-text")).toContainText("Could not switch");
    await page.reload();
    await expect(page.getByRole("textbox", { name: "Scratch notes" })).toHaveValue("do not lose me");
  });

  test("add, search, edit, delete and undo snippets", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator("#snippet-count")).toHaveText("No snippets yet. Save your first one above.");
    await expect(page.getByRole("button", { name: "Cancel edit" })).toBeHidden();

    await page.getByRole("button", { name: "Save snippet" }).click();
    await expect(page.locator("#form-error")).toHaveText("Title is required.");

    await addSnippet(page, "List ruleset", "nft list ruleset", "nftables");
    await addSnippet(page, "Test config", "apachectl configtest", "apache");
    await expect(page.locator(".snippet")).toHaveCount(2);
    await expect(page.locator(".snippet h3").first()).toHaveText("Test config");

    await page.getByPlaceholder(/Search/).fill("nft");
    await expect(page.locator(".snippet")).toHaveCount(1);
    await expect(page.locator("#snippet-count")).toHaveText("1 of 2 snippets match.");
    await page.getByPlaceholder(/Search/).fill("");

    await page.getByRole("button", { name: "Edit List ruleset" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("List ruleset");
    await expect(page.getByRole("button", { name: "Cancel edit" })).toBeVisible();
    await page.getByLabel("Content").fill("nft -a list ruleset");
    await page.getByLabel("Content").press("Control+Enter");
    await expect(page.locator(".snippet pre").first()).toHaveText("nft -a list ruleset");
    await expect(page.getByRole("button", { name: "Save snippet" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel edit" })).toBeHidden();

    await page.getByRole("button", { name: "Delete Test config" }).click();
    await expect(page.locator(".snippet")).toHaveCount(1);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".snippet")).toHaveCount(2);

    await page.reload();
    await expect(page.locator(".snippet")).toHaveCount(2);
  });

  test("renders user content as text, not HTML", async ({ page }) => {
    await page.goto(URL);
    const payload = '<img src=x onerror="window.__xss=1">';
    await addSnippet(page, payload, payload);
    await expect(page.locator(".snippet h3")).toHaveText(payload);
    await expect(page.locator(".snippet img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("copy puts the snippet on the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(URL);
    await addSnippet(page, "Status", "systemctl status apache2");
    await page.getByRole("button", { name: "Copy Status" }).click();
    await expect(page.getByRole("button", { name: "Copy Status" })).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("systemctl status apache2");
  });

  test("export and import round-trip", async ({ page }) => {
    await page.goto(URL);
    await addSnippet(page, "One", "1");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export" }).click(),
    ]);
    const exported = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(exported.snippets.map((s) => s.title)).toEqual(["One"]);

    const extra = createSnippet({ title: "Two", body: "2" }, { id: "id-00000002", now: 5 });
    const file = { version: 1, snippets: [...exported.snippets, extra] };
    await page.locator("#import").setInputFiles({ name: "s.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
    await expect(page.locator("#toast-text")).toHaveText("Imported 1 snippet, skipped 1.");
    await expect(page.locator(".snippet")).toHaveCount(2);

    await page.locator("#import").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("nope") });
    await expect(page.locator("#notice-text")).toHaveText("Import failed: bad.json is not valid JSON.");
  });

  test("large exports can be imported again, oversized files are refused", async ({ page }) => {
    await page.goto(URL);
    const snippets = Array.from({ length: 60 }, (_, i) =>
      createSnippet({ title: `big ${i}`, body: "x".repeat(20_000) }, { id: `id-big-${String(i).padStart(4, "0")}`, now: i + 1 }),
    );
    const big = Buffer.from(JSON.stringify({ version: 1, snippets }, null, 2));
    expect(big.length).toBeGreaterThan(1_000_000);
    await page.locator("#import").setInputFiles({ name: "big.json", mimeType: "application/json", buffer: big });
    await expect(page.locator("#toast-text")).toHaveText("Imported 60 snippets.");
    await page.reload();
    await expect(page.locator(".snippet")).toHaveCount(60);

    const huge = Buffer.alloc(17 * 1024 * 1024, 0x20);
    await page.locator("#import").setInputFiles({ name: "huge.json", mimeType: "application/json", buffer: huge });
    await expect(page.locator("#notice-text")).toContainText("Import refused: huge.json is larger than");
  });

  test("corrupt stored data is backed up, not overwritten", async ({ page }) => {
    await page.goto(URL);
    await page.evaluate((key) => localStorage.setItem(key, "{corrupt"), KEY_SNIPPETS);
    await page.reload();
    await expect(page.locator("#notice-text")).toContainText("unreadable");
    const backups = await page.evaluate(
      (key) => Object.keys(localStorage).filter((k) => k.startsWith(`${key}.corrupt-`)).map((k) => localStorage.getItem(k)),
      KEY_SNIPPETS,
    );
    expect(backups).toEqual(["{corrupt"]);
  });
});
