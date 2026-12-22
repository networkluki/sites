// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// picture and the switches on one screen without overlap, and nothing that moves when a law is switched.
import { SCENES, SCENE_LAWS } from "../laws.js";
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
  for (const el of document.querySelectorAll("#sim .btn, #sim select, .switch, .switch-name, .switch-state, .readouts dd, .readouts dt, .badge, .stage-label, .slider label, .selected")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  const boxes = ["scenes", "stages", "transport", "look", "laws", "tools"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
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
  for (const el of document.querySelectorAll("#sim-core button, #sim-core select, #sim-core input, #data h3, summary, h2")) {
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

      test("no sideways scrolling, big enough targets, readable line lengths, nothing cut off, in every scene", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#quiz-list input").first().check();
        await page.evaluate(() => {
          for (const details of document.querySelectorAll("details")) details.open = true;
        });
        for (const scene of SCENES) {
          await page.locator(`[data-scene="${scene}"]`).click();
          for (const off of [false, true]) {
            if (off) for (const { id } of SCENE_LAWS[scene]) {
              await page.locator(`[data-law="${id}"]`).click();
              expect(await page.evaluate(spills), `${scene}, ${id} off`).toEqual([]);
            }
            await step(page, 25);
            expect(await overflow(page), `${scene}: sideways scrolling`).toBe(0);
            expect(await page.evaluate(spills), scene).toEqual([]);
          }
          expect(await page.evaluate(smallTargets, 44), scene).toEqual([]);
        }
        expect(await page.evaluate(tooWide)).toEqual([]);
      });

      test("the picture, Play and the first switches are on one screen, also in compare mode", async ({ page }) => {
        await open(page, { lang, hash: "#s=orbit" });
        const place = () => page.locator("#sim-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        await place();
        const stage = await page.locator("#stage").boundingBox();
        expect(stage.width).toBeGreaterThan(Math.min(size.width, 1160) * 0.45);
        expect(stage.height).toBeGreaterThan(140);
        const ids = ["#view", "#play", "#step", "#reset", "#speed", "#look", "#law-switch-gravity", "#law-switch-inertia"];
        for (const id of ids) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        if (size.width === 390 || size.width === 844) {
          await page.locator('[data-scene="sandbox"]').click();
          await place();
          for (const { id } of SCENE_LAWS.sandbox) await expect(page.locator(`#law-switch-${id}`)).toBeInViewport({ ratio: 1 });
        }
        await page.locator('[data-scene="orbit"]').click();
        await page.locator("#compare").check();
        await place();
        for (const id of ["#view", "#view-ref", "#play"]) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        const [a, b] = [await page.locator("#stage").boundingBox(), await page.locator("#stage-ref").boundingBox()];
        expect(Math.abs(a.width - b.width)).toBeLessThan(1);
        expect(Math.abs(a.height - b.height)).toBeLessThan(1);
        expect(size.width < 704 ? a.x === b.x : a.y === b.y, "stacked on phones, side by side elsewhere").toBe(true);
        expect(await overflow(page)).toBe(0);
        expect(await page.evaluate(spills)).toEqual([]);
      });

      test("nothing moves when laws are switched, a slider is moved or time goes on", async ({ page }) => {
        await open(page, { lang });
        const before = await page.evaluate(positions);
        expect(Object.keys(before).length).toBeGreaterThan(30);
        for (const { id } of SCENE_LAWS.sandbox) {
          await page.locator(`[data-law="${id}"]`).click();
          expect(await page.evaluate(positions), id).toEqual(before);
        }
        await page.locator("#restore").click();
        await page.locator("#slider-gravity").fill("-25");
        expect(await page.evaluate(positions), "slider").toEqual(before);
        await step(page, 60);
        expect(await page.evaluate(positions), "after 3 s").toEqual(before);
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background, and the picture stays dark`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#s=sandbox&off=gravity,friction" });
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
