// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, for every view with
// its tables opened: no sideways scrolling (code and tables scroll inside their own boxes), 44 px
// touch targets on touch screens (24 px otherwise), charts no wider than their box, and running
// text no wider than 75 characters.
import { PAGE, expect, open, overflow, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];
const VIEWS = ["intro", "data", "stats", "charts", "probability", "regression", "ml", "classification", "clustering", "practice", "next", "glossary", "progress"];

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
    if (el.disabled || el.closest("p:not(.done-row)") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    // A checkbox or radio button counts with its label.
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label") : el;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (box.width < min - 0.5 || box.height < min - 0.5) {
      out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
  }
  return out;
}

// Runs in the page: visible running text wider than 75 characters of its own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p, main li, main dd, main figcaption")) {
    if (!p.offsetParent || !p.textContent.trim() || p.closest("pre, .code-figure, table")) continue;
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
    .filter((el) => el.getBoundingClientRect().right > edge && !el.closest("pre, .table-scroll, .sr-only"))
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")}`);
}

// Runs in the page: charts wider than their box, or with text set outside the drawing.
function badCharts() {
  const out = [];
  for (const svg of document.querySelectorAll("svg.chart-svg")) {
    const box = svg.getBoundingClientRect();
    const host = svg.parentElement.getBoundingClientRect();
    if (box.width > host.width + 0.5) out.push(`chart wider than its box: ${Math.round(box.width)} > ${Math.round(host.width)}`);
    for (const text of svg.querySelectorAll("text")) {
      const t = text.getBoundingClientRect();
      if (t.left < box.left - 1 || t.right > box.right + 1 || t.top < box.top - 1 || t.bottom > box.bottom + 1) out.push(`text outside ${svg.parentElement.id}: "${text.textContent}"`);
    }
  }
  return out;
}

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}${size.touch ? " touch" : ""}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });

    for (const lang of ["en", "sv"]) {
      test(`${lang}: every view fits`, async ({ page }) => {
        await open(page, { lang });
        for (const view of VIEWS) {
          await page.goto(`${PAGE}#m=${view}`);
          await expect(page.locator(`article[data-view="${view}"]`)).toBeVisible();
          await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
          if (view === "clustering") await page.locator("#km-run").click();
          if (view === "progress") await page.locator("#clear-progress").click();
          if (view === "stats") {
            await page.locator("#stats-values").fill("1 2 x");
            await page.locator(".question button").first().click();
          }
          const label = `${view} ${lang}`;
          expect(await overflow(page), `${label}: ${await page.evaluate(pastEdge)}`).toBe(0);
          expect(await page.evaluate(smallTargets, size.touch ? 44 : 24), label).toEqual([]);
          expect(await page.evaluate(tooWide), label).toEqual([]);
          expect(await page.evaluate(badCharts), label).toEqual([]);
        }
      });
    }
  });
}

test("the module list is a sidebar on wide screens and a select on narrow ones", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await expect(page.locator("#nav-list")).toBeVisible();
  await expect(page.locator("#nav-select")).toBeHidden();
  await expect(page.locator("#nav-list a")).toHaveCount(13);
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(page.locator("#nav-list")).toBeHidden();
  await expect(page.locator("#nav-select")).toBeVisible();
  await expect(page.locator("#nav-select option")).toHaveCount(13);
  expect(await overflow(page)).toBe(0);
});

test("landmarks, one h1, ordered headings and labelled controls in every view", async ({ page }) => {
  await open(page);
  for (const view of VIEWS) {
    await page.goto(`${PAGE}#m=${view}`);
    await expect(page.locator(`article[data-view="${view}"]`)).toBeVisible();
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
      for (const el of document.querySelectorAll("button")) if (!el.textContent.trim() && !el.getAttribute("aria-label")) problems.push(`button without a name: ${el.id}`);
      for (const svg of document.querySelectorAll("svg.chart-svg")) if (!svg.getAttribute("aria-label")) problems.push(`chart without a name in ${svg.parentElement.id}`);
      for (const svg of document.querySelectorAll("svg.chart-svg")) {
        const id = svg.getAttribute("aria-describedby");
        if (!id || !document.getElementById(id)?.textContent.trim()) problems.push(`chart without a text summary: ${svg.parentElement.id}`);
        if (!["img", "group"].includes(svg.getAttribute("role"))) problems.push(`chart without a role: ${svg.parentElement.id}`);
      }
      for (const figure of document.querySelectorAll(".demo")) if (!figure.querySelector("details.as-table table")) problems.push(`demo without a table view: ${figure.id}`);
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
      if (twice.length) problems.push(`duplicate ids: ${twice}`);
      for (const el of document.querySelectorAll("[aria-describedby], [aria-labelledby], [aria-controls], label[for]")) {
        for (const attr of ["aria-describedby", "aria-labelledby", "aria-controls", "for"]) {
          for (const id of (el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean)) if (!document.getElementById(id)) problems.push(`${attr} points at missing #${id}`);
        }
      }
      return problems;
    });
    expect(report, view).toEqual([]);
  }
});

test("focus is visible on every kind of control", async ({ page }) => {
  await open(page, { hash: "#m=regression" });
  for (const selector of ["#reg-preset", "#reg-x", "#reg-residuals", "#reg-add button", ".question input", ".pager", "#demo-regression summary", "pre.code"]) {
    const el = page.locator(selector).first();
    await el.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(el, selector).toBeFocused();
    expect(await el.evaluate((node) => getComputedStyle(node).outlineStyle), selector).toBe("solid");
  }
  // A point in the chart shows a ring instead of an outline.
  const point = page.locator("#reg-chart .pt").first();
  await point.focus();
  await page.keyboard.press("ArrowRight");
  expect(await point.locator(".ring").evaluate((node) => getComputedStyle(node).stroke)).not.toBe("rgba(0, 0, 0, 0)");
});
