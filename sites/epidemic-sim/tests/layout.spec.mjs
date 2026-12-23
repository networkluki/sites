// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// picture and the measures on one screen without overlap, and nothing that moves while it plays.
import { SETUPS } from "../settings.js";
import { expect, open, overflow, slide, step, test } from "./helpers.mjs";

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
  for (const el of document.querySelectorAll("#sim .btn, #sim select, .counts li, .readouts dd, .readouts dt, .stage-label, .slider label, .check, .dayline, .histogram th, .number")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  const boxes = ["setups", "stages", "transport", "status", "measures"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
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
  for (const el of document.querySelectorAll("#sim button, #sim select, #sim input, #sim h3, #data figcaption, summary, h2")) {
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

      test("no sideways scrolling, big enough targets, readable line lengths, nothing cut off, in every kind of town", async ({ page }) => {
        await open(page, { lang, hash: "#n=600&f=10" });
        await page.locator("#quiz-list input").first().check();
        await page.evaluate(() => {
          for (const details of document.querySelectorAll("details")) details.open = true;
        });
        for (const setup of SETUPS) {
          await page.locator(`[data-setup="${setup}"]`).click();
          for (const days of [0, 35, 200]) {
            await step(page, days);
            expect(await overflow(page), `${setup}, ${days}: sideways scrolling`).toBe(0);
            expect(await page.evaluate(spills), `${setup}, ${days}`).toEqual([]);
          }
          expect(await page.evaluate(smallTargets, 44), setup).toEqual([]);
        }
        await slide(page, "masks", 50);
        await page.locator("#people").selectOption("200");
        await page.locator("#runs-go").click();
        await expect(page.locator("#runs-text-without")).toBeVisible({ timeout: 25000 });
        expect(await overflow(page), "with the histogram").toBe(0);
        expect(await page.evaluate(spills)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
      });

      test("the picture, Play and the first measures are on one screen; both pictures in compare mode", async ({ page }) => {
        await open(page, { lang });
        const place = () => page.locator("#sim-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        await place();
        const stage = await page.locator("#stage").boundingBox();
        expect(stage.width).toBeGreaterThan(Math.min(size.width, 1160) * 0.45);
        expect(stage.height).toBeGreaterThan(140);
        const small = size.width === 320;
        const ids = ["#view", "#play", "#step", "#restart", "#speed", "#counts", "#set-coverage", ...(small ? [] : ["#set-isolation", "#set-masks", "#close-school"])];
        for (const id of ids) await expect(page.locator(id), id).toBeInViewport({ ratio: 0.99 });
        const before = (await page.locator("#compare").boundingBox()).y;
        if (size.width !== 320) {
          await page.locator("#compare").check();
          expect(Math.abs((await page.locator("#compare").boundingBox()).y - before), "the box stays under the finger").toBeLessThan(2);
        } else await page.locator("#compare").check();
        await place();
        for (const id of ["#view", "#view-ref", "#play"]) await expect(page.locator(id), id).toBeInViewport({ ratio: 0.99 });
        const [a, b] = [await page.locator("#stage").boundingBox(), await page.locator("#stage-ref").boundingBox()];
        expect(Math.abs(a.width - b.width)).toBeLessThan(1);
        expect(Math.abs(a.height - b.height)).toBeLessThan(1);
        expect(size.width < 704 ? a.x === b.x : a.y === b.y, "stacked on phones, side by side elsewhere").toBe(true);
        await step(page, 200);
        expect(await overflow(page)).toBe(0);
        expect(await page.evaluate(spills)).toEqual([]);
      });

      test("nothing moves while it plays, or when a slider or a switch is used", async ({ page }) => {
        await open(page, { lang });
        const before = await page.evaluate(positions);
        expect(Object.keys(before).length).toBeGreaterThan(30);
        await slide(page, "coverage", 100);
        await slide(page, "chance", 5.5);
        await slide(page, "masks", 80);
        await page.locator("#close-school").check();
        expect(await page.evaluate(positions), "measures").toEqual(before);
        await page.locator("#clear").click();
        await step(page, 25);
        expect(await page.evaluate(positions), "after 25 days").toEqual(before);
        await step(page, 200);
        expect(await page.evaluate(positions), "when it is over").toEqual(before);
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#v=masks:30&cmp=1" });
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
          if (!el.offsetParent || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
          const fg = lum(parse(getComputedStyle(el).color));
          const bg = lum(background(el));
          const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
          if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
        }
        return out;
      });
      expect(low).toEqual([]);
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(scheme === "light" ? "rgb(243, 245, 246)" : "rgb(12, 17, 22)");
      // The states can be told from the ground they stand on (3:1), and from each other by shape as well.
      const states = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const get = (name) => lum(style.getPropertyValue(name).trim());
        return [..."seirvd"].flatMap((k) => ["--home", "--building", "--ground"].map((g) => [k + g, (Math.max(get(`--state-${k}`), get(g)) + 0.05) / (Math.min(get(`--state-${k}`), get(g)) + 0.05)])).filter(([, ratio]) => ratio < 3);
      });
      expect(states).toEqual([]);
    });
  }
});
