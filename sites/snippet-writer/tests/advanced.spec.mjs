// End-to-end tests for the large library and the advanced features: theme switch,
// command palette, favourites and recent, "Surprise me", prompt builder, master prompt,
// collapsible categories, search with chunked results and the category index.
import { expect, test } from "@playwright/test";
import { STAGE_HINTS } from "../builder.js";
import { GROUPS, MASTER_PROMPT_LINES } from "../library-data.js";

const URL = "/sites/snippet-writer/";
const THEME_KEY = "sites.snippet-writer.theme";
const LIB_KEY = "sites.snippet-writer.library";

const insertButton = (page, title) => page.getByRole("button", { name: `Insert “${title}”`, exact: true });
const blocks = (page) => page.locator("#blocks > li.block");
const preview = (page) => page.locator("#preview-doc");
const bodyBg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT_BG = "rgb(244, 245, 248)";
const DARK_BG = "rgb(15, 17, 21)";

// Playwright scrolls a target into view before a pointer action and picks the point at
// once. With html { scroll-behavior: smooth } that scroll is animated, so under load the
// click or drop can land on whatever is passing by. Turn the CSS property off here; the
// page's own scrollIntoView calls are unchanged, and layout.spec.mjs checks the property.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("scroll-behavior", "auto"));
  });
});

test.describe("theme", () => {
  test("Light / Dark / System switch applies at once and persists", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(URL);
    await expect(page.getByRole("radio", { name: "System" })).toBeChecked();
    expect(await bodyBg(page)).toBe(LIGHT_BG);

    await page.getByRole("radio", { name: "Dark" }).check();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await bodyBg(page)).toBe(DARK_BG);
    expect(await page.evaluate((k) => localStorage.getItem(k), THEME_KEY)).toBe("dark");
    await page.reload();
    await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(await bodyBg(page)).toBe(DARK_BG);

    // An explicit Light choice wins over a dark operating system.
    await page.emulateMedia({ colorScheme: "dark" });
    await page.getByRole("radio", { name: "Light" }).check();
    expect(await bodyBg(page)).toBe(LIGHT_BG);
    // System follows the operating system.
    await page.getByRole("radio", { name: "System" }).check();
    expect(await bodyBg(page)).toBe(DARK_BG);
    await page.emulateMedia({ colorScheme: "light" });
    expect(await bodyBg(page)).toBe(LIGHT_BG);
  });

  test("an invalid stored theme falls back to System", async ({ page }) => {
    await page.addInitScript((k) => localStorage.setItem(k, "<b>purple</b>"), THEME_KEY);
    await page.goto(URL);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
    await expect(page.getByRole("radio", { name: "System" })).toBeChecked();
  });

  test("the saved theme is applied before first paint, before the app script runs", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.addInitScript((k) => {
      localStorage.setItem(k, "dark");
      // Record when data-theme changes: it must already be "dark" before <body> exists.
      window.__themeLog = [];
      new MutationObserver(() => {
        window.__themeLog.push({ theme: document.documentElement.dataset.theme, bodyExists: Boolean(document.body) });
      }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-theme"] });
    }, THEME_KEY);
    // Hold back the main module so we can look at the page before it runs.
    let release;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    await page.route("**/sites/snippet-writer/app.js", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(URL, { waitUntil: "commit" });
    await page.waitForFunction(() => document.body && document.styleSheets.length > 0 && getComputedStyle(document.body).backgroundColor !== "rgba(0, 0, 0, 0)");
    expect(await page.evaluate(() => document.documentElement.classList.contains("ready"))).toBe(false);
    expect(await bodyBg(page)).toBe(DARK_BG);
    const log = await page.evaluate(() => window.__themeLog);
    expect(log.at(-1)).toEqual({ theme: "dark", bodyExists: false });
    // The init script must stay a classic, blocking script in <head>.
    const script = await page.evaluate(() => {
      const s = document.querySelector('head script[src="theme-init.js"]');
      return s && { async: s.async, defer: s.defer, type: s.type, beforeCss: s.compareDocumentPosition(document.querySelector('link[rel="stylesheet"]')) === Node.DOCUMENT_POSITION_FOLLOWING };
    });
    expect(script).toEqual({ async: false, defer: false, type: "", beforeCss: true });
    release();
    await expect(page.locator("html")).toHaveClass(/ready/);
  });
});

