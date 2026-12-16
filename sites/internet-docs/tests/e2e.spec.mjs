// Browser tests for the network documentation. The page only loads its own files, so nothing
// needs mocking except the clipboard. Every test fails on console errors, warnings or uncaught
// exceptions (see the page fixture below).
import { test as base, expect } from "@playwright/test";

const URL = "/sites/internet-docs/";
const LANG_KEY = "sites.internet-docs.lang";
const THEME_KEY = "sites.internet-docs.theme";
const TOTAL = 71;

const test = base.extend({
  page: async ({ page }, use) => {
    const problems = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
    });
    page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
    // SLOW_RAF=1 delays every animation frame by 150 ms to prove the tests do not race the UI.
    if (process.env.SLOW_RAF) {
      await page.addInitScript(() => {
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => setTimeout(() => raf(cb), 150);
        window.cancelAnimationFrame = (id) => clearTimeout(id);
      });
    }
    await use(page);
    expect(problems, "console errors or warnings").toEqual([]);
  },
});

async function open(page, path = "") {
  await page.goto(URL + path);
  await expect(page.locator(".doc-section").first()).toBeAttached();
}

const visibleSections = (page) => page.locator(".doc-section:not([hidden])");
const activeToc = (page) => page.locator('#toc-list a[aria-current="true"]');

test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });

