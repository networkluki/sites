// Unit tests (no browser) for the pure modules: zip, model operations, serialisation,
// meta tags, CSS generation, diff, search, dependencies/SRI, import, projects, globals.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createZip, crc32, readZip, ZipError, toBytes } from "../js/core/zip.js";
import { sanitizePath, resolveRelative, rootPrefix } from "../js/core/paths.js";
import { parseDocument } from "../js/core/dom.js";
import { assignIds, findById, serializeDocument, serializeNode, stripIdsFromString, nodePath, resolvePath } from "../js/core/html.js";
import * as M from "../js/core/model.js";
import { canContain, retagOptions } from "../js/core/rules.js";
import { applyMeta, emojiFaviconSVG, metaTagsHTML, readMeta, validateMeta, withDefaults, isHttpsUrl } from "../js/core/meta.js";
import * as G from "../js/core/css-gen.js";
import { contrastRatio, contrastText, parseColor } from "../js/core/contrast.js";
import { diffText, diffLines, hunks, sideBySide, unifiedDiff, diffStats } from "../js/core/diff.js";
import { buildMatcher, isCatastrophic, replaceInFiles, replaceInText, searchFiles } from "../js/core/search.js";
import { CATALOG, computeSRI, depElements, isValidIntegrity, isValidSRI, normalizeDeps, validateCustomDep } from "../js/core/deps.js";
import { decodeText, entriesToFiles, planImport, stripCommonRoot } from "../js/core/import.js";
import { blankProject, migrateProject, validateProject, normalizeSettings, checkNewPath } from "../js/core/project.js";
import { syncAllPages, syncDocument, masterFrom, pagesUsing } from "../js/core/globals.js";
import { History } from "../js/core/history.js";
import { validateSnippet, validateBlocksFile } from "../js/core/validate.js";
import { checkDocument, contrastIssues } from "../js/core/a11y.js";
import { validateAgentMessage } from "../js/core/schema.js";
import { buildPage, exportEntries, generatedFiles, previewRef, rewriteCssUrls, vendorNeeds, GEN } from "../js/core/build.js";

const SITE = new URL("../", import.meta.url);
const enc = new TextEncoder();
const dec = new TextDecoder();

function work(html) {
  const doc = parseDocument(html);
  const counter = { next: 0 };
  assignIds(doc.body, counter);
  return { doc, counter };
}
const idOf = (doc, sel) => doc.querySelector(sel).getAttribute("data-se-id");

test.describe("zip", () => {
  test("CRC-32 matches known vectors", () => {
    expect(crc32(enc.encode(""))).toBe(0);
    expect(crc32(enc.encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(enc.encode("The quick brown fox jumps over the lazy dog"))).toBe(0x414fa339);
    expect(crc32(new Uint8Array([0]))).toBe(0xd202ef8d);
  });

  test("writer and reader round-trip stored and deflated entries", async () => {
    const big = "<p>repeat</p>\n".repeat(500);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 255, 0]);
    for (const compress of [false, true]) {
      const zip = await createZip([
        { path: "index.html", data: big },
        { path: "css/style.css", data: "body{color:red}" },
        { path: "assets/a.png", data: png },
        { path: "über/naïve.txt", data: "ünïcödé ✓" },
      ], { compress, date: new Date(2026, 11, 14, 10, 30, 0) });
      const back = await readZip(zip);
      expect(back.map((e) => e.path)).toEqual(["index.html", "css/style.css", "assets/a.png", "über/naïve.txt"]);
      expect(dec.decode(back[0].data)).toBe(big);
      expect([...back[2].data]).toEqual([...png]);
      expect(dec.decode(back[3].data)).toBe("ünïcödé ✓");
      const view = new DataView(zip.buffer);
      expect(view.getUint16(8, true)).toBe(compress ? 8 : 0); // method of the first (large) entry
      expect(view.getUint32(14, true)).toBe(crc32(enc.encode(big)));
    }
  });

  test("rejects unsafe paths when writing and reading", async () => {
    for (const bad of ["../evil.txt", "/etc/passwd", "a\\b.txt", "a/../b.txt", "C:/x.txt", "a/\u0001.txt", "", "a//b.txt", "a/./b"]) {
      await expect(createZip([{ path: bad, data: "x" }])).rejects.toThrow(ZipError);
    }
    // Craft an archive with a traversal name by patching a valid one byte-for-byte.
    const zip = await createZip([{ path: "aa/evil.txt", data: "x" }], { compress: false });
    const patched = Buffer.from(zip).toString("latin1").split("aa/evil.txt").join("../evil.txt");
    await expect(readZip(Buffer.from(patched, "latin1"))).rejects.toThrow(/Unsafe path/);
  });

  test("enforces entry, size and ratio limits", async () => {
    const many = await createZip(Array.from({ length: 6 }, (_, i) => ({ path: `f${i}.txt`, data: "x" })), { compress: false });
    await expect(readZip(many, { maxEntries: 5 })).rejects.toThrow(/more than 5 entries/);
    const one = await createZip([{ path: "a.txt", data: "x".repeat(2000) }], { compress: false });
    await expect(readZip(one, { maxFileBytes: 1000 })).rejects.toThrow(/larger than/);
    const two = await createZip([{ path: "a.txt", data: "x".repeat(600) }, { path: "b.txt", data: "y".repeat(600) }], { compress: false });
    await expect(readZip(two, { maxTotalBytes: 1000 })).rejects.toThrow(/in total/);
    const bomb = await createZip([{ path: "zeros.txt", data: "\0".repeat(400000) }], { compress: true });
    await expect(readZip(bomb)).rejects.toThrow(/zip bomb/);
    expect((await readZip(bomb, { maxRatio: 10000 }))[0].data.length).toBe(400000);
  });

  test("detects corrupted data and lying headers", async () => {
    const zip = await createZip([{ path: "a.txt", data: "hello world" }], { compress: false });
    const broken = zip.slice();
    broken[30 + 5] ^= 0xff; // flip a byte of the stored content
    await expect(readZip(broken)).rejects.toThrow(/checksum/);
    await expect(readZip(enc.encode("not a zip at all, just text"))).rejects.toThrow(/not a zip/);
    // Deflated entry whose header claims a smaller size than the real output.
    const real = await createZip([{ path: "a.txt", data: "abc".repeat(5000) }], { compress: true });
    const lie = real.slice();
    const view = new DataView(lie.buffer);
    const cd = view.getUint32(lie.length - 22 + 16, true);
    view.setUint32(cd + 24, 100, true); // central directory uncompressed size
    await expect(readZip(lie, { maxRatio: 1e9 })).rejects.toThrow(/zip bomb|wrong size|larger than its header/);
  });
});

