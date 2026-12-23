// Layout at phone, landscape-phone, desktop and wide sizes, in both languages, with everything
// unfolded: no sideways scrolling, 44 px targets, running text no wider than 75 characters, the
// picture and its controls on one screen, and nothing that moves while the reader steps along.
import { LABS } from "../urlstate.js";
import { chooseLab, expect, open, overflow, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];
/** States with much to show, for each lab. */
const FULL = {
  tree: "#s=tree&n=3&fill=random",
  pages: "#s=pages&work=mixed&mem=100",
  index: "#s=index&q=both&ix=i_cust.i_created.i_status.i_cust_created.i_cust_amount.i_email.i_lower.i_open",
  txn: "#s=txn&sc=bloat&lv=rr&o=ABBBBABC",
  crash: "#s=crash&at=20&off=fsync&end=cut",
  compare: "#s=compare&ops=p1.p2.p3.p4.p5.p6.p7.p8.p9.p11.p13.p14.p15.p16.p17.p18.p19",
  safe: "#s=safe&in=x'%20OR%20'1'%3D'1&r=15",
};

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
  const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button]";
  for (const el of document.querySelectorAll(controls)) {
    if (getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    // A checkbox counts with its label.
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label") : el;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    // With a mouse a slider and a link among the text may be lower, but never under 24 px.
    const least = (el.type === "range" || el.matches(".ref, .more a, .sources a")) && !matchMedia("(pointer: coarse)").matches ? 24 : min;
    if (box.width < least - 0.5 || box.height < least - 0.5) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  return out;
}

// Runs in the page: visible running text wider than 75 characters of its own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p, main li, main dd, .site-footer p")) {
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table, .plans, .view, .steps") || p.querySelector("button, h3, svg")) continue;
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(75);
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    document.body.append(probe);
    const max = probe.getBoundingClientRect().width;
    probe.remove();
    const style = getComputedStyle(p);
    const width = p.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (width > max + 1) out.push(`${p.tagName.toLowerCase()}#${p.id}.${p.className} ${Math.round(width)} > ${Math.round(max)}`);
  }
  return out;
}

// Runs in the page: text that is cut off or spills out of its box.
function spills() {
  const out = [];
  for (const el of document.querySelectorAll(".btn, select, .check, .plan-name, .plan-cost, .plan-work, .session h3, .state, .cell, .readouts dt, .readouts dd, .strip-name, .layer h3, .pages li > *, .lsm-level h3, .slider label, .result, .card, .lab-core > *, legend, summary")) {
    if (!el.offsetParent || getComputedStyle(el).display === "inline") continue;
    if (el.scrollWidth > el.clientWidth + 1) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${el.textContent.trim().slice(0, 30)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  return out;
}

const goTo = (page, selector) => page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "start" }), selector);
/** For each lab: what has to be on the screen together with its picture. */
const TOGETHER = {
  tree: ["#tree-view", ["#tree-view", "#tree-key", "#tree-insert", "#tree-remove", "#tree-lookup"]],
  pages: ["#heap-pages", ["#heap-pages", "#heap-length", "#heap-add", "#heap-vacuum", "#heap-delete"]],
  index: [".lab-core", ["#index-query", "#index-sql", "#has-i_cust", "#has-i_created", "#has-i_email", "#index-verdict"]],
  txn: ["#sessions", ["#next-A", "#next-B", "#session-A", "#txn-verdict"]],
  crash: ["#layers", ["#layers", "#client", "#crash-next", "#crash-cut", "#crash-kill", "#crash-step"]],
  compare: ["#lsm-view", ["#lsm-view", "#lsm-key", "#lsm-put", "#lsm-remove", "#lsm-get", "#lsm-random"]],
  safe: [".lab-core", ["#safe-input", "#example-3", "#safe-verdict", "#safe-glued", "#safe-glued-result", "#safe-parameter", "#safe-parameter-result"]],
};

