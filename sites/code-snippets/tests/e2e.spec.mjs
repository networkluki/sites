// Browser tests: browsing, comparing, search, copy, favourites, language switch, links with
// state, safety (text stays text), the Markdown export, print styles and failure handling.
import { readFileSync } from "node:fs";
import { NS, PAGE, expect, open, shownLangs, test } from "./helpers.mjs";

const content = (page) => page.locator("#content");
const heading = (page) => page.locator("#view-title");

test.describe("browsing", () => {
  test("the first topic shows Python and JavaScript with code, output and a verified status", async ({ page }) => {
    await open(page);
    await expect(heading(page)).toHaveText("Hello world and comments");
    expect(await shownLangs(page)).toEqual(["python", "javascript"]);
    const python = page.locator('.card[data-lang="python"]');
    await expect(python.locator("pre code").first()).toContainText('print("Hello, World!")');
    await expect(python.locator(".tok-comment").first()).toContainText("# A comment");
    await expect(python.locator(".output pre")).toHaveText("Hello, World!\nHello, Ada!");
    await expect(python.locator(".check.ok")).toContainText("Ran with Python");
    await expect(page.locator("#verify-summary")).toContainText(/of \d+ snippets were run/);
    await expect(page.locator("#verify-summary")).toContainText("Swift");
  });

  test("the topic list, the pager and the topic select navigate, and the address follows", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await page.locator('#topic-list a[data-topic="loops"]').click();
    await expect(heading(page)).toHaveText("Loops");
    await expect(page).toHaveURL(/#topic=loops&langs=python,javascript$/);
    await expect(page.locator('#topic-list a[data-topic="loops"]')).toHaveAttribute("aria-current", "page");
    await expect(heading(page)).toBeFocused();
    await page.locator(".pager.next").click();
    await expect(heading(page)).toHaveText("Functions and parameters");
    await page.goBack();
    await expect(heading(page)).toHaveText("Loops");

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("#topic-list")).toBeHidden();
    await page.locator("#topic-select").selectOption("sets");
    await expect(heading(page)).toHaveText("Sets");
  });

  test("a 'not applicable' entry explains why", async ({ page }) => {
    await open(page, { hash: "#topic=closures&langs=python,sql" });
    const sql = page.locator('.card[data-lang="sql"]');
    await expect(sql).toHaveClass(/na/);
    await expect(sql).toContainText("Not applicable");
    await expect(sql).toContainText("SQL has no functions as values");
    await expect(sql.locator("pre")).toHaveCount(0);
  });

  test("Swift snippets say that they were checked by reading, not run", async ({ page }) => {
    await open(page, { hash: "#topic=hello&langs=swift" });
    await expect(page.locator('.card[data-lang="swift"] .check.no')).toHaveText(/Checked by reading, not run here/);
    await expect(page.locator('.card[data-lang="swift"] .check.ok')).toHaveCount(0);
  });

  test("snippets with extra files, arguments, input and varying output show all of it", async ({ page }) => {
    await open(page, { hash: "#topic=modules&langs=go" });
    await expect(page.locator('.card[data-lang="go"] .file')).toHaveText(["go.mod", "greet/greet.go", "main.go"]);
    await page.goto(`${PAGE}#topic=args&langs=c`);
    await expect(page.locator('.card[data-lang="c"] .io-line')).toContainText("Ada Lovelace");
    await page.goto(`${PAGE}#topic=stdin&langs=bash`);
    await expect(page.locator('.card[data-lang="bash"] .io-line')).toContainText("Ada");
    await page.goto(`${PAGE}#topic=datetime&langs=go`);
    await expect(page.locator('.card[data-lang="go"] .output .hint')).toContainText("different on every run");
    await page.goto(`${PAGE}#topic=json&langs=rust`);
    await expect(page.locator('.card[data-lang="rust"] .needs')).toContainText("serde_json");
  });

  test("the languages overview lists all 16 with documentation links, and one language shows every topic", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Languages", exact: true }).click();
    await expect(heading(page)).toHaveText("The languages");
    await expect(page.locator(".lang-card")).toHaveCount(16);
    const docs = page.locator(".lang-card a[rel=noopener]");
    await expect(docs).toHaveCount(16);
    for (const link of await docs.all()) {
      expect(await link.getAttribute("target")).toBeNull();
      expect(await link.getAttribute("href")).toMatch(/^https:\/\//);
    }
    await expect(page.locator('.lang-card[data-lang="swift"]')).toContainText("reading only");
    await page.locator('.lang-card[data-lang="lua"] a', { hasText: "All Lua snippets" }).click();
    await expect(heading(page)).toHaveText("Lua: every topic");
    await expect(page.locator(".card")).toHaveCount(34);
    await expect(page.locator('.card[data-id="lists/lua"] .output pre')).toContainText("kiwi, apple | cherry");
  });
});