test.describe("paths", () => {
  test("sanitises and resolves", () => {
    expect(sanitizePath("./css/style.css")).toEqual({ ok: true, path: "css/style.css" });
    expect(sanitizePath("assets/My photo (1).png").ok).toBe(true);
    for (const bad of ["../x", "/x", "x\\y", "x/../y", ".hidden", "a/.env", "x?.html", "x<y>.html", "a/b/", "con\u0000.txt"]) expect(sanitizePath(bad).ok, bad).toBe(false);
    expect(resolveRelative("blog/post.html", "../css/a.css")).toBe("css/a.css");
    expect(resolveRelative("index.html", "../../x")).toBeNull();
    // A leading "/" means the project root, wherever the page is.
    expect(resolveRelative("blog/post.html", "/css/style.css")).toBe("css/style.css");
    expect(resolveRelative("index.html", "/assets/a.png")).toBe("assets/a.png");
    expect(resolveRelative("blog/post.html", "/../x")).toBeNull();
    expect(rootPrefix("blog/2026/post.html")).toBe("../../");
  });
});

test.describe("model operations", () => {
  const PAGE = `<!DOCTYPE html><html lang="en"><head><title>T</title></head><body>
  <main id="main">
    <section class="hero"><h2 class="display-5">Hello</h2><p>Intro <b>text</b></p></section>
    <ul class="list"><li>One</li><li>Two</li></ul>
  </main>
</body></html>`;

  test("assigns unique ids and strips them from every serialisation", () => {
    const { doc } = work(PAGE);
    const ids = [...doc.querySelectorAll("[data-se-id]")].map((e) => e.getAttribute("data-se-id"));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(9);
    const clean = serializeDocument(doc, { strip: "ids" });
    expect(clean).not.toContain("data-se-id");
    expect(stripIdsFromString(serializeDocument(doc))).not.toContain("data-se-id");
    // Stable: parse, assign, strip, parse again gives the same text.
    const { doc: again } = work(clean);
    expect(serializeDocument(again, { strip: "ids" })).toBe(clean);
  });

  test("insert, move, duplicate, delete", () => {
    const { doc, counter } = work(PAGE);
    const main = idOf(doc, "main");
    const [card] = M.insertHTML(doc, '<div class="card"><div class="card-body">Card</div></div>', main, "inside", counter);
    expect(doc.querySelector("main").lastElementChild.className).toBe("card");
    expect(findById(doc, card).querySelector(".card-body").getAttribute("data-se-id")).toMatch(/^e\d+$/);
    M.moveElements(doc, [card], idOf(doc, "section"), "before");
    expect(doc.querySelector("main").firstElementChild.className).toBe("card");
    const [copy] = M.duplicateElements(doc, [card], counter);
    expect(copy).not.toBe(card);
    expect(doc.querySelectorAll(".card").length).toBe(2);
    M.deleteElements(doc, [card, copy]);
    expect(doc.querySelectorAll(".card").length).toBe(0);
    expect(() => M.moveElements(doc, [idOf(doc, "section")], idOf(doc, "h2"), "inside")).toThrow(/into itself/);
    expect(() => M.deleteElements(doc, [idOf(doc, "body")])).toThrow(M.ModelError);
  });

  test("content rules block invalid nesting", () => {
    const { doc, counter } = work(PAGE);
    expect(() => M.insertHTML(doc, "<div>x</div>", idOf(doc, "p"), "inside", counter)).toThrow(/cannot go inside <p>/);
    expect(() => M.insertHTML(doc, "<li>x</li>", idOf(doc, "main"), "inside", counter)).toThrow(/<li>/);
    M.insertHTML(doc, "<li>Three</li>", idOf(doc, "ul"), "inside", counter);
    expect(doc.querySelectorAll("li").length).toBe(3);
    expect(canContain("ul", "div")).toBe(false);
    expect(canContain("a", "a")).toBe(false);
    expect(canContain("section", "h1")).toBe(true);
  });

  test("retag keeps attributes and children: h2 to h4, p to blockquote", () => {
    const { doc } = work(PAGE);
    const h = idOf(doc, "h2");
    M.retagElement(doc, h, "h4");
    const h4 = findById(doc, h);
    expect(h4.localName).toBe("h4");
    expect(h4.className).toBe("display-5");
    const p = idOf(doc, "p");
    M.retagElement(doc, p, "blockquote");
    expect(findById(doc, p).localName).toBe("blockquote");
    expect(findById(doc, p).querySelector("b").textContent).toBe("text");
    expect(retagOptions("div")).toContain("section");
    expect(() => M.retagElement(doc, idOf(doc, "ul"), "h1")).toThrow(M.ModelError);
    expect(() => M.retagElement(doc, idOf(doc, "section"), "p")).toThrow(/cannot/);
  });

  test("wrap and unwrap", () => {
    const { doc, counter } = work(PAGE);
    const [w] = M.wrapElements(doc, [idOf(doc, "section"), idOf(doc, "ul")], "container", counter);
    const wrapper = findById(doc, w);
    expect(wrapper.className).toBe("container");
    expect(wrapper.children.map((c) => c.localName)).toEqual(["section", "ul"]);
    M.unwrapElement(doc, w);
    expect(doc.querySelector("main").children.map((c) => c.localName)).toEqual(["section", "ul"]);
    expect(() => M.wrapElements(doc, [idOf(doc, "li")], "section", counter)).toThrow(/Cannot wrap/);
  });

  test("classes, attributes and styles", () => {
    const { doc } = work(PAGE);
    const id = idOf(doc, "h2");
    M.setClasses(doc, id, ["text-center", "fw-bold", "text-center"]);
    expect(findById(doc, id).className).toBe("text-center fw-bold");
    M.replaceClassFamily(doc, id, /^text-(start|center|end)$/, "text-end");
    expect(findById(doc, id).className).toBe("fw-bold text-end");
    expect(() => M.setClasses(doc, id, ['x"><script>'])).toThrow(/class name/);
    M.setStyles(doc, id, { color: "#123456", "font-size": "2rem", "--brand": "red" });
    expect(findById(doc, id).getAttribute("style")).toBe("color: #123456; font-size: 2rem; --brand: red");
    M.setStyles(doc, id, { color: "" });
    expect(findById(doc, id).getAttribute("style")).toBe("font-size: 2rem; --brand: red");
    expect(() => M.setStyles(doc, id, { color: "red; background: url(x)" })).toThrow(/not an allowed value/);
    expect(() => M.setStyles(doc, id, { "x}y": "1" })).toThrow(/not a CSS property/);
    expect(M.parseStyle("background: url('a;b.png'); color: red !important")).toEqual([
      { prop: "background", value: "url('a;b.png')", important: false },
      { prop: "color", value: "red", important: true },
    ]);
    M.setAttr(doc, id, "aria-label", "Greeting");
    expect(findById(doc, id).getAttribute("aria-label")).toBe("Greeting");
    expect(() => M.setAttr(doc, id, "data-se-id", "e1")).toThrow(/reserved/);
    expect(() => M.setAttr(doc, id, "bad name", "x")).toThrow(/not a valid attribute/);
  });

  test("text is stored as plain text; rich text keeps only safe formatting", () => {
    const { doc, counter } = work(PAGE);
    const id = idOf(doc, "h2");
    M.setText(doc, id, "<img src=x onerror=alert(1)> & co");
    expect(findById(doc, id).children.length).toBe(0);
    expect(serializeNode(findById(doc, id), { strip: "ids" })).toBe('<h2 class="display-5">&lt;img src=x onerror=alert(1)&gt; &amp; co</h2>');
    const p = idOf(doc, "p");
    M.setRichText(doc, p, '<b>Bold</b> <i onclick="x()">it</i> <a href="javascript:alert(1)">bad</a> <a href="https://example.com">ok</a><script>x()</script><img src=x onerror=y>', counter);
    expect(serializeNode(findById(doc, p), { strip: "ids" })).toBe('<p><b>Bold</b> <i>it</i> bad <a href="https://example.com">ok</a>x()</p>');
  });

  test("move up/down, keyboard drop slots and z-order", () => {
    const { doc } = work(PAGE);
    const two = doc.querySelectorAll("li")[1].getAttribute("data-se-id");
    expect(M.moveSibling(doc, two, -1)).toBe(true);
    expect(doc.querySelector("li").textContent).toBe("Two");
    expect(M.moveSibling(doc, two, -1)).toBe(false);
    const sec = idOf(doc, "section");
    const slots = M.dropSlots(doc, [sec]);
    expect(slots.length).toBeGreaterThan(2);
    const cur = M.currentSlot(doc, [sec], slots);
    expect(cur).toBeGreaterThanOrEqual(0);
    M.moveToSlot(doc, [sec], slots[slots.length - 1]);
    expect(doc.body.lastElementChild.localName).toBe("section");
    const li = doc.querySelector("li").getAttribute("data-se-id");
    const liSlots = M.dropSlots(doc, [li]);
    expect(liSlots.every((s) => findById(doc, s.parentId).localName === "ul")).toBe(true);
    expect(M.setZOrder(doc, li, "front")).toBe(1);
    expect(M.setZOrder(doc, li, "backward")).toBe(0);
  });

  test("node paths survive a re-parse", () => {
    const { doc } = work(PAGE);
    const li = doc.querySelectorAll("li")[1];
    const path = nodePath(li);
    const { doc: again } = work(serializeDocument(doc, { strip: "ids" }));
    expect(resolvePath(again, path).textContent).toBe("Two");
  });

  test("replace outer HTML keeps the element's id", () => {
    const { doc, counter } = work(PAGE);
    const id = idOf(doc, "h2");
    const ids = M.replaceOuterHTML(doc, id, '<h3 class="x">New <span>bit</span></h3>', counter);
    expect(ids[0]).toBe(id);
    expect(findById(doc, id).localName).toBe("h3");
    expect(() => M.replaceOuterHTML(doc, id, "just text", counter)).toThrow(/at least one element/);
  });
});

