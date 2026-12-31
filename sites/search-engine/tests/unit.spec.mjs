// The crawler, the words, the value of links and the ranking.
import { expect, test } from "@playwright/test";
import { BY, correct, distance, GOALS, makeCrawler, makeIndex, pageRank, search, snippet, split, stem, WAYS, words } from "../engine.js";
import { PAGES, SEEDS, TRUSTED } from "../web.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const crawl = (options) => {
  const c = makeCrawler(options);
  while (c.step());
  return c;
};
const done = crawl();
const find = (query, way, lang = "en", c = done) => {
  const index = makeIndex(c.order, lang);
  return search(query, index, pageRank(c.order, c.links, { trust: WAYS[way].trust }), { mix: WAYS[way], fair: WAYS[way].fair, clean: WAYS[way].clean }).list.map((r) => r.id);
};

test("every link leads to a page, and every page has both languages", () => {
  for (const p of PAGES) {
    for (const to of p.links) expect(BY[to], `${p.id} ${to}`).toBeTruthy();
    expect(p.links).not.toContain(p.id);
    expect(p.host).toMatch(/^[a-z0-9]+\.example(\/[a-z]+)?$/);
    for (const lang of ["sv", "en"]) expect(p[lang]).toHaveLength(2);
    expect(SV.nick[p.id] && EN.nick[p.id]).toBeTruthy();
  }
  expect([...SEEDS, ...TRUSTED].every((id) => BY[id])).toBe(true);
});
test("the crawler finds everything that is linked, once, and skips what it should", () => {
  expect(new Set(done.log.map((e) => e.id)).size).toBe(done.log.length);
  expect(done.state).toMatchObject({ diary: "closed", gone: "gone", copy: "copy", moon: "kept", spam: "kept" });
  expect(done.state.hidden).toBe(undefined);
  expect(done.order).not.toContain("copy");
  expect(done.log).toHaveLength(PAGES.length - 1);
  expect(crawl({ extra: { portal: ["hidden"] } }).state.hidden).toBe("kept");
});
test("the endings are cut so that forms of a word meet", () => {
  for (const [lang, ...forms] of [["sv", "måne", "månen", "månar", "månens"], ["sv", "ost", "osten", "ostar"], ["sv", "katt", "katten", "katter", "katterna"], ["sv", "dator", "datorn", "datorer"], ["sv", "krater", "kratern"], ["en", "moon", "moons"], ["en", "code", "coding"], ["en", "crater", "craters"], ["en", "cheese"]]) expect(new Set(forms.map((f) => stem(f, lang))).size, forms.join()).toBe(1);
  expect(stem("mus", "sv")).toBe("mus");
  expect(words("The moon and the cat", "en").filter(([, w]) => w).map(([raw]) => raw)).toEqual(["moon", "cat"]);
  expect(split("  Ost, OST! <b>")).toEqual(["ost", "ost", "b"]);
});
test("the index knows which pages a word is on and how often", () => {
  const index = makeIndex(done.order, "sv");
  expect(index.list.get("ost").get("spam").n).toBe(9);
  expect([...index.list.get("fotboll").keys()].sort()).toEqual(["football", "portal"]);
  expect([...index.stuffed]).toEqual(["spam"]);
  expect([...makeIndex(done.order, "en").stuffed]).toEqual(["spam"]);
  expect(makeIndex([], "sv")).toMatchObject({ mean: 0 });
});
test("the value of the links adds up to one, and trust starves the link farm", () => {
  const [open, careful] = [false, true].map((trust) => pageRank(done.order, done.links, { trust }));
  for (const rank of [open, careful]) expect(Object.values(rank).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  expect(open.spam).toBeGreaterThan(open.library);
  expect(careful.spam).toBeLessThan(careful.library / 5);
  expect(pageRank([], () => [])).toEqual({});
  const two = pageRank(["a", "b"], (id) => (id === "a" ? ["b"] : ["a"]));
  expect(two.a).toBeCloseTo(0.5, 9);
});
test("counting words lets the junk win, being careful does not", () => {
  for (const [lang, list] of [["sv", ["ost", "mus", "månen", "dator"]], ["en", ["cheese", "mouse", "moon", "computer"]]]) for (const q of list) {
    expect(find(q, "words", lang)[0], q).toBe("spam");
    expect(find(q, "careful", lang).indexOf("spam"), q).toBeGreaterThan(2);
  }
  expect(find("moon", "careful")[0]).toBe("moon");
  expect(find("mus", "careful", "sv")[0]).toBe("mouse");
});
test("the forgotten page wins as soon as somebody links to it", () => {
  expect(find("craters", "careful")).not.toContain("hidden");
  const c = crawl({ extra: { portal: ["hidden"] } });
  expect(find("craters", "careful", "en", c)[0]).toBe("hidden");
  expect(find("kratrar", "careful", "sv", c)[0]).toBe("hidden");
});
test("a misspelt word is corrected only when something is near", () => {
  expect(distance("kitten", "sitting")).toBe(3);
  expect(distance("", "abc")).toBe(3);
  const index = makeIndex(done.order, "en");
  expect(correct("footbal", index)).toBe("football");
  expect(correct("cheese", index)).toBe("cheese");
  expect(correct("xylophone", index)).toBe("xylophone");
});
test("strange searches give no results instead of an error", () => {
  for (const q of ["", "the", "constructor", "__proto__", "<script>", "🧀", "a".repeat(500)]) expect(Array.isArray(find(q, "careful"))).toBe(true);
  expect(find("the", "careful")).toEqual([]);
});
test("the found words are marked, and nothing of the text is lost", () => {
  for (const id of done.order) expect(snippet(id, [stem("moon", "en")], "en").map(([t]) => t).join("")).toBe(BY[id].en[1]);
  expect(snippet("moon", ["moon"], "en").filter(([, on]) => on)).toHaveLength(2);
});
test("suggestions, ways and goals work in both languages", () => {
  for (const [lang, t] of [["sv", SV], ["en", EN]]) {
    for (const q of t.tips) expect(find(q, "links", lang).length, q).toBeGreaterThan(0);
    expect(Object.keys(t.ways)).toEqual(Object.keys(WAYS));
    expect(Object.keys(t.goals)).toEqual(GOALS.map((g) => g.id));
  }
});
