// Layout tests: no sideways scrolling from 320 px to 1920 px (and 844×390), 44 px touch
// targets on touch screens, three panes on desktop, drawers on tablets, one pane at a time
// on phones.
import { expect, test } from "@playwright/test";
import { canvas, openEditor } from "./helpers.mjs";

const SIZES = [
  { name: "320", width: 320, height: 640, touch: true },
  { name: "390", width: 390, height: 844, touch: true },
  { name: "844x390", width: 844, height: 390, touch: true },
  { name: "768", width: 768, height: 1024, touch: true },
  { name: "1280", width: 1280, height: 800, touch: false },
  { name: "1920", width: 1920, height: 1080, touch: false },
];

async function overflow(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const over = root.scrollWidth - root.clientWidth;
    if (over <= 0) return null;
    const edge = root.clientWidth + 0.5;
    const past = [...document.body.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > edge && getComputedStyle(el).position !== "fixed");
    return `${over}px: ${past.slice(-3).map((e) => `${e.tagName}.${e.className}`).join(", ")}`;
  });
}

/** Visible controls in the editor chrome smaller than min px (canvas iframe content excluded). */
async function smallTargets(page, min) {
  return page.evaluate((m) => {
    const out = [];
    const hidden = (el) => { for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === "none" || s.visibility === "hidden") return true; } return false; };
    for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=tab], [role=treeitem] > .tree-row')) {
      if (el.disabled || hidden(el) || el.closest(".visually-hidden") || el.closest("p")) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) continue;
      let { width, height } = r;
      if (el.matches("input[type=checkbox], input[type=radio]")) {
        const label = el.closest("label");
        if (label) { const lb = label.getBoundingClientRect(); width = Math.max(width, lb.width); height = Math.max(height, lb.height); }
      }
      if (el.closest(".CodeMirror")) continue;
      if (width < m - 0.5 || height < m - 0.5) out.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${String(el.className).split(" ")[0]} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 20)}" ${Math.round(width)}x${Math.round(height)}`);
    }
    return out;
  }, min);
}

for (const size of SIZES) {
  test(`layout at ${size.name}: no sideways scrolling${size.touch ? ", 44 px touch targets" : ""}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch && size.width < 1000 });
    const page = await context.newPage();
    await openEditor(page, { template: "saas" });
    expect(await overflow(page), "design mode").toBeNull();
    if (size.touch) expect(await smallTargets(page, 44), "touch targets in design mode").toEqual([]);
    else expect(await smallTargets(page, 24)).toEqual([]);
    const phone = size.width < 760 || size.height <= 500;
    if (phone) {
      await expect(page.locator("#bottom-tabs")).toBeVisible();
      await expect(page.locator("#pane-left")).toBeHidden();
      await expect(page.locator("#pane-right")).toBeHidden();
      for (const tab of ["add", "pages", "layers", "inspect", "code", "canvas"]) {
        await page.locator(`#bottom-tabs [data-phone="${tab}"]`).click();
        await page.waitForTimeout(50);
        expect(await overflow(page), `phone tab ${tab}`).toBeNull();
        expect(await smallTargets(page, 44), `touch targets on ${tab}`).toEqual([]);
      }
    } else if (size.width < 1100) {
      await expect(page.locator("#pane-left")).toBeHidden();
      await page.locator('[data-pane="left"]').first().click();
      await expect(page.locator("#pane-left")).toBeVisible();
      expect(await overflow(page)).toBeNull();
      await page.locator('#pane-left [data-close="left"]').click();
      await expect(page.locator("#pane-left")).toBeHidden();
    } else {
      await expect(page.locator("#pane-left")).toBeVisible();
      await expect(page.locator("#pane-right")).toBeVisible();
      await page.locator("#mode-code").click();
      await expect(page.locator(".CodeMirror")).toBeVisible();
      expect(await overflow(page), "code mode").toBeNull();
      await page.locator("#mode-preview").click();
      expect(await overflow(page), "preview mode").toBeNull();
    }
    await expect(canvas(page).locator("h1")).toBeAttached();
    await context.close();
  });
}
