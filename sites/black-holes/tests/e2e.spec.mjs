// Browser tests: the story, the demos with their fixture values, language, links, quizzes,
// progress, storage failures, input validation, motion and printing.
import { readFileSync } from "node:fs";
import { BROKEN_TEXT, NS, PAGE, expect, inView, open, out, setHidden, test, value } from "./helpers.mjs";

const FIX = JSON.parse(readFileSync(new URL("fixtures.json", import.meta.url), "utf8"));
const SECTIONS = ["what", "anatomy", "size", "kinds", "time", "falling", "evidence", "hawking", "myths", "history"];
const FIGURES = ["escape", "anatomy", "spin", "size", "kinds", "time", "lensing", "tidal", "orbit", "hawking"];
const near = (actual, expected, tol = 1e-9) => Math.abs(actual - expected) <= tol * Math.abs(expected);
// The address as the page itself sees it (Playwright's own page.url() lags behind replaceState).
const hashOf = (page) => page.evaluate(() => window.location.hash);

test.describe("the story", () => {
  test("ten parts, three extra sections, every figure, and no broken text", async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle("Black holes");
    await expect(page.locator("h1")).toHaveText("Black holes");
    await expect(page.locator("#content > section.story:not(.extra)")).toHaveCount(10);
    await expect(page.locator("#content > section.extra")).toHaveCount(3);
    for (const [i, id] of SECTIONS.entries()) {
      const section = page.locator(`#sec-${id}`);
      await expect(section.locator(".kicker")).toHaveText(`Part ${i + 1} of 10`);
      await expect(section.locator("h2")).not.toBeEmpty();
      await expect(section.locator(".how h3")).toHaveText("How do we know?");
      await expect(section.locator(".certainty dt")).toHaveText(["Known", "Inferred", "Unknown"]);
      expect(await section.locator(".quiz fieldset").count()).toBeGreaterThanOrEqual(2);
    }
    for (const id of FIGURES) {
      const figure = page.locator(`#fig-${id}`);
      await expect(figure.locator("svg[role=img]")).toHaveAttribute("aria-label", /.{40,}/);
      await expect(figure.locator(".chart-summary")).not.toBeEmpty();
      expect(await figure.locator("svg > *").count(), id).toBeGreaterThan(5);
    }
    await expect(page.locator(".hero-art svg")).toHaveAttribute("aria-label", /Illustration/);
    await expect(page.locator(".hero-art figcaption")).toContainText("not a photograph");
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(BROKEN_TEXT);
    for (const label of await page.locator("svg[role=img]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("aria-label")))) expect(label).not.toMatch(BROKEN_TEXT);
  });

  test("r_s is written with a real subscript, in text and in the drawings", async ({ page }) => {
    await open(page);
    await expect(page.locator("#sec-size .formula").first()).toHaveText("rs = 2GM / c²");
    await expect(page.locator("#sec-size .formula sub").first()).toHaveText("s");
    await expect(page.locator("#sec-hawking .formula sub").first()).toHaveText("B");
    expect(await page.locator("#fig-escape svg tspan.sym-sub").count()).toBeGreaterThan(0);
    await expect(page.locator("#fig-anatomy svg")).toHaveAttribute("aria-label", /Schwarzschild radii/);
  });

  test("every figure, demo, evidence card, milestone and section links to sources that exist", async ({ page }) => {
    await open(page);
    const sourceIds = await page.locator("#sources-list > li").evaluateAll((items) => items.map((li) => li.id));
    expect(sourceIds.length).toBeGreaterThanOrEqual(30);
    const holders = page.locator("figure, #content > section.story:not(.extra), .card, .milestones > li, details.myth");
    const count = await holders.count();
    expect(count).toBe(11 + 10 + 5 + 12 + 6);
    const report = await holders.evaluateAll((nodes, ids) => nodes.map((node) => {
      const own = [...node.querySelectorAll(".src-line")].filter((line) => line.closest("figure, section.story, .card, .milestones > li, details.myth") === node);
      const links = own.flatMap((line) => [...line.querySelectorAll("a.src-ref")]);
      return { name: node.id || node.className, links: links.length, missing: links.map((a) => a.getAttribute("href").slice(1)).filter((id) => !ids.includes(id)), numbered: links.every((a) => /^\[\d+\]$/.test(a.textContent) && a.getAttribute("aria-label").length > 12) };
    }), sourceIds);
    for (const item of report) {
      expect(item.links, `${item.name} has no source`).toBeGreaterThan(0);
      expect(item.missing, item.name).toEqual([]);
      expect(item.numbered, item.name).toBe(true);
    }
    // The number in a reference is the source's place in the list.
    const first = page.locator("#fig-escape a.src-ref").first();
    const href = await first.getAttribute("href");
    const place = sourceIds.indexOf(href.slice(1)) + 1;
    await expect(first).toHaveText(`[${place}]`);
  });

  test("the sources list: publisher links open in the same tab with rel=noopener; a reference jumps to its source", async ({ page }) => {
    await open(page);
    const links = page.locator("#sources-list a");
    expect(await links.count()).toBeGreaterThanOrEqual(30);
    const attrs = await links.evaluateAll((nodes) => nodes.map((a) => ({ href: a.href, rel: a.rel, target: a.target, text: a.textContent })));
    for (const a of attrs) {
      expect(a.href).toMatch(/^https:\/\/(doi\.org|arxiv\.org|nssdc\.gsfc\.nasa\.gov|science\.nasa\.gov|www\.ligo\.caltech\.edu|www\.nobelprize\.org)\//);
      expect(a.rel).toBe("noopener");
      expect(a.target).toBe("");
      expect(a.href).toContain(a.text);
    }
    await expect(page.locator("#sources-list")).toContainText("CODATA recommended values of the fundamental physical constants: 2018");
    await expect(page.locator("#sources-list")).toContainText("(no stable link)");
    const ref = page.locator("#fig-hawking a.src-ref").first();
    const id = (await ref.getAttribute("href")).slice(1);
    await ref.click();
    await expect(page.locator(`#${id}`)).toBeFocused();
    expect(await inView(page.locator(`#${id}`))).toBe(true);
    await expect.poll(() => hashOf(page)).toBe(`#${id}`);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  });

  test("the black hole pictures are the page's own drawings: no images are loaded", async ({ page }) => {
    const requested = [];
    page.on("request", (request) => requested.push(request.resourceType()));
    await open(page);
    expect(await page.locator("img, picture, video, canvas, iframe, object, embed").count()).toBe(0);
    expect(requested.filter((type) => ["image", "media", "font"].includes(type))).toEqual([]);
    await expect(page.locator('[data-evidence="images"]')).toContainText("The images are not reproduced here");
    await expect(page.locator("#fig-lensing .chart-note")).toContainText("not ray-traced");
    await expect(page.locator("#fig-anatomy .chart-note")).toContainText("schematic");
  });

  test("the see-also link goes to the sibling simulation, and the back link to the dashboard", async ({ page }) => {
    await open(page);
    await expect(page.locator(".see-also a")).toHaveAttribute("href", "../black-hole-sim/");
    await expect(page.locator(".see-also a")).toHaveCount(1);
    await expect(page.locator("a.back")).toHaveAttribute("href", "../../");
    const response = await page.request.get(`${PAGE}../black-hole-sim/`);
    expect(response.status()).toBe(200);
  });
});

test.describe("navigation and links", () => {
  test("the contents list scrolls to a part, moves focus to its heading and updates the address", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await expect(page.locator("#nav-list a")).toHaveCount(13);
    await expect(page.locator('#nav-list a[aria-current="location"]')).toHaveText(/What a black hole is/);
    await page.locator('#nav-list a[data-view="falling"]').click();
    await expect(page.locator("#h-falling")).toBeFocused();
    expect(await inView(page.locator("#sec-falling"))).toBe(true);
    await expect.poll(() => hashOf(page)).toBe("#s=falling&t=sun");
    await expect(page.locator('#nav-list a[aria-current="location"]')).toHaveAttribute("data-view", "falling");
    await page.locator('#nav-list a[data-view="sources"]').click();
    await expect(page.locator("#h-sources")).toBeFocused();
    await expect.poll(() => hashOf(page)).toBe("#s=sources");
    await page.goBack();
    await expect(page.locator("#h-falling")).toBeFocused();
    await expect(page.locator('#nav-list a[aria-current="location"]')).toHaveAttribute("data-view", "falling");
  });

  test("scrolling marks the part being read", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await page.locator("#sec-kinds").evaluate((el) => el.scrollIntoView({ block: "start" }));
    await expect(page.locator('#nav-list a[aria-current="location"]')).toHaveAttribute("data-view", "kinds");
    await expect.poll(() => hashOf(page)).toBe(""); // reading does not rewrite the address
  });

  test("on a narrow screen the contents are a select, and the next link leads on", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await expect(page.locator("#nav-list")).toBeHidden();
    const select = page.locator("#section-select");
    await expect(select).toBeVisible();
    await expect(select.locator("option")).toHaveCount(13);
    await select.selectOption("hawking");
    await expect(page.locator("#h-hawking")).toBeFocused();
    expect(await inView(page.locator("#sec-hawking"))).toBe(true);
    await page.locator("#sec-hawking .pager a.next").click();
    await expect(page.locator("#h-myths")).toBeFocused();
    await expect(select).toHaveValue("myths");
    await expect(page.locator("#sec-myths .pager a.prev")).toHaveText("Previous: Do they last forever?");
    await page.locator("#sec-myths .pager a.prev").click();
    await expect(page.locator("#h-hawking")).toBeFocused();
    await expect(page.locator("#sec-what .pager a")).toHaveCount(1); // the first part has no previous one
    await expect(page.locator("#sec-history .pager a.next")).toHaveText("Next: Glossary");
  });

  test("a link with settings opens the part with those settings", async ({ page }) => {
    await open(page, { hash: "#s=size&m=sgra" });
    expect(await inView(page.locator("#sec-size"))).toBe(true);
    await expect(page.locator('#demo-size [data-preset="sgra"]')).toHaveAttribute("aria-pressed", "true");
    expect(near(await value(page, "size", "rs"), FIX.objects.sgra.rs)).toBe(true);
    await expect(page.locator("#notice")).toBeHidden();
    await page.goto(`${PAGE}#s=time&r=1.5`);
    await expect(page.locator("#time-distance")).toHaveValue("1.5");
    expect(near(await value(page, "time", "factor"), Math.sqrt(1 - 1 / 1.5))).toBe(true);
    expect(await inView(page.locator("#sec-time"))).toBe(true);
    await page.goto(`${PAGE}#s=evidence&p=1&a=1&e=0.3`);
    await expect(page.locator("#orbit-period")).toHaveValue("1");
    await expect(page.locator("#orbit-eccentricity")).toHaveValue("0.3");
    expect(await value(page, "orbit", "mass")).toBeCloseTo(1, 4);
    await page.goto(`${PAGE}#s=falling&t=m87`);
    await expect(page.locator('#demo-tidal [data-preset="m87"]')).toHaveAttribute("aria-pressed", "true");
    await page.goto(`${PAGE}#s=hawking&h=20`);
    expect(near(await value(page, "hawking", "mass"), 1e20)).toBe(true);
  });

  test("invalid parts of a link are ignored and reported, never shown as HTML", async ({ page }) => {
    await open(page, { hash: "#s=size&m=1e99&zzz=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E" });
    const notice = page.locator("#notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("Parts of the link were not valid and were ignored: m, zzz.");
    await expect(page.locator('#demo-size [data-preset="sun"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.locator("main img").count()).toBe(0);
    await page.locator("#notice-close").click();
    await expect(notice).toBeHidden();
    await page.goto(`${PAGE}#s=nowhere`);
    await expect(notice).toContainText("ignored: s.");
  });

  test("changing a demo keeps the address in step, so the view can be shared", async ({ page }) => {
    await open(page);
    await expect.poll(() => hashOf(page)).toBe("");
    await page.locator('#demo-size [data-preset="m87"]').click();
    await expect.poll(() => hashOf(page)).toBe("#s=size&m=m87");
    await page.locator('#demo-orbit [data-preset="earth"]').click();
    await expect.poll(() => hashOf(page)).toBe("#s=evidence&o=earth");
    await page.locator("#orbit-period").fill("2");
    await expect.poll(() => hashOf(page)).toBe("#s=evidence&p=2&a=1&e=0.02");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#orbit-period")).toHaveValue("2");
    expect(await value(page, "orbit", "mass")).toBeCloseTo(0.25, 4);
  });
});

test.describe("language", () => {
  test.describe("a Swedish browser", () => {
    test.use({ locale: "sv-SE" });
    test("gets Swedish, with Swedish number formatting", async ({ page }) => {
      await open(page, { lang: null });
      await expect(page.locator("html")).toHaveAttribute("lang", "sv");
      await expect(page).toHaveTitle("Svarta hål");
      await expect(page.locator("h1")).toHaveText("Svarta hål");
      await expect(page.locator('[data-ui-lang="sv"]')).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#sec-what h2")).toHaveText("Vad är ett svart hål?");
      await expect(out(page, "size", "rs")).toHaveText("2,95 km");
      await expect(out(page, "time", "factor")).toHaveText("0,707");
      await expect(out(page, "orbit", "mass")).toHaveText("4,24 miljoner solmassor");
      await expect(out(page, "hawking", "temperature")).toHaveText("6,17 · 10⁻⁸ K");
      await page.locator('#demo-size [data-preset="m87"]').click();
      await expect(page.locator("#size-mass")).toHaveValue("6500000000");
      await expect(page.locator("#size-slider + output")).toHaveText("6,5 miljarder solmassor");
      await expect(page.locator("#fig-escape .chart-summary")).toContainText("50 % av ljusets hastighet");
      expect(await page.locator("body").innerText()).not.toMatch(/\bNaN\b|undefined|r_s/);
    });
  });

  test.describe("any other browser language", () => {
    test.use({ locale: "de-DE" });
    test("gets English", async ({ page }) => {
      await open(page, { lang: null });
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.locator("h1")).toHaveText("Black holes");
    });
  });

  test("the switch changes everything, keeps the demo settings and is remembered", async ({ page }) => {
    await open(page);
    await page.locator('#demo-size [data-preset="sgra"]').click();
    await page.locator("#time-distance").fill("3");
    await page.locator("#sec-what .quiz fieldset").first().locator("input").nth(1).check();
    await page.locator("#sec-what .quiz fieldset").first().getByRole("button").click();
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#status")).toHaveText("Sidan är nu på svenska.");
    await expect(page.locator("#nav-title")).toHaveText("Innehåll");
    await expect(page.locator("#sec-anatomy h2")).toHaveText("Ett svart håls anatomi");
    await expect(page.locator("#fig-anatomy figcaption")).toContainText("skalenligt");
    await expect(page.locator('#demo-size [data-preset="sgra"]')).toHaveAttribute("aria-pressed", "true");
    await expect(out(page, "size", "rs")).toHaveText("12,7 miljoner km");
    await expect(page.locator("#time-distance")).toHaveValue("3");
    await expect(page.locator("#sec-what .feedback").first()).toContainText("Rätt.");
    await expect(page.locator("#sec-glossary h2")).toHaveText("Ordlista");
    await expect(page.locator(".see-also")).toContainText("Se även:");
    expect(await page.evaluate((key) => window.localStorage.getItem(key), `${NS}.lang`)).toBe("sv");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("h1")).toHaveText("Svarta hål");
    await page.locator('[data-ui-lang="en"]').click();
    await expect(page.locator("h1")).toHaveText("Black holes");
    await expect(page.locator("#status")).toHaveText("The page is now in English.");
  });

  test("switching language keeps the part being read in place", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await page.locator('#nav-list a[data-view="time"]').click();
    const before = await page.locator("#sec-time").evaluate((el) => el.getBoundingClientRect().top);
    await page.evaluate(() => document.querySelector('[data-ui-lang="sv"]').click());
    await expect(page.locator("#sec-time h2")).toHaveText("Tid och ljus nära ett svart hål");
    const after = await page.locator("#sec-time").evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(after - before)).toBeLessThan(3);
  });

  test("a stored language that is not offered is ignored", async ({ page }) => {
    await open(page, { lang: null, local: { [`${NS}.lang`]: "<script>" } });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

test.describe("size demo", () => {
  test("the Sun preset shows about 2.95 km and the Earth about 8.9 mm", async ({ page }) => {
    await open(page);
    await expect(page.locator('#demo-size [data-preset="sun"]')).toHaveAttribute("aria-pressed", "true");
    await expect(out(page, "size", "rs")).toHaveText("2.95 km");
    expect(near(await value(page, "size", "rs"), FIX.objects.sun.rs)).toBe(true);
    await expect(out(page, "size", "diameter")).toHaveText("5.91 km");
    await expect(out(page, "size", "photon")).toHaveText("4.43 km");
    await expect(out(page, "size", "isco")).toHaveText("8.86 km");
    expect(near(await value(page, "size", "density"), FIX.objects.sun.density)).toBe(true);
    await expect(out(page, "size", "temperature")).toHaveText("6.17 × 10⁻⁸ K");
    expect(near(await value(page, "size", "temperature"), FIX.objects.sun.temperature)).toBe(true);
    await page.locator('#demo-size [data-preset="earth"]').click();
    await expect(out(page, "size", "rs")).toHaveText("8.87 mm");
    expect(near(await value(page, "size", "rs"), FIX.objects.earth.rs)).toBe(true);
    await expect(out(page, "size", "diameter")).toHaveText("1.77 cm");
    await expect(out(page, "size", "compare")).toHaveText("A ball the size of a marble.");
    await expect(page.locator("#fig-size .chart-summary")).toHaveText("Earth's mass (not a black hole): Schwarzschild radius 8.87 mm.");
  });

  test("every preset matches its fixture; the heaviest are thinner than water", async ({ page }) => {
    await open(page);
    for (const id of ["earth", "sun", "cygx1", "sgra", "m87", "ton618"]) {
      await page.locator(`#demo-size [data-preset="${id}"]`).click();
      await expect(page.locator(`#demo-size [data-preset="${id}"]`)).toHaveAttribute("aria-pressed", "true");
      expect(near(await value(page, "size", "rs"), FIX.objects[id].rs), id).toBe(true);
      expect(near(await value(page, "size", "photon"), FIX.objects[id].photonSphere), id).toBe(true);
      expect(near(await value(page, "size", "isco"), FIX.objects[id].isco), id).toBe(true);
      expect(near(await value(page, "size", "density"), FIX.objects[id].density), id).toBe(true);
      expect(near(await value(page, "size", "temperature"), FIX.objects[id].temperature), id).toBe(true);
    }
    await page.locator('#demo-size [data-preset="sgra"]').click();
    await expect(out(page, "size", "rs")).toHaveText("12.7 million km");
    await expect(out(page, "size", "compare")).toContainText("18 times the Sun's, or 0.085 AU");
    await expect(out(page, "size", "density")).toContainText("times the density of water");
    await page.locator('#demo-size [data-preset="m87"]').click();
    await expect(out(page, "size", "rs")).toHaveText("128 AU");
    await expect(out(page, "size", "density")).toHaveText("0.436 kg/m³ (2,300 times thinner than water)");
    await expect(out(page, "size", "compare")).toContainText("4.3 times that of Neptune's orbit");
    await expect(page.locator("#fig-size svg")).toHaveAttribute("aria-label", /M87\*: 128\sAU/);
  });

  test("the slider works from the keyboard and the mass field takes exact values", async ({ page }) => {
    await open(page);
    const slider = page.locator("#size-slider");
    await slider.focus();
    const before = await value(page, "size", "rs");
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => value(page, "size", "rs")).toBeGreaterThan(before);
    await expect(page.locator('#demo-size [aria-pressed="true"]')).toHaveCount(0);
    await page.keyboard.press("End");
    await expect(page.locator("#size-slider + output")).toHaveText("100 billion solar masses");
    await page.keyboard.press("Home");
    await expect(page.locator("#size-slider + output")).toHaveText("1 × 10⁻⁶ solar masses");
    await page.locator("#size-mass").fill("10");
    await expect(out(page, "size", "rs")).toHaveText("29.5 km");
    await expect(slider).toHaveValue("1");
    await page.locator("#size-mass").fill("4,3e6");
    expect(near(await value(page, "size", "rs"), FIX.objects.sgra.rs)).toBe(true);
    await expect(page.locator("#size-slider + output")).toHaveText("4.3 million solar masses");
  });

  test("invalid input shows a message and dashes, never NaN, and typed markup stays text", async ({ page }) => {
    await open(page);
    const field = page.locator("#size-mass");
    for (const bad of ["abc", "", "-5", "1e12", "0", "1e-7", "NaN", "Infinity", "1..2", "<img src=x onerror=alert(1)>".slice(0, 16)]) {
      await field.fill(bad);
      await expect(page.locator("#size-error"), bad).toBeVisible();
      await expect(page.locator("#size-error")).toHaveText("Enter a mass between 10⁻⁶ and 10¹¹ solar masses, as a number.");
      await expect(field).toHaveAttribute("aria-invalid", "true");
      for (const name of ["rs", "diameter", "photon", "isco", "density", "temperature"]) await expect(out(page, "size", name)).toHaveText("–");
      await expect(page.locator("#fig-size .chart-summary")).toHaveText("No result: the mass is not a valid number.");
      expect(await page.locator("#demo-size").innerText()).not.toMatch(/\bNaN\b|Infinity|undefined/);
    }
    expect(await page.locator("main img, main script").count()).toBe(0);
    await expect(field).toHaveAttribute("maxlength", "16");
    await field.fill("5");
    await expect(page.locator("#size-error")).toBeHidden();
    await expect(field).toHaveAttribute("aria-invalid", "false");
    await expect(out(page, "size", "rs")).toHaveText("14.8 km");
  });
});

test.describe("time demo", () => {
  test("at 2 r_s the clock runs at sqrt(1/2) of the rate far away", async ({ page }) => {
    await open(page);
    await expect(page.locator("#time-distance")).toHaveValue("2");
    await expect(out(page, "time", "factor")).toHaveText("0.707");
    expect(near(await value(page, "time", "factor"), Math.SQRT1_2, 1e-12)).toBe(true);
    expect(near(await value(page, "time", "factor"), FIX.distances.find((d) => d.x === 2).factor)).toBe(true);
    await expect(out(page, "time", "hour")).toHaveText("42.4 minutes pass here");
    await expect(out(page, "time", "redshift")).toHaveText("1.414");
    await expect(out(page, "time", "light")).toHaveText("arrives as 707 nm: red");
    await expect(page.locator("#fig-time .chart-summary")).toContainText("At 2 rs a hovering clock runs at 0.707 of the rate far away");
    await expect(page.locator("#fig-time svg circle.dot")).toHaveCount(1);
  });

  test("the presets and the field follow the fixtures; far away the factor approaches one", async ({ page }) => {
    await open(page);
    for (const ref of FIX.distances.filter((d) => [1.01, 1.5, 3, 10].includes(d.x))) {
      await page.locator(`#demo-time [data-preset="${ref.x}"]`).click();
      expect(near(await value(page, "time", "factor"), ref.factor), String(ref.x)).toBe(true);
      expect(near(await value(page, "time", "redshift"), ref.redshift), String(ref.x)).toBe(true);
      expect(near(await value(page, "time", "light"), ref.green), String(ref.x)).toBe(true);
    }
    await page.locator('#demo-time [data-preset="1.01"]').click();
    await expect(out(page, "time", "factor")).toHaveText("0.0995");
    await expect(out(page, "time", "light")).toContainText("infrared");
    await page.locator("#time-distance").fill("1000000");
    expect(await value(page, "time", "factor")).toBeGreaterThan(0.999999);
    expect(await value(page, "time", "factor")).toBeLessThan(1);
    await expect(out(page, "time", "light")).toContainText("green");
  });

  test("at and inside the horizon there is an explanation instead of a number", async ({ page }) => {
    await open(page);
    const explain = out(page, "time", "explain");
    await expect(explain).toBeHidden();
    await page.locator("#time-distance").fill("1");
    await expect(explain).toBeVisible();
    await expect(explain).toHaveAttribute("data-state", "horizon");
    await expect(explain).toContainText("Exactly at the horizon the formula gives zero");
    await expect(page.locator("#demo-time .outputs")).toBeHidden();
    await expect(page.locator("#time-error")).toBeHidden();
    await expect(page.locator("#fig-time .chart-summary")).toHaveText("At 1 rs there is no hovering clock, so no rate is shown.");
    await page.locator("#time-distance").fill("0.5");
    await expect(explain).toHaveAttribute("data-state", "inside");
    await expect(explain).toContainText("Inside the horizon there is no number to show");
    await expect(page.locator("#fig-time svg path.cross")).toHaveCount(1);
    await expect(page.locator("#fig-time svg circle.dot")).toHaveCount(0);
    expect(await page.locator("#demo-time").innerText()).not.toMatch(/\bNaN\b|Infinity|undefined/);
    // The slider reaches inside the horizon too, from the keyboard.
    await page.locator("#time-slider").focus();
    await page.keyboard.press("Home");
    await expect(explain).toHaveAttribute("data-state", "inside");
    await page.locator("#time-distance").fill("1.2");
    await expect(explain).toBeHidden();
    await expect(page.locator("#demo-time .outputs")).toBeVisible();
    expect(near(await value(page, "time", "factor"), Math.sqrt(1 - 1 / 1.2))).toBe(true);
  });

  test("invalid distances show a message and dashes", async ({ page }) => {
    await open(page);
    for (const bad of ["abc", "", "-2", "0", "1e7", "2 r_s"]) {
      await page.locator("#time-distance").fill(bad);
      await expect(page.locator("#time-error"), bad).toHaveText("Enter a distance between 0.01 and 1 million rs, as a number.");
      await expect(out(page, "time", "factor")).toHaveText("–");
      await expect(out(page, "time", "explain")).toBeHidden();
      expect(await page.locator("#demo-time").innerText()).not.toMatch(/\bNaN\b|Infinity|undefined/);
    }
    await page.locator("#time-distance").fill("2,5");
    await expect(page.locator("#time-error")).toBeHidden();
    expect(near(await value(page, "time", "factor"), Math.sqrt(0.6))).toBe(true);
  });

  test("the slider works from the keyboard", async ({ page }) => {
    await open(page);
    await page.locator("#time-slider").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#time-distance")).toHaveValue("2.05");
    await expect.poll(() => value(page, "time", "factor")).toBeGreaterThan(Math.SQRT1_2);
    await page.keyboard.press("End");
    await expect(page.locator("#time-distance")).toHaveValue("10");
    expect(near(await value(page, "time", "factor"), FIX.distances.find((d) => d.x === 10).factor)).toBe(true);
  });
});

test.describe("tidal demo", () => {
  test("the stretch at the horizon is far greater for a stellar-mass hole than for a supermassive one", async ({ page }) => {
    await open(page);
    const inG = async (id) => {
      await page.locator(`#demo-tidal [data-preset="${id}"]`).click();
      await expect(page.locator(`#demo-tidal [data-preset="${id}"]`)).toHaveAttribute("aria-pressed", "true");
      return value(page, "tidal", "stretch");
    };
    const g = FIX.constants.g0;
    const sun = await inG("sun");
    expect(near(sun, FIX.objects.sun.tidalAtHorizon / g)).toBe(true);
    await expect(out(page, "tidal", "stretch")).toHaveText("20.6 billion m/s² = 2.10 billion g");
    await expect(out(page, "tidal", "oneG")).toHaveText("3,780 km from the centre (1,300 rs)");
    await expect(out(page, "tidal", "verdict")).toHaveAttribute("data-kind", "lethal");
    const cyg = await inG("cygx1");
    expect(near(cyg, FIX.objects.cygx1.tidalAtHorizon / g)).toBe(true);
    await expect(out(page, "tidal", "verdict")).toHaveAttribute("data-kind", "lethal");
    const sgra = await inG("sgra");
    expect(near(sgra, FIX.objects.sgra.tidalAtHorizon / g)).toBe(true);
    await expect(out(page, "tidal", "stretch")).toContainText("1.14 × 10⁻⁴ g");
    await expect(out(page, "tidal", "oneG")).toHaveText("only inside the horizon");
    await expect(out(page, "tidal", "verdict")).toHaveAttribute("data-kind", "gentle");
    await expect(out(page, "tidal", "verdict")).toContainText("without noticing anything");
    const m87 = await inG("m87");
    expect(near(m87, FIX.objects.m87.tidalAtHorizon / g)).toBe(true);
    expect(sun).toBeGreaterThan(cyg);
    expect(cyg).toBeGreaterThan(1e6 * sgra);
    expect(sgra).toBeGreaterThan(m87);
    expect(sun / sgra).toBeCloseTo(4.3e6 ** 2, -6);
  });

  test("the chart marks the selected hole by more than colour", async ({ page }) => {
    await open(page);
    await page.locator('#demo-tidal [data-preset="gw150914"]').click();
    await expect(page.locator("#fig-tidal svg rect.selected")).toHaveAttribute("data-bar", "gw150914");
    await expect(page.locator("#fig-tidal svg text.strong")).toContainText("▶ GW150914");
    await expect(page.locator("#fig-tidal svg rect.bar")).toHaveCount(6);
    const widths = await page.locator("#fig-tidal svg rect.bar").evaluateAll((bars) => bars.map((b) => Number(b.getAttribute("width"))));
    expect([...widths].sort((a, b) => b - a)).toEqual(widths); // heavier holes, shorter bars
    // Keyboard: the presets are buttons.
    await page.locator('#demo-tidal [data-preset="ton618"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('#demo-tidal [data-preset="ton618"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#fig-tidal .chart-summary")).toContainText("TON 618 (estimate)");
  });
});

test.describe("orbit demo", () => {
  test("the S2 preset gives about 4 million solar masses", async ({ page }) => {
    await open(page);
    await expect(page.locator('#demo-orbit [data-preset="s2"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#orbit-period")).toHaveValue("16.05");
    await expect(page.locator("#orbit-axis")).toHaveValue("1030");
    await expect(out(page, "orbit", "mass")).toHaveText("4.24 million solar masses");
    const mass = await value(page, "orbit", "mass");
    expect(near(mass, FIX.orbitPresets.s2.massSolar)).toBe(true);
    expect(mass).toBeGreaterThan(4.0e6);
    expect(mass).toBeLessThan(4.5e6);
    await expect(out(page, "orbit", "near")).toHaveText("124 AU");
    await expect(page.locator("#fig-orbit .chart-summary")).toHaveText("An orbit of 16.05 years with a semi-major axis of 1,030 AU needs 4.24 million solar masses at its centre.");
  });

  test("the Earth and Jupiter give one solar mass; the shape of the orbit does not change the mass", async ({ page }) => {
    await open(page);
    await page.locator('#demo-orbit [data-preset="earth"]').click();
    await expect(out(page, "orbit", "mass")).toHaveText("1 solar mass");
    expect(near(await value(page, "orbit", "mass"), FIX.orbitPresets.earth.massSolar)).toBe(true);
    await page.locator('#demo-orbit [data-preset="jupiter"]').click();
    expect(near(await value(page, "orbit", "mass"), FIX.orbitPresets.jupiter.massSolar)).toBe(true);
    await page.locator('#demo-orbit [data-preset="s2"]').click();
    const before = await value(page, "orbit", "mass");
    const slider = page.locator("#orbit-eccentricity");
    await slider.focus();
    await page.keyboard.press("Home");
    await expect(page.locator("#orbit-eccentricity + output")).toHaveText("0.00");
    await expect(out(page, "orbit", "near")).toHaveText("1,030 AU");
    expect(await value(page, "orbit", "mass")).toBe(before);
    await expect(page.locator('#demo-orbit [aria-pressed="true"][data-preset]')).toHaveCount(0);
    await page.keyboard.press("End");
    await expect(out(page, "orbit", "near")).toHaveText("51.5 AU");
    expect(await value(page, "orbit", "mass")).toBe(before);
  });

  test("typed periods and sizes are validated, each with its own message", async ({ page }) => {
    await open(page);
    await page.locator("#orbit-period").fill("abc");
    await expect(page.locator("#orbit-period-error")).toHaveText("Enter a period between 0.001 and 1 million years, as a number.");
    await expect(page.locator("#orbit-axis-error")).toBeHidden();
    await expect(out(page, "orbit", "mass")).toHaveText("–");
    await expect(page.locator("#orbit-period")).toHaveAttribute("aria-invalid", "true");
    await page.locator("#orbit-axis").fill("-3");
    await expect(page.locator("#orbit-axis-error")).toHaveText("Enter a size between 0.001 and 1 million AU, as a number.");
    expect(await page.locator("#demo-orbit").innerText()).not.toMatch(/\bNaN\b|Infinity|undefined/);
    await page.locator("#orbit-period").fill("8");
    await expect(page.locator("#orbit-period-error")).toBeHidden();
    await expect(out(page, "orbit", "mass")).toHaveText("–"); // the size is still invalid
    await page.locator("#orbit-axis").fill("4");
    await expect(page.locator("#orbit-axis-error")).toBeHidden();
    expect(await value(page, "orbit", "mass")).toBeCloseTo(1, 3); // 4³ / 8² = 1
    for (const bad of ["0", "1e7", "", "1e-4"]) {
      await page.locator("#orbit-period").fill(bad);
      await expect(page.locator("#orbit-period-error"), bad).toBeVisible();
    }
  });

  test("the position slider moves the star; half a lap is the far point", async ({ page }) => {
    await open(page);
    const star = page.locator("#fig-orbit svg [data-star]");
    const slider = page.locator("#orbit-phase");
    await slider.focus();
    await page.keyboard.press("Home");
    await expect(star).toHaveAttribute("data-x", "0.1200"); // closest: 1 − e
    await expect(star).toHaveAttribute("data-y", "0.0000");
    await slider.fill("0.5");
    await expect(star).toHaveAttribute("data-x", "-1.8800"); // farthest: −(1 + e)
    await page.keyboard.press("ArrowRight");
    await expect(star).not.toHaveAttribute("data-x", "-1.8800");
  });

  test("the animation plays only when asked, and pauses", async ({ page }) => {
    await open(page);
    const demo = page.locator("#demo-orbit");
    const star = page.locator("#fig-orbit svg [data-star]");
    const play = page.locator("#orbit-play");
    await expect(demo).toHaveAttribute("data-running", "false");
    const still = await star.getAttribute("data-x");
    await page.waitForTimeout(250);
    expect(await star.getAttribute("data-x")).toBe(still); // nothing moves by itself
    await play.scrollIntoViewIfNeeded();
    await play.click();
    await expect(demo).toHaveAttribute("data-running", "true");
    await expect(play).toHaveText("Pause");
    await expect(play).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => star.getAttribute("data-x")).not.toBe(still);
    await play.click();
    await expect(demo).toHaveAttribute("data-running", "false");
    await expect(play).toHaveText("Play one lap after another");
    const paused = await star.getAttribute("data-x");
    await page.waitForTimeout(250);
    expect(await star.getAttribute("data-x")).toBe(paused);
    // Keyboard: space on the button starts it again; moving the slider stops it.
    await play.focus();
    await page.keyboard.press("Space");
    await expect(demo).toHaveAttribute("data-running", "true");
    await page.locator("#orbit-phase").fill("0.25");
    await expect(demo).toHaveAttribute("data-running", "false");
  });

  test("the animation stops when the tab is hidden and when the drawing leaves the screen", async ({ page }) => {
    await open(page);
    const demo = page.locator("#demo-orbit");
    const play = page.locator("#orbit-play");
    await play.scrollIntoViewIfNeeded();
    await play.click();
    await expect(demo).toHaveAttribute("data-running", "true");
    await setHidden(page, true);
    await expect(demo).toHaveAttribute("data-running", "false");
    await expect(out(page, "orbit", "motion")).toHaveText("Paused while the tab was hidden.");
    // While hidden it cannot be started.
    await page.evaluate(() => document.getElementById("orbit-play").click());
    await expect(demo).toHaveAttribute("data-running", "false");
    await setHidden(page, false);
    await expect(demo).toHaveAttribute("data-running", "false"); // it does not restart by itself
    await play.click();
    await expect(demo).toHaveAttribute("data-running", "true");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(demo).toHaveAttribute("data-running", "false");
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("there is no animation: the button is gone and the slider does the job", async ({ page }) => {
      await open(page);
      const demo = page.locator("#demo-orbit");
      await expect(page.locator("#orbit-play")).toBeHidden();
      await expect(out(page, "orbit", "motion")).toContainText("The animation is off because your system asks for reduced motion");
      await page.evaluate(() => document.getElementById("orbit-play").click()); // even a scripted click does nothing
      await expect(demo).toHaveAttribute("data-running", "false");
      const star = page.locator("#fig-orbit svg [data-star]");
      const before = await star.getAttribute("data-x");
      await page.waitForTimeout(250);
      expect(await star.getAttribute("data-x")).toBe(before);
      await page.locator("#orbit-phase").fill("0.5");
      await expect(star).toHaveAttribute("data-x", "-1.8800");
      // No CSS animation or transition runs anywhere on the page.
      const moving = await page.evaluate(() => document.getAnimations().length);
      expect(moving).toBe(0);
    });
  });

  test("asking for reduced motion while it plays stops it at once", async ({ page }) => {
    await open(page);
    const demo = page.locator("#demo-orbit");
    await page.locator("#orbit-play").scrollIntoViewIfNeeded();
    await page.locator("#orbit-play").click();
    await expect(demo).toHaveAttribute("data-running", "true");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(demo).toHaveAttribute("data-running", "false");
    await expect(page.locator("#orbit-play")).toBeHidden();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(page.locator("#orbit-play")).toBeVisible();
    await expect(demo).toHaveAttribute("data-running", "false");
  });
});

test.describe("Hawking demo", () => {
  test("one solar mass: about 6.2e-8 K and 2e67 years, colder than the background", async ({ page }) => {
    await open(page);
    await expect(page.locator('#demo-hawking [data-preset="sun"]')).toHaveAttribute("aria-pressed", "true");
    await expect(out(page, "hawking", "temperature")).toHaveText("6.17 × 10⁻⁸ K");
    expect(near(await value(page, "hawking", "temperature"), FIX.objects.sun.temperature)).toBe(true);
    await expect(out(page, "hawking", "lifetime")).toContainText("2.10 × 10⁶⁷ years");
    expect(near(await value(page, "hawking", "lifetime"), FIX.single.evaporationSunYears)).toBe(true);
    expect(near(await value(page, "hawking", "power"), FIX.objects.sun.power)).toBe(true);
    await expect(out(page, "hawking", "balance")).toHaveAttribute("data-kind", "colder");
    await expect(out(page, "hawking", "balance")).toContainText("so it grows");
  });

  test("the special masses: gone by now, and as warm as space", async ({ page }) => {
    await open(page);
    await page.locator('#demo-hawking [data-preset="ageMass"]').click();
    expect(near(await value(page, "hawking", "mass"), FIX.single.massForAgeOfUniverseKg)).toBe(true);
    await expect(out(page, "hawking", "lifetime")).toHaveText("13.8 billion years (1.0 times the age of the universe)");
    await expect(out(page, "hawking", "balance")).toHaveAttribute("data-kind", "warmer");
    await page.locator('#demo-hawking [data-preset="cmbMass"]').click();
    expect(near(await value(page, "hawking", "mass"), FIX.single.massForCmbTemperatureKg)).toBe(true);
    expect(near(await value(page, "hawking", "temperature"), 2.7255)).toBe(true);
    await expect(out(page, "hawking", "balance")).toHaveAttribute("data-kind", "even");
    for (const id of ["earth", "sgra", "m87"]) {
      await page.locator(`#demo-hawking [data-preset="${id}"]`).click();
      expect(near(await value(page, "hawking", "temperature"), FIX.objects[id].temperature), id).toBe(true);
      expect(near(await value(page, "hawking", "lifetime") * FIX.constants.julianYear, FIX.objects[id].evaporationSeconds), id).toBe(true);
      await expect(out(page, "hawking", "balance")).toHaveAttribute("data-kind", "colder");
    }
  });

  test("the slider works from the keyboard and the marker follows", async ({ page }) => {
    await open(page);
    const dot = page.locator("#fig-hawking svg circle.dot");
    const before = await dot.getAttribute("cx");
    await page.locator("#hawking-slider").focus();
    await page.keyboard.press("Home");
    await expect(page.locator("#hawking-slider + output")).toHaveText("1.0 × 10⁸ kg");
    expect(near(await value(page, "hawking", "mass"), 1e8)).toBe(true);
    await expect.poll(() => dot.getAttribute("cx")).not.toBe(before);
    await expect(out(page, "hawking", "balance")).toHaveAttribute("data-kind", "warmer");
    await page.keyboard.press("End");
    expect(near(await value(page, "hawking", "mass"), 1e41)).toBe(true);
    expect(await page.locator("#demo-hawking").innerText()).not.toMatch(/\bNaN\b|Infinity|undefined/);
  });
});

test.describe("reset", () => {
  test("every demo has a reset button that brings back its starting values", async ({ page }) => {
    await open(page);
    await page.locator('#demo-size button[data-preset="m87"]').click();
    await page.locator("#size-mass").fill("abc");
    await page.locator("#size-reset").click();
    await expect(page.locator("#status")).toHaveText("The demo was reset.");
    await expect(page.locator('#demo-size button[data-preset="sun"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#size-mass")).toHaveValue("1");
    await expect(page.locator("#size-error")).toBeHidden();
    await expect(out(page, "size", "rs")).toHaveText("2.95 km");

    await page.locator("#time-distance").fill("0.5");
    await page.locator("#time-reset").click();
    await expect(page.locator("#time-distance")).toHaveValue("2");
    await expect(page.locator("#time-slider")).toHaveValue("2");
    await expect(out(page, "time", "factor")).toHaveText("0.707");
    await expect(out(page, "time", "explain")).toBeHidden();

    await page.locator('#demo-tidal button[data-preset="m87"]').click();
    await page.locator("#tidal-reset").click();
    await expect(page.locator('#demo-tidal button[data-preset="sun"]')).toHaveAttribute("aria-pressed", "true");

    await page.locator('#demo-orbit button[data-preset="earth"]').click();
    await page.locator("#orbit-axis").fill("x");
    await page.locator("#orbit-phase").fill("0.9");
    await page.locator("#orbit-play").click();
    await page.locator("#orbit-reset").click();
    await expect(page.locator("#demo-orbit")).toHaveAttribute("data-running", "false");
    await expect(page.locator("#orbit-period")).toHaveValue("16.05");
    await expect(page.locator("#orbit-axis")).toHaveValue("1030");
    await expect(page.locator("#orbit-eccentricity")).toHaveValue("0.88");
    await expect(page.locator("#orbit-phase")).toHaveValue("0.3");
    await expect(page.locator("#orbit-axis-error")).toBeHidden();
    await expect(out(page, "orbit", "mass")).toHaveText("4.24 million solar masses");

    await page.locator('#demo-hawking button[data-preset="cmbMass"]').click();
    await page.locator("#hawking-reset").click();
    await expect(page.locator('#demo-hawking button[data-preset="sun"]')).toHaveAttribute("aria-pressed", "true");
    await expect(out(page, "hawking", "temperature")).toHaveText("6.17 × 10⁻⁸ K");

    await page.locator("#spin-slider").fill("0.2");
    await page.locator("#spin-reset").click();
    await expect(page.locator("#spin-slider")).toHaveValue("0.9");
    await expect(page.locator('#fig-spin [data-out="spin-horizon"]')).toHaveText("0.72 rs");
    await expect.poll(() => hashOf(page)).toBe("#s=hawking&h=30.3");
  });
});

test.describe("figures", () => {
  test("the rotation slider: no spin gives 1 and 3, spin 0.9 the fixture values", async ({ page }) => {
    await open(page);
    const spin = (name) => page.locator(`#fig-spin [data-out="spin-${name}"]`);
    const ref = FIX.kerr.find((k) => k.spin === 0.9);
    expect(near(Number(await spin("horizon").getAttribute("data-value")), ref.horizon)).toBe(true);
    expect(near(Number(await spin("pro").getAttribute("data-value")), ref.iscoPrograde)).toBe(true);
    expect(near(Number(await spin("retro").getAttribute("data-value")), ref.iscoRetrograde)).toBe(true);
    await expect(spin("horizon")).toHaveText("0.72 rs");
    await page.locator("#spin-slider").focus();
    await page.keyboard.press("Home");
    await expect(spin("horizon")).toHaveText("1.00 rs");
    await expect(spin("ergo")).toHaveText("1.00 rs");
    await expect(spin("pro")).toHaveText("3.00 rs");
    await expect(spin("retro")).toHaveText("3.00 rs");
    await page.keyboard.press("End");
    await expect(page.locator("#spin-slider + output")).toHaveText("0.99");
    const top = FIX.kerr.find((k) => k.spin === 0.99);
    expect(near(Number(await spin("pro").getAttribute("data-value")), top.iscoPrograde)).toBe(true);
    await expect(page.locator("#fig-spin svg")).toHaveAttribute("aria-label", /spin 0\.99/);
  });

  test("every figure can show its numbers as a table, and hide them again", async ({ page }) => {
    await open(page);
    for (const id of FIGURES) {
      const figure = page.locator(`#fig-${id}`);
      const toggle = figure.locator(".table-toggle");
      const holder = figure.locator(".chart-table");
      await expect(holder).toBeHidden();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(toggle).toHaveText("Hide table");
      await expect(holder.locator("table caption").first()).not.toBeEmpty();
      expect(await holder.locator("tbody tr").count(), id).toBeGreaterThanOrEqual(3);
      expect(await holder.innerText(), id).not.toMatch(BROKEN_TEXT);
      await toggle.click();
      await expect(holder).toBeHidden();
      await expect(toggle).toHaveText("Show as table");
    }
  });

  test("the tables hold the numbers behind the drawings", async ({ page }) => {
    await open(page);
    await page.locator("#fig-escape .table-toggle").click();
    const escape = page.locator("#fig-escape .chart-table");
    await expect(escape.locator('tr[data-r="4"] td').last()).toHaveText("50% of the speed of light");
    await expect(escape.locator('tr[data-body="earth"] td').last()).toContainText("11.2 km/s");
    await expect(escape.locator('tr[data-body="sun"] td').last()).toContainText("618 km/s");
    expect(near(Number(await escape.locator('tr[data-body="earth"]').getAttribute("data-speed")), FIX.single.escapeEarth)).toBe(true);
    await page.locator("#fig-anatomy .table-toggle").click();
    await expect(page.locator("#fig-anatomy .chart-table tbody tr")).toHaveCount(6);
    await expect(page.locator('#fig-anatomy tr[data-part="photon"]')).toHaveAttribute("data-radius", "1.5");
    await expect(page.locator('#fig-anatomy tr[data-part="isco"]')).toHaveAttribute("data-radius", "3");
    await expect(page.locator('#fig-anatomy tr[data-part="photon"]')).toContainText("1.5 rs");
    await page.locator("#fig-kinds .table-toggle").click();
    await expect(page.locator('#fig-kinds tr[data-example="gw190521"]')).toContainText("Intermediate-mass");
    await expect(page.locator('#fig-kinds tr[data-example="ton618"]')).toContainText("about 66 billion solar masses");
    await page.locator("#fig-time .table-toggle").click();
    await expect(page.locator('#fig-time tr[data-r="2"] td').first()).toHaveText("0.707");
    await page.locator("#fig-size .table-toggle").click();
    await expect(page.locator("#fig-size .chart-table table")).toHaveCount(2);
    await expect(page.locator('#fig-size tr[data-row="sun"]')).toContainText("2.95 km");
    await expect(page.locator('#fig-size tr[data-ladder="earthOrbit"]')).toHaveText(/Earth's orbit \(1 AU\)\s*1\sAU/);
    await page.locator("#fig-orbit .table-toggle").click();
    await expect(page.locator('#fig-orbit tr[data-row="s2"]')).toContainText("4.24 million solar masses");
    await page.locator("#fig-hawking .table-toggle").click();
    await expect(page.locator('#fig-hawking tr[data-row="sun"]')).toContainText("6.17 × 10⁻⁸ K");
    // A table follows its demo.
    await page.locator("#fig-spin .table-toggle").click();
    await page.locator("#spin-slider").fill("0.3");
    await expect(page.locator('#fig-spin tr[data-spin="0.3"]')).toHaveCount(1);
  });

  test("drawings are redrawn to fit their box, with text at a readable size", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page);
    for (const id of FIGURES) {
      const svgNode = page.locator(`#fig-${id} svg.drawing`);
      await expect.poll(async () => Number(await svgNode.getAttribute("data-width")), id).toBeLessThanOrEqual(262);
      const fit = await svgNode.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const holder = el.parentElement.getBoundingClientRect();
        const sizes = [...el.querySelectorAll("text")].map((t) => parseFloat(getComputedStyle(t).fontSize) * (box.width / Number(el.getAttribute("width"))));
        const clipped = [...el.querySelectorAll("text")].filter((t) => {
          const b = t.getBoundingClientRect();
          return b.left < box.left - 1 || b.right > box.right + 1;
        }).map((t) => t.textContent);
        const squeezed = [...el.querySelectorAll("text[data-squeezed]")].map((t) => `${t.textContent} ${t.dataset.squeezed}`);
        return { inside: box.right <= holder.right + 0.5, scale: box.width / Number(el.getAttribute("width")), smallest: Math.min(...sizes), clipped, squeezed, tooTight: squeezed.filter((entry) => Number(entry.split(" ").pop()) < 0.85) };
      });
      expect(fit.inside, id).toBe(true);
      expect(fit.scale, `${id}: drawn one unit per pixel`).toBeCloseTo(1, 2);
      expect(fit.smallest, `${id}: smallest text`).toBeGreaterThanOrEqual(11);
      expect(fit.clipped, `${id}: text outside the drawing`).toEqual([]);
      expect(fit.tooTight, `${id}: text squeezed by more than 15%`).toEqual([]);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(async () => Number(await page.locator("#fig-escape svg.drawing").getAttribute("data-width"))).toBeGreaterThan(600);
  });
});

test.describe("quiz and progress", () => {
  const question = (page, section, index) => page.locator(`#sec-${section} .quiz fieldset`).nth(index);

  test("right and wrong answers get an explanation; nothing is marked before an answer is chosen", async ({ page }) => {
    await open(page);
    const q0 = question(page, "what", 0);
    const feedback = q0.locator(".feedback");
    await expect(feedback).toHaveAttribute("role", "status");
    await q0.getByRole("button", { name: "Check answer" }).click();
    await expect(feedback).toHaveText("Choose an answer first.");
    await expect(feedback).not.toHaveAttribute("data-result", /./);
    await q0.locator("label").nth(0).click();
    await q0.getByRole("button", { name: "Check answer" }).click();
    await expect(feedback).toHaveAttribute("data-result", "wrong");
    await expect(feedback).toContainText("Not quite.");
    await expect(feedback).toContainText("It is a boundary in space-time, not a material surface.");
    await q0.locator("label").nth(1).click();
    await q0.getByRole("button", { name: "Check answer" }).click();
    await expect(feedback).toHaveAttribute("data-result", "right");
    await expect(feedback).toContainText("Right.");
    await expect(page.locator('[data-score="what"]')).toHaveText("1 of 3 right (1 answered).");
    await expect(page.locator("#nav-progress")).toHaveText("Quiz: 1 of 29 right");
  });

  test("the quiz works from the keyboard", async ({ page }) => {
    await open(page);
    const q1 = question(page, "what", 1);
    await q1.locator("input").first().focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(q1.locator("input").nth(2)).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(q1.getByRole("button")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(q1.locator(".feedback")).toHaveAttribute("data-result", "right");
  });

  test("answers are kept across a reload, a finished part is marked, and progress can be cleared after a confirmation", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    for (const [index, choice] of [[0, 1], [1, 2], [2, 0]]) {
      await question(page, "what", index).locator("input").nth(choice).check();
      await question(page, "what", index).getByRole("button").click();
    }
    await expect(page.locator('[data-score="what"]')).toHaveText("2 of 3 right (3 answered).");
    await expect(page.locator('#nav-list a[data-view="what"] .nav-done')).toHaveText("✓ done");
    const stored = JSON.parse(await page.evaluate((key) => window.localStorage.getItem(key), `${NS}.progress`));
    expect(stored).toEqual({ v: 1, quiz: { "what.0": 1, "what.1": 2, "what.2": 0 } });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(question(page, "what", 0).locator("input").nth(1)).toBeChecked();
    await expect(question(page, "what", 0).locator(".feedback")).toHaveAttribute("data-result", "right");
    await expect(question(page, "what", 2).locator(".feedback")).toHaveAttribute("data-result", "wrong");
    await expect(page.locator("#nav-progress")).toHaveText("Quiz: 2 of 29 right");
    // The progress section.
    await expect(page.locator("#meter-quiz")).toHaveAttribute("value", "2");
    await expect(page.locator("#meter-quiz")).toHaveAttribute("max", "29");
    await expect(page.locator("#meter-sections")).toHaveAttribute("value", "1");
    await expect(page.locator('.progress-table tr[data-section="what"]')).toHaveAttribute("data-done", "true");
    await expect(page.locator('.progress-table tr[data-section="what"] td')).toHaveText("2 of 3 right, 3 answered");
    await expect(page.locator('.progress-table tr[data-section="anatomy"] td')).toHaveText("not started (3 questions)");
    await expect(page.locator("#storage-note")).toHaveText("Stored in this browser only. Nothing is sent anywhere.");
    // Clearing asks first, inside the page.
    await page.locator("#clear-progress").click();
    await expect(page.locator("#clear-question")).toHaveText("Remove all your quiz answers from this browser?");
    await expect(page.locator("#clear-yes")).toBeFocused();
    await page.locator("#clear-no").click();
    await expect(page.locator("#clear-progress")).toBeFocused();
    await expect(page.locator("#meter-quiz")).toHaveAttribute("value", "2");
    await page.locator("#clear-progress").click();
    await page.locator("#clear-yes").click();
    await expect(page.locator("#status")).toHaveText("Your progress was cleared.");
    await expect(page.locator("#clear-progress")).toBeFocused();
    await expect(page.locator("#meter-quiz")).toHaveAttribute("value", "0");
    await expect(page.locator("#nav-progress")).toHaveText("Quiz: 0 of 29 right");
    await expect(page.locator('#nav-list a[data-view="what"] .nav-done')).toHaveCount(0);
    await expect(question(page, "what", 0).locator("input:checked")).toHaveCount(0);
    await expect(question(page, "what", 0).locator(".feedback")).toBeEmpty();
    expect(await page.evaluate((key) => window.localStorage.getItem(key), `${NS}.progress`)).toBe(null);
    expect(await inView(page.locator("#clear-progress"))).toBe(true);
  });

  test("the progress table's links lead to the parts", async ({ page }) => {
    await open(page);
    await page.locator('.progress-table a[data-view="kinds"]').click();
    await expect(page.locator("#h-kinds")).toBeFocused();
  });
});

test.describe("storage failures", () => {
  test("corrupt progress is set aside once, reported, and the page works", async ({ page }) => {
    await open(page, { local: { [`${NS}.progress`]: '{"v":1,"quiz":"<img src=x onerror=alert(1)>"' } });
    await expect(page.locator("#notice")).toContainText("The stored quiz answers could not be read.");
    const keys = await page.evaluate((ns) => Object.keys(window.localStorage).filter((k) => k.startsWith(ns)).sort(), NS);
    expect(keys.filter((k) => k.startsWith(`${NS}.progress.backup-`))).toHaveLength(1);
    expect(keys).not.toContain(`${NS}.progress`);
    const backupKey = keys.find((k) => k.includes("backup"));
    expect(await page.evaluate((key) => window.localStorage.getItem(key), backupKey)).toBe('{"v":1,"quiz":"<img src=x onerror=alert(1)>"');
    expect(await page.locator("main img").count()).toBe(0);
    await expect(page.locator("#nav-progress")).toHaveText("Quiz: 0 of 29 right");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice")).toBeHidden(); // reported once
    expect(await page.evaluate((ns) => Object.keys(window.localStorage).filter((k) => k.startsWith(`${ns}.progress.backup-`)).length, NS)).toBe(1);
  });

  test("progress of the right shape with impossible answers is cleaned, not thrown away", async ({ page }) => {
    await open(page, { local: { [`${NS}.progress`]: JSON.stringify({ v: 1, quiz: { "what.0": 1, "what.1": 99, "nope.0": 0, "__proto__.0": 1 } }) } });
    await expect(page.locator("#notice")).toBeHidden();
    await expect(page.locator("#nav-progress")).toHaveText("Quiz: 1 of 29 right");
    await expect(page.locator('[data-score="what"]')).toHaveText("1 of 3 right (1 answered).");
  });

  test("when storage is blocked the page says so and still works for the visit", async ({ page }) => {
    await page.addInitScript(() => {
      const fail = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Storage.prototype.getItem = fail;
      Storage.prototype.setItem = fail;
      Storage.prototype.removeItem = fail;
    });
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice")).toContainText("does not let the page store anything");
    await expect(page.locator("#storage-note")).toContainText("does not let the page store anything");
    const q0 = page.locator("#sec-what .quiz fieldset").first();
    await q0.locator("input").nth(1).check();
    await q0.getByRole("button").click();
    await expect(q0.locator(".feedback")).toHaveAttribute("data-result", "right");
    await expect(page.locator("#nav-progress")).toHaveText("Quiz: 1 of 29 right");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("h1")).toHaveText("Svarta hål");
    await expect(q0.locator(".feedback")).toHaveAttribute("data-result", "right"); // rebuilt in Swedish, with the answer kept
    await expect(q0.locator(".feedback")).toContainText("Rätt.");
    await page.locator("#clear-progress").click();
    await page.locator("#clear-yes").click();
    await expect(page.locator("#nav-progress")).toHaveText("Quiz: 0 av 29 rätt");
  });
});

test.describe("glossary and misconceptions", () => {
  test("the glossary lists at least 40 terms in both languages and searches without diacritics", async ({ page }) => {
    await open(page);
    const terms = page.locator("#glossary-list .term");
    expect(await terms.count()).toBeGreaterThanOrEqual(40);
    await expect(page.locator("#glossary-count")).toHaveText(/^\d+ terms$/);
    await expect(terms.first().locator("dt .other")).toHaveAttribute("lang", "sv");
    const search = page.locator("#glossary-search");
    await search.fill("handelsehorisont");
    await expect(terms).toHaveCount(1);
    await expect(terms.first()).toContainText("Event horizon");
    await expect(terms.first().locator(".other")).toHaveText("Händelsehorisont");
    await expect(page.locator("#glossary-count")).toHaveText("1 term");
    await search.fill("SPAGHETTI");
    await expect(terms).toHaveCount(1);
    await search.fill("zzzz");
    await expect(terms).toHaveCount(0);
    await expect(page.locator("#glossary-count")).toHaveText("No term matches.");
    await search.fill("<img src=x onerror=alert(1)>");
    await expect(terms).toHaveCount(0);
    expect(await page.locator("main img").count()).toBe(0);
    await search.fill("isco");
    await expect(terms.first().locator("dd")).toContainText("3 rs");
    await terms.first().locator("a").click();
    await expect(page.locator("#h-anatomy")).toBeFocused();
    // The query survives a change of language, and the Swedish list is searched the same way.
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("#glossary-search")).toHaveValue("isco");
    await page.locator("#glossary-search").fill("rontgen");
    await expect(page.locator("#glossary-list .term").first()).toContainText("Röntgendubbelstjärna");
  });

  test("the six misconceptions open and close, by pointer and by keyboard", async ({ page }) => {
    await open(page);
    const myths = page.locator("details.myth");
    await expect(myths).toHaveCount(6);
    await expect(myths.first().locator(".myth-body")).toBeHidden();
    await myths.first().locator("summary").click();
    await expect(myths.first().locator(".myth-body")).toBeVisible();
    await expect(myths.first().locator(".myth-body strong")).toHaveText("No.");
    await myths.nth(1).locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(myths.nth(1).locator(".myth-body")).toContainText("cosmic rays");
    await page.keyboard.press("Enter");
    await expect(myths.nth(1).locator(".myth-body")).toBeHidden();
    await expect(myths.nth(5).locator("summary")).toContainText("White holes and wormholes have been observed");
  });

  test("milestones and evidence name what was predicted, what was measured and when", async ({ page }) => {
    await open(page);
    await expect(page.locator(".milestones > li")).toHaveCount(12);
    await expect(page.locator(".milestones .year")).toHaveText(["1783", "1916", "1931", "1939", "1963", "1964–1972", "1965", "1967", "1974", "1990s", "2015", "2019–2022"]);
    await expect(page.locator('[data-milestone="ligo"]')).toContainText("14 September");
    const cards = page.locator(".card");
    await expect(cards).toHaveCount(5);
    for (const card of await cards.all()) {
      await expect(card.locator("strong").first()).toHaveText("Predicted:");
      await expect(card.locator("strong").nth(1)).toHaveText("Measured:");
    }
    await expect(page.locator('[data-evidence="waves"]')).toContainText("11 February 2016");
    await expect(page.locator('[data-evidence="stars"]')).toContainText("Nobel Prize in Physics 2020");
    await expect(page.locator('[data-evidence="images"]')).toContainText("April 2019");
  });
});

test.describe("keyboard, focus and printing", () => {
  test("the skip link is first and leads to the content", async ({ page }) => {
    await open(page);
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  });

  test("every control has a name, and ids are unique", async ({ page }) => {
    await open(page);
    const report = await page.evaluate(() => {
      const unnamed = [];
      for (const el of document.querySelectorAll("button, input, select, a[href], summary")) {
        const label = el.getAttribute("aria-label") || el.textContent.trim() || (el.labels && [...el.labels].map((l) => l.textContent.trim()).join(" "));
        if (!label) unnamed.push(el.outerHTML.slice(0, 80));
      }
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      const dangling = [...document.querySelectorAll("[aria-labelledby], [aria-controls], [aria-describedby], label[for]")].flatMap((el) => ["aria-labelledby", "aria-controls", "aria-describedby", "for"].flatMap((attr) => (el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean)).filter((id) => !document.getElementById(id)));
      return { unnamed, duplicates: ids.filter((id, i) => ids.indexOf(id) !== i), dangling, h1: document.querySelectorAll("h1").length };
    });
    expect(report.unnamed).toEqual([]);
    expect(report.duplicates).toEqual([]);
    expect(report.dangling).toEqual([]);
    expect(report.h1).toBe(1);
  });

  test("printing hides the controls, keeps the drawings and prints the closed answers too", async ({ page }) => {
    await open(page);
    await page.emulateMedia({ media: "print" });
    for (const selector of [".story-nav", ".site-header", "#size-slider", "#orbit-play", ".table-toggle", "#clear-progress", "#glossary-search", ".presets", ".pager", "#size-reset"]) {
      await expect(page.locator(selector).first(), selector).toBeHidden();
    }
    for (const id of FIGURES) await expect(page.locator(`#fig-${id} svg.drawing`), id).toBeVisible();
    await expect(page.locator(".hero-svg")).toBeVisible();
    await expect(out(page, "size", "rs")).toBeVisible();
    await expect(page.locator("#sec-what .quiz")).toBeVisible();
    const myth = await page.locator("details.myth .myth-body").first().evaluate((el) => el.getBoundingClientRect().height);
    expect(myth).toBeGreaterThan(20);
    const colours = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, fg: getComputedStyle(document.body).color }));
    expect(colours).toEqual({ bg: "rgb(255, 255, 255)", fg: "rgb(0, 0, 0)" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    // The print dialog itself opens the answers and closes them again afterwards.
    await page.emulateMedia({ media: "screen" });
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    expect(await page.locator("details.myth[open]").count()).toBe(6);
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    expect(await page.locator("details.myth[open]").count()).toBe(0);
  });

  test("dark and light schemes both draw the black hole so that it can be seen", async ({ page }) => {
    for (const scheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page);
      const seen = await page.locator("#fig-anatomy svg circle.hole").evaluate((el) => {
        const style = getComputedStyle(el);
        return { fill: style.fill, stroke: style.stroke, surface: getComputedStyle(el.closest("figure")).backgroundColor };
      });
      expect(seen.fill === seen.surface && seen.stroke === seen.surface, scheme).toBe(false);
      if (scheme === "dark") expect(seen.stroke).not.toBe(seen.fill);
    }
  });
});
