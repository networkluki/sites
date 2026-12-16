// Browser tests for "How big is the Internet?". The page never uses the network beyond its
// own files, so nothing needs mocking; every test fails on console errors and warnings.
import { expect, test } from "@playwright/test";
import { paintedStats } from "./png.mjs";

const URL = "/sites/internet-size/";
const KEY_LANG = "sites.internet-size.lang";
const VIEWERS = ["scale", "globe", "journey", "inside"];

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    const text = msg.text();
    // Headless Chrome's software GL warns about pixel read-back; that is not from the page.
    if (msg.type() === "error" || (msg.type() === "warning" && !text.includes("GPU stall due to ReadPixels"))) problems.push(`${msg.type()}: ${text}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function ready(page, hash = "") {
  // Smooth scrolling would animate Playwright's own scrolling; switch it off for the tests.
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("scroll-behavior", "auto")));
  await page.goto(URL + hash);
  for (const id of VIEWERS) await expect(page.locator(`#${id}-viewer`)).not.toHaveAttribute("data-state", "loading", { timeout: 20_000 });
}

/** Scrolls a canvas into view and waits until its view is no longer paused off-screen. */
async function onScreen(page, id) {
  await page.locator(`#${id}`).scrollIntoViewIfNeeded();
  await expect(page.locator(`#${id}`)).toHaveAttribute("data-paused", "false");
}

async function painted(page, id) {
  return paintedStats(await page.locator(`#${id}`).screenshot());
}

// Clicks an element and counts animation frames until an attribute of a canvas changes. A jump
// shows on the next drawn frame; a camera flight takes many. Counting frames rather than
// milliseconds keeps this true on a slow machine.
const framesUntilChange = (page, selector, canvasId, attribute) =>
  page.evaluate(
    ([selector, canvasId, attribute]) =>
      new Promise((resolve, reject) => {
        const canvas = document.getElementById(canvasId);
        const before = canvas.getAttribute(attribute);
        let frames = 0;
        let done = false;
        const observer = new MutationObserver(() => {
          if (done || canvas.getAttribute(attribute) === before) return;
          done = true;
          observer.disconnect();
          resolve({ frames, value: canvas.getAttribute(attribute) });
        });
        observer.observe(canvas, { attributes: true, attributeFilter: [attribute] });
        const tick = () => {
          if (done) return;
          frames += 1;
          if (frames > 900) {
            done = true;
            observer.disconnect();
            reject(new Error(`${attribute} never changed`));
          } else requestAnimationFrame(tick);
        };
        document.querySelector(selector).click();
        requestAnimationFrame(tick);
      }),
    [selector, canvasId, attribute],
  );

