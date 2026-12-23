// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// pipeline and the controls on one screen without overlap, and nothing that moves while packets are sent.
import { SCENARIOS } from "../scenarios.js";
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

// Runs in the page: text that spills out of its box, and parts of the server that overlap.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll("#main .btn, .stage, .stage-name, .stage-value, .cell, .score dd, .score dt, .rule-table code, .code, .lab-steps code, .check")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
    if (el.matches(".stage") && el.scrollHeight > el.clientHeight + 1) out.push(`${el.id}: ${el.scrollHeight} px of text in ${el.clientHeight}`);
  }
  const boxes = ["picks", "pipe", "transport", "score", "trace", "about"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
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
  for (const el of document.querySelectorAll("#sim-core button, #sim-core select, #score > div, .page-nav a, #rules-title")) {
    const box = el.getBoundingClientRect();
    out[el.id || (el.querySelector("dt") ?? el).textContent.trim().slice(0, 30)] = [Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY), Math.round(box.height)];
  }
  return out;
}

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big enough targets, readable line lengths, nothing cut off, in every scenario", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#quiz-list input").first().check();
        await page.locator('[data-act="edit"][data-rule="4"]').click();
        for (const id of ["early", "later", "edge", "remoteip", "increment"]) await page.locator(`#${id}`).check();
        for (const id of ["check", "backup", "arm", "load", "test"]) await page.locator(`#lab-${id}`).click();
        for (const scenario of SCENARIOS) {
          await page.locator("#scenario").selectOption(scenario);
          await step(page, 30);
          await page.locator("#to-end").click();
          await page.evaluate(() => {
            for (const details of document.querySelectorAll("details")) details.open = true;
          });
          expect(await overflow(page), `${scenario}: sideways scrolling`).toBe(0);
          expect(await page.evaluate(spills), scenario).toEqual([]);
        }
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
      });

      test("the pipeline and the controls are on one screen, and nothing moves while packets are sent", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#sim-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        for (const id of ["#pipe", "#play", "#step", "#to-end", "#reset", "#speed", ...(size.height > 700 || size.height === 390 ? ["#score", "#scenario", "#preset"] : [])]) await expect(page.locator(id)).toBeInViewport({ ratio: 0.99 });
        const pipe = await page.locator("#pipe").boundingBox();
        expect(pipe.width).toBeGreaterThan(Math.min(size.width, 1160) * 0.5);
        const before = await page.evaluate(positions);
        expect(Object.keys(before).length).toBeGreaterThan(25);
        for (const n of [1, 8, 20, 40]) {
          await step(page, n);
          expect(await page.evaluate(positions), `after ${n} more`).toEqual(before);
        }
        for (const stage of ["set", "later", "nic"]) {
          await page.locator(`#stage-${stage}`).click();
          expect(await page.evaluate(positions), stage).toEqual(before);
        }
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#s=ssh" });
      await page.locator("#quiz-list input").first().check();
      await step(page, 30);
      await page.locator('[data-act="edit"]').first().click();
      await page.locator("#lab-load").click();
      await page.locator("#lab-test").click();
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
        for (const el of document.querySelectorAll("main :is(pre, code, dt, legend, p, h1, h2, h3, dt, dd, li, button, summary, label, a, span, output, th, td, strong), .site-header a, .site-header button, .site-footer p")) {
          if (!el.offsetParent || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
          const fg = lum(parse(getComputedStyle(el).color));
          const bg = lum(background(el));
          const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
          if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
        }
        return out;
      });
      expect(low).toEqual([]);
      const page_bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(page_bg).toBe(scheme === "light" ? "rgb(242, 245, 246)" : "rgb(8, 16, 20)");
    });
  }
});
