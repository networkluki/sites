// Layout at phone, landscape-phone, desktop and wide sizes, in both languages: no sideways scrolling
// (tables scroll inside their own boxes), 44 px touch targets on touch screens (24 px otherwise),
// running text no wider than 75 characters; also with the viewer open.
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
    if (el.disabled || el.closest("p:not(.related)") || (el.closest("li, figcaption, dd") && getComputedStyle(el).display === "inline") || hidden(el) || el.classList.contains("skip")) continue;
    if (document.querySelector("dialog[open]") && !el.closest("dialog")) continue;
    let { width, height } = el.getBoundingClientRect();
    if (el.matches("input[type=checkbox], input[type=radio]")) {
      const label = el.closest("label") ?? el.labels?.[0];
      if (label) {
        const box = label.getBoundingClientRect();
        width = Math.max(width, box.width);
        height = Math.max(height, box.height);
      }
    }
    if (!width || !height) continue;
    if (width < min - 0.5 || height < min - 0.5) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(width)}x${Math.round(height)}`);
  }
  return out;
}

// Runs in the page: visible running text wider than 75 characters of its own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p, main dd, dialog p")) {
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table, .meta, .confirm")) continue;
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(75);
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    document.body.append(probe);
    const max = probe.getBoundingClientRect().width;
    probe.remove();
    const width = p.getBoundingClientRect().width;
    if (width > max + 1) out.push(`${p.tagName.toLowerCase()}.${p.className} "${p.textContent.slice(0, 30)}" ${Math.round(width)} > ${Math.round(max)}`);
  }
  return out;
}

for (const size of SIZES) {
  for (const lang of ["sv", "en"]) {
    test.describe(`${size.width}x${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch && size.width < 500 });

      test("no sideways scroll, big enough targets, readable lines", async ({ page }) => {
        await open(page, { lang, hash: "#c=vipera-berus,malayopython-reticulatus,ophiophagus-hannah", local: { "sites.snake-species.quiz": '{"v":1,"answers":{"q1":0,"q2":0}}' } });
        await page.click("#quiz-clear");
        await expect(page.locator("#quiz-confirm")).toBeVisible();
        await page.locator("#species-sources > summary").click();
        await page.locator("#myth-list summary").first().click();
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        expect(await page.evaluate(smallTargets, size.touch ? 44 : 24)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
        // Tables scroll inside their own boxes, never the page.
        const inside = async (sel) => expect(await page.locator(sel).evaluate((n) => n.getBoundingClientRect().right <= document.documentElement.clientWidth + 0.5), sel).toBe(true);
        for (const sel of ["#grid", "#sweden-box", "#compare-result .table-box", "#compare-result .bars", "#move-list"]) await inside(sel);
        await page.check("#f-table");
        await expect(page.locator("#table tbody tr").first()).toBeVisible();
        await inside("#table-box");
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        expect(await page.evaluate(smallTargets, size.touch ? 44 : 24)).toEqual([]);
        await page.uncheck("#f-table");
        // Viewer: fits the screen, its controls are big enough.
        await page.locator("#grid [data-open]").first().click();
        await expect(page.locator("#viewer")).toBeVisible();
        const box = await page.locator("#viewer").boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width + 0.5);
        expect(await page.evaluate(smallTargets, size.touch ? 44 : 24)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
      });
    });
  }
}
