// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// simulator and its controls on one screen without overlap, and nothing that moves when the epoch changes.
import { EPOCH_IDS } from "../epochs.js";
import { expect, open, overflow, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 768, height: 1024, touch: true },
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
  const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]";
  for (const el of document.querySelectorAll(controls)) {
    if (el.closest("p") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    // A checkbox counts with its label.
    const target = el.type === "checkbox" && el.closest("label") ? el.closest("label") : el;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (box.width < min - 0.5 || box.height < min - 0.5) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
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
  for (const el of document.querySelectorAll("#transport .btn, #transport select, #speed-now, .readouts dd, .readouts dt, .chip, .badge, .stage-badge, .stage-note")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  const stage = document.getElementById("stage").getBoundingClientRect();
  for (const el of document.querySelectorAll(".stage-badge, .stage-note")) {
    if (el.hidden) continue;
    const box = el.getBoundingClientRect();
    if (box.left < stage.left - 0.5 || box.right > stage.right + 0.5 || box.top < stage.top - 0.5 || box.bottom > stage.bottom + 0.5) out.push(`${el.className} outside the picture`);
  }
  const labels = [...document.querySelectorAll(".tick-label")].filter((el) => getComputedStyle(el).display !== "none").map((el) => el.getBoundingClientRect());
  labels.sort((a, b) => a.left - b.left);
  for (let i = 1; i < labels.length; i += 1) if (labels[i].left < labels[i - 1].right + 2) out.push(`tick labels ${i - 1} and ${i} overlap`);
  const scrub = document.getElementById("scrub").getBoundingClientRect();
  for (const box of labels) if (box.left < scrub.left - 1 || box.right > scrub.right + 1) out.push("a tick label is outside the slider");
  return out;
}

// Runs in the page: where the controls are, relative to the document.
function positions() {
  const out = {};
  for (const el of document.querySelectorAll("#transport button, #transport select, #time, [data-jump], .check, summary, #story-link, #sources li")) {
    const box = el.getBoundingClientRect();
    if (!box.width && !box.height) continue;
    out[el.id || el.dataset.jump || el.textContent.trim().slice(0, 30)] = [Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY), Math.round(box.width), Math.round(box.height)];
  }
  return out;
}

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch });

      test("no sideways scrolling, big enough targets, readable line lengths, nothing cut off", async ({ page }) => {
        await open(page, { lang, hash: "#t=-20" });
        await page.evaluate(() => {
          for (const details of document.querySelectorAll("details")) details.open = true;
        });
        for (const id of ["soup", "plasma", "recombination", "darkAges", "firstStars", "galaxies", "today"]) {
          await page.locator(`[data-jump="${id}"]`).click();
          expect(await overflow(page), `${id}: sideways scrolling`).toBe(0);
          expect(await page.evaluate(spills), id).toEqual([]);
        }
        // 44 px everywhere, also with a mouse: the transport is the point of the page.
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
        // The table scrolls inside its own box.
        const wrap = await page.locator("#table-wrap").evaluate((el) => ({ box: el.getBoundingClientRect().right, view: document.documentElement.clientWidth }));
        expect(wrap.box).toBeLessThanOrEqual(wrap.view);
      });

      test("the picture, the slider, the numbers and the buttons do not overlap", async ({ page }) => {
        await open(page, { lang, hash: "#t=10.5" });
        await page.locator("#sim-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        const boxes = await page.evaluate(() => Object.fromEntries(["stage", "scrub", "hud", "transport", "sim-core"].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return [id, { left: b.left, right: b.right, top: b.top, bottom: b.bottom }]; })));
        const names = ["stage", "scrub", "hud", "transport"];
        for (let i = 0; i < names.length; i += 1) {
          for (let j = i + 1; j < names.length; j += 1) {
            const a = boxes[names[i]];
            const b = boxes[names[j]];
            const apart = a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
            expect(apart, `${names[i]} and ${names[j]} overlap`).toBe(true);
          }
        }
        // Buttons inside the transport do not overlap each other either.
        const overlapping = await page.evaluate(() => {
          const list = [...document.querySelectorAll("#transport button, #transport select, #speed-now, #play-state")].map((el) => ({ id: el.id, box: el.getBoundingClientRect() }));
          const out = [];
          for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
            const a = list[i].box;
            const b = list[j].box;
            if (!(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5)) out.push(`${list[i].id}/${list[j].id}`);
          }
          return out;
        });
        expect(overlapping).toEqual([]);
        const stage = boxes.stage;
        expect(stage.right - stage.left).toBeGreaterThan(Math.min(size.width, 1216) * 0.4);
        expect(stage.bottom - stage.top).toBeGreaterThan(150);
        if (size.width === 390 || size.width === 844 || size.width >= 1280) {
          // One screen: everything from the top of the picture to the last button.
          expect(boxes["sim-core"].top).toBeGreaterThanOrEqual(0);
          expect(boxes["sim-core"].bottom, "the simulator and its controls fit on one screen").toBeLessThanOrEqual(size.height);
          for (const id of ["play", "restart", "prev-epoch", "next-epoch", "step-back", "step-forward", "slower", "faster", "speed", "time", "view"]) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 1 });
        }
      });

      test("nothing moves when the epoch, the speed or the playing state changes", async ({ page }) => {
        await open(page, { lang });
        await page.evaluate(() => {
          for (const details of document.querySelectorAll("details")) details.open = true;
        });
        const before = await page.evaluate(positions);
        expect(Object.keys(before).length).toBeGreaterThan(30);
        for (const id of EPOCH_IDS) {
          await page.locator(`[data-jump="${id}"]`).click();
          await expect(page.locator(`[data-jump="${id}"]`)).toHaveAttribute("aria-current", "true");
          expect(await page.evaluate(positions), id).toEqual(before);
        }
        for (const speed of ["0.25", "8"]) {
          await page.locator("#speed").selectOption(speed);
          expect(await page.evaluate(positions), speed).toEqual(before);
        }
        await page.locator("#restart").click();
        expect(await page.evaluate(positions), "start").toEqual(before);
        await page.locator("#speed").selectOption("0.1");
        await page.locator("#play").click();
        await expect(page.locator("html")).toHaveAttribute("data-playing", "true");
        expect(await page.evaluate(positions), "playing").toEqual(before);
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background, and the picture stays dark`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, { hash: "#t=-20" });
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
          if (!el.offsetParent || el.closest(".stage") || el.closest(".off") || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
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
      expect(await page.locator("#stage").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(5, 6, 15)");
    });
  }
});
