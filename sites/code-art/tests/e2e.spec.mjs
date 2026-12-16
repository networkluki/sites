// Browser tests of Code to art. See helpers.mjs: console problems, dialogs and requests to
// other hosts fail every test.
import { NS, PAGE, canvasHash, countFrames, download, expect, fp, frames, open, setCode, storageKeys, test } from "./helpers.mjs";
import { SAMPLES } from "../samples.js";

test.use({ locale: "en-GB" });

const JS = SAMPLES.find((s) => s.id === "javascript").code;
const PY = SAMPLES.find((s) => s.id === "python").code;
const MARKER = "zebraMarker42";
const OWN = `// my own ${MARKER}\nconst ${MARKER} = { secret: "${MARKER}-key" };\nexport default ${MARKER};\n`;
const STYLES = ["web", "weave", "stars", "helix", "flow", "circuit"];

const webTab = async (page) => {
  await page.getByRole("tab", { name: "Spider webs" }).click();
  await expect(page.locator("#panel-web")).toBeVisible();
  await expect(page.locator("#web-canvas")).toHaveAttribute("data-rendered", /\d+/);
};

// --- Loading ---------------------------------------------------------------------------------------

test("the page loads its own files once each, all with the current version token", async ({ page }) => {
  const { computeToken } = await import("./version.mjs");
  const token = computeToken();
  const own = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.pathname.startsWith(PAGE) && /\.(js|css)$/.test(url.pathname)) own.push(url.pathname.slice(PAGE.length) + url.search);
  });
  await open(page);
  expect(own.length).toBeGreaterThanOrEqual(18);
  expect(own.filter((u) => !u.endsWith(`?v=${token}`))).toEqual([]);
  expect(new Set(own).size).toBe(own.length);
});

test("first visit: the JavaScript sample is drawn at once, nothing is stored, nothing is sent", async ({ page }) => {
  const requests = [];
  page.on("request", (req) => requests.push(new URL(req.url()).pathname));
  await open(page);
  await expect(page.locator("#art-canvas")).toHaveAttribute("data-fp", fp(JS));
  expect((await canvasHash(page, "#art-canvas")).colours).toBeGreaterThan(20);
  await expect(page.locator("#code")).toHaveValue(JS);
  await expect(page.getByLabel("Remember my code in this browser")).not.toBeChecked();
  expect(await storageKeys(page)).toEqual([]);
  await expect(page.locator("#art-desc")).toHaveText(/^Code web made from 12 lines of JavaScript: 12 keywords, 23 names, 3 strings, 6 numbers, 1 comment and 57 operators\. Palette: (Midnight|Paper)\. Square, 2,048 × 2,048 px\.$/);
  await expect(page.locator("#legend li")).toHaveCount(7);
  await expect(page.locator('#legend li[data-kind="keyword"] .n')).toHaveText("12");
  await expect(page.locator("#detected")).toHaveText("Detected: JavaScript");
  await expect(page.locator("#code-count")).toHaveText("12 lines · 395 characters");
  await expect(page.locator("#fp")).toHaveText(fp(JS));
  // No address-bar changes before the visitor does anything, and only own files were loaded.
  expect(new URL(page.url()).hash).toBe("");
  expect(requests.every((p) => p.startsWith(PAGE))).toBe(true);
});

// --- Code to art -----------------------------------------------------------------------------------

test("typing code changes the art, the fingerprint and the legend", async ({ page }) => {
  await open(page);
  const before = await canvasHash(page, "#art-canvas");
  await setCode(page, OWN);
  const after = await canvasHash(page, "#art-canvas");
  expect(after.hash).not.toBe(before.hash);
  await expect(page.locator("#fp")).toHaveText(fp(OWN));
  await expect(page.locator('#legend li[data-kind="comment"] .n')).toHaveText("1");
  await expect(page.locator("#code-count")).toHaveText(`3 lines · ${OWN.length} characters`);
});

