import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import {
  PLACEHOLDER_ALT,
  categoryLabel,
  countByCategory,
  counterText,
  filterImages,
  neighbours,
  parseCategory,
  parseGallery,
  parsePhotoHash,
  srcsetFor,
  stepIndex,
  swipeDirection,
  thumbSizes,
  validateImage,
  withCategory,
  wrapIndex,
} from "../gallery.js";

const URL = "/sites/image-gallery/";
const SITE = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_TEXT = readFileSync(join(SITE, "images.json"), "utf8");
const DATA = JSON.parse(DATA_TEXT);
const IMAGES = parseGallery(DATA).images;
const byCategory = (c) => IMAGES.filter((i) => i.category === c);

function entry(overrides = {}) {
  return {
    id: "a-photo",
    category: "sea",
    alt: "A calm sea",
    caption: "Calm",
    large: { src: "img/a-photo-large.webp", width: 1600, height: 1067 },
    thumb: { src: "img/a-photo-thumb.webp", width: 480, height: 320 },
    ...overrides,
  };
}

/** Width and height from a WebP file's VP8, VP8L or VP8X chunk. */
function webpSize(buf) {
  if (buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WEBP") throw new Error("not WebP");
  const fourcc = buf.toString("latin1", 12, 16);
  const p = 20;
  if (fourcc === "VP8 ") return [buf.readUInt16LE(p + 6) & 0x3fff, buf.readUInt16LE(p + 8) & 0x3fff];
  if (fourcc === "VP8L") {
    const bits = buf.readUInt32LE(p + 1);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  if (fourcc === "VP8X") return [buf.readUIntLE(p + 4, 3) + 1, buf.readUIntLE(p + 7, 3) + 1];
  throw new Error(`unknown chunk ${fourcc}`);
}

function riffChunks(buf) {
  const chunks = [];
  for (let pos = 12; pos + 8 <= buf.length; ) {
    const size = buf.readUInt32LE(pos + 4);
    chunks.push(buf.toString("latin1", pos, pos + 4));
    pos += 8 + size + (size & 1);
  }
  return chunks;
}

// ---------------------------------------------------------------------------
// Pure logic (no browser)
// ---------------------------------------------------------------------------

test.describe("data validation", () => {
  test("accepts a valid entry and returns a clean copy", () => {
    expect(validateImage(entry({ extra: "x", color: "#a1b2c3" }))).toEqual({ ...entry(), color: "#a1b2c3" });
    expect(validateImage(entry({ caption: undefined })).caption).toBe("");
    expect(validateImage(entry({ color: "red" }))).not.toHaveProperty("color");
  });

  test("rejects unsafe or malformed image paths", () => {
    for (const src of ["javascript:alert(1)", "https://example.com/a.webp", "//evil.test/a.webp", "img/../x.webp", "img/sub/x.webp", "/img/x.webp", "img/x.svg", "img/.hidden.webp", "data:image/webp;base64,AAAA", " img/x.webp"]) {
      expect(validateImage(entry({ large: { ...entry().large, src } })), src).toBeNull();
    }
  });

  test("rejects bad ids, categories, text and sizes", () => {
    const bad = [
      { id: "Upper" }, { id: "-x" }, { id: "a b" }, { id: "x".repeat(65) }, { id: 5 },
      { category: "" }, { category: "Sea" }, { category: "a/b" },
      { alt: "" }, { alt: "   " }, { alt: "x".repeat(401) }, { alt: 3 },
      { caption: 4 }, { caption: "x".repeat(401) },
      { thumb: { src: "img/t.webp", width: 0, height: 10 } },
      { thumb: { src: "img/t.webp", width: 10.5, height: 10 } },
      { thumb: { src: "img/t.webp", width: "10", height: 10 } },
      { thumb: { src: "img/t.webp", width: true, height: 10 } },
      { thumb: { src: "img/t.webp", width: 10, height: 20001 } },
      { large: null }, { thumb: [] },
    ];
    for (const overrides of bad) expect(validateImage(entry(overrides)), JSON.stringify(overrides)).toBeNull();
    for (const value of [null, "x", 1, [], undefined]) expect(validateImage(value)).toBeNull();
  });

  test("parses the document, skipping invalid and duplicate entries", () => {
    const result = parseGallery({ version: 1, images: [entry(), entry(), entry({ id: "b", alt: "" }), "junk", entry({ id: "c" })] });
    expect(result.images.map((i) => i.id)).toEqual(["a-photo", "c"]);
    expect(result.dropped).toBe(3);
    expect(result.error).toBeNull();
    expect(parseGallery(null).error).toMatch(/format/);
    expect(parseGallery([]).error).toMatch(/format/);
    expect(parseGallery({ version: 2, images: [] }).error).toMatch(/version/);
    expect(parseGallery({ version: 1, images: {} }).error).toMatch(/images/);
  });
});

test.describe("filtering, navigation and URL state", () => {
  const list = [
    entry({ id: "a", category: "sea" }),
    entry({ id: "b", category: "night-sky" }),
    entry({ id: "c", category: "sea" }),
    entry({ id: "d", category: "sea" }),
  ].map(validateImage);

  test("counts categories in order of first appearance", () => {
    expect(countByCategory(list)).toEqual([
      { id: "sea", label: "Sea", count: 3 },
      { id: "night-sky", label: "Night sky", count: 1 },
    ]);
    expect(categoryLabel("night-sky")).toBe("Night sky");
  });

  test("filters by category; null means all", () => {
    expect(filterImages(list, "sea").map((i) => i.id)).toEqual(["a", "c", "d"]);
    expect(filterImages(list, null)).toHaveLength(4);
    expect(filterImages(list, null)).not.toBe(list);
  });

  test("next and previous wrap around within the filtered list", () => {
    const sea = filterImages(list, "sea");
    expect(stepIndex(2, 1, sea.length)).toBe(0);
    expect(stepIndex(0, -1, sea.length)).toBe(2);
    expect(stepIndex(1, 1, sea.length)).toBe(2);
    expect(wrapIndex(-7, 3)).toBe(2);
    expect(wrapIndex(0, 0)).toBe(-1);
    expect(neighbours(sea, 0).map((i) => i.id)).toEqual(["d", "c"]);
    expect(neighbours(sea.slice(0, 2), 0).map((i) => i.id)).toEqual(["c"]);
    expect(neighbours(sea.slice(0, 1), 0)).toEqual([]);
    expect(counterText(2, 18)).toBe("3 / 18");
  });

  test("parses #photo=<id> strictly against the known ids", () => {
    const ids = new Set(["moonlit-bay", "a"]);
    expect(parsePhotoHash("#photo=moonlit-bay", ids)).toBe("moonlit-bay");
    expect(parsePhotoHash("photo=a", ["a"])).toBe("a");
    // The format is checked on its own, not only by looking the id up.
    for (const odd of ["A", "a b", "a/b", "<b>", "a--", "-a"]) expect(parsePhotoHash(`#photo=${odd}`, [odd]), odd).toBeNull();
    for (const hash of ["", "#", "#photo=", "#photo=unknown", "#photo=MOONLIT-BAY", "#photo=moonlit-bay&x=1", "#photo=../a", "#photo=%61", "#Photo=a", "#photo=a ", "#photo=<img src=x>", `#photo=${"a".repeat(300)}`, null]) {
      expect(parsePhotoHash(hash, ids), String(hash)).toBeNull();
    }
  });

  test("reads and writes the category query parameter", () => {
    const cats = ["sea", "night-sky"];
    expect(parseCategory("?category=sea", cats)).toBe("sea");
    expect(parseCategory("?category=desert", cats)).toBeNull();
    expect(parseCategory("?category=", cats)).toBeNull();
    expect(parseCategory("", cats)).toBeNull();
    expect(withCategory("?x=1", "sea")).toBe("?x=1&category=sea");
    expect(withCategory("?category=sea&x=1", null)).toBe("?x=1");
    expect(withCategory("?category=sea", null)).toBe("");
  });

  test("builds srcset and sizes from the data", () => {
    const image = validateImage(entry());
    expect(srcsetFor(image)).toBe("img/a-photo-thumb.webp 480w, img/a-photo-large.webp 1600w");
    expect(thumbSizes(image)).toBe("(max-width: 40em) min(100vw, 300px), min(100vw, 450px)");
  });

  test("classifies swipes", () => {
    expect(swipeDirection(-120, 10)).toBe(1);
    expect(swipeDirection(120, -20)).toBe(-1);
    expect(swipeDirection(-30, 0)).toBe(0);
    expect(swipeDirection(-120, 100)).toBe(0);
    expect(swipeDirection(Number.NaN, 0)).toBe(0);
  });
});

test.describe("committed images and data", () => {
  test("images.json is valid, has 18 pictures in mixed shapes and meaningful alt text", () => {
    const result = parseGallery(DATA);
    expect(result.error).toBeNull();
    expect(result.dropped).toBe(0);
    expect(result.images).toHaveLength(18);
    const shapes = new Set(result.images.map(({ large }) => (large.width > large.height ? "landscape" : large.width < large.height ? "portrait" : "square")));
    expect([...shapes].sort()).toEqual(["landscape", "portrait", "square"]);
    const alts = result.images.map((i) => i.alt);
    expect(new Set(alts).size).toBe(alts.length);
    for (const image of result.images) {
      expect(image.alt, image.id).not.toBe(PLACEHOLDER_ALT);
      expect(image.alt.length, image.id).toBeGreaterThan(40);
      expect(Math.max(image.large.width, image.large.height)).toBeLessThanOrEqual(1600);
      expect(Math.max(image.thumb.width, image.thumb.height)).toBeLessThanOrEqual(480);
    }
  });

  test("every file exists, matches its declared size and carries no metadata; total under 2.5 MB", () => {
    let total = 0;
    for (const image of IMAGES) {
      for (const size of [image.large, image.thumb]) {
        const buf = readFileSync(join(SITE, size.src));
        total += buf.length;
        expect(webpSize(buf), size.src).toEqual([size.width, size.height]);
        expect(riffChunks(buf).every((c) => ["VP8 ", "VP8L", "VP8X", "ALPH"].includes(c)), size.src).toBe(true);
      }
    }
    expect(total).toBeLessThan(2.5 * 1024 * 1024);
  });

  test("the no-JS grid in index.html matches images.json", () => {
    const html = readFileSync(join(SITE, "index.html"), "utf8");
    const block = html.split("<!-- gallery:static:start -->")[1].split("<!-- gallery:static:end -->")[0];
    const links = [...block.matchAll(/<a class="thumb" href="([^"]+)"><img src="([^"]+)" width="(\d+)" height="(\d+)"/g)];
    expect(links.map((m) => [m[1], m[2], Number(m[3]), Number(m[4])])).toEqual(
      IMAGES.map((i) => [i.large.src, i.thumb.src, i.thumb.width, i.thumb.height]),
    );
  });
});

const python = spawnSync("python3", ["-c", "import sys; from PIL import features; sys.exit(0 if features.check('webp') else 1)"]);
const hasPillow = python.status === 0;

test.describe("tools/build_images.py", () => {
  test("strips EXIF, GPS and XMP, applies the orientation and keeps existing alt text", () => {
    test.skip(!hasPillow, "python3 with Pillow (WebP) is not available");
    const dir = mkdtempSync(join(tmpdir(), "image-gallery-"));
    try {
      copyFileSync(join(SITE, "images.json"), join(dir, "images.json"));
      copyFileSync(join(SITE, "index.html"), join(dir, "index.html"));
      mkdirSync(join(dir, "originals"));
      const make = `
import sys
from PIL import Image
d = sys.argv[1]
exif = Image.Exif()
exif[0x010F] = "TestCam"
exif[0x0112] = 6
exif[0x8825] = {1: "N", 2: (52.0, 31.0, 12.5), 3: "E", 4: (13.0, 24.0, 36.0)}
xmp = b'<x:xmpmeta xmlns:x="adobe:ns:meta/">Secret Person</x:xmpmeta>'
im = Image.new("RGB", (300, 200), (40, 90, 160))
im.paste((255, 0, 0), (0, 0, 60, 40))
im.save(d + "/originals/Holiday GPS.jpg", "JPEG", exif=exif, xmp=xmp)
Image.new("RGB", (900, 600), (90, 60, 140)).save(d + "/originals/alpine-dawn.jpg", "JPEG", exif=exif)
open(d + "/originals/fake.jpg", "w").write("not an image")
`;
      expect(spawnSync("python3", ["-c", make, dir]).status).toBe(0);
      const run = spawnSync("python3", [join(SITE, "tools", "build_images.py"), "--site-dir", dir], { encoding: "utf8" });
      expect(run.stdout).toContain("REMINDER");
      expect(run.stderr).toContain("REFUSED fake.jpg");
      expect(run.status).toBe(1); // the fake file was refused, the others were processed

      const out = readFileSync(join(dir, "img", "holiday-gps-large.webp"));
      expect(riffChunks(out)).toEqual(["VP8 "]);
      for (const marker of ["Exif", "EXIF", "GPS", "TestCam", "xmpmeta", "Secret Person", "ICCP"]) {
        expect(out.includes(Buffer.from(marker)), marker).toBe(false);
      }
      expect(webpSize(out)).toEqual([200, 300]); // Orientation 6 applied: now portrait
      const inspect = spawnSync("python3", ["-c", `
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGB")
ex = Image.open(sys.argv[1]).getexif()
decoder_defaults = {"loop", "background", "duration", "timestamp"}  # set by the WebP reader, not stored metadata
info = sorted(k for k in Image.open(sys.argv[1]).info if k not in decoder_defaults)
print(json.dumps({"exif": len(ex), "gps": len(ex.get_ifd(0x8825)), "info": info, "topright": im.getpixel((im.width - 5, 5))}))
`, join(dir, "img", "holiday-gps-large.webp")], { encoding: "utf8" });
      const info = JSON.parse(inspect.stdout);
      expect(info.exif).toBe(0);
      expect(info.gps).toBe(0);
      expect(info.info).toEqual([]);
      expect(info.topright[0]).toBeGreaterThan(200); // the red corner moved to the top right

      const data = parseGallery(JSON.parse(readFileSync(join(dir, "images.json"), "utf8")));
      const added = data.images.find((i) => i.id === "holiday-gps");
      expect(added.alt).toBe(PLACEHOLDER_ALT);
      const kept = data.images.find((i) => i.id === "alpine-dawn");
      expect(kept.alt).toBe(IMAGES.find((i) => i.id === "alpine-dawn").alt);
      expect([kept.large.width, kept.large.height]).toEqual([600, 900]); // new files; this one was rotated too
      expect(readFileSync(join(dir, "index.html"), "utf8")).toContain('href="img/holiday-gps-large.webp"');
      expect(readFileSync(join(SITE, "images.json"), "utf8")).toBe(DATA_TEXT); // the real file is untouched
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

test.describe("page", () => {
  let consoleProblems = [];

  test.beforeEach(async ({ page }) => {
    consoleProblems = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.type() === "warning") consoleProblems.push(msg.text());
    });
    page.on("pageerror", (error) => consoleProblems.push(error.message));
  });

  test.afterEach(() => {
    expect(consoleProblems).toEqual([]);
  });

  const tiles = (page) => page.locator("#grid .tile:visible");
  const dialog = (page) => page.locator("#lightbox");
  const counter = (page) => page.locator("#lb-counter");

  test("renders the grid with lazy, sized, responsive thumbnails", async ({ page }) => {
    await page.goto(URL);
    await expect(tiles(page)).toHaveCount(18);
    await expect(page.locator("#status")).toHaveText("18 pictures");
    await expect(page.locator("#grid")).toHaveAttribute("aria-busy", "false");
    const first = IMAGES[0];
    const img = page.locator("#grid img").first();
    await expect(img).toHaveAttribute("width", String(first.thumb.width));
    await expect(img).toHaveAttribute("height", String(first.thumb.height));
    await expect(img).toHaveAttribute("loading", "lazy");
    await expect(img).toHaveAttribute("srcset", srcsetFor(first));
    await expect(img).toHaveAttribute("sizes", thumbSizes(first));
    await expect(img).toHaveAttribute("alt", first.alt);
    await expect(page.locator("#grid a.thumb").first()).toHaveAttribute("href", first.large.src);
    // Reserved aspect ratio: the frame has the right shape before the image loads.
    const box = await page.locator("#grid a.thumb").first().boundingBox();
    expect(box.width / box.height).toBeCloseTo(first.thumb.width / first.thumb.height, 1);
    await expect(page.getByRole("button", { name: "All 18 pictures" })).toHaveAttribute("aria-pressed", "true");
    for (const { id, label, count } of countByCategory(IMAGES)) {
      await expect(page.locator(`.chip[data-category="${id}"]`)).toHaveText(`${label} ${count} ${count === 1 ? "picture" : "pictures"}`);
    }
  });

  test("filters by category and keeps the filter in the URL", async ({ page }) => {
    await page.goto(URL);
    const desert = byCategory("desert");
    await page.getByRole("button", { name: /^Desert/ }).click();
    await expect(tiles(page)).toHaveCount(desert.length);
    await expect(page.getByRole("button", { name: /^Desert/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "false");
    await expect(page).toHaveURL(/\?category=desert$/);
    await expect(page.locator("#status")).toHaveText(`${desert.length} pictures in Desert`);
    expect(await tiles(page).evaluateAll((els) => els.map((el) => el.dataset.id))).toEqual(desert.map((i) => i.id));

    await page.reload();
    await expect(tiles(page)).toHaveCount(desert.length);
    await expect(page.getByRole("button", { name: /^Desert/ })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: /^All/ }).click();
    await expect(tiles(page)).toHaveCount(18);
    expect(new globalThis.URL(page.url()).search).toBe("");
  });

  test("ignores an unknown category in the URL and removes it", async ({ page }) => {
    await page.goto(`${URL}?category=%3Cscript%3E&keep=1`);
    await expect(tiles(page)).toHaveCount(18);
    await expect(page.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/\?keep=1$/);
  });

  test("lightbox opens, browses with buttons and keys, wraps, and closes with Esc", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#grid a.thumb").first().click();
    await expect(dialog(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Close viewer" })).toBeFocused();
    await expect(counter(page)).toHaveText("1 / 18");
    await expect(page.locator("#lb-img")).toHaveAttribute("src", IMAGES[0].large.src);
    await expect(page.locator("#lb-img")).toHaveAttribute("alt", IMAGES[0].alt);
    await expect(page.locator("#lb-caption")).toHaveText(IMAGES[0].caption);
    await expect(page).toHaveURL(new RegExp(`#photo=${IMAGES[0].id}$`));

    await page.getByRole("button", { name: "Next picture" }).click();
    await expect(counter(page)).toHaveText("2 / 18");
    await expect(page.locator("#lb-live")).toHaveText(`Picture 2 of 18: ${IMAGES[1].caption}`);
    await page.keyboard.press("ArrowRight");
    await expect(counter(page)).toHaveText("3 / 18");
    await expect(page.locator("#lb-img")).toHaveAttribute("src", IMAGES[2].large.src);
    await page.keyboard.press("ArrowLeft");
    await expect(counter(page)).toHaveText("2 / 18");
    await page.getByRole("button", { name: "Previous picture" }).click();
    await page.getByRole("button", { name: "Previous picture" }).click();
    await expect(counter(page)).toHaveText("18 / 18");
    await expect(page).toHaveURL(new RegExp(`#photo=${IMAGES[17].id}$`));
    await page.keyboard.press("ArrowRight");
    await expect(counter(page)).toHaveText("1 / 18");
    await page.keyboard.press("End");
    await expect(counter(page)).toHaveText("18 / 18");
    await page.keyboard.press("Home");
    await expect(counter(page)).toHaveText("1 / 18");

    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect.poll(() => new globalThis.URL(page.url()).hash).toBe(""); // cleared by the async close event
    await expect(page.locator("#grid a.thumb").first()).toBeFocused();
  });

  test("focus returns to the thumbnail that opened the lightbox", async ({ page }) => {
    await page.goto(URL);
    const opener = page.locator(`#grid a.thumb[data-id="${IMAGES[2].id}"]`);
    await opener.focus();
    await page.keyboard.press("Enter");
    await expect(counter(page)).toHaveText("3 / 18");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(counter(page)).toHaveText("5 / 18");
    await page.getByRole("button", { name: "Close viewer" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("the lightbox stays within the active filter", async ({ page }) => {
    const desert = byCategory("desert");
    await page.goto(`${URL}?category=desert`);
    await page.locator("#grid .tile:visible a.thumb").first().click();
    await expect(counter(page)).toHaveText(`1 / ${desert.length}`);
    const seen = [];
    for (let i = 0; i < desert.length; i += 1) {
      seen.push(await dialog(page).getAttribute("data-id"));
      await page.keyboard.press("ArrowRight");
    }
    expect(seen).toEqual(desert.map((i) => i.id));
    await expect(counter(page)).toHaveText(`1 / ${desert.length}`);
    await page.keyboard.press("ArrowLeft");
    await expect(counter(page)).toHaveText(`${desert.length} / ${desert.length}`);
  });

  test("preloads the neighbours of the open picture", async ({ page }) => {
    const requested = new Set();
    page.on("request", (req) => requested.add(new globalThis.URL(req.url()).pathname));
    await page.goto(URL);
    await page.locator("#grid a.thumb").first().click();
    await expect(counter(page)).toHaveText("1 / 18");
    const path = (image) => `${URL}${image.large.src}`;
    await expect.poll(() => requested.has(path(IMAGES[1])) && requested.has(path(IMAGES[17]))).toBe(true);
    expect(requested.has(path(IMAGES[5]))).toBe(false);
  });

  test("a deep link opens that picture; closing focuses its thumbnail", async ({ page }) => {
    const index = IMAGES.findIndex((i) => i.id === "moonlit-bay");
    await page.goto(`${URL}#photo=moonlit-bay`);
    await expect(dialog(page)).toBeVisible();
    await expect(counter(page)).toHaveText(`${index + 1} / 18`);
    await expect(page.locator("#lb-img")).toHaveAttribute("src", IMAGES[index].large.src);
    await page.keyboard.press("Escape");
    await expect(page.locator('#grid a.thumb[data-id="moonlit-bay"]')).toBeFocused();
  });

  test("a deep link respects the filter, or shows all when the picture is outside it", async ({ page }) => {
    const desert = byCategory("desert");
    const target = desert[1];
    await page.goto(`${URL}?category=desert#photo=${target.id}`);
    await expect(counter(page)).toHaveText(`2 / ${desert.length}`);

    await page.goto(`${URL}?category=sea#photo=${target.id}`);
    await expect(counter(page)).toHaveText(`${IMAGES.indexOf(IMAGES.find((i) => i.id === target.id)) + 1} / 18`);
    await expect(page).toHaveURL(new RegExp(`/image-gallery/#photo=${target.id}$`));
    await expect(page.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
  });

  test("invalid deep links are ignored", async ({ page }) => {
    for (const hash of ["#photo=does-not-exist", "#photo=../../index", "#photo=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E", "#photo=MOONLIT-BAY", "#photo=moonlit-bay&x=1", "#moonlit-bay"]) {
      await page.goto(`${URL}${hash}`);
      await expect(tiles(page)).toHaveCount(18);
      await expect(dialog(page), hash).toBeHidden();
    }
  });

  test("changing the hash opens and closes pictures", async ({ page }) => {
    await page.goto(URL);
    await expect(tiles(page)).toHaveCount(18);
    await page.evaluate(() => {
      location.hash = "#photo=retro-sun";
    });
    await expect(dialog(page)).toHaveAttribute("data-id", "retro-sun");
    await page.evaluate(() => {
      location.hash = "";
    });
    await expect(dialog(page)).toBeHidden();
  });

  test("swipes browse with touch, not with vertical moves or a mouse", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#grid a.thumb").first().click();
    await expect(counter(page)).toHaveText("1 / 18");
    const stage = page.locator("#lb-stage");
    const box = await stage.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    async function swipe(dx, dy, pointerType = "touch") {
      const init = { pointerId: 7, pointerType, isPrimary: true, bubbles: true, clientX: x, clientY: y };
      await stage.dispatchEvent("pointerdown", init);
      await stage.dispatchEvent("pointerup", { ...init, clientX: x + dx, clientY: y + dy });
    }
    await swipe(-200, 10);
    await expect(counter(page)).toHaveText("2 / 18");
    await swipe(-200, 0, "pen");
    await expect(counter(page)).toHaveText("3 / 18");
    await swipe(200, -15);
    await expect(counter(page)).toHaveText("2 / 18");
    await swipe(200, 0);
    await swipe(200, 0);
    await expect(counter(page)).toHaveText("18 / 18");
    await swipe(20, 0);
    await swipe(-150, 200);
    await swipe(-200, 0, "mouse");
    await expect(counter(page)).toHaveText("18 / 18");
    // A cancelled gesture does not count.
    await stage.dispatchEvent("pointerdown", { pointerId: 8, pointerType: "touch", isPrimary: true, clientX: x, clientY: y });
    await stage.dispatchEvent("pointercancel", { pointerId: 8, pointerType: "touch", isPrimary: true });
    await stage.dispatchEvent("pointerup", { pointerId: 8, pointerType: "touch", isPrimary: true, clientX: x - 300, clientY: y });
    await expect(counter(page)).toHaveText("18 / 18");
  });

  test("shows a friendly error when images.json fetch fails, and can retry", async ({ page }) => {
    let mode = "500";
    await page.route("**/images.json", (route) => {
      if (mode === "500") return route.fulfill({ status: 500, body: "boom" });
      if (mode === "abort") return route.abort("failed");
      if (mode === "html") return route.fulfill({ status: 200, contentType: "application/json", body: "<html>" });
      if (mode === "shape") return route.fulfill({ status: 200, contentType: "application/json", body: '{"version":1,"images":"nope"}' });
      return route.continue();
    });
    await page.goto(URL);
    const notice = page.getByRole("alert");
    await expect(notice).toContainText("Sorry, the pictures could not be loaded: the server answered 500.");
    await expect(page.locator("#grid .tile")).toHaveCount(0);
    await expect(page.locator("#filters .chip")).toHaveCount(0);

    for (const [m, text] of [["abort", "the network request failed"], ["html", "not valid JSON"], ["shape", "no images array"]]) {
      mode = m;
      await page.getByRole("button", { name: "Try again" }).click();
      await expect(notice).toContainText(text);
    }

    mode = "real";
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(tiles(page)).toHaveCount(18);
    await expect(notice).toBeHidden();
    // The browser itself logs the failed requests; anything else is a real problem.
    consoleProblems = consoleProblems.filter((t) => !/^Failed to load resource/.test(t));
  });

  test("skips invalid entries from images.json and renders text as text", async ({ page }) => {
    const xss = '<img src=x onerror="window.__xss=1">';
    const good = { ...DATA.images[0], alt: xss, caption: xss };
    const body = JSON.stringify({
      version: 1,
      images: [
        good,
        { ...DATA.images[1], large: { ...DATA.images[1].large, src: "javascript:alert(1)" } },
        { ...DATA.images[2], id: good.id },
        { ...DATA.images[3], alt: "" },
        DATA.images[4],
      ],
    });
    await page.route("**/images.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body }));
    await page.goto(URL);
    await expect(tiles(page)).toHaveCount(2);
    await expect(page.locator("#status")).toHaveText("2 pictures (skipped 3 invalid entries in images.json)");
    await expect(page.locator("#grid img").first()).toHaveAttribute("alt", xss);
    await page.locator("#grid a.thumb").first().click();
    await expect(page.locator("#lb-caption")).toHaveText(xss);
    await expect(page.locator("#lightbox img")).toHaveCount(1);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    expect(await page.locator("a[href^='javascript:']").count()).toBe(0);
  });

  test("thumbnails are real links: modifier clicks open the image itself", async ({ page, context }) => {
    await page.goto(URL);
    const link = page.locator("#grid a.thumb").first();
    await expect(link).toHaveAttribute("href", IMAGES[0].large.src);
    const [popup] = await Promise.all([context.waitForEvent("page"), link.click({ modifiers: ["Control"] })]);
    // A new tab starts at about:blank, which counts as loaded, so wait for the address itself.
    await expect(popup).toHaveURL(new RegExp(`${IMAGES[0].large.src}$`));
    await expect(dialog(page)).toBeHidden();
    await popup.close();
  });

  test("respects reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${URL}#photo=${IMAGES[0].id}`);
    await expect(dialog(page)).toBeVisible();
    expect(await dialog(page).evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    expect(await page.locator("#grid img").first().evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the static grid links every thumbnail to its large image", async ({ page }) => {
    await page.goto(URL);
    const links = page.locator(".grid-static a.thumb");
    await expect(links).toHaveCount(18);
    expect(await links.evaluateAll((els) => els.map((a) => a.getAttribute("href")))).toEqual(IMAGES.map((i) => i.large.src));
    await expect(page.locator(".grid-static img").first()).toHaveAttribute("alt", IMAGES[0].alt);
    await expect(page.locator("#status")).toBeHidden();
    // Playwright's text matching skips <noscript>, so read the DOM text directly.
    await expect(page.locator(".nojs-note")).toBeVisible();
    expect(await page.locator(".nojs-note").textContent()).toContain("Filters and the viewer need JavaScript.");
    const [response] = await Promise.all([page.waitForResponse((r) => r.url().endsWith(IMAGES[0].large.src)), links.first().click()]);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/webp");
    await expect(page).toHaveURL(new RegExp(`${IMAGES[0].large.src}$`));
  });
});