test.describe("page in English", () => {
  test.use({ locale: "en-GB" });

  test("loads without console errors; all four 3D views start", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("How big is the Internet?");
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    for (const id of VIEWERS) {
      await expect(page.locator(`#${id}-viewer`)).toHaveAttribute("data-state", "ready");
      await expect(page.locator(`#${id}-fallback`)).toBeHidden();
    }
    await expect(page.locator("#headline .headline-card")).toHaveCount(6);
    await expect(page.locator("#headline")).toContainText("6.3 billion people");
    await expect(page.locator("#facts-table tbody tr")).toHaveCount(await page.evaluate(async () => (await import("./facts.js")).FACTS.length));
    // Every source link is https and opens a page from our own list.
    const hrefs = await page.locator("main a[href^='http']").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    expect(hrefs.length).toBeGreaterThan(50);
    expect(hrefs.every((h) => h.startsWith("https://"))).toBe(true);
    expect(problems).toEqual([]);
  });

  test("each 3D view paints pixels", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    for (const id of ["scale", "globe", "journey"]) {
      await page.locator(`#${id}-canvas`).scrollIntoViewIfNeeded();
      await expect.poll(async () => (await painted(page, `${id}-canvas`)).painted, { timeout: 15_000, message: id }).toBeGreaterThan(3000);
      await expect.poll(async () => (await painted(page, `${id}-canvas`)).colours, { timeout: 15_000, message: id }).toBeGreaterThan(20);
    }
    await page.locator("#inside-canvas").scrollIntoViewIfNeeded();
    await expect.poll(async () => (await painted(page, "inside-canvas")).painted, { timeout: 15_000 }).toBeGreaterThan(3000);
    await page.locator("#tab-datacentre").click();
    await expect(page.locator("#inside-canvas")).toHaveAttribute("data-mode", "datacentre");
    await expect.poll(async () => (await painted(page, "inside-canvas")).painted, { timeout: 15_000 }).toBeGreaterThan(3000);
    expect(problems).toEqual([]);
  });

  test("scale explorer: buttons, list and keyboard move through the steps", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#scale-name")).toHaveText("One byte");
    await expect(page.locator("#scale-prev")).toBeDisabled();
    await page.locator("#scale-next").click();
    await expect(page.locator("#scale-name")).toHaveText("A text message");
    await expect(page.locator("#scale-size")).toHaveText("140 B = 140 bytes");
    await expect(page.locator("#scale-canvas")).toHaveAttribute("data-target-step", "sms");
    await expect(page).toHaveURL(/#step=sms$/);
    await page.locator("#scale-prev").click();
    await expect(page.locator("#scale-name")).toHaveText("One byte");
    // The list is one tab stop; arrow keys, Home and End move the selection and the focus.
    await page.locator("#scale-list .step-button[aria-current=step]").focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#scale-name")).toHaveText("A page of text");
    await expect(page.locator("#scale-list .step-button[data-step=page]")).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.locator("#scale-name")).toHaveText("All data of a year");
    await expect(page.locator("#scale-next")).toBeDisabled();
    await expect(page.locator("#scale-detail")).toContainText("218 ZB");
    await expect(page.locator("#scale-analogies")).toContainText("a cube 60.2 km on each side");
    await expect(page.locator("#scale-analogies")).toContainText("27.3 times the distance to the Moon");
    await page.keyboard.press("Home");
    await expect(page.locator("#scale-name")).toHaveText("One byte");
    await page.locator("#scale-list .step-button[data-step=film]").click();
    await expect(page.locator("#scale-size")).toHaveText(/^4\.5\sGB = 4\.50 × 10⁹ bytes$/);
    await expect(page.locator("#scale-iec")).toHaveText(/4\.19\sGiB/);
    await expect(page.locator("#scale-canvas")).toHaveAttribute("data-camera-step", "film", { timeout: 10_000 });
    expect(problems).toEqual([]);
  });

  test("the camera flies between steps", async ({ page }) => {
    await ready(page);
    await onScreen(page, "scale-canvas");
    const flight = await framesUntilChange(page, "#scale-next", "scale-canvas", "data-camera-step");
    expect(flight.value).toBe("sms");
    expect(flight.frames).toBeGreaterThanOrEqual(4);
    // The packet in the journey glides too.
    await onScreen(page, "journey-canvas");
    await page.locator("#journey-next").click();
    const glide = await framesUntilChange(page, "#journey-next", "journey-canvas", "data-progress");
    expect(glide.value).toBe("0.02");
    expect(glide.frames).toBeGreaterThanOrEqual(3);
  });

  test("deep links select a step or a journey; unknown links are ignored", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page, "#step=film");
    await expect(page.locator("#scale-name")).toHaveText("A film");
    await expect(page.locator("#scale-canvas")).toHaveAttribute("data-camera-step", "film");
    await page.goto(`${URL}#journey=london-sydney`);
    await expect(page.locator("#journey-from")).toHaveValue("london");
    await expect(page.locator("#journey-to")).toHaveValue("sydney");
    await page.goto(`${URL}#journey=evil-sydney`);
    await page.reload();
    await expect(page.locator("#journey-from")).toHaveValue("stockholm");
    await expect(page.locator("#scale-name")).toHaveText("One byte");
    await page.goto(`${URL}#datacentre`);
    await page.reload();
    await expect(page.locator("#tab-datacentre")).toHaveAttribute("aria-selected", "true");
    expect(problems).toEqual([]);
  });

  test("packet journey: hops, latency budget and route stretch", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await page.locator("#journey-from").selectOption("stockholm");
    await page.locator("#journey-to").selectOption("newyork");
    await expect(page).toHaveURL(/#journey=stockholm-newyork$/);
    const km = await page.evaluate(async () => {
      const { haversineKm, CITY_BY_ID } = await import("./geo.js");
      return haversineKm(CITY_BY_ID.get("stockholm"), CITY_BY_ID.get("newyork"));
    });
    const minRtt = (2 * km) / 204.218;
    await expect(page.locator("#journey-totals")).toHaveAttribute("data-min-rtt", minRtt.toFixed(2));
    await expect(page.locator("#journey-totals")).toContainText(`${Math.round(minRtt)} ms`);
    await expect(page.locator("#journey-table tbody tr")).toHaveCount(5);
    await expect(page.locator("#journey-table tbody tr[data-basis=illustrative]")).toHaveCount(4);
    await expect(page.locator("#journey-formula")).toContainText("1.468");
    // A longer route stretch makes the fibre part longer, the minimum stays.
    await page.locator("#journey-stretch").fill("3");
    await expect(page.locator("#journey-stretch-value")).toHaveText("× 3.0");
    await expect(page.locator("#journey-table tbody tr[data-basis=computed] td").first()).toHaveText(`${Math.round(minRtt * 3)} ms`);
    await expect(page.locator("#journey-totals")).toHaveAttribute("data-min-rtt", minRtt.toFixed(2));
    // Step through the hops.
    await expect(page.locator("#journey-hop-name")).toHaveText("Your device");
    await page.locator("#journey-next").click();
    await page.locator("#journey-next").click();
    await page.locator("#journey-next").click();
    await expect(page.locator("#journey-hop-name")).toHaveText("Internet exchange point");
    await expect(page.locator("#journey-viewer")).toHaveAttribute("data-hop", "3");
    for (let i = 0; i < 3; i += 1) await page.locator("#journey-next").click();
    await expect(page.locator("#journey-hop-text")).toHaveText("The answer is back on your screen.");
    await expect(page.locator("#journey-next")).toBeDisabled();
    await page.locator("#journey-prev").click();
    await expect(page.locator("#journey-hop-name")).toHaveText("Server in a data centre");
    // Play runs to the end on its own and stops there; from the end it starts over; it can be paused.
    await page.locator("#journey-play").click();
    await expect(page.locator("#journey-play")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#journey-viewer")).toHaveAttribute("data-hop", "6", { timeout: 5000 });
    await expect(page.locator("#journey-play")).toHaveAttribute("aria-pressed", "false", { timeout: 5000 });
    await page.locator("#journey-play").click();
    await expect(page.locator("#journey-viewer")).toHaveAttribute("data-hop", "1", { timeout: 5000 });
    await page.locator("#journey-play").click();
    await expect(page.locator("#journey-play")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#journey-play")).toHaveText("Play");
    expect(problems).toEqual([]);
  });

  test("latency calculator: cities and validated coordinates", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await page.locator("#latency-a").selectOption("london");
    await page.locator("#latency-b").selectOption("sydney");
    const km = await page.evaluate(async () => {
      const { haversineKm, CITY_BY_ID } = await import("./geo.js");
      return haversineKm(CITY_BY_ID.get("london"), CITY_BY_ID.get("sydney"));
    });
    await expect(page.locator("#latency-results")).toHaveAttribute("data-km", km.toFixed(1));
    await expect(page.locator("#latency-results")).toContainText(`${Math.round((2 * km) / 204.218)} ms`);
    await page.getByLabel("Latitude and longitude").check();
    await expect(page.locator("#latency-coords")).toBeVisible();
    await page.locator("#lat-b").fill("91");
    await expect(page.locator("#latency-error")).toHaveText(/latitude between −90 and 90/);
    await expect(page.locator("#lat-b")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#latency-results dd")).toHaveCount(0);
    await page.locator("#lat-b").fill("<img src=x onerror=window.pwned=1>");
    await expect(page.locator("#latency-error")).toBeVisible();
    await page.locator("#lat-b").fill("59.33");
    await page.locator("#lon-b").fill("18.07");
    await expect(page.locator("#latency-error")).toHaveText(/same/);
    await page.locator("#lat-b").fill("0");
    await page.locator("#lon-b").fill("0");
    await expect(page.locator("#latency-error")).toBeHidden();
    await expect(page.locator("#latency-results")).toHaveAttribute("data-km", /^\d+\.\d$/);
    expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    expect(problems).toEqual([]);
  });

  test("download calculator: valid sizes and speeds, invalid input is rejected", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#download-what")).toHaveValue("googleIndex");
    await expect(page.locator("#download-results")).toContainText("254 years");
    // 100 PB at the 33.03 Tbit/s record peak: 8e17 bit / 3.303e13 bit/s = 24,220 s.
    await expect(page.locator("#download-results")).toContainText("6.73 hours");
    await expect(page.locator("#download-results")).toContainText("At DE-CIX's record peak (33.03 Tbit/s, 18 November 2026)");
    for (const bad of ["0", "-5", "abc", "1e9", "2000000"]) {
      await page.locator("#download-speed").fill(bad);
      await expect(page.locator("#download-error"), bad).toHaveText(/speed between 0\.001 and 1,000,000/);
      await expect(page.locator("#download-speed")).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator("#download-results dd")).toHaveCount(0);
    }
    await page.locator("#download-speed").fill("100");
    await page.locator("#download-what").selectOption("custom");
    await expect(page.locator("#download-custom")).toBeVisible();
    for (const bad of ["abc", "5", "-1 GB", "5 XB", "<img src=x onerror=window.pwned=1>"]) {
      await page.locator("#download-custom").fill(bad);
      await expect(page.locator("#download-error"), bad).toHaveText(/size such as 5 GB/);
    }
    await expect(page.locator("main img")).toHaveCount(0);
    await page.locator("#download-custom").fill("5 GB");
    await expect(page.locator("#download-results")).toHaveAttribute("data-seconds", "400");
    await expect(page.locator("#download-results")).toContainText("6.67 minutes");
    await page.locator("#download-unit").selectOption("gbit");
    await expect(page.locator("#download-results")).toHaveAttribute("data-seconds", "0.4");
    expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    expect(problems).toEqual([]);
  });

  test("addresses, compare and PUE calculators", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#ip-compare")).toContainText("4,294,967,296 addresses (10 digits)");
    await expect(page.locator("#ip-compare")).toContainText("340,282,366,920,938,463,463,374,607,431,768,211,456 addresses (39 digits)");
    await expect(page.locator("#count-results")).toHaveAttribute("data-v4-seconds", "4294967296");
    await expect(page.locator("#count-results")).toContainText("136 years");
    for (const bad of ["0", "1.5", "abc", "99999999999999"]) {
      await page.locator("#count-rate").fill(bad);
      await expect(page.locator("#count-error"), bad).toBeVisible();
    }
    await page.locator("#count-rate").fill("1000");
    await expect(page.locator("#count-results")).toHaveAttribute("data-v4-seconds", "4294967");
    // Compare: ratio of two steps, then custom sizes.
    await expect(page.locator("#compare-ratio")).toContainText("48.5 trillion times as big as A film");
    await page.locator("#compare-a").selectOption("custom");
    await page.locator("#compare-b").selectOption("custom");
    await page.locator("#compare-a-custom").fill("1 TB");
    await page.locator("#compare-b-custom").fill("1 PB");
    await expect(page.locator("#compare-ratio")).toHaveAttribute("data-ratio", "1000");
    await page.locator("#compare-b-custom").fill("<b>1</b> PB");
    await expect(page.locator("#compare-error")).toBeVisible();
    await expect(page.locator("#compare-cols b")).toHaveCount(0);
    // PUE.
    await page.locator("#tab-datacentre").click();
    await expect(page.locator("#pue-block")).toBeVisible();
    // The slider starts at the 2026 industry average (1.52): 1000 kW of IT load needs 1520 kW in total.
    await expect(page.locator("#pue-results")).toHaveAttribute("data-total", "1520.00");
    await page.locator("#pue-value").fill("1.2");
    await expect(page.locator("#pue-results")).toHaveAttribute("data-total", "1200.00");
    await page.locator("#pue-it").fill("abc");
    await expect(page.locator("#pue-error")).toBeVisible();
    await page.locator("#pue-it").fill("0");
    await expect(page.locator("#pue-error")).toBeVisible();
    expect(problems).toEqual([]);
  });

  test("DNS walk-through steps by buttons and shows caching", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#dns-count")).toHaveText("Step 1 of 11");
    await expect(page.locator("#dns-prev")).toBeDisabled();
    await page.locator("#dns-next").focus();
    for (let i = 0; i < 3; i += 1) await page.keyboard.press("Enter");
    await expect(page.locator("#dns-diagram")).toHaveAttribute("data-step", "toRoot");
    await expect(page.locator("#dns-text")).toHaveText(/asks a root server/);
    await expect(page.locator("#dns-diagram .dns-node.active")).toHaveCount(2);
    await expect(page.locator("#dns-diagram animateMotion")).toHaveCount(1);
    for (let i = 0; i < 7; i += 1) await page.locator("#dns-next").click();
    await expect(page.locator("#dns-next")).toBeDisabled();
    await expect(page.locator("#dns-list .summary")).toContainText("3 questions left the recursive resolver.");
    await page.getByLabel("Again within the TTL").check();
    await expect(page.locator("#dns-count")).toHaveText("Step 1 of 6");
    await expect(page.locator("#dns-list .summary")).toContainText("No questions left");
    await page.getByLabel("After the answer's TTL ran out").check();
    await expect(page.locator("#dns-count")).toHaveText("Step 1 of 10");
    await expect(page.locator("#dns-list")).not.toContainText("asks a root server");
    await page.locator("#dns-play").click();
    await expect(page.locator("#dns-count")).toHaveText("Step 2 of 10", { timeout: 5000 });
    await page.locator("#dns-play").click();
    await expect(page.locator("#dns-play")).toHaveAttribute("aria-pressed", "false");
    expect(problems).toEqual([]);
  });

  test("growth chart: series, year slider and gaps", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#growth-chart")).toHaveAttribute("data-points", "4");
    await page.locator("#growth-year").fill("2020");
    await expect(page.locator("#growth-chart")).toHaveAttribute("data-points", "1");
    await expect(page.locator("#growth-readout")).toHaveText(/No sourced value for 2020 – shown as a gap\. People online \(ITU\): 4\.1 billion people \(2019\)\./);
    await expect(page.locator("#growth-readout")).toHaveAttribute("data-gap", "true");
    await page.locator("#growth-year").fill("2016");
    await expect(page.locator("#growth-readout")).toHaveText(/No sourced value yet/);
    await page.getByLabel("Traffic through DE-CIX per year").check();
    await page.locator("#growth-year").fill("2026");
    await expect(page.locator("#growth-chart")).toHaveAttribute("data-points", "6");
    await expect(page.locator("#growth-chart .series-line")).toHaveCount(5);
    await expect(page.locator("#growth-table tbody tr")).toHaveCount(6);
    await page.getByLabel("Google users on IPv6").check();
    // 2014, 2015, 2022, 2025, 2026: only consecutive years are joined.
    await expect(page.locator("#growth-chart .series-line")).toHaveCount(2);
    await page.locator("#growth-year").fill("2025");
    await expect(page.locator("#growth-readout")).toHaveText("Google users on IPv6: 49.56% of Google's users (21 June 2025).");
    expect(problems).toEqual([]);
  });

  test("routing demo finds a new path when links break", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#route-readout")).toHaveText("Best path from A to E: A → B → C → E, 21 ms in total.");
    await page.locator("#route-links .link-button[data-link=B-C]").click();
    await expect(page.locator("#route-links .link-button[data-link=B-C]")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#route-readout")).toHaveAttribute("data-path", "ADFE");
    await page.locator("#route-links .link-button[data-link=D-F]").click();
    await expect(page.locator("#route-readout")).toHaveAttribute("data-path", "ADCE");
    await page.locator("#route-links .link-button[data-link=A-B]").click();
    await page.locator("#route-links .link-button[data-link=A-D]").click();
    await expect(page.locator("#route-readout")).toHaveText("A and E are cut off from each other – there is no path left.");
    await page.locator("#route-reset").click();
    await expect(page.locator("#route-readout")).toHaveAttribute("data-path", "ABCE");
    await expect(page.locator("#route-svg .route-link.on-path")).toHaveCount(3);
    expect(problems).toEqual([]);
  });

  test("cable and data-centre tabs work with the keyboard; parts highlight", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("#cable-layers li")).toHaveCount(7);
    await page.locator("#tab-cable").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#tab-datacentre")).toBeFocused();
    await expect(page.locator("#tab-datacentre")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#datacentre")).toBeVisible();
    await expect(page.locator("#cable")).toBeHidden();
    await expect(page.locator("#inside-canvas")).toHaveAttribute("aria-label", /racks/);
    await page.keyboard.press("Home");
    await expect(page.locator("#tab-cable")).toHaveAttribute("aria-selected", "true");
    await page.locator("#cable-layers .part-button[data-part=armour]").click();
    await expect(page.locator("#cable-layers .part-button[data-part=armour]")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#cable-armour")).toBeChecked();
    await expect(page.locator("#inside-canvas")).toHaveAttribute("data-armour", "true");
    // The model turns with the arrow keys when focused (it only redraws on demand).
    await onScreen(page, "inside-canvas");
    await page.waitForTimeout(300);
    const frames = () => page.locator("#inside-canvas").evaluate((c) => Number(c.dataset.frames));
    const before = await frames();
    await page.locator("#inside-canvas").focus();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(frames).toBeGreaterThan(before);
    await expect(page.locator("#cable-facts")).toContainText("607 cable systems");
    await expect(page.locator("#cable-facts")).toContainText("250 Tbit/s");
    expect(problems).toEqual([]);
  });

  test("quiz: answers, explanations with sources, score", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    const first = page.locator("#quiz-list > li").first();
    await first.getByRole("button", { name: "Check answer" }).click();
    await expect(first.locator(".quiz-feedback")).toHaveText("Choose an answer first.");
    await first.getByLabel("6.3 billion").check();
    await first.getByRole("button", { name: "Check answer" }).click();
    await expect(first.locator(".quiz-feedback")).toContainText("Right!");
    await expect(first.locator(".quiz-feedback a")).toHaveAttribute("href", /^https:\/\/www\.itu\.int\//);
    await expect(first.locator("input").first()).toBeDisabled();
    const second = page.locator("#quiz-list > li").nth(1);
    await second.getByLabel("2¹²⁸").check();
    await second.getByRole("button", { name: "Check answer" }).click();
    await expect(second.locator(".quiz-feedback")).toContainText("Not quite – the answer is: 2³² = 4,294,967,296.");
    await expect(page.locator("#quiz-score")).toHaveText("1 of 2 right so far (12 questions).");
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-list .quiz-check")).toHaveCount(12);
    await expect(page.locator("#quiz-score")).toHaveText("");
    expect(problems).toEqual([]);
  });

  test("text is rendered as text: figures, labels and alternatives are in the DOM", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("canvas")).toHaveCount(4);
    for (const id of VIEWERS) await expect(page.locator(`#${id}-canvas`)).toHaveAttribute("aria-label", /.{40,}/);
    await expect(page.locator("#regions-table tbody tr")).toHaveCount(6);
    await expect(page.locator("#regions-table")).toContainText("87–93% (range shared by the CIS, Europe and the Americas)");
    await expect(page.locator("#markers-list li")).toHaveCount(13);
    await expect(page.locator("#scale-list .step-button")).toHaveCount(14);
    await expect(page.locator(".scale-labels .scale-label").first()).toHaveText("B");
    await expect(page.getByText("6.3 billion people").first()).toBeVisible();
    // Each figure shows its year, kind and source next to its value.
    const chip = page.locator("#headline .fact").first();
    await expect(chip.locator(".fact-meta")).toContainText("2026");
    await expect(chip.locator(".kind")).toHaveText("Estimate");
    await expect(chip.locator("a")).toHaveText("ITU");
    expect(problems).toEqual([]);
  });

  test("a page kept in the back-forward cache keeps its 3D views", async ({ page }) => {
    // A real restore cannot be driven here (Chromium under automation reports
    // "BackForwardCacheDisabledForDelegate"), so the test sends what the browser sends when it
    // stores and restores the page: pagehide and pageshow with persisted: true.
    const problems = watchConsole(page);
    await ready(page);
    const frames = () => page.locator("#globe-canvas").evaluate((c) => Number(c.dataset.frames || 0));
    await page.locator("#globe-canvas").scrollIntoViewIfNeeded();
    await expect(page.locator("#globe-canvas")).toHaveAttribute("data-paused", "false");
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    for (const id of VIEWERS) await expect(page.locator(`#${id}-canvas`)).not.toHaveAttribute("data-disposed", "true");
    const restored = await frames();
    await expect.poll(frames).toBeGreaterThan(restored + 3);
    expect(problems).toEqual([]);
  });

  test("rendering pauses off-screen and when the tab is hidden; teardown frees WebGL", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    const frames = () => page.locator("#globe-canvas").evaluate((c) => Number(c.dataset.frames || 0));
    await page.locator("#globe-canvas").scrollIntoViewIfNeeded();
    await expect(page.locator("#globe-canvas")).toHaveAttribute("data-paused", "false");
    const start = await frames();
    await expect.poll(frames).toBeGreaterThan(start + 3);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator("#globe-canvas")).toHaveAttribute("data-paused", "true");
    await page.waitForTimeout(300);
    const paused = await frames();
    await page.waitForTimeout(700);
    expect(await frames()).toBe(paused);
    // A hidden tab stops the spinning globe too.
    await page.locator("#globe-canvas").scrollIntoViewIfNeeded();
    await expect.poll(frames).toBeGreaterThan(paused + 2);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(300);
    const hidden = await frames();
    await page.waitForTimeout(700);
    expect(await frames()).toBe(hidden);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(frames).toBeGreaterThan(hidden + 2);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
    for (const id of VIEWERS) await expect(page.locator(`#${id}-canvas`)).toHaveAttribute("data-disposed", "true");
    expect(problems).toEqual([]);
  });
});

