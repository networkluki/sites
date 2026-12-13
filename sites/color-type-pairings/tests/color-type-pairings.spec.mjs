import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import {
  CVD_MATRICES,
  contrastRatio,
  deltaEOK,
  formatRatio,
  gamutMapOklch,
  hexToOklch,
  hexToRgb,
  inGamut,
  linearToSrgb,
  normalizeHex,
  oklabToOklch,
  oklchToOklab,
  oklchToSrgb,
  relativeLuminance,
  rgbToHex,
  simulateCvd,
  simulateHex,
  srgbToLinear,
  srgbToOklch,
  wcagRating,
  xyzToOklab,
} from "../color.js";
import { RAINBOW, ROLES, SCHEMES, contrastPairs, generatePalette, schemeTargets, shufflePalette, tonalRamp } from "../palette.js";
import { PAIRINGS, SCALES, fontStack, parseBase, parseLineHeight, parseRatio, typeScale } from "../type.js";
import { MAX_FAVOURITES, STORAGE_KEY, cleanName, cssVariables, designTokens, normalizeFavourite, parseFavourites, serializeFavourites } from "../tokens.js";

const URL = "/sites/color-type-pairings/";
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Small seeded generator so "random" tests are repeatable. */
function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const close = (a, b, tol) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(tol);

// ---------------- Colour conversions ----------------

test.describe("colour conversions", () => {
  test("parses and formats hex colours, rejecting anything else", () => {
    expect(hexToRgb("#fff")).toEqual([1, 1, 1]);
    expect(rgbToHex(hexToRgb("#3B4FD8"))).toBe("#3b4fd8");
    expect(normalizeHex(" abc ")).toBe("#aabbcc");
    for (const bad of ["", "#12", "#1234567", "red", "url(x)", "#fff;color:red", null, 12]) expect(hexToRgb(bad), String(bad)).toBeNull();
    expect(rgbToHex([2, -1, Number.NaN])).toBe("#ff0000");
  });

  test("the sRGB transfer functions are inverses and continuous at the threshold", () => {
    for (let c = -0.2; c <= 1.2; c += 0.01) close(linearToSrgb(srgbToLinear(c)), c, 1e-12);
    close(srgbToLinear(0.04045), 0.04045 / 12.92, 1e-12);
    close(srgbToLinear(0.0405), Math.pow((0.0405 + 0.055) / 1.055, 2.4), 1e-12);
    close(srgbToLinear(1), 1, 1e-12);
  });

  test("known OKLCH values for the sRGB primaries, white and grey", () => {
    const expectLch = (hex, [L, C, H]) => {
      const lch = hexToOklch(hex);
      close(lch[0], L, 1e-4);
      close(lch[1], C, 1e-4);
      if (C > 0) close(lch[2], H, 1e-3);
    };
    // Same values as the culori library (independent implementation).
    expectLch("#ff0000", [0.62796, 0.25768, 29.23388]);
    expectLch("#00ff00", [0.86644, 0.29483, 142.49535]);
    expectLch("#0000ff", [0.45201, 0.31321, 264.05202]);
    expectLch("#ffffff", [1, 0, 0]);
    expectLch("#000000", [0, 0, 0]);
    // Greys are achromatic: chroma (almost) zero and hue reported as 0.
    const grey = hexToOklch("#808080");
    expect(grey[1]).toBeLessThan(1e-6);
    expect(grey[2]).toBe(0);
  });

  test("XYZ to OKLab matches Ottosson's published example pairs", () => {
    const pairs = [
      [[0.95, 1, 1.089], [1, 0, 0]],
      [[1, 0, 0], [0.45, 1.236, -0.019]],
      [[0, 1, 0], [0.922, -0.671, 0.263]],
      [[0, 0, 1], [0.153, -1.415, -0.449]],
    ];
    for (const [xyz, lab] of pairs) {
      const got = xyzToOklab(xyz);
      for (let i = 0; i < 3; i += 1) close(got[i], lab[i], 2e-3);
    }
  });

  test("sRGB -> OKLCH -> sRGB round trips within tolerance", () => {
    const random = rng(42);
    for (let i = 0; i < 2000; i += 1) {
      const rgb = [random(), random(), random()];
      const back = oklchToSrgb(srgbToOklch(rgb));
      for (let k = 0; k < 3; k += 1) close(back[k], rgb[k], 1e-9);
      expect(rgbToHex(back)).toBe(rgbToHex(rgb));
    }
    const lab = oklchToOklab([0.7, 0.1, 200]);
    const lch = oklabToOklch(lab);
    close(lch[2], 200, 1e-9);
  });

  test("gamut mapping always lands inside sRGB within one JND of the reduced-chroma colour", () => {
    // CSS Color 4 guarantee: the result is in gamut and less than deltaE OK 0.02
    // away from a colour with the same lightness and hue and no more chroma.
    for (let L = 0.02; L < 1; L += 0.04) {
      for (const C of [0, 0.03, 0.08, 0.15, 0.25, 0.4, 0.5]) {
        for (let H = 0; H < 360; H += 15) {
          const rgb = gamutMapOklch([L, C, H]);
          expect(inGamut(rgb, 0), `${L} ${C} ${H}`).toBe(true);
          const lab = oklchToOklab(srgbToOklch(rgb));
          const h = (H * Math.PI) / 180;
          const along = Math.min(C, Math.max(0, lab[1] * Math.cos(h) + lab[2] * Math.sin(h)));
          expect(deltaEOK(lab, [L, along * Math.cos(h), along * Math.sin(h)]), `${L} ${C} ${H}`).toBeLessThan(0.0201);
        }
      }
    }
    // In mid lightness, saturated colours keep roughly their hue.
    for (const H of [0, 60, 145, 245, 300]) {
      const mapped = srgbToOklch(gamutMapOklch([0.6, 0.4, H]));
      expect(Math.abs(((mapped[2] - H + 540) % 360) - 180), `hue ${H}`).toBeLessThan(8);
    }
    // In-gamut colours are not changed.
    const inside = [0.6, 0.1, 250];
    const rgb = gamutMapOklch(inside);
    expect(deltaEOK(oklchToOklab(srgbToOklch(rgb)), oklchToOklab(inside))).toBeLessThan(1e-9);
    expect(gamutMapOklch([1.2, 0.3, 40])).toEqual([1, 1, 1]);
    expect(gamutMapOklch([-0.1, 0.3, 40])).toEqual([0, 0, 0]);
    expect(gamutMapOklch([Number.NaN, 0.2, 10])).toEqual([0, 0, 0]);
    // A very saturated green is pulled back to a less saturated in-gamut green.
    const green = srgbToOklch(gamutMapOklch([0.7, 0.4, 145]));
    expect(green[1]).toBeLessThan(0.4);
    expect(green[1]).toBeGreaterThan(0.15);
  });
});

