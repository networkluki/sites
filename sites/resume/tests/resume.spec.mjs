// Unit tests for import validation, plain-text sanitising and helpers, and end-to-end
// tests for layouts, accent colour, editing, persistence, export/import, print and phones.
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import {
  DEFAULT_ACCENT,
  LIMITS,
  SCHEMA_URL,
  contrastRatio,
  exportResume,
  formatDate,
  formatRange,
  getAt,
  normalizePrefs,
  parseResumeJson,
  readableAccent,
  sanitizePlainText,
  setAt,
  splitList,
  validateResume,
} from "../resume-model.js";
import { EXAMPLE_NAME, EXAMPLE_RESUME } from "../resume-data.js";

const URL = "/sites/resume/";
const KEY_DATA = "sites.resume.data.v1";
const KEY_PREFS = "sites.resume.prefs.v1";
const clone = (v) => structuredClone(v);
const minimal = (extra = {}) => ({ basics: { name: "Sam Sample" }, ...extra });

test.describe("plain-text sanitising", () => {
  test("collapses whitespace, strips control and invisible characters, keeps markup as text", () => {
    expect(sanitizePlainText("  Hello\n\tworld  ")).toBe("Hello world");
    expect(sanitizePlainText("a\u0000b\u0007c\u001bd")).toBe("abcd");
    expect(sanitizePlainText("evil‮txt.exe")).toBe("eviltxt.exe"); // right-to-left override
    expect(sanitizePlainText("zero​width﻿")).toBe("zerowidth");
    expect(sanitizePlainText("<b>bold</b> & <img src=x onerror=alert(1)>")).toBe("<b>bold</b> & <img src=x onerror=alert(1)>");
    expect(sanitizePlainText(null)).toBe("");
    expect(sanitizePlainText(42)).toBe("42");
    expect(sanitizePlainText("é")).toBe("é"); // NFC
  });

  test("limits length without cutting emoji in half", () => {
    expect(sanitizePlainText("abcdef", 3)).toBe("abc");
    const out = sanitizePlainText("😀😀😀", 2);
    expect(out).toBe("😀😀");
    expect(out.length).toBe(4); // two surrogate pairs
    expect(sanitizePlainText("x".repeat(5000)).length).toBe(LIMITS.long);
  });

  test("splits keyword lists", () => {
    expect(splitList(" SQL, Python ,, dbt ,")).toEqual(["SQL", "Python", "dbt"]);
    expect(splitList("a,".repeat(100)).length).toBe(LIMITS.keywords);
  });
});