test("the same code and settings give identical pixels and an identical SVG; other code does not", async ({ page }) => {
  await open(page);
  await setCode(page, OWN);
  const first = await canvasHash(page, "#art-canvas");
  const svg1 = await download(page, "#art-svg");
  await setCode(page, PY);
  const other = await canvasHash(page, "#art-canvas");
  expect(other.hash).not.toBe(first.hash);
  await setCode(page, OWN);
  expect((await canvasHash(page, "#art-canvas")).hash).toBe(first.hash);
  const svg2 = await download(page, "#art-svg");
  expect(svg2.name).toBe(svg1.name);
  expect(svg2.bytes.equals(svg1.bytes)).toBe(true);
  // A fresh page with the same code draws the very same pixels.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await setCode(page, OWN);
  expect((await canvasHash(page, "#art-canvas")).hash).toBe(first.hash);
});

const PAYLOADS = [
  "<script>window.__pwned = 1; alert(1)</script>",
  '"); alert(1); window.__pwned = 1; //',
  "${alert(1)}${window.__pwned = 1}",
  "`${alert(document.domain)}`",
  "<img src=x onerror=\"alert(1);window.__pwned=1\">",
  "<svg onload=alert(1)><a href=\"javascript:alert(1)\">x</a></svg>",
  "</textarea><script>alert(1)</script>",
  "{{constructor.constructor('alert(1)')()}}",
  "'; DROP TABLE users; --",
];

test("exporting or sharing right after typing uses the new code, not the last drawn one", async ({ page }) => {
  await open(page);
  // No waiting for the (debounced) redraw: the export must flush it first.
  await page.locator("#code").fill(OWN);
  const svg = await download(page, "#art-svg");
  expect(svg.name).toBe(`code-art-web-${fp(OWN)}-v0.svg`);
  await page.locator("#code").fill(PY);
  await page.locator("#art-link").click();
  await expect(page.locator("#art-share-url")).toHaveValue(new RegExp(`fp=${fp(PY)}`));
});

test("code is never run: script, attribute and template payloads stay plain text", async ({ page }) => {
  await open(page);
  const scripts = await page.locator("script").count();
  const all = PAYLOADS.join("\n");
  for (const code of [...PAYLOADS, all]) {
    await setCode(page, code);
    await expect(page.locator("#code")).toHaveValue(code);
  }
  for (const style of STYLES) {
    await page.locator(`input[name="style"][value="${style}"]`).check();
    await expect(page.locator("#art-canvas")).toHaveAttribute("data-style", style);
  }
  for (const syntax of ["html", "javascript", "sql", "bash"]) {
    await page.locator("#syntax").selectOption(syntax);
    await expect(page.locator("#art-canvas")).toHaveAttribute("data-rendered", /\d+/);
  }
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  expect(await page.locator("script").count()).toBe(scripts);
  await expect(page.locator("img, iframe, object, embed, main svg[onload], a[href^='javascript']")).toHaveCount(0);
  const text = await page.locator("main").innerText();
  expect(text).not.toContain("<script>");
  expect(text).not.toContain("onerror");
  const svg = (await download(page, "#art-svg")).bytes.toString("utf8");
  for (const word of ["alert", "script", "pwned", "onerror", "onload", "javascript", "DROP", "constructor"]) expect(svg).not.toContain(word);
});

test("links never carry the code: the address bar holds settings, the share link adds only the fingerprint", async ({ page }) => {
  await open(page);
  await setCode(page, OWN);
  await page.locator('input[name="style"][value="stars"]').check();
  await expect(page).toHaveURL(/#view=code&style=stars&/);
  expect(page.url()).not.toContain(MARKER);
  expect(page.url()).not.toContain("fp=");
  await page.locator("#art-link").click();
  await expect(page.locator("#art-status")).toHaveText(/(Link copied|Copy the link from the box below)\. It holds the settings and the fingerprint, not the code\./);
  const link = await page.locator("#art-share-url").inputValue();
  expect(link).toContain(`fp=${fp(OWN)}`);
  expect(link).toContain("style=stars");
  expect(link).not.toContain(MARKER);
  expect(link).not.toContain("secret");
});

test("remember my code is off by default; opting in stores it, opting out deletes it", async ({ page }) => {
  await open(page);
  const box = page.getByLabel("Remember my code in this browser");
  await expect(box).not.toBeChecked();
  await setCode(page, OWN);
  await page.waitForTimeout(600);
  expect(await storageKeys(page)).toEqual([]);

  await box.check();
  await expect(page.locator("#remember-status")).toHaveText("Your code will be kept in this browser.");
  expect(await storageKeys(page)).toEqual([`${NS}.code`, `${NS}.remember`]);
  expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), `${NS}.code`))).toEqual({ v: 1, code: OWN });
  await setCode(page, `${OWN}// more\n`);
  await expect.poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).code, `${NS}.code`)).toBe(`${OWN}// more\n`);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.locator("#code")).toHaveValue(`${OWN}// more\n`);
  await expect(box).toBeChecked();

  await box.uncheck();
  await expect(page.locator("#remember-status")).toHaveText("The saved copy of your code was deleted.");
  expect(await storageKeys(page)).toEqual([]);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.locator("#code")).toHaveValue(JS);
  await expect(box).not.toBeChecked();
});

