// Unit tests of the pure modules (no browser): the image records and files, filter/search/sort, the
// hash, stored progress, the demo models, language files, sources and version tokens.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { IMAGES, INSTRUMENTS, TYPES, UPDATED, largeFile, thumbFile } from "../images.js";
import { formatDate, formatNumber } from "../format.js";
import { GLOSSARY, searchGlossary } from "../glossary.js";
import { UI, UI_LANGS, fill, pickUiLang } from "../i18n.js";
import { USED_INSTRUMENTS, YEARS, byYear, filterImages, fold, imageBytes, matchesQuery, neighbour, sortImages } from "../logic.js";
import { bandOf, dustTransmission, redshifted, sliderToMicrons } from "../physics.js";
import { QUESTIONS } from "../quiz.js";
import { SOURCES, SOURCE_IDS, getSource, isSafeUrl } from "../sources.js";
import { KEYS, MAX_STORED, NS, parseProgress, score, serialiseProgress } from "../storage.js";
import { IDS, MAX_HASH, defaultState, formatHash, parseHash } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const ids = (list) => list.map((x) => x.id);
const state = (over = {}) => ({ ...defaultState(), ...over });

// Reads width and height from a WebP header (VP8, VP8L or VP8X).
function webpSize(path) {
  const b = readFileSync(path);
  if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WEBP") throw new Error(`${path} is not WebP`);
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === "VP8L") {
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  throw new Error(`${path}: unknown WebP chunk ${kind}`);
}
// True when the WebP file carries EXIF or XMP metadata chunks.
const hasMetadata = (path) => /EXIF|XMP /.test(readFileSync(path).toString("latin1"));

test.describe("image records", () => {
  test("24–32 images with unique, safe ids", () => {
    expect(IMAGES.length).toBeGreaterThanOrEqual(24);
    expect(IMAGES.length).toBeLessThanOrEqual(32);
    expect(new Set(ids(IMAGES)).size).toBe(IMAGES.length);
    for (const x of IMAGES) expect(x.id).toMatch(/^[a-z0-9-]{4,30}$/);
  });

  test("dates are real, after launch and not after the update date", () => {
    for (const x of IMAGES) {
      expect(x.date, x.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(`${x.date}T00:00:00Z`).toISOString().slice(0, 10), x.id).toBe(x.date);
      expect(x.date >= "2022-01-01" && x.date <= UPDATED, x.id).toBe(true);
    }
  });

  test("types and instruments are known; every type is used", () => {
    for (const x of IMAGES) {
      expect(TYPES, x.id).toContain(x.type);
      expect(x.instruments.length, x.id).toBeGreaterThan(0);
      expect(new Set(x.instruments).size).toBe(x.instruments.length);
      for (const i of x.instruments) expect(INSTRUMENTS, x.id).toContain(i);
    }
    for (const type of TYPES) expect(IMAGES.some((x) => x.type === type), type).toBe(true);
  });

  test("distances, when present, are positive numbers with a known unit", () => {
    for (const x of IMAGES) {
      if (x.dist === null) continue;
      expect(x.dist).toHaveLength(2);
      expect(Number.isFinite(x.dist[0]) && x.dist[0] > 0, x.id).toBe(true);
      expect(["ly", "Gly"], x.id).toContain(x.dist[1]);
    }
  });

  test("every image has a credit, an ESA title and an https esawebb.org page for its id", () => {
    for (const x of IMAGES) {
      expect(x.credit.length, x.id).toBeGreaterThan(5);
      expect(x.credit).not.toMatch(/[<>]|undefined|null/);
      expect(x.esaTitle.length, x.id).toBeGreaterThan(3);
      expect(x.url).toBe(`https://esawebb.org/images/${x.id}/`);
      expect(isSafeUrl(x.url)).toBe(true);
    }
  });

  test("both languages: titles, captions and 2–5 sentence descriptions that differ", () => {
    for (const x of IMAGES) {
      for (const lang of UI_LANGS) {
        const text = x[lang];
        expect(text.title.length, `${x.id} ${lang}`).toBeGreaterThan(3);
        expect(text.caption.length, `${x.id} ${lang}`).toBeGreaterThan(15);
        expect(text.caption.length).toBeLessThan(110);
        const sentences = text.text.split(/[.!?](?:\s|$)/).filter((s) => s.trim().length > 3).length;
        expect(sentences, `${x.id} ${lang}`).toBeGreaterThanOrEqual(2);
        expect(sentences, `${x.id} ${lang}`).toBeLessThanOrEqual(5);
      }
      expect(x.sv.text).not.toBe(x.en.text);
    }
  });

  test("every image file exists with the recorded size and bytes, within budget, without metadata", () => {
    for (const x of IMAGES) {
      for (const [file, rec, maxBytes, maxSide] of [[thumbFile(x.id), x.thumb, 60_000, 640], [largeFile(x.id), x.large, 350_000, 1600]]) {
        const path = new URL(file, SITE);
        expect(statSync(path).size, file).toBe(rec[2]);
        expect(rec[2], file).toBeLessThanOrEqual(maxBytes);
        expect(webpSize(path), file).toEqual([rec[0], rec[1]]);
        expect(Math.max(rec[0], rec[1]), file).toBeLessThanOrEqual(maxSide);
        expect(hasMetadata(path), file).toBe(false);
      }
    }
  });

  test("no stray files in img/ and the whole site stays under 12 MB", () => {
    const expected = new Set(IMAGES.flatMap((x) => [thumbFile(x.id).slice(4), largeFile(x.id).slice(4)]));
    expect(new Set(readdirSync(new URL("img/", SITE)))).toEqual(expected);
    const total = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((sum, d) => {
      const p = new URL(d.name + (d.isDirectory() ? "/" : ""), dir);
      return sum + (d.isDirectory() ? total(p) : statSync(p).size);
    }, 0);
    expect(total(SITE)).toBeLessThan(12 * 1024 * 1024);
    expect(imageBytes()).toBeLessThan(10 * 1024 * 1024);
  });
});

