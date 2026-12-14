// Unit tests (no browser) for templates and blocks: every template page parses and is
// accessible (lang, title, description, one h1, alt text, landmarks, skip link, AA contrast
// for the brand colour); every block inserts cleanly; snapping and alignment maths.
import { expect, test } from "@playwright/test";
import { parseDocument } from "../js/core/dom.js";
import { assignIds, elementsOf, serializeDocument } from "../js/core/html.js";
import { TEMPLATES } from "../js/core/templates/index.js";
import { BLOCKS, rootTag } from "../js/core/blocks.js";
import { checkDocument } from "../js/core/a11y.js";
import { readMeta } from "../js/core/meta.js";
import { contrastRatio, tint } from "../js/core/contrast.js";
import { insertHTML } from "../js/core/model.js";
import { createProject, validateProject, listPages } from "../js/core/project.js";
import { exportEntries, buildPage, generatedFiles } from "../js/core/build.js";
import { syncAllPages } from "../js/core/globals.js";
import { alignRects, distributeRects, snapRect, snapSize } from "../js/core/snap.js";
import { BREAKPOINTS } from "../js/core/css-gen.js";

const ALLOWED_PAGE_WARNINGS = new Set();

test.describe("templates", () => {
  test("there are at least 14 templates with unique ids and the required kinds", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(14);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const want of ["saas", "portfolio", "blog", "restaurant", "agency", "resume", "event", "shop", "docs", "comingsoon", "photography", "nonprofit", "realestate", "app"]) {
      expect(TEMPLATES.map((t) => t.id)).toContain(want);
    }
    expect(TEMPLATES.filter((t) => t.pages.length > 1).length).toBeGreaterThanOrEqual(13);
  });

  for (const t of TEMPLATES) {
    test(`template ${t.id} is valid and accessible`, () => {
      const project = createProject({ name: t.name, files: t.files, settings: t.settings, template: t.id });
      const v = validateProject(structuredClone(project));
      expect(v.ok, v.problems.join("; ")).toBe(true);
      expect(v.problems).toEqual([]);
      for (const path of t.pages) {
        const doc = parseDocument(t.files[path]);
        assignIds(doc.body, { next: 0 });
        const meta = readMeta(doc);
        expect(meta.lang, path).toBe("en");
        expect(meta.title.length, `${path} title`).toBeGreaterThan(5);
        expect(meta.description.length, `${path} description`).toBeGreaterThan(30);
        const h1 = doc.querySelectorAll("h1");
        expect(h1.length, `${path} h1 count`).toBe(1);
        for (const img of doc.querySelectorAll("img")) expect(img.hasAttribute("alt"), `${path} img ${img.getAttribute("src")}`).toBe(true);
        expect(doc.querySelector("main#main"), `${path} main`).toBeTruthy();
        expect(doc.querySelector("footer"), `${path} footer`).toBeTruthy();
        expect(doc.querySelector('a[href="#main"]'), `${path} skip link`).toBeTruthy();
        const issues = checkDocument(doc).filter((i) => !ALLOWED_PAGE_WARNINGS.has(i.rule));
        expect(issues, `${path}: ${issues.map((i) => i.message).join(" | ")}`).toEqual([]);
        // Every local reference resolves to a file of the template.
        for (const el of elementsOf(doc, true)) {
          for (const attr of ["src", "href"]) {
            const v2 = el.getAttribute(attr);
            if (!v2 || /^(https?:|mailto:|tel:|#|data:)/.test(v2)) continue;
            const file = v2.split("#")[0];
            expect(Object.keys(t.files), `${path} -> ${v2}`).toContain(file);
          }
        }
      }
      // Brand colour reaches AA for links and white-on-primary text.
      const vars = t.settings.vars;
      const p = vars.colors.primary;
      if (vars.theme === "dark") {
        expect(contrastRatio(tint(p, 0.4), vars.dark.bodyBg), `${t.id} dark link contrast`).toBeGreaterThanOrEqual(4.5);
      } else {
        expect(contrastRatio(p, vars.light.bodyBg), `${t.id} link contrast`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p, "#ffffff"), `${t.id} white on primary`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrastRatio(vars.light.bodyColor, vars.light.bodyBg)).toBeGreaterThanOrEqual(7);
      // The footer is a global component used by every page.
      const gids = Object.keys(t.settings.globals);
      expect(gids.length).toBe(1);
      for (const path of t.pages) expect(t.files[path]).toContain(`data-se-global="${gids[0]}"`);
      // SVG assets are real SVG with a title.
      for (const [path, svg] of Object.entries(t.files)) {
        if (path.endsWith(".svg")) {
          expect(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\""), path).toBe(true);
          expect(svg).toContain("<title>");
          expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
        }
      }
      // It exports.
      const entries = exportEntries(v.project, { "vendor/bootstrap/bootstrap.min.css": new Uint8Array(1), "vendor/bootstrap/bootstrap.bundle.min.js": new Uint8Array(1), "vendor/bootstrap/LICENSE": new Uint8Array(1) });
      expect(entries.filter((e) => e.path.endsWith(".html")).length).toBe(t.pages.length);
      for (const e of entries) if (typeof e.data === "string") expect(e.data, e.path).not.toMatch(/data-se-/);
    });
  }

  test("a footer edit syncs to every page of a template", () => {
    const t = TEMPLATES.find((x) => x.id === "saas");
    const gid = Object.keys(t.settings.globals)[0];
    const master = `<footer data-se-global="${gid}"><p>Changed footer</p></footer>`;
    const texts = Object.fromEntries(t.pages.map((p) => [p, t.files[p]]));
    const changes = syncAllPages(texts, gid, master);
    expect(changes.length).toBe(t.pages.length);
    for (const c of changes) expect(c.after).toContain("<p>Changed footer</p>");
  });
});