test.describe("loading", () => {
  test.describe("with a Swedish browser", () => {
    test.use({ locale: "sv-SE" });

    test("starts in Swedish with all sections, without errors", async ({ page }) => {
      await open(page);
      await expect(page.locator("html")).toHaveAttribute("lang", "sv");
      await expect(page).toHaveTitle("Nätverksdokumentation – hur internet fungerar");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nätverksdokumentation – hur internet fungerar");
      await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
      await expect(page.getByRole("button", { name: "Svenska" })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "false");
      await expect(visibleSections(page)).toHaveCount(TOTAL);
      await expect(page.locator("#internet h2")).toHaveText(/Vad är internet\?/);
      await expect(page.locator("#toc-count")).toHaveText(`${TOTAL} avsnitt`);
      await expect(page.locator("#read-time")).toHaveText(/^ca \d+ min läsning$/);
      await expect(page.locator("#read-note")).toHaveText("Lästiden räknas med 200 ord per minut.");
    });

    test("content is built as DOM: no style attributes, marks or scripts inside the content", async ({ page }) => {
      await open(page);
      expect(await page.locator("#sections [style]").count()).toBe(0);
      expect(await page.locator("#sections script, #sections img, #sections iframe").count()).toBe(0);
      await expect(page.locator("#sections figure.diagram")).toHaveCount(27);
      await expect(page.locator("#sections .copy-btn")).toHaveCount(27);
      await expect(page.locator("#sections table")).toHaveCount(38);
      // Colour tones are classes now, and the IPv6 count is corrected.
      await expect(page.locator("#nat td.tone-good")).toHaveText("Utmärkt");
      await expect(page.locator("#risker td.tone-bad")).toHaveText("Hög");
      await expect(page.locator("#ip-adress")).toContainText("340 sextiljoner");
      await expect(page.locator("#nat pre")).toContainText("198.51.100.34");
      // Links in the sources section are https, plus the relative "see also" link.
      const hrefs = await page.locator("#kallor a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
      expect(hrefs.length).toBeGreaterThan(20);
      for (const href of hrefs) expect(href.startsWith("https://") || href === "../internet-size/").toBe(true);
      await expect(page.locator('#kallor a[href="../internet-size/"]')).toHaveCount(1);
    });
  });

  for (const locale of ["en-GB", "de-DE"]) {
    test.describe(`with a ${locale} browser`, () => {
      test.use({ locale });
      test("starts in English", async ({ page }) => {
        await open(page);
        await expect(page.locator("html")).toHaveAttribute("lang", "en");
        await expect(page).toHaveTitle("Network documentation – how the Internet works");
        await expect(page.locator("#internet h2")).toHaveText(/What is the Internet\?/);
        await expect(page.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
      });
    });
  }
});

test.describe("language switch", () => {
  test.use({ locale: "sv-SE" });

  test("changes all text, <html lang> and the title, and is remembered", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle("Network documentation – how the Internet works");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Network documentation – how the Internet works");
    await expect(page.locator("#isp-tier1 h2")).toHaveText(/Tier 1 networks and the backbone/);
    await expect(page.getByRole("button", { name: /^All sections/ })).toBeVisible();
    await expect(page.locator("#search-input")).toHaveAttribute("placeholder", "Search the documentation …");
    await expect(page.locator("#toc-title")).toHaveText("On this page");
    await expect(page.locator("#nat .copy-btn").first()).toContainText("Copy");
    await expect(page.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "English" })).toBeFocused();
    expect(await page.evaluate((key) => localStorage.getItem(key), LANG_KEY)).toBe("en");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("#internet h2")).toHaveText(/What is the Internet\?/);
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("#internet h2")).toHaveText(/Vad är internet\?/);
    expect(await page.evaluate((key) => localStorage.getItem(key), LANG_KEY)).toBe("sv");
  });

  test("keeps the reader's place in the text", async ({ page }) => {
    await open(page);
    await page.locator("#toc-list a", { hasText: "Internet-backbonet" }).click();
    await expect(activeToc(page)).toHaveAttribute("href", "#isp-backbone");
    await page.evaluate(() => window.scrollBy(0, 600));
    await expect(activeToc(page)).toHaveAttribute("href", "#isp-backbone");
    const before = await page.evaluate(() => {
      const r = document.getElementById("isp-backbone").getBoundingClientRect();
      const header = document.getElementById("topbar").getBoundingClientRect().height;
      return (header - r.top) / r.height;
    });
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("#isp-backbone h2")).toHaveText(/The Internet backbone/);
    await expect(activeToc(page)).toHaveAttribute("href", "#isp-backbone");
    const after = await page.evaluate(() => {
      const r = document.getElementById("isp-backbone").getBoundingClientRect();
      const header = document.getElementById("topbar").getBoundingClientRect().height;
      return (header - r.top) / r.height;
    });
    expect(Math.abs(after - before)).toBeLessThan(0.02);
  });

  test("keeps the category and an open search", async ({ page }) => {
    await open(page, "?cat=steam");
    await page.locator("#search-input").fill("relä");
    await expect(page.locator("#search-status")).toHaveText(/\d+ träff/);
    await page.getByRole("button", { name: "English" }).click();
    await expect(page).toHaveURL(/\?cat=steam$/);
    await expect(visibleSections(page)).toHaveCount(4);
    await expect(page.getByRole("button", { name: /^Steam & game networking/ })).toHaveAttribute("aria-pressed", "true");
    // Clicking the switch closes the result list, but the query is kept and the list comes back
    // in English when the field gets focus again.
    await expect(page.locator("#search-input")).toHaveValue("relä");
    await page.locator("#search-input").focus();
    await expect(page.locator("#search-panel")).toBeVisible();
    await expect(page.locator("#search-status")).toHaveText(/^(\d+ results?|No results for “relä”\.)$/);
  });
});