test("unreadable saved code is kept under a backup key, and the page still works", async ({ page }) => {
  await open(page, { local: { [`${NS}.remember`]: "1", [`${NS}.code`]: "{not json" } });
  await expect(page.locator("#remember-status")).toHaveText(new RegExp(`^Saved code could not be read\\. It was kept unchanged under the key ${NS}\\.code\\.backup-\\d+\\.$`));
  const keys = await storageKeys(page);
  const backup = keys.find((k) => k.startsWith(`${NS}.code.backup-`));
  expect(keys).toEqual([backup, `${NS}.remember`]);
  expect(await page.evaluate((k) => localStorage.getItem(k), backup)).toBe("{not json");
  await expect(page.locator("#code")).toHaveValue(JS);
  await expect(page.locator("#art-canvas")).toHaveAttribute("data-fp", fp(JS));

  // The value was moved, not copied: a reload makes no second backup. Remember is still on,
  // so the code on screen may now be saved again, in the valid format.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  const after = await storageKeys(page);
  expect(after.filter((k) => k.startsWith(`${NS}.code.backup-`))).toEqual([backup]);
  if (after.includes(`${NS}.code`)) {
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), `${NS}.code`))).toEqual({ v: 1, code: JS });
  }
  await expect(page.locator("#remember-status")).not.toContainText("could not be read");

  // Turning remember off deletes the backup too.
  const box = page.getByLabel("Remember my code in this browser");
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(page.locator("#remember-status")).toHaveText("The saved copy of your code was deleted.");
  expect(await storageKeys(page)).toEqual([]);
});

test("when the browser refuses storage, remember stays off and says why", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("blocked", "SecurityError");
    };
  });
  await open(page);
  const box = page.getByLabel("Remember my code in this browser");
  await box.click();
  await expect(box).not.toBeChecked();
  await expect(page.locator("#remember-status")).toHaveText("This browser does not allow saving here, so your code will not be remembered.");
});

test("samples load and are recognised; Undo brings back your own code", async ({ page }) => {
  await open(page);
  await setCode(page, OWN);
  const names = { javascript: "JavaScript", python: "Python", go: "Go", rust: "Rust", c: "C", bash: "Bash", html: "HTML/CSS", sql: "SQL" };
  for (const sample of SAMPLES) {
    await page.locator(`[data-sample="${sample.id}"]`).click();
    await expect(page.locator("#code")).toHaveValue(sample.code);
    await expect(page.locator("#art-canvas")).toHaveAttribute("data-fp", fp(sample.code));
    await expect(page.locator("#detected")).toHaveText(`Detected: ${names[sample.id]}`);
    await expect(page.locator("#sample-status-text")).toHaveText(`Loaded the ${names[sample.id]} sample.`);
    await expect(page.locator("#art-desc")).toContainText(` of ${names[sample.id]}: `);
  }
  // Only your own code can be brought back, not the sample before.
  await expect(page.getByRole("button", { name: "Undo" })).toBeHidden();
  await setCode(page, OWN);
  await page.locator('[data-sample="rust"]').click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#code")).toHaveValue(OWN);
  await expect(page.locator("#art-canvas")).toHaveAttribute("data-fp", fp(OWN));
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.locator("#code")).toHaveValue("");
  await expect(page.locator("#art-desc")).toHaveText(/with no code yet/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#code")).toHaveValue(OWN);
});