test.describe("meta tags", () => {
  test("generation escapes values", () => {
    const html = metaTagsHTML({ title: 'A <b>"bold"</b> & co', description: "x\"><script>alert(1)</script>", ogImage: "https://example.com/a.png?x=1&y=2" });
    expect(html).toContain("<title>A &lt;b&gt;&quot;bold&quot;&lt;/b&gt; &amp; co</title>");
    expect(html).toContain('content="x&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"');
    expect(html).toContain('content="https://example.com/a.png?x=1&amp;y=2"');
    expect(html).not.toContain("<script>");
  });

  test("apply and read back through the DOM", () => {
    const doc = parseDocument("<!DOCTYPE html><html><head><title>Old</title></head><body><h1>x</h1></body></html>");
    applyMeta(doc, {
      title: "New & improved", description: "Desc", canonical: "https://example.com/", robots: "noindex, follow", lang: "sv",
      ogTitle: "OG", ogDescription: "OGD", ogImage: "assets/share.png", ogUrl: "https://example.com/", ogType: "article",
      twitterCard: "summary", themeColor: "#112233", favicon: "favicon.svg", author: "A. Writer", viewport: "width=device-width, initial-scale=1",
    });
    const html = serializeDocument(doc);
    expect(html).toContain('<html lang="sv">');
    expect(html).toContain("<title>New &amp; improved</title>");
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toContain('<link rel="icon" href="favicon.svg" type="image/svg+xml">');
    const back = readMeta(parseDocument(html));
    expect(back.title).toBe("New & improved");
    expect(back.canonical).toBe("https://example.com/");
    expect(back.twitterCard).toBe("summary");
    applyMeta(doc, { canonical: "", ogImage: "" });
    expect(serializeDocument(doc)).not.toContain("canonical");
  });

  test("validation and hints", () => {
    expect(validateMeta({ title: "" }).errors.title).toBeTruthy();
    expect(validateMeta({ title: "x", canonical: "http://example.com" }).errors.canonical).toMatch(/https/);
    expect(validateMeta({ title: "x", canonical: "javascript:alert(1)" }).errors.canonical).toBeTruthy();
    expect(validateMeta({ title: "x", lang: "english!" }).errors.lang).toBeTruthy();
    expect(validateMeta({ title: "x", ogImage: "../../etc/passwd" }).errors.ogImage).toBeTruthy();
    expect(validateMeta({ title: "x".repeat(80) }).hints.title).toMatch(/cut it off/);
    expect(validateMeta({ title: "A good title of a sensible length here" }).hints.title).toMatch(/good length/);
    expect(isHttpsUrl("https://user:pw@example.com/")).toBe(false);
    expect(withDefaults({ title: "T" }, { author: "Me", lang: "en" })).toMatchObject({ author: "Me", lang: "en", ogTitle: "T" });
    expect(emojiFaviconSVG("🚀")).toContain(">🚀</text>");
    expect(emojiFaviconSVG("<x>")).not.toContain("<x>");
  });
});

