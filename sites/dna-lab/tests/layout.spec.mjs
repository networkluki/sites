// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// picture and the first controls on one screen without overlap, and nothing that moves under a finger.
import { GROUPS, SCENES, TIMED, groupOf } from "../settings.js";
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

// Runs in the page: text that is cut off or spills out of its box in the lab, and parts on top of each other.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll("#lab .btn, #lab select, #readouts dd, #readouts dt, #panel label, #panel legend")) {
    if (!el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  const boxes = ["scenes", "subs", "stages", "transport", "look", "panel"].filter((id) => !document.getElementById(id).hidden).map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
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
  for (const el of document.querySelectorAll("#lab-core button, #lab-core select, #lab-core input, #lab-core textarea, #readouts dt")) {
    const box = el.getBoundingClientRect();
    if (!box.width && !box.height) continue;
    out[el.id || el.textContent.trim().slice(0, 30)] = [Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY), Math.round(box.height)];
  }
  return out;
}

const FIRST = {
  gene: ["#play", "#dna-pick"], mutate: ["#set-op", "#set-at"], copy: ["#play"], mitosis: ["#play", "#set-pairs"], meiosis: ["#play", "#roll"],
  cross: ["#set-trait"], abo: ["#set-mother"], pedigree: ["#set-puzzle"], many: ["#set-genes"],
  pcr: ["#play", "#set-start"], gel: ["#set-show"], reads: ["#roll"], crispr: ["#play"], compare: ["#set-people"],
};
async function show(page, scene) {
  const group = groupOf(scene);
  await page.locator(`[data-group-id="${group}"]`).click();
  if (GROUPS[group].length > 1) await page.locator(`#subs [data-scene="${scene}"]`).click();
  await expect(page.locator("#lab-core")).toHaveAttribute("data-scene", scene);
}

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big targets, readable lines, nothing cut off, first controls beside the picture", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#quiz-list input").first().check();
        await page.evaluate(() => {
          for (const details of document.querySelectorAll("details")) details.open = true;
        });
        for (const scene of SCENES) {
          await show(page, scene);
          if (scene === "cross") await page.locator("#set-trait").selectOption("vision");
          if (scene === "pedigree") await page.locator("#check-tree").click();
          if (TIMED.includes(scene)) await step(page, 6);
          expect(await overflow(page), `${scene}: sideways scrolling`).toBe(0);
          expect(await page.evaluate(spills), scene).toEqual([]);
          expect(await page.evaluate(smallTargets, 44), scene).toEqual([]);
          const picture = await page.locator("#stage").boundingBox();
          expect(Math.min(picture.width, picture.height), scene).toBeGreaterThan(125);
          if (size.width === 320) continue;
          await page.locator("#lab-core").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 4));
          for (const id of ["#stage", ...FIRST[scene]]) await expect(page.locator(id), `${scene} ${id}`).toBeInViewport({ ratio: 0.95 });
        }
        expect(await page.evaluate(tooWide)).toEqual([]);
      });

      test("nothing moves when a slider is moved, a choice is made or time goes on", async ({ page }) => {
        await open(page, { lang });
        const still = async (scene, action) => {
          await show(page, scene);
          const before = await page.evaluate(positions);
          expect(Object.keys(before).length).toBeGreaterThan(8);
          await action();
          expect(await page.evaluate(positions), scene).toEqual(before);
        };
        await still("gene", async () => {
          for (const n of [3, 38, 5, 4, 4]) await step(page, n);
        });
        await still("mutate", async () => {
          for (const at of ["1", "19", "40", "80", "13"]) await page.locator("#set-at").fill(at);
        });
        await still("meiosis", async () => {
          await step(page, 5);
          await page.locator("#roll").click();
          await page.locator("#set-n").fill("1");
        });
        await still("cross", async () => {
          await page.locator("#set-size").fill("1");
          await page.locator("#set-families").fill("2000");
          await page.locator("#roll").click();
        });
        await still("pcr", async () => {
          await step(page, 20);
          await page.locator("#set-start").fill("1000");
        });
        await still("reads", async () => {
          await page.locator("#set-count").fill("80");
          await page.locator("#set-count").fill("4");
        });
        await still("compare", async () => {
          await page.locator("#set-people").fill("8");
          await page.locator("#set-rare").fill("12");
        });
      });
    });
  }
}

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text has enough contrast with its background, and the picture stays dark`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, { hash: "#v=mutate&at=20&base=T&ex=hbb", local: { "sites.dna-lab.progress": '{"v":1,"answers":{},"solved":["silent"]}' } });
      await page.locator("#quiz-list input").first().check();
      const lowContrast = () => {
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
        for (const el of document.querySelectorAll("main :is(p, h1, h2, h3, h4, dt, dd, li, button, summary, label, a, span, mark, output, th, td, strong, code), .site-header a, .site-header button, .site-footer p")) {
          if (!el.offsetParent || el.closest(".stage") || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
          const fg = lum(parse(getComputedStyle(el).color));
          const bg = lum(background(el));
          const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
          if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
        }
        return out;
      };
      expect(await page.evaluate(lowContrast)).toEqual([]);
      await show(page, "gene");
      expect(await page.evaluate(lowContrast), "gene").toEqual([]);
      await show(page, "pedigree");
      await page.locator("#check-tree").click();
      expect(await page.evaluate(lowContrast), "pedigree").toEqual([]);
      const body = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(body).toBe(scheme === "light" ? "rgb(244, 243, 238)" : "rgb(9, 12, 24)");
      expect(await page.locator("#stage").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(11, 16, 34)");
    });
  }
});