test.describe("comparing languages", () => {
  test("languages can be added up to four, never fewer than one, and the link keeps them", async ({ page }) => {
    await open(page, { hash: "#topic=strings&langs=python" });
    const chip = (name) => page.locator(".chip", { hasText: new RegExp(`^${name.replace("+", "\\+")}$`) });
    await chip("Go").click();
    await chip("Rust").click();
    await chip("C++").click();
    expect(await shownLangs(page)).toEqual(["python", "go", "rust", "cpp"]);
    await expect(page).toHaveURL(/langs=python,go,rust,cpp/);
    await expect(chip("Go")).toHaveAttribute("aria-pressed", "true");
    await expect(chip("C++")).toBeFocused(); // focus stays on the chip that was clicked, after the redraw
  });

  test("a fifth language and removing the last one are refused with a message", async ({ page }) => {
    await open(page, { hash: "#topic=strings&langs=python,go,rust,cpp" });
    await page.locator(".chip", { hasText: /^Lua$/ }).click();
    await expect(page.locator("#status")).toHaveText(/at most four/);
    expect(await shownLangs(page)).toEqual(["python", "go", "rust", "cpp"]);
    await page.goto(`${PAGE}#topic=strings&langs=go`);
    await page.locator(".chip", { hasText: /^Go$/ }).click();
    await expect(page.locator("#status")).toHaveText(/At least one/);
    expect(await shownLangs(page)).toEqual(["go"]);
  });

  test("removing a language takes its card away", async ({ page }) => {
    await open(page, { hash: "#topic=maps&langs=python,ruby,php" });
    await page.locator(".chip", { hasText: /^Ruby$/ }).click();
    expect(await shownLangs(page)).toEqual(["python", "php"]);
    await expect(page.locator("#status")).toHaveText("Ruby removed.");
  });
});