test.describe("reduced motion", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("camera and packet jump instantly; the globe does not spin", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await onScreen(page, "scale-canvas");
    const jump = await framesUntilChange(page, "#scale-next", "scale-canvas", "data-camera-step");
    expect(jump.value).toBe("sms");
    expect(jump.frames).toBeLessThanOrEqual(2);
    await onScreen(page, "journey-canvas");
    // Hop 1 (the router) sits where the device is; the ISP (hop 2) is the first move.
    await page.locator("#journey-next").click();
    await expect(page.locator("#journey-viewer")).toHaveAttribute("data-hop", "1");
    const hop = await framesUntilChange(page, "#journey-next", "journey-canvas", "data-progress");
    expect(hop.value).toBe("0.02");
    expect(hop.frames).toBeLessThanOrEqual(2);
    // The DNS message moves without a travelling dot.
    await page.locator("#dns-next").click();
    await expect(page.locator("#dns-diagram .dns-message")).toHaveCount(1);
    await expect(page.locator("#dns-diagram animateMotion")).toHaveCount(0);
    await onScreen(page, "globe-canvas");
    await page.waitForTimeout(400);
    const frames = await page.locator("#globe-canvas").evaluate((c) => Number(c.dataset.frames));
    await page.waitForTimeout(800);
    expect(await page.locator("#globe-canvas").evaluate((c) => Number(c.dataset.frames))).toBe(frames);
    expect(problems).toEqual([]);
  });
});

