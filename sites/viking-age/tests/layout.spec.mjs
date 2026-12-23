// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the map
// and its controls on one screen without overlap, nothing cut off, and enough contrast.
import { STONE_IDS } from "../stones.js";
import { ROUTE_IDS } from "../urlstate.js";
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
  const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=switch]";
  for (const el of document.querySelectorAll(controls)) {
    if ((el.closest("p") && !el.matches(".btn, .ref")) || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    // A checkbox counts with its label.
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label") : el;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    // With a mouse a slider may be lower (the thumb is what is aimed at), but never under 24 px.
    // The same goes for the small links to sources.
    const least = (el.type === "range" || el.classList.contains("ref")) && !matchMedia("(pointer: coarse)").matches ? 24 : min;
    if (box.width < least - 0.5 || box.height < least - 0.5) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  return out;
}

// Runs in the page: visible running text wider than 75 characters of its own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p, main li, main dd, .site-footer p")) {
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

// Runs in the page: text that is cut off or spills out of its box, and parts of the map that overlap.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll(".btn, select, .tag, .remark, .verdict, .facts dd, .map-now, .map-total, .option-field span, .scale-state, .card, .claim, .event, summary, .bar-name, .translit")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 25)}" ${el.scrollWidth} > ${el.clientWidth}`);
    if (el.matches(".btn") && el.scrollHeight > el.clientHeight + 1) out.push(`height: ${el.textContent.trim().slice(0, 25)}`);
  }
  // A select shows its chosen words in full.
  for (const el of document.querySelectorAll("select")) {
    const probe = document.createElement("span");
    probe.textContent = el.selectedOptions[0].textContent;
    probe.style.setProperty("font", getComputedStyle(el).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    document.body.append(probe);
    const need = probe.getBoundingClientRect().width;
    probe.remove();
    if (need > el.clientWidth - 24) out.push(`select ${el.id}: "${el.selectedOptions[0].textContent}" ${Math.round(need)} > ${el.clientWidth - 24}`);
  }
  const boxes = [["route", document.querySelector(".route")], ["stage", document.getElementById("map-stage")], ["transport", document.getElementById("transport")], ["side", document.querySelector(".map-side")]].map(([name, el]) => [name, el.getBoundingClientRect()]);
  for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
    const [a, b] = [boxes[i][1], boxes[j][1]];
    if (!(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5)) out.push(`${boxes[i][0]} and ${boxes[j][0]} overlap`);
  }
  return out;
}

// Runs in the page: names on the map that are cut off or lie on each other.
function mapWords() {
  const stage = document.getElementById("map-stage").getBoundingClientRect();
  const words = [...document.querySelectorAll(".m-stop text")].map((el) => [el.textContent, el.getBoundingClientRect()]);
  const out = [];
  words.forEach(([name, a], i) => {
    if (a.left < stage.left - 1 || a.right > stage.right + 1 || a.top < stage.top - 2 || a.bottom > stage.bottom + 2) out.push(`${name} is cut off`);
    for (const [other, b] of words.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 5) out.push(`${name} lies on ${other}`);
  });
  if (words.length < 2) out.push("too few names");
  return out;
}

// Runs in the page: where things under the map are.
const positions = () => ["stop-card", "stops", "ships", "timeline"].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().top + window.scrollY));

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big enough targets, readable line lengths, nothing cut off", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#quiz-list input").first().check();
        await page.evaluate(() => {
          for (const details of document.querySelectorAll("details")) details.open = true;
        });
        const check = async (what) => {
          expect(await page.evaluate(spills), what).toEqual([]);
          expect(await overflow(page), `${what}: sideways scrolling`).toBe(0);
        };
        await check("start");
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
        for (const route of ROUTE_IDS) {
          await page.locator("#route").selectOption(route);
          await page.locator("#next").click();
          await check(route);
          expect(await page.evaluate(mapWords), route).toEqual([]);
        }
        for (const [key, values] of [["ship", ["long", "small"]], ["wind", ["against", "fair"]], ["night", ["through"]]]) for (const value of values) {
          await page.locator(`#o-${key}`).selectOption(value);
          await check(value);
        }
        // Every stone where it is narrowest; elsewhere the ones with the longest names.
        for (const id of size.width === 320 ? STONE_IDS : ["jrs", "g280"]) {
          await page.locator("#stone").selectOption(id);
          await check(id);
        }
        await page.locator("#rune-text").fill("Wolfeschlegelsteinhausenbergerdorffwelchevoralternwarengewiss");
        await check("a long word");
        await page.locator('[data-direction="from"]').click();
        await page.locator("#only").check();
        await page.locator("#task").selectOption("ox");
        await check("the filter");
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
      });

      test("the map, Play and how they travelled are on one screen", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#map-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        const stage = await page.locator("#map-stage").boundingBox();
        expect(stage.width).toBeGreaterThan(Math.min(size.width, 1160) * 0.45);
        expect(stage.height).toBeGreaterThan(140);
        const ids = ["#map-stage", "#route", "#play", "#previous", "#next", "#restart", "#map-now", "#map-total", "#o-ship", "#o-wind"];
        for (const id of size.width === 320 ? ids : [...ids, "#o-night", "#o-portage"]) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        // Nothing below moves while the voyage goes on.
        const before = await page.evaluate(positions);
        for (let i = 0; i < 4; i += 1) {
          await page.locator("#next").click();
          expect((await page.evaluate(positions)).slice(0, 1)).toEqual(before.slice(0, 1));
        }
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background, also with everything open`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page);
      await page.locator("#only").check();
      await page.locator("#quiz-list input").first().check();
      await page.locator("#quiz-list input").nth(4).check();
      await page.evaluate(() => { for (const d of document.querySelectorAll("details")) d.open = true; });
      const low = await page.evaluate(() => {
        const parse = (value) => (value.match(/[\d.]+/g) ?? []).map(Number);
        const lum = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const background = (el) => {
          for (let node = el; node; node = node.parentElement) {
            const c = parse(getComputedStyle(node).backgroundColor);
            if (c.length >= 3 && (c[3] === undefined || c[3] > 0.9)) return c;
          }
          return [255, 255, 255];
        };
        const out = [];
        for (const el of document.querySelectorAll("main :is(p, h1, h2, h3, h4, small, em, legend, dt, dd, li, button, summary, label, a, span, output, th, td, strong), .site-header a, .site-header button, .site-footer p")) {
          if (!el.offsetParent || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
          const fg = lum(parse(getComputedStyle(el).color));
          const bg = lum(background(el));
          const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
          if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
        }
        return out;
      });
      expect(low).toEqual([]);
    });
  }
});
