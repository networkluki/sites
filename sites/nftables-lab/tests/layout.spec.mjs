// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the rules, the
// verdict and the controls on one screen, and nothing that moves while the reader types or picks packets.
import { EXAMPLE_IDS } from "../examples.js";
import { PACKET_IDS } from "../packets.js";
import { expect, open, overflow, settled, test, write } from "./helpers.mjs";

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
    if (el.closest("p") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip") || el.classList.contains("sr-only")) continue;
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
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table") || p.matches(".card")) continue; // a card holds its own paragraphs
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

// Runs in the page: text that spills out of its box, and parts of the lab that overlap.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll("#main .btn, .check, .hops li, .legend, .step-body, .finding, .test, .challenge, .packet-form .stack, .editor, .verdict")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  const boxes = ["picks", "editor", "state", "verdict", "actions", "hops"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]).filter(([, box]) => box.height > 0);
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
  for (const el of document.querySelectorAll("#lab button, #lab select, #lab textarea, #lab .check, #editor, #verdict, .page-nav a, #problems-title")) {
    if (el.closest("#toast")) continue;
    const box = el.getBoundingClientRect();
    out[el.id || el.textContent.trim().slice(0, 30)] = [Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY), Math.round(box.width), Math.round(box.height)];
  }
  return out;
}
// Runs in the page: text with less than 4.5:1 against what is behind it.
function contrast() {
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
  for (const el of document.querySelectorAll("main :is(pre, textarea, code, dt, legend, p, h1, h2, h3, dt, dd, li, button, summary, label, a, span, output, th, td, strong), .site-header a, .site-header button, .site-footer p")) {
    if (!el.offsetParent || el.disabled || (el.tagName !== "TEXTAREA" && ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()))) continue;
    const fg = lum(parse(getComputedStyle(el).color));
    const bg = lum(background(el));
    const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
  }
  return out;
}
const unfold = (page) =>
  page.evaluate(() => {
    for (const details of document.querySelectorAll("details")) details.open = true;
  });

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big enough targets, readable line lengths, nothing cut off, for every example", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#quiz-list input").first().check();
        await page.locator("#add-standard").click();
        for (const example of EXAMPLE_IDS) {
          await page.locator("#example").selectOption(example);
          await settled(page);
          await unfold(page);
          expect(await overflow(page), `${example}: sideways scrolling`).toBe(0);
          expect(await page.evaluate(spills), example).toEqual([]);
        }
        // The longest names that nft takes, in the trace, the review, the comparison and the commands.
        const name = "a".repeat(255);
        await write(page, `table inet ${name} {\n\tset ${name} {\n\t\ttype ipv4_addr\n\t}\n\n\tchain ${name} {\n\t\tip saddr @${name} accept\n\t}\n\n\tchain b {\n\t}\n\n\tchain input {\n\t\ttype filter hook input priority 0; policy accept;\n\t\tjump ${name}\n\t}\n}\n`);
        await page.locator("#old-example").selectOption("web");
        await settled(page);
        await unfold(page);
        expect(await overflow(page), "long names: sideways scrolling").toBe(0);
        await page.locator("#example").selectOption("router");
        await page.locator("#old-example").selectOption("order");
        await page.locator("#compare-run").click();
        await expect(page.locator("#change-list li").first()).toBeVisible();
        expect(await overflow(page)).toBe(0);
        expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        expect(await page.evaluate(tooWide)).toEqual([]);
      });

      test("the rules, the verdict and the controls are on one screen, and nothing moves while the reader works", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#lab-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
        for (const id of ["#editor", "#verdict", "#save-test", "#reply", "#share", ...(size.height > 700 || size.height === 390 ? ["#example", "#preset", "#state"] : [])]) await expect(page.locator(id)).toBeInViewport({ ratio: 0.99 });
        const editor = await page.locator("#editor").boundingBox();
        expect(editor.width).toBeGreaterThan(Math.min(size.width, 1216) * 0.5);
        const before = await page.evaluate(positions);
        expect(Object.keys(before).length).toBeGreaterThan(20);
        for (const preset of PACKET_IDS) {
          await page.locator("#preset").selectOption(preset);
          expect(await page.evaluate(positions), preset).toEqual(before);
        }
        for (const text of ["", "table", "table inet t {\n\tchain c {\n\t\ttype filter hook input priority 0; policy drop;\n\t\tct expiration 5 accept\n\t\tosf name \"Linux\" drop\n\t}\n}\n"]) {
          await write(page, text);
          expect(await page.evaluate(positions), JSON.stringify(text)).toEqual(before);
        }
      });
    });
  }
}

test("line numbers, coloured lines and text stay in step while the text scrolls", async ({ page }) => {
  await open(page);
  const long = `table inet t {\n\tchain c {\n\t\ttype filter hook input priority 0; policy drop;\n${Array.from({ length: 900 }, (_, i) => `\t\ttcp dport ${i + 1} accept`).join("\n")}\n\t}\n}\n`;
  await write(page, long);
  const check = () =>
    page.evaluate(() => {
      const source = document.getElementById("source");
      const line = Number.parseFloat(getComputedStyle(source).lineHeight);
      const top = source.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(source).paddingTop) - source.scrollTop;
      const rows = [...document.querySelectorAll("#gutter .ln")];
      const bands = [...document.querySelectorAll("#bands .band")];
      let worst = 0;
      rows.forEach((row, i) => {
        const n = Number(row.querySelector(".no").textContent);
        worst = Math.max(worst, Math.abs(row.getBoundingClientRect().top - (top + (n - 1) * line)), Math.abs(bands[i].getBoundingClientRect().top - row.getBoundingClientRect().top));
      });
      return { worst, drawn: rows.length, first: Number(rows[0].querySelector(".no").textContent), hit: document.querySelector('#gutter .ln[data-mark="accept"] .no')?.textContent ?? null };
    });
  const start = await check();
  expect(start.worst).toBeLessThan(1.01);
  expect(start.drawn).toBeLessThan(60);
  // Line 446 opens port 443: picking the packet scrolls there by itself.
  await page.locator("#preset").selectOption("http");
  await page.locator("#preset").selectOption("https");
  await expect.poll(async () => (await check()).hit).toBe("446");
  const mid = await check();
  expect(mid.worst).toBeLessThan(1.01);
  expect(mid.first).toBeGreaterThan(400);
  expect(mid.drawn).toBeLessThan(60);
});

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page);
      await page.locator("#quiz-list input").first().check();
      await page.locator("#add-standard").click();
      await unfold(page);
      const low = [];
      for (const example of ["lockout", "unknown", "broken", "router"]) {
        await page.locator("#example").selectOption(example);
        await settled(page);
        low.push(...(await page.evaluate(contrast)));
      }
      expect(low).toEqual([]);
      const back = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(back).toBe(scheme === "light" ? "rgb(242, 245, 246)" : "rgb(8, 16, 20)");
    });
  }
});