test.describe("CSS generation", () => {
  test("design variables map onto Bootstrap variables, light and dark", () => {
    const css = G.themeCSS({ colors: { primary: "#ff0000" }, fonts: { body: "humanist", heading: "slab" }, theme: "dark" });
    expect(css).toContain("--bs-primary: #ff0000;");
    expect(css).toContain("--bs-primary-rgb: 255, 0, 0;");
    expect(css).toContain(`--bs-font-sans-serif: ${G.FONT_STACKS.humanist.stack};`);
    expect(css).toContain(`--se-font-heading: ${G.FONT_STACKS.slab.stack};`);
    expect(css).toMatch(/\[data-bs-theme="dark"\] \{[^}]*--bs-body-bg: #212529;/);
    expect(css).toMatch(/\.btn-primary \{[^}]*--bs-btn-bg: #ff0000;[^}]*--bs-btn-hover-bg: #d90000;/);
    expect(css).not.toMatch(/https?:\/\//); // no web fonts or remote files
    const bad = G.normalizeVars({ colors: { primary: "red;}body{x" }, fonts: { body: "Comic" }, spacing: ["1px"] });
    expect(bad.colors.primary).toBe("#0d6efd");
    expect(bad.fonts.body).toBe("system-ui");
    expect(contrastText("#ffc107")).toBe("#000000");
    expect(contrastText("#0d47a1")).toBe("#ffffff");
  });

  test("flexbox and grid declarations", () => {
    expect(G.flexStyles({ display: "flex", direction: "column", justify: "space-between", alignItems: "center", gap: "1rem", wrap: "wrap" })).toEqual({
      display: "flex", "flex-direction": "column", "flex-wrap": "wrap", "justify-content": "space-between", "align-items": "center", "align-content": null, gap: "1rem",
    });
    expect(G.flexStyles({ display: "", direction: "row" })["flex-direction"]).toBeNull();
    expect(G.readFlex("display: flex; gap: 2rem; justify-content: center")).toEqual({ display: "flex", gap: "2rem", justify: "center" });
    expect(G.flexChildStyles({ grow: "1", shrink: "0", basis: "200px", order: "-1", alignSelf: "center" })).toEqual({ "flex-grow": "1", "flex-shrink": "0", "flex-basis": "200px", order: "-1", "align-self": "center" });
    expect(G.flexChildStyles({ grow: "x", basis: "1e9;" })["flex-grow"]).toBeNull();
    expect(G.trackList([{ size: "1fr" }, { size: "200px" }, { size: "minmax(100px, 1fr)" }])).toBe("1fr 200px minmax(100px, 1fr)");
    expect(G.trackList({ repeat: "auto-fit", min: "200px", max: "1fr" })).toBe("repeat(auto-fit, minmax(200px, 1fr))");
    expect(G.trackList({ repeat: "3", max: "1fr" })).toBe("repeat(3, 1fr)");
    expect(G.trackList([{ size: "1fr; color: red" }])).toBeNull();
    expect(G.areasValue([["head", "head"], ["side", "main"]])).toBe('"head head" "side main"');
    expect(G.areasValue([["a", "b"], ["b", "a"]])).toBeNull(); // not rectangles
    expect(G.gridStyles({ columns: { repeat: "2", max: "1fr" }, gap: "1rem", areas: [["a", "b"]] })).toMatchObject({ display: "grid", "grid-template-columns": "repeat(2, 1fr)", gap: "1rem", "grid-template-areas": '"a b"' });
    expect(G.gridItemStyles({ colSpan: 2, rowStart: 1, rowEnd: 3 })).toMatchObject({ "grid-column": "span 2", "grid-row": "1 / 3" });
    expect(G.gridItemStyles({ area: "main" })["grid-area"]).toBe("main");
  });

  test("box-model spacing and snapping to the scale", () => {
    expect(G.boxStyles({ margin: { top: "1rem", right: "1rem", bottom: "1rem", left: "1rem" } })).toMatchObject({ margin: "1rem", "margin-top": null });
    const mixed = G.boxStyles({ padding: { top: "8px", right: "", bottom: "2rem", left: "evil;" } });
    expect(mixed).toMatchObject({ padding: null, "padding-top": "8px", "padding-right": null, "padding-bottom": "2rem", "padding-left": null });
    expect(G.boxStyles({ padding: { top: "auto" } })["padding-top"]).toBeNull();
    expect(G.boxStyles({ border: { top: "2px", right: "2px", bottom: "2px", left: "2px" } })).toMatchObject({ "border-width": "2px", "border-style": "solid" });
    expect(G.readBox("margin: 1px 2px; padding-left: 3px").margin).toEqual({ top: "1px", right: "2px", bottom: "1px", left: "2px" });
    const scale = G.DEFAULT_VARS.spacing;
    expect(G.snapToScale("15px", scale)).toBe("1rem");
    expect(G.snapToScale("30px", scale)).toBe("1.5rem");
    expect(G.snapToScale("-7px", scale)).toBe("-0.5rem");
  });

  test("animations are wrapped in prefers-reduced-motion", () => {
    const css = G.animationCSS({ used: ["fade-up", "spin-me", "nope"], custom: [{ name: "spin-me", stops: [{ offset: 0, css: "transform: rotate(0)" }, { offset: 100, css: "transform: rotate(360deg)" }] }], hovers: ["lift"] });
    expect(css.startsWith("/*")).toBe(true);
    expect(css).toContain("@media (prefers-reduced-motion: no-preference) {");
    const inside = css.slice(css.indexOf("@media"));
    expect(inside).toContain("@keyframes se-fade-up");
    expect(inside).toContain("@keyframes se-spin-me");
    expect(inside).not.toContain("se-nope");
    expect(inside).toContain('[data-hover="lift"]:hover');
    // Nothing outside the media block except the comment.
    expect(css.slice(0, css.indexOf("@media")).replace(/\/\*[^]*?\*\//, "").trim()).toBe("");
    expect(G.animationCSS({})).toBe("");
    expect(G.validateKeyframes({ name: "x", stops: [{ offset: 0, css: "position: absolute" }, { offset: 100, css: "opacity: 1" }] }).ok).toBe(false);
    expect(G.validateKeyframes({ name: "ok-one", stops: [{ offset: 100, css: "opacity: 1" }, { offset: 0, css: "opacity: 0" }] }).value.stops[0].offset).toBe(0);
    expect(G.animationVars({ duration: "800", delay: "x", easing: "ease-in", iterations: "infinite" })).toEqual({ "--anim-duration": "800ms", "--anim-delay": null, "--anim-easing": "ease-in", "--anim-iterations": "infinite" });
  });

  test("responsive rules per breakpoint", () => {
    const css = G.responsiveCSS([{ className: "r-1", bp: { md: "grid-template-columns: 1fr 1fr", xl: "gap: 3rem; color: red}" } }]);
    expect(css).toContain("@media (min-width: 768px) {\n  .r-1 { grid-template-columns: 1fr 1fr !important; }");
    expect(css).not.toContain("red}");
    expect(G.BREAKPOINTS).toEqual({ sm: 576, md: 768, lg: 992, xl: 1200, xxl: 1400 });
  });

  test("contrast maths", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777", "#fff")).toBeCloseTo(4.48, 2);
    expect(parseColor("rgba(0, 0, 0, .5)")).toEqual({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(parseColor("rgb(10 20 30 / 50%)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
    expect(parseColor("url(x)")).toBeNull();
  });
});

test.describe("diff", () => {
  test("Myers diff gives a minimal edit script", () => {
    const ops = diffLines("ABCABBA".split(""), "CBABAC".split(""));
    expect(diffStats(ops)).toEqual({ added: 2, removed: 3, changed: true });
    expect(ops.filter((o) => o.op !== "insert").map((o) => o.text).join("")).toBe("ABCABBA");
    expect(ops.filter((o) => o.op !== "delete").map((o) => o.text).join("")).toBe("CBABAC");
    expect(diffText("same\n", "same\n").every((o) => o.op === "equal")).toBe(true);
  });

  test("unified and side-by-side views", () => {
    expect(unifiedDiff("a\nb\nc\n", "a\nB\nc\nd\n", "old", "new")).toBe("--- old\n+++ new\n@@ -1,3 +1,4 @@\n a\n-b\n+B\n c\n+d\n");
    const rows = sideBySide(diffText("a\nb\n", "a\nc\nd\n"));
    expect(rows.map((r) => [r.left?.text ?? null, r.right?.text ?? null])).toEqual([["a", "a"], ["b", "c"], [null, "d"]]);
    const text = Array.from({ length: 40 }, (_, i) => `l${i}`).join("\n");
    const hs = hunks(diffText(text, text.replace("l5", "L5").replace("l30", "L30")), 2);
    expect(hs.length).toBe(2);
    expect(hs[0]).toMatchObject({ oldStart: 4, oldCount: 5, newStart: 4, newCount: 5 });
  });
});

test.describe("search and replace", () => {
  const files = { "index.html": "<h1>Hello world</h1>\n<p>hello again, World.</p>", "css/a.css": ".world { color: red }", "js/x.js": "const helloWorld = 1;" };

  test("case, whole word and regex", () => {
    expect(searchFiles(files, { query: "world" }).matches.length).toBe(4);
    expect(searchFiles(files, { query: "world", caseSensitive: true }).matches.length).toBe(2);
    const whole = searchFiles(files, { query: "world", wholeWord: true });
    expect(whole.matches.map((m) => m.path)).toEqual(["css/a.css", "index.html", "index.html"]);
    const re = searchFiles(files, { query: "h(ello|i)\\b", regex: true });
    expect(re.matches.length).toBe(2);
    expect(re.matches[0]).toMatchObject({ path: "index.html", line: 1, column: 5 });
    expect(re.matches[1]).toMatchObject({ line: 2, column: 4 });
  });

  test("regex guards", () => {
    expect(buildMatcher({ query: "(a+)+$", regex: true }).error).toMatch(/nested repetition/);
    expect(buildMatcher({ query: "(\\w*)*x", regex: true }).error).toMatch(/nested/);
    expect(buildMatcher({ query: "(a|aa)*b", regex: true }).error).toMatch(/nested/);
    expect(buildMatcher({ query: "(.*a){12}", regex: true }).error).toMatch(/nested/);
    expect(buildMatcher({ query: "(a)\\1+", regex: true }).error).toMatch(/nested/);
    expect(buildMatcher({ query: "[", regex: true }).error).toMatch(/Invalid regular expression/);
    expect(buildMatcher({ query: "a*", regex: true }).error).toMatch(/empty text/);
    expect(buildMatcher({ query: "x".repeat(301) }).error).toMatch(/longer/);
    expect(isCatastrophic("(ab)+c")).toBe(false);
    expect(isCatastrophic("[(a+)+]")).toBe(false);
    expect(buildMatcher({ query: "(colou?r)s?", regex: true }).re).toBeTruthy();
  });

  test("replace one, replace all with groups", () => {
    expect(replaceInText("a-b a-b", { query: "(\\w)-(\\w)", regex: true }, "$2-$1").text).toBe("b-a b-a");
    expect(replaceInText("x x x", { query: "x" }, "$1", 2)).toEqual({ text: "x $1 x", count: 1 });
    const { changes, total } = replaceInFiles(files, { query: "world", wholeWord: true }, "planet");
    expect(total).toBe(3);
    expect(changes.find((c) => c.path === "index.html").after).toBe("<h1>Hello planet</h1>\n<p>hello again, planet.</p>");
    expect(changes.find((c) => c.path === "js/x.js")).toBeUndefined();
  });
});

test.describe("dependencies and SRI", () => {
  test("every catalog SRI matches the file it names", async () => {
    const sources = JSON.parse(await readFile(new URL("data/sri-sources.json", SITE), "utf8"));
    for (const entry of CATALOG) {
      const src = sources.entries.find((e) => e.id === entry.id);
      expect(src, entry.id).toBeTruthy();
      expect(src.sri).toBe(entry.integrity);
      expect(entry.url).toBe(`https://cdn.jsdelivr.net/npm/${src.package}@${src.version}/${src.file.replace(/^package\//, "")}`);
      expect(isValidSRI(entry.integrity)).toBe(true);
      expect(src.tarballIntegrity).toMatch(/^sha512-/);
      if (src.localCopy) {
        const bytes = await readFile(new URL(src.localCopy, SITE));
        expect(bytes.length).toBe(src.bytes);
        const sri = `sha384-${createHash("sha384").update(bytes).digest("base64")}`;
        expect(sri, entry.id).toBe(entry.integrity);
        expect(await computeSRI(new Uint8Array(bytes))).toBe(entry.integrity);
        expect(entry.vendored).toBe(src.localCopy);
      }
    }
    expect(sources.entries.filter((e) => e.localCopy).length).toBeGreaterThanOrEqual(5);
  });

  test("SRI and custom library validation", () => {
    expect(isValidSRI("sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=")).toBe(true);
    expect(isValidSRI("sha384-abc")).toBe(false);
    expect(isValidSRI("md5-1B2M2Y8AsgTpgAmY7PhCfg==")).toBe(false);
    expect(isValidSRI("sha512-" + "A".repeat(86) + "==")).toBe(true);
    expect(isValidIntegrity("sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU= sha384-yEPZ7jP9S0QKiUQ0m3jjsO4ProIW7wvR9gXkI7JOGa2XVsw53Yke2bsdkBbjmmiX")).toBe(true);
    const ok = validateCustomDep({ name: "Lib", url: "https://cdn.example.com/lib.min.js", integrity: "", crossorigin: "anonymous" });
    expect(ok.ok).toBe(true);
    expect(ok.value.kind).toBe("js");
    expect(validateCustomDep({ name: "Lib", url: "http://cdn.example.com/lib.js" }).errors.url).toBeTruthy();
    expect(validateCustomDep({ name: "Lib", url: "javascript:alert(1)//.js" }).errors.url).toBeTruthy();
    expect(validateCustomDep({ name: "Lib", url: "https://x.example/a.js", integrity: "sha384-nope" }).errors.integrity).toBeTruthy();
    expect(validateCustomDep({ name: "<b>", url: "https://x.example/a.js" }).errors.name).toBeTruthy();
    expect(normalizeDeps([{ id: "chartjs", mode: "bundle" }, { id: "nope" }, { id: "chartjs" }])).toEqual([{ id: "chartjs", mode: "cdn" }]);
    const els = depElements([{ id: "bootstrap-css", mode: "cdn" }, { id: "alpinejs", mode: "bundle" }], { prefix: "../" });
    expect(els[0]).toMatchObject({ url: CATALOG[0].url, integrity: CATALOG[0].integrity, crossorigin: "anonymous" });
    expect(els[1]).toMatchObject({ url: "../vendor/alpinejs/cdn.min.js", integrity: null, defer: true });
  });
});

test.describe("import", () => {
  test("plans an import within limits and sanitises paths", () => {
    const plan = planImport([
      { path: "mysite/index.html", size: 100 }, { path: "mysite/css/a.css", size: 10 }, { path: "mysite/.git/config", size: 5 },
      { path: "mysite/app.exe", size: 5 }, { path: "mysite/../../evil.html", size: 5 }, { path: "mysite/img/big.png", size: 6 * 1024 * 1024 },
    ]);
    expect(plan.error).toBeNull();
    expect(plan.accepted.map((a) => a.path)).toEqual(["index.html", "css/a.css"]);
    expect(plan.skipped.map((s) => s.reason)).toEqual(expect.arrayContaining(["hidden or system file", "not a text or image file", "larger than 5 MB"]));
    expect(plan.skipped.some((s) => s.path.includes("evil"))).toBe(true);
    expect(planImport([{ path: "x/../evil.html", size: 1 }, { path: "index.html", size: 1 }]).skipped.length).toBe(1);
    expect(planImport([{ path: "a.css", size: 1 }]).error).toMatch(/No HTML page/);
    expect(planImport(Array.from({ length: 1001 }, (_, i) => ({ path: `p${i}.html`, size: 1 }))).error).toMatch(/Too many files/);
    expect(planImport([{ path: "a.html", size: 15e6 }, { path: "b.html", size: 4.9e6 }]).error).toBeNull();
    expect(planImport([{ path: "a.html", size: 5e6 }, { path: "b.html", size: 5e6 }, { path: "c.html", size: 5e6 }, { path: "d.html", size: 5e6 }, { path: "e.html", size: 1e6 }]).error).toMatch(/add up/);
    expect(stripCommonRoot(["a/x", "b/y"])).toEqual(["a/x", "b/y"]);
  });

  test("decodes text and checks image signatures", () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x68, 0x69]))).toBe("hi");
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x00]))).toBeNull();
    const { files, skipped } = entriesToFiles([
      { path: "index.html", data: enc.encode("<h1>x</h1>") },
      { path: "a.png", data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0]) },
      { path: "fake.png", data: enc.encode("<script>") },
    ]);
    expect(Object.keys(files)).toEqual(["index.html", "a.png"]);
    expect(skipped[0].path).toBe("fake.png");
  });
});

