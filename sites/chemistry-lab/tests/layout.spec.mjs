// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// pictures and the first controls on one screen without overlap, and nothing that moves under a finger.
import { SCENES, TIMED } from "../settings.js";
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

// Runs in the page: text that is cut off or spills out of its box in the lab.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll("#lab .btn, #lab select, .readouts dd, .readouts dt, .slider label, .selected, .specie")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  const boxes = ["scenes", "stages", "transport", "look", "panel"].filter((id) => !document.getElementById(id).hidden).map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const [a, b] = [boxes[i][1], boxes[j][1]];
      if (!(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5)) out.push(`${boxes[i][0]} and ${boxes[j][0]} overlap`);
    }
  }
  return out;
}

// Runs in the page: where the controls are, relative to the document.
function positions() {
  const out = {};
  for (const el of document.querySelectorAll("#lab-core button, #lab-core select, #lab-core input, #data h3, summary, h2")) {
    const box = el.getBoundingClientRect();
    if (!box.width && !box.height) continue;
    out[el.id || el.textContent.trim().slice(0, 30)] = [Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY), Math.round(box.height)];
  }
  return out;
}

const FIRST = {
  build: ["#view", "#side", '[data-el="C"]', '[data-el="O"]', '[data-order="2"]', "#complete"],
  balance: ["#view", "#side", '[data-step="0 1"]', '[data-step="1 1"]'],
  ph: ["#view", "#side", "#slider-ml", '[data-drop="0.1"]'],
  rate: ["#view", "#side", "#play", "#slider-temperature"],
  soda: ["#view", "#side", "#play", "#slider-celsius"],
  heat: ["#view", "#side", "#play", "#slider-power"],
};

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big targets, readable lines, nothing cut off, first controls beside the pictures", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#quiz-list input").first().check();
        await page.evaluate(() => {
          for (const details of document.querySelectorAll("details")) details.open = true;
        });
        for (const scene of SCENES) {
          await page.locator(`[data-scene="${scene}"].btn`).click();
          if (scene === "build") await page.locator("#example").selectOption("citric-acid");
          if (scene === "balance") await page.locator("#reaction").selectOption("volcano");
          if (TIMED.includes(scene)) await step(page, 20);
          expect(await overflow(page), `${scene}: sideways scrolling`).toBe(0);
          expect(await page.evaluate(spills), scene).toEqual([]);
          expect(await page.evaluate(smallTargets, 44), scene).toEqual([]);
          await page.locator("#lab-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
          if (size.height > 640 || size.width > 700) for (const id of FIRST[scene]) await expect(page.locator(id), `${scene} ${id}`).toBeInViewport({ ratio: 0.99 });
          for (const id of ["#stage", "#stage-side"]) {
            const box = await page.locator(id).boundingBox();
            expect(Math.min(box.width, box.height), `${scene} ${id}`).toBeGreaterThan(125);
          }
        }
        expect(await page.evaluate(tooWide)).toEqual([]);
      });

      test("nothing moves when a slider is moved, a number is changed or time goes on", async ({ page }) => {
        await open(page, { lang, hash: "#s=soda" });
        const still = async (what, action) => {
          const before = await page.evaluate(positions);
          expect(Object.keys(before).length).toBeGreaterThan(10);
          await action();
          expect(await page.evaluate(positions), what).toEqual(before);
        };
        await still("soda", async () => {
          await page.locator("#slider-celsius").fill("30");
          await step(page, 20);
          await page.locator("#slider-space").fill("0.5");
          await page.locator("#cap").click();
        });
        await page.locator('[data-scene="ph"].btn').click();
        await still("ph", async () => {
          for (const ml of ["12.5", "25", "50"]) await page.locator("#slider-ml").fill(ml);
          await page.locator("#slider-exponent").fill("-8");
        });
        await page.locator('[data-scene="rate"].btn').click();
        await still("rate", async () => {
          for (const kelvin of ["600", "250"]) await page.locator("#slider-temperature").fill(kelvin);
          await page.locator("#catalyst").check();
        });
        await page.locator('[data-scene="balance"].btn').click();
        await still("balance", async () => {
          for (let i = 0; i < 4; i += 1) await page.locator('[data-step="1 1"]').click();
        });
        await page.locator('[data-scene="heat"].btn').click();
        await still("heat", async () => {
          await step(page, 30);
          await page.locator("#slider-power").fill("-700");
        });
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background, and the picture stays dark`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#s=balance", local: { "sites.chemistry-lab.progress": '{"v":1,"answers":{},"solved":["water"]}' } });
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
