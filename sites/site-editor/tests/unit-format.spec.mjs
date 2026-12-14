// Unit tests (no browser) for the formatter wrapper around the vendored js-beautify build,
// and for the completion data (Bootstrap classes, breakpoints).
import { expect, test } from "@playwright/test";
import "../vendor/js-beautify/beautifier.min.js";
import { formatText, formatterFor } from "../js/core/format.js";
import { BOOTSTRAP_CLASSES, CSS_PROPERTIES, DESIGN_VARS, classBreakpoint } from "../js/core/completions.js";
import { parseDocument } from "../js/core/dom.js";
import { serializeDocument } from "../js/core/html.js";

test.describe("formatter", () => {
  test("formats CSS, JS and HTML with two-space indentation", () => {
    expect(formatterFor("a/b.css")).toBe("css");
    expect(formatterFor("x.svg")).toBeNull();
    expect(formatText("a.css", "body{color:red;margin:0}")).toBe("body {\n  color: red;\n  margin: 0\n}\n");
    expect(formatText("a.js", "function a(){return 1}")).toBe("function a() {\n  return 1\n}\n");
    const html = formatText("index.html", '<!DOCTYPE html><html lang="en"><head><title>x</title></head><body><main><h1>Hi</h1><p>Text</p></main></body></html>');
    expect(html).toContain("\n  <main>\n    <h1>Hi</h1>\n    <p>Text</p>\n  </main>\n");
    // Formatting keeps the document's meaning: same text content after re-parsing.
    const before = parseDocument("<main><h1>Hi</h1><p>Text <b>bold</b></p></main>");
    const after = parseDocument(formatText("x.html", serializeDocument(before)));
    expect(after.querySelector("p").textContent).toBe("Text bold");
    expect(formatText("notes.txt", "  keep  ")).toBe("  keep  ");
    expect(() => formatText("a.css", "x", null)).toThrow(/not loaded/);
  });
});

test.describe("completions", () => {
  test("Bootstrap classes, CSS properties and design variables", () => {
    for (const c of ["container", "row", "col-md-6", "p-lg-3", "d-sm-none", "text-md-center", "btn-outline-primary", "navbar-expand-lg", "g-4", "visually-hidden-focusable"]) {
      expect(BOOTSTRAP_CLASSES, c).toContain(c);
    }
    expect(new Set(BOOTSTRAP_CLASSES).size).toBe(BOOTSTRAP_CLASSES.length);
    expect(CSS_PROPERTIES).toContain("grid-template-columns");
    expect(DESIGN_VARS).toContain("--bs-primary");
  });

  test("tells which breakpoint a class applies from", () => {
    expect(classBreakpoint("col-md-6")).toEqual({ bp: "md", base: "col-6" });
    expect(classBreakpoint("p-xxl-0")).toEqual({ bp: "xxl", base: "p-0" });
    expect(classBreakpoint("navbar-expand-lg")).toEqual({ bp: "lg", base: "navbar-expand" });
    expect(classBreakpoint("container-sm")).toEqual({ bp: "sm", base: "container" });
    for (const c of ["shadow-lg", "btn-lg", "rounded-pill", "fs-1", "d-none", "form-control-sm"]) expect(classBreakpoint(c).bp, c).toBeNull();
  });
});