test.describe("projects", () => {
  test("validates, migrates and normalises records", () => {
    const p = blankProject("Demo");
    const v = validateProject(structuredClone(p));
    expect(v.ok).toBe(true);
    expect(v.problems).toEqual([]);
    expect(validateProject({ ...p, id: "x" }).ok).toBe(false);
    expect(validateProject({ ...p, files: "nope" }).ok).toBe(false);
    expect(validateProject({ ...p, schema: 99 }).problems[0]).toMatch(/newer version/);
    const legacy = migrateProject({ id: p.id, name: "Old", pages: [{ path: "index.html", html: "<h1>x</h1>" }], assets: [{ path: "a.css", text: "x" }] });
    expect(legacy.schema).toBe(2);
    expect(Object.keys(legacy.files)).toEqual(["index.html", "a.css"]);
    const partly = validateProject({ ...p, files: { ...p.files, "../evil.html": { text: "x" }, "a.exe": { text: "x" } } });
    expect(partly.ok).toBe(true);
    expect(partly.problems.length).toBe(2);
    const s = normalizeSettings({ defaults: { lang: "<x>", themeColor: "red" }, globals: { "bad id": { html: "x" } }, inject: { project: { head: 5 } } });
    expect(s.defaults.lang).toBe("en");
    expect(s.globals).toEqual({});
    expect(s.inject.project.head).toBe("");
    expect(checkNewPath(p, "css/generated/x.css").ok).toBe(false);
    expect(checkNewPath(p, "index.html").ok).toBe(false);
    expect(checkNewPath(p, "about.html").ok).toBe(true);
  });

  test("history merges, undoes and redoes", () => {
    let t = 0;
    const h = new History({ now: () => t, limit: 3 });
    h.push({ label: "A", changes: [{ path: "a", before: "1", after: "2" }], mergeKey: "k" });
    t = 500;
    h.push({ label: "A", changes: [{ path: "a", before: "2", after: "3" }], mergeKey: "k" });
    expect(h.undoStack.length).toBe(1);
    expect(h.undoStack[0].changes[0]).toEqual({ path: "a", before: "1", after: "3" });
    t = 5000;
    h.push({ label: "B", changes: [{ path: "a", before: "3", after: "4" }], mergeKey: "k" });
    expect(h.undoLabel).toBe("B");
    expect(h.undo().label).toBe("B");
    expect(h.redoLabel).toBe("B");
    expect(h.redo().changes[0].after).toBe("4");
    expect(h.push({ label: "noop", changes: [{ path: "a", before: "x", after: "x" }] })).toBe(false);
    for (const l of ["C", "D", "E"]) h.push({ label: l, changes: [{ path: "b", before: l, after: `${l}!` }] });
    expect(h.labels().undo).toEqual(["E", "D", "C"]);
  });
});

