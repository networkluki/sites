// Layout at phone, landscape-phone and desktop sizes in both languages: no sideways scrolling,
// 44 px targets, readable line lengths, the main views and their controls on one screen, nothing
// that moves while a slider is dragged, and enough contrast in light and dark.
import { expect, open, overflow, slide, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
];

function smallTargets(min) { // runs in the page
  const out = [];
  for (const el of document.querySelectorAll("a[href], button, input, select, summary")) {
    if (el.closest("p, .source-list") || !el.checkVisibility({ visibilityProperty: true }) || el.classList.contains("skip")) continue;
    const target = (el.type === "checkbox" || el.type === "radio") ? el.closest("label") : el; // a box counts with its label
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    const least = el.type === "range" && !matchMedia("(pointer: coarse)").matches ? 24 : min;
    if ((box.width < least - 0.5 && !el.closest(".related")) || (box.height < least - 0.5 && !el.closest(".related"))) out.push(`${el.tagName}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  return out;
}
function tooWide() { // runs in the page
  const out = [];
  for (const p of document.querySelectorAll("main p, main li:not(.card), main dd")) {
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table, .quiz, .ext, .axis") || p.matches(".then-time, .ruler-text")) continue;
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(75);
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    document.body.append(probe);
    const max = probe.getBoundingClientRect().width;
    probe.remove();
    if (p.getBoundingClientRect().width > max + 1) out.push(`${p.id || p.className || p.textContent.slice(0, 20)} ${Math.round(p.getBoundingClientRect().width)} > ${Math.round(max)}`);
  }
  return out;
}

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("fits: no sideways scrolling, big targets, readable lines, main views with their controls", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#quiz-list input").first().check();
        const top = (id) => page.locator(id).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        for (const [core, parts] of [["#tl", ["#jump", "#zoom-in", "#earlier", "#markers", "#bands"]], ["#then-core", ["#then-slider", "#then-prev", "#scene"]], ["#dino-core", ["#dino", "#dino2", "#dino-next", "#dino-stage"]], ["#tree-core", ["#leaf-a", "#leaf-b", "#tree-answer"]]]) {
          await top(core);
          for (const id of parts) await expect(page.locator(id), `${id} with ${core}`).toBeInViewport({ ratio: size.width === 320 ? 0.9 : 1 });
        }
        // Labels keep their text inside, in several windows.
        for (const unit of ["whole", "proterozoic", "paleozoic", "mesozoic", "cenozoic", "quaternary"]) {
          await page.locator("#jump").selectOption(unit);
          const bad = await page.evaluate(() => [...document.querySelectorAll(".marker")].filter((m) => { const box = m.getBoundingClientRect(); const stage = document.getElementById("stage").getBoundingClientRect(); return m.scrollWidth > m.clientWidth + 1 || box.left < stage.left - 1 || box.right > stage.right + 1; }).map((m) => m.textContent));
          expect(bad, unit).toEqual([]);
          const axis = await page.evaluate(() => { const b = [...document.querySelectorAll(".tick")].map((t) => t.getBoundingClientRect()); return b.some((x, i) => i && x.left < b[i - 1].right); });
          expect(axis, `axis labels overlap in ${unit}`).toBe(false);
        }
        await page.locator('[data-table="1"]').click();
        await page.evaluate(() => { for (const el of document.querySelectorAll("details")) el.open = true; });
        expect(await overflow(page)).toBe(0);
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
        await page.locator('#entry-rows [data-entry="ext-devonian"]').click();
        const box = await page.locator("#detail").boundingBox();
        expect(box.x >= 0 && box.x + box.width <= size.width && box.y >= 0 && box.y + box.height <= size.height).toBe(true);
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.locator("#detail").evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
      });
    });
  }
}

test.describe("steady controls", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" });
  test("the sliders stay where they are while they are dragged", async ({ page }) => {
    for (const lang of ["en", "sv"]) {
      await open(page, { lang });
      const y = (id) => page.locator(`#${id}`).evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));
      for (const [id, values] of [["day-slider", [0, 9000, 39960, 76980, 86340, 86400]], ["then-slider", [0, 100, 250, 400, 500, 700, 950, 1000]], ["half-slider", [0, 300, 600, 1000]]]) {
        const before = await y(id);
        for (const value of values) { await slide(page, id, value); expect(await y(id), `${id} at ${value}`).toBe(before); }
      }
      await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
    }
  });
});

for (const scheme of ["light", "dark"]) {
  test(`${scheme}: text has enough contrast with its background`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await open(page, { hash: "#v=table&p=human.fly" });
    await page.locator("#quiz-list input").first().check();
    await page.locator("#game-check").click();
    const scan = () => page.evaluate(() => {
      const parse = (value) => (value.match(/[\d.]+/g) ?? []).map(Number);
      const lum = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const back = (el) => { for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] > 0.9)) return c; } return [255, 255, 255]; };
      for (const el of document.querySelectorAll("details")) el.open = true;
      const out = [];
      for (const el of document.querySelectorAll("body *")) {
        if (!el.checkVisibility() || el.closest("svg, .sr-only, .skip, option") || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
        const [a, b] = [lum(parse(getComputedStyle(el).color)), lum(back(el))];
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (ratio < 4.5) out.push(`${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
      }
      return out;
    });
    expect(await scan()).toEqual([]);
    await page.locator('[data-table="0"]').click();
    await page.locator('[data-scale="true"]').click();
    expect(await scan()).toEqual([]);
  });
}
