// Layout at phone, landscape-phone, desktop and wide sizes, in both languages: no sideways
// scrolling (wide things scroll inside their own box), 44 px touch targets on touch screens (24 px
// otherwise) and paragraphs no wider than 75 characters.
import { PAGE, expect, open, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];
// The views with the widest content: every kind of demo, the code, the tables and the lists.
const VIEWS = ["neuron", "backprop", "optimisers", "training", "cnn", "sequences", "transformers", "next", "glossary", "progress"];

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
    if (el.disabled || el.closest("p, dd, li:not(.course-nav li)") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    // A checkbox or radio counts its label.
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label") : el;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (box.width < min - 0.5 || box.height < min - 0.5) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  return out;
}

// Runs in the page: visible paragraphs wider than 75 characters of their own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p, main li, main dd")) {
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

// Runs in the page: elements past the right edge that are not inside a box that scrolls by itself.
function pastEdge() {
  const edge = document.documentElement.clientWidth + 0.5;
  return [...document.body.querySelectorAll("*")]
    .filter((el) => el.getBoundingClientRect().right > edge && !el.closest("pre, .graph-scroll, .table-wrap, .chart-table, .visually-hidden"))
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")}`);
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}${size.touch ? " touch" : ""}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });

    for (const lang of ["en", "sv"]) {
      test(`${lang}: the widest views fit, with their tables open`, async ({ page }) => {
        test.slow();
        await open(page, { lang });
        for (const view of VIEWS) {
          await page.goto(`${PAGE}#m=${view}`);
          await expect(page.locator("#content")).toHaveAttribute("data-view", view);
          await expect(page.locator("#view-title")).toBeVisible();
          for (const toggle of await page.locator(".table-toggle").all()) await toggle.click();
          if (view === "backprop") await page.locator("#demo-backprop .button-row button").nth(2).click();
          if (view === "progress") await page.locator("#clear-progress").click();
          const label = `${view} ${lang}`;
          expect(await overflow(page), `${label}: ${await page.evaluate(pastEdge)}`).toBe(0);
          expect(await page.evaluate(pastEdge), label).toEqual([]);
          expect(await page.evaluate(smallTargets, size.touch ? 44 : 24), label).toEqual([]);
          expect(await page.evaluate(tooWide), label).toEqual([]);
        }
      });
    }
  });
}

test("the module list is a sidebar on wide screens and a select on narrow ones", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await expect(page.locator("#nav-list")).toBeVisible();
  await expect(page.locator("#module-select")).toBeHidden();
  await page.setViewportSize({ width: 700, height: 800 });
  await expect(page.locator("#nav-list")).toBeHidden();
  await expect(page.locator("#module-select")).toBeVisible();
  expect(await overflow(page)).toBe(0);
});

test("code and the computation graph scroll inside their own boxes on a phone, and are keyboard reachable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, { hash: "#m=backprop" });
  const scroller = page.locator(".graph-scroll");
  expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await expect(scroller).toHaveAttribute("tabindex", "0");
  const pre = page.locator(".example pre.code");
  const box = await pre.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await expect(pre).toHaveAttribute("tabindex", "0");
  expect(await overflow(page)).toBe(0);
});