test.describe("import validation", () => {
  test("accepts the example and a minimal résumé", () => {
    const result = validateResume(clone(EXAMPLE_RESUME));
    expect(result.ok).toBe(true);
    expect(result.resume).toEqual(EXAMPLE_RESUME);
    expect(result.ignored).toEqual([]);
    expect(validateResume(minimal())).toEqual({ ok: true, resume: { $schema: SCHEMA_URL, basics: { name: "Sam Sample" } }, ignored: [] });
  });

  test("uses the JSON Resume field names", () => {
    const doc = exportResume(EXAMPLE_RESUME, new Date("2026-12-13T10:00:00Z"));
    expect(Object.keys(doc)).toEqual(["$schema", "basics", "work", "projects", "education", "certificates", "skills", "languages", "meta"]);
    expect(doc.$schema).toBe("https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json");
    expect(Object.keys(doc.basics)).toEqual(["name", "label", "email", "phone", "url", "summary", "location", "profiles"]);
    expect(Object.keys(doc.work[1])).toEqual(["name", "position", "location", "startDate", "endDate", "summary", "highlights"]);
    expect(Object.keys(doc.education[0])).toEqual(["institution", "area", "studyType", "startDate", "endDate", "courses"]);
    expect(Object.keys(doc.certificates[0])).toEqual(["name", "issuer", "date"]);
    expect(Object.keys(doc.basics.profiles[0])).toEqual(["network", "username", "url"]);
    expect(doc.meta).toEqual({ version: "v1.0.0", lastModified: "2026-12-13T10:00:00" });
    // The export can be imported again unchanged.
    expect(validateResume(doc).resume).toEqual(EXAMPLE_RESUME);
  });

  test("rejects documents that are not résumés", () => {
    expect(parseResumeJson("")).toEqual({ ok: false, error: "The file is empty" });
    expect(parseResumeJson("{nope")).toEqual({ ok: false, error: "The file is not valid JSON" });
    expect(parseResumeJson("[]").ok).toBe(false);
    expect(parseResumeJson('"text"').ok).toBe(false);
    expect(validateResume({}).error).toBe("basics is missing");
    expect(validateResume({ basics: { name: "   " } }).error).toBe("basics.name is missing");
    expect(validateResume({ basics: { name: 7 } }).error).toBe("basics.name must be text");
  });

  test("fails closed on wrong types, bad dates, unsafe URLs and bad emails", () => {
    const cases = [
      [minimal({ work: {} }), "work must be a list"],
      [minimal({ work: ["x"] }), "work[0] must be an object"],
      [minimal({ work: [{ highlights: "one" }] }), "work[0].highlights must be a list of text"],
      [minimal({ work: [{ highlights: [1, 2] }] }), "work[0].highlights must be a list of text"],
      [minimal({ work: [{ startDate: "March 2020" }] }), "work[0].startDate must be a date like 2024, 2024-05 or 2024-05-31"],
      [minimal({ projects: [{ url: "javascript:alert(1)" }] }), "projects[0].url must be an http(s) URL"],
      [minimal({ projects: [{ url: "data:text/html,<script>alert(1)</script>" }] }), "projects[0].url must be an http(s) URL"],
      [{ basics: { name: "A", url: "ftp://example.com" } }, "basics.url must be an http(s) URL"],
      [{ basics: { name: "A", email: "not an email" } }, "basics.email must be an email address"],
      [{ basics: { name: "A", profiles: [{ url: "vbscript:x" }] } }, "basics.profiles[0].url must be an http(s) URL"],
      [minimal({ skills: [{ keywords: "SQL" }] }), "skills[0].keywords must be a list of text"],
      [minimal({ work: Array.from({ length: LIMITS.entries + 1 }, () => ({})) }), `work has more than ${LIMITS.entries} entries`],
    ];
    for (const [doc, error] of cases) expect(validateResume(doc), error).toEqual({ ok: false, error });
  });

  test("drops unknown fields, reports them, and cleans text", () => {
    const result = validateResume({
      basics: { name: "  Sam\u0000 Sample ", image: "https://example.com/me.jpg", nickname: "S" },
      work: [{ position: "Dev\n\nOps", highlights: ["  ok  ", ""], secret: "x" }],
      __proto__: { polluted: true },
      awards: [{ title: "x" }],
      meta: { version: "v1.0.0" },
    });
    expect(result.ok).toBe(true);
    expect(result.resume.basics).toEqual({ name: "Sam Sample" });
    expect(result.resume.work).toEqual([{ position: "Dev Ops", highlights: ["ok"] }]);
    expect(result.ignored).toEqual(expect.arrayContaining(["basics.nickname", "basics.image", "work[0].secret", "awards"]));
    expect({}.polluted).toBeUndefined();
    expect(validateResume(JSON.parse('{"basics":{"name":"A"},"__proto__":{"x":1}}')).ok).toBe(true);
    expect({}.x).toBeUndefined();
  });

  test("normalises URLs and keeps valid dates", () => {
    const result = validateResume({ basics: { name: "A", url: "https://example.com" }, education: [{ startDate: "2014", endDate: "2017-06-30" }] });
    expect(result.resume.basics.url).toBe("https://example.com/");
    expect(result.resume.education[0]).toEqual({ startDate: "2014", endDate: "2017-06-30" });
  });
});