test.describe("links with state", () => {
  test("a hash link opens the topic and languages it names", async ({ page }) => {
    await open(page, { hash: "#topic=loops&langs=lua,bash" });
    await expect(heading(page)).toHaveText("Loops");
    expect(await shownLangs(page)).toEqual(["lua", "bash"]);
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("invalid parts of a link are ignored and reported, and defaults are used", async ({ page }) => {
    await open(page, { hash: "#topic=nope&langs=python,klingon&view=admin&evil=%3Cimg%20src%3Dx%3E" });
    await expect(page.locator("#notice")).toBeVisible();
    await expect(page.locator("#notice-text")).toHaveText("Parts of the link were not understood and were ignored: topic, langs, view, evil.");
    await expect(heading(page)).toHaveText("Hello world and comments");
    expect(await shownLangs(page)).toEqual(["python", "javascript"]);
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("the skip link moves focus to the content without changing the view", async ({ page }) => {
    await open(page, { hash: "#topic=sets&langs=ruby" });
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
    await expect(heading(page)).toHaveText("Sets");
    expect(await shownLangs(page)).toEqual(["ruby"]);
  });

  test("a long search in non-Latin script survives a reload and a copied link", async ({ page }) => {
    const query = "日本語".repeat(33) + "日"; // as long as the search field allows
    await open(page);
    await page.locator("#search").fill(query);
    await expect(page.locator("#search-count")).toBeVisible();
    await expect(page).toHaveURL(/[#&]q=%E6%97%A5/);
    const link = page.url();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#search")).toHaveValue(query);
    await expect(page.locator("#notice")).toBeHidden();
    // The copied link opened in a new tab.
    const tab = await page.context().newPage();
    const errors = [];
    tab.on("pageerror", (error) => errors.push(error.message));
    await tab.goto(link);
    await expect(tab.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(tab.locator("#search")).toHaveValue(query);
    await expect(tab.locator("#search-count")).toBeVisible();
    await expect(tab.locator("#notice")).toBeHidden();
    expect(errors).toEqual([]);
    await tab.close();
  });

  test("editing the hash by hand redraws the page", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      window.location.hash = "#view=language&lang=kotlin";
    });
    await expect(heading(page)).toHaveText("Kotlin: every topic");
  });
});

test.describe("search", () => {
  test("finds topics in Swedish with or without diacritics, and counts the results", async ({ page }) => {
    await open(page, { lang: "sv" });
    const search = page.locator("#search");
    await search.fill("sträng");
    await expect(page.locator("#search-count")).toHaveText(/\d+ träffar i \d+ ämnen?\./);
    await expect(page.locator(".result-group h3").first()).toHaveText("Strängar");
    const withDiacritics = await page.locator(".result").count();
    await search.fill("strang");
    await expect(page.locator(".result-group h3").first()).toHaveText("Strängar");
    expect(await page.locator(".result").count()).toBe(withDiacritics);
    await expect(page).toHaveURL(/q=strang/);
  });

  test("a result opens its topic in that language, and the search is cleared", async ({ page }) => {
    await open(page);
    await page.locator("#search").fill("python split");
    await expect(page.locator(".result").first()).toContainText("Python");
    await expect(page.locator(".result mark").first()).toHaveText("split");
    await page.locator(".result").first().click();
    await expect(heading(page)).toHaveText("Split, join, trim, case and replace");
    expect(await shownLangs(page)).toEqual(["python"]);
    await expect(page.locator("#search")).toHaveValue("");
  });

  test("'/' focuses the search, except while typing; Escape clears it", async ({ page }) => {
    await open(page);
    await page.locator("body").press("/");
    await expect(page.locator("#search")).toBeFocused();
    await page.keyboard.type("loop/x");
    await expect(page.locator("#search")).toHaveValue("loop/x"); // a / typed into the field stays text
    await page.keyboard.press("Escape");
    await expect(page.locator("#search")).toHaveValue("");
    await expect(heading(page)).toHaveText("Hello world and comments");
  });

  test("no matches gives a clear message", async ({ page }) => {
    await open(page);
    await page.locator("#search").fill("zzqqxx");
    await expect(page.locator("#search-count")).toHaveText("Nothing matches “zzqqxx”. Try another word, or fewer words.");
    await expect(page.locator(".result")).toHaveCount(0);
  });
});

test.describe("copy", () => {
  test("copies the exact code of a file and says so", async ({ page }) => {
    await page.addInitScript(() => {
      window.__copied = [];
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text) => window.__copied.push(text) }, configurable: true });
    });
    await open(page, { hash: "#topic=modules&langs=python" });
    const card = page.locator('.card[data-lang="python"]');
    await card.getByRole("button", { name: "Copy greet.py (Python)" }).click();
    await expect(page.locator("#status")).toHaveText("Copied greet.py to the clipboard.");
    await card.getByRole("button", { name: "Copy main.py (Python)" }).click();
    await expect(page.locator("#status")).toHaveText("Copied main.py to the clipboard.");
    const copied = await page.evaluate(() => window.__copied);
    const data = readFileSync(new URL("../data/organisation.txt", import.meta.url), "utf8");
    expect(data).toContain(copied[0]);
    expect(copied[1]).toContain("from greet import greet");
    expect(copied[1].startsWith("import math")).toBe(true);
  });

  test("when the clipboard is blocked, the code is selected and the visitor is told how to copy", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { throw new Error("denied"); } }, configurable: true });
    });
    await open(page, { hash: "#topic=hello&langs=go" });
    await page.getByRole("button", { name: "Copy main.go (Go)" }).click();
    await expect(page.locator("#status")).toContainText("Ctrl+C");
    const selected = await page.evaluate(() => window.getSelection().toString());
    expect(selected).toContain("package main");
  });
});