// Every visible text must meet WCAG 2.x AA: 4.5:1, or 3:1 for large text
// (at least 24 px, or at least 18.66 px and bold).
async function contrastFailures(page, root = "body") {
  return page.evaluate((rootSelector) => {
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r, g, b, a };
    };
    const over = (top, bottom) => ({
      r: top.r * top.a + bottom.r * (1 - top.a),
      g: top.g * top.a + bottom.g * (1 - top.a),
      b: top.b * top.a + bottom.b * (1 - top.a),
      a: 1,
    });
    const lum = ({ r, g, b }) => {
      const f = (v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (x, y) => {
      const [hi, lo] = [lum(x), lum(y)].sort((p, q) => q - p);
      return (hi + 0.05) / (lo + 0.05);
    };
    function background(el) {
      const layers = [];
      for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
        const c = parse(getComputedStyle(node).backgroundColor);
        if (c && c.a > 0) {
          layers.push(c);
          if (c.a >= 1) break;
        }
        if (node.tagName === "DIALOG") break;
      }
      let result = { r: 255, g: 255, b: 255, a: 1 };
      if (!layers.length || layers.at(-1).a < 1) result = parse(getComputedStyle(document.documentElement).backgroundColor) ?? result;
      for (const layer of layers.reverse()) result = over(layer, result);
      return result;
    }
    const failures = [];
    let checked = 0;
    const rootEl = document.querySelector(rootSelector);
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const el = text.parentElement;
      if (!text.textContent.trim() || seen.has(el)) continue;
      seen.add(el);
      if (el.closest("[disabled], [aria-disabled='true'], .visually-hidden, option, [hidden]")) continue;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (!rect.width || !rect.height || style.visibility === "hidden" || el.checkVisibility?.({ opacityProperty: true }) === false) continue;
      const fg = parse(style.color);
      const bg = background(el);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const r = ratio(over(fg, bg), bg);
      checked += 1;
      if (r < (large ? 3 : 4.5)) failures.push(`${el.tagName.toLowerCase()}.${el.className} “${text.textContent.trim().slice(0, 30)}” ${r.toFixed(2)}`);
    }
    // Placeholders count as text too.
    for (const input of rootEl.querySelectorAll("input[placeholder], textarea[placeholder]")) {
      if (!input.getBoundingClientRect().width) continue;
      const fg = parse(getComputedStyle(input, "::placeholder").color);
      const bg = background(input);
      const r = ratio(over(fg, bg), bg);
      checked += 1;
      if (r < 4.5) failures.push(`placeholder of #${input.id || input.className} ${r.toFixed(2)}`);
    }
    return { failures, checked };
  }, root);
}

for (const theme of ["light", "dark"]) {
  test(`text meets WCAG AA contrast in the ${theme} theme`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [THEME_KEY, theme]);
    await page.goto(URL);
    await insertButton(page, "Make a flier for").click();
    await page.getByRole("button", { name: "Add heading" }).click();
    await page.keyboard.type("Heading");
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await page.keyboard.type("Some text");
    await page.getByRole("button", { name: "Favourite “Animate”" }).click();
    await page.locator("#cat-universal-creation-prompts .group-toggle").click();
    await page.locator("#cat-universal-master-prompt .group-toggle").click();
    await page.locator("#outline summary").click();
    await page.locator("#jump summary").click();
    await page.getByText("Create your own snippet").click();
    await page.getByRole("button", { name: "Delete block 1" }).click(); // shows the toast
    await page.locator("#b-steps label").first().click();
    const { failures, checked } = await contrastFailures(page);
    expect(checked).toBeGreaterThan(300);
    expect(failures).toEqual([]);

    // The command palette, with highlighted matches.
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox", { name: "Search all snippets" }).fill("design system");
    const palette = await contrastFailures(page, "#palette");
    expect(palette.checked).toBeGreaterThan(20);
    expect(palette.failures).toEqual([]);
  });
}

