// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// picture and the main controls on one screen without overlap, and nothing that moves with a slider.
import { PRESET_IDS } from "../presets.js";
import { expect, open, openMap, overflow, step, test } from "./helpers.mjs";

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
    if (el.closest("p") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    // A checkbox counts with its label.
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label") : el;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    // With a mouse a slider may be lower (the thumb is what is aimed at), but never under 24 px.
    const least = el.type === "range" && !matchMedia("(pointer: coarse)").matches ? 24 : min;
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

// Runs in the page: text that is cut off or spills out of its box in the simulator.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll("#sim .btn, #sim select, .readouts dd, .readouts dt, .badge, .stage-label, .control label, .control-value, .vei .btn, .level, #game .btn, .map-here")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  const boxes = ["presets", "stage", "transport", "look", "controls", "tools"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const [a, b] = [boxes[i][1], boxes[j][1]];
      if (!(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5)) out.push(`${boxes[i][0]} and ${boxes[j][0]} overlap`);
    }
  }
  // The line under the picture fits in the space that is kept for it.
  const look = document.getElementById("look");
  const range = document.createRange();
  range.selectNodeContents(look);
  const need = range.getBoundingClientRect().height;
  if (need > parseFloat(getComputedStyle(look).minHeight) + 1) out.push(`look: ${Math.round(need)} px of text "${look.textContent.slice(0, 40)}"`);
  return out;
}

// Runs in the page: where the controls are, relative to the document.
function positions() {
  const out = {};
  for (const el of document.querySelectorAll("#sim-core button, #sim-core select, #sim-core input, #readouts dt, summary, h2")) {
    const box = el.getBoundingClientRect();
    if (!box.width && !box.height) continue;
    out[el.id || el.textContent.trim().slice(0, 30)] = [Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY), Math.round(box.height)];
  }
  return out;
}

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big enough targets, readable line lengths, nothing cut off", async ({ page }) => {
        await open(page, { lang });
        await openMap(page);
        await page.locator("#quiz-list input").first().check();
        await page.evaluate(() => {
          for (const details of document.querySelectorAll("details")) details.open = true;
        });
        for (const id of PRESET_IDS) {
          await page.locator(`[data-preset="${id}"]`).click();
          await step(page, 5);
          expect(await overflow(page), `${id}: sideways scrolling`).toBe(0);
          expect(await page.evaluate(spills), id).toEqual([]);
        }
        // The longest reasons: a column that falls, a vent that is too narrow and odd temperatures.
        for (const hash of ["#e=65,3,1150,600,0,1000000,0,10,9", "#e=77,1.2,1100,60,0,1000000,0,10,10000", "#e=60,4,700,100,0,1000000,0.5,50,10000", "#e=65,2.2,1100,30,0,1000000,0,10,9"]) {
          await page.evaluate((h) => { window.location.hash = h; }, hash);
          await expect(page.locator('#presets [aria-pressed="true"]')).toHaveCount(0);
          expect(await page.evaluate(spills), hash).toEqual([]);
          expect(await overflow(page), hash).toBe(0);
        }
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
      });

      test("the picture, Play and the first sliders are on one screen", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#sim-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        const stage = await page.locator("#stage").boundingBox();
        expect(stage.width).toBeGreaterThan(Math.min(size.width, 1160) * 0.45);
        expect(stage.height).toBeGreaterThan(140);
        const first = size.width === 320 ? ["silica", "gas"] : ["silica", "gas", "temperature", "vent", "fissure", "supply", "water", "wind"];
        for (const id of ["#view", "#play", "#step", "#reset", "#speed", ...first.map((c) => `#c-${c}`)]) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
      });

      test("nothing moves when a slider is moved or time goes on", async ({ page }) => {
        await open(page, { lang });
        const before = await page.evaluate(positions);
        expect(Object.keys(before).length).toBeGreaterThan(40);
        for (const [id, value] of [["supply", "0"], ["supply", "560"], ["supply", "1000"], ["temperature", "1250"], ["water", "3"], ["wind", "50"], ["temperature", "700"], ["silica", "46"]]) {
          await page.locator(`#c-${id}`).fill(value);
          expect(await page.evaluate(positions), `${id} ${value}`).toEqual(before);
        }
        await step(page, 60);
        expect(await page.evaluate(positions), "at the end").toEqual(before);
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background, and the picture stays dark`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page);
      await openMap(page);
      await page.locator("#quiz-list input").first().check();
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
        for (const el of document.querySelectorAll("main :is(p, h1, h2, h3, dt, dd, li, button, summary, label, a, span, output, th, td, strong), .site-header a, .site-header button, .site-footer p")) {
          if (!el.offsetParent || el.closest(".stage") || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
          const fg = lum(parse(getComputedStyle(el).color));
          const bg = lum(background(el));
          const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
          if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
        }
        return out;
      });
      expect(low).toEqual([]);
      expect(await page.locator("#stage").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(13, 23, 48)");
    });
  }
});
