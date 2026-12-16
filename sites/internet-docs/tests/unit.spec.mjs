// Unit tests for the pure modules of internet-docs. They run in Node without a browser.
import { expect, test } from "@playwright/test";
import { ALL, CATEGORIES, isCategory, normaliseCat, parseCat, urlWithCat } from "../categories.js";
import { SECTIONS_EN } from "../content-en.js";
import { SECTIONS_SV } from "../content-sv.js";
import { LANG_KEY, THEME_KEY, effectiveTheme, pickLang, pickTheme, readStored, writeStored } from "../prefs.js";
import { SEGMENT_KINDS, WORDS_PER_MINUTE, blockText, countWords, diagramText, readingMinutes, sectionText, toPlain } from "../richtext.js";
import { buildIndex, findRanges, fold, makeSnippet, mergeRanges, queryTerms, search, splitByRanges } from "../search.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

/** The structure of rich text: segment kinds in order, ignoring the words. */
function richShape(rich) {
  if (typeof rich === "string") return ["text"];
  return rich.map((seg) => (typeof seg === "string" ? "text" : Object.keys(seg).filter((k) => k !== "href").join("+")));
}

function cellShape(cell) {
  return cell && typeof cell === "object" && !Array.isArray(cell) && "text" in cell ? `tone:${cell.tone}` : "plain";
}

function blockShape(block) {
  const shape = { type: block.type };
  switch (block.type) {
    case "cards":
      shape.items = block.items.map((c) => c.icon);
      break;
    case "table":
      shape.columns = block.head.length;
      shape.rows = block.rows.map((row) => row.map(cellShape));
      break;
    case "diagram":
      shape.lines = block.lines.length;
      shape.highlights = block.lines.map((line) => richShape(line).filter((k) => k !== "text").join(","));
      break;
    case "box":
      shape.tone = block.tone;
      shape.title = "title" in block;
      break;
    case "steps":
    case "list":
      shape.items = block.items.length;
      shape.links = block.items.map((item) => (Array.isArray(item) ? item.filter((s) => s?.link).map((s) => s.href) : []));
      break;
    case "settings":
      shape.items = block.items.map((s) => s.tone);
      break;
    default:
      break;
  }
  return shape;
}

