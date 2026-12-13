// Unit tests for the pure modules (run in Node by Playwright Test, no browser needed).
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { STAGE_HINTS, buildPrompt } from "../builder.js";
import {
  DOC_LIMITS,
  applyUndo,
  blockText,
  clearBlocks,
  countWords,
  createHeadingBlock,
  createSnippetBlock,
  createTextBlock,
  duplicateBlock,
  insertBlock,
  moveBlock,
  moveBy,
  newId,
  outline,
  pushUndo,
  removeBlock,
  stats,
  toMarkdown,
  toPlainText,
  updateBlock,
} from "../document.js";
import { GROUPS, MASTER_IDEA_MARKER, MASTER_PROMPT_LINES, NOTES, PIPELINE, STARTERS } from "../library-data.js";
import {
  MASTER_TEMPLATE,
  article,
  buildCatalogue,
  comboTemplate,
  customItem,
  fold,
  fuzzyMatch,
  lineToTemplate,
  placeholderFor,
  randomIndex,
  rankItems,
  searchItems,
  templateToLine,
} from "../library.js";
import {
  EXPORT_FORMAT,
  KEYS,
  STORE_LIMITS,
  exportSnippets,
  mergeImport,
  normalizeBlock,
  parseDocument,
  parseLibrary,
  parseSnippetImport,
  parseTheme,
  pushRecent,
  serializeDocument,
  serializeLibrary,
  toggleInList,
} from "../storage.js";
import { LIMITS, cleanValue, fillSegments, fillTemplate, parseTemplate, templateSummary, validateCustomDraft, valueOf } from "../template.js";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(path.join(SITE, "data", "snippet-library.md"), "utf8");
const catalogue = buildCatalogue();

// --- the user's library, word for word ----------------------------------------------------