test.describe("WCAG contrast", () => {
  test("black on white is 21:1 and identical colours are 1:1", () => {
    expect(contrastRatio([0, 0, 0], [1, 1, 1])).toBe(21);
    expect(contrastRatio([1, 1, 1], [0, 0, 0])).toBe(21);
    expect(contrastRatio([0.3, 0.6, 0.2], [0.3, 0.6, 0.2])).toBe(1);
    expect(relativeLuminance([1, 1, 1])).toBeCloseTo(1, 12);
    expect(relativeLuminance([0, 0, 0])).toBe(0);
  });

  test("known pairs: #767676 passes AA on white, #777777 does not", () => {
    const white = [1, 1, 1];
    close(contrastRatio(hexToRgb("#767676"), white), 4.5422, 1e-4);
    close(contrastRatio(hexToRgb("#777777"), white), 4.4781, 1e-4);
    expect(wcagRating(contrastRatio(hexToRgb("#767676"), white)).aaNormal).toBe(true);
    expect(wcagRating(contrastRatio(hexToRgb("#777777"), white)).aaNormal).toBe(false);
    // Pure red on white: about 4.0:1, enough only for large text.
    const red = wcagRating(contrastRatio(hexToRgb("#ff0000"), white));
    expect(red).toEqual({ aaNormal: false, aaLarge: true, aaaNormal: false, aaaLarge: false });
  });

  test("thresholds are inclusive and ratios are never rounded up for display", () => {
    expect(wcagRating(4.5)).toEqual({ aaNormal: true, aaLarge: true, aaaNormal: false, aaaLarge: true });
    expect(wcagRating(4.4999)).toEqual({ aaNormal: false, aaLarge: true, aaaNormal: false, aaaLarge: false });
    expect(wcagRating(7).aaaNormal).toBe(true);
    expect(wcagRating(2.99).aaLarge).toBe(false);
    expect(wcagRating(Number.NaN).aaLarge).toBe(false);
    expect(formatRatio(4.4999)).toBe("4.49:1");
    expect(formatRatio(21)).toBe("21.00:1");
  });
});

