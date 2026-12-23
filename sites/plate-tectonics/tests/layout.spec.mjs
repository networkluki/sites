// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// picture and its controls on one screen without overlap, and nothing that moves while the lab runs.
import { expect, open, overflow, step, test } from "./helpers.mjs";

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

// Runs in the page: text that is cut off or spills out of its box in the playground.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll(".btn, select, .readouts dd, .readouts dt, .slider label:not(.sr-only), .clock, .mark")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  const boxes = ["stage", "starts", "motions", "transport", "look", "data"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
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
  for (const el of document.querySelectorAll("#sim-core button, #sim-core select, #sim-core input, #deep, #readings-title, #log-title")) {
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
        await open(page, { lang, hash: "#e=sumatra&y=60" });
        await page.locator("#quiz-list input").first().check();
        await page.evaluate(() => {
          for (const details of document.querySelectorAll("details")) details.open = true;
        });
        for (const [start, motion] of [["rift", "apart"], ["sea", "together"], ["margin", "together"], ["ocean", "past"]]) {
          await page.locator(`[data-start="${start}"]`).click();
          await page.locator(`[data-motion="${motion}"]`).click();
          for (const n of [1, 12, 18]) {
            await step(page, n);
            expect(await page.evaluate(spills), `${start} ${motion}`).toEqual([]);
          }
          expect(await overflow(page), `${start}: sideways scrolling`).toBe(0);
        }
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
      });

      test("the picture and its controls are on one screen, and nothing moves while the lab runs", async ({ page }) => {
        await open(page, { lang });
        const place = (id) => page.locator(id).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        await place("#sim-core");
        const stage = await page.locator("#stage").boundingBox();
        expect(stage.width).toBeGreaterThan(Math.min(size.width, 1160) * 0.45);
        expect(stage.height).toBeGreaterThan(200);
        for (const id of ["#view", "#starts", "#motions", "#speed", "#play", "#step", "#reset", "#tempo"]) await expect(page.locator(id), id).toBeInViewport({ ratio: 1 });
        const before = await page.evaluate(positions);
        expect(Object.keys(before).length).toBeGreaterThan(8);
        for (const motion of ["together", "past", "apart"]) {
          await page.locator(`[data-motion="${motion}"]`).click();
          await step(page, 9);
          expect(await page.evaluate(positions), motion).toEqual(before);
        }
        // The other pictures fit on the screen too, each with its first control where there is room.
        for (const [picture, control] of [["#paleo", "#time"], ["#now", "#plate"], ["#quake-map", null], ["#chain", "#hot"]]) {
          await place(picture);
          await expect(page.locator(picture), picture).toBeInViewport({ ratio: 1 });
          if (control) await expect(page.locator(control), control).toBeInViewport({ ratio: 1 });
        }
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background, and the picture stays dark`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#s=margin&m=together&y=80&p=PA" });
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
      const page_bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(page_bg).toBe(scheme === "light" ? "rgb(244, 243, 238)" : "rgb(9, 12, 24)");
      expect(await page.locator("#stage").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(11, 16, 34)");
    });
  }
});
