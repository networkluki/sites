// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// stages, the console and the buttons on one screen, and nothing that moves while the boot plays.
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
    if (!p.offsetParent || ![...p.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()) || p.closest("table, .screen")) continue; // the console is output, not running text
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

// Runs in the page: text that is cut off or spills out of its box.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll("main .btn, .stage, .stage-name, #sim-core select, .line, .code, .unit-row, .unit-name, .unit-result, .level, .defence, .check, .page-nav a, .fields code, .unit-lines code, .plan, .result")) {
    if (!el.offsetParent || getComputedStyle(el).display === "inline") continue;
    // A select shows an ellipsis when it must; it only has to stay inside its column.
    if (el.tagName !== "SELECT" && el.scrollWidth > el.clientWidth + 1) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 30)}" ${el.scrollWidth} > ${el.clientWidth}`);
    const box = el.getBoundingClientRect();
    if (box.right > document.documentElement.clientWidth + 1) out.push(`${el.className} outside`);
  }
  const boxes = ["strip", "screen", "transport", "setup", "info"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
  for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
    const [a, b] = [boxes[i][1], boxes[j][1]];
    if (!(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5)) out.push(`${boxes[i][0]} and ${boxes[j][0]} overlap`);
  }
  // Text in the picture stays inside its box.
  for (const node of document.querySelectorAll("#graph .node")) {
    const rect = node.querySelector("rect").getBoundingClientRect();
    for (const text of node.querySelectorAll("text")) if (text.getBoundingClientRect().width > rect.width - 2) out.push(`graph: ${text.textContent}`);
  }
  return out;
}

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big enough targets, readable lines, nothing cut off", async ({ page }) => {
        await open(page, { lang, hash: "#d=arch&l=uki&luks=1&st=raid&f=rootuuid" });
        await page.locator("#quiz-list input").first().check();
        await page.locator('[data-start="survive"]').click();
        const unfold = () => page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
        for (const [preset, fault, sample] of [["cycle", "raid", "risky"], ["web", "fullboot", "space"], ["failure", "sbmodule", "nfs"]]) {
          await page.locator("#preset").selectOption(preset);
          await page.locator('#timeline [data-unit="app.service"]').click();
          await page.locator("#fault").selectOption(fault);
          await page.locator("#fstab-sample").selectOption(sample);
          await page.locator("#to-end").click();
          await unfold();
          expect(await overflow(page), "sideways scrolling").toBe(0);
          expect(await page.evaluate(spills), fault).toEqual([]);
          expect(await page.evaluate(smallTargets, 44), fault).toEqual([]);
          expect(await page.evaluate(tooWide), fault).toEqual([]);
        }
      });

      test("stages, console and buttons are on one screen, and nothing moves while the boot plays", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#fault").selectOption("fstab");
        await page.locator("#restart").click();
        await page.locator("#sim-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        const ids = ["#strip", "#screen", "#play", "#step", "#next-stage", "#to-end", "#restart", "#speed"];
        for (const id of ids) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        expect((await page.locator("#console").boundingBox()).height).toBeGreaterThan(110);
        const place = () => page.evaluate(() => [...document.querySelectorAll(".stage, #screen, #result, #transport > *, #setup select, #setup input")].map((el) => {
          const box = el.getBoundingClientRect();
          return [el.id || el.className, Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height)].join(" ");
        }));
        const before = await place();
        // By key: at the end the button is marked as having nothing more to do.
        for (let i = 0; i < 8; i += 1) {
          await page.keyboard.press("n");
          expect(await place()).toEqual(before);
        }
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#f=fstab&u=cycle&sec=sb,luks" });
      await page.locator("#to-end").click();
      await page.locator("#quiz-list input").first().check();
      await page.locator("#unit-text").fill("# a.service\nx");
      await expect(page.locator("#unit-errors li")).not.toHaveCount(0);
      await page.locator("#fstab-line").fill("x");
      await expect(page.locator(".bad-line")).toHaveCount(1);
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
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(scheme === "light" ? "rgb(244, 243, 238)" : "rgb(9, 12, 24)");
    });
  }
});
