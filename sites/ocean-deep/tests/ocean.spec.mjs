import { expect, test } from "@playwright/test";
import {
  MAX_DEPTH,
  OCEAN_HEIGHT,
  depthToY,
  hullLoad,
  lightLevel,
  pressureBar,
  vesselStatus,
  yToDepth,
  zoneAt,
} from "../depth.js";
import { CREATURES, LANGS, MARKERS, UI, VESSELS, ZONES_TEXT } from "../content.js";
import { CREATURE_ART, VESSEL_ART } from "../art.js";

const URL = "/sites/ocean-deep/";
const vessel = (id) => VESSELS.find((v) => v.id === id);

test.describe("depth model", () => {
  test("scroll mapping is monotonic and invertible", () => {
    let previous = -1;
    for (const depth of [0, 1, 10, 199, 200, 650, 1000, 2999, 3350, 3800, 4000, 6000, 8336, MAX_DEPTH]) {
      const y = depthToY(depth);
      expect(y).toBeGreaterThan(previous);
      expect(yToDepth(y)).toBeCloseTo(depth, 6);
      previous = y;
    }
    expect(depthToY(MAX_DEPTH)).toBe(OCEAN_HEIGHT);
    expect(depthToY(-50)).toBe(0);
    expect(yToDepth(OCEAN_HEIGHT + 1000)).toBe(MAX_DEPTH);
  });

  test("pressure grows by about one atmosphere per 10 m", () => {
    expect(pressureBar(0)).toBeCloseTo(1.013, 3);
    expect(pressureBar(10) / 1.01325).toBeCloseTo(1.99, 1);
    expect(pressureBar(3350)).toBeGreaterThan(335);
    expect(pressureBar(3350)).toBeLessThan(345);
  });

  test("zones and light bands follow NOAA's boundaries", () => {
    expect(zoneAt(199).id).toBe("sunlight");
    expect(zoneAt(200).id).toBe("twilight");
    expect(zoneAt(1000).id).toBe("midnight");
    expect(zoneAt(4000).id).toBe("abyss");
    expect(zoneAt(6000).id).toBe("hadal");
    expect(zoneAt(MAX_DEPTH).id).toBe("hadal");
    expect([lightLevel(150), lightLevel(500), lightLevel(1500)]).toEqual(["sunlit", "dim", "dark"]);
  });

  test("vessel status thresholds", () => {
    const titan = vessel("titan");
    expect(vesselStatus(titan, 3000)).toBe("ok");
    expect(vesselStatus(titan, 3150)).toBe("strain");
    expect(vesselStatus(titan, 3350)).toBe("lost");
    expect(hullLoad(titan, 3800)).toBeCloseTo(100, 5);

    const diver = vessel("diver");
    expect([20, 32, 50, 400].map((d) => vesselStatus(diver, d))).toEqual(["ok", "warning", "beyond", "turnback"]);

    const thresher = vessel("military");
    expect([300, 350, 500, 600, 730].map((d) => vesselStatus(thresher, d))).toEqual(["ok", "warning", "beyond", "strain", "lost"]);

    expect(vesselStatus(vessel("alvin"), 6600)).toBe("turnback");
    expect(vesselStatus(vessel("limiting"), MAX_DEPTH)).toBe("warning");
  });
});

test.describe("content", () => {
  test("every text exists in Swedish and English", () => {
    const uiKeys = (lang) => Object.keys(UI[lang]).sort();
    expect(uiKeys("sv")).toEqual(uiKeys("en"));
    for (const zone of Object.values(ZONES_TEXT)) for (const lang of LANGS) expect(zone[lang].name && zone[lang].text).toBeTruthy();
    for (const marker of MARKERS) {
      for (const lang of LANGS) {
        expect(marker.title[lang], `title ${marker.depth}`).toBeTruthy();
        expect(marker.body[lang].length, `body ${marker.depth}`).toBeGreaterThan(0);
      }
      expect(marker.body.sv.length, `paragraph count ${marker.depth}`).toBe(marker.body.en.length);
      expect(marker.depth).toBeGreaterThanOrEqual(0);
      expect(marker.depth).toBeLessThanOrEqual(MAX_DEPTH);
    }
    for (const v of VESSELS) {
      expect(VESSEL_ART[v.art], v.id).toBeTruthy();
      for (const lang of LANGS) expect(v.name[lang] && v.limitLabel[lang] && v.messages.ok[lang]).toBeTruthy();
      for (const message of Object.values(v.messages)) expect(Object.keys(message).sort()).toEqual([...LANGS].sort());
    }
    for (const c of CREATURES) {
      expect(CREATURE_ART[c.art], c.id).toBeTruthy();
      expect(c.from).toBeLessThan(c.to);
      expect(c.to).toBeLessThanOrEqual(MAX_DEPTH);
      for (const lang of LANGS) expect(c.name[lang] && c.fact[lang]).toBeTruthy();
    }
  });
});