test.describe("category filter", () => {
  test.use({ locale: "en-GB" });

  test("shows one category, updates the URL, banner and table of contents", async ({ page }) => {
    await open(page, "#dns");
    await page.getByRole("button", { name: /^Steam & game networking/ }).click();
    await expect(page.locator("#steam-ip h2")).toBeInViewport();
    await expect(visibleSections(page)).toHaveCount(4);
    await expect(page).toHaveURL(/\/sites\/internet-docs\/\?cat=steam$/);
    await expect(page.locator("#cat-label")).toHaveText("Steam & game networking");
    await expect(page.locator("#toc-list a")).toHaveCount(4);
    await expect(page.locator("#toc-count")).toHaveText("4 sections");
    await expect(page.getByRole("button", { name: /^Steam & game networking/ })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /^All sections/ }).click();
    await expect(visibleSections(page)).toHaveCount(TOTAL);
    await expect(page).toHaveURL(/\/sites\/internet-docs\/$/);
  });

  test("reads ?cat= on load: allowlisted keys, original aliases, unknown values", async ({ page }) => {
    await open(page, "?cat=steam");
    await expect(visibleSections(page)).toHaveCount(4);
    await open(page, "?cat=cybers%C3%A4kerhet");
    await expect(visibleSections(page)).toHaveCount(21);
    await expect(page).toHaveURL(/\?cat=cybersakerhet$/);
    await open(page, "?cat=it-s%C3%A4kerhet");
    await expect(visibleSections(page)).toHaveCount(23);
    await expect(page).toHaveURL(/\?cat=it-sakerhet$/);
    for (const bad of ["?cat=bogus", "?cat=%3Cscript%3Ealert(1)%3C%2Fscript%3E", "?cat=__proto__", "?cat=%E0%A4%A"]) {
      await open(page, bad);
      await expect(visibleSections(page), bad).toHaveCount(TOTAL);
      await expect(page, bad).toHaveURL(/\/sites\/internet-docs\/$/);
      await expect(page.getByRole("button", { name: /^All sections/ })).toHaveAttribute("aria-pressed", "true");
    }
  });
});

test.describe("search", () => {
  test.use({ locale: "en-GB" });

  test("keyboard: / opens, arrows choose, Enter jumps to the section in its category", async ({ page }) => {
    await open(page);
    await page.locator("h1").click();
    await page.keyboard.press("/");
    const input = page.locator("#search-input");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await page.keyboard.type("bgp");
    await expect(input).toHaveAttribute("aria-expanded", "true");
    const options = page.getByRole("option");
    expect(await options.count()).toBeGreaterThan(3);
    const first = options.first();
    await expect(first.locator(".result-title")).toHaveText("2.10 BGP and why it is critical for security");
    await expect(first.locator(".result-title mark")).toHaveText("BGP");
    await expect(first.locator(".result-snippet mark").first()).toHaveText(/bgp/i);
    await page.keyboard.press("ArrowDown");
    await expect(first).toHaveAttribute("aria-selected", "true");
    await expect(input).toHaveAttribute("aria-activedescendant", "result-itsec-bgp");
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(first).toHaveAttribute("aria-selected", "false");
    await page.keyboard.press("ArrowUp");
    await expect(first).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page.locator("#search-panel")).toBeHidden();
    await expect(input).toHaveValue("");
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("button", { name: /^IT security & networks/ })).toHaveAttribute("aria-pressed", "true");
    await expect(visibleSections(page)).toHaveCount(23);
    await expect(page).toHaveURL(/\?cat=it-sakerhet#itsec-bgp$/);
    await expect(page.locator("#itsec-bgp h2")).toBeFocused();
    await expect(page.locator("#itsec-bgp h2")).toBeInViewport();
  });

  test("Ctrl+K focuses the search; typing / in the field is just text; Escape closes, then clears", async ({ page }) => {
    await open(page);
    await page.locator("h1").click();
    await page.keyboard.press("Control+k");
    const input = page.locator("#search-input");
    await expect(input).toBeFocused();
    await page.keyboard.type("tcp/ip");
    await expect(input).toHaveValue("tcp/ip");
    await expect(page.getByRole("option").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#search-panel")).toBeHidden();
    await expect(input).toHaveValue("tcp/ip");
    await page.keyboard.press("Escape");
    await expect(input).toHaveValue("");
    await page.keyboard.press("Meta+k");
    await expect(input).toBeFocused();
  });

  test("searches all sections whatever the category; a click jumps there", async ({ page }) => {
    await open(page, "?cat=steam");
    await page.locator("#search-input").fill("anycast");
    await expect(page.getByRole("option")).toHaveCount(1);
    await expect(page.locator("#search-status")).toHaveText("1 result");
    await page.getByRole("option").click();
    await expect(page).toHaveURL(/\?cat=isp#isp-centralisering$/);
    await expect(page.locator("#isp-centralisering h2")).toBeFocused();
  });

  test("no results, and HTML-like input is shown as text", async ({ page }) => {
    await open(page);
    const input = page.locator("#search-input");
    await input.fill("zzzzqqq");
    await expect(page.locator("#search-status")).toHaveText("No results for “zzzzqqq”.");
    await expect(page.getByRole("option")).toHaveCount(0);
    const hostile = '<img src=x onerror="window.__pwned=1">';
    await input.fill(hostile);
    await expect(page.locator("#search-status")).toHaveText(`No results for “${hostile}”.`);
    expect(await page.locator(".search img, .search-panel *:not(p):not(ul)").count()).toBe(0);
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
    await page.locator("h1").click();
    await expect(page.locator("#search-panel")).toBeHidden();
  });

  test("Swedish search finds Swedish words and highlights them", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Svenska" }).click();
    await page.locator("#search-input").fill("UNDERVATTENSKABEL");
    const first = page.getByRole("option").first();
    await expect(first).toBeVisible();
    await expect(first.locator("mark").first()).toHaveText(/undervattenskabel/i);
    await expect(page.locator("#search-status")).toHaveText(/träff/);
  });
});

