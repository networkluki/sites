// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything unfolded: no
// sideways scrolling, 44 px targets, running text no wider than 75 characters, the walls and both panes on one
// screen, nothing cut off, and nothing that moves when a wall goes up or down.
import { runLimits } from "../limits.js";
import { FIREWALLS } from "../net.js";
import { VIEWS, WALLS } from "../walls.js";
import { expect, explain, open, overflow, step, test } from "./helpers.mjs";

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
    if (box.width < min - 0.5 || box.height < min - 0.5) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  return out;
}

// Runs in the page: visible running text wider than 75 characters of its own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p, main li, main dd, .site-footer p")) {
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table")) continue;
    if (p.matches("li") && ![...p.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue; // only a box around other boxes
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(75);
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    document.body.append(probe);
    const max = probe.getBoundingClientRect().width;
    probe.remove();
    const width = p.getBoundingClientRect().width;
    if (width > max + 1) out.push(`${p.tagName.toLowerCase()}.${p.className} "${p.textContent.trim().slice(0, 20)}" ${Math.round(width)} > ${Math.round(max)}`);
  }
  return out;
}

// Runs in the page: text that spills out of its box, and parts of the builder that overlap.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll("#main .btn, .wall, .view, .pane, .code, .commands code, .box, .layer, .step, .finding, .risk, .verdict, .meter dd, .questions li, .who li, .compare td, .page-nav a")) {
    if (!el.offsetParent || getComputedStyle(el).display === "inline") continue;
    if (el.scrollWidth > el.clientWidth + 1) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
    if (el.matches(".wall, .view, .box, .btn") && el.scrollHeight > el.clientHeight + 1) out.push(`${el.id || el.className} "${el.textContent.trim().slice(0, 20)}": ${el.scrollHeight} px of text in ${el.clientHeight}`);
  }
  // No name on a button of the builder or in a box of the way is cut in the middle of a word.
  for (const el of document.querySelectorAll(".box-name, .wall, .view, #presets .btn")) {
    const box = el.matches(".box-name") ? el.parentElement : el;
    const words = document.createRange();
    el.style.setProperty("overflow-wrap", "normal");
    words.selectNodeContents(el);
    const style = getComputedStyle(box);
    if (words.getBoundingClientRect().width > box.clientWidth - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd) + 0.5) out.push(`"${el.textContent}" is cut in a word`);
    el.style.removeProperty("overflow-wrap");
  }
  // A short flag is never broken over two lines.
  for (const el of document.querySelectorAll(".flag")) if (el.getClientRects().length > 1) out.push(`flag ${el.textContent} is broken`);
  // Stacked texts take the place of the highest one, not of all of them.
  for (const el of document.querySelectorAll(".variants")) if (el.clientHeight > Math.max(...[...el.children].map((child) => child.offsetHeight + 24))) out.push(`#${el.id}: ${el.clientHeight} px high`);
  const boxes = ["presets", "walls", "views", "panes", "about"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const [a, b] = [boxes[i][1], boxes[j][1]];
      if (!(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5)) out.push(`${boxes[i][0]} and ${boxes[j][0]} overlap`);
    }
  }
  return out;
}
// Runs in the page: where the controls are, relative to the document.
function positions(selector) {
  return [...document.querySelectorAll(selector)].map((el) => {
    const box = el.getBoundingClientRect();
    return [el.id || el.dataset.q || el.textContent.trim().slice(0, 30), Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY), Math.round(box.height)].join(" ");
  });
}

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big enough targets, readable line lengths, nothing cut off", async ({ page }) => {
        await open(page, { lang, hash: "#w=11111111111&r=stages" });
        await page.locator("#quiz-list input").first().check();
        await page.locator("#do-build").click();
        await page.locator('[data-op="change"]').click();
        for (const line of ["risky", "good", "web"]) {
          await page.locator("#run-example").selectOption(line);
          await page.evaluate(() => {
            for (const details of document.querySelectorAll("details")) details.open = true;
          });
          expect(await overflow(page), `${line}: sideways scrolling`).toBe(0);
          expect(await page.evaluate(spills), line).toEqual([]);
        }
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
        for (const fw of FIREWALLS) for (const backend of ["iptables", "nftables"]) {
          await page.locator("#fw").selectOption(fw);
          await page.locator("#backend").selectOption(backend);
          expect(await overflow(page), `${fw} ${backend}`).toBe(0);
        }
        await page.locator("#run-line").fill(`docker run --name ${"x".repeat(300)} --${"y".repeat(200)} -v /${"z".repeat(200)}:/a web:1`);
        await page.locator("#run-go").click();
        expect(await overflow(page), "a line with very long words").toBe(0);
        expect(await page.evaluate(spills), "a line with very long words").toEqual([]);
      });

      test("the walls and both panes are on one screen, and nothing moves when walls and views change", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#sim-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        const seen = size.height >= 800 || size.height === 390 ? ["#presets", "#walls", "#views", "#inside", "#host"] : ["#presets", "#walls", "#views", "#inside"];
        for (const id of seen) await expect(page.locator(id), id).toBeInViewport({ ratio: 0.99 });
        const selector = "#sim-core button, #sim-core h3, #questions li, #commands > summary, .page-nav a, #layers-title";
        const before = await page.evaluate(positions, selector);
        expect(before.length).toBeGreaterThan(40);
        const cut = [];
        const look = async (what) => {
          expect(await page.evaluate(positions, selector), what).toEqual(before);
          // The panes are high enough for every view: nothing is hidden below the edge.
          cut.push(...(await page.evaluate((name) => ["inside", "host"].filter((id) => document.getElementById(id).scrollHeight > document.getElementById(id).clientHeight + 1).map((id) => `${name} ${id}`), what)));
        };
        const wide = [];
        const answersFit = async (what) => wide.push(...(await page.evaluate((name) => [...document.querySelectorAll(".q-answer")].filter((el) => el.scrollWidth > el.clientWidth).map((el) => `${name}: ${el.textContent}`), what)));
        await answersFit("no walls");
        for (const id of WALLS) {
          await page.locator(`#wall-${id}`).click();
          await look(`${id} up`);
          await answersFit(`${id} up`);
        }
        expect(wide, "every answer fits in its column").toEqual([]);
        for (const view of VIEWS) {
          await page.locator(`[data-view="${view}"]`).click();
          await look(view);
        }
        await page.locator("#preset-none").click();
        for (const view of VIEWS) {
          await page.locator(`[data-view="${view}"]`).click();
          await look(`${view} without walls`);
        }
        if (size.width >= 390) expect(cut).toEqual([]);
      });

      test("nothing moves while the limits run", async ({ page }) => {
        await open(page, { lang });
        const selector = "#limits :is(button, select, dt, h3), #risks-title";
        for (const [load, memory, pids] of [["leak", "128", "100"], ["leak", "0", "0"], ["spin", "128", "100"], ["bomb", "64", "500"], ["bomb", "0", "0"]]) {
          await page.locator("#load").selectOption(load);
          await page.locator("#memory").selectOption(memory);
          await page.locator("#pids").selectOption(pids);
          const before = await page.evaluate(positions, selector);
          const steps = Math.min(60, runLimits({ load, memory: Number(memory), cpu: 0.5, pids: Number(pids) }, 300).step);
          for (const n of [1, 5, steps - 6]) {
            await step(page, Math.max(0, n));
            expect(await page.evaluate(positions, selector), `${load} ${memory} ${pids}`).toEqual(before);
          }
        }
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#w=11001100000&fw=input&r=secret" });
      await page.locator("#quiz-list input").first().check();
      await page.locator("#do-build").click();
      await page.locator('[data-op="delete"]').click();
      await page.locator("#commands > summary").click();
      await explain(page, "docker run --privileged --read-only -p 80:80 --nope web");
      await step(page, 10);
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
        for (const el of document.querySelectorAll("main :is(pre, code, dt, legend, p, h1, h2, h3, h4, dt, dd, li, button, summary, label, a, span, output, th, td, strong), .site-header a, .site-header button, .site-footer p")) {
          if (!el.offsetParent || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
          const fg = lum(parse(getComputedStyle(el).color));
          const bg = lum(background(el));
          const see = Number(getComputedStyle(el).opacity);
          const ratio = ((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)) * (see < 1 ? see ** 2 : 1);
          if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
        }
        return out;
      });
      expect(low).toEqual([]);
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(scheme === "light" ? "rgb(243, 244, 248)" : "rgb(11, 14, 24)");
    });
  }
});
