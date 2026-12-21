// Layout at phone, landscape-phone, desktop and wide sizes in both languages, with the timeline,
// filters and tables open: no sideways scrolling, 44 px touch targets (24 px otherwise), lines
// no wider than 75 characters.
import { expect, open, overflow, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];

function smallTargets(min) {
  const hidden = (el) => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === "none" || s.visibility === "hidden" || n.hidden) return true;
    }
    return false;
  };
  const out = [];
  for (const el of document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]")) {
    if (el.disabled || el.closest("p") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    let { width, height } = el.getBoundingClientRect();
    if (el.matches("input[type=checkbox], input[type=radio]")) {
      const label = el.labels?.[0];
      if (label) {
        const b = label.getBoundingClientRect();
        width = Math.max(width, b.width);
        height = Math.max(height, b.height);
      }
    }
    if (!width || !height) continue;
    if (width < min - 0.5 || height < min - 0.5) out.push(`${el.tagName}#${el.id} "${(el.textContent || "").trim().slice(0, 20)}" ${Math.round(width)}x${Math.round(height)}`);
  }
  return out;
}

function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p")) {
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table")) continue;
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(75);
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    document.body.append(probe);
    const max = probe.getBoundingClientRect().width;
    probe.remove();
    if (p.getBoundingClientRect().width > max + 1) out.push(p.textContent.slice(0, 30));
  }
  return out;
}

for (const size of SIZES) {
  for (const lang of ["sv", "en"]) {
    test.describe(`${size.width}x${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch && size.width < 500 });

      test("no sideways scroll, big enough targets, readable lines", async ({ page }) => {
        await open(page, { lang, now: "2026-07-20T10:00:00", hash: "#y=1969" });
        await page.click("#table-toggle");
        await page.click("#chart-toggle");
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        expect(await page.evaluate(smallTargets, size.touch ? 44 : 24)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
        await page.click('[data-view="timeline"]');
        await page.click("#open-all");
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        expect(await page.evaluate(smallTargets, size.touch ? 44 : 24)).toEqual([]);
      });

      test("placeholder year in 2027 fits", async ({ page }) => {
        await open(page, { lang, now: "2027-01-05T09:00:00", hash: "#y=2027" });
        await expect(page.locator("#missing")).toBeVisible();
        expect(await overflow(page)).toBeLessThanOrEqual(0);
      });
    });
  }
}
