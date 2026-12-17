// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, for the Nordic
// and the world map: no sideways scrolling, 44 px touch targets on touch screens (24 px
// otherwise), the map canvas fits and is sharp, one or two columns, and readable line lengths.
import { expect, open, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true, columns: 1 },
  { width: 390, height: 844, touch: true, columns: 1 },
  { width: 844, height: 390, touch: true, columns: 1 },
  { width: 1280, height: 800, touch: false, columns: 2 },
  { width: 1920, height: 1080, touch: false, columns: 2 },
];

// Runs in the page: visible controls smaller than `min` px (a checkbox or radio counts its label).
function smallTargets(min) {
  const hidden = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || node.hidden) return true;
    }
    return false;
  };
  const out = [];
  const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], canvas[tabindex]";
  for (const el of document.querySelectorAll(controls)) {
    if (el.disabled || el.closest("p") || el.closest(".sources") || getComputedStyle(el).display === "inline" || hidden(el)) continue;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    let { width, height } = box;
    if (el.matches("input[type=checkbox], input[type=radio]")) {
      const label = (el.closest("label") ?? el.labels?.[0])?.getBoundingClientRect();
      if (label) {
        width = Math.max(width, label.width);
        height = Math.max(height, label.height);
      }
    }
    if (width < min - 0.5 || height < min - 0.5) out.push(`${el.tagName.toLowerCase()}#${el.id} "${(el.getAttribute("aria-label") || el.textContent || el.value || "").trim().slice(0, 25)}" ${Math.round(width)}x${Math.round(height)}`);
  }
  return out;
}

// Runs in the page: visible paragraphs and list items wider than 75ch in their own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p, main li, main figcaption")) {
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table, .legend, .chips")) continue;
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(75);
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    document.body.append(probe);
    const max = probe.getBoundingClientRect().width;
    probe.remove();
    const width = p.getBoundingClientRect().width;
    if (width > max + 1) out.push(`${p.tagName.toLowerCase()}#${p.id}.${p.className} ${Math.round(width)} > ${Math.round(max)}`);
  }
  return out;
}

// Runs in the page: elements that reach past the right edge (not inside a scrolling table box).
function pastEdge() {
  const edge = document.documentElement.clientWidth + 0.5;
  return [...document.body.querySelectorAll("*")]
    .filter((el) => el.getBoundingClientRect().right > edge && !el.closest(".table-wrap") && getComputedStyle(el).position !== "absolute")
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}#${el.id}.${el.className}`);
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}${size.touch ? " touch" : ""}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch, locale: "en-GB" });

    for (const lang of ["en", "sv"]) {
      test(`${lang}: no sideways scrolling, big enough targets, the map fits, ${size.columns} column(s)`, async ({ page }) => {
        await open(page, { lang });
        for (const hash of ["", "#s=chicxulub", "#s=lockne"]) {
          if (hash) {
            await page.goto(`/sites/asteroid-impact/${hash}`);
            await expect(page.locator("html")).toHaveAttribute("data-maps", "ready");
          }
          await page.locator("#copy-link").click();
          await expect(page.locator("#share-box")).toBeVisible();
          expect(await overflow(page), `${hash}: ${await page.evaluate(pastEdge)}`).toBe(0);
          expect(await page.evaluate(smallTargets, size.touch ? 44 : 24), hash).toEqual([]);

          const canvas = page.locator("#map");
          await expect.poll(async () => (await canvas.boundingBox()).width).toBeGreaterThan(Math.min(200, size.width * 0.5));
          const box = await canvas.boundingBox();
          const scrollX = await page.evaluate(() => window.scrollX);
          expect(box.x + scrollX).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(size.width);
          expect(box.height).toBeLessThanOrEqual(size.height);
          // Sharp on high-DPR screens: the backing store matches the CSS size times the DPR (max 2).
          const dpr = await page.evaluate(() => Math.min(2, window.devicePixelRatio || 1));
          const pixels = await canvas.evaluate((c) => [c.width, c.height]);
          expect(Math.abs(pixels[0] - box.width * dpr)).toBeLessThanOrEqual(2);
          expect(Math.abs(pixels[1] - box.height * dpr)).toBeLessThanOrEqual(2);

          const columns = await page.locator(".tool").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
          expect(columns).toBe(size.columns);
          expect(await page.evaluate(tooWide), hash).toEqual([]);
        }
        // The wide city table scrolls inside its own box, never the page.
        const wrap = page.locator(".cities .table-wrap");
        const wrapBox = await wrap.boundingBox();
        expect(wrapBox.x + wrapBox.width).toBeLessThanOrEqual(size.width);
      });
    }
  });
}

test("the map is redrawn to the new size when the window is resized", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const wide = (await page.locator("#map").boundingBox()).width;
  await page.setViewportSize({ width: 360, height: 700 });
  await expect.poll(async () => (await page.locator("#map").boundingBox()).width).toBeLessThan(wide);
  const box = await page.locator("#map").boundingBox();
  expect(box.width).toBeLessThanOrEqual(360);
  expect(await overflow(page)).toBe(0);
});