test.describe("filter, search and sort", () => {
  test("default state: all images, newest first", () => {
    const list = filterImages(defaultState());
    expect(list).toHaveLength(IMAGES.length);
    for (let i = 1; i < list.length; i++) expect(list[i - 1].date >= list[i].date).toBe(true);
  });

  test("oldest first reverses the date order", () => {
    const list = filterImages(state({ sort: "asc" }));
    expect(list[0].date).toBe([...IMAGES].map((x) => x.date).sort()[0]);
    for (let i = 1; i < list.length; i++) expect(list[i - 1].date <= list[i].date).toBe(true);
    expect(sortImages(IMAGES, "asc").map((x) => x.date)).toEqual(sortImages(IMAGES, "desc").map((x) => x.date).reverse());
  });

  test("type, instrument and year filters combine", () => {
    expect(ids(filterImages(state({ type: "solar" })))).toEqual(ids(sortImages(IMAGES.filter((x) => x.type === "solar"))));
    const miriGalaxies = filterImages(state({ type: "galaxy", ins: "MIRI" }));
    expect(miriGalaxies.length).toBeGreaterThan(0);
    expect(miriGalaxies.every((x) => x.type === "galaxy" && x.instruments.includes("MIRI"))).toBe(true);
    const y2023 = filterImages(state({ y: 2023 }));
    expect(y2023.every((x) => x.date.startsWith("2023"))).toBe(true);
    expect(y2023.length).toBe(IMAGES.filter((x) => x.date.startsWith("2023")).length);
    expect(filterImages(state({ type: "exoplanet", y: 2022 }))).toEqual([]);
  });

  test("search ignores case and diacritics and works in both languages", () => {
    expect(fold("  Hästhuvud  ÖVER ")).toBe("hasthuvud over");
    expect(ids(filterImages(state({ q: "hasthuvud" })))).toEqual(["weic2411a"]);
    expect(ids(filterImages(state({ q: "HORSEHEAD" })))).toEqual(["weic2411a"]);
    expect(ids(filterImages(state({ q: "krabbnebulosan" })))).toEqual(["weic2326a"]);
    expect(filterImages(state({ q: "nebulosa" })).length).toBeGreaterThan(3);
    expect(filterImages(state({ q: "galaxy cluster" })).length).toBeGreaterThan(0);
    expect(filterImages(state({ q: "zzqx" }))).toEqual([]);
    expect(matchesQuery(IMAGES[0], "")).toBe(true);
    expect(filterImages(state({ q: "<script>" }))).toEqual([]);
  });

  test("hostile filter values fail closed", () => {
    expect(filterImages({ type: "__proto__" })).toEqual([]);
    expect(filterImages({ type: "all", ins: "Hubble" })).toEqual([]);
    expect(filterImages(null)).toHaveLength(IMAGES.length);
  });

  test("years, used instruments, grouping by year and neighbours", () => {
    expect(YEARS[0]).toBe(2022);
    expect(USED_INSTRUMENTS).toEqual(["NIRCam", "MIRI"]);
    const groups = byYear();
    expect(groups.reduce((n, g) => n + g.images.length, 0)).toBe(IMAGES.length);
    expect(neighbour(["a", "b", "c"], "c", 1)).toBe("a");
    expect(neighbour(["a", "b", "c"], "a", -1)).toBe("c");
    expect(neighbour(["a"], "x", 1)).toBeNull();
  });
});

