// Responsive layout: no horizontal scrolling, no content sticking out or clipped, no
// overlapping controls, at phone to desktop widths in both themes (once with DejaVu Sans
// forced, which is wider than most default fonts); tap targets on touch; column layout;
// reduced motion.
import { expect, test } from "@playwright/test";

const URL = "/sites/snippet-writer/";
const WIDTHS = [320, 360, 390, 414, 768, 1024, 1280, 1440, 1920];
const VIEWPORTS = [...WIDTHS.map((width) => ({ width, height: 900 })), { width: 844, height: 390 }];
const LONG = "Supercalifragilisticexpialidocious-and-an-extremely-long-hyphenated-word-without-spaces";

// A busy state: every block type, long words, a custom snippet, favourites and recent items.
function seed() {
  const blocks = [
    { id: "b-seed-0001", type: "heading", level: 1, text: `Heading with ${LONG}` },
    { id: "b-seed-0002", type: "snippet", snippetId: "s-mobile-app", template: "Design a mobile app for {subject}", long: [], values: { subject: `tracking ${LONG}` } },
    { id: "b-seed-0003", type: "text", text: `Paragraph ${LONG} ${LONG}\nSecond line.` },
    {
      id: "b-seed-0004",
      type: "snippet",
      snippetId: "m-universal-master",
      template: "Transform the following idea into a comprehensive, functional, and technically feasible solution:\n{idea}\nClearly distinguish between conceptual designs, implemented functionality, and independently verified results.",
      long: ["idea"],
      values: { idea: `An idea\n${LONG}` },
    },
    { id: "b-seed-0005", type: "snippet", snippetId: "l-x", template: "Combine AI + Formal Verification + Programming into a verified software engineering platform for {purpose}", long: [], values: { purpose: "" } },
    { id: "b-seed-0006", type: "heading", level: 3, text: "Short" },
  ];
  const library = {
    version: 1,
    custom: [{ id: "c-seed-0001", template: `Plan a trip to {city} for {people} with ${LONG}`, description: LONG, example: LONG, kind: "Writing" }],
    hidden: [],
    favourites: ["s-animate", "c-seed-0001"],
    recent: ["s-resume", "m-universal-master", "c-seed-0001"],
  };
  return { document: JSON.stringify({ version: 1, blocks }), library: JSON.stringify(library) };
}

async function open(page, { theme = "light", font = null } = {}) {
  const data = seed();
  await page.addInitScript(
    ([d, l, t]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("sites.snippet-writer.document", d);
      localStorage.setItem("sites.snippet-writer.library", l);
      localStorage.setItem("sites.snippet-writer.theme", t);
    },
    [data.document, data.library, theme],
  );
  if (font) {
    // Append the forced font to the site's own stylesheet (inline styles are blocked by the CSP).
    await page.route("**/sites/snippet-writer/style.css", async (route) => {
      const response = await route.fetch();
      const body = `${await response.text()}\n*, *::before, *::after { font-family: "${font}" !important; }\n`;
      await route.fulfill({ response, body });
    });
  }
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") errors.push(m.text());
  });
  await page.goto(URL);
  // Open things that add content: categories, the index, the outline and the forms.
  for (const id of ["universal-creation-prompts", "universal-master-prompt", "kombinera-flera-tekniska-omraden", "meta-engineering-skapa-system-som-sjalva-skapar"]) {
    await page.locator(`#cat-${id} .group-toggle`).click();
  }
  await page.locator("#jump summary").click();
  await page.locator("#outline summary").click();
  await page.getByText("Create your own snippet").click();
  await page.locator("#b-steps label").nth(2).click();
  await page.locator("#c-template").fill("Broken {");
  await page.getByRole("button", { name: "Save snippet" }).click(); // shows a long error message
  if (font) expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain(font);
  return errors;
}

