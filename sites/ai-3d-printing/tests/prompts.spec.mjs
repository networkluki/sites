// The user's advanced prompt library: verbatim coverage of data/ai-prompts-advanced.md,
// the pure prompt logic and the library's behaviour in the page.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { PROMPT_GROUPS } from "../prompts-data.js";
import {
  COMBINE_GROUP,
  HIGHLIGHT_GROUP,
  MATERIALS,
  PAGE_SIZE,
  article,
  buildCatalogue,
  buildPrompt,
  canFill,
  comboPrompt,
  contextPrefix,
  filterPrompts,
  fillPrompt,
  orderedGroups,
  parseFavourites,
  parseVolume,
  toggleFavourite,
} from "../prompts.js";

const URL = "/sites/ai-3d-printing/";
const KEY_FAV = "sites.ai-3d-printing.favourites";
const KEY_LANG = "sites.ai-3d-printing.lang";
const SOURCE = readFileSync(new globalThis.URL("../data/ai-prompts-advanced.md", import.meta.url), "utf8");
const catalogue = buildCatalogue();

// --- verbatim coverage ----------------------------------------------------------------------

const TITLE = "# Second batch supplied by the user (keep wording exactly; numbering is the user's)";
const SENTENCES_NOTE = "These are complete sentences without a trailing blank; keep them as-is (no placeholder needed).";
const TABLE_HEADER = "| Fields | Resulting system |";
const TABLE_RULE = "|---|---|";

/**
 * Rebuild the markdown, line by line, from the data module. Comparing it with the file catches
 * any missing, changed or extra line – including blank lines and the user's notes.
 */
function rebuildMarkdown(groups) {
  const lines = [TITLE, ""];
  groups.forEach((g, i) => {
    lines.push(`## ${g.number}. ${g.name}`);
    if (g.intro) lines.push(`Intro (Swedish, from the user): "${g.intro}"`);
    if (g.english) lines.push(g.englishNote ? `(English: "${g.english}". ${g.englishNote})` : `(English: "${g.english}")`);
    if (g.sentences) lines.push(SENTENCES_NOTE);
    for (const item of g.items ?? []) lines.push(`* ${item}`);
    if (g.rows?.length) {
      lines.push(TABLE_HEADER, TABLE_RULE);
      for (const [fields, system] of g.rows) lines.push(`| ${fields} | ${system} |`);
    }
    if (i < groups.length - 1) lines.push("");
  });
  return `${lines.join("\n")}\n`;
}