test.describe("deep links and table of contents", () => {
  test.use({ locale: "en-GB" });

  test("a hash opens that section", async ({ page }) => {
    await open(page, "#isp-tier1");
    const heading = page.locator("#isp-tier1 h2");
    await expect(heading).toBeInViewport();
    const top = await heading.evaluate((h) => h.getBoundingClientRect().top);
    expect(top).toBeGreaterThan(0);
    expect(top).toBeLessThan(200);
    await expect(activeToc(page)).toHaveAttribute("href", "#isp-tier1");
  });

  test("a hash outside the chosen category shows all sections; unknown hashes are ignored", async ({ page }) => {
    await open(page, "?cat=steam#internet");
    await expect(visibleSections(page)).toHaveCount(TOTAL);
    await expect(page).toHaveURL(/\/sites\/internet-docs\/#internet$/);
    await expect(page.locator("#internet h2")).toBeInViewport();
    await page.goto("about:blank");
    await open(page, "#no-such-section");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.goto("about:blank");
    await open(page, "#%E0%A4%A");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("clicking an anchor link in the page follows the hash", async ({ page }) => {
    await open(page);
    await page.locator(".site-footer a").click();
    await expect(page.locator("#kallor h2")).toBeInViewport();
    await expect(page.locator("#kallor h2")).toBeFocused();
  });

  test("scroll-spy follows the reader; jumps are instant with reduced motion", async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
    await expect(activeToc(page)).toHaveAttribute("href", "#internet");
    await page.locator("#toc-list a", { hasText: "DNS – the Domain Name System" }).click();
    // With reduced motion the jump has already happened when the click returns.
    const offset = await page.evaluate(() => document.getElementById("dns").getBoundingClientRect().top - document.getElementById("topbar").getBoundingClientRect().height);
    expect(Math.abs(offset - 12)).toBeLessThan(4);
    await expect(activeToc(page)).toHaveAttribute("href", "#dns");
    await expect(page.locator('#quick-list a[aria-current="true"]')).toHaveAttribute("href", "#dns");
    await page.evaluate(() => {
      const header = document.getElementById("topbar").getBoundingClientRect().height;
      const top = document.getElementById("cyber-wifi").getBoundingClientRect().top + window.scrollY - header - 10;
      window.scrollTo(0, top);
    });
    await expect(activeToc(page)).toHaveAttribute("href", "#cyber-wifi");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(activeToc(page)).toHaveAttribute("href", "#internet");
    // The last section becomes active when jumped to, even though it cannot reach the top.
    await page.locator("#toc-list a", { hasText: "Sources and corrections" }).click();
    await expect(activeToc(page)).toHaveAttribute("href", "#kallor");
  });

  test.describe("with motion allowed", () => {
    test.use({ reducedMotion: "no-preference" });
    test("jumps scroll smoothly and still land on the section", async ({ page }) => {
      await open(page);
      await page.locator("#toc-list a", { hasText: "Cybersecurity – core concepts" }).click();
      const right = await page.evaluate(() => window.scrollY);
      const target = await page.evaluate(() => document.getElementById("cyber-intro").offsetTop);
      expect(right).toBeLessThan(target - 100);
      await expect.poll(() => page.evaluate(() => Math.round(document.getElementById("cyber-intro").getBoundingClientRect().top))).toBeLessThan(120);
      await expect(activeToc(page)).toHaveAttribute("href", "#cyber-intro");
    });
  });
});

test.describe("theme", () => {
  test.use({ locale: "en-GB", colorScheme: "dark" });

  test("follows the system, and a manual choice is remembered", async ({ page }) => {
    await open(page);
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(await bg()).toBe("rgb(13, 17, 23)");
    const button = page.getByRole("button", { name: "Switch to the light theme" });
    await button.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await bg()).toBe("rgb(246, 248, 250)");
    expect(await page.evaluate((key) => localStorage.getItem(key), THEME_KEY)).toBe("light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await bg()).toBe("rgb(246, 248, 250)");
    await page.getByRole("button", { name: "Switch to the dark theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await bg()).toBe("rgb(13, 17, 23)");
  });

  test("corrupt stored values are ignored", async ({ page }) => {
    await page.addInitScript(([lang, theme]) => {
      localStorage.setItem(lang, "{\"oops\":true}");
      localStorage.setItem(theme, "neon<script>");
    }, [LANG_KEY, THEME_KEY]);
    await open(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(13, 17, 23)");
    await expect(visibleSections(page)).toHaveCount(TOTAL);
  });

  test("blocked storage does not break the page", async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.getItem = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Storage.prototype.setItem = () => {
        throw new DOMException("blocked", "SecurityError");
      };
    });
    await open(page);
    await expect(visibleSections(page)).toHaveCount(TOTAL);
    await page.getByRole("button", { name: "Switch to the light theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  });
});

test.describe("copy buttons", () => {
  test.use({ locale: "en-GB" });

  test("copies the diagram text and says so", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { window.__copied = text; } } });
    });
    await open(page, "#nat");
    const figure = page.locator("#nat figure.diagram");
    await figure.getByRole("button", { name: /^Copy/ }).click();
    await expect(figure.locator(".copy-status")).toHaveText("Copied to the clipboard.");
    const copied = await page.evaluate(() => window.__copied);
    expect(copied).toBe(await figure.locator("pre").innerText());
    expect(copied.split("\n")).toHaveLength(10);
    expect(copied).toContain("  │ 192.168.1.10 : 5500  │ 203.0.113.47 : 50001    │ 198.51.100.34 : 443      │");
    await expect(figure.locator(".copy-status")).toHaveAttribute("role", "status");
  });

  test("falls back to selecting the text when copying fails", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new DOMException("denied", "NotAllowedError"); } } });
      document.execCommand = () => false;
    });
    await open(page, "#nat");
    const figure = page.locator("#nat figure.diagram");
    await figure.getByRole("button", { name: /^Copy/ }).click();
    const status = figure.locator(".copy-status");
    await expect(status).toHaveText("Could not copy automatically. The text is selected – press Ctrl+C (⌘C on a Mac).");
    await expect(status).toHaveClass(/is-error/);
    expect(await page.evaluate(() => window.getSelection().toString())).toContain("The router keeps a NAT table:");
  });

  test("uses the legacy copy command when there is no Clipboard API", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
      document.execCommand = (command) => {
        window.__command = `${command}:${window.getSelection().toString().length}`;
        return true;
      };
    });
    await open(page, "#nat");
    const figure = page.locator("#nat figure.diagram");
    await figure.getByRole("button", { name: /^Copy/ }).click();
    await expect(figure.locator(".copy-status")).toHaveText("Copied to the clipboard.");
    expect(await page.evaluate(() => window.__command)).toMatch(/^copy:\d{3,}$/);
  });
});