test.describe("language", () => {
  test.use({ locale: "en-GB" });

  test("the switch changes the language, <html lang> and number format, and persists", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hur stort är internet?");
    await expect(page).toHaveTitle(/Hur stort är internet\?/);
    await expect(page.getByRole("button", { name: "Svenska" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#headline")).toContainText("6,3 miljarder människor");
    await expect(page.locator("#headline")).toContainText("411,6 miljoner domännamn");
    await expect(page.locator("#headline")).toContainText("kv. 3 2026");
    await expect(page.locator("#download-results")).toContainText("254 år");
    await expect(page.locator("#download-results")).toContainText("Med DE-CIX:s rekordtopp (33,03 Tbit/s, 18 november 2026)");
    await expect(page.locator("#ip-compare")).toContainText("4 294 967 296 adresser");
    await expect(page.locator("#regions-table")).toContainText("87–93 %");
    await expect(page.locator("main")).not.toContainText(/billion/);
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY_LANG)).toBe("sv");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#scale-name")).toHaveText("En byte");
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY_LANG)).toBe("en");
    expect(problems).toEqual([]);
  });

  test("a corrupt stored value is ignored safely", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript((key) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(key, '<img src=x onerror="window.pwned=1">');
    }, KEY_LANG);
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("main img, script:not([src])")).toHaveCount(0);
    expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    expect(problems).toEqual([]);
  });
});

