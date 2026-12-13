// Layout checks: no sideways scrolling on narrow and short screens, in both languages, with
// the expandable parts open; touch targets of at least 24 px everywhere and 44 px for the
// main controls on touch screens.
import { expect, test } from "@playwright/test";

const URL = "/sites/ai-3d-printing/";
const KEY_LANG = "sites.ai-3d-printing.lang";

const SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
];

/** Open every collapsible part and fill the dynamic areas so the widest content is present. */
async function expandEverything(page) {
  await page.evaluate(() => {
    for (const d of document.querySelectorAll("details")) d.open = true;
  });
  await page.locator('#prompt-list > details[data-group="16"] .prompt-item').first().waitFor();
  await page.getByRole("button", { name: /^(Use the prompt|Använd prompten): Create a parametric engineering model for\.\.\.$/ }).click();
  await page.locator("#bench-fill").fill("a very long description without any spaces: supercalifragilisticexpialidocious-bracket-mount");
  await page.locator("#bench-x").fill("12345");
  await page.locator("#goal-select").selectOption("functional");
  await page.locator("#combo-robot").check();
  await page.locator("#topo-run").click();
  await page.locator("#cam-failure").selectOption("spaghetti");
  await page.locator("#cam-inject").click();
  await page.locator("#opt-search").click();
  await page.locator("#lab-run").click();
  await page.locator("#lab-race").click();
  await page.locator("#t3d-input").fill("supercalifragilisticexpialidocious-tower-with-no-spaces-at-all 30 cm");
  await page.locator("#t3d-input").press("Enter");
}

async function overflowReport(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 0.5) offenders.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.classList.length ? `.${[...el.classList].join(".")}` : ""} (${Math.round(r.right)})`);
    }
    return { overflow: document.documentElement.scrollWidth - vw, offenders: offenders.slice(0, 6) };
  });
}

for (const lang of ["en", "sv"]) {
  for (const size of SIZES) {
    test.describe(`${lang} ${size.width}×${size.height}`, () => {
      test.use({ viewport: size, hasTouch: true, isMobile: true, reducedMotion: "reduce", locale: lang === "sv" ? "sv-SE" : "en-GB" });

      test("no sideways scrolling with everything expanded", async ({ page }) => {
        await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [KEY_LANG, lang]);
        await page.goto(URL);
        await expandEverything(page);
        const { overflow, offenders } = await overflowReport(page);
        expect(overflow, offenders.join("; ") || "no element found").toBeLessThanOrEqual(0);
        for (const id of ["print-iso", "topo-canvas", "cam-canvas", "ctl-chart", "opt-chart", "t3d-canvas", "lab-chart"]) {
          const box = await page.locator(`#${id}`).boundingBox();
          expect(box.x + box.width, id).toBeLessThanOrEqual(size.width + 0.5);
        }
      });
    });
  }
}

test.describe("touch targets", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce", locale: "en-GB" });

  test("every control is at least 24 px; main controls are 44 px on touch", async ({ page }) => {
    await page.goto(URL);
    await expandEverything(page);
    const result = await page.evaluate(() => {
      const small = [];
      const notTouchSized = [];
      const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]";
      for (const el of document.querySelectorAll(controls)) {
        if (el.disabled || el.closest("[hidden]")) continue;
        const style = getComputedStyle(el);
        if (style.display === "inline" || el.closest("p") || style.visibility === "hidden") continue;
        const box = el.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        let { width, height } = box;
        if (el.matches("input[type=checkbox], input[type=radio]")) {
          const label = el.closest("label") ?? el.labels?.[0];
          if (label) {
            const lb = label.getBoundingClientRect();
            width = Math.max(width, lb.width);
            height = Math.max(height, lb.height);
          }
        }
        const name = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)}" ${Math.round(width)}x${Math.round(height)}`;
        if (width < 23.5 || height < 23.5) small.push(name);
        if (height < 43.5) notTouchSized.push(name);
      }
      return { small, notTouchSized };
    });
    expect(result.small).toEqual([]);
    expect(result.notTouchSized).toEqual([]);
  });
});