test.describe("mobile drawer", () => {
  test.use({ locale: "sv-SE", viewport: { width: 390, height: 844 } });

  test("moves focus in, makes the page inert, closes with Escape and returns focus", async ({ page }) => {
    await open(page);
    const menu = page.locator("#menu-btn");
    const sidebar = page.locator("#sidebar");
    await expect(menu).toBeVisible();
    await expect(sidebar).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(sidebar).toBeVisible();
    await expect(page.locator("#close-btn")).toBeFocused();
    expect(await page.evaluate(() => ["main", "topbar", "toc"].map((id) => document.getElementById(id).inert))).toEqual([true, true, true]);
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.getElementById("sidebar").contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeFocused();
    await expect(sidebar).toBeHidden();
    expect(await page.evaluate(() => document.getElementById("main").inert)).toBe(false);
  });

  test("closes when a category or link is chosen, and when the window gets wide", async ({ page }) => {
    await open(page);
    const menu = page.locator("#menu-btn");
    await menu.click();
    await page.getByRole("button", { name: /^Steam & spelnätverk/ }).click();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeFocused();
    await expect(visibleSections(page)).toHaveCount(4);
    await menu.click();
    await page.locator("#quick-list a", { hasText: /^DNS$/ }).click();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#dns h2")).toBeFocused();
    await expect(page.locator("#dns h2")).toBeInViewport();
    await menu.click();
    await page.locator("#overlay").click({ position: { x: 370, y: 400 } });
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.click();
    await expect(page.locator("#sidebar")).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeHidden();
    await expect(page.locator("#sidebar")).toBeVisible();
    expect(await page.evaluate(() => document.getElementById("main").inert)).toBe(false);
  });
});