test.describe("content", () => {
  test("Swedish and English have exactly the same structure", () => {
    expect(SECTIONS_SV.length).toBe(SECTIONS_EN.length);
    expect(SECTIONS_EN.map((s) => s.id)).toEqual(SECTIONS_SV.map((s) => s.id));
    SECTIONS_SV.forEach((sv, i) => {
      const en = SECTIONS_EN[i];
      expect(en.cat, sv.id).toBe(sv.cat);
      expect(en.icon, sv.id).toBe(sv.icon);
      expect(en.blocks.map(blockShape), sv.id).toEqual(sv.blocks.map(blockShape));
      expect(en.title.trim().length, sv.id).toBeGreaterThan(0);
    });
  });

  test("all 70 original sections and the new sources section are present, in order", () => {
    expect(SECTIONS_SV.length).toBe(71);
    expect(SECTIONS_SV[0].id).toBe("internet");
    expect(SECTIONS_SV.at(-2).id).toBe("itsec-summary");
    expect(SECTIONS_SV.at(-1)).toMatchObject({ id: "kallor", cat: "referens", title: "Källor och rättelser" });
    expect(SECTIONS_EN.at(-1).title).toBe("Sources and corrections");
    for (const id of ["internet", "ip-adress", "nat", "isp-tier1", "isp-dns-root", "steam-installningar", "ordlista", "cyber-table", "itsec-example"]) {
      expect(SECTIONS_SV.some((s) => s.id === id), id).toBe(true);
    }
  });

  test("section ids are unique and safe; every category is valid and used", () => {
    const ids = SECTIONS_SV.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    for (const section of [...SECTIONS_SV, ...SECTIONS_EN]) expect(isCategory(section.cat), section.id).toBe(true);
    for (const cat of CATEGORIES) expect(SECTIONS_SV.some((s) => s.cat === cat.key), cat.key).toBe(true);
  });

  test("only known segment kinds are used, and links are https or the one relative link", () => {
    const hrefs = [];
    const check = (rich, where) => {
      if (typeof rich === "string") return;
      expect(Array.isArray(rich), where).toBe(true);
      for (const seg of rich) {
        if (typeof seg === "string") continue;
        const keys = Object.keys(seg).filter((k) => k !== "href");
        expect(keys.length, where).toBe(1);
        expect(SEGMENT_KINDS, where).toContain(keys[0]);
        if (keys[0] === "link") hrefs.push(seg.href);
        else expect("href" in seg, where).toBe(false);
      }
    };
    for (const section of [...SECTIONS_SV, ...SECTIONS_EN]) {
      for (const block of section.blocks) {
        if (block.text !== undefined) check(block.text, section.id);
        if (block.type === "diagram") block.lines.forEach((l) => check(l, section.id));
        if (block.type === "steps" || block.type === "list") block.items.forEach((i) => check(i, section.id));
        if (block.type === "cards") block.items.forEach((c) => check(c.text, section.id));
        if (block.type === "table") block.rows.flat().forEach((c) => check(c && typeof c === "object" && "text" in c ? c.text : c, section.id));
      }
    }
    expect(hrefs.length).toBeGreaterThan(20);
    for (const href of hrefs) expect(href.startsWith("https://") || href === "../internet-size/", href).toBe(true);
    expect(hrefs).toContain("../internet-size/");
  });

  test("the corrections are in place in both languages", () => {
    const outsideSources = (sections) => sections.filter((s) => s.id !== "kallor").map((s) => `${s.title} ${sectionText(s)}`).join(" ");
    const sv = outsideSources(SECTIONS_SV);
    const en = outsideSources(SECTIONS_EN);
    for (const text of [sv, en]) {
      for (const address of ["93.184.216.34", "142.250.74.46", "104.21.88.5"]) expect(text).not.toContain(address);
      expect(text).toContain("198.51.100.34");
      expect(text).toContain("192.0.2.123");
      for (const resolver of ["1.1.1.1", "1.0.0.1", "8.8.8.8", "8.8.4.4", "9.9.9.9", "100.64.x.x"]) expect(text).toContain(resolver);
      expect(text).not.toMatch(/hundratals instanser|hundreds of instances/);
    }
    expect(sv).not.toContain("undeciljoner");
    // Numbers keep their non-breaking spaces in the data (search text collapses them).
    const rawSv = JSON.stringify(SECTIONS_SV.find((s) => s.id === "ip-adress"));
    const rawEn = JSON.stringify(SECTIONS_EN.find((s) => s.id === "ip-adress"));
    expect(rawSv).toContain("≈\u00a03,4\u00a0×\u00a010³⁸ (340 sextiljoner)");
    expect(rawSv).toContain("~4,3 miljarder (2³² = 4\u00a0294\u00a0967\u00a0296)");
    expect(rawEn).toContain("≈\u00a03.4\u00a0×\u00a010³⁸ (340 undecillion)");
    expect(rawEn).toContain("~4.3 billion (2³² = 4,294,967,296)");
    expect(sv).toContain("150–200 gånger per år");
    expect(en).toContain("150–200 times a year");
  });

  test("table colour tones are data, not inline styles", () => {
    const tones = SECTIONS_SV.flatMap((s) => s.blocks.filter((b) => b.type === "table").flatMap((b) => b.rows.flat()))
      .filter((c) => c && typeof c === "object" && "tone" in c)
      .map((c) => c.tone);
    expect(tones.length).toBe(10);
    for (const tone of tones) expect(["good", "warn", "bad", "muted"]).toContain(tone);
    expect(JSON.stringify(SECTIONS_SV)).not.toMatch(/style=|var\(--/);
  });

  test("diagrams keep their exact lines for copying", () => {
    const nat = SECTIONS_SV.find((s) => s.id === "nat").blocks.find((b) => b.type === "diagram");
    const text = diagramText(nat);
    expect(text.split("\n")).toHaveLength(nat.lines.length);
    expect(text).toContain("  │ 192.168.1.10 : 5500  │ 203.0.113.47 : 50001    │ 198.51.100.34 : 443      │");
    const widths = text.split("\n").filter((l) => l.includes("│ 19")).map((l) => [...l].length);
    expect(new Set(widths).size).toBe(1);
  });
});

test.describe("ui text", () => {
  test("Swedish and English UI text have the same keys and types", () => {
    const shape = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, Array.isArray(v) ? `array:${v.length}` : v && typeof v === "object" ? shape(v) : typeof v]));
    expect(shape(EN)).toEqual(shape(SV));
    expect(EN.quickNav.map(([id]) => id)).toEqual(SV.quickNav.map(([id]) => id));
    for (const [id] of SV.quickNav) expect(SECTIONS_SV.some((s) => s.id === id), id).toBe(true);
    expect(Object.keys(SV.cats).sort()).toEqual(CATEGORIES.map((c) => c.key).sort());
    expect(SV.resultCount(1)).toBe("1 träff");
    expect(EN.resultCount(3)).toBe("3 results");
    expect(EN.readTimeNote(WORDS_PER_MINUTE)).toContain("200 words per minute");
  });
});