test.describe("favourites", () => {
  test("a star saves the snippet; it survives a reload and shows in the favourites view", async ({ page }) => {
    await open(page, { hash: "#topic=sets&langs=python,go" });
    const star = page.locator('.card[data-lang="go"] .fav');
    await expect(star).toHaveAttribute("aria-pressed", "false");
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    await expect(star).toBeFocused();
    await expect(page.locator("#view-favourites")).toHaveText("Favourites (1)");
    await expect(page.locator("#status")).toHaveText("Sets in Go added to favourites.");
    expect(await page.evaluate((key) => localStorage.getItem(key), `${NS}.favourites`)).toBe('{"v":1,"ids":["sets/go"]}');

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator('.card[data-lang="go"] .fav')).toHaveAttribute("aria-pressed", "true");
    await page.locator("#view-favourites").click();
    await expect(heading(page)).toHaveText("Favourites");
    await expect(page.locator(".card")).toHaveCount(1);
    await expect(page.locator(".card h3")).toHaveText("Sets · Go");
    await page.locator(".card .fav").click();
    await expect(page.locator(".empty")).toBeVisible();
    await expect(page.locator("#view-favourites")).toHaveText("Favourites (0)");
  });

  test("corrupt saved favourites are set aside, not lost, and the page still works", async ({ page }) => {
    await open(page, { local: { [`${NS}.favourites`]: "{not json" } });
    await expect(page.locator("#notice-text")).toContainText("could not be read");
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("favourites.backup-")));
    expect(keys).toHaveLength(1);
    expect(await page.evaluate((k) => localStorage.getItem(k), keys[0])).toBe("{not json");
    await page.locator('.card[data-lang="python"] .fav').click();
    await expect(page.locator("#view-favourites")).toHaveText("Favourites (1)");
  });

  test("blocked storage: favourites still work for the visit, with a notice", async ({ page }) => {
    await page.addInitScript(() => {
      const deny = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Object.defineProperty(window, "localStorage", { get: deny, configurable: true });
    });
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice-text")).toContainText("blocks local storage");
    await page.locator('.card[data-lang="python"] .fav').click();
    await expect(page.locator('.card[data-lang="python"] .fav')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#view-favourites")).toHaveText("Favourites (1)");
  });
});

test.describe("UI language", () => {
  test("switching to Swedish translates the page, keeps code in English and is remembered", async ({ page }) => {
    await open(page, { hash: "#topic=loops&langs=python" });
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(heading(page)).toHaveText("Loopar");
    await expect(page.locator("h1")).toHaveText("Kodsnuttar");
    await expect(page.locator('.card[data-lang="python"] .tok-comment').first()).toContainText("the end is not included");
    await expect(page.locator('.card[data-lang="python"] .note')).toContainText("Det finns ingen for i C-stil");
    await expect(page.locator('[data-ui-lang="sv"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate((key) => localStorage.getItem(key), `${NS}.lang`)).toBe("sv");
    await page.reload();
    await expect(heading(page)).toHaveText("Loopar");
  });

  test("without a saved choice the browser language decides", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE" });
    const page = await context.newPage();
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("h1")).toHaveText("Kodsnuttar");
    await context.close();
  });
});