test("styles, palettes, sizes and the language setting change the picture and its description", async ({ page }) => {
  await open(page);
  const seen = new Set();
  const names = { web: "Code web", weave: "Tapestry", stars: "Constellation", helix: "DNA bars", flow: "Flow field", circuit: "Circuit board" };
  for (const style of STYLES) {
    await page.getByRole("radio", { name: names[style] }).check();
    await expect(page.locator("#art-canvas")).toHaveAttribute("data-style", style);
    await expect(page.locator("#art-desc")).toHaveText(new RegExp(`^${names[style]} made from`));
    await expect(page.locator("#art-canvas")).toHaveAttribute("aria-label", `Artwork in the style ${names[style]}, made from your code`);
    seen.add((await canvasHash(page, "#art-canvas")).hash);
  }
  expect(seen.size).toBe(STYLES.length);
  await expect(page).toHaveURL(/style=circuit/);

  const before = (await canvasHash(page, "#art-canvas")).hash;
  await page.getByRole("radio", { name: "Neon" }).first().check();
  expect((await canvasHash(page, "#art-canvas")).hash).not.toBe(before);
  await expect(page.locator('#legend li[data-kind="keyword"] .dot')).toHaveCSS("background-color", "rgb(255, 47, 209)");
  await expect(page).toHaveURL(/palette=neon/);

  const box = async () => page.locator("#art-canvas").boundingBox();
  await page.getByRole("radio", { name: "Phone wallpaper" }).first().check();
  await expect(page.locator("#art-desc")).toContainText("Phone wallpaper, 1,179 × 2,556 px.");
  let b = await box();
  expect(b.height / b.width).toBeCloseTo(2556 / 1179, 1);
  await page.getByRole("radio", { name: "Desktop wallpaper" }).first().check();
  b = await box();
  expect(b.width / b.height).toBeCloseTo(16 / 9, 1);

  await page.locator("#syntax").selectOption("python");
  await expect(page.locator("#detected")).toHaveText("");
  await expect(page.locator("#art-desc")).toContainText("lines of Python");
  await expect(page).toHaveURL(/syntax=python/);
});

test("randomise variation changes the picture but not the fingerprint", async ({ page }) => {
  await open(page);
  const before = await canvasHash(page, "#art-canvas");
  await page.getByRole("button", { name: "Randomise variation" }).click();
  await expect(page.locator("#variation-out")).not.toHaveText("0");
  await expect(page).toHaveURL(/var=[1-9]\d*/);
  expect((await canvasHash(page, "#art-canvas")).hash).not.toBe(before.hash);
  await expect(page.locator("#fp")).toHaveText(fp(JS));
});