test.describe("category from ?cat=", () => {
  test("accepts allowlisted keys and the original Swedish aliases", () => {
    expect(parseCat("?cat=steam")).toBe("steam");
    expect(parseCat("?cat=it-sakerhet")).toBe("it-sakerhet");
    expect(parseCat("?cat=cybers%C3%A4kerhet")).toBe("cybersakerhet");
    expect(parseCat("?cat=it-s%C3%A4kerhet")).toBe("it-sakerhet");
    expect(parseCat("?cat=it-sa%CC%88kerhet")).toBe("it-sakerhet"); // decomposed ä
    expect(parseCat("?cat=STEAM")).toBe("steam");
    expect(parseCat("?cat=%20p2p%20")).toBe("p2p");
    expect(parseCat("?cat=alla")).toBe(ALL);
    expect(parseCat("?cat=steam&cat=p2p")).toBe("steam");
  });

  test("anything else falls back to all sections", () => {
    for (const search of ["", "?", "?cat=", "?cat=bogus", "?cat=__proto__", "?cat=constructor", "?cat=toString", "?cat=../../", "?cat=%3Cscript%3E", `?cat=${"a".repeat(500)}`, "?category=steam"]) {
      expect(parseCat(search), search).toBe(ALL);
    }
    expect(parseCat(undefined)).toBe(ALL);
    expect(parseCat(null)).toBe(ALL);
    expect(normaliseCat(42)).toBe(ALL);
    expect(normaliseCat({ toString: () => "steam" })).toBe(ALL);
  });

  test("the URL gets the ASCII key, or no parameter for all sections", () => {
    expect(urlWithCat("http://x/sites/internet-docs/?cat=cybers%C3%A4kerhet#dns", "cybersakerhet")).toBe("http://x/sites/internet-docs/?cat=cybersakerhet#dns");
    expect(urlWithCat("http://x/sites/internet-docs/?cat=steam", ALL)).toBe("http://x/sites/internet-docs/");
    expect(urlWithCat("http://x/?a=1", "p2p")).toBe("http://x/?a=1&cat=p2p");
    expect(urlWithCat("http://x/?cat=p2p", "nope")).toBe("http://x/");
  });
});