test.describe("command palette", () => {
  test("Ctrl+K opens it, fuzzy search, arrow keys and Enter insert", async ({ page }) => {
    await page.goto(URL);
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Insert a snippet" });
    await expect(dialog).toBeVisible();
    const input = page.getByRole("combobox", { name: "Search all snippets" });
    await expect(input).toBeFocused();
    await expect(page.locator("#palette-status")).toHaveText("406 snippets. Type to search.");

    await input.fill("quantm simltr"); // typos are fine: in-order letters match
    const options = page.locator("#palette-list").getByRole("option");
    await expect(options.first()).toContainText("Design a quantum computing simulator for...");
    await expect(options.first().locator("mark").first()).toBeVisible();
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await expect(input).toHaveAttribute("aria-activedescendant", "pal-opt-0");

    await input.fill("simulat");
    await expect(page.locator("#palette-status")).toHaveText(/\d+ matches\.|Showing the best 50/);
    await input.press("ArrowDown");
    await input.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-activedescendant", "pal-opt-2");
    await input.press("ArrowUp");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    const chosen = (await options.nth(1).locator(".opt-title").textContent()).trim();
    await input.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(blocks(page)).toHaveCount(1);
    const expected = chosen.endsWith("...") ? chosen.slice(0, -3) : chosen;
    await expect(preview(page)).toContainText(expected);
    await expect(page.locator("#recent-list button").first()).toHaveAccessibleName(`Insert “${chosen}” again`);
  });

  test("arrow keys pressed before the results refresh still count", async ({ page }) => {
    // Results are rebuilt on the next animation frame; a slow frame must not swallow keys.
    await page.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => setTimeout(() => raf(cb), 150);
      window.cancelAnimationFrame = (id) => clearTimeout(id);
    });
    await page.goto(URL);
    await page.keyboard.press("Control+k");
    const input = page.getByRole("combobox", { name: "Search all snippets" });
    await expect(input).toBeFocused();
    await input.pressSequentially("simulat");
    await input.press("ArrowDown");
    await input.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-activedescendant", "pal-opt-2");
    await page.waitForTimeout(300); // let any queued refresh run
    await expect(input).toHaveAttribute("aria-activedescendant", "pal-opt-2");
    await expect(page.locator("#palette-status")).toHaveText(/\d+ matches\.|Showing the best 50/);
  });

  test("Escape closes it and returns focus; the header button opens it; accents are ignored", async ({ page }) => {
    await page.goto(URL);
    const opener = page.getByRole("button", { name: /Search all snippets/ });
    await opener.click();
    const input = page.getByRole("combobox", { name: "Search all snippets" });
    await input.fill("forestalla");
    const first = page.locator("#palette-list").getByRole("option").first();
    await expect(first).toContainText("Imagine a system that...");
    await expect(first).toContainText("Föreställa (Imagine)");
    await input.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(opener).toBeFocused();
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox", { name: "Search all snippets" }).fill("zzqqxx");
    await expect(page.locator("#palette-status")).toHaveText("No snippets match.");
    await page.keyboard.press("Enter");
    await expect(blocks(page)).toHaveCount(0);
  });
});

test.describe("favourites, recently used and surprise", () => {
  test("favourites and recently used persist across reloads", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("button", { name: "Favourite “Animate”" }).click();
    const favourites = page.locator("#cat-favourites");
    await expect(favourites.locator(".card")).toHaveCount(1);
    await expect(favourites.getByRole("button", { name: "Favourite “Animate”" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#cat-favourites .count")).toHaveText(", 1 snippet");

    await insertButton(page, "Make a flier for").click();
    await insertButton(page, "Draw a diagram of").click();
    await insertButton(page, "Make a flier for").click();
    const recent = page.locator("#recent-list button");
    const recentNames = () => recent.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    await expect(recent).toHaveCount(2);
    expect(await recentNames()).toEqual(["Insert “Make a flier for” again", "Insert “Draw a diagram of” again"]);

    await page.reload();
    await expect(page.locator("#cat-favourites .card")).toHaveCount(1);
    await expect(recent).toHaveCount(2);
    expect(await recentNames()).toEqual(["Insert “Make a flier for” again", "Insert “Draw a diagram of” again"]);
    await recent.nth(1).click();
    await expect(blocks(page)).toHaveCount(4);
    await expect(recent.first()).toHaveAccessibleName("Insert “Draw a diagram of” again");

    await page.locator("#cat-favourites").getByRole("button", { name: "Favourite “Animate”" }).click();
    await expect(page.locator("#cat-favourites .card")).toHaveCount(0);
    await page.reload();
    await expect(page.locator("#cat-favourites .card")).toHaveCount(0);
    expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).favourites, LIB_KEY)).toEqual([]);
  });

  test("Surprise me inserts a snippet chosen with crypto.getRandomValues", async ({ page }) => {
    await page.addInitScript(() => {
      const original = crypto.getRandomValues.bind(crypto);
      window.__draws = 0;
      crypto.getRandomValues = (arr) => {
        if (arr instanceof Uint32Array && arr.length === 1) {
          window.__draws += 1;
          arr[0] = window.__nextRandom ?? 5;
          return arr;
        }
        return original(arr);
      };
    });
    await page.goto(URL);
    await page.getByRole("button", { name: "Surprise me" }).click();
    // Index 5 of the whole library is the sixth starter.
    await expect(preview(page)).toHaveText("Make UI mockups for [product]");
    expect(await page.evaluate(() => window.__draws)).toBe(1);

    // Limited to the chosen category: index 5 of the field combinations.
    await page.locator("#lib-category").selectOption("kombinera-flera-tekniska-omraden");
    await page.getByLabel("Only from the chosen category").check();
    await page.getByRole("button", { name: "Surprise me" }).click();
    await expect(preview(page).locator("p").nth(1)).toHaveText("Combine AI + Simulation + Engineering into a virtual engineering research laboratory for [purpose]");
    // 7 % 12 with a different draw.
    await page.evaluate(() => {
      window.__nextRandom = 7;
    });
    await page.getByRole("button", { name: "Surprise me" }).click();
    await expect(preview(page).locator("p").nth(2)).toHaveText("Combine AI + Sensors + Edge Computing into an autonomous environmental monitoring system for [purpose]");
  });
});