test.describe("hash", () => {
  test("round trip and defaults", () => {
    const s = state({ type: "nebula", ins: "MIRI", y: 2023, q: "ring", sort: "asc", img: "weic2320a" });
    expect(parseHash(formatHash(s)).state).toEqual(s);
    expect(formatHash(defaultState())).toBe("");
    expect(parseHash("#img=weic2209a").state.img).toBe("weic2209a");
  });

  test("plain links are not state", () => {
    expect(parseHash("#gallery").plain).toBe(true);
    expect(parseHash("").plain).toBe(true);
    expect(parseHash(undefined).plain).toBe(true);
  });

  test("hostile input is ignored and reported", () => {
    const bad = parseHash("#img=weic9999z&type=__proto__&y=1999&ins=Hubble&q=%3Cimg%3E&sort=up&evil<b>=1");
    expect(bad.state).toEqual(defaultState());
    expect(bad.invalid).toEqual(["img", "type", "y", "ins", "q", "sort", "evil?b?"]);
    expect(parseHash(`#q=${"a".repeat(MAX_HASH)}`).invalid).toEqual(["(too long)"]);
    expect(parseHash("#img=../../etc/passwd").state.img).toBe("");
    expect(parseHash("#img=javascript:alert(1)").state.img).toBe("");
    expect(parseHash("#img=weic2209a&img=weic2205a").state.img).toBe("weic2209a");
    expect(IDS).toHaveLength(IMAGES.length);
  });
});

test.describe("stored quiz progress", () => {
  test("keys are namespaced", () => {
    expect(NS).toBe("sites.webb-images");
    for (const key of Object.values(KEYS)) expect(key.startsWith("sites.webb-images.")).toBe(true);
  });

  test("valid progress is read; unknown ids and bad answers are dropped", () => {
    const raw = JSON.stringify({ v: 1, answers: { q1: 1, q2: 9, nope: 0, q3: "0", __proto__: 1 } });
    expect(parseProgress(raw)).toEqual({ status: "ok", answers: { q1: 1 } });
    expect(parseProgress(serialiseProgress({ q1: 1, q4: 1 })).answers).toEqual({ q1: 1, q4: 1 });
  });

  test("corrupt or hostile data is reported as corrupt", () => {
    for (const raw of ["{", "[]", "null", '"x"', '{"v":2,"answers":{}}', "x".repeat(MAX_STORED + 1), 5]) expect(parseProgress(raw).status, String(raw).slice(0, 20)).toBe("corrupt");
    expect(parseProgress(null).status).toBe("none");
  });

  test("score counts correct answers", () => {
    const all = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.answer]));
    expect(score(all)).toEqual({ answered: QUESTIONS.length, correct: QUESTIONS.length, total: QUESTIONS.length });
    expect(score({}).answered).toBe(0);
  });
});

test.describe("quiz, glossary and sources", () => {
  test("6–8 questions with valid answers, links and sources in both languages", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(6);
    expect(QUESTIONS.length).toBeLessThanOrEqual(8);
    for (const q of QUESTIONS) {
      expect(q.answer).toBeLessThan(q.options);
      for (const lang of UI_LANGS) expect(q[lang].options).toHaveLength(q.options);
      expect(getSource(q.src) ?? IMAGES.find((x) => x.id === q.src), q.id).toBeTruthy();
      const img = /^#img=(.+)$/.exec(q.link);
      if (img) expect(IDS).toContain(img[1]);
      else expect(q.link).toMatch(/^#(about|infrared|colours)$/);
    }
  });

  test("glossary has 20+ unique terms and searches both languages", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(20);
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
    expect(searchGlossary("rodforskjutning").map((g) => g.id)).toEqual(["redshift"]);
    expect(searchGlossary("CORONAGRAPH").map((g) => g.id)).toContain("coronagraph");
    expect(searchGlossary("")).toHaveLength(GLOSSARY.length);
    expect(searchGlossary("zzqx")).toEqual([]);
  });

  test("sources are https, unique and include the licence and usage terms", () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    for (const s of SOURCES) expect(isSafeUrl(s.url), s.id).toBe(true);
    expect(getSource("ccby").url).toBe("https://creativecommons.org/licenses/by/4.0/");
    expect(getSource("copyright").url).toBe("https://esawebb.org/copyright/");
    expect(isSafeUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeUrl("http://esawebb.org/")).toBe(false);
    expect(isSafeUrl("https://user:pw@esawebb.org/")).toBe(false);
  });
});