function layoutProblems(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const problems = [];
    const describe = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.className && typeof el.className === "string" ? `.${el.className.trim().split(/\s+/).join(".")}` : ""} “${(el.textContent || "").trim().slice(0, 24)}”`;
    const shown = (el) => {
      if (el.closest(".visually-hidden, .skip, [hidden], dialog:not([open])")) return false;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 || r.height > 0;
    };
    if (document.documentElement.scrollWidth > window.innerWidth) problems.push(`page is ${document.documentElement.scrollWidth}px wide in a ${window.innerWidth}px viewport`);
    for (const el of document.querySelectorAll("body *")) {
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) problems.push(`${describe(el)} sticks out (${Math.round(r.left)}–${Math.round(r.right)} of ${vw})`);
      const style = getComputedStyle(el);
      if (style.display !== "inline" && !["INPUT", "TEXTAREA", "SELECT", "OPTION"].includes(el.tagName) && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
        problems.push(`${describe(el)} content is clipped or scrolls sideways (${el.scrollWidth} > ${el.clientWidth})`);
      }
    }
    const rows = document.querySelectorAll(".card-actions, .block-actions, .block-bar, .toolbar, .header-tools, .segmented, .row, .steps, .panel-head, .quick-nav, .heading-body, .badges, .site-header, .grid-2, .library-tools");
    for (const row of rows) {
      if (!shown(row)) continue;
      const kids = [...row.children].filter(shown).map((k) => [k, k.getBoundingClientRect()]);
      for (let i = 0; i < kids.length; i += 1) {
        for (let j = i + 1; j < kids.length; j += 1) {
          const [a, ra] = kids[i];
          const [b, rb] = kids[j];
          const x = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const y = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (x > 1 && y > 1) problems.push(`${describe(a)} overlaps ${describe(b)}`);
        }
      }
    }
    return problems;
  });
}

const RUNS = [
  { theme: "light", font: null },
  { theme: "dark", font: null },
  { theme: "light", font: "DejaVu Sans" },
  { theme: "dark", font: "DejaVu Sans" },
];

for (const run of RUNS) {
  test(`no horizontal overflow, clipping or overlap at any width (${run.theme}${run.font ? `, ${run.font}` : ""})`, async ({ page }) => {
    test.slow();
    const errors = await open(page, run);
    await expect(page.locator("html")).toHaveAttribute("data-theme", run.theme);
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await layoutProblems(page), `${viewport.width}×${viewport.height}`).toEqual([]);
    }
    // The command palette fits on a small phone and in landscape.
    for (const viewport of [{ width: 320, height: 640 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await page.keyboard.press("Control+k");
      await page.getByRole("combobox", { name: "Search all snippets" }).fill("a");
      const box = await page.locator("#palette").boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
      expect(await page.evaluate(() => [...document.querySelectorAll("#palette *")].filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1 && el.tagName !== "INPUT").length)).toBe(0);
      await page.keyboard.press("Escape");
    }
    expect(errors).toEqual([]);
  });
}

test.describe("touch", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("tap targets are at least 44 px", async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const small = await page.evaluate(() => {
      const selectors = "button, a, select, summary, input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea, label.check, .segmented span, .step label";
      const out = [];
      for (const el of document.querySelectorAll(selectors)) {
        if (el.closest(".visually-hidden, .skip, [hidden], dialog:not([open])") || el.matches(".segmented input")) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.height < 44 - 0.5 || r.width < 44 - 0.5) out.push(`${el.tagName.toLowerCase()}.${el.className} “${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 20)}” ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      return out;
    });
    expect(small).toEqual([]);
  });
});

test.describe("columns", () => {
  async function boxes(page) {
    return page.evaluate(() => {
      // The library and preview are sticky: measure from the top of the page.
      document.documentElement.style.setProperty("scroll-behavior", "auto");
      window.scrollTo(0, 0);
      return Object.fromEntries(
        ["library", "document", "preview"].map((id) => {
          const r = document.getElementById(id).getBoundingClientRect();
          return [id, { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) }];
        }),
      );
    });
  }

  test("one column on phones and tablets, library beside the editor on wide screens", async ({ page }) => {
    await open(page);
    for (const width of [360, 768]) {
      await page.setViewportSize({ width, height: 900 });
      const b = await boxes(page);
      expect(b.document.left).toBe(b.library.left);
      expect(b.document.top).toBeGreaterThan(b.library.bottom);
      expect(b.preview.top).toBeGreaterThan(b.document.bottom);
    }
    for (const width of [1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const b = await boxes(page);
      expect(b.library.right).toBeLessThanOrEqual(b.document.left);
      expect(b.preview.left).toBe(b.document.left);
      expect(b.preview.top).toBeGreaterThan(b.document.bottom);
    }
    for (const width of [1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const b = await boxes(page);
      expect(b.library.right).toBeLessThanOrEqual(b.document.left);
      expect(b.document.right).toBeLessThanOrEqual(b.preview.left);
      expect(Math.abs(b.preview.top - b.document.top)).toBeLessThan(2);
      // Reading width of the assembled document stays near 70 characters.
      const measure = await page.locator("#preview-doc").evaluate((el) => {
        const probe = document.createElement("span");
        probe.textContent = "0".repeat(10);
        el.append(probe);
        const ch = probe.getBoundingClientRect().width / 10;
        probe.remove();
        return el.getBoundingClientRect().width / ch;
      });
      expect(measure).toBeLessThanOrEqual(71);
    }
  });
});

test.describe("reduced motion", () => {
  test("no animations and no smooth scrolling when reduced motion is requested", async ({ browser }) => {
    for (const [reducedMotion, expectAnimations] of [["reduce", false], ["no-preference", true]]) {
      const context = await browser.newContext({ reducedMotion });
      const page = await context.newPage();
      await page.goto(URL);
      await page.getByRole("button", { name: "Add paragraph" }).click();
      const running = await page.evaluate(() => document.getAnimations().length);
      const scroll = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
      if (expectAnimations) {
        expect(running).toBeGreaterThan(0);
        expect(scroll).toBe("smooth");
      } else {
        expect(running).toBe(0);
        expect(scroll).toBe("auto");
      }
      await context.close();
    }
  });
});