test("an over-long input is cut at 200 000 characters with a clear message", async ({ page }) => {
  await open(page);
  const long = `${"let x = 1;\n".repeat(25_000)}`;
  // Pasting a long text: set the value and send the input event a paste would.
  await page.locator("#code").evaluate((el, text) => {
    el.value = text;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, long);
  await expect(page.locator("#code-limit")).toHaveText("Your text has 275,000 characters. Only the first 200,000 are used for the art.");
  await expect(page.locator("#art-canvas")).toHaveAttribute("data-fp", fp(long));
  await setCode(page, OWN);
  await expect(page.locator("#code-limit")).toBeHidden();
});

test("art exports: a PNG at full size and a valid SVG", async ({ page }) => {
  await open(page);
  const png = await download(page, "#art-png");
  expect(png.name).toBe(`code-art-web-${fp(JS)}-v0.png`);
  expect(png.bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect([png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)]).toEqual([2048, 2048]);
  expect(png.bytes.length).toBeGreaterThan(20_000);
  await expect(page.locator("#art-status")).toHaveText(`Saved ${png.name}.`);

  await page.getByRole("radio", { name: "Phone wallpaper" }).first().check();
  const svg = await download(page, "#art-svg");
  expect(svg.name).toBe(`code-art-web-${fp(JS)}-v0.svg`);
  const text = svg.bytes.toString("utf8");
  expect(text.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  expect(text).toContain('viewBox="0 0 1179 2556"');
  expect(text.length).toBeGreaterThan(2000);
  const parsed = await page.evaluate((s) => {
    const doc = new DOMParser().parseFromString(s, "image/svg+xml");
    return { error: doc.querySelector("parsererror") !== null, root: doc.documentElement.localName, count: doc.querySelectorAll("*").length };
  }, text);
  expect(parsed).toMatchObject({ error: false, root: "svg" });
  expect(parsed.count).toBeGreaterThan(10);
});

// --- Spider webs ----------------------------------------------------------------------------------

test("web controls rebuild the web, update the description and the link", async ({ page }) => {
  await open(page);
  await webTab(page);
  await expect(page).toHaveURL(/view=web/);
  await expect(page.locator("#web-desc")).toHaveText(/^Orb web with 28 radials, 26 spiral turns, \d+ dew drops and \d+% of the spiral broken\. Colours: (Midnight|Paper)\. Square, 2,048 × 2,048 px\.$/);
  const before = await canvasHash(page, "#web-canvas");
  const radials = page.getByRole("slider", { name: "Radials" });
  await radials.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#p-radials-out")).toHaveText("30");
  await expect(page.locator("#web-desc")).toContainText("Orb web with 30 radials");
  await expect(page).toHaveURL(/radials=30/);
  expect((await canvasHash(page, "#web-canvas")).hash).not.toBe(before.hash);

  await page.getByRole("slider", { name: "Dew drops" }).fill("0");
  await expect(page.locator("#web-desc")).toContainText(" 0 dew drops ");
  await expect(page.locator("#p-dew-out")).toHaveText("0%");

  // Orb-only settings disappear for other kinds, and the labels change.
  await page.getByRole("radio", { name: "Sheet web" }).check();
  await expect(page.locator("#web-desc")).toHaveText(/^Sheet web with 30 spokes, \d+ rings/);
  await expect(page.getByRole("slider", { name: "Spokes" })).toBeVisible();
  for (const name of ["Spiral spacing", "Hub size", "Free zone"]) await expect(page.getByRole("slider", { name })).toBeHidden();
  await page.getByRole("radio", { name: "Cobweb tangle" }).check();
  await expect(page.getByRole("slider", { name: "Threads", exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Cosmic web" }).check();
  await expect(page.getByRole("slider", { name: "Clusters" })).toBeVisible();
  await expect(page).toHaveURL(/type=cosmic/);

  const seed = await page.locator("#seed-out").textContent();
  await page.getByRole("button", { name: "New random web" }).click();
  await expect(page.locator("#seed-out")).not.toHaveText(seed);
  await expect(page).toHaveURL(new RegExp(`seed=${await page.locator("#seed-out").textContent()}`));

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("radio", { name: "Orb web" })).toBeChecked();
  await expect(page.locator("#seed-out")).toHaveText("20261216");
  await expect(page.locator("#p-radials-out")).toHaveText("28");
});

test("plucking a thread with the pointer shakes the web, which then settles", async ({ page }) => {
  await open(page);
  await webTab(page);
  const canvas = page.locator("#web-canvas");
  const box = await canvas.boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.47);
  await expect(page.locator("#web-status")).toHaveText(/^Plucked thread \d+ of \d+: [a-z ]+\.$/);
  await expect(canvas).toHaveAttribute("data-animating", "true");
  expect(Number(await canvas.getAttribute("data-highlight"))).toBeGreaterThanOrEqual(0);
  await expect(canvas).toHaveAttribute("data-animating", "false", { timeout: 15_000 });

  // Dragging pulls a thread while the mouse is held.
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.47);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.56, box.y + box.height * 0.5, { steps: 4 });
  await expect(canvas).toHaveAttribute("data-animating", "true");
  await page.waitForTimeout(300);
  await expect(canvas).toHaveAttribute("data-animating", "true");
  await page.mouse.up();
  await expect(canvas).toHaveAttribute("data-animating", "false", { timeout: 15_000 });
});

test("keyboard: arrow keys choose a thread, Enter and Space pluck it, and so does the button", async ({ page }) => {
  await open(page);
  await webTab(page);
  const canvas = page.locator("#web-canvas");
  await canvas.focus();
  await page.keyboard.press("Home");
  await expect(page.locator("#web-status")).toHaveText(/^Thread 1 of (\d+): radial\.$/);
  const total = Number((await page.locator("#web-status").textContent()).match(/of (\d+)/)[1]);
  expect(total).toBeGreaterThan(28);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#web-status")).toHaveText(`Thread 2 of ${total}: radial.`);
  await expect(canvas).toHaveAttribute("data-highlight", "1");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#web-status")).toHaveText(new RegExp(`^Thread ${total} of ${total}: `));
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page.locator("#web-status")).toHaveText(new RegExp(`^Plucked thread ${total} of ${total}: `));
  await expect(canvas).toHaveAttribute("data-animating", "true");
  await expect(canvas).toHaveAttribute("data-animating", "false", { timeout: 15_000 });
  await page.keyboard.press("Home");
  await page.keyboard.press("Space");
  await expect(page.locator("#web-status")).toHaveText(`Plucked thread 1 of ${total}: radial.`);
  await expect(canvas).toHaveAttribute("data-animating", "true");
  // Space must not scroll the page.
  await page.getByRole("button", { name: "Pluck a thread" }).click();
  await expect(page.locator("#web-status")).toHaveText(`Plucked thread 1 of ${total}: radial.`);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("no animation frames run; a pluck only highlights the thread", async ({ page }) => {
    await countFrames(page);
    await open(page);
    await webTab(page);
    const canvas = page.locator("#web-canvas");
    await expect(page.locator("#motion-note")).toBeVisible();
    await expect(page.getByLabel("Wind")).toBeDisabled();
    await page.waitForTimeout(300);
    const before = await canvasHash(page, "#web-canvas");
    const start = await frames(page);
    await canvas.focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(page.locator("#web-status")).toHaveText(/^Plucked thread 1 of \d+: radial\.$/);
    const box = await canvas.boundingBox();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.47);
    await page.getByRole("button", { name: "Pluck a thread" }).click();
    await page.waitForTimeout(800);
    await expect(canvas).toHaveAttribute("data-animating", "false");
    expect(Number(await canvas.getAttribute("data-highlight"))).toBeGreaterThanOrEqual(0);
    expect(await frames(page)).toBe(start);
    // The highlight is drawn, and it stays still.
    const highlighted = await canvasHash(page, "#web-canvas");
    expect(highlighted.hash).not.toBe(before.hash);
    await page.waitForTimeout(400);
    expect((await canvasHash(page, "#web-canvas")).hash).toBe(highlighted.hash);
  });
});