test.describe("demo models", () => {
  test("slider maps 0–100 to 0.4–28 microns, clamped", () => {
    expect(sliderToMicrons(0)).toBeCloseTo(0.4);
    expect(sliderToMicrons(100)).toBeCloseTo(28);
    expect(sliderToMicrons(-5)).toBeCloseTo(0.4);
    expect(sliderToMicrons("x")).toBeCloseTo(0.4);
  });

  test("dust lets more through at longer wavelengths", () => {
    expect(dustTransmission(0.55)).toBeLessThan(0.1);
    expect(dustTransmission(2)).toBeGreaterThan(dustTransmission(0.55));
    expect(dustTransmission(20)).toBeGreaterThan(0.95);
  });

  test("redshift and bands", () => {
    expect(redshifted(0.656, 0)).toBeCloseTo(0.656);
    expect(redshifted(0.656, 9)).toBeCloseTo(6.56);
    expect(redshifted(0.656, -3)).toBeCloseTo(0.656);
    expect(bandOf(0.5)).toBe("bandVisible");
    expect(bandOf(2)).toBe("bandNear");
    expect(bandOf(10)).toBe("bandMid");
  });
});

test.describe("language and formatting", () => {
  test("both language files have the same keys and no empty strings", () => {
    const keys = (o) => Object.keys(o).sort();
    expect(keys(UI.sv)).toEqual(keys(UI.en));
    expect(keys(UI.sv.typeName)).toEqual([...TYPES].sort());
    for (const lang of UI_LANGS) for (const [k, v] of Object.entries(UI[lang])) if (typeof v === "string") expect(v.length, `${lang}.${k}`).toBeGreaterThan(0);
  });

  test("placeholders match between languages", () => {
    const holes = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of Object.keys(UI.en)) if (typeof UI.en[k] === "string") expect(holes(UI.sv[k]), k).toEqual(holes(UI.en[k]));
  });

  test("language choice: stored, browser, default", () => {
    expect(pickUiLang("sv", ["en-US"])).toBe("sv");
    expect(pickUiLang("xx", ["sv-SE"])).toBe("sv");
    expect(pickUiLang(null, ["de"])).toBe("en");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });

  test("dates and numbers", () => {
    expect(formatDate("2022-07-12", "en")).toBe("12 July 2022");
    expect(formatDate("2022-07-12", "sv")).toBe("12 juli 2022");
    expect(formatNumber(326000000, "en", 0)).toBe("326,000,000");
    expect(formatNumber(1.5, "sv", 1)).toBe("1,5");
  });
});

test.describe("version tokens", () => {
  test("every own script and style reference carries the current token", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(10);
    for (const r of refs) expect(r.token, `${r.file} -> ${r.target}`).toBe(token);
    const targets = new Set(refs.map((r) => r.target.replace(/^\.\//, "")));
    for (const name of assetFiles()) expect(targets.has(name), `${name} is loaded with a token`).toBe(true);
  });

  test("a stale token is detected", () => {
    const html = read("index.html");
    expect(html).toContain(`app.js?v=${computeToken()}`);
    const stale = html.replace(/app\.js\?v=[0-9a-f]+/, "app.js?v=0000000000");
    expect(stale).not.toContain(`app.js?v=${computeToken()}`);
  });
});

test.describe("page source", () => {
  test("CSP kept, no inline script or style, no innerHTML or eval in scripts", () => {
    const html = read("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:;`);
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)/);
    expect(html).not.toMatch(/\sstyle=/);
    for (const name of assetFiles().filter((n) => n.endsWith(".js"))) {
      const js = read(name);
      expect(js, name).not.toMatch(/\.innerHTML|outerHTML|insertAdjacentHTML|\beval\(|new Function/);
    }
  });
});
