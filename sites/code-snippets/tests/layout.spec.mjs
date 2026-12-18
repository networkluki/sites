// Layout at phone, landscape-phone, desktop and wide sizes, in both UI languages, for a
// four-language comparison, the language overview, search results and favourites: no sideways
// scrolling (code scrolls inside its own box), 44 px touch targets on touch screens (24 px
// otherwise), the expected number of columns, and paragraphs no wider than 75 characters.
import { NS, PAGE, expect, open, test } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true, columns: 1 },
  { width: 390, height: 844, touch: true, columns: 1 },
  { width: 844, height: 390, touch: true, columns: 2 },
  { width: 1280, height: 800, touch: false, columns: 2 },
  { width: 1920, height: 1080, touch: false, columns: 4 },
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
    if (el.disabled || el.closest("p") || getComputedStyle(el).display === "inline" || hidden(el) || el.classList.contains("skip")) continue;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (box.width < min - 0.5 || box.height < min - 0.5) {
      out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
  }
  return out;
}

// Runs in the page: visible paragraphs wider than 75 characters of their own font.
function tooWide() {
  const out = [];
  for (const p of document.querySelectorAll("main p")) {
    if (!p.offsetParent || !p.textContent.trim()) continue;
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(75);
    probe.style.setProperty("font", getComputedStyle(p).font);
    probe.style.setProperty("position", "absolute");
    probe.style.setProperty("white-space", "pre");
    document.body.append(probe);
    const max = probe.getBoundingClientRect().width;
    probe.remove();
    const width = p.getBoundingClientRect().width;
    if (width > max + 1) out.push(`p.${p.className} ${Math.round(width)} > ${Math.round(max)}`);
  }
  return out;
}

// Runs in the page: elements that reach past the right edge, other than content scrolled inside a <pre>.
function pastEdge() {
  const edge = document.documentElement.clientWidth + 0.5;
  return [...document.body.querySelectorAll("*")]
    .filter((el) => el.getBoundingClientRect().right > edge && !el.closest("pre"))
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}#${el.id}.${el.className}`);
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function checkView(page, size, label) {
  expect(await overflow(page), `${label}: ${await page.evaluate(pastEdge)}`).toBe(0);
  expect(await page.evaluate(smallTargets, size.touch ? 44 : 24), label).toEqual([]);
  expect(await page.evaluate(tooWide), label).toEqual([]);
}

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}${size.touch ? " touch" : ""}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });

    for (const lang of ["en", "sv"]) {
      test(`${lang}: comparison, overview, search and favourites fit; ${size.columns} column(s)`, async ({ page }) => {
        await open(page, { lang, hash: "#topic=string-ops&langs=python,java,csharp,kotlin", local: { [`${NS}.favourites`]: '{"v":1,"ids":["sets/go","json/rust"]}' } });
        await expect(page.locator(".card")).toHaveCount(4);
        const columns = await page.locator(".cards").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
        expect(columns).toBe(size.columns);
        // The code scrolls inside its own box instead of widening the page.
        const pre = page.locator(".card pre").first();
        const box = await pre.boundingBox();
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        for (const details of await page.locator("details.howto").all()) await details.evaluate((d) => (d.open = true));
        await checkView(page, size, "topic");

        await page.goto(`${PAGE}#view=languages`);
        await expect(page.locator(".lang-card")).toHaveCount(16);
        await checkView(page, size, "languages");

        await page.goto(`${PAGE}#q=loop`);
        await expect(page.locator(".result").first()).toBeVisible();
        await checkView(page, size, "search");

        await page.goto(`${PAGE}#view=favourites`);
        await expect(page.locator(".card")).toHaveCount(2);
        await checkView(page, size, "favourites");
      });
    }
  });
}

test("the topic list is a sidebar on wide screens and a select on narrow ones", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await expect(page.locator("#topic-list")).toBeVisible();
  await expect(page.locator("#topic-select")).toBeHidden();
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(page.locator("#topic-list")).toBeHidden();
  await expect(page.locator("#topic-select")).toBeVisible();
  expect(await overflow(page)).toBe(0);
});
