// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// picture and the main controls on one screen without overlap, and nothing that moves with a slider.
import { drawn, expect, open, overflow, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];

// Runs in the page: visible controls smaller than `min` px (the smoke test's rules).
function smallTargets(min) {
  const out = [];
  for (const el of document.querySelectorAll("a[href], button, input:not([type=hidden]), select, summary, [role=button]")) {
    if ((el.closest("p") && el.tagName === "A") || getComputedStyle(el).display === "inline" || !el.checkVisibility({ visibilityProperty: true }) || el.classList.contains("skip")) continue;
    // A checkbox counts with its label.
    const target = ["checkbox", "radio"].includes(el.type) && el.closest("label") ? el.closest("label") : el;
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
  const probe = document.createElement("span");
  probe.textContent = "0".repeat(75);
  document.body.append(probe);
  for (const p of document.querySelectorAll("main p, main li, main dd, .site-footer p")) {
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table")) continue;
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    if (p.getBoundingClientRect().width > probe.getBoundingClientRect().width + 1) out.push(`${p.tagName.toLowerCase()}.${p.className} ${Math.round(p.getBoundingClientRect().width)}`);
  }
  probe.remove();
  return out;
}
// Runs in the page: text that spills out of its box, and parts of the stage that overlap.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll(".btn, .sizes span, .tile, .tile-name, .readouts dd, .badge, .control label, .layer, .facts dd, .order-name, summary, h2, h3, h4")) {
    if (el.classList.contains("sr-only")) continue;
    if (el.offsetParent && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 25)}" ${el.scrollWidth} > ${el.clientWidth}`);
    if (el.matches(".btn, .sizes span") && el.offsetParent && el.scrollHeight > el.clientHeight + 1) out.push(`${el.textContent} is too high`);
  }
  const boxes = ["pickers", "stage", "item-bar", "controls", "about"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
  for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
    const [a, b] = [boxes[i][1], boxes[j][1]];
    if (!(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5)) out.push(`${boxes[i][0]} and ${boxes[j][0]} overlap`);
  }
  return out;
}
// Runs in the page: names in the pictures that run out of them.
function lostNames() {
  const out = [];
  for (const text of document.querySelectorAll("#stage text, #timeline text, #meet-chart text, #bite-chart text, #track-picture text")) {
    const [a, b] = [text.getBoundingClientRect(), text.ownerSVGElement.getBoundingClientRect()];
    if (a.left < b.left - 1 || a.right > b.right + 1 || a.bottom > b.bottom + 1) out.push(`${text.textContent} ${Math.round(a.left - b.left)}…${Math.round(a.right - b.right)}`);
  }
  return out;
}
// Runs in the page: where the controls are, relative to the document.
function positions() {
  const out = {};
  for (const el of document.querySelectorAll("#core button, #core select, #core input, .tool input, .tool button, .tool h3, #moment, #guess-size, #guess-go")) {
    const box = el.getBoundingClientRect();
    if (box.width || box.height) out[el.id || `${el.name ?? ""}${el.value ?? ""}${el.textContent.trim().slice(0, 30)}`] = [Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY - document.getElementById(el.closest(".tool, .game, #time, #core").id).getBoundingClientRect().top - window.scrollY), Math.round(box.height)];
  }
  return out;
}