test.describe("Swedish browser", () => {
  test.use({ locale: "sv-SE" });

  test("starts in Swedish when nothing is stored, even with a corrupt value", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript((key) => localStorage.setItem(key, "klingon"), KEY_LANG);
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hur stort är internet?");
    await expect(page.locator("#journey-formula")).toContainText("1,468");
    expect(problems).toEqual([]);
  });
});

test.describe("without WebGL", () => {
  test.use({ locale: "en-GB" });

  test("shows a clear fallback, does not load three.js, and the rest still works", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
        if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
        return original.call(this, type, ...rest);
      };
    });
    await ready(page);
    for (const id of VIEWERS) {
      await expect(page.locator(`#${id}-viewer`)).toHaveAttribute("data-state", "unsupported");
      await expect(page.locator(`#${id}-fallback`)).toBeVisible();
      await expect(page.locator(`#${id}-status`)).toBeHidden();
    }
    await expect(page.getByRole("heading", { name: "The 3D view needs WebGL" }).first()).toBeVisible();
    await expect(page.locator("#layer-cables")).toBeDisabled();
    await page.locator("#scale-next").click();
    await expect(page.locator("#scale-name")).toHaveText("A text message");
    await page.locator("#journey-next").click();
    await expect(page.locator("#journey-hop-name")).toHaveText("Home router or mobile mast");
    await expect(page.locator("#regions-table tbody tr")).toHaveCount(6);
    const resources = await page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name));
    expect(resources.some((name) => /three\.(module|core)\.js|-scene\.js|three-kit\.js/.test(name))).toBe(false);
    expect(problems).toEqual([]);
  });
});