/** An independent parser of the file: every line must be recognised. */
function parseSource(text) {
  const groups = [];
  const unrecognised = [];
  let group = null;
  for (const line of text.split("\n")) {
    if (line === "" || line === TITLE || line === TABLE_HEADER || line === TABLE_RULE || line === SENTENCES_NOTE) continue;
    const heading = line.match(/^## (\d+)\. (.+)$/);
    if (heading) {
      group = { number: Number(heading[1]), name: heading[2], items: [], rows: [] };
      groups.push(group);
    } else if (line.startsWith("* ") && group) group.items.push(line.slice(2));
    else if (/^\| .+ \| .+ \|$/.test(line) && group) group.rows.push(line.slice(2, -2).split(" | "));
    else if (/^Intro \(Swedish, from the user\): ".+"$/.test(line) && group) group.intro = line.match(/"(.+)"/)[1];
    else if (/^\(English: "[^"]+"/.test(line) && group) group.english = line.match(/"([^"]+)"/)[1];
    else unrecognised.push(line);
  }
  return { groups, unrecognised };
}

test.describe("prompt library matches data/ai-prompts-advanced.md word for word", () => {
  test("the data rebuilds the file exactly, line for line", () => {
    const rebuilt = rebuildMarkdown(PROMPT_GROUPS).split("\n");
    const source = SOURCE.split("\n");
    // Compare line by line first so a failure names the line.
    for (let i = 0; i < Math.max(rebuilt.length, source.length); i += 1) expect(rebuilt[i], `line ${i + 1}`).toBe(source[i]);
    expect(rebuildMarkdown(PROMPT_GROUPS)).toBe(SOURCE);
  });

  test("every line of the file is recognised by an independent parser", () => {
    const { groups, unrecognised } = parseSource(SOURCE);
    expect(unrecognised).toEqual([]);
    expect(groups.map((g) => [g.number, g.name])).toEqual(PROMPT_GROUPS.map((g) => [g.number, g.name]));
    groups.forEach((g, i) => {
      expect(PROMPT_GROUPS[i].items ?? [], g.name).toEqual(g.items);
      expect(PROMPT_GROUPS[i].rows ?? [], g.name).toEqual(g.rows);
    });
  });

  test("16 numbered sections with 226 prompts, plus 12 field combinations in section 17", () => {
    expect(PROMPT_GROUPS.map((g) => g.number)).toEqual(Array.from({ length: 17 }, (_, i) => i + 1));
    expect(PROMPT_GROUPS.reduce((n, g) => n + (g.items?.length ?? 0), 0)).toBe(226);
    expect(PROMPT_GROUPS.find((g) => g.number === COMBINE_GROUP).rows).toHaveLength(12);
    expect(PROMPT_GROUPS[3].name).toBe("3D Printing & Digital Manufacturing");
    expect(PROMPT_GROUPS[15].name).toBe("Meta-Engineering: skapa system som själva skapar");
    expect(PROMPT_GROUPS[15].intro).toBe("Här blir AI inte bara ett verktyg för att skapa en produkt, utan ett verktyg för att skapa nya produktionsverktyg.");
    expect(PROMPT_GROUPS[16].name).toBe("Kombinera flera tekniska områden");
  });
});

// --- pure logic -----------------------------------------------------------------------------

test.describe("prompt logic", () => {
  test("catalogue ids are unique and the 3D-printing group comes first", () => {
    expect(catalogue).toHaveLength(226 + 12);
    expect(new Set(catalogue.map((i) => i.id)).size).toBe(catalogue.length);
    expect(orderedGroups()[0].number).toBe(HIGHLIGHT_GROUP);
    expect(orderedGroups().slice(1).map((g) => g.number)).toEqual([1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
    expect(catalogue.filter((i) => i.kind === "sentence")).toHaveLength(17);
    expect(catalogue.filter((i) => i.kind === "open").every((i) => canFill(i.text))).toBe(true);
  });

  test("combination prompts keep the user's field and system wording", () => {
    expect(comboPrompt("AI + 3D Printing + Robotics", "Automated physical invention laboratory")).toBe("Combine AI + 3D Printing + Robotics into an automated physical invention laboratory for...");
    expect(comboPrompt("AI + CAD + Manufacturing", "Natural language manufacturing platform")).toBe("Combine AI + CAD + Manufacturing into a natural language manufacturing platform for...");
    expect(article("intelligent")).toBe("an");
    expect(article("verified")).toBe("a");
  });

  test("search, category and favourites filters", () => {
    const topo = filterPrompts(catalogue, { query: "topology" });
    expect(topo.map((i) => i.text)).toEqual(["Create a topology-optimized engineering component for...", "Build a real-time internet topology visualization engine for..."]);
    expect(filterPrompts(catalogue, { query: "  DESIGN   circuit " }).map((i) => i.id)).toEqual(["p4-10", "p16-4"]);
    expect(filterPrompts(catalogue, { group: 16 })).toHaveLength(17);
    expect(filterPrompts(catalogue, { group: "4" })).toHaveLength(14);
    expect(filterPrompts(catalogue, { query: "robotics" })[0].group).toBe(3); // matches the category name too
    expect(filterPrompts(catalogue, { query: "manufacturing" })[0].group).toBe(4); // group 4 sorts first
    expect(filterPrompts(catalogue, { favouritesOnly: true, favourites: ["p1-1", "c3"] }).map((i) => i.id)).toEqual(["p1-1", "c3"]);
    expect(filterPrompts(catalogue, { query: "<img src=x>" })).toEqual([]);
  });

  test("fill-in replaces the trailing ... and leaves complete sentences alone", () => {
    expect(fillPrompt("Create a parametric engineering model for...", "a bike light mount")).toBe("Create a parametric engineering model for a bike light mount");
    expect(fillPrompt("Create a parametric engineering model for...", "   ")).toBe("Create a parametric engineering model for...");
    expect(fillPrompt("Create a system that discovers new algorithms.", "x")).toBe("Create a system that discovers new algorithms.");
    expect(fillPrompt("Design x for...", "a\u0000b\n c")).toBe("Design x for ab c");
    expect(fillPrompt("Design x for...", "y".repeat(500)).length).toBe("Design x for ".length + 300);
  });

  test("3D-printing context and build volume validation", () => {
    expect(parseVolume({ x: "220", y: "220", z: "250" })).toEqual({ ok: true, volume: { x: 220, y: 220, z: 250 } });
    expect(parseVolume({ x: "", y: "", z: "" })).toEqual({ ok: true, volume: null });
    expect(parseVolume({ x: "5", y: "220", z: "250" }).ok).toBe(false);
    expect(parseVolume({ x: "22.5", y: "220", z: "250" }).ok).toBe(false);
    expect(parseVolume({ x: "220", y: "", z: "250" }).ok).toBe(false);
    expect(parseVolume({ x: "1e3", y: "220", z: "250" }).ok).toBe(false);
    expect(contextPrefix({})).toBe("");
    expect(contextPrefix({ printer: "fdm", material: "petg", volume: { x: 220, y: 220, z: 250 }, constraints: "no supports" })).toBe(
      "Context: I use an FDM/FFF (filament) 3D printer with PETG. The build volume is 220 × 220 × 250 mm. Constraints: no supports.",
    );
    expect(contextPrefix({ printer: "resin", material: "petg" })).toBe("Context: I use a resin (SLA/MSLA) 3D printer.");
    expect(contextPrefix({ printer: "laser-cutter", material: "pla" })).toBe("");
    expect(contextPrefix({ material: "__proto__", printer: "fdm" })).toBe("Context: I use an FDM/FFF (filament) 3D printer.");
    expect(buildPrompt("Develop a generative design algorithm for...", "drone arms", { printer: "metal", material: "titanium" })).toBe(
      "Context: I use a metal laser powder bed fusion (L-PBF) 3D printer with titanium alloy powder.\n\nDevelop a generative design algorithm for drone arms",
    );
    for (const list of Object.values(MATERIALS)) for (const m of Object.values(list)) expect(m.en && m.sv).toBeTruthy();
  });

  test("stored favourites: ok, empty, partial and corrupt", () => {
    const ids = catalogue.map((i) => i.id);
    expect(parseFavourites(null, ids)).toEqual({ ids: [], status: "empty" });
    expect(parseFavourites('["p4-1","c2"]', ids)).toEqual({ ids: ["p4-1", "c2"], status: "ok" });
    expect(parseFavourites('["p4-1","nope",3,"p4-1"]', ids)).toEqual({ ids: ["p4-1"], status: "partial" });
    expect(parseFavourites("{not json", ids)).toEqual({ ids: [], status: "corrupt" });
    expect(parseFavourites('{"a":1}', ids)).toEqual({ ids: [], status: "corrupt" });
    expect(toggleFavourite(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleFavourite(["a", "b"], "a")).toEqual(["b"]);
  });
});

// --- page -----------------------------------------------------------------------------------

function watchConsole(page) {
  const problems = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(e.message));
  return problems;
}

async function openPrompts(page) {
  await page.goto(URL);
  await expect(page.locator("#prompt-summary")).toContainText("226");
  await page.locator("#prompts").scrollIntoViewIfNeeded();
}

test.describe("prompt library in the page", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("groups: 3D printing first, open and highlighted; others render when opened", async ({ page }) => {
    const problems = watchConsole(page);
    await openPrompts(page);
    const groups = page.locator("#prompt-list > details");
    await expect(groups).toHaveCount(16);
    await expect(groups.first()).toHaveAttribute("data-group", "4");
    await expect(groups.first()).toHaveAttribute("open", "");
    await expect(groups.first()).toHaveClass(/highlight/);
    await expect(groups.first().locator(".prompt-item")).toHaveCount(14);
    // Collapsed groups have no items until opened (cheap rendering).
    const meta = page.locator('#prompt-list > details[data-group="16"]');
    await expect(meta.locator(".prompt-item")).toHaveCount(0);
    await meta.locator("summary").click();
    await expect(meta.locator(".prompt-item")).toHaveCount(17);
    await expect(meta.locator('.group-intro p[lang="sv"]')).toHaveText(PROMPT_GROUPS[15].intro);
    await expect(meta.locator("summary")).toContainText("16. Meta-Engineering: skapa system som själva skapar");
    expect(problems).toEqual([]);
  });

  test("search, category filter and chunked results with Show more", async ({ page }) => {
    await openPrompts(page);
    await page.locator("#prompt-search").fill("topology-optimized");
    await expect(page.locator("#prompt-list .prompt-item")).toHaveCount(1);
    await expect(page.locator("#prompt-list .prompt-text")).toHaveText("Create a topology-optimized engineering component for...");
    await expect(page.locator("#prompt-count")).toHaveText("Showing 1 of 1 prompts");
    await page.locator("#prompt-search").fill("for");
    const total = filterPrompts(catalogue, { query: "for" }).length;
    expect(total).toBeGreaterThan(PAGE_SIZE * 2);
    await expect(page.locator("#prompt-list .prompt-item")).toHaveCount(PAGE_SIZE);
    await page.locator("#prompt-more").click();
    await expect(page.locator("#prompt-list .prompt-item")).toHaveCount(PAGE_SIZE * 2);
    // Focus moves to the first newly shown item.
    await expect(page.locator("#prompt-list .prompt-item [data-use]").nth(PAGE_SIZE)).toBeFocused();
    await page.locator("#prompt-search").fill("");
    await page.locator("#prompt-category").selectOption("16");
    await expect(page.locator("#prompt-list .prompt-item")).toHaveCount(17);
    await page.locator("#prompt-search").fill("zzzz");
    await expect(page.locator("#prompt-list")).toContainText("No prompts match.");
  });

  test("use, fill in, add 3D-printing context and copy (mocked clipboard)", async ({ page }) => {
    await page.addInitScript(() => {
      window.__copied = [];
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => window.__copied.push(t) } });
    });
    await openPrompts(page);
    await page.getByRole("button", { name: "Use the prompt: Develop a generative design algorithm for..." }).click();
    await expect(page.locator("#bench-prompt")).toHaveText("Develop a generative design algorithm for...");
    await expect(page.locator("#bench-fill")).toBeFocused();
    await page.keyboard.type("lightweight drone arms");
    await expect(page.locator("#bench-result")).toHaveValue("Develop a generative design algorithm for lightweight drone arms");
    await page.locator("#bench-context summary").click();
    await page.locator("#bench-printer").selectOption("fdm");
    await page.locator("#bench-material").selectOption("petg");
    await page.locator("#bench-x").fill("220");
    await page.locator("#bench-y").fill("220");
    await page.locator("#bench-z").fill("250");
    await page.locator("#bench-constraints").fill("must print without supports");
    const expected =
      "Context: I use an FDM/FFF (filament) 3D printer with PETG. The build volume is 220 × 220 × 250 mm. Constraints: must print without supports.\n\nDevelop a generative design algorithm for lightweight drone arms";
    await expect(page.locator("#bench-result")).toHaveValue(expected);
    await page.locator("#bench-copy").click();
    await expect(page.locator("#bench-status")).toHaveText("Copied!");
    expect(await page.evaluate(() => window.__copied)).toEqual([expected]);
  });

  test("invalid build volume is rejected and left out of the prompt", async ({ page }) => {
    await openPrompts(page);
    await page.getByRole("button", { name: "Use the prompt: Create a parametric engineering model for..." }).click();
    await page.locator("#bench-context summary").click();
    await page.locator("#bench-x").fill("22.5");
    await page.locator("#bench-y").fill("abc");
    await page.locator("#bench-z").fill("99999");
    await expect(page.locator("#bench-volume-error")).toBeVisible();
    await expect(page.locator("#bench-x")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#bench-result")).toHaveValue("Create a parametric engineering model for...");
    await page.locator("#bench-x").fill("200");
    await page.locator("#bench-y").fill("200");
    await page.locator("#bench-z").fill("200");
    await expect(page.locator("#bench-volume-error")).toBeHidden();
    await expect(page.locator("#bench-result")).toHaveValue(/build volume is 200 × 200 × 200 mm/);
  });

  test("copy falls back to selecting the text when the Clipboard API is missing", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
    const problems = watchConsole(page);
    await openPrompts(page);
    await page.locator("#prompt-search").fill("designs electronic circuits");
    await page.getByRole("button", { name: "Use the prompt: Create a system that designs electronic circuits." }).click();
    await expect(page.locator("#bench-fill-done")).toBeVisible();
    await expect(page.locator("#bench-fill-field")).toBeHidden();
    await page.locator("#bench-copy").click();
    await expect(page.locator("#bench-status")).toContainText("Copying is not available here");
    await expect(page.locator("#bench-result")).toBeFocused();
    const selected = await page.locator("#bench-result").evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd));
    expect(selected).toBe("Create a system that designs electronic circuits.");
    expect(problems).toEqual([]);
  });

  test("favourites persist, can be filtered and are keyboard operable", async ({ page }) => {
    await openPrompts(page);
    const star = page.getByRole("button", { name: "Add favourite: Design a custom electronic circuit enclosure for..." });
    await star.focus();
    await page.keyboard.press("Enter");
    const on = page.getByRole("button", { name: "Remove favourite: Design a custom electronic circuit enclosure for..." });
    await expect(on).toHaveAttribute("aria-pressed", "true");
    await expect(on).toBeFocused();
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY_FAV))).toEqual(["p4-10"]);
    await page.reload();
    await page.locator("#prompt-favonly").check();
    await expect(page.locator("#prompt-list .prompt-item")).toHaveCount(1);
    await expect(page.locator("#prompt-list .prompt-text")).toHaveText("Design a custom electronic circuit enclosure for...");
    await page.getByRole("button", { name: "Remove favourite: Design a custom electronic circuit enclosure for..." }).click();
    await expect(page.locator("#prompt-list .prompt-item")).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY_FAV)).toBe("[]");
  });

  test("corrupt stored favourites are backed up and the page keeps working", async ({ page }) => {
    await page.addInitScript((key) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, '{"broken": <img src=x onerror="window.pwned=1">');
        sessionStorage.setItem("seeded", "1");
      }
    }, KEY_FAV);
    const problems = watchConsole(page);
    await openPrompts(page);
    await expect(page.locator("#prompt-storage-note")).toContainText("could not be read");
    const store = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    expect(store["sites.ai-3d-printing.favourites"]).toBe("[]");
    const backups = Object.keys(store).filter((k) => k.startsWith("sites.ai-3d-printing.favourites.corrupt-"));
    expect(backups).toHaveLength(1);
    expect(store[backups[0]]).toContain("broken");
    expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    await expect(page.locator("#prompts img")).toHaveCount(0);
    await page.getByRole("button", { name: "Add favourite: Create a parametric engineering model for..." }).click();
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY_FAV))).toEqual(["p4-2"]);
    expect(problems).toEqual([]);
  });

  test("partly invalid favourites keep the valid ones", async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, '["p4-3","does-not-exist",42]'), KEY_FAV);
    await openPrompts(page);
    await expect(page.locator("#prompt-storage-note")).toContainText("no longer exist");
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY_FAV))).toEqual(["p4-3"]);
    await expect(page.getByRole("button", { name: "Remove favourite: Generate a modular machine assembly that..." })).toHaveAttribute("aria-pressed", "true");
  });

  test("user text is rendered as text, never as HTML", async ({ page }) => {
    await openPrompts(page);
    await page.locator("#prompt-search").fill('<img src=x onerror="window.pwned=1">');
    await expect(page.locator("#prompt-list")).toContainText("No prompts match.");
    await page.locator("#prompt-search").fill("");
    await page.getByRole("button", { name: "Use the prompt: Create a parametric engineering model for..." }).click();
    await page.locator("#bench-fill").fill('<b>bold</b><img src=x onerror="window.pwned=1">');
    await expect(page.locator("#bench-result")).toHaveValue('Create a parametric engineering model for <b>bold</b><img src=x onerror="window.pwned=1">');
    await expect(page.locator("#prompts img, #prompts b")).toHaveCount(0);
    expect(await page.evaluate(() => window.pwned)).toBeUndefined();
  });

  test("the Combine view lists section 17 and opens the combinations explorer", async ({ page }) => {
    await openPrompts(page);
    const cards = page.locator("#prompt-combos > li");
    await expect(cards).toHaveCount(12);
    await expect(page.locator("#combine-heading")).toContainText("17. Kombinera flera tekniska områden");
    await expect(cards.first().locator(".combine-fields")).toHaveText("AI + 3D Printing + Robotics");
    await expect(cards.first().locator(".combine-system")).toHaveText("Automated physical invention laboratory");
    await cards.first().getByRole("button", { name: "Show in the combinations explorer" }).click();
    await expect(page.locator("#combo-result")).toHaveAttribute("data-key", "ai+print+robot");
    await expect(page.locator("#combo-result h3")).toHaveText("An automated invention lab");
    // And back again: the explorer links to the library card.
    await page.locator("#combo-result").getByRole("button", { name: "Show in the prompt library" }).click();
    await expect(cards.first().locator("[data-use]")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#bench-prompt")).toHaveText("Combine AI + 3D Printing + Robotics into an automated physical invention laboratory for...");
  });

  test("Swedish UI keeps the prompts and Swedish headings verbatim", async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, "sv"), KEY_LANG);
    await openPrompts(page);
    await expect(page.locator("#prompts-title")).toContainText("Avancerade AI-promptar");
    await expect(page.locator('#prompt-list > details[data-group="4"] summary')).toContainText("4. 3D Printing & Digital Manufacturing");
    await expect(page.locator('#prompt-list > details[data-group="4"] .prompt-text').first()).toHaveText("Design a fully functional 3D-printable mechanical system that...");
    await expect(page.locator("#combine-heading")).toHaveText("17. Kombinera flera tekniska områden");
    await expect(page.getByRole("button", { name: "Använd prompten: Create a parametric engineering model for..." })).toBeVisible();
  });
});