test.describe("global components", () => {
  test("sync replaces every instance on every page", () => {
    const footer = '<footer class="py-4" data-se-global="g-abcd1">Old footer</footer>';
    const page = (h) => `<!DOCTYPE html><html lang="en"><head><title>${h}</title></head><body><main><h1>${h}</h1></main>\n${footer}\n</body></html>`;
    const texts = { "index.html": page("Home"), "about.html": page("About"), "css/x.css": "footer{}", "plain.html": "<h1>No footer</h1>" };
    const master = '<footer class="py-4 bg-dark" data-se-global="g-abcd1">New footer</footer>';
    const changes = syncAllPages(texts, "g-abcd1", master, "index.html");
    expect(changes.map((c) => c.path)).toEqual(["about.html"]);
    expect(changes[0].after).toContain("New footer");
    expect(changes[0].after).toContain('class="py-4 bg-dark"');
    expect(changes[0].after).not.toContain("data-se-id");
    expect(pagesUsing(texts, "g-abcd1")).toEqual(["index.html", "about.html"]);
    const { doc, counter } = work(page("Home"));
    const f = doc.querySelector("footer");
    const keep = f.getAttribute("data-se-id");
    expect(syncDocument(doc, "g-abcd1", master, counter)).toBe(1);
    expect(doc.querySelector("footer").getAttribute("data-se-id")).toBe(keep);
    expect(masterFrom(doc.querySelector("footer"), "g-abcd1")).toBe(master);
  });
});

