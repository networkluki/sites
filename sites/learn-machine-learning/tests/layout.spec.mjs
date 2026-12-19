// Layout on a phone, a landscape phone, a desktop and a wide screen, in both languages, for
// every page: no sideways scrolling, touch targets of 44 px on touch screens (24 px otherwise),
// paragraphs no wider than 75 characters, charts inside their column.
import { NS, PAGE, expect, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];
const PAGES = ["intro", "data", "gd", "logistic", "knn", "trees", "eval", "regularisation", "nn", "unsupervised", "beyond", "next", "glossary", "progress"];

// Runs in the page: visible controls smaller than `min` px (the smoke test's rules).
function smallTargets(min) {
  const hidden = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || node.hidden || node.getAttribute("aria-hidden") === "true") return true;
    }
    return false;
  };
  const out = [];
  const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]";
  for (const el of document.querySelectorAll(controls)) {
    if (el.disabled || el.closest("p") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    let { width, height } = el.getBoundingClientRect();
    if (!width || !height) continue;
    if (el.matches("input[type=checkbox], input[type=radio]")) {
      const label = el.closest("label") ?? el.labels?.[0];
      if (label) ({ width, height } = label.getBoundingClientRect());
    }
    if (width < min - 0.5 || height < min - 0.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(width)}x${Math.round(height)}`);
  }
  return out;
}

// Runs in the page: visible paragraphs and list items wider than 75 characters of their own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p, main li, main dd")) {
    if (!p.offsetParent || !p.textContent.trim() || p.classList.contains("formula")) continue;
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

// Runs in the page: elements that reach past the right edge, other than content inside a scroll box.
function pastEdge() {
  const edge = document.documentElement.clientWidth + 0.5;
  return [...document.body.querySelectorAll("*")]
    .filter((el) => el.getBoundingClientRect().right > edge && !el.closest("pre, .table-scroll, .visually-hidden") && !el.classList.contains("skip"))
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}.${typeof el.className === "string" ? el.className : ""} right=${Math.round(el.getBoundingClientRect().right)}`);
}

for (const size of SIZES) {
  for (const lang of ["sv", "en"]) {
    test(`${size.width}x${size.height} ${lang}: every page fits`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });
      const page = await context.newPage();
      const problems = [];
      page.on("console", (msg) => { if (msg.type() === "error" || msg.type() === "warning") problems.push(msg.text()); });
      page.on("pageerror", (error) => problems.push(error.message));
      await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [`${NS}.lang`, lang]);
      await page.goto(PAGE);
      await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      for (const id of PAGES) {
        await page.evaluate((hash) => { window.location.hash = hash; }, `#m=${id}`);
        await expect(page.locator("#content")).toHaveAttribute("data-page", id);
        // Charts are redrawn at the width of their column on the next frames.
        await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".plot")].every((host) => host.firstElementChild && host.firstElementChild.getBoundingClientRect().width <= host.clientWidth + 1)), { message: `${id}: charts fit their column` }).toBe(true);
        if (id === "knn") await page.locator(".demo details summary").click(); // an open data table must not widen the page
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${id}: sideways scrolling`).toBeLessThanOrEqual(0);
        expect(await page.evaluate(pastEdge), `${id}: past the right edge`).toEqual([]);
        expect(await page.evaluate(smallTargets, size.touch ? 44 : 24), `${id}: small targets`).toEqual([]);
        expect(await page.evaluate(tooWide), `${id}: long lines`).toEqual([]);
        // Polled: a chart drawn before its column had its final width is redrawn on a later frame.
        const minWidth = Math.min(280, size.width - 60);
        await expect.poll(() => page.locator(".plot svg").evaluateAll((list, min) => list.map((svg) => svg.getBoundingClientRect().width).filter((w) => w < min), minWidth), { message: `${id}: charts are wide enough` }).toEqual([]);
      }
      // The side list on wide screens, the select on narrow ones.
      expect(await page.locator("#nav-list").isVisible()).toBe(size.width >= 992);
      expect(await page.locator("#page-select").isVisible()).toBe(size.width < 992);
      expect(problems).toEqual([]);
      await context.close();
    });
  }
}