test.describe("safety", () => {
  test("HTML typed into the search or put in the link stays text", async ({ page }) => {
    const evil = '<img src=x onerror="document.title=\'pwned\'">';
    await open(page);
    await page.locator("#search").fill(evil);
    await expect(page.locator("#search-count")).toContainText("<img src=x");
    await expect(page.locator("#content img")).toHaveCount(0);
    await page.goto(`${PAGE}#q=${encodeURIComponent(evil)}`);
    await expect(page.locator("#search-count")).toContainText("onerror");
    await expect(page.locator("img")).toHaveCount(0);
    expect(await page.title()).not.toBe("pwned");
  });

  test("snippet code that looks like HTML is shown as code", async ({ page }) => {
    await open(page, { hash: "#topic=hello&langs=php" });
    const code = page.locator('.card[data-lang="php"] pre code').first();
    await expect(code).toContainText("<?php");
    expect(await code.locator("*").evaluateAll((nodes) => nodes.every((n) => n.tagName === "SPAN"))).toBe(true);
  });
});

test.describe("export, wrapping and print", () => {
  test("exports the current topic in the shown languages as Markdown", async ({ page }) => {
    await open(page, { hash: "#topic=recursion&langs=python,sql" });
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export as Markdown" }).click()]);
    expect(download.suggestedFilename()).toBe("code-snippets-recursion.md");
    const text = readFileSync(await download.path(), "utf8");
    expect(text.startsWith("# Recursion\n")).toBe(true);
    expect(text).toContain("## Python");
    expect(text).toContain("## SQL");
    expect(text).toContain("@cache  # remembers results");
    await expect(page.locator("#status")).toHaveText("Downloaded code-snippets-recursion.md.");
  });

  test("the wrap toggle makes long lines wrap and is remembered", async ({ page }) => {
    await open(page, { hash: "#topic=strings&langs=python" });
    const code = page.locator('.card[data-lang="python"] pre code').first();
    expect(await code.evaluate((n) => getComputedStyle(n).whiteSpace)).toBe("pre");
    await page.locator("#wrap-toggle").click();
    await expect(page.locator("#wrap-toggle")).toHaveAttribute("aria-pressed", "true");
    expect(await code.evaluate((n) => getComputedStyle(n).whiteSpace)).toBe("pre-wrap");
    await page.reload();
    await expect(page.locator("#wrap-toggle")).toHaveAttribute("aria-pressed", "true");
  });

  test("print shows the snippets without the controls", async ({ page }) => {
    await open(page, { hash: "#topic=sets&langs=python,go" });
    await page.emulateMedia({ media: "print" });
    for (const selector of [".toolbar", ".topic-nav", ".compare", ".site-header", ".fav", ".copy"]) {
      await expect(page.locator(selector).first(), selector).toBeHidden();
    }
    await expect(page.locator(".card")).toHaveCount(2);
    await expect(page.locator(".card").first()).toBeVisible();
    expect(await page.locator(".card pre code").first().evaluate((n) => getComputedStyle(n).whiteSpace)).toBe("pre-wrap");
    await page.emulateMedia({ media: "screen" });
    await expect(page.locator(".toolbar")).toBeVisible();
  });
});

test.describe("failures", () => {
  test("when a data file cannot be loaded the page says so instead of breaking", async ({ page, problems }) => {
    await page.route("**/data/start.txt*", (route) => route.fulfill({ status: 503, body: "down" }));
    await page.goto(PAGE);
    await expect(page.locator("#content [role=alert]")).toHaveText("The snippets could not be loaded. Check the connection and reload the page.");
    // The browser itself logs the failed request; nothing else may go wrong.
    expect(problems.every((p) => /Failed to load resource/.test(p))).toBe(true);
    problems.length = 0;
  });

  test("a damaged verification record marks nothing as verified (fail closed)", async ({ page }) => {
    await page.route("**/data/verified.json*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"date":"2026-01-01","toolchains":{"python":"x"},"snippets":{"hello/python":"forged"}}' }));
    await open(page);
    await expect(page.locator(".check.no")).toHaveCount(2);
    await expect(page.locator(".check.ok")).toHaveCount(0);
  });
});