for (const size of SIZES) {
  for (const lang of ["en", "sv"]) {
    test.describe(`${size.width}×${size.height} ${lang}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, reducedMotion: "reduce" });

      test("no sideways scrolling, big enough targets, readable lines and nothing cut off, in every lab", async ({ page }) => {
        await open(page, { lang });
        await page.locator("#quiz-list input").first().check();
        for (const lab of LABS) {
          await page.evaluate((hash) => (window.location.hash = hash), FULL[lab]);
          await expect(page.locator("#lab-body")).toHaveAttribute("data-lab", lab);
          if (lab === "tree") await page.locator("#tree-insert").click();
          if (lab === "pages") for (const id of ["heap-add-ten", "pool-all"]) await page.locator(`#${id}`).click();
          if (lab === "crash") await page.locator("#every").click();
          await page.evaluate(() => {
            for (const details of document.querySelectorAll("details")) details.open = true;
          });
          expect(await overflow(page), `${lab}: sideways scrolling`).toBe(0);
          expect(await page.evaluate(spills), lab).toEqual([]);
          expect(await page.evaluate(smallTargets, 44), lab).toEqual([]);
          expect(await page.evaluate(tooWide), lab).toEqual([]);
        }
      });

      if (size.width > 320) test("each picture and its main controls are on one screen", async ({ page }) => {
        await open(page, { lang });
        for (const lab of LABS) {
          await chooseLab(page, lab);
          const [top, together] = TOGETHER[lab];
          await goTo(page, top);
          for (const id of together) await expect(page.locator(id), `${lab}: ${id}`).toBeInViewport({ ratio: 0.99 });
        }
      });
    });
  }
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" });
  const top = (page, id) => page.locator(`#${id}`).evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));

  test("the button to press next stays where it is while the reader steps along", async ({ page }) => {
    for (const lang of ["en", "sv"]) {
      await open(page, { lang });
      await page.locator(`[data-ui-lang="${lang}"]`).click();
      await chooseLab(page, "crash");
      const crash = await top(page, "crash-next");
      for (let i = 0; i < 28; i += 1) {
        await page.locator("#crash-next").click();
        expect(await top(page, "crash-next"), `${lang}: step ${i + 1}`).toBe(crash);
      }
      await chooseLab(page, "txn");
      const [a, b] = [await top(page, "next-A"), await top(page, "next-B")];
      for (const name of "AABBBAA") {
        await page.locator(`#next-${name}`).click();
        expect([await top(page, "next-A"), await top(page, "next-B")], `${lang}: ${name}`).toEqual([a, b]);
      }
      await chooseLab(page, "compare");
      const random = await top(page, "lsm-random");
      for (let i = 0; i < 14; i += 1) {
        await page.locator("#lsm-random").click();
        expect(await top(page, "lsm-random"), `${lang}: key ${i + 1}`).toBe(random);
      }
      await chooseLab(page, "tree");
      const many = await top(page, "tree-many");
      for (let i = 0; i < 6; i += 1) {
        await page.locator("#tree-many").click();
        expect(await top(page, "tree-many"), `${lang}: ten more, ${i + 1}`).toBe(many);
      }
      await chooseLab(page, "pages");
      const add = await top(page, "heap-add-ten");
      for (let i = 0; i < 8; i += 1) {
        await page.locator("#heap-add-ten").click();
        expect(await top(page, "heap-add-ten"), `${lang}: ten rows, ${i + 1}`).toBe(add);
      }
    }
  });
});

test.describe("colour schemes", () => {
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: all text has enough contrast with its background`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page);
      await page.locator("#quiz-list input").first().check();
      for (const lab of LABS) {
        await page.evaluate((hash) => (window.location.hash = hash), FULL[lab]);
        await expect(page.locator("#lab-body")).toHaveAttribute("data-lab", lab);
        if (lab === "tree") await page.locator("#tree-lookup").click();
        if (lab === "txn") await page.locator("#txn-play").click();
        if (lab === "compare") await page.locator("#lsm-get").click();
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
          for (const el of document.querySelectorAll("main *, .site-header a, .site-header button, .site-footer p")) {
            if (el.closest("svg") || !el.offsetParent || el.closest(":disabled, .sr-only, .skip") || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
            const [fg, bg] = [lum(parse(getComputedStyle(el).color)), lum(background(el))];
            const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
            if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
          }
          // The keys in the picture of the tree, on the page they stand in.
          for (const key of document.querySelectorAll("#tree-view .page")) {
            const [mark, box] = [key.querySelector("text"), key.querySelector("rect")];
            if (!mark) continue;
            const [fg, bg] = [lum(parse(getComputedStyle(mark).fill)), lum(parse(getComputedStyle(box).fill))];
            if ((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) < 4.5) out.push(`key ${mark.textContent}`);
          }
          return [...new Set(out)];
        });
        expect(low, lab).toEqual([]);
      }
      const dark = await page.evaluate(() => (getComputedStyle(document.body).backgroundColor.match(/\d+/g) ?? []).slice(0, 3).every((v) => Number(v) < 60));
      expect(dark).toBe(scheme === "dark");
    });
  }
});