test.describe("preferences", () => {
  test("language: a valid stored choice, then the browser languages, then English", () => {
    expect(pickLang("sv", ["en-US"])).toBe("sv");
    expect(pickLang("en", ["sv-SE"])).toBe("en");
    expect(pickLang(null, ["sv-SE", "en"])).toBe("sv");
    expect(pickLang(null, ["sv_FI"])).toBe("sv");
    expect(pickLang(null, ["de-DE", "sv"])).toBe("sv");
    expect(pickLang(null, ["en-GB", "sv"])).toBe("en");
    expect(pickLang(null, ["de", "fr"])).toBe("en");
    expect(pickLang(null, [])).toBe("en");
    expect(pickLang(null, undefined)).toBe("en");
    expect(pickLang(null, "sv")).toBe("en");
  });

  test("language: corrupt stored values are ignored", () => {
    for (const bad of ["", "SV", "swedish", "{\"lang\":\"sv\"}", "null", "sv ", "<b>sv</b>"]) {
      expect(pickLang(bad, ["sv-SE"]), bad).toBe("sv");
      expect(pickLang(bad, ["en-US"]), bad).toBe("en");
    }
  });

  test("theme: only light or dark is stored; otherwise the system decides", () => {
    expect(pickTheme("light")).toBe("light");
    expect(pickTheme("dark")).toBe("dark");
    for (const bad of [null, undefined, "", "Dark", "neon", "{}", "auto"]) expect(pickTheme(bad)).toBeNull();
    expect(effectiveTheme(null, true)).toBe("dark");
    expect(effectiveTheme(null, false)).toBe("light");
    expect(effectiveTheme("light", true)).toBe("light");
    expect(effectiveTheme("neon", true)).toBe("dark");
  });

  test("storage that throws or is missing never breaks reading or writing", () => {
    const throwing = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("QuotaExceededError"); } };
    expect(readStored(throwing, LANG_KEY)).toBeNull();
    expect(writeStored(throwing, LANG_KEY, "sv")).toBe(false);
    expect(readStored(null, THEME_KEY)).toBeNull();
    expect(writeStored(undefined, THEME_KEY, "dark")).toBe(false);
    const odd = { getItem: () => 42 };
    expect(readStored(odd, THEME_KEY)).toBeNull();
    const map = new Map();
    const fine = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, v) };
    expect(writeStored(fine, THEME_KEY, "dark")).toBe(true);
    expect(readStored(fine, THEME_KEY)).toBe("dark");
    expect(LANG_KEY).toBe("sites.internet-docs.lang");
    expect(THEME_KEY).toBe("sites.internet-docs.theme");
  });
});