test.describe("helpers", () => {
  test("paths read and write copies, and refuse prototype keys", () => {
    expect(getAt(EXAMPLE_RESUME, "work.0.highlights.1")).toBe(EXAMPLE_RESUME.work[0].highlights[1]);
    expect(getAt(EXAMPLE_RESUME, "work.9.position")).toBeUndefined();
    const next = setAt(EXAMPLE_RESUME, "basics.label", "New label");
    expect(next.basics.label).toBe("New label");
    expect(EXAMPLE_RESUME.basics.label).not.toBe("New label");
    expect(() => setAt(EXAMPLE_RESUME, "basics.nope", "x")).toThrow();
    expect(() => setAt(EXAMPLE_RESUME, "__proto__.polluted", "x")).toThrow();
    expect(() => getAt(EXAMPLE_RESUME, "constructor.prototype")).toThrow();
  });

  test("formats dates and ranges", () => {
    expect(formatDate("2022-03")).toBe("Mar 2022");
    expect(formatDate("2017")).toBe("2017");
    expect(formatDate("2017-12-31")).toBe("Dec 2017");
    expect(formatDate("2017-13")).toBe("2017");
    expect(formatDate("soon")).toBe("");
    expect(formatRange("2022-03", undefined)).toBe("Mar 2022 – Present");
    expect(formatRange("2014", "2017")).toBe("2014 – 2017");
    expect(formatRange(undefined, undefined)).toBe("");
  });

  test("accent colours are darkened for readable text", () => {
    expect(readableAccent(DEFAULT_ACCENT)).toBe(DEFAULT_ACCENT);
    const light = readableAccent("#ffd400");
    expect(light).not.toBe("#ffd400");
    expect(contrastRatio(light, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(readableAccent("not a colour")).toBe(DEFAULT_ACCENT);
    expect(normalizePrefs({ layout: "modern", accent: "#ABCDEF" })).toEqual({ layout: "modern", accent: "#abcdef" });
    expect(normalizePrefs({ layout: "<script>", accent: "red" })).toEqual({ layout: "classic", accent: DEFAULT_ACCENT });
    expect(normalizePrefs("junk")).toEqual({ layout: "classic", accent: DEFAULT_ACCENT });
  });
});

// --- end-to-end ---------------------------------------------------------------------

const sheet = (page) => page.locator("#resume");
const editable = (page, path) => page.locator(`#resume [data-path="${path}"]`);

async function pdfPages(page) {
  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true });
  return (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
}

test.describe("page", () => {
  test("shows the fictional example with a visible note and no console errors", async ({ page }) => {
    const errors = [];
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(URL);
    await expect(sheet(page).locator(".name")).toHaveText(EXAMPLE_NAME);
    await expect(page.locator("#fiction-note")).toContainText("Fictional example");
    await expect(sheet(page).locator(".sheet-note")).toBeVisible();
    for (const title of ["Profile", "Skills", "Experience", "Projects", "Education", "Certifications", "Languages", "Links"]) {
      await expect(sheet(page).getByRole("heading", { name: title, exact: true })).toBeVisible();
    }
    await expect(sheet(page).locator(".skill-grid dt")).toHaveText(["Data engineering", "Analytics", "Cloud", "Programming", "Security basics"]);
    await expect(sheet(page).locator('a[href="mailto:alex@example.com"]')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("layout switch renders one or two columns and is remembered", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(URL);
    await expect(sheet(page)).toHaveAttribute("data-layout", "classic");
    await expect(sheet(page).locator(".side")).toHaveCount(0);

    await page.getByLabel("Modern (two columns)").check();
    await expect(sheet(page)).toHaveAttribute("data-layout", "modern");
    const side = await sheet(page).locator(".side").boundingBox();
    const main = await sheet(page).locator(".main").boundingBox();
    expect(side.x + side.width).toBeLessThanOrEqual(main.x + 1); // side by side
    expect(Math.abs(side.y - main.y)).toBeLessThan(2);
    await expect(sheet(page).locator(".side").getByRole("heading", { name: "Skills" })).toBeVisible();
    await expect(sheet(page).locator(".main").getByRole("heading", { name: "Experience" })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Modern (two columns)")).toBeChecked();
    await expect(sheet(page)).toHaveAttribute("data-layout", "modern");
    await page.getByLabel("Classic (one column)").check();
    await expect(sheet(page)).toHaveAttribute("data-layout", "classic");
  });

  test("accent colour applies to headings, keeps text readable and persists", async ({ page }) => {
    await page.goto(URL);
    const title = sheet(page).locator(".sec-title").first();
    await expect(title).toHaveCSS("color", "rgb(31, 111, 139)");

    await page.getByRole("button", { name: "Purple" }).click();
    await expect(page.getByRole("button", { name: "Purple" })).toHaveAttribute("aria-pressed", "true");
    await expect(title).toHaveCSS("color", "rgb(122, 63, 176)");
    await expect(page.locator("#accent")).toHaveValue("#7a3fb0");

    // A very light custom colour is darkened for text but kept for rules.
    await page.locator("#accent").fill("#ffd400");
    await expect(page.locator("#accent-note")).toContainText("darker");
    const [color, border] = await title.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).borderBottomColor]);
    expect(border).toBe("rgb(255, 212, 0)");
    expect(color).not.toBe("rgb(255, 212, 0)");

    await page.reload();
    await expect(page.locator("#accent")).toHaveValue("#ffd400");
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY_PREFS))).toEqual({ layout: "classic", accent: "#ffd400" });
  });

  test("edit mode: plain-text fields, persistence across reloads and reset with undo", async ({ page }) => {
    await page.goto(URL);
    await expect(editable(page, "basics.summary")).not.toHaveAttribute("contenteditable");
    await page.getByRole("button", { name: "Edit text" }).click();
    await expect(page.locator("#edit-toggle")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#edit-help")).toBeVisible();
    const summary = editable(page, "basics.summary");
    await expect(summary).toHaveAttribute("contenteditable", "plaintext-only");
    await expect(page.getByRole("textbox", { name: "Header summary" })).toBeVisible();

    await summary.fill("Builds dependable data platforms.");
    await editable(page, "work.0.highlights.0").fill("Shipped a new pipeline.");
    await editable(page, "skills.0.keywords").fill("SQL,  Rust , ");
    await editable(page, "skills.0.keywords").press("Enter"); // Enter finishes the field
    await expect(page.locator("#save-status")).toHaveText("Saved in this browser.");
    await page.getByRole("button", { name: "Done editing" }).click();
    await expect(editable(page, "skills.0.keywords")).toHaveText("SQL, Rust");

    await page.reload();
    await expect(editable(page, "basics.summary")).toHaveText("Builds dependable data platforms.");
    await expect(editable(page, "work.0.highlights.0")).toHaveText("Shipped a new pipeline.");
    const stored = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY_DATA));
    expect(stored.version).toBe(1);
    expect(stored.resume.skills[0].keywords).toEqual(["SQL", "Rust"]);

    await page.getByRole("button", { name: "Reset to example" }).click();
    await expect(editable(page, "basics.summary")).toHaveText(EXAMPLE_RESUME.basics.summary);
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY_DATA)).toBeNull();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(editable(page, "basics.summary")).toHaveText("Builds dependable data platforms.");
    await page.getByRole("button", { name: "Reset to example" }).click();
    await page.reload();
    await expect(editable(page, "basics.summary")).toHaveText(EXAMPLE_RESUME.basics.summary);
  });

  test("pasted HTML and typed markup stay plain text", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("button", { name: "Edit text" }).click();
    const label = editable(page, "basics.label");
    await label.fill("");
    await label.focus();
    await label.evaluate((el) => {
      const data = new DataTransfer();
      data.setData("text/html", '<img src=x onerror="window.__xss=1"><b>Bold</b>');
      data.setData("text/plain", "Pasted\nlabel‮");
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(label).toHaveText("Pasted label");
    await expect(sheet(page).locator("img, b")).toHaveCount(0);

    const name = editable(page, "basics.name");
    await name.fill('<img src=x onerror="window.__xss=1">');
    await page.getByRole("button", { name: "Done editing" }).click();
    await page.reload();
    await expect(sheet(page).locator(".name")).toHaveText('<img src=x onerror="window.__xss=1">');
    await expect(sheet(page).locator("img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    // Not the example any more: the in-sheet fictional note is hidden.
    await expect(sheet(page).locator(".sheet-note")).toBeHidden();
  });

  test("an empty name is refused and the previous name is kept", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("button", { name: "Edit text" }).click();
    await editable(page, "basics.name").fill("");
    await expect(page.locator("#save-status")).toContainText("cannot be empty");
    await editable(page, "basics.label").click();
    await expect(editable(page, "basics.name")).toHaveText(EXAMPLE_NAME);
  });

  test("an incomplete email is not saved, so a reload keeps every other edit", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("button", { name: "Edit text" }).click();
    await editable(page, "basics.label").fill("Platform engineer");
    const email = editable(page, "basics.email");
    await email.fill("sam@");
    await expect(page.locator("#save-status")).toContainText("not a complete email address");
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await editable(page, "basics.label").click();
    await expect(email).toHaveText(EXAMPLE_RESUME.basics.email);
    await expect(email).not.toHaveAttribute("aria-invalid");

    await email.fill("sam@example.org");
    await expect(page.locator("#save-status")).toHaveText("Saved in this browser.");
    await email.fill("");
    await expect(page.locator("#save-status")).toHaveText("Saved in this browser.");
    await email.fill("sam@example.org");
    await email.fill("sam@example");
    await page.getByRole("button", { name: "Done editing" }).click();
    await page.reload();
    await expect(page.locator("#notice")).toBeHidden();
    await expect(editable(page, "basics.label")).toHaveText("Platform engineer");
    await expect(editable(page, "basics.email")).toHaveText("sam@example.org");
    const backups = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes(".corrupt-")));
    expect(backups).toEqual([]);
  });

  test("JSON export and import round-trip, with validation", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("button", { name: "Edit text" }).click();
    await editable(page, "basics.label").fill("Platform engineer");
    await page.getByRole("button", { name: "Done editing" }).click();

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON" }).click()]);
    expect(download.suggestedFilename()).toBe("resume.json");
    const exported = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(exported.$schema).toBe(SCHEMA_URL);
    expect(exported.basics.label).toBe("Platform engineer");
    expect(exported.meta.version).toBe("v1.0.0");

    await page.getByRole("button", { name: "Reset to example" }).click();
    await expect(editable(page, "basics.label")).toHaveText(EXAMPLE_RESUME.basics.label);

    const modified = { ...exported, basics: { ...exported.basics, name: "Jordan Placeholder" }, awards: [{ title: "Ignored" }] };
    await page.locator("#import").setInputFiles({ name: "cv.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(modified)) });
    await expect(page.locator("#toast-text")).toHaveText("Imported cv.json; ignored 1 field this page does not show.");
    await expect(sheet(page).locator(".name")).toHaveText("Jordan Placeholder");
    await expect(editable(page, "basics.label")).toHaveText("Platform engineer");

    // Export again: same content as imported (apart from the timestamp and ignored fields).
    const [again] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON" }).click()]);
    const second = JSON.parse(await readFile(await again.path(), "utf8"));
    const { meta: _a, awards: _b, ...expected } = modified;
    const { meta: _c, ...actual } = second;
    expect(actual).toEqual(expected);

    await page.reload();
    await expect(sheet(page).locator(".name")).toHaveText("Jordan Placeholder");

    // Invalid files change nothing.
    await page.locator("#import").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{oops") });
    await expect(page.locator("#notice-text")).toHaveText("Import failed: The file is not valid JSON. Nothing was changed.");
    const evil = { basics: { name: "X", url: "javascript:alert(1)" } };
    await page.locator("#import").setInputFiles({ name: "evil.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(evil)) });
    await expect(page.locator("#notice-text")).toHaveText("Import failed: basics.url must be an http(s) URL. Nothing was changed.");
    const huge = Buffer.alloc(LIMITS.importBytes + 1, 0x20);
    await page.locator("#import").setInputFiles({ name: "huge.json", mimeType: "application/json", buffer: huge });
    await expect(page.locator("#notice-text")).toContainText("Import refused: huge.json is larger than");
    await expect(sheet(page).locator(".name")).toHaveText("Jordan Placeholder");
    // Imported links only become anchors when they are http(s).
    const hrefs = await sheet(page).locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    for (const href of hrefs) expect(href).toMatch(/^(https?:|mailto:|tel:)/);
  });

  test("corrupt stored data is backed up, not overwritten", async ({ page }) => {
    await page.goto(URL);
    await page.evaluate(([k, p]) => {
      localStorage.setItem(k, '{"version":1,"resume":{"basics":{}}}');
      localStorage.setItem(p, "{not json");
    }, [KEY_DATA, KEY_PREFS]);
    await page.reload();
    await expect(page.locator("#notice-text")).toContainText("unreadable (basics.name is missing)");
    await expect(sheet(page).locator(".name")).toHaveText(EXAMPLE_NAME);
    await expect(sheet(page)).toHaveAttribute("data-layout", "classic");
    const backups = await page.evaluate((k) => Object.keys(localStorage).filter((key) => key.startsWith(`${k}.corrupt-`)).map((key) => localStorage.getItem(key)), KEY_DATA);
    expect(backups).toEqual(['{"version":1,"resume":{"basics":{}}}']);
  });

  test("print emulation hides the controls and fits A4: classic on two pages, modern on one", async ({ page }) => {
    await page.goto(URL);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("#toolbar")).toBeHidden();
    await expect(page.locator(".app-head")).toBeHidden();
    await expect(sheet(page)).toBeVisible();
    expect(await pdfPages(page)).toBe(2);
    // page.pdf() uses print CSS unless screen media is emulated, so reset the emulation.
    await page.emulateMedia({ media: null });
    await page.getByLabel("Modern (two columns)").check();
    expect(await pdfPages(page)).toBe(1);
    // Edit mode outlines never print.
    await page.getByRole("button", { name: "Edit text" }).click();
    await page.emulateMedia({ media: "print" });
    await expect(editable(page, "basics.summary")).toHaveCSS("outline-style", "none");
    expect(await pdfPages(page)).toBe(1);
  });

  test("the modern layout fits its A4 page with room to spare, so wider fonts still fit", async ({ page }) => {
    // A4 with the @page margins (13 mm top and bottom, 14 mm left and right) at 96 dpi.
    const mm = 96 / 25.4;
    const printable = { width: Math.round((210 - 28) * mm), height: Math.round((297 - 26) * mm) };
    await page.setViewportSize(printable);
    await page.goto(URL);
    await page.getByLabel("Modern (two columns)").check();
    await page.emulateMedia({ media: "print" });
    const height = await sheet(page).evaluate((el) => el.getBoundingClientRect().height);
    // At most 98 %: DejaVu Sans, the default sans on many Linux systems, needs about 1.5 %
    // more height than narrower system fonts.
    expect(height).toBeLessThanOrEqual(printable.height * 0.98);
  });

  for (const [width, height] of [[360, 740], [320, 640]]) {
    test(`no horizontal scrolling at ${width} px in both layouts`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(URL);
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      await page.getByLabel("Modern (two columns)").check();
      expect(await overflow()).toBeLessThanOrEqual(0);
      const side = await sheet(page).locator(".side").boundingBox();
      const main = await sheet(page).locator(".main").boundingBox();
      expect(main.y).toBeGreaterThan(side.y); // stacked on phones
      await page.getByRole("button", { name: "Edit text" }).click();
      expect(await overflow()).toBeLessThanOrEqual(0);
    });
  }
});