test.describe("prompt builder and master prompt", () => {
  test("assembles a structured prompt from a starter, stages and constraints", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(URL);
    const builder = page.locator("#builder");
    await expect(builder.getByLabel("1. Starter")).toHaveValue("0");
    await builder.getByLabel("Fill in: Imagine a system that…").fill("lets neighbours share garden tools");
    for (const stage of ["Prototype", "Idea", "Research"]) await builder.getByRole("checkbox", { name: stage }).check();
    await expect(builder.locator(".step.on")).toHaveCount(3);
    await builder.getByLabel("Audience").fill("community gardeners");
    await builder.getByLabel("Platform").fill("mobile web");
    await builder.getByLabel("Tone").selectOption("friendly");
    await builder.getByLabel("Length").selectOption("short");
    const expected = [
      "Imagine a system that lets neighbours share garden tools.",
      "",
      "Work through these stages in order (Idea → Research → Prototype):",
      `1. Idea: ${STAGE_HINTS.Idea}.`,
      `2. Research: ${STAGE_HINTS.Research}.`,
      `3. Prototype: ${STAGE_HINTS.Prototype}.`,
      "",
      "Constraints:",
      "- Audience: community gardeners",
      "- Platform: mobile web",
      "- Tone: friendly",
      "- Length: short",
    ].join("\n");
    await expect(page.locator("#b-output")).toHaveText(expected);

    await builder.getByRole("button", { name: "Copy prompt" }).click();
    await expect(builder.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);

    await builder.getByRole("button", { name: "Insert into document" }).click();
    await expect(page.getByRole("textbox", { name: "Paragraph text, block 1" })).toHaveValue(expected);
    await expect(page.getByRole("textbox", { name: "Paragraph text, block 1" })).toBeFocused();

    await builder.getByRole("button", { name: "Tick all" }).click();
    await expect(builder.locator(".step.on")).toHaveCount(8);
    await expect(page.locator("#b-function")).toHaveText("Function: Föreställa (Imagine)");
    await builder.getByLabel("1. Starter").selectOption({ label: "Design a system capable of..." });
    await expect(page.locator("#b-function")).toHaveText("Function: Designa (Design)");
    await expect(page.locator("#b-output")).toContainText("Design a system capable of [capability].");
    await expect(page.locator("#b-output")).toContainText("8. Optimization:");
    await expect(page.locator("#b-blanks")).toContainText("Fill in the blank");
  });

  test("master-prompt mode inserts the Universal Master Prompt with a large idea field", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("button", { name: "Insert master prompt" }).click();
    const idea = page.getByRole("textbox", { name: "idea, blank in block 1" });
    await expect(idea).toBeFocused();
    expect(await idea.evaluate((el) => el.tagName)).toBe("TEXTAREA");
    expect((await idea.boundingBox()).height).toBeGreaterThan(120);
    await expect(blocks(page).first().locator(".block-kind")).toHaveText("Master prompt");
    await idea.fill("A bird feeder\nthat counts visits");
    const expected = MASTER_PROMPT_LINES.join("\n").replace("[Describe your idea]", "A bird feeder\nthat counts visits");
    await expect(preview(page).locator("p")).toHaveText(expected);
    await page.locator('input[name="view"][value="markdown"]').check();
    await expect(page.locator("#preview-src")).toHaveText(`${expected}\n`);

    // The same prompt is in the library, with the user's Swedish notes and their translation.
    await page.locator("#cat-universal-master-prompt .group-toggle").click();
    const group = page.locator("#cat-universal-master-prompt");
    await expect(group.locator('[lang="sv"]').first()).toHaveText("En generell prompt som kombinerar nästan samtliga ovanstående förmågor:");
    await expect(group.locator(".translation").first()).toContainText("A general prompt that combines almost all of the capabilities above:");
    await expect(group).toContainText("Idea → Research → Design → Engineering → Prototype → Implementation → Verification → Optimization");
    await group.getByRole("button", { name: "Insert “Universal Master Prompt”" }).click();
    await expect(blocks(page)).toHaveCount(2);
  });
});