for (const size of SIZES) for (const lang of ["en", "sv"]) {
  test.describe(`${size.width}×${size.height} ${lang}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

    test("no sideways scrolling, big enough targets, readable line lengths, nothing cut off", async ({ page }) => {
      await open(page, { lang });
      await page.locator("#quiz-list input").first().check();
      await page.evaluate(() => { for (const details of document.querySelectorAll("details")) details.open = true; });
      for (const id of ["raptors", "giants", "small", "hunters", "outsiders", "famous"]) {
        await page.locator("#ready").selectOption(id);
        expect(await overflow(page), `${id}: sideways scrolling`).toBe(0);
        expect(await page.evaluate(spills), id).toEqual([]);
        expect(await page.evaluate(lostNames), id).toEqual([]);
      }
      // The longest names, the two pictures of one animal, a full stage and a notice.
      for (const hash of ["#s=carcharodontosaurus,pachycephalosaurus,heterodontosaurus,therizinosaurus", "#s=tyrannosaurus.o", "#s=human,car,bus,chicken,ostrich,microraptor,anchiornis,mosasaurus,edmontosaurus,styracosaurus&size=high&h=220"]) {
        await page.evaluate((h) => { window.location.hash = h; }, hash);
        await expect(page.locator("#notice")).toBeVisible();
        await expect(page.locator("#stage .item")).toHaveCount(hash.split("&")[0].split(",").length);
        expect(await overflow(page), hash).toBe(0);
        expect(await page.evaluate(spills), hash).toEqual([]);
        expect(await page.evaluate(lostNames), hash).toEqual([]);
      }
      expect(await page.evaluate(smallTargets, 44)).toEqual([]);
      expect(await page.evaluate(tooWide)).toEqual([]);
    });

    test("the picture and the main controls are on one screen", async ({ page }) => {
      await open(page, { lang });
      await page.locator("#core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
      const stage = await page.locator("#stage").boundingBox();
      expect(stage.width).toBeGreaterThan(Math.min(size.width, 1160) * 0.45);
      expect(stage.height).toBeGreaterThan(180);
      const ids = ["stage", "pick", "add", "ready", "chosen", "left", "right", "turn", "remove", "zoom", "human", "fit", "near", "pan-left", "pan-right", "feathers", "share"];
      for (const id of ids) await expect(page.locator(`#${id}`), id).toBeInViewport({ ratio: 1 });
      await expect(page.locator("#sizes label").last()).toBeInViewport({ ratio: 1 });
      expect((await drawn(page, "tyrannosaurus")).width).toBeGreaterThan(stage.width * 0.25);
    });

    test("nothing moves when a slider is moved", async ({ page }) => {
      await open(page, { lang });
      const before = await page.evaluate(positions);
      expect(Object.keys(before).length).toBeGreaterThan(40);
      for (const [id, value] of [["zoom", "100"], ["zoom", "35"], ["zoom", "0"], ["human", "80"], ["human", "220"], ["moment", "66"], ["moment", "125"], ["moment", "240"], ["foot", "5"], ["foot", "100"], ["stride", "900"], ["stride", "20"], ["girth", "20"], ["girth", "1600"], ["guess-size", "0"], ["guess-size", "1000"]]) {
        await page.locator(`#${id}`).fill(value);
        const now = await page.evaluate(positions);
        // Below a slider the text may need another line; the slider itself and all above it stay.
        for (const key of [id, "zoom", "human", "foot", "stride", "girth", "guess-size", "moment", "share", "add"]) expect(now[key], `${key} after ${id} ${value}`).toEqual(before[key]);
      }
    });
  });
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text and drawings have enough contrast with their background`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#s=human,spinosaurus,diplodocus,stegosaurus,triceratops,maiasaura,mosasaurus" });
      await page.locator("#quiz-list input").first().check();
      await page.evaluate(() => { for (const details of document.querySelectorAll("details")) details.open = true; });
      const low = await page.evaluate(() => {
        const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        // Any colour the browser can write, as red, green and blue.
        const parse = (value) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = value; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
        const lum = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
        const background = (el) => {
          for (let node = el; node; node = node.parentElement) { const c = parse(getComputedStyle(node).backgroundColor); if (c[3] > 230) return c; }
          return [255, 255, 255];
        };
        const out = [];
        for (const el of document.querySelectorAll("main :is(p, h1, h2, h3, h4, dt, dd, li, button, summary, label, legend, a, span, output, th, td, strong), .site-header a, .site-header button, .site-footer p")) {
          if (!el.offsetParent || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
          const r = ratio(parse(getComputedStyle(el).color), background(el));
          if (r < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${r.toFixed(2)}`);
        }
        const fill = (selector) => parse(getComputedStyle(document.querySelector(selector)).fill);
        const [sky, soil] = [fill("#stage .sky"), fill("#stage .soil")];
        for (const g of document.querySelectorAll("#stage .item .figure-body")) {
          const r = ratio(parse(getComputedStyle(g.querySelector(".body")).fill), sky);
          if (r < 3) out.push(`${g.getAttribute("class")} against the sky ${r.toFixed(2)}`);
        }
        if (ratio(fill("#stage .name"), soil) < 4.5) out.push("names on the ground");
        if (ratio(fill("#stage .grid-text"), sky) < 4.5) out.push("figures in the sky");
        return out;
      });
      expect(low).toEqual([]);
    });
  }
});