// Parse every line of data/snippet-library.md. Any line that is not recognised fails the
// test, so a snippet added to the file without updating library-data.js is caught too.
function parseSource(text) {
  const groups = [];
  const swedish = [];
  const english = [];
  const master = [];
  const pipeline = [];
  const instructions = [
    /^The user's note \(Swedish, keep as the section intro/,
    /^Template text \(keep exactly; \[Describe your idea\] is the placeholder\):$/,
    /^These are complete sentences without a trailing blank; keep them as-is \(no placeholder needed\)\.$/,
    /^---$/,
  ];
  let batch = 0;
  let group = null;
  let inTemplate = false;
  const unclassified = [];
  const quoted = (line) => line.match(/"([^"]+)"/)?.[1];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    if (line.startsWith("# ")) {
      batch += 1;
      continue;
    }
    const heading = line.match(/^## (?:(\d+)\. )?(.+)$/);
    if (heading) {
      group = { batch, number: heading[1] ? Number(heading[1]) : undefined, name: heading[2], items: [], rows: [] };
      groups.push(group);
      inTemplate = false;
      continue;
    }
    if (line.startsWith("* ")) group.items.push(line.slice(2));
    else if (/^\|-/.test(line) || /^\| (Starter|Fields) \|/.test(line)) continue;
    else if (line.startsWith("| ")) group.rows.push(line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
    else if (line.startsWith("(English:")) english.push(quoted(line));
    else if (/^(Intro|Principle) \(Swedish, from the user\): "/.test(line) || line.startsWith('"')) swedish.push(quoted(line));
    else if (line.startsWith("Pipeline: ")) pipeline.push(line.slice("Pipeline: ".length));
    else if (instructions.some((re) => re.test(line))) inTemplate = line.startsWith("Template text");
    else if (inTemplate) master.push(line);
    else unclassified.push(line);
  }
  return { groups, swedish, english, master, pipeline, unclassified };
}

test.describe("library data matches data/snippet-library.md verbatim", () => {
  const source = parseSource(SOURCE);

  test("every line of the file is recognised", () => {
    expect(source.unclassified).toEqual([]);
    expect(source.groups).toHaveLength(GROUPS.length);
  });

  test("every category heading is present, in order, with the user's numbering", () => {
    expect(GROUPS.map((g) => ({ batch: g.batch, number: g.number, name: g.name }))).toEqual(source.groups.map(({ batch, number, name }) => ({ batch, number, name })));
  });

  test("every bullet line is present word for word, in order", () => {
    let count = 0;
    for (const [i, g] of source.groups.entries()) {
      if (!g.items.length) continue;
      expect(GROUPS[i].items, g.name).toEqual(g.items);
      count += g.items.length;
    }
    expect(count).toBe(360);
  });

  test("every table row (Universal Creation Prompts, field combinations) is present", () => {
    const universal = GROUPS.find((g) => g.kind === "universal");
    const combos = GROUPS.find((g) => g.kind === "combos");
    const srcUniversal = source.groups.find((g) => g.name === universal.name);
    const srcCombos = source.groups.find((g) => g.name === combos.name);
    expect(universal.rows.map(([starter, label]) => [starter, label])).toEqual(srcUniversal.rows);
    expect(combos.rows).toEqual(srcCombos.rows);
    expect(universal.rows).toHaveLength(20);
    expect(combos.rows).toHaveLength(12);
  });

  test("the master prompt, Swedish notes, translations and pipeline are present", () => {
    expect([...MASTER_PROMPT_LINES]).toEqual(source.master);
    expect(source.master).toContain(MASTER_IDEA_MARKER);
    const sv = Object.values(NOTES).map((n) => n.sv);
    const en = Object.values(NOTES).map((n) => n.en);
    for (const text of source.swedish) expect(sv).toContain(text);
    expect(source.swedish).toHaveLength(4);
    const combos = GROUPS.find((g) => g.kind === "combos");
    for (const text of source.english) expect([...en, combos.nameEn]).toContain(text);
    expect(source.english).toHaveLength(5);
    expect(source.pipeline).toEqual([PIPELINE.join(" → ")]);
  });

  test("catalogue templates turn back into the exact source lines", () => {
    for (const [i, g] of source.groups.entries()) {
      const items = catalogue.groups.find((cg) => cg.name === GROUPS[i].name).items;
      if (GROUPS[i].kind === "list") {
        expect(items.map((it) => templateToLine(it.template))).toEqual(g.items);
        for (const it of items) expect(it.names).toHaveLength(1);
      } else if (GROUPS[i].kind === "sentences") {
        expect(items.map((it) => it.template)).toEqual(g.items);
        for (const it of items) expect(it.names).toEqual([]);
      } else if (GROUPS[i].kind === "universal") {
        expect(items.map((it) => [templateToLine(it.template), it.label])).toEqual(g.rows);
      } else if (GROUPS[i].kind === "combos") {
        expect(items.map((it) => [it.fields, it.system])).toEqual(g.rows);
        for (const it of items) expect(it.template).toBe(comboTemplate(it.fields, it.system));
      } else if (GROUPS[i].kind === "master") {
        expect(items[0].template.replace("{idea}", MASTER_IDEA_MARKER)).toBe(source.master.join("\n"));
        expect(items[0].long).toEqual(["idea"]);
      }
    }
  });

  test("combination prompts keep the user's field and system wording", () => {
    const item = catalogue.items.find((i) => i.fields === "AI + 3D Printing + Robotics");
    expect(item.template).toBe("Combine AI + 3D Printing + Robotics into an automated physical invention laboratory for {purpose}");
    expect(comboTemplate("AI + Mathematics + Physics", "Computational scientific discovery platform")).toBe(
      "Combine AI + Mathematics + Physics into a computational scientific discovery platform for {purpose}",
    );
    expect(article("intelligent")).toBe("an");
    expect(article("virtual")).toBe("a");
  });
});

test.describe("starter snippets", () => {
  const WORDING = [
    "Design a mobile app for",
    "Make a slide deck about",
    "Write a document:",
    "Wireframe the screens for",
    "Animate",
    "Make UI mockups for",
    "Make a résumé for",
    "Model a 3D object:",
    "Put together a research report on",
    "Design an HTML email for",
    "Explore color and type pairings for",
    "Draw a diagram of",
    "Make a flier for",
  ];
  const LINKS = {
    "Design a mobile app for": "../mobile-app-design/",
    "Make a slide deck about": "../space-slides/",
    Animate: "../dimensions/",
    "Make UI mockups for": "../dimensions-mockups/",
    "Make a résumé for": "../resume/",
    "Model a 3D object:": "../car-3d/",
    "Put together a research report on": "../cybersecurity-report/",
    "Design an HTML email for": "../html-email/",
    "Explore color and type pairings for": "../color-type-pairings/",
    "Draw a diagram of": "../crypto-diagram/",
    "Make a flier for": "../space-flier/",
  };

  test("keep the exact wording, one blank each, a category, description and example", () => {
    expect(STARTERS.map((s) => s.text)).toEqual(WORDING);
    const items = catalogue.groups[0].items;
    for (const item of items) {
      expect(item.template.startsWith(`${item.text} {`)).toBe(true);
      expect(item.names).toHaveLength(1);
      expect(["Design", "Writing", "Visual", "3D", "Research"]).toContain(item.kind);
      expect(item.description.length).toBeGreaterThan(10);
      expect(item.example.startsWith(item.text)).toBe(true);
    }
  });

  test("link to the eleven example sites and to nothing for the other two", () => {
    expect(Object.fromEntries(STARTERS.filter((s) => s.link).map((s) => [s.text, s.link]))).toEqual(LINKS);
    expect(STARTERS.filter((s) => !s.link).map((s) => s.text)).toEqual(["Write a document:", "Wireframe the screens for"]);
  });

  test("every example link resolves to a site folder in this repository", () => {
    for (const s of STARTERS.filter((x) => x.link)) {
      const target = path.resolve(SITE, s.link, "index.html");
      expect(existsSync(target), `${s.link} should exist`).toBe(true);
    }
  });
});

// --- template parsing ------------------------------------------------------------------------

test.describe("templates", () => {
  test("parses text and placeholders, with repeated names listed once", () => {
    expect(parseTemplate("Plan a trip to {city} for {people}, {city} first")).toEqual({
      ok: true,
      parts: [
        { type: "text", value: "Plan a trip to " },
        { type: "slot", name: "city" },
        { type: "text", value: " for " },
        { type: "slot", name: "people" },
        { type: "text", value: ", " },
        { type: "slot", name: "city" },
        { type: "text", value: " first" },
      ],
      names: ["city", "people"],
    });
    expect(parseTemplate("No blanks at all.").names).toEqual([]);
    expect(parseTemplate("{a-1}{B2}").names).toEqual(["a-1", "B2"]);
  });

  test("rejects unbalanced braces and bad names with a position", () => {
    expect(parseTemplate("Open {city").error).toMatch(/Unclosed “\{” at position 6/);
    expect(parseTemplate("Close city}").error).toMatch(/Unmatched “\}” at position 11/);
    expect(parseTemplate("Nested {a{b}}").error).toMatch(/Unclosed/);
    expect(parseTemplate("Empty {} here").error).toMatch(/Empty placeholder/);
    for (const bad of ["{two words}", "{-start}", "{under_score}", "{åäö}", `{${"x".repeat(33)}}`, "{<img>}"]) {
      expect(parseTemplate(bad).ok, bad).toBe(false);
    }
    expect(parseTemplate(Array.from({ length: 13 }, (_, i) => `{p${i}}`).join(" ")).error).toMatch(/Too many placeholders/);
    expect(parseTemplate(null).ok).toBe(false);
    expect(parseTemplate(42).ok).toBe(false);
  });

  test("fills values, marks blanks and never reads the prototype chain", () => {
    const { parts } = parseTemplate("Ask {constructor} about {toString} and {topic}");
    expect(fillTemplate(parts, {})).toBe("Ask [constructor] about [toString] and [topic]");
    expect(fillTemplate(parts, { topic: "  rivers \n and lakes " })).toBe("Ask [constructor] about [toString] and rivers and lakes");
    expect(valueOf(Object.create({ inherited: "x" }), "inherited")).toBe("");
    expect(valueOf({ n: 5 }, "n")).toBe("");
    expect(valueOf(null, "n")).toBe("");
    expect(fillSegments(parseTemplate("A {b}").parts, { b: "c" })).toEqual([
      { type: "text", text: "A " },
      { type: "value", text: "c", name: "b" },
    ]);
  });

  test("keeps line breaks in multi-line values only", () => {
    expect(cleanValue("a\r\nb  \n\n c ", true)).toBe("a\nb\n\n c");
    expect(cleanValue("a\r\nb", false)).toBe("a b");
    const { parts } = parseTemplate("Idea:\n{idea}\nEnd");
    expect(fillTemplate(parts, { idea: "line 1\nline 2" }, { long: ["idea"] })).toBe("Idea:\nline 1\nline 2\nEnd");
  });

  test("validates custom snippet drafts", () => {
    expect(validateCustomDraft({ template: "  Plan a trip to\n{city} ", description: " d ", kind: "Writing" })).toEqual({
      ok: true,
      value: { template: "Plan a trip to {city}", description: "d", example: "", kind: "Writing" },
      names: ["city"],
    });
    expect(validateCustomDraft({ template: "" }).error).toMatch(/required/);
    expect(validateCustomDraft({ template: "x".repeat(301) }).error).toMatch(/longer than 300/);
    expect(validateCustomDraft({ template: "Bad {name" }).field).toBe("template");
    expect(validateCustomDraft({ template: "{a} {b}" }).error).toMatch(/Add some words/);
    expect(validateCustomDraft({ template: "Hidden ‮txt.exe" }).error).toMatch(/invisible direction/);
    expect(validateCustomDraft({ template: "Bell \u0007" }).error).toMatch(/control/);
    expect(validateCustomDraft({ template: "Fine", description: "x".repeat(161) }).field).toBe("description");
    expect(validateCustomDraft({ template: "Fine", example: "x".repeat(301) }).field).toBe("example");
    expect(validateCustomDraft({ template: "Fine", kind: "Poetry" }).field).toBe("kind");
    expect(validateCustomDraft(null).ok).toBe(false);
    expect(validateCustomDraft({ template: "Fine" }).value.kind).toBe("Other");
  });

  test("summarises a draft for the live preview", () => {
    expect(templateSummary("")).toBe("");
    expect(templateSummary("Trip to {city} with {people}")).toBe("Blanks: {city}, {people}");
    expect(templateSummary("Broken {")).toMatch(/^Problem: Unclosed/);
    expect(templateSummary("Just text")).toMatch(/No blanks yet/);
  });
});

// --- catalogue, search, randomness ---------------------------------------------------------------

test.describe("catalogue", () => {
  test("has every snippet with unique, stable ids", () => {
    expect(catalogue.items).toHaveLength(13 + 360 + 20 + 12 + 1);
    expect(catalogue.groups).toHaveLength(31);
    expect(new Set(catalogue.items.map((i) => i.id)).size).toBe(catalogue.items.length);
    expect(buildCatalogue().items.map((i) => i.id)).toEqual(catalogue.items.map((i) => i.id));
    for (const item of catalogue.items) expect(item.id).toMatch(/^[a-z][a-z0-9-]{2,40}$/);
  });

  test("names the blank after the word before the ellipsis", () => {
    expect(placeholderFor("Build a SaaS platform for")).toBe("purpose");
    expect(placeholderFor("Create a browser extension that")).toBe("what-it-does");
    expect(placeholderFor("Design a robotic mechanism capable of")).toBe("capability");
    expect(placeholderFor("Create a parametric CAD model of")).toBe("subject");
    expect(placeholderFor("Visualize the theoretical structure of higher-dimensional space")).toBe("details");
    expect(lineToTemplate("Animate a complex mechanical process showing...")).toEqual({
      stem: "Animate a complex mechanical process showing",
      name: "process",
      template: "Animate a complex mechanical process showing {process}",
    });
    expect(lineToTemplate("Create a system that discovers new algorithms.").name).toBeNull();
    expect(MASTER_TEMPLATE.split("\n")).toHaveLength(7);
  });

  test("search ignores case and accents and needs every term", () => {
    const resume = searchItems(catalogue.items, "RESUME");
    expect(resume.map((i) => i.title)).toEqual(["Make a résumé for"]);
    expect(searchItems(catalogue.items, "omraden").length).toBe(12);
    expect(searchItems(catalogue.items, "foreställa").map((i) => i.label)).toEqual(["Föreställa"]);
    expect(searchItems(catalogue.items, "quantum simulator").map((i) => i.title)).toEqual(["Design a quantum computing simulator for..."]);
    expect(searchItems(catalogue.items, "  ")).toHaveLength(catalogue.items.length);
    expect(searchItems(catalogue.items, "zzzz-nothing")).toEqual([]);
    expect(fold("Kombinera Områden")).toBe("kombinera omraden");
  });

  test("fuzzy matching ranks substrings first and maps highlight ranges back", () => {
    expect(fuzzyMatch("mob app", "Design a mobile app for")).toEqual({ score: expect.any(Number), ranges: [[9, 12], [16, 19]] });
    expect(fuzzyMatch("dgn", "Design")).not.toBeNull();
    expect(fuzzyMatch("xyz", "Design")).toBeNull();
    // Accented characters keep their original positions.
    expect(fuzzyMatch("resume", "Make a résumé for").ranges).toEqual([[7, 13]]);
    const ranked = rankItems(catalogue.items, "quantum", 5);
    expect(ranked.results[0].item.title).toBe("Design a quantum computing simulator for...");
    expect(rankItems(catalogue.items, "", 10).results).toHaveLength(10);
    expect(rankItems(catalogue.items, "a", 50).results).toHaveLength(50);
    expect(rankItems(catalogue.items, "a", 50).total).toBeGreaterThan(300);
  });

  test("random picks are uniform, use the given generator and reject biased values", () => {
    const fixed = (value) => (arr) => {
      arr[0] = value;
      return arr;
    };
    expect(randomIndex(10, fixed(7))).toBe(7);
    expect(randomIndex(10, fixed(4_000_000_003))).toBe(3);
    // 2^32 is not a multiple of 3: values at or above 4294967295 - 0 are rejected and redrawn.
    const values = [0xffffffff, 5];
    expect(randomIndex(3, (arr) => ((arr[0] = values.shift()), arr))).toBe(2);
    expect(() => randomIndex(0)).toThrow(RangeError);
    expect(() => randomIndex(1.5)).toThrow(RangeError);
    const counts = [0, 0, 0];
    for (let i = 0; i < 3000; i += 1) counts[randomIndex(3)] += 1;
    for (const c of counts) expect(c).toBeGreaterThan(800);
  });

  test("custom snippets become catalogue items", () => {
    const item = customItem({ id: "c-abcdef", template: "Plan {x}", description: "", example: "", kind: "Other" });
    expect(item).toMatchObject({ builtin: false, groupId: "custom", names: ["x"], title: "Plan {x}" });
  });
});

// --- document model --------------------------------------------------------------------------------

test.describe("document model", () => {
  const ids = () => {
    let n = 0;
    return () => `b-test-${(n += 1)}`;
  };
  const item = catalogue.groups[0].items[0]; // Design a mobile app for {subject}

  function sample() {
    const next = ids();
    return [
      createHeadingBlock("Plan", 1, { id: next() }),
      createSnippetBlock(item, { id: next() }),
      createTextBlock("Free text", { id: next() }),
    ];
  }

  test("creates blocks and new ids", () => {
    expect(createSnippetBlock(item, { id: "b-x1" })).toEqual({ id: "b-x1", type: "snippet", snippetId: "s-mobile-app", template: "Design a mobile app for {subject}", long: [], values: { subject: "" } });
    expect(createHeadingBlock("  a \n b ", 7, { id: "b-x2" })).toEqual({ id: "b-x2", type: "heading", level: 2, text: " a b " });
    expect(newId("b")).toMatch(/^b-[0-9a-f-]{32,36}$/);
    expect(newId("c", { getRandomValues: (a) => a.fill(1) })).toBe(`c-${"01".repeat(16)}`);
  });

  test("insert, remove, duplicate, move and clear return undo entries", () => {
    const blocks = sample();
    const extra = createTextBlock("x", { id: "b-new" });
    expect(insertBlock(blocks, extra, 99).blocks.at(-1).id).toBe("b-new");
    expect(insertBlock(blocks, extra, -5).blocks[0].id).toBe("b-new");
    expect(insertBlock(Array.from({ length: DOC_LIMITS.blocks }, (_, i) => createTextBlock("", { id: `b-f${i}` })), extra)).toBeNull();

    const removed = removeBlock(blocks, "b-test-2");
    expect(removed.blocks.map((b) => b.id)).toEqual(["b-test-1", "b-test-3"]);
    expect(removed.entry).toEqual({ type: "remove", block: blocks[1], index: 1 });
    expect(removeBlock(blocks, "missing")).toBeNull();

    const dup = duplicateBlock(blocks, "b-test-2", { newId: "b-copy" });
    expect(dup.blocks.map((b) => b.id)).toEqual(["b-test-1", "b-test-2", "b-copy", "b-test-3"]);
    dup.blocks[2].values.subject = "changed";
    expect(blocks[1].values.subject).toBe(""); // deep copy

    expect(moveBy(blocks, "b-test-1", -1)).toBeNull(); // already first
    expect(moveBy(blocks, "b-test-3", 1)).toBeNull(); // already last
    const moved = moveBy(blocks, "b-test-1", 1);
    expect(moved.blocks.map((b) => b.id)).toEqual(["b-test-2", "b-test-1", "b-test-3"]);
    expect(moved.entry).toEqual({ type: "move", id: "b-test-1", from: 0, to: 1 });
    expect(moveBlock(blocks, "b-test-1", 10).blocks.map((b) => b.id)).toEqual(["b-test-2", "b-test-3", "b-test-1"]);

    expect(clearBlocks([])).toBeNull();
    expect(clearBlocks(blocks)).toEqual({ blocks: [], entry: { type: "clear", blocks } });
  });

  test("undo reverses each operation even after unrelated edits", () => {
    const blocks = sample();
    const removed = removeBlock(blocks, "b-test-2");
    const edited = updateBlock(removed.blocks, "b-test-3", { text: "typed later" });
    const undone = applyUndo(edited, removed.entry);
    expect(undone.blocks.map((b) => b.id)).toEqual(["b-test-1", "b-test-2", "b-test-3"]);
    expect(undone.blocks[2].text).toBe("typed later");
    expect(undone.focusId).toBe("b-test-2");
    expect(applyUndo(undone.blocks, removed.entry).blocks).toHaveLength(3); // no double insert

    const dup = duplicateBlock(blocks, "b-test-1", { newId: "b-copy" });
    expect(applyUndo(dup.blocks, dup.entry).blocks.map((b) => b.id)).toEqual(blocks.map((b) => b.id));

    const moved = moveBy(blocks, "b-test-3", -2);
    expect(applyUndo(moved.blocks, moved.entry).blocks.map((b) => b.id)).toEqual(blocks.map((b) => b.id));
    expect(applyUndo([], moved.entry).blocks).toEqual([]); // moved block gone: no crash

    const cleared = clearBlocks(blocks);
    const after = insertBlock(cleared.blocks, createTextBlock("new", { id: "b-after" })).blocks;
    expect(applyUndo(after, cleared.entry).blocks.map((b) => b.id)).toEqual(["b-test-1", "b-test-2", "b-test-3", "b-after"]);
    expect(applyUndo(blocks, { type: "bogus" }).blocks).toBe(blocks);
    expect(applyUndo(blocks, undefined).blocks).toBe(blocks);

    let stack = [];
    for (let i = 0; i < 60; i += 1) stack = pushUndo(stack, { type: "insert", id: `b-${i}` });
    expect(stack).toHaveLength(DOC_LIMITS.undo);
    expect(stack[0].id).toBe("b-10");
  });

  test("updates only known fields within limits", () => {
    const blocks = sample();
    let next = updateBlock(blocks, "b-test-2", { name: "subject", value: "plant care" });
    expect(next[1].values).toEqual({ subject: "plant care" });
    expect(updateBlock(next, "b-test-2", { name: "unknown", value: "x" })[1]).toBe(next[1]);
    expect(updateBlock(next, "b-test-2", { name: "subject", value: "x".repeat(400) })[1].values.subject).toHaveLength(LIMITS.value);
    expect(updateBlock(next, "b-test-1", { level: 3 })[0].level).toBe(3);
    expect(updateBlock(next, "b-test-1", { level: 9 })[0].level).toBe(1);
    expect(updateBlock(next, "b-test-3", { text: "y".repeat(20_000) })[2].text).toHaveLength(DOC_LIMITS.text);
    next = updateBlock(next, "b-test-3", { text: 42 });
    expect(next[2].text).toBe("Free text");
  });

  test("serialises to Markdown and plain text", () => {
    let blocks = sample();
    blocks = updateBlock(blocks, "b-test-2", { name: "subject", value: "houseplant care" });
    blocks.push(createHeadingBlock("Details", 2, { id: "b-h2" }), createHeadingBlock("Small", 3, { id: "b-h3" }), createTextBlock("  ", { id: "b-empty" }));
    blocks.push(createTextBlock("Line 1\r\nLine 2", { id: "b-lines" }));
    blocks.push(createSnippetBlock(catalogue.groups[0].items[1], { id: "b-blank" }));
    expect(toMarkdown(blocks)).toBe(
      "# Plan\n\nDesign a mobile app for houseplant care\n\nFree text\n\n## Details\n\n### Small\n\nLine 1\nLine 2\n\nMake a slide deck about [topic]\n",
    );
    expect(toPlainText(blocks)).toBe(
      "Plan\n====\n\nDesign a mobile app for houseplant care\n\nFree text\n\nDetails\n-------\n\nSmall\n\nLine 1\nLine 2\n\nMake a slide deck about [topic]\n",
    );
    expect(toMarkdown([])).toBe("");
    expect(toPlainText([createTextBlock("")])).toBe("");
    expect(blockText({ type: "other" })).toBe("");
  });

  test("serialises the master prompt with a multi-line idea", () => {
    const master = catalogue.byId.get("m-universal-master");
    let blocks = [createSnippetBlock(master, { id: "b-master" })];
    blocks = updateBlock(blocks, "b-master", { name: "idea", value: "A bird feeder\nthat counts visits" });
    expect(toMarkdown(blocks)).toBe(`${MASTER_PROMPT_LINES.join("\n").replace(MASTER_IDEA_MARKER, "A bird feeder\nthat counts visits")}\n`);
    expect(updateBlock(blocks, "b-master", { name: "idea", value: "x".repeat(20_000) })[0].values.idea).toHaveLength(LIMITS.longValue);
  });

  test("outline and counts", () => {
    const blocks = [...sample(), createHeadingBlock("Next", 2, { id: "b-h" })];
    expect(outline(blocks)).toEqual([
      { id: "b-test-1", level: 1, text: "Plan", index: 0 },
      { id: "b-h", level: 2, text: "Next", index: 3 },
    ]);
    expect(stats(blocks)).toEqual({ blocks: 4, words: 10, characters: Array.from("Plan\n\nDesign a mobile app for [subject]\n\nFree text\n\nNext").length, blanks: 1 });
    expect(countWords("It’s a well-known fact, 42 times. Ångström!")).toBe(7);
    expect(countWords("")).toBe(0);
  });
});

// --- storage --------------------------------------------------------------------------------------

test.describe("storage", () => {
  const good = { id: "b-0001", type: "text", text: "hello" };

  test("uses namespaced keys", () => {
    expect(Object.values(KEYS)).toEqual(["sites.snippet-writer.document", "sites.snippet-writer.library", "sites.snippet-writer.theme"]);
  });

  test("parses stored documents defensively", () => {
    expect(parseDocument(null)).toEqual({ blocks: [], dropped: 0, error: null });
    expect(parseDocument("{nope").error).toBe("not valid JSON");
    expect(parseDocument("[]").error).toBe("no 'blocks' list");
    expect(parseDocument('{"version":2,"blocks":[]}').error).toMatch(/unsupported version 2/);
    expect(parseDocument('{"blocks":[]}').error).toMatch(/unsupported version/);
    const snippet = { id: "b-0002", type: "snippet", snippetId: "s-mobile-app", template: "Design {x}", long: [], values: { x: "y" } };
    const text = JSON.stringify({
      version: 1,
      blocks: [
        good,
        { ...good }, // duplicate id
        snippet,
        { ...snippet, id: "b-0003", values: { x: 5 } }, // non-string value
        { ...snippet, id: "b-0004", values: ["y"] }, // array values
        { ...snippet, id: "b-0005", template: "Bad {x" }, // unbalanced
        { ...snippet, id: "b-0006", long: ["nope"] }, // unknown long field
        { ...snippet, id: "b-0007", values: { x: "z".repeat(301) } }, // too long
        { id: "b-0008", type: "heading", level: 4, text: "h" },
        { id: "bad id", type: "text", text: "x" },
        { id: "b-0009", type: "script", text: "x" },
        "junk",
        null,
      ],
    });
    const result = parseDocument(text);
    expect(result.blocks).toEqual([good, snippet]);
    expect(result.dropped).toBe(11);
    expect(parseDocument(serializeDocument([good, snippet])).blocks).toEqual([good, snippet]);
  });

  test("drops unknown value keys and ignores prototype tricks", () => {
    const raw = JSON.parse('{"id":"b-0010","type":"snippet","snippetId":"x1","template":"Ask {constructor}","values":{"__proto__":{"polluted":1},"constructor":"me","extra":"no"}}');
    expect(normalizeBlock(raw)).toEqual({ id: "b-0010", type: "snippet", snippetId: "x1", template: "Ask {constructor}", long: [], values: { constructor: "me" } });
    expect({}.polluted).toBeUndefined();
    expect(normalizeBlock({ id: "b-0011", type: "snippet", snippetId: "x1", template: "Ask {constructor}" }).values).toEqual({ constructor: "" });
  });

  test("parses the library store defensively", () => {
    const custom = { id: "c-abcd1234", template: "Plan {x}", description: "", example: "", kind: "Other" };
    const lib = { custom: [custom], hidden: ["s-animate"], favourites: ["s-resume", "s-resume"], recent: ["l-abc"] };
    const parsed = parseLibrary(serializeLibrary(lib));
    expect(parsed.library).toEqual({ ...lib, favourites: ["s-resume"] });
    expect(parsed.dropped).toBe(1);
    expect(parseLibrary("").library).toEqual({ custom: [], hidden: [], favourites: [], recent: [] });
    expect(parseLibrary("nope").error).toBe("not valid JSON");
    expect(parseLibrary('{"version":9}').error).toMatch(/version/);
    const messy = parseLibrary(
      JSON.stringify({ version: 1, custom: [custom, { ...custom, id: "bad" }, { ...custom, id: "c-zzzz9999", template: "{" }, { ...custom, id: "c-yyyy9999", kind: 4 }], hidden: "s-animate", favourites: [1, "ok-id", "<script>"] }),
    );
    expect(messy.library.custom).toEqual([custom]);
    expect(messy.library.hidden).toEqual([]);
    expect(messy.library.favourites).toEqual(["ok-id"]);
    expect(messy.dropped).toBe(6);
  });

  test("recent and favourite helpers", () => {
    expect(pushRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
    expect(pushRecent(Array.from({ length: 20 }, (_, i) => `x${i}`), "new")).toHaveLength(STORE_LIMITS.recent);
    expect(toggleInList(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleInList(["a", "b"], "a")).toEqual(["b"]);
  });

  test("validates the theme", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("system")).toBe("system");
    expect(parseTheme("purple")).toBe("system");
    expect(parseTheme(null)).toBe("system");
  });
});

test.describe("snippet import and export", () => {
  const a = { id: "c-aaaa0001", template: "Plan a trip to {city}", description: "Trips", example: "Plan a trip to Oslo", kind: "Writing" };
  const b = { id: "c-bbbb0002", template: "Review {thing}", description: "", example: "", kind: "Other" };
  const file = (snippets, extra = {}) => JSON.stringify({ format: EXPORT_FORMAT, version: 1, snippets, ...extra });

  test("round-trips an export", () => {
    const text = exportSnippets([a, b], new Date("2026-12-13T10:00:00Z"));
    expect(JSON.parse(text)).toEqual({ format: EXPORT_FORMAT, version: 1, exported: "2026-12-13T10:00:00.000Z", snippets: [a, b] });
    expect(parseSnippetImport(text)).toEqual({ snippets: [a, b] });
  });

  test("refuses anything malformed, all or nothing", () => {
    expect(parseSnippetImport("nope").error).toMatch(/not valid JSON/);
    expect(parseSnippetImport("[]").error).toMatch(/snippet export object/);
    expect(parseSnippetImport(JSON.stringify({ format: "other", version: 1, snippets: [] })).error).toMatch(/format must be/);
    expect(parseSnippetImport(file([], { version: 2 })).error).toMatch(/unsupported version/);
    expect(parseSnippetImport(file([], { extra: true })).error).toMatch(/unexpected field “extra”/);
    expect(parseSnippetImport(file([], { exported: 5 })).error).toMatch(/exported/);
    expect(parseSnippetImport(file({})).error).toMatch(/must be a list/);
    expect(parseSnippetImport(file([a, "x"])).error).toBe("snippet 2 is not an object");
    expect(parseSnippetImport(file([{ ...a, script: "x" }])).error).toMatch(/snippet 1 has an unexpected field “script”/);
    expect(parseSnippetImport(file([{ ...a, id: "s-mobile-app" }])).error).toMatch(/invalid id/);
    expect(parseSnippetImport(file([{ ...a, template: "Broken {city" }])).error).toMatch(/^snippet 1: Unclosed/);
    expect(parseSnippetImport(file([{ ...a, template: 7 }])).error).toMatch(/must be text/);
    expect(parseSnippetImport(file([a, a])).error).toMatch(/repeats the id/);
    expect(parseSnippetImport(file(Array.from({ length: 301 }, (_, i) => ({ ...a, id: `c-many${i}` })))).error).toMatch(/more than 300/);
    expect(parseSnippetImport("{}", { bytes: STORE_LIMITS.importBytes + 1 }).error).toMatch(/larger than 512 KB/);
  });

  test("merges without overwriting", () => {
    const changedA = { ...a, template: "Plan a long trip to {city}" };
    const dupOfBuiltin = { ...b, id: "c-cccc0003", template: "design a MOBILE app for {subject}" };
    const result = mergeImport([a], [a, changedA, b, dupOfBuiltin], { makeId: () => "c-renamed1", builtinTemplates: ["Design a mobile app for {subject}"] });
    expect(result.custom).toEqual([a, { ...changedA, id: "c-renamed1" }, b]);
    expect(result).toMatchObject({ added: 2, duplicates: 2, renamed: 1, overLimit: 0 });
    const full = Array.from({ length: STORE_LIMITS.custom }, (_, i) => ({ ...b, id: `c-full${i}`, template: `T${i} {x}` }));
    expect(mergeImport(full, [a], { makeId: () => "c-x" }).overLimit).toBe(1);
  });
});

// --- prompt builder ----------------------------------------------------------------------------------

test.describe("prompt builder", () => {
  const starter = catalogue.groups.find((g) => g.kind === "universal").items[0]; // Imagine a system that...

  test("assembles a structured prompt for a known input", () => {
    const { text, blanks } = buildPrompt({
      starter,
      values: { "what-it-does": "lets neighbours share garden tools" },
      stages: ["Prototype", "Idea", "Research"],
      audience: "  community   gardeners ",
      platform: "mobile web",
      tone: "friendly",
      length: "short",
    });
    expect(blanks).toBe(0);
    expect(text).toBe(
      [
        "Imagine a system that lets neighbours share garden tools.",
        "",
        "Work through these stages in order (Idea → Research → Prototype):",
        `1. Idea: ${STAGE_HINTS.Idea}.`,
        `2. Research: ${STAGE_HINTS.Research}.`,
        `3. Prototype: ${STAGE_HINTS.Prototype}.`,
        "",
        "Constraints:",
        "- Audience: community gardeners",
        "- Platform: mobile web",
        "- Tone: friendly",
        "- Length: short",
      ].join("\n"),
    );
  });

  test("leaves out empty sections, ignores unknown options and reports blanks", () => {
    expect(buildPrompt({ starter, values: {}, tone: "angry", length: "epic", stages: ["Nope"] })).toEqual({ text: "Imagine a system that [what-it-does].", blanks: 1 });
    expect(buildPrompt({ starter, values: { "what-it-does": "works?" } }).text).toBe("Imagine a system that works?");
    expect(buildPrompt({ starter, values: {}, stages: [...PIPELINE] }).text.split("\n").filter((l) => /^\d\./.test(l))).toHaveLength(8);
    expect(() => buildPrompt({})).toThrow(TypeError);
  });
});