test.describe("library browsing", () => {
  test("categories are collapsed except favourites, your snippets and the first; bodies render on demand", async ({ page }) => {
    await page.goto(URL);
    const toggles = page.locator(".group-toggle");
    await expect(toggles).toHaveCount(33);
    const states = await toggles.evaluateAll((els) => els.map((e) => [e.dataset.group, e.getAttribute("aria-expanded")]));
    expect(states.filter(([, s]) => s === "true").map(([g]) => g)).toEqual(["favourites", "custom", "starters"]);
    // Collapsed categories have no cards in the DOM until opened.
    expect(await page.locator("#lib-groups .card").count()).toBe(13);
    const ai = page.locator("#cat-artificial-intelligence-and-autonomous-systems");
    await ai.locator(".group-toggle").click();
    await expect(ai.locator(".group-toggle")).toHaveAttribute("aria-expanded", "true");
    await expect(ai.locator(".card")).toHaveCount(12);
    await expect(ai.locator(".count")).toHaveText(", 12 snippets");
    await ai.locator(".group-toggle").click();
    await expect(ai.locator(".group-body")).toBeHidden();

    // Swedish names keep their wording, with an English translation.
    const combine = page.locator("#cat-kombinera-flera-tekniska-omraden .group-toggle");
    await expect(combine.locator('[lang="sv"]')).toHaveText("Kombinera flera tekniska områden");
    await expect(combine).toContainText("17. Kombinera flera tekniska områden (Combine several technical fields)");
  });

  test("jump to category opens the category and moves focus to it", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#jump summary").click();
    await expect(page.locator("#jump-list a")).toHaveCount(33);
    await page.locator("#jump-list").getByRole("link", { name: /^16\. Meta-Engineering/ }).click();
    const toggle = page.locator("#cat-meta-engineering-skapa-system-som-sjalva-skapar .group-toggle");
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toBeInViewport();
    const cards = page.locator("#cat-meta-engineering-skapa-system-som-sjalva-skapar .card");
    await expect(cards).toHaveCount(17);
    await cards.first().getByRole("button", { name: /^Insert/ }).click();
    await expect(preview(page)).toHaveText("Create a system that designs new software systems.");
  });

  test("search is debounced and renders long result lists in chunks", async ({ page }) => {
    await page.goto(URL);
    const search = page.getByLabel("Search snippets");
    await search.fill("for");
    const results = page.locator("#results-list .card");
    await expect(results).toHaveCount(40);
    await expect(page.locator("#lib-groups")).toBeHidden();
    const status = (await page.locator("#lib-status").textContent()) ?? "";
    const total = Number(status.match(/^(\d+) of 406 snippets match “for”\.$/)?.[1]);
    expect(total).toBeGreaterThan(200);
    await expect(page.locator("#results-more")).toHaveText(`Show 40 more (${total - 40} left)`);
    // Only the button loads more: scrolling to it must not grow the list under the pointer.
    await page.locator("#results-more").scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
    await expect(results).toHaveCount(40);
    await page.locator("#results-more").click();
    await expect(results).toHaveCount(80);
    await expect(page.locator("#results-more")).toHaveText(`Show 40 more (${total - 80} left)`);

    await search.fill("résumé");
    await expect(results).toHaveCount(1);
    await expect(results.first().locator(".group-badge")).toHaveText("Starter snippets");
    await search.fill("nothing-matches-this");
    await expect(page.locator("#lib-status")).toHaveText("No snippets match “nothing-matches-this”.");
    await search.fill("");
    await expect(page.locator("#lib-groups")).toBeVisible();

    await page.locator("#lib-category").selectOption("universal-creation-prompts");
    await expect(results).toHaveCount(20);
    await expect(results.first().locator('[lang="sv"]')).toHaveText("Föreställa");
    await search.fill("simulate");
    await expect(results).toHaveCount(1);
  });

  test("one snippet from every category can be inserted", async ({ page }) => {
    test.slow();
    await page.goto(URL);
    const groups = [{ id: "starters" }, ...GROUPS];
    for (const [i, g] of groups.entries()) {
      const section = page.locator(`#cat-${g.id}`);
      const toggle = section.locator(".group-toggle");
      if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
      await section.locator(".card").first().getByRole("button", { name: /^Insert/ }).click();
      await expect(blocks(page)).toHaveCount(i + 1);
    }
    await expect(page.locator("#doc-stats")).toContainText(`${groups.length} blocks`);
    await page.reload();
    await expect(blocks(page)).toHaveCount(groups.length);
  });
});