test.describe("colour vision deficiency simulation", () => {
  test("uses the published Machado et al. (2009) severity 1.0 matrices", () => {
    expect(CVD_MATRICES.protanopia[0]).toEqual([0.152286, 1.052583, -0.204868]);
    expect(CVD_MATRICES.deuteranopia[1]).toEqual([0.280085, 0.672501, 0.047413]);
    expect(CVD_MATRICES.tritanopia[2]).toEqual([0.004733, 0.691367, 0.3039]);
    // Each row sums to 1, so white and greys are preserved.
    for (const m of Object.values(CVD_MATRICES)) for (const row of m) close(row[0] + row[1] + row[2], 1, 2e-6);
  });

  test("keeps neutrals, stays in gamut and makes red and green harder to tell apart", () => {
    for (const type of ["protanopia", "deuteranopia", "tritanopia"]) {
      expect(simulateHex("#ffffff", type)).toBe("#ffffff");
      expect(simulateHex("#000000", type)).toBe("#000000");
      expect(simulateHex("#808080", type)).toBe("#808080");
      const random = rng(7);
      for (let i = 0; i < 200; i += 1) expect(inGamut(simulateCvd([random(), random(), random()], type), 0)).toBe(true);
    }
    const lab = (hex, type) => oklchToOklab(srgbToOklch(hexToRgb(simulateHex(hex, type))));
    const normal = deltaEOK(lab("#d62828", "none"), lab("#2a9d3a", "none"));
    for (const type of ["protanopia", "deuteranopia"]) expect(deltaEOK(lab("#d62828", type), lab("#2a9d3a", type))).toBeLessThan(normal * 0.6);
    expect(simulateCvd([0.2, 0.4, 0.6], "none")).toEqual([0.2, 0.4, 0.6]);
    expect(simulateCvd([0.2, 0.4, 0.6], "__proto__")).toEqual([0.2, 0.4, 0.6]);
    expect(simulateHex("nope", "protanopia")).toBeNull();
  });
});

// ---------------- Palettes ----------------

