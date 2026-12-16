// Layout tests for "Sweden's forests" at phone, landscape, laptop and large-screen sizes, in
// both languages and both colour schemes: no sideways scrolling, touch targets of at least
// 44 px on touch screens (24 px with a mouse), paragraphs no wider than 75 characters, and
// the map and its detail panel visible at every size.
import { expect, test } from "@playwright/test";
import { ready, watch } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];

// Runs in the page: problems with the current layout.
function measure({ minTarget }) {
  const problems = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) problems.push(`scrolls sideways by ${root.scrollWidth - root.clientWidth}px`);
  const edge = root.clientWidth + 0.5;
  for (const node of document.querySelectorAll("main *, header *, footer *")) {
    const box = node.getBoundingClientRect();
    if (box.width && box.right > edge && !node.closest(".table-wrap")) {
      problems.push(`past the right edge: ${node.tagName.toLowerCase()}${node.id ? "#" + node.id : ""}.${node.className?.baseVal ?? node.className}`);
      break;
    }
  }
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && !el.closest("[hidden], details:not([open]) > :not(summary)") && !el.closest(".visually-hidden") && !el.classList.contains("skip");
  };
  // Links count as targets unless they are words in running text (inline, inside a paragraph),
  // the same rule as tests/smoke.mjs.
  const links = [...document.querySelectorAll("a[href]")].filter((a) => getComputedStyle(a).display !== "inline" && !a.closest("p"));
  for (const el of [...document.querySelectorAll("button, select, summary, .toc a, .back, .button-link, .segmented label, label.check"), ...links]) {
    if (!visible(el)) continue;
    const box = el.getBoundingClientRect();
    if (box.width < minTarget - 0.5 || box.height < minTarget - 0.5) problems.push(`small target ${Math.round(box.width)}x${Math.round(box.height)}: ${(el.textContent || "").trim().slice(0, 30)}`);
  }
  // Paragraph width: at most 75 characters of the paragraph's own font.
  const probe = document.createElement("span");
  probe.style.setProperty("position", "absolute");
  probe.style.setProperty("visibility", "hidden");
  probe.style.setProperty("white-space", "nowrap");
  probe.textContent = "0".repeat(75);
  document.body.append(probe);
  for (const p of document.querySelectorAll("main p, main li, main dd")) {
    if (!visible(p) || p.closest("table, .fact, .detail-list, .legend, .bars, .stack-legend, .toc, .news-meta")) continue;
    probe.style.setProperty("font", getComputedStyle(p).font);
    const limit = probe.getBoundingClientRect().width;
    // Only text blocks: containers (a list item holding paragraphs) are measured through
    // their children. The widest rendered line is measured from the text's own line boxes,
    // grouped by line, so short text in a wide box passes.
    if ([...p.children].some((c) => !["inline", "inline-block", "inline-flex", "contents"].includes(getComputedStyle(c).display))) continue;
    const lines = new Map();
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        const key = Math.round(r.top / 4);
        const line = lines.get(key) ?? { left: Infinity, right: -Infinity };
        lines.set(key, { left: Math.min(line.left, r.left), right: Math.max(line.right, r.right) });
      }
    }
    const width = Math.max(0, ...[...lines.values()].map((l) => l.right - l.left));
    if (width > limit + 1) problems.push(`line too long (${Math.round(width)} > ${Math.round(limit)}): ${p.textContent.trim().slice(0, 30)}`);
  }
  probe.remove();
  return problems;
}

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });

    for (const [lang, scheme] of [["en", "light"], ["sv", "dark"]]) {
      test(`layout in ${lang}, ${scheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.addInitScript((lang) => localStorage.setItem("sites.swedish-forests.lang", lang), lang);
        const problems = await watch(page);
        await ready(page);
        // Open the parts that are hidden at first, so they are measured too.
        await page.locator("#zones-toggle").check();
        await page.locator("#county-select").selectOption("23");
        await page.locator(".table-details summary").click();
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        expect(await page.evaluate(measure, { minTarget: size.touch ? 44 : 24 })).toEqual([]);
        // The map fits the screen width and shows the whole country.
        const map = await page.locator("#map-svg").boundingBox();
        expect(map.width).toBeLessThanOrEqual(size.width);
        expect(map.height).toBeGreaterThan(300);
        await expect(page.locator("#county-detail h3")).toHaveText(lang === "sv" ? "Jämtlands län" : "Jämtland County");
        // The bark beetle chart is drawn at the width it has, so its text keeps its size.
        const chart = await page.locator(".beetle-svg").boundingBox();
        const frame = await page.locator("#beetle-frame").boundingBox();
        expect(Math.abs(chart.width - frame.width)).toBeLessThan(2);
        const fontPx = await page.locator(".beetle-svg .tick.year").first().evaluate((t) => t.getBoundingClientRect().height);
        expect(fontPx).toBeGreaterThan(9);
        expect(problems).toEqual([]);
      });
    }
  });
}

test.describe("rotation", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("turning the phone redraws the chart without sideways scrolling", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    const before = await page.locator(".beetle-svg").getAttribute("viewBox");
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => page.locator(".beetle-svg").getAttribute("viewBox")).not.toBe(before);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    expect(problems).toEqual([]);
  });
});
