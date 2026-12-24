// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the main
// picture and its controls on one screen without overlap, and nothing that moves while playing.
import { EXPERIMENTS } from "../senses.js";
import { JOURNEY_IDS } from "../journey.js";
import { fill } from "../format.js";
import { UI } from "../i18n.js";
import { PARTS } from "../parts.js";
import { expect, open, overflow, press, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];
const VIEWS = ["explore", "journey", "heart", "numbers", "senses", "game"];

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

// Runs in the page: text that spills out of its box, and blocks of the open view that overlap.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll(".lab :is(.btn, select, .stage-label, .slider label, .chart-title, .phase-list li, .readouts dd, .readouts dt, .stop-range, .reaction-pad, .card, .detail p, .detail dd), .page-nav a, .badge")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  // Controls must not lie on top of each other either.
  const controls = [...document.querySelectorAll(".lab :is(button, select, input, summary)")].filter((el) => el.offsetParent).map((el) => [el.id || el.textContent.trim().slice(0, 20), el.getBoundingClientRect()]);
  controls.forEach(([name, a], i) => {
    const under = controls.slice(i + 1).find(([, b]) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1);
    if (under) out.push(`${name} and ${under[0]} lie on each other`);
  });
  const blocks = [...document.querySelectorAll(".view:not([hidden]) > *")].map((el) => [el.id || el.className, el.getBoundingClientRect()]).filter(([name, b]) => name !== "sr-only" && b.width && b.height);
  for (let i = 0; i < blocks.length; i += 1) for (let j = i + 1; j < blocks.length; j += 1) {
    const [a, b] = [blocks[i][1], blocks[j][1]];
    if (!(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5)) out.push(`${blocks[i][0]} and ${blocks[j][0]} overlap`);
  }
  return out;
}

// Runs in the page: where things are, relative to the document.
function positions(selector) {
  return [...document.querySelectorAll(selector)].filter((el) => el.offsetParent).map((el) => {
    const box = el.getBoundingClientRect();
    return `${el.id || el.textContent.trim().slice(0, 20)}: ${Math.round(box.left + window.scrollX)},${Math.round(box.top + window.scrollY)}`;
  });
}

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big enough targets, readable line lengths and nothing cut off, in every view", async ({ page }) => {
        await open(page, { lang, hash: "#v=explore&l=muscles&p=quadriceps" });
        await page.locator("#quiz-list input").first().check();
        await page.evaluate(() => { for (const details of document.querySelectorAll("details")) details.open = true; });
        for (const [field, value] of [["age", "35"], ["height", "172"], ["weight", "6800"]]) await page.evaluate(([id, text]) => { const el = document.getElementById(id); el.value = text; el.dispatchEvent(new Event("input", { bubbles: true })); }, [`n-${field}`, value]);
        const look = async (what) => {
          expect(await overflow(page), `${what}: sideways scrolling`).toBe(0);
          expect(await page.evaluate(spills), what).toEqual([]);
          expect(await page.evaluate(smallTargets, 44), what).toEqual([]);
          expect(await page.evaluate(tooWide), what).toEqual([]);
        };
        const click = (selector) => page.evaluate((s) => document.querySelector(s).click(), selector);
        for (const view of VIEWS) {
          await click(`#views [data-view="${view}"]`);
          await look(view);
          if (view === "journey") for (const id of JOURNEY_IDS) { await click(`[data-journey="${id}"]`); await look(`journey ${id}`); }
          if (view === "senses") for (const id of EXPERIMENTS) { await click(`[data-experiment="${id}"]`); await look(`experiment ${id}`); }
          if (view === "game") {
            await page.locator("#ga-mode").selectOption("find");
            await press(page, "ga-hint");
            await look("game with choices");
            // The round is drawn by lot, so every name is tried in the narrow card.
            // The same goes for the clues and the answers, in both types of game: the card is not equally wide in them.
            const t = UI[lang];
            const texts = PARTS.flatMap((part) => {
              const { name, does } = part[lang];
              return [["ga-q", name], ["ga-clue", fill(t.gameClue, { does })], ["ga-feedback", fill(t.gameRight, { name })], ["ga-feedback", fill(t.gameWrongFind, { picked: name, name })]];
            });
            for (const mode of ["find", "name"]) {
              await page.locator("#ga-mode").selectOption(mode);
              const long = await page.evaluate((list) => list.filter(([id, text]) => {
                const el = document.getElementById(id);
                const before = el.textContent;
                el.textContent = text;
                const card = document.getElementById("ga-card");
                const wide = card.scrollWidth > card.clientWidth + 1 || document.documentElement.scrollWidth > document.documentElement.clientWidth;
                el.textContent = before;
                return wide;
              }).map(([id, text]) => `${id}: ${text}`), texts);
              expect(long, `texts too long for the card, ${mode}`).toEqual([]);
            }
          }
        }
      });

      // The smallest phone may scroll.
      if (size.width > 320) test("the main picture and its controls are on one screen", async ({ page }) => {
        await open(page, { lang });
        const see = async (view, ids) => {
          await page.locator(`#views [data-view="${view}"]`).click();
          await page.evaluate(() => { const el = document.getElementById(`view-${document.querySelector('#views [aria-pressed="true"]').dataset.view}`); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4); });
          for (const id of ids) await expect(page.locator(id), `${view}: ${id}`).toBeInViewport({ ratio: 1 });
        };
        await see("explore", ["#figure", "#layers", "#region", "#turn", "#combine"]);
        await see("journey", ["#jo-figure", "#journeys", "#jo-play", "#jo-step", "#jo-speed", "#jo-stop"]);
        await see("heart", ["#he-figure", "#monitor", "#he-play", "#he-step", "#he-speed", "#rate", "#stroke", "#phase-list"]);
        const stage = await page.locator("#he-stage").boundingBox();
        expect(stage.width > 150 && stage.height > 140).toBe(true);
        await see("game", ["#ga-figure", "#ga-q"]);
      });

      test("nothing moves while a journey or the heart goes on, or a slider is moved", async ({ page }) => {
        await open(page, { lang, hash: "#v=heart" });
        const controls = ".transport :is(button, select), .he-controls input, #he-presets button, #jo-stops button, #journeys button, h2";
        let before = await page.evaluate(positions, controls);
        expect(before.length).toBeGreaterThan(8);
        for (let i = 0; i < 10; i += 1) { await press(page, "he-step", 2); expect(await page.evaluate(positions, controls), `heart, step ${i}`).toEqual(before); }
        await page.locator("#rate").fill("200");
        await page.locator("#stroke").fill("150");
        expect(await page.evaluate(positions, controls), "sliders").toEqual(before);
        await page.locator('#views [data-view="journey"]').click();
        for (const id of JOURNEY_IDS) {
          await page.locator(`[data-journey="${id}"]`).click();
          before = await page.evaluate(positions, controls);
          for (let i = 0; i < 9; i += 1) { await press(page, "jo-step"); expect(await page.evaluate(positions, controls), `${id}, stop ${i}`).toEqual(before); }
        }
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#v=explore&p=femur" });
      await page.locator("#quiz-list input").first().check();
      await page.evaluate(() => { for (const details of document.querySelectorAll("details")) details.open = true; });
      for (const view of VIEWS) {
        await page.locator(`#views [data-view="${view}"]`).click();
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
            if (!el.offsetParent || el.closest(".paper, .ghost") || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
            const fg = lum(parse(getComputedStyle(el).color));
            const bg = lum(background(el));
            const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
            if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
          }
          return out;
        });
        expect(low, view).toEqual([]);
      }
    });
  }
});