test.describe("palette generation", () => {
  test("every band and scheme gives six valid colours with readable text", () => {
    for (const band of RAINBOW) {
      for (const scheme of SCHEMES) {
        const p = generatePalette({ band: band.id, scheme: scheme.id });
        expect(Object.keys(p.colors)).toEqual([...ROLES]);
        for (const role of ROLES) expect(p.colors[role].hex).toMatch(/^#[0-9a-f]{6}$/);
        const textOnBg = contrastRatio(hexToRgb(p.colors.text.hex), hexToRgb(p.colors.background.hex));
        expect(textOnBg, `${band.id}/${scheme.id}`).toBeGreaterThanOrEqual(7);
      }
    }
  });

  test("schemes use the documented hue relationships", () => {
    const h = 245;
    expect(schemeTargets(h, "complementary").secondary[2]).toBe(65);
    expect(schemeTargets(h, "triadic").secondary[2]).toBe(5);
    expect(schemeTargets(h, "triadic").accent[2]).toBe(125);
    expect(schemeTargets(h, "analogous").secondary[2]).toBe(275);
    expect(schemeTargets(h, "analogous").accent[2]).toBe(215);
    expect(schemeTargets(h, "shades").secondary[2]).toBe(245);
    expect(schemeTargets(h, "nope")).toBeNull();
  });

  test("locked colours survive band changes and shuffles; the rest change", () => {
    const blue = generatePalette({ band: "blue", scheme: "complementary" });
    const red = generatePalette({ band: "red", scheme: "complementary", previous: blue, locked: ["primary"] });
    expect(red.colors.primary).toBe(blue.colors.primary);
    expect(red.colors.secondary.hex).not.toBe(blue.colors.secondary.hex);
    const shuffled = shufflePalette(red, ["primary", "text"], rng(3));
    expect(shuffled.colors.primary).toBe(red.colors.primary);
    expect(shuffled.colors.text).toBe(red.colors.text);
    expect(ROLES.filter((r) => shuffled.colors[r].hex !== red.colors[r].hex).length).toBeGreaterThanOrEqual(3);
    // Repeatable with the same random sequence.
    expect(shufflePalette(red, [], rng(9))).toEqual(shufflePalette(red, [], rng(9)));
    // Backgrounds stay light and text stays dark after many shuffles.
    const random = rng(11);
    for (let i = 0; i < 50; i += 1) {
      const p = shufflePalette(red, [], random);
      expect(p.colors.background.mapped[0]).toBeGreaterThan(0.9);
      expect(p.colors.text.mapped[0]).toBeLessThan(0.35);
    }
    expect(generatePalette({ band: "<b>", scheme: "x" })).toMatchObject({ band: "red", scheme: "complementary" });
  });

  test("tonal ramp runs from light to dark and contrast pairs cover every pair", () => {
    const ramp = tonalRamp("green");
    expect(ramp.map((r) => r.step)).toEqual([50, 100, 200, 300, 400, 500, 600, 700, 800, 900]);
    for (let i = 1; i < ramp.length; i += 1) expect(ramp[i].mapped[0]).toBeLessThan(ramp[i - 1].mapped[0]);
    const pairs = contrastPairs(generatePalette({ band: "violet", scheme: "triadic" }).colors);
    expect(pairs).toHaveLength(15);
    for (const p of pairs) expect(p.ratio).toBeGreaterThanOrEqual(1);
    expect(new Set(pairs.map((p) => `${p.a}-${p.b}`)).size).toBe(15);
  });
});

// ---------------- Typography and export ----------------

test.describe("typography", () => {
  test("modular scale and input parsing", () => {
    const scale = typeScale(16, 1.25);
    expect(scale.find((s) => s.step === 0)).toEqual({ step: 0, px: 16, rem: 1 });
    expect(scale.find((s) => s.step === 1).px).toBe(20);
    expect(scale.find((s) => s.step === 2).px).toBe(25);
    expect(scale.find((s) => s.step === -1).px).toBe(12.8);
    expect(scale.find((s) => s.step === 5).px).toBeCloseTo(48.83, 2);
    expect(parseRatio("1.618")).toBe(1.618);
    expect(parseRatio("1.7")).toBeNull();
    expect(parseBase("18")).toBe(18);
    expect(parseBase("40")).toBeNull();
    expect(parseLineHeight("1.55")).toBe(1.55);
    expect(parseLineHeight("3")).toBeNull();
    expect(parseLineHeight("abc")).toBeNull();
    expect(SCALES.length).toBeGreaterThanOrEqual(5);
  });

  test("4 to 6 pairings with valid stacks; vendored fonts and their licences ship with the site", async () => {
    expect(PAIRINGS.length).toBeGreaterThanOrEqual(4);
    expect(PAIRINGS.length).toBeLessThanOrEqual(6);
    expect(new Set(PAIRINGS.map((p) => p.id)).size).toBe(PAIRINGS.length);
    expect(fontStack(["Source Serif 4", "Georgia", "serif"])).toBe('"Source Serif 4", Georgia, serif');
    const css = await readFile(path.join(SITE, "fonts", "fonts.css"), "utf8");
    const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThanOrEqual(5);
    for (const url of urls) {
      const file = path.join(SITE, "fonts", url);
      expect((await stat(file)).size, url).toBeGreaterThan(1000);
      const licence = await readFile(path.join(path.dirname(file), "OFL.txt"), "utf8");
      expect(licence).toContain("SIL Open Font License, Version 1.1");
    }
    for (const p of PAIRINGS.filter((x) => x.vendored)) {
      for (const family of [p.heading.family[0], p.body.family[0]]) expect(css, family).toContain(`font-family: "${family}"`);
    }
  });
});

const sample = () => {
  const p = generatePalette({ band: "orange", scheme: "analogous" });
  return {
    colors: Object.fromEntries(ROLES.map((r) => [r, p.colors[r].hex])),
    ramp: tonalRamp("orange"),
    band: "orange",
    type: { pairing: "grotesk", ratio: 1.333, base: 16, lineHeight: 1.5 },
  };
};

test.describe("export", () => {
  test("CSS custom properties list colours, ramp, fonts and sizes", () => {
    const input = sample();
    const css = cssVariables(input);
    expect(css.startsWith(":root {\n")).toBe(true);
    for (const role of ROLES) expect(css).toContain(`--color-${role}: ${input.colors[role]};`);
    expect(css).toContain(`--color-orange-500: ${input.ramp[5].hex};`);
    expect(css).toContain('--font-heading: "Space Grotesk", system-ui');
    expect(css).toContain("--font-body: Inter, system-ui");
    expect(css).toContain("--line-height-body: 1.5;");
    expect(css).toContain("--font-size-0: 1rem;");
    expect(css).toContain("--font-size-minus-1: 0.75rem;");
  });

  test("design tokens follow the DTCG 2025.10 shapes", () => {
    const input = sample();
    const tokens = designTokens(input);
    expect(tokens.$schema).toBe("https://www.designtokens.org/schemas/2025.10/format.json");
    for (const role of ROLES) {
      const t = tokens.color[role];
      expect(t.$type).toBe("color");
      expect(t.$value.colorSpace).toBe("srgb");
      expect(t.$value.hex).toBe(input.colors[role]);
      const back = rgbToHex(t.$value.components);
      expect(back).toBe(input.colors[role]);
    }
    expect(Object.keys(tokens.color.orange)).toHaveLength(10);
    expect(tokens.font.body).toEqual({ $type: "fontFamily", $value: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"] });
    expect(tokens.fontSize["0"]).toEqual({ $type: "dimension", $value: { value: 1, unit: "rem" } });
    expect(tokens.lineHeight.body).toEqual({ $type: "number", $value: 1.5 });
    expect(JSON.parse(JSON.stringify(tokens))).toEqual(tokens);
  });
});

function favourite(overrides = {}) {
  return {
    id: "fav-0123456789abcdef",
    name: "Sunset",
    band: "orange",
    scheme: "analogous",
    colors: Object.fromEntries(ROLES.map((r) => [r, "#123456"])),
    locked: ["primary"],
    type: { pairing: "editorial", ratio: 1.25, base: 17, lineHeight: 1.6 },
    savedAt: 1765000000000,
    ...overrides,
  };
}

test.describe("favourites storage", () => {
  test("round trips valid favourites", () => {
    const list = [favourite(), favourite({ id: "fav-aaaaaaaaaaaaaaaa", name: "Second" })];
    expect(parseFavourites(serializeFavourites(list))).toEqual({ favourites: list, dropped: 0, error: null });
    expect(STORAGE_KEY.startsWith("sites.color-type-pairings.")).toBe(true);
  });

  test("rejects broken data and drops invalid entries", () => {
    expect(parseFavourites(null)).toEqual({ favourites: [], dropped: 0, error: null });
    expect(parseFavourites("{oops").error).toBe("not valid JSON");
    expect(parseFavourites("[]").error).toBe("unexpected format");
    expect(parseFavourites('{"version":9,"favourites":[]}').error).toMatch(/version/);
    const bad = [
      favourite({ id: "x" }),
      favourite({ name: "   " }),
      favourite({ band: "pink" }),
      favourite({ scheme: "random" }),
      favourite({ colors: { ...favourite().colors, background: "#fff;background:url(x)" } }),
      favourite({ colors: { ...favourite().colors, text: "red" } }),
      favourite({ type: { pairing: "comic", ratio: 1.25, base: 17, lineHeight: 1.6 } }),
      favourite({ type: { pairing: "editorial", ratio: 9, base: 17, lineHeight: 1.6 } }),
      favourite({ savedAt: -1 }),
      "junk",
      null,
    ];
    const result = parseFavourites(JSON.stringify({ version: 1, favourites: [favourite(), favourite(), ...bad] }));
    expect(result.favourites).toHaveLength(1);
    expect(result.dropped).toBe(bad.length + 1); // the duplicate id too
    const many = Array.from({ length: MAX_FAVOURITES + 5 }, (_, i) => favourite({ id: `fav-${String(i).padStart(8, "0")}` }));
    expect(parseFavourites(serializeFavourites(many)).favourites).toHaveLength(MAX_FAVOURITES);
  });

  test("cleans names and filters locked roles", () => {
    expect(cleanName("  Hi\u0000 there\n ")).toBe("Hi there");
    expect(cleanName("x".repeat(100))).toHaveLength(60);
    const fav = normalizeFavourite(favourite({ locked: ["primary", "primary", "nonsense", "__proto__"] }));
    expect(fav.locked).toEqual(["primary"]);
    expect(normalizeFavourite(favourite({ colors: { ...favourite().colors, accent: "#ABC" } })).colors.accent).toBe("#aabbcc");
  });
});

// ---------------- Browser tests ----------------

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function open(page) {
  await page.goto(URL);
  await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
}

const swatchHex = (page, role) => page.locator(`.swatch[data-role="${role}"]`).getAttribute("data-hex");
const rgbOf = (hex) => {
  const [r, g, b] = hexToRgb(hex).map((v) => Math.round(v * 255));
  return `rgb(${r}, ${g}, ${b})`;
};

test.describe("page", () => {
  test("loads without console errors and shows a full palette", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page);
    await expect(page.getByRole("heading", { level: 1, name: "Rainbow colour & type pairings" })).toBeVisible();
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    await expect(page.locator(".swatch")).toHaveCount(6);
    await expect(page.locator("#ramp li")).toHaveCount(10);
    await expect(page.locator(".pair")).toHaveCount(15);
    await expect(page.locator("body")).toHaveAttribute("data-band", "blue");
    expect(problems).toEqual([]);
  });

  test("choosing a band and a scheme generates the matching OKLCH palette", async ({ page }) => {
    await open(page);
    await page.getByRole("radio", { name: "Red" }).check();
    await expect(page.locator("body")).toHaveAttribute("data-band", "red");
    const expected = generatePalette({ band: "red", scheme: "complementary" });
    for (const role of ROLES) expect(await swatchHex(page, role)).toBe(expected.colors[role].hex);
    await expect(page.locator('#ramp li[data-step="500"] code')).toHaveText(tonalRamp("red")[5].hex);
    await page.getByRole("radio", { name: "Triadic" }).check();
    await expect(page.locator("body")).toHaveAttribute("data-scheme", "triadic");
    expect(await swatchHex(page, "secondary")).toBe(generatePalette({ band: "red", scheme: "triadic" }).colors.secondary.hex);
    // The swatch is painted with exactly that colour.
    const chip = page.locator('.swatch[data-role="primary"] .swatch-color');
    await expect(chip).toHaveCSS("background-color", rgbOf(expected.colors.primary.hex));
  });

  test("locked colours stay put when shuffling", async ({ page }) => {
    await open(page);
    const before = Object.fromEntries(await Promise.all(ROLES.map(async (r) => [r, await swatchHex(page, r)])));
    await page.getByRole("button", { name: "Lock Primary" }).click();
    await expect(page.getByRole("button", { name: "Lock Primary" })).toHaveAttribute("aria-pressed", "true");
    for (let i = 0; i < 3; i += 1) await page.getByRole("button", { name: "Shuffle unlocked colours" }).click();
    expect(await swatchHex(page, "primary")).toBe(before.primary);
    const changed = [];
    for (const r of ROLES) if ((await swatchHex(page, r)) !== before[r]) changed.push(r);
    expect(changed.length).toBeGreaterThanOrEqual(3);
    // Changing band keeps the locked colour too.
    await page.getByRole("radio", { name: "Green" }).check();
    expect(await swatchHex(page, "primary")).toBe(before.primary);
  });

  test("contrast badges match the WCAG calculation for the shown colours", async ({ page }) => {
    await open(page);
    const pairs = page.locator(".pair");
    const count = await pairs.count();
    let fails = 0;
    for (let i = 0; i < count; i += 1) {
      const pair = pairs.nth(i);
      const [a, b] = (await pair.getAttribute("data-pair")).split("-");
      const ratio = contrastRatio(hexToRgb(await swatchHex(page, a)), hexToRgb(await swatchHex(page, b)));
      await expect(pair.locator(".pair-ratio")).toHaveText(formatRatio(ratio));
      const rating = wcagRating(ratio);
      await expect(pair.locator(".badge").nth(0)).toHaveAttribute("data-pass", String(rating.aaNormal));
      await expect(pair.locator(".badge").nth(1)).toHaveAttribute("data-pass", String(rating.aaLarge));
      await expect(pair.locator(".badge").nth(2)).toHaveAttribute("data-pass", String(rating.aaaNormal));
      await expect(pair.locator(".badge").nth(3)).toHaveAttribute("data-pass", String(rating.aaaLarge));
      if (!rating.aaNormal) fails += 1;
    }
    expect(fails).toBeGreaterThan(0); // some pairs (e.g. background on surface) must be flagged
    await expect(page.locator('.pair[data-pair="background-text"] .badge').first()).toContainText("AA normal: pass");
    // Sorted from the highest ratio down.
    const ratios = await pairs.evaluateAll((els) => els.map((e) => Number(e.dataset.ratio)));
    expect([...ratios].sort((x, y) => y - x)).toEqual(ratios);
  });

  test("the colour-blindness toggle redraws colours but not the values", async ({ page }) => {
    await open(page);
    const hex = await swatchHex(page, "primary");
    const chip = page.locator('.swatch[data-role="primary"] .swatch-color');
    await expect(chip).toHaveCSS("background-color", rgbOf(hex));
    for (const type of ["protanopia", "deuteranopia", "tritanopia"]) {
      await page.getByRole("radio", { name: new RegExp(`^${type}$`, "i") }).check();
      await expect(page.locator("body")).toHaveAttribute("data-cvd", type);
      await expect(chip).toHaveCSS("background-color", rgbOf(simulateHex(hex, type)));
      await expect(page.locator('.swatch[data-role="primary"] .swatch-hex')).toHaveText(hex);
      await expect(page.locator(".preview .sample-button")).toHaveCSS("background-color", rgbOf(simulateHex(hex, type)));
    }
    await page.getByRole("radio", { name: "Typical vision" }).check();
    await expect(chip).toHaveCSS("background-color", rgbOf(hex));
  });

  test("font pairings, scale ratio and line height drive the preview", async ({ page }) => {
    await open(page);
    const h1 = page.locator(".preview .sample-h1");
    await expect(h1).toHaveCSS("font-family", /Playfair Display/);
    await page.getByRole("radio", { name: /Modern grotesk/ }).check();
    await expect(page.locator("body")).toHaveAttribute("data-pairing", "grotesk");
    await expect(h1).toHaveCSS("font-family", /Space Grotesk/);
    await expect(page.locator(".preview")).toHaveCSS("font-family", /Inter/);
    await expect.poll(() => page.evaluate(() => document.fonts.check('700 20px "Space Grotesk"'))).toBe(true);
    await page.getByLabel("Type scale (modular ratio)").selectOption("1.5");
    await expect(h1).toHaveCSS("font-size", `${Math.round(17 * 1.5 ** 5 * 100) / 100}px`);
    await page.getByLabel("Body size").fill("20");
    await expect(page.locator("#base-value")).toHaveText("20 px");
    await expect(page.locator(".preview")).toHaveCSS("font-size", "20px");
    await page.getByLabel("Line height").fill("1.9");
    await expect(page.locator(".preview")).toHaveCSS("line-height", `${20 * 1.9}px`);
    await expect(page.locator("#css-output")).toContainText("--line-height-body: 1.9;");
    await page.getByRole("radio", { name: /Technical/ }).check();
    await expect(h1).toHaveCSS("font-family", /ui-monospace/);
  });

  test.describe("export", () => {
    test.use({ permissions: ["clipboard-read", "clipboard-write"] });
    test("copies CSS custom properties and JSON tokens", async ({ page }) => {
      await open(page);
      const primary = await swatchHex(page, "primary");
      await page.getByRole("button", { name: "Copy CSS" }).click();
      await expect(page.locator("#copy-status")).toHaveText("CSS copied to the clipboard.");
      const css = await page.evaluate(() => navigator.clipboard.readText());
      expect(css).toContain(`--color-primary: ${primary};`);
      expect(css).toContain("--font-heading:");
      await page.getByRole("button", { name: "Copy JSON" }).click();
      await expect(page.locator("#copy-status")).toHaveText("JSON copied to the clipboard.");
      const tokens = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
      expect(tokens.color.primary.$value.hex).toBe(primary);
      expect(tokens.color.blue["500"].$type).toBe("color");
    });
  });

  test("favourites persist, render names as text and survive corrupt storage", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page);
    await page.getByRole("button", { name: "Save favourite" }).click();
    await expect(page.locator(".favourite")).toHaveCount(0);
    await page.getByLabel("Name").fill('<img src=x onerror="document.body.dataset.pwned=1">');
    await page.getByRole("button", { name: "Save favourite" }).click();
    await expect(page.locator(".favourite")).toHaveCount(1);
    await expect(page.locator(".fav-name")).toHaveText('<img src=x onerror="document.body.dataset.pwned=1">');
    await expect(page.locator(".favourites img")).toHaveCount(0);
    const saved = { primary: await swatchHex(page, "primary") };

    await page.getByRole("radio", { name: "Violet" }).check();
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
    await expect(page.locator(".favourite")).toHaveCount(1);
    await page.getByRole("button", { name: /^Load / }).click();
    await expect(page.locator("body")).toHaveAttribute("data-band", "blue");
    expect(await swatchHex(page, "primary")).toBe(saved.primary);
    await expect(page.locator("body")).not.toHaveAttribute("data-pwned", "1");

    await page.getByRole("button", { name: /^Delete / }).click();
    await expect(page.locator(".favourite")).toHaveCount(0);
    expect(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).favourites).toEqual([]);
    expect(problems).toEqual([]);

    // Corrupt data is backed up, not overwritten, and the page still works.
    await page.evaluate((key) => localStorage.setItem(key, "{definitely not json"), STORAGE_KEY);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#fav-notice")).toContainText("unreadable");
    const backups = await page.evaluate((key) => Object.keys(localStorage).filter((k) => k.startsWith(`${key}.corrupt-`)), STORAGE_KEY);
    expect(backups).toHaveLength(1);
    expect(await page.evaluate((k) => localStorage.getItem(k), backups[0])).toBe("{definitely not json");
    await expect(page.locator(".swatch")).toHaveCount(6);

    // Partly invalid data: good entries load, bad ones are dropped and backed up.
    const good = favourite({ name: "Kept" });
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [STORAGE_KEY, JSON.stringify({ version: 1, favourites: [good, { id: "bad" }] })]);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
    await expect(page.locator(".fav-name")).toHaveText("Kept");
    await expect(page.locator("#fav-notice")).toContainText("1 entry was skipped");
  });
});

for (const [width, height] of [
  [360, 740],
  [320, 640],
]) {
  test.describe(`narrow phone ${width} px`, () => {
    test.use({ viewport: { width, height } });
    test("no horizontal scrolling and the controls fit", async ({ page }) => {
      const problems = watchConsole(page);
      await open(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      for (const selector of [".back", '.band[data-band="violet"]', "#shuffle", '.swatch[data-role="accent"]', "#ramp", ".pair >> nth=0", '.pairing[data-pairing="technical"]', "#ratio", "#preview", "#copy-json", "#fav-name"]) {
        const box = await page.locator(selector).boundingBox();
        expect(box, selector).not.toBeNull();
        expect(box.x, selector).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, selector).toBeLessThanOrEqual(width + 0.5);
      }
      expect(problems).toEqual([]);
    });
  });
}