test.describe("validation, a11y and messages", () => {
  test("custom code snippets", () => {
    expect(validateSnippet('<script src="https://example.com/a.js"></script>').ok).toBe(true);
    expect(validateSnippet("<script>if (a < b && c > d) console.log('<div>')</script>").ok).toBe(true);
    expect(validateSnippet('<meta name="x" content="y"><style>body{}</style>').ok).toBe(true);
    expect(validateSnippet('<script src="http://example.com/a.js"></script>').errors[0]).toMatch(/https/);
    expect(validateSnippet('<script src="//evil.example/a.js"></script>').ok).toBe(false);
    expect(validateSnippet("<div><span></div>", "bodyEnd").ok).toBe(false);
    expect(validateSnippet("<div>", "bodyEnd").errors[0]).toMatch(/not closed/);
    expect(validateSnippet("<object data=x></object>", "bodyEnd").errors[0]).toMatch(/not allowed/);
    expect(validateSnippet('<a href="javascript:alert(1)">x</a>', "bodyEnd").ok).toBe(false);
    expect(validateSnippet('<img src="x.png" onerror="alert(1)">', "bodyEnd").ok).toBe(false);
    expect(validateSnippet("<div>x</div>", "head").errors[0]).toMatch(/does not belong/);
    expect(validateSnippet("x".repeat(20001)).ok).toBe(false);
  });

  test("blocks files", () => {
    expect(validateBlocksFile({ format: "site-editor-blocks", version: 1, blocks: [{ name: "Hero", category: "Mine", html: "<section>x</section>" }] }).ok).toBe(true);
    expect(validateBlocksFile([]).ok).toBe(false);
    expect(validateBlocksFile({ format: "other", version: 1, blocks: [] }).errors[0]).toMatch(/format/);
    expect(validateBlocksFile({ format: "site-editor-blocks", version: 2, blocks: [] }).errors[0]).toMatch(/version/);
    const r = validateBlocksFile({ format: "site-editor-blocks", version: 1, blocks: [{ name: "", html: "<p>x</p>" }, { name: "ok", html: "no tags" }, { name: "fine", html: "<p>y</p>" }] });
    expect(r.blocks.length).toBe(1);
    expect(r.errors.length).toBe(2);
  });

  test("accessibility checks", () => {
    const { doc } = work(`<!DOCTYPE html><html><head></head><body><main><h2>Start</h2><h4>Skip</h4><img src="a.png"><a href="x"></a>
      <button><svg></svg></button><input id="n"><label for="m">M</label><input id="m"><label>Wrapped <input></label><h1>A</h1><h1>B</h1></main></body></html>`);
    const issues = checkDocument(doc);
    const rules = issues.map((i) => i.rule);
    for (const r of ["lang", "title", "alt", "empty-link", "empty-button", "label", "heading-order", "h1"]) expect(rules, r).toContain(r);
    expect(issues.filter((i) => i.rule === "label").length).toBe(1);
    expect(issues.find((i) => i.rule === "alt").id).toMatch(/^e\d+$/);
    const c = contrastIssues([{ id: "e1", color: "rgb(119, 119, 119)", background: "rgb(255, 255, 255)", fontSize: 16, bold: false }, { id: "e2", color: "#777", background: "#fff", fontSize: 32, bold: false }, { id: "e3", color: "#000", background: null, fontSize: 16, bold: false }]);
    expect(c.map((x) => x.id)).toEqual(["e1"]);
  });

  test("agent messages are validated strictly", () => {
    const tok = "abc123";
    expect(validateAgentMessage({ type: "ready" }, tok)).toEqual({ type: "ready" });
    expect(validateAgentMessage({ type: "select", token: tok, id: "e12", mod: { shift: true, ctrl: false, meta: false, alt: false } }, tok)).toBeTruthy();
    expect(validateAgentMessage({ type: "select", token: "wrong", id: "e12" }, tok)).toBeNull();
    expect(validateAgentMessage({ type: "select", token: tok, id: "e12", extra: 1 }, tok)).toBeNull();
    expect(validateAgentMessage({ type: "select", token: tok, id: "<img>" }, tok)).toBeNull();
    expect(validateAgentMessage({ type: "console", token: tok, level: "error", text: "x".repeat(5000) }, tok)).toBeNull();
    expect(validateAgentMessage({ type: "console", token: tok, level: "fatal", text: "x" }, tok)).toBeNull();
    expect(validateAgentMessage({ type: "console", token: tok, level: "warn", text: "x", file: "js/a.js", line: 3 }, tok)).toBeTruthy();
    expect(validateAgentMessage({ type: "eval", token: tok }, tok)).toBeNull();
    expect(validateAgentMessage({ type: "rects", token: tok, rects: [{ id: "e1", x: 0, y: 0, w: 10, h: Number.NaN }] }, tok)).toBeNull();
    expect(validateAgentMessage(null, tok)).toBeNull();
    expect(validateAgentMessage({ type: "__proto__", token: tok }, tok)).toBeNull();
  });
});