// Layout at phone, landscape phone, laptop and large desktop sizes: no sideways scrolling,
// and controls large enough to hit (24 px everywhere, 44 px on touch screens).
const SIZES = [
  { width: 320, height: 640, touch: true },
  { width: 360, height: 740, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
  { width: 1280, height: 800, touch: false },
  { width: 1920, height: 1080, touch: false },
];

function measure(min) {
  const root = document.documentElement;
  const overflow = root.scrollWidth - root.clientWidth;
  const wide = [...document.body.querySelectorAll("*")]
    .filter((el) => !el.closest(".table-wrap") && el.getBoundingClientRect().right > root.clientWidth + 0.5)
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}#${el.id}.${el.className}`);
  const small = [];
  for (const el of document.querySelectorAll("a[href], button, input, select, textarea, summary, [role=button], [role=tab]")) {
    if (el.disabled || getComputedStyle(el).display === "inline" || el.closest("p")) continue;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height || el.closest("[hidden]")) continue;
    let { width, height } = box;
    if (el.matches("input[type=checkbox], input[type=radio]")) {
      const label = el.closest("label");
      if (label) ({ width, height } = label.getBoundingClientRect());
    }
    if (width < min - 0.5 || height < min - 0.5) small.push(`${el.tagName.toLowerCase()}#${el.id} ${(el.textContent || el.value || "").trim().slice(0, 20)} ${Math.round(width)}x${Math.round(height)}`);
  }
  return { overflow, wide, small: small.slice(0, 8) };
}

