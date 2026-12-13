// Unit tests for the chart data (every point has a source) and chart scales, and
// end-to-end tests for the contents/scroll-spy, charts and data tables, colour scheme,
// print emulation, failure handling and narrow phones.
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { bandScale, barPath, formatTick, formatValue, isHttpsUrl, layoutBars, linearScale, niceStep, niceTicks, validateReportData } from "../chart-scale.js";

const URL = "/sites/cybersecurity-report/";
const KEY_THEME = "sites.cybersecurity-report.theme";
const data = JSON.parse(await readFile(new globalThis.URL("../data.json", import.meta.url), "utf8"));
const html = await readFile(new globalThis.URL("../index.html", import.meta.url), "utf8");
const clone = (v) => structuredClone(v);
const chartById = (id) => data.charts.find((c) => c.id === id);

test.describe("report data", () => {
  test("every data point has an https source URL that is in the references", () => {
    expect(validateReportData(data)).toEqual([]);
    const listed = new Set(data.sources.map((s) => s.url));
    let count = 0;
    for (const chart of data.charts) {
      for (const point of chart.points) {
        for (const series of chart.series) {
          const value = point.values[series.key];
          const source = point.sources[series.key];
          expect(Number.isFinite(value), `${chart.id} ${point.label}`).toBe(true);
          expect(isHttpsUrl(source), `${chart.id} ${point.label} ${series.key}`).toBe(true);
          expect(listed.has(source)).toBe(true);
          count += 1;
        }
      }
    }
    expect(count).toBe(5 + 10 + 12 + 8);
  });

  test("every data source appears in the page's reference list with the same URL", () => {
    for (const source of data.sources) {
      const match = new RegExp(`<li id="ref-${source.id}">([\\s\\S]*?)</li>`).exec(html);
      expect(match, source.id).not.toBeNull();
      expect(match[1]).toContain(`href="${source.url}"`);
    }
  });

  test("citations point at existing references and carry the right number", () => {
    const refs = Array.from(html.matchAll(/<li id="(ref-[a-z0-9-]+)">/g), (m) => m[1]);
    expect(refs.length).toBe(data.sources.length);
    const cites = Array.from(html.matchAll(/<a class="cite" href="#(ref-[a-z0-9-]+)">\[(\d+)\]<\/a>/g));
    expect(cites.length).toBeGreaterThan(40);
    for (const [, id, number] of cites) {
      expect(refs.indexOf(id) + 1, id).toBe(Number(number));
    }
    // Every reference is cited at least once.
    for (const id of refs) expect(cites.some((c) => c[1] === id), id).toBe(true);
    // No stray class="cite" links in another format.
    expect((html.match(/class="cite"/g) || []).length).toBe(cites.length);
  });

  test("KEV figures are internally consistent with the text", () => {
    const perYear = chartById("kev-per-year");
    const total = perYear.points.reduce((sum, p) => sum + p.values.added, 0);
    expect(total).toBe(1826);
    expect(html).toContain("1,826 entries");
    for (const p of perYear.points) expect(p.values.ransomware).toBeLessThanOrEqual(p.values.added);
    const vendors = chartById("kev-vendors").points.map((p) => p.values.entries);
    expect(vendors).toEqual([...vendors].sort((a, b) => b - a));
    expect(perYear.points.at(-1).values.added).toBe(342);
    expect(html).toContain("342 entries in 2026");
  });

  test("the validator rejects missing, insecure or unlisted sources and bad values", () => {
    const noSource = clone(data);
    delete noSource.charts[0].points[2].sources.losses;
    expect(validateReportData(noSource)).toEqual(["chart ic3-losses / 2023 / losses: no https source URL"]);
    const insecure = clone(data);
    insecure.charts[0].points[0].sources.losses = "http://www.ic3.gov/report.pdf";
    expect(validateReportData(insecure)[0]).toMatch(/no https source URL/);
    const unlisted = clone(data);
    unlisted.charts[1].points[0].sources.y2026 = "https://example.org/made-up";
    expect(validateReportData(unlisted)[0]).toMatch(/is not in the references/);
    const negative = clone(data);
    negative.charts[2].points[0].values.added = -1;
    expect(validateReportData(negative)[0]).toMatch(/not a non-negative number/);
    const text = clone(data);
    text.charts[3].points[0].values.entries = "395";
    expect(validateReportData(text)[0]).toMatch(/not a non-negative number/);
    expect(validateReportData(null)).toEqual(["data is not an object"]);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
  });
});