test.describe("build", () => {
  const project = () => {
    const p = blankProject("Build test");
    p.files["about.html"] = { text: '<!DOCTYPE html><html><head><title>About</title><link rel="stylesheet" href="css/style.css"></head><body><main><h1 data-se-label="Title" data-anim="fade-up" data-anim-trigger="scroll" style="--anim-duration: 900ms">About</h1><div data-bp-md="display: grid; grid-template-columns: 1fr 1fr" data-se-id="e9">x</div><img src="assets/a.png" alt=""></main></body></html>' };
    p.files["assets/a.png"] = { data: new Uint8Array([0x89, 0x50, 0x4e, 0x47]), mime: "image/png" };
    p.files["blog/post.html"] = { text: '<!DOCTYPE html><html><head><title>Post</title><link rel="stylesheet" href="../css/style.css"></head><body><h1>Post</h1><a href="../about.html">About</a><script>console.log(1)</script></body></html>' };
    p.files["css/style.css"] = { text: "body { background: url('../assets/a.png') }" };
    p.settings.defaults.author = "Ada";
    p.settings.inject.project.head = '<meta name="x-custom" content="1">';
    return p;
  };

  test("export pages get deps, theme, meta defaults and no editor attributes", () => {
    const p = project();
    const entries = exportEntries(p, { "vendor/bootstrap/bootstrap.min.css": new Uint8Array([1]), "vendor/bootstrap/bootstrap.bundle.min.js": new Uint8Array([2]), "vendor/bootstrap/LICENSE": new Uint8Array([3]) });
    const paths = entries.map((e) => e.path);
    for (const want of ["index.html", "about.html", "blog/post.html", "css/style.css", "assets/a.png", GEN.theme, GEN.animations, GEN.animate, GEN.responsive, "vendor/bootstrap/bootstrap.min.css", "vendor/bootstrap/LICENSE", "README.txt"]) expect(paths, want).toContain(want);
    const about = entries.find((e) => e.path === "about.html").data;
    expect(about).not.toMatch(/data-se-/);
    expect(about).not.toMatch(/data-bp-/);
    expect(about).toContain('<link rel="stylesheet" href="vendor/bootstrap/bootstrap.min.css">');
    expect(about).toContain('<meta name="author" content="Ada">');
    expect(about).toContain('<meta name="x-custom" content="1">');
    expect(about).toMatch(/class="r-[a-z0-9]+"/);
    expect(about).toContain('<script src="js/generated/animate.js"></script>');
    expect(about.indexOf("bootstrap.min.css")).toBeLessThan(about.indexOf("css/style.css"));
    const post = entries.find((e) => e.path === "blog/post.html").data;
    expect(post).toContain('href="../vendor/bootstrap/bootstrap.min.css"');
    expect(post).toContain('src="../vendor/bootstrap/bootstrap.bundle.min.js"');
    expect(post).not.toContain("animate.js");
    const readme = entries.find((e) => e.path === "README.txt").data;
    expect(readme).toContain("Bootstrap 5.3.9");
    expect(readme).toContain("MIT licence");
    expect(vendorNeeds(p)).toEqual(["vendor/bootstrap/bootstrap.min.css", "vendor/bootstrap/bootstrap.bundle.min.js", "vendor/bootstrap/LICENSE"]);
    p.settings.deps = [{ id: "bootstrap-css", mode: "cdn" }, { id: "chartjs", mode: "cdn" }];
    const cdn = exportEntries(p, {});
    const idx = cdn.find((e) => e.path === "index.html").data;
    expect(idx).toContain(`<link rel="stylesheet" href="${CATALOG[0].url}" integrity="${CATALOG[0].integrity}" crossorigin="anonymous">`);
    expect(idx).toContain(`integrity="${CATALOG.find((c) => c.id === "chartjs").integrity}" crossorigin="anonymous"`);
    expect(cdn.some((e) => e.path.startsWith("vendor/"))).toBe(false);
  });

  test("preview pages use tokens for project files and strip scripts in design mode", () => {
    const p = project();
    const gen = generatedFiles(p);
    const run = buildPage(p, "blog/post.html", { target: "run", generated: gen }).html;
    expect(run).toContain('href="se-file:css/style.css"');
    expect(run).toContain('href="vendor/bootstrap/bootstrap.min.css"');
    expect(run).toContain("<script>console.log(1)</script>");
    expect(run).toContain('data-se-page="about.html"');
    const design = buildPage(p, "about.html", { target: "design", generated: gen }).html;
    expect(design).toContain('data-se-id="e9"');
    expect(design).not.toContain("data-se-label");
    expect(design).not.toContain("x-custom");
    expect(buildPage(p, "blog/post.html", { target: "design", generated: gen }).html).not.toContain("<script>console.log");
    expect(rewriteCssUrls("a{background:url(../assets/a.png)} b{background:url(https://x.example/y.png)}", "css/style.css", p, gen)).toBe('a{background:url("se-file:assets/a.png")} b{background:url(https://x.example/y.png)}');
    expect(previewRef("../../../etc/passwd", "index.html", p, gen)).toBe("se-missing:outside");
    expect(previewRef("nope.png", "index.html", p, gen)).toBe("se-missing:nope.png");
    // Root-relative references from a nested page resolve from the project root.
    expect(previewRef("/css/style.css", "blog/post.html", p, gen)).toBe("se-file:css/style.css");
    // Tokens keep every allowed path character: spaces and brackets are percent-encoded
    // (each segment, so "/" stays readable) and the sandboxed agent decodes them again.
    p.files["assets/my image (1).png"] = { data: new Uint8Array([1]), mime: "image/png" };
    expect(previewRef("../assets/my%20image%20(1).png", "blog/post.html", p, gen)).toBe("se-file:assets/my%20image%20%281%29.png");
    expect(previewRef("assets/no such (2).png", "index.html", p, gen)).toBe("se-missing:assets/no%20such%20%282%29.png");
    delete p.files["assets/my image (1).png"];
    p.settings.inject.preview = false;
    expect(buildPage(p, "index.html", { target: "run", generated: gen, injectEnabled: false }).html).not.toContain("x-custom");
  });
});