for (const size of SIZES) {
  test.describe(`layout ${size.width}×${size.height}`, () => {
    test.use({ locale: "sv-SE", viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });

    test(`no sideways scrolling; targets of at least ${size.touch ? 44 : 24} px`, async ({ page }) => {
      const problems = watchConsole(page);
      await ready(page);
      const min = size.touch ? 44 : 24;
      for (const id of ["top", "live", "scale", "globe", "journey", "latency", "dns", "growth", "inside", "routing", "addresses", "download", "compare", "explain", "quiz", "sources"]) {
        await page.locator(`#${id}`).scrollIntoViewIfNeeded();
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const m = await page.evaluate(measure, min);
        expect(m.overflow, `${id}: ${m.wide.join("; ")}`).toBeLessThanOrEqual(0);
        expect(m.small, id).toEqual([]);
      }
      // Open the hidden parts too: coordinates, custom sizes, the data-centre tab.
      await page.getByLabel("Latitud och longitud").check();
      await page.locator("#download-what").selectOption("custom");
      await page.locator("#compare-a").selectOption("custom");
      await page.locator("#tab-datacentre").click();
      const m = await page.evaluate(measure, min);
      expect(m.overflow, m.wide.join("; ")).toBeLessThanOrEqual(0);
      expect(m.small).toEqual([]);
      const canvas = await page.locator("#globe-canvas").boundingBox();
      expect(canvas.width).toBeLessThanOrEqual(size.width);
      expect(problems).toEqual([]);
    });
  });
}
