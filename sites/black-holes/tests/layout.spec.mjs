// Layout at phone, landscape-phone, desktop and wide sizes, in both languages: no sideways
// scrolling (wide things scroll inside their own box), 44 px touch targets on touch screens (24 px
// otherwise), paragraphs no wider than 75 characters and no text sticking out of a drawing.
import { expect, open, test } from "./helpers.mjs";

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
  const found = [];
  const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]";
  for (const el of document.querySelectorAll(controls)) {
    // Links inside running text are exempt, as in WCAG 2.5.8.
    if (el.disabled || el.closest("p, dd, th, .sources li") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    // A checkbox or radio counts its label.
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label") : el;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (box.width < min - 0.5 || box.height < min - 0.5) found.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  return found;
}

// Runs in the page: source references are links inside a line of text, but they still get 24 px.
function smallReferences() {
  return [...document.querySelectorAll("a.src-ref")].map((a) => a.getBoundingClientRect()).filter((box) => box.width && (box.width < 23.5 || box.height < 23.5)).length;
}

// Runs in the page: visible paragraphs wider than 75 characters of their own font.
function tooWide() {
  const found = [];
  for (const p of document.querySelectorAll("main p, main li, main dd")) {
    // A list item that only frames paragraphs of its own is not a line of text.
    if (!p.offsetParent || !p.textContent.trim() || p.closest("table") || p.classList.contains("formula") || p.querySelector(":scope p")) continue;
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(75);
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    document.body.append(probe);
    const max = probe.getBoundingClientRect().width;
    probe.remove();
    const width = p.getBoundingClientRect().width;
    if (width > max + 1) found.push(`${p.tagName.toLowerCase()}.${p.className} ${Math.round(width)} > ${Math.round(max)}`);
  }
  return found;
}

// Runs in the page: elements past the right edge that are not inside a box that scrolls by itself.
function pastEdge() {
  const edge = document.documentElement.clientWidth + 0.5;
  return [...document.body.querySelectorAll("*")]
    .filter((el) => el.getBoundingClientRect().right > edge && !el.closest(".table-wrap, .formula, .visually-hidden"))
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")}`);
}

// Runs in the page: drawings scaled down by the browser, text outside a drawing, or text squeezed hard.
function drawingProblems() {
  const found = [];
  for (const el of document.querySelectorAll("svg.drawing")) {
    const box = el.getBoundingClientRect();
    const name = el.closest("figure").id;
    if (Math.abs(box.width - Number(el.getAttribute("width"))) > 1) found.push(`${name}: drawn at ${el.getAttribute("width")} but shown at ${Math.round(box.width)}`);
    for (const t of el.querySelectorAll("text")) {
      const b = t.getBoundingClientRect();
      if (b.left < box.left - 1 || b.right > box.right + 1 || b.top < box.top - 1 || b.bottom > box.bottom + 1) found.push(`${name}: "${t.textContent}" is outside`);
      if (t.dataset.squeezed && Number(t.dataset.squeezed) < 0.85) found.push(`${name}: "${t.textContent}" squeezed to ${t.dataset.squeezed}`);
    }
  }
  return found;
}

// Runs in the page: labels inside one drawing that overlap each other.
function overlappingLabels() {
  const found = [];
  for (const el of document.querySelectorAll("svg.drawing")) {
    const boxes = [...el.querySelectorAll("text")].filter((t) => !t.closest(".badge")).map((t) => ({ text: t.textContent, box: t.getBoundingClientRect() }));
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i].box;
        const b = boxes[j].box;
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX > 2 && overlapY > 3) found.push(`${el.closest("figure").id}: "${boxes[i].text}" over "${boxes[j].text}"`);
      }
    }
  }
  return found;
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}${size.touch ? " touch" : ""}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });

    for (const lang of ["en", "sv"]) {
      test(`${lang}: the whole page fits, with every table and answer open`, async ({ page }) => {
        test.slow();
        await open(page, { lang });
        // Everything that can be opened is opened, and the widest presets are chosen.
        for (const toggle of await page.locator(".table-toggle").all()) await toggle.click();
        for (const summary of await page.locator("details.myth summary").all()) await summary.click();
        await page.locator('#demo-size [data-preset="sgra"]').click();
        await page.locator('#demo-tidal [data-preset="sgra"]').click();
        await page.locator('#demo-hawking [data-preset="ageMass"]').click();
        await page.locator("#time-distance").fill("abc");
        await page.locator("#orbit-period").fill("x");
        await page.locator("#orbit-axis").fill("y");
        await page.locator("#clear-progress").click();
        await page.locator("#sec-what .quiz fieldset").first().getByRole("button").click();
        await expect(page.locator("#time-error")).toBeVisible();
        const label = `${size.width} ${lang}`;
        expect(await overflow(page), `${label}: ${await page.evaluate(pastEdge)}`).toBe(0);
        expect(await page.evaluate(pastEdge), label).toEqual([]);
        expect(await page.evaluate(smallTargets, size.touch ? 44 : 24), label).toEqual([]);
        expect(await page.evaluate(smallReferences), label).toBe(0);
        expect(await page.evaluate(tooWide), label).toEqual([]);
        await expect.poll(() => page.evaluate(drawingProblems), label).toEqual([]);
        expect(await page.evaluate(overlappingLabels), label).toEqual([]);
        // The other states of the demos fit too.
        await page.locator("#time-distance").fill("0.5");
        await page.locator('#demo-size [data-preset="ton618"]').click();
        await page.locator('#demo-size [data-preset="earth"]').click();
        await page.locator('#demo-tidal [data-preset="ton618"]').click();
        await page.locator("#orbit-period").fill("16.05");
        await page.locator("#orbit-axis").fill("1030");
        await page.locator("#spin-slider").fill("0");
        await page.locator("#orbit-eccentricity").fill("0");
        expect(await overflow(page), label).toBe(0);
        await expect.poll(() => page.evaluate(drawingProblems), label).toEqual([]);
        expect(await page.evaluate(overlappingLabels), label).toEqual([]);
      });
    }
  });
}

test("the contents are a sidebar on wide screens and a select on narrow ones", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await expect(page.locator("#nav-list")).toBeVisible();
  await expect(page.locator("#section-select")).toBeHidden();
  const position = await page.locator(".story-nav").evaluate((el) => getComputedStyle(el).position);
  expect(position).toBe("sticky");
  await page.setViewportSize({ width: 700, height: 800 });
  await expect(page.locator("#nav-list")).toBeHidden();
  await expect(page.locator("#section-select")).toBeVisible();
  expect(await overflow(page)).toBe(0);
});

test("wide tables scroll inside their own box on a phone, and the box can be reached by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await page.locator("#fig-tidal .table-toggle").click();
  const holder = page.locator("#fig-tidal .chart-table");
  expect(await holder.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await expect(holder).toHaveAttribute("tabindex", "0");
  const box = await holder.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await overflow(page)).toBe(0);
});

test("there is no smooth scrolling, and nothing moves when a demo's numbers change", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
  // The presets stay where they are when another one is chosen, so the next press lands on a button.
  const preset = page.locator('#demo-tidal [data-preset="m87"]');
  await preset.scrollIntoViewIfNeeded();
  const before = await preset.boundingBox();
  await page.locator('#demo-tidal [data-preset="sgra"]').click();
  const after = await preset.boundingBox();
  expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  expect(Math.abs(after.x - before.x)).toBeLessThan(1);
});