test.describe("page", () => {
  test.use({ locale: "en-GB" });

  test("starts in the browser language and switches to Swedish", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".intro").first()).toContainText("Dive from the surface");

    await page.getByRole("button", { name: "SV" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator(".intro").first()).toContainText("Dyk från ytan");
    await expect(page.getByRole("button", { name: "SV" })).toHaveAttribute("aria-pressed", "true");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#marker-titan h3")).toHaveText("≈3 350 m: Titan imploderar (2023)");
  });

  test("a depth link opens the page at that depth", async ({ page }) => {
    await page.goto(`${URL}#depth=3800`);
    await expect(page.locator("#hud-depth")).toContainText("3,800 m");
    await expect(page.locator("#hud-zone")).toHaveText("Midnight zone");
    await expect(page.locator("#hud-light")).toHaveText("No sunlight");
    await expect(page.locator(".marker", { hasText: "3,800 m: Titanic" })).toBeInViewport();
  });

  test("Titan strains, implodes at about 3,350 m and resets when you go back up", async ({ page }) => {
    await page.goto(`${URL}#depth=3200`);
    await expect(page.locator("#hull-state")).toHaveText("Hull under strain");
    await expect(page.locator("#vessel-sprite")).toHaveClass(/strain/);

    await page.evaluate(() => {
      window.location.hash = "#depth=3400";
    });
    await expect(page.locator("#hull-state")).toHaveText("Contact lost");
    await expect(page.locator("#vessel-sprite")).toHaveClass(/lost/);
    await expect(page.locator("#vessel-msg")).toContainText("Five people died");
    await expect(page.locator("body")).toHaveClass(/vessel-lost/);

    await page.evaluate(() => {
      window.location.hash = "#depth=3000";
    });
    await expect(page.locator("#hull-state")).toHaveText("Within limits");
    await expect(page.locator("#vessel-sprite")).not.toHaveClass(/lost/);
    await expect(page.locator("#vessel-msg")).toHaveText(/^Simulation reset\. Carbon-fibre hull/);
  });

  test("other vessels: the diver turns back, Thresher is lost at its estimated collapse depth", async ({ page }) => {
    await page.goto(URL);
    await page.getByLabel("Vessel").selectOption("diver");
    await page.evaluate(() => {
      window.location.hash = "#depth=400";
    });
    await expect(page.locator("#hull-state")).toHaveText("Turning back");
    await expect(page.locator("#vessel-msg")).toContainText("332 m");

    await page.getByLabel("Vessel").selectOption("military");
    await page.evaluate(() => {
      window.location.hash = "#depth=760";
    });
    await expect(page.locator("#hull-state")).toHaveText("Contact lost");
    await expect(page.locator("#vessel-msg")).toContainText("129 people");

    await page.reload();
    await expect(page.getByLabel("Vessel")).toHaveValue("military");
  });

  test("jump menu moves to a chosen depth", async ({ page }) => {
    await page.goto(URL);
    await page.getByLabel("Jump to").selectOption({ label: "8,336 m: the deepest fish ever filmed" });
    await expect(page).toHaveURL(/#depth=8336$/);
    await expect(page.locator("#hud-zone")).toHaveText("Hadal zone");
  });

  test("lots of fish and sharks, with facts on click", async ({ page }) => {
    await page.goto(URL);
    expect(await page.locator('[data-creature="shark"]').count()).toBeGreaterThanOrEqual(10);
    expect(await page.locator(".c-fish .school-member").count()).toBeGreaterThan(200);
    await page.locator('[data-creature="shark"]').first().dispatchEvent("click");
    await expect(page.locator("#info-name")).toHaveText("Great white shark");
    await expect(page.locator("#info-fact")).toContainText("1,200 m");
    await page.keyboard.press("Escape");
    await expect(page.locator("#info")).toBeHidden();
  });

  test("creatures in view keep swimming, including those that start off-screen", async ({ page }) => {
    await page.goto(`${URL}#depth=100`);
    await page.waitForTimeout(500);
    const result = await page.evaluate(() => {
      const rows = [...document.querySelectorAll(".creature")].filter((row) => {
        const r = row.getBoundingClientRect();
        return r.bottom > 0 && r.top < window.innerHeight;
      });
      const paused = rows.filter((row) => {
        const swimmer = row.querySelector(".swimmer");
        return !swimmer || getComputedStyle(swimmer).animationPlayState !== "running";
      });
      return { rows: rows.length, paused: paused.length };
    });
    expect(result.rows).toBeGreaterThan(5);
    expect(result.paused).toBe(0);
  });

  test("creature facts open from the keyboard, one tab stop per species", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator(".creature .swimmer:not([tabindex='-1'])")).toHaveCount(CREATURES.length);
    const shark = page.locator('[data-creature="shark"] .swimmer:not([tabindex="-1"])');
    await expect(shark).toHaveAttribute("aria-label", "Great white shark");
    await shark.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#info-name")).toHaveText("Great white shark");
    await page.getByRole("button", { name: "SV" }).click();
    await expect(shark).toHaveAttribute("aria-label", "Vithaj");
  });

  test("the source list links to the investigations", async ({ page }) => {
    await page.goto(URL);
    const hrefs = await page.locator("#sources a").evaluateAll((links) => links.map((a) => a.href));
    expect(hrefs).toContain("https://www.ntsb.gov/investigations/AccidentReports/Reports/MIR2536.pdf");
    expect(hrefs.every((href) => href.startsWith("https://"))).toBe(true);
  });
});

test.describe("reduced motion", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("no flash or shake when the hull fails", async ({ page }) => {
    await page.goto(`${URL}#depth=3300`);
    await page.evaluate(() => {
      window.location.hash = "#depth=3400";
    });
    await expect(page.locator("#hull-state")).toHaveText("Contact lost");
    await expect(page.locator("#flash")).not.toHaveClass(/on/);
    await expect(page.locator("body")).not.toHaveClass(/shake/);
    const animation = await page.locator(".creature .swimmer").first().evaluate((node) => getComputedStyle(node).animationName);
    expect(animation).toBe("none");
  });
});

test.describe("small screens", () => {
  test.use({ locale: "sv-SE", viewport: { width: 390, height: 844 } });

  test("no horizontal scrolling and the instruments stay visible", async ({ page }) => {
    await page.goto(`${URL}#depth=1000`);
    await expect(page.locator("#hud")).toBeInViewport();
    await expect(page.locator("#hud-zone")).toHaveText("Midnattszonen");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