test.describe("layout", () => {
  const sizes = [
    { width: 320, height: 640 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1280, height: 800 },
  ];
  for (const size of sizes) {
    for (const locale of ["sv-SE", "en-GB"]) {
      test.describe(`${size.width}x${size.height} ${locale}`, () => {
        test.use({ viewport: size, locale });
        test("no sideways scrolling; wide tables and diagrams scroll in a labelled box; text ≤ 75ch", async ({ page }) => {
          await open(page);
          const overflow = await page.evaluate(() => document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth);
          expect(overflow).toBeLessThanOrEqual(0);
          const boxes = await page.locator(".scroll-x").evaluateAll((list) =>
            list.map((box) => ({ overflows: box.scrollWidth > box.clientWidth + 1, tabindex: box.getAttribute("tabindex"), role: box.getAttribute("role"), label: box.getAttribute("aria-label") })),
          );
          const scrolling = boxes.filter((b) => b.overflows);
          if (size.width <= 390) expect(scrolling.length).toBeGreaterThan(10);
          for (const box of scrolling) expect(box).toMatchObject({ tabindex: "0", role: "region", label: expect.stringMatching(/^(Tabell|Table|Diagram): .+/) });
          for (const box of boxes.filter((b) => !b.overflows)) expect(box.tabindex).toBeNull();
          const tooWide = await page.evaluate(() => {
            const probe = document.createElement("span");
            probe.textContent = "0".repeat(75);
            probe.style.setProperty("position", "absolute");
            probe.style.setProperty("visibility", "hidden");
            probe.style.setProperty("white-space", "nowrap");
            const out = [];
            for (const p of document.querySelectorAll(".doc-section p:not(.box-title):not(.box-text), .intro")) {
              p.append(probe);
              const limit = probe.getBoundingClientRect().width;
              probe.remove();
              if (p.getBoundingClientRect().width > limit + 1) out.push(p.textContent.slice(0, 40));
            }
            return out;
          });
          expect(tooWide).toEqual([]);
        });
      });
    }
  }
});