test.describe("chart scales", () => {
  test("nice steps and ticks start at zero and cover the maximum", () => {
    expect(niceStep(12.4)).toBe(20);
    expect(niceStep(4.18)).toBe(5);
    expect(niceStep(0.23)).toBe(0.25);
    expect(niceStep(0)).toBe(1);
    expect(niceTicks(20.9).ticks).toEqual([0, 5, 10, 15, 20, 25]);
    expect(niceTicks(395).ticks).toEqual([0, 100, 200, 300, 400]);
    expect(niceTicks(62).ticks).toEqual([0, 20, 40, 60, 80]);
    expect(niceTicks(555).ticks).toEqual([0, 200, 400, 600]);
    expect(niceTicks(100).ticks).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(Number.NaN).ticks).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    for (const chart of data.charts) {
      const max = Math.max(...chart.points.flatMap((p) => chart.series.map((s) => p.values[s.key])));
      const { ticks } = niceTicks(max);
      expect(ticks[0]).toBe(0);
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(max);
      expect(ticks.at(-1) - ticks.at(-2)).toBeGreaterThan(ticks.at(-1) - max - 1e-9); // no empty interval at the top
    }
  });

  test("linear and band scales map domains to ranges", () => {
    const y = linearScale([0, 25], [250, 0]);
    expect(y(0)).toBe(250);
    expect(y(25)).toBe(0);
    expect(y(10)).toBe(150);
    expect(y.invert(150)).toBe(10);
    expect(() => linearScale([5, 5], [0, 1])).toThrow();
    const band = bandScale(5, [0, 500], 0.3);
    expect(band.step).toBe(100);
    expect(band.bandwidth).toBeCloseTo(70);
    expect(band.start(0)).toBeCloseTo(15);
    expect(band.center(4)).toBeCloseTo(450);
    expect(() => bandScale(0, [0, 1])).toThrow();
  });

  test("bar lengths are proportional to values and stay inside the plot", () => {
    const box = { x: 40, y: 20, width: 600, height: 240 };
    for (const chart of data.charts) {
      const layout = layoutBars(chart, box);
      expect(layout.bars).toHaveLength(chart.points.length * chart.series.length);
      expect(layout.thickness).toBeLessThanOrEqual(24);
      const vertical = chart.orientation === "vertical";
      const full = vertical ? box.height : box.width;
      for (const bar of layout.bars) {
        const length = vertical ? bar.height : bar.width;
        expect(length / full, `${chart.id} ${bar.value}`).toBeCloseTo(bar.value / layout.max, 6);
        expect(bar.x).toBeGreaterThanOrEqual(box.x - 1e-6);
        expect(bar.y).toBeGreaterThanOrEqual(box.y - 1e-6);
        expect(bar.x + bar.width).toBeLessThanOrEqual(box.x + box.width + 1e-6);
        expect(bar.y + bar.height).toBeLessThanOrEqual(box.y + box.height + 1e-6);
      }
    }
  });

  test("bar paths have a rounded data end and a square baseline, values are formatted", () => {
    const column = barPath({ x: 10, y: 20, width: 20, height: 100 });
    expect(column.startsWith("M10,120V24A4,4")).toBe(true);
    expect(column.endsWith("V120Z")).toBe(true);
    const bar = barPath({ x: 0, y: 0, width: 50, height: 6 }, "right");
    expect(bar).toContain("A3,3"); // radius limited by thickness
    expect(barPath({ x: 0, y: 0, width: 0, height: 0 })).not.toContain("NaN");
    expect(formatValue(20.9, "usd-billions")).toBe("$20.9 bn");
    expect(formatValue(48, "percent")).toBe("48%");
    expect(formatValue(1826, "number")).toBe("1,826");
    expect(formatTick(25, "usd-billions")).toBe("$25");
  });
});

// --- end-to-end ---------------------------------------------------------------------

const tocLink = (page, name) => page.locator("#toc").getByRole("link", { name, exact: true });