test.describe("blocks", () => {
  test("every block parses and inserts into a page body", () => {
    expect(BLOCKS.length).toBeGreaterThanOrEqual(45);
    const ids = new Set();
    for (const b of BLOCKS) {
      expect(ids.has(b.id), b.id).toBe(false);
      ids.add(b.id);
      const doc = parseDocument("<!DOCTYPE html><html lang=\"en\"><head><title>x</title></head><body><main></main></body></html>");
      const counter = { next: 0 };
      assignIds(doc.body, counter);
      const main = doc.querySelector("main").getAttribute("data-se-id");
      const target = ["li"].includes(rootTag(b.html)) ? null : main;
      if (!target) continue;
      const out = insertHTML(doc, b.html, target, "inside", counter);
      expect(out.length, b.id).toBeGreaterThan(0);
      for (const img of doc.querySelectorAll("img")) expect(img.hasAttribute("alt"), `${b.id} alt`).toBe(true);
      expect(serializeDocument(doc, { strip: "ids" })).not.toContain("data-se-id");
    }
    for (const want of ["navbar", "navbar-dark", "hero-centered", "hero-split", "features", "pricing", "testimonials", "faq", "team", "gallery", "stats", "cta", "contact", "footer", "cards", "tabs", "carousel", "modal", "alert", "badges", "breadcrumb", "map", "video", "table", "h1", "h6", "p", "lead", "blockquote", "ul", "link", "button", "image", "icon", "hr", "spacer", "container", "row2", "section", "custom"]) {
      expect(ids.has(want), want).toBe(true);
    }
    expect(rootTag("<!-- x --><section>")).toBe("section");
  });

  test("the video block uses a click-to-load facade on youtube-nocookie", () => {
    const b = BLOCKS.find((x) => x.id === "video");
    expect(b.html).not.toContain("<iframe");
    const p = createProject({ name: "v", files: { "index.html": `<!DOCTYPE html><html lang="en"><head><title>v</title></head><body><main>${b.html.replace('data-youtube=""', 'data-youtube="abcdefghijk"')}</main></body></html>` } });
    const gen = generatedFiles(p);
    expect(gen["js/generated/video.js"]).toContain("https://www.youtube-nocookie.com/embed/");
    expect(buildPage(p, "index.html", { generated: gen }).html).toContain('<script src="js/generated/video.js"></script>');
  });
});

test.describe("snapping and alignment", () => {
  const container = { x: 0, y: 0, w: 400, h: 300 };
  test("snaps to container edges, centres and siblings", () => {
    const s = snapRect({ x: 3, y: 50, w: 100, h: 40 }, { container, threshold: 6 });
    expect(s.x).toBe(0);
    expect(s.guides[0]).toMatchObject({ axis: "x", pos: 0 });
    const c = snapRect({ x: 148, y: 128, w: 100, h: 40 }, { container, threshold: 6 });
    expect(c.x).toBe(150); // centre 200
    expect(c.y).toBe(130); // centre 150
    const sib = snapRect({ x: 205, y: 13, w: 50, h: 50 }, { container, siblings: [{ x: 100, y: 10, w: 100, h: 50 }], threshold: 6 });
    expect(sib.x).toBe(200); // left edge to sibling's right edge
    expect(sib.y).toBe(10);
    const grid = snapRect({ x: 37, y: 77, w: 10, h: 10 }, { container, siblings: [], threshold: 2, grid: 16 });
    expect([grid.x, grid.y]).toEqual([32, 80]);
    expect(snapRect({ x: 3, y: 3, w: 1, h: 1 }, { container, snap: false })).toEqual({ x: 3, y: 3, guides: [] });
    expect(snapSize({ x: 10, y: 10, w: 386, h: 100 }, { container, threshold: 6 }).w).toBe(390);
  });

  test("align and distribute", () => {
    const rects = [{ x: 10, y: 0, w: 50, h: 10 }, { x: 100, y: 40, w: 20, h: 10 }, { x: 300, y: 80, w: 30, h: 10 }];
    expect(alignRects(rects, "left").map((r) => r.x)).toEqual([10, 10, 10]);
    expect(alignRects(rects, "right").map((r) => r.x)).toEqual([280, 310, 300]);
    expect(alignRects(rects, "middle").map((r) => r.y)).toEqual([40, 40, 40]);
    const d = distributeRects(rects, "horizontal");
    expect(d.map((r) => r.x)).toEqual([10, 170, 300]);
    expect(() => alignRects(rects, "diagonal")).toThrow();
    expect(BREAKPOINTS.md).toBe(768);
  });
});