test("animation stops when the page is hidden, the web is off screen or another tab is chosen", async ({ page }) => {
  await countFrames(page);
  await open(page);
  await webTab(page);
  const canvas = page.locator("#web-canvas");
  await page.getByLabel("Wind").check();
  await expect(canvas).toHaveAttribute("data-animating", "true");
  await page.waitForTimeout(500);
  await expect(canvas).toHaveAttribute("data-animating", "true");

  const setVisibility = (state) =>
    page.evaluate((s) => {
      Object.defineProperty(document, "visibilityState", { value: s, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await setVisibility("hidden");
  await expect(canvas).toHaveAttribute("data-animating", "false");
  const hiddenStart = await frames(page);
  await page.waitForTimeout(500);
  expect(await frames(page)).toBeLessThanOrEqual(hiddenStart + 1);
  await setVisibility("visible");
  await expect(canvas).toHaveAttribute("data-animating", "true");

  await page.setViewportSize({ width: 1280, height: 420 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(canvas).not.toBeInViewport();
  await expect(canvas).toHaveAttribute("data-animating", "false");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(canvas).toHaveAttribute("data-animating", "true");

  await page.getByRole("tab", { name: "Code to art" }).click();
  await expect(canvas).toHaveAttribute("data-animating", "false");
  const codeStart = await frames(page);
  await page.waitForTimeout(500);
  expect(await frames(page)).toBeLessThanOrEqual(codeStart + 1);

  await webTab(page);
  await expect(canvas).toHaveAttribute("data-animating", "true");
  await page.getByLabel("Wind").uncheck();
  await expect(canvas).toHaveAttribute("data-animating", "false", { timeout: 15_000 });
});

test("the same web settings draw identical pixels and SVG; another seed does not", async ({ page }) => {
  await open(page, { hash: "#view=web&type=orb&seed=42&radials=20" });
  const one = await canvasHash(page, "#web-canvas");
  const svg1 = await download(page, "#web-svg");
  expect(svg1.name).toBe("spider-web-orb-42.svg");
  await page.getByRole("button", { name: "New random web" }).click();
  expect((await canvasHash(page, "#web-canvas")).hash).not.toBe(one.hash);
  await page.goto(`${PAGE}#view=web&type=orb&seed=42&radials=20`);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  expect((await canvasHash(page, "#web-canvas")).hash).toBe(one.hash);
  const svg2 = await download(page, "#web-svg");
  expect(svg2.bytes.equals(svg1.bytes)).toBe(true);
});

test("web exports: PNG and SVG of every kind", async ({ page }) => {
  await open(page, { hash: "#view=web&wsize=desktop" });
  for (const type of ["orb", "sheet", "tangle", "cosmic"]) {
    await page.locator(`input[name="webtype"][value="${type}"]`).check();
    const png = await download(page, "#web-png");
    expect(png.name).toBe(`spider-web-${type}-20261216.png`);
    expect([png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)]).toEqual([2560, 1440]);
    const svg = await download(page, "#web-svg");
    expect(svg.name).toBe(`spider-web-${type}-20261216.svg`);
    expect(svg.bytes.length).toBeGreaterThan(10_000);
    await expect(page.locator("#web-status")).toHaveText(`Saved ${svg.name}.`);
  }
});

// --- Links and language ---------------------------------------------------------------------------

test("deep links set every control", async ({ page }) => {
  await open(page, { hash: "#view=web&type=cosmic&radials=40&theme=neon&wsize=desktop&seed=123&dew=0.5" });
  await expect(page.getByRole("tab", { name: "Spider webs" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#panel-code")).toBeHidden();
  await expect(page.getByRole("radio", { name: "Cosmic web" })).toBeChecked();
  await expect(page.getByRole("slider", { name: "Clusters" })).toHaveValue("40");
  await expect(page.locator("#p-dew-out")).toHaveText("50%");
  await expect(page.locator('input[name="theme"][value="neon"]')).toBeChecked();
  await expect(page.locator("#seed-out")).toHaveText("123");
  await expect(page.locator("#web-desc")).toHaveText(/^Cosmic web of 40 clusters joined by \d+ filaments, .* Colours: Neon\. Desktop wallpaper, 2,560 × 1,440 px\.$/);
  const box = await page.locator("#web-canvas").boundingBox();
  expect(box.width / box.height).toBeCloseTo(16 / 9, 1);
  await expect(page.locator("#link-notice")).toBeHidden();

  // A changed hash is applied at once.
  await page.evaluate(() => (window.location.hash = "#view=code&style=helix&palette=ember&size=square"));
  await expect(page.getByRole("tab", { name: "Code to art" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#art-canvas")).toHaveAttribute("data-style", "helix");
  await expect(page.locator('input[name="palette"][value="ember"]')).toBeChecked();
  // A plain fragment such as the skip link changes nothing.
  await page.getByText("Skip to content").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#art-canvas")).toHaveAttribute("data-style", "helix");
});

test("invalid link values are ignored and reported; defaults are used", async ({ page }) => {
  await open(page, { hash: "#view=web&type=evil&radials=999&seed=-1&thickness=abc&style=%3Cscript%3E&unknown=1" });
  await expect(page.locator("#link-notice-text")).toHaveText("Some settings in the link were not valid and were ignored: type, radials, seed, thickness, style.");
  await expect(page.getByRole("radio", { name: "Orb web" })).toBeChecked();
  await expect(page.getByRole("slider", { name: "Radials" })).toHaveValue("28");
  await expect(page.locator("#seed-out")).toHaveText("20261216");
  await expect(page.locator("script")).toHaveCount(1);
});

test("a share link made from a sample shows that sample; other code gets an explanation", async ({ page }) => {
  await open(page, { hash: `#style=flow&var=17&fp=${fp(PY)}` });
  await expect(page.locator("#code")).toHaveValue(PY);
  await expect(page.locator("#art-canvas")).toHaveAttribute("data-fp", fp(PY));
  await expect(page.locator("#link-notice-text")).toHaveText("This link was made from the Python sample, which is now shown.");
  await expect(page.locator("#variation-out")).toHaveText("17");
  await expect(page.getByRole("radio", { name: "Flow field" })).toBeChecked();

  await page.goto(`${PAGE}#fp=0000abcd`);
  await page.reload();
  await expect(page.locator("#link-notice-text")).toHaveText("This link was made from other code (fingerprint 0000abcd). Paste the same code to see the same picture.");
  await expect(page.locator("#code")).toHaveValue(JS);
});

test("with remembered code, a sample link asks before replacing it", async ({ page }) => {
  await open(page, { hash: `#fp=${fp(PY)}`, local: { [`${NS}.remember`]: "1", [`${NS}.code`]: JSON.stringify({ v: 1, code: OWN }) } });
  await expect(page.locator("#code")).toHaveValue(OWN);
  await expect(page.locator("#link-notice-text")).toContainText(`fingerprint ${fp(PY)}`);
  await page.getByRole("button", { name: "Show the Python sample" }).click();
  await expect(page.locator("#code")).toHaveValue(PY);
  await expect(page.locator("#link-notice")).toBeHidden();
});

test("a sample link opened in the same tab never replaces the visitor's own code unasked", async ({ page }) => {
  await open(page);
  // Sample code on screen: following a sample link in the same tab shows that sample.
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, `#fp=${fp(PY)}`);
  await expect(page.locator("#code")).toHaveValue(PY);
  await expect(page.locator("#link-notice-text")).toHaveText("This link was made from the Python sample, which is now shown.");

  // Own code on screen: the link only offers the sample, and loading it offers undo.
  await setCode(page, OWN);
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, `#style=stars&fp=${fp(JS)}`);
  await expect(page.getByRole("radio", { name: "Constellation" })).toBeChecked();
  await expect(page.locator("#link-notice-text")).toContainText(`fingerprint ${fp(JS)}`);
  await expect(page.locator("#code")).toHaveValue(OWN);
  await page.getByRole("button", { name: "Show the JavaScript sample" }).click();
  await expect(page.locator("#code")).toHaveValue(JS);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#code")).toHaveValue(OWN);
});

test("the web share link holds every web setting", async ({ page }) => {
  await open(page, { hash: "#view=web&type=sheet&seed=7&turns=12" });
  await page.getByRole("button", { name: "Copy link" }).click();
  const link = await page.locator("#web-share-url").inputValue();
  expect(link).toMatch(/#view=web&/);
  for (const part of ["type=sheet", "seed=7", "turns=12", "radials=28", "theme="]) expect(link).toContain(part);
});

test("Swedish: texts, number formatting and the choice is remembered", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Svenska" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page).toHaveTitle("Kod till konst – generativ konst och spindelnät");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kod till konst");
  await expect(page.locator("#art-desc")).toHaveText(/^Kodnät av 12 rader JavaScript: 12 nyckelord, 23 namn, 3 strängar, 6 tal, 1 kommentar och 57 operatorer\. Färgskala: (Midnatt|Papper)\. Kvadrat, 2\u00a0048 × 2\u00a0048 px\.$/);
  await expect(page.getByLabel("Kom ihåg min kod i den här webbläsaren")).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "Stjärnbild" })).toBeVisible();
  await expect(page.locator("#detected")).toHaveText("Igenkänt: JavaScript");
  expect(await page.evaluate((k) => localStorage.getItem(k), `${NS}.lang`)).toBe("sv");
  await page.getByRole("tab", { name: "Spindelnät" }).click();
  await expect(page.locator("#web-desc")).toHaveText(/^Hjulnät med 28 radier, 26 spiralvarv, \d+ daggdroppar och \d+\u00a0% av spiralen trasig\./);
  await page.getByRole("slider", { name: "Spiralavstånd" }).fill("1.5");
  await expect(page.locator("#p-spacing-out")).toHaveText("1,50");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kod till konst");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Code to art");
});

test.describe("a Swedish browser", () => {
  test.use({ locale: "sv-SE" });
  test("gets Swedish on the first visit", async ({ page }) => {
    await open(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("tab", { name: "Kod till konst" })).toHaveAttribute("aria-selected", "true");
    expect(await storageKeys(page)).toEqual([]);
  });
});

test("tabs work with the arrow keys", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Code to art" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Spider webs" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Spider webs" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#panel-web")).toBeVisible();
  await page.keyboard.press("Home");
  await expect(page.locator("#panel-code")).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.locator("#panel-web")).toBeVisible();
});
