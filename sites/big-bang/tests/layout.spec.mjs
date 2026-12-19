// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling (tables scroll inside their own boxes), 44 px touch targets on
// touch screens (24 px otherwise, and for the galaxies in the picture, which the list duplicates),
// charts no wider than their box with all text inside, and running text no wider than 75 characters.
import { NAV_IDS } from "../story.js";
import { expect, open, overflow, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];

// Runs in the page: visible controls smaller than `min` px (the smoke test's rules).
function smallTargets(min) {
  const hidden = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || node.hidden) return true;
    }
    return false;
  };
  const out = [];
  const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]";
  for (const el of document.querySelectorAll(controls)) {
    if (el.disabled || el.closest("p") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    // A checkbox or radio button counts with its label.
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label") : el;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    // The galaxies are also in the list above the picture, so 24 px is enough for them.
    const limit = el.matches("g.galaxy") ? 24 : min;
    if (box.width < limit - 0.5 || box.height < limit - 0.5) {
      out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
  }
  return out;
}

// Runs in the page: visible running text wider than 75 characters of its own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p, main li, main dd, main figcaption, main summary")) {
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table")) continue;
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(75);
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    document.body.append(probe);
    const max = probe.getBoundingClientRect().width;
    probe.remove();
    const width = p.getBoundingClientRect().width;
    if (width > max + 1) out.push(`${p.tagName.toLowerCase()}.${p.className} ${Math.round(width)} > ${Math.round(max)}`);
  }
  return out;
}

// Runs in the page: elements that reach past the right edge, other than content scrolled inside its own box.
function pastEdge() {
  const edge = document.documentElement.clientWidth + 0.5;
  return [...document.body.querySelectorAll("*")]
    .filter((el) => el.getBoundingClientRect().right > edge && !el.closest(".table-scroll, .sr-only"))
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")}`);
}

// Runs in the page: charts wider than their box, with text set outside the drawing, or with labels on top of each other.
function badCharts() {
  const out = [];
  for (const svg of document.querySelectorAll("svg.chart-svg")) {
    const box = svg.getBoundingClientRect();
    const host = svg.parentElement.getBoundingClientRect();
    if (box.width > host.width + 0.5) out.push(`chart wider than its box: ${Math.round(box.width)} > ${Math.round(host.width)}`);
    const texts = [...svg.querySelectorAll("text")].filter((text) => text.getBoundingClientRect().width > 0);
    for (const text of texts) {
      const t = text.getBoundingClientRect();
      if (t.left < box.left - 1 || t.right > box.right + 1 || t.top < box.top - 1 || t.bottom > box.bottom + 1) out.push(`text outside ${svg.parentElement.id}: "${text.textContent}"`);
    }
    // Axis and band labels must not run into each other.
    const labels = texts.filter((text) => text.matches(".tick, .band-label, .bar-label, .axis-title")).map((text) => ({ text: text.textContent, box: text.getBoundingClientRect() }));
    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) {
        const a = labels[i].box;
        const b = labels[j].box;
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`labels overlap in ${svg.parentElement.id}: "${labels[i].text}" and "${labels[j].text}"`);
      }
    }
  }
  return out;
}

// Opens everything that can be opened and puts the demos in states with long texts and errors.
async function unfold(page) {
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await page.locator("#tl-jump").selectOption("recombination");
  await page.locator("#lc-h0").fill("abc");
  await page.locator("#lc-omegaM").fill("7");
  await page.locator("#rs-z").fill("x");
  await page.locator('.question[data-question="what.0"] button').click();
  await page.locator('.question[data-question="what.1"] input').first().check();
  await page.locator('.question[data-question="what.1"] button').click();
  await page.locator("#clear-progress").click();
  await expect(page.locator("#clear-confirm")).toBeVisible();
}

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}${size.touch ? " touch" : ""}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });

    for (const lang of ["en", "sv"]) {
      test(`${lang}: everything fits, unfolded and with errors showing`, async ({ page }) => {
        await open(page, { lang });
        await unfold(page);
        const label = `${size.width}x${size.height} ${lang}`;
        expect(await overflow(page), `${label}: ${await page.evaluate(pastEdge)}`).toBe(0);
        expect(await page.evaluate(smallTargets, size.touch ? 44 : 24), label).toEqual([]);
        expect(await page.evaluate(tooWide), label).toEqual([]);
        expect(await page.evaluate(badCharts), label).toEqual([]);
        // The demos at their other extremes.
        await page.locator("#lc-h0").fill("90");
        await page.locator("#lc-omegaM").fill("0.05");
        await page.locator("#lc-z").fill("10000");
        await page.locator("#tl-jump").selectOption("planck");
        await page.locator('#demo-blackbody [data-preset="sun"]').click();
        await page.locator("#ex-home").selectOption("11");
        await page.locator("#ex-scale").evaluate((el) => {
          el.value = "2";
          el.dispatchEvent(new Event("input", { bubbles: true }));
        });
        expect(await overflow(page), `${label} (extremes): ${await page.evaluate(pastEdge)}`).toBe(0);
        expect(await page.evaluate(badCharts), `${label} (extremes)`).toEqual([]);
        expect(await page.evaluate(smallTargets, size.touch ? 44 : 24), `${label} (extremes)`).toEqual([]);
      });
    }
  });
}