test.describe("search", () => {
  const indexSv = buildIndex(SECTIONS_SV);
  const indexEn = buildIndex(SECTIONS_EN);

  test("fold lower-cases without changing positions", () => {
    expect(fold("ÅÄÖ BGP Tier")).toBe("åäö bgp tier");
    const tricky = "İstanbul ẞ Ǆ";
    expect(fold(tricky).length).toBe(tricky.length);
  });

  test("query words are trimmed, folded, unique and limited", () => {
    expect(queryTerms("  BGP   bgp  Route ")).toEqual(["bgp", "route"]);
    expect(queryTerms("")).toEqual([]);
    expect(queryTerms("   ")).toEqual([]);
    expect(queryTerms(null)).toEqual([]);
    expect(queryTerms("a b c d e f g h i j")).toHaveLength(8);
    expect(queryTerms("x".repeat(300))[0]).toHaveLength(100);
  });

  test("ranges are case-insensitive, merged and split for marking", () => {
    expect(findRanges("BGP och bgp", ["bgp"])).toEqual([[0, 3], [8, 11]]);
    expect(findRanges("Nätverkssäkerhet", ["säker", "nätverk"])).toEqual([[0, 7], [8, 13]]);
    expect(findRanges("routing", ["rout", "outing"])).toEqual([[0, 7]]);
    expect(mergeRanges([[5, 8], [0, 2], [1, 3], [8, 9]])).toEqual([[0, 3], [5, 9]]);
    expect(splitByRanges("abcdef", [[1, 3]])).toEqual([{ text: "a", mark: false }, { text: "bc", mark: true }, { text: "def", mark: false }]);
    expect(splitByRanges("abc", [])).toEqual([{ text: "abc", mark: false }]);
  });

  test("finds sections by title and by full text, title matches first", () => {
    const bgp = search(indexEn, "bgp");
    expect(bgp[0].id).toBe("itsec-bgp");
    expect(bgp.map((r) => r.id)).toEqual(expect.arrayContaining(["isp-backbone", "ordlista", "itsec-ip-routing"]));
    const [first] = bgp;
    expect(first.title.slice(first.titleRanges[0][0], first.titleRanges[0][1])).toBe("BGP");
    // A word that only occurs in body text (a diagram) is found too.
    expect(search(indexSv, "polyetylen-hölje").map((r) => r.id)).toEqual(["isp-backbone"]);
    expect(search(indexSv, "SYN-ACK").map((r) => r.id)).toContain("itsec-example");
    // Every word must match.
    const both = search(indexEn, "Steam RELAY");
    expect(both.length).toBeGreaterThan(2);
    for (const hit of both) {
      const entry = indexEn.find((e) => e.id === hit.id);
      expect(`${entry.foldedTitle} ${entry.foldedBody}`, hit.id).toContain("steam");
      expect(`${entry.foldedTitle} ${entry.foldedBody}`, hit.id).toContain("relay");
    }
    expect(search(indexEn, "steam zzzzqqq")).toEqual([]);
  });

  test("Swedish letters match regardless of case", () => {
    const upper = search(indexSv, "SÄKERHET").map((r) => r.id);
    const lower = search(indexSv, "säkerhet").map((r) => r.id);
    expect(upper).toEqual(lower);
    expect(upper.length).toBeGreaterThan(10);
  });

  test("snippets show the match with ranges that point at it", () => {
    const [hit] = search(indexEn, "anycast");
    expect(hit.id).toBe("isp-centralisering");
    const { text, ranges } = hit.snippet;
    expect(ranges.length).toBeGreaterThan(0);
    for (const [a, b] of ranges) expect(text.slice(a, b).toLowerCase()).toBe("anycast");
    expect(text.length).toBeLessThan(200);
    const start = makeSnippet("alpha beta gamma delta", ["zzz"]);
    expect(start).toEqual({ text: "alpha beta gamma delta", ranges: [] });
  });

  test("HTML-like or hostile queries are just text", () => {
    expect(search(indexEn, "<img src=x onerror=alert(1)>")).toEqual([]);
    expect(search(indexEn, "\"><script>")).toEqual([]);
    expect(() => search(indexEn, "(.*)+[")).not.toThrow();
    expect(search(indexEn, "(.*)+[")).toEqual([]);
    expect(search(indexEn, "")).toEqual([]);
  });

  test("search text leaves out box-drawing art", () => {
    const entry = indexSv.find((e) => e.id === "nat");
    expect(entry.body).not.toMatch(/[┌┐└┘├┤─│]/);
    expect(entry.body).toContain("NAT-tabell");
  });
});

test.describe("reading time", () => {
  test("counts words, not box-drawing characters", () => {
    expect(countWords("Hej värld – 3,4 × 10³⁸")).toBe(4);
    expect(countWords("──── │ ┌──┐")).toBe(0);
    expect(countWords("")).toBe(0);
    expect(countWords(undefined)).toBe(0);
  });

  test(`rounds to whole minutes at ${WORDS_PER_MINUTE} words per minute`, () => {
    expect(WORDS_PER_MINUTE).toBe(200);
    expect(readingMinutes(0)).toBe(0);
    expect(readingMinutes(1)).toBe(1);
    expect(readingMinutes(299)).toBe(1);
    expect(readingMinutes(301)).toBe(2);
    expect(readingMinutes(10_000)).toBe(50);
    expect(readingMinutes(Number.NaN)).toBe(0);
  });

  test("plain text of rich text and blocks", () => {
    expect(toPlain(["a ", { b: "b" }, { br: true }, { code: "c" }])).toBe("a b c");
    expect(toPlain(["a", { br: true }, "b"], "\n")).toBe("a\nb");
    expect(blockText({ type: "settings", items: [{ pill: "Aldrig", title: "T", text: "X" }] })).toBe("Aldrig: T. X");
    expect(blockText({ type: "unknown" })).toBe("");
  });
});