test.describe("page", () => {
  test("renders every chart with a text alternative and no console errors", async ({ page }) => {
    const errors = [];
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(URL);
    for (const chart of data.charts) {
      const figure = page.locator(`figure[data-chart="${chart.id}"]`);
      const svg = figure.locator("svg[role='img']");
      await expect(svg).toBeVisible();
      await expect(svg.locator("title").first()).toHaveText(chart.title);
      await expect(svg.locator("desc")).toHaveText(chart.summary);
      await expect(figure.locator(".chart-summary")).toContainText(chart.summary);
      await expect(figure.locator(".bar")).toHaveCount(chart.points.length * chart.series.length);
      await expect(figure.locator(".legend li")).toHaveCount(chart.series.length > 1 ? chart.series.length : 0);
    }
    await expect(page.locator(".report-head time")).toHaveText("13 December 2026");
    await expect(page.locator(".disclaimer")).toContainText("example report");
    expect(errors).toEqual([]);
  });

  test("bars in the page are drawn to scale", async ({ page }) => {
    await page.goto(URL);
    const heights = await page.locator('figure[data-chart="ic3-losses"] .bar').evaluateAll((bars) => bars.map((b) => [Number(b.dataset.value), b.getBBox().height]));
    const [maxValue, maxHeight] = heights.at(-1);
    for (const [value, height] of heights) expect(height / maxHeight).toBeCloseTo(value / maxValue, 2);
    const widths = await page.locator('figure[data-chart="kev-vendors"] .bar').evaluateAll((bars) => bars.map((b) => [Number(b.dataset.value), b.getBBox().width]));
    for (const [value, width] of widths) expect(width / widths[0][1]).toBeCloseTo(value / widths[0][0], 2);
  });

  test("data tables open from each chart and list every value with its source", async ({ page }) => {
    await page.goto(URL);
    for (const chart of data.charts) {
      const figure = page.locator(`figure[data-chart="${chart.id}"]`);
      const toggle = figure.getByRole("button", { name: "Show data table" });
      const table = figure.locator("table");
      await expect(table).toBeHidden();
      await toggle.click();
      await expect(figure.getByRole("button", { name: "Hide data table" })).toHaveAttribute("aria-expanded", "true");
      await expect(table).toBeVisible();
      await expect(table.locator("caption")).toHaveText(`Data: ${chart.title}`);
      await expect(table.locator("thead th")).toHaveText([chart.orientation === "horizontal" ? "Category" : "Year", ...chart.series.map((s) => s.label), "Source"]);
      const rows = table.locator("tbody tr");
      await expect(rows).toHaveCount(chart.points.length);
      for (const [i, point] of chart.points.entries()) {
        const row = rows.nth(i);
        await expect(row.locator("th")).toHaveText(point.label);
        await expect(row.locator("td.num")).toHaveText(chart.series.map((s) => formatValue(point.values[s.key], chart.format)));
        const hrefs = await row.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
        expect(hrefs.sort()).toEqual([...new Set(chart.series.map((s) => point.sources[s.key]))].sort());
      }
      await figure.getByRole("button", { name: "Hide data table" }).click();
      await expect(table).toBeHidden();
    }
  });

  test("hovering a bar shows a tooltip with its value", async ({ page }) => {
    await page.goto(URL);
    const figure = page.locator('figure[data-chart="ic3-losses"]');
    await figure.locator(".bar").last().hover();
    await expect(figure.locator(".chart-tooltip")).toBeVisible();
    await expect(figure.locator(".chart-tooltip")).toHaveText("2025, Reported losses: $20.9 bn");
    await page.mouse.move(5, 5);
    await expect(figure.locator(".chart-tooltip")).toBeHidden();
  });

  test("contents links navigate to sections and mark the current one", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(URL);
    await expect(tocLink(page, "Executive summary")).toHaveAttribute("aria-current", "true");
    await tocLink(page, "Ransomware").click();
    await expect(page).toHaveURL(/#ransomware$/);
    await expect(tocLink(page, "Ransomware")).toHaveAttribute("aria-current", "true");
    await expect(tocLink(page, "Executive summary")).not.toHaveAttribute("aria-current", "true");
    await expect.poll(() => page.locator("#ransomware").evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBeLessThan(60);
    // A link to a section near the end stays marked even though the page cannot scroll it to the top.
    await tocLink(page, "Glossary").click();
    await expect(tocLink(page, "Glossary")).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#toc a[aria-current]")).toHaveCount(1);
  });

  test("scroll-spy follows the reader's scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(URL);
    for (const [id, name] of [["vulnerabilities", "Vulnerability exploitation"], ["supply-chain", "Supply chain and third parties"], ["methodology", "Methodology and sources"]]) {
      await page.evaluate((target) => {
        const top = document.getElementById(target).getBoundingClientRect().top + window.scrollY - 40;
        window.scrollTo({ top, behavior: "instant" });
      }, id);
      await expect(tocLink(page, name)).toHaveAttribute("aria-current", "true");
      await expect(page.locator("#toc a[aria-current]")).toHaveCount(1);
    }
    await page.mouse.wheel(0, 100000);
    await expect(tocLink(page, "References")).toHaveAttribute("aria-current", "true");
  });

  test("colour scheme: system default, manual dark and light, remembered", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(URL);
    const surface = () => page.locator(".report").evaluate((el) => getComputedStyle(el).backgroundColor);
    await expect(page.locator("#theme")).toHaveValue("auto");
    expect(await surface()).toBe("rgb(25, 25, 25)");
    await page.locator("#theme").selectOption("light");
    expect(await surface()).toBe("rgb(255, 255, 255)");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    // Chart colours follow the scheme.
    const barFill = () => page.locator('figure[data-chart="ic3-losses"] .bar').first().evaluate((el) => getComputedStyle(el).fill);
    expect(await barFill()).toBe("rgb(37, 125, 224)");
    await page.reload();
    await expect(page.locator("#theme")).toHaveValue("light");
    await page.emulateMedia({ colorScheme: "light" });
    await page.locator("#theme").selectOption("dark");
    expect(await surface()).toBe("rgb(25, 25, 25)");
    expect(await barFill()).toBe("rgb(51, 140, 237)");
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY_THEME)).toBe("dark");
    await page.locator("#theme").selectOption("auto");
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY_THEME)).toBeNull();
    // Invalid stored values fall back to the system setting.
    await page.evaluate((k) => localStorage.setItem(k, "<script>"), KEY_THEME);
    await page.reload();
    await expect(page.locator("#theme")).toHaveValue("auto");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  });

  test("print emulation: no navigation, light colours, data tables included", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(URL);
    await page.locator("#theme").selectOption("dark");
    await expect(page.locator('figure[data-chart="kev-vendors"] svg')).toBeVisible();
    await page.emulateMedia({ media: "print", colorScheme: "dark" });
    await expect(page.locator("#toc")).toBeHidden();
    await expect(page.locator(".site-header")).toBeHidden();
    await expect(page.locator(".table-toggle").first()).toBeHidden();
    for (const chart of data.charts) await expect(page.locator(`figure[data-chart="${chart.id}"] table`)).toBeVisible();
    expect(await page.locator(".report").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");
    expect(await page.locator(".report").evaluate((el) => getComputedStyle(el).color)).toBe("rgb(0, 0, 0)");
    const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true });
    const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    expect(pages).toBeGreaterThan(4);
    expect(pages).toBeLessThan(20);
  });

  test("a failed or invalid data file leaves a message, not a broken page", async ({ page }) => {
    await page.route("**/cybersecurity-report/data.json", (route) => route.fulfill({ status: 500, body: "error" }));
    await page.goto(URL);
    await expect(page.locator(".chart-fallback").first()).toHaveText(/could not be loaded/);
    await expect(page.locator(".chart svg")).toHaveCount(0);
    await tocLink(page, "Cloud misconfiguration").click();
    await expect(tocLink(page, "Cloud misconfiguration")).toHaveAttribute("aria-current", "true");

    const bad = clone(data);
    delete bad.charts[0].points[0].sources;
    bad.charts[0].title = '<img src=x onerror="window.__xss=1">';
    await page.unroute("**/cybersecurity-report/data.json");
    await page.route("**/cybersecurity-report/data.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(bad) }));
    await page.reload();
    await expect(page.locator(".chart-fallback")).toHaveCount(data.charts.length);
    await expect(page.locator(".chart-fallback").first()).toHaveText(/could not be loaded/);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("chart text from data is rendered as text", async ({ page }) => {
    const evil = clone(data);
    evil.charts[0].title = '<img src=x onerror="window.__xss=1">';
    evil.charts[0].points[0].label = "<b>2021</b>";
    await page.route("**/cybersecurity-report/data.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(evil) }));
    await page.goto(URL);
    const figure = page.locator('figure[data-chart="ic3-losses"]');
    await expect(figure.locator(".chart-title")).toHaveText(evil.charts[0].title);
    await expect(figure.locator("img, b")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  for (const [width, height] of [[360, 740], [320, 640]]) {
    test(`no horizontal scrolling at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(URL);
      await expect(page.locator('figure[data-chart="dbir-shift"] svg')).toBeVisible();
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      for (const chart of data.charts) {
        const box = await page.locator(`figure[data-chart="${chart.id}"] svg`).boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        await page.locator(`figure[data-chart="${chart.id}"] .table-toggle`).click();
      }
      expect(await overflow()).toBeLessThanOrEqual(0);
      // Contents are at the top and still navigate.
      await tocLink(page, "References").click();
      await expect(page).toHaveURL(/#references$/);
      expect(await overflow()).toBeLessThanOrEqual(0);
    });
  }
});