test("the chapter list is a sidebar on wide screens and a select on narrow ones", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await expect(page.locator("#nav-list")).toBeVisible();
  await expect(page.locator("#nav-select")).toBeHidden();
  await expect(page.locator("#nav-list a")).toHaveCount(NAV_IDS.length);
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(page.locator("#nav-list")).toBeHidden();
  await expect(page.locator("#nav-select")).toBeVisible();
  await expect(page.locator("#nav-select option")).toHaveCount(NAV_IDS.length);
  expect(await overflow(page)).toBe(0);
});

test("landmarks, one h1, ordered headings, labelled controls and named charts", async ({ page }) => {
  await open(page);
  await unfold(page);
  // Valid numbers again, so that the calculator shows its chart and table.
  await page.locator("#lc-h0").fill("70");
  await page.locator("#lc-omegaM").fill("0.3");
  const report = await page.evaluate(() => {
    const problems = [];
    if (document.querySelectorAll("h1").length !== 1) problems.push("not exactly one h1");
    for (const tag of ["header", "main", "nav", "footer"]) if (!document.querySelector(tag)) problems.push(`no ${tag}`);
    let last = 1;
    for (const h of document.querySelectorAll("h1, h2, h3, h4")) {
      if (!h.offsetParent) continue;
      const level = Number(h.tagName[1]);
      if (level > last + 1) problems.push(`heading jumps to h${level}: ${h.textContent}`);
      last = level;
    }
    for (const el of document.querySelectorAll("input, select, textarea")) {
      const named = el.labels?.length || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby");
      if (!named) problems.push(`no label: ${el.id || el.name}`);
    }
    for (const el of document.querySelectorAll("button, [role=button]")) if (!el.textContent.trim() && !el.getAttribute("aria-label")) problems.push(`button without a name: ${el.id}`);
    for (const svg of document.querySelectorAll("svg.chart-svg, svg.sketch")) {
      if (!svg.getAttribute("aria-label")) problems.push(`drawing without a name in ${svg.parentElement.id}`);
      if (!["img", "group"].includes(svg.getAttribute("role"))) problems.push(`drawing without a role: ${svg.parentElement.id}`);
    }
    for (const svg of document.querySelectorAll("svg.chart-svg")) {
      const id = svg.getAttribute("aria-describedby");
      if (!id || !document.getElementById(id)?.textContent.trim()) problems.push(`chart without a text summary: ${svg.parentElement.id}`);
    }
    // Every chart with data offers the data as a table.
    for (const id of ["demo-timeline", "demo-expansion", "demo-blackbody", "demo-composition", "demo-lcdm", "fig-elements"]) {
      const demo = document.getElementById(id);
      if (!demo.querySelector("table")) problems.push(`no table view: ${id}`);
    }
    const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
    const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (twice.length) problems.push(`duplicate ids: ${twice}`);
    for (const el of document.querySelectorAll("[aria-describedby], [aria-labelledby], [aria-controls], label[for]")) {
      for (const attr of ["aria-describedby", "aria-labelledby", "aria-controls", "for"]) {
        for (const id of (el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean)) if (!document.getElementById(id)) problems.push(`${attr} points at missing #${id}`);
      }
    }
    for (const table of document.querySelectorAll("table")) {
      if (!table.querySelector("caption")?.textContent.trim()) problems.push("table without a caption");
      if (!table.querySelector("th[scope]")) problems.push("table without header cells");
    }
    for (const region of document.querySelectorAll(".table-scroll")) if (!region.getAttribute("aria-label")) problems.push("scrolling table without a name");
    for (const el of document.querySelectorAll("[style]")) if (!el.closest("svg") && el.tagName !== "INPUT") problems.push(`style attribute on ${el.tagName}#${el.id}`);
    return problems;
  });
  expect(report).toEqual([]);
});

test("focus is visible on every kind of control", async ({ page }) => {
  await open(page);
  for (const selector of ["#nav-list a", "#tl-time", "#tl-jump", "#tl-earlier", "#ex-home", "#ex-play", "#rs-z", "#bb-temp", '[data-preset="sun"]', "#lc-preset", "#lc-h0", "#lc-radiation", ".question input", ".question button", "#myth-list summary", "#glossary-search", "#source-list a", "#clear-progress", ".sources-line a", "[data-ui-lang]", "a.back", "a.pager", "#tl-reset", "#lc-reset"]) {
    const el = page.locator(selector).first();
    await el.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(el, selector).toBeFocused();
    expect(await el.evaluate((node) => getComputedStyle(node).outlineStyle), selector).toBe("solid");
  }
  // A galaxy shows a ring instead of an outline.
  const galaxy = page.locator('g.galaxy[data-galaxy="E"]');
  await galaxy.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(galaxy).toBeFocused();
  expect(await galaxy.locator(".ring").evaluate((node) => getComputedStyle(node).stroke)).not.toBe("rgba(0, 0, 0, 0)");
});

test("in the dark colour scheme the page is dark and the charts follow", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page);
  const colours = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, text: getComputedStyle(document.body).color, curve: getComputedStyle(document.querySelector("#tl-chart .curve")).stroke }));
  expect(colours.bg).toBe("rgb(9, 12, 24)");
  expect(colours.text).toBe("rgb(233, 235, 245)");
  expect(colours.curve).toBe("rgb(233, 235, 245)");
  await page.emulateMedia({ colorScheme: "light" });
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(244, 243, 238)");
});
