// Unit tests (Node, no browser) for checks.js, with HTML fixtures parsed by
// tests/mini-dom.mjs.
import { expect, test } from "@playwright/test";
import {
  CHECKS,
  DOCUMENT_CHECKS,
  LANG_RE,
  checkBackLink,
  checkCsp,
  checkHttp,
  checkLang,
  checkManifestEntry,
  checkTitle,
  checkViewport,
  clip,
  normalizePageUrl,
  parseCsp,
  parseViewport,
} from "../checks.js";
import { validateEntry } from "../manifest.js";
import { DASHBOARD_URL, FIXTURES, PAGE_URL, page } from "./fixtures.mjs";
import { decodeEntities, parseHTML, tokenize } from "./mini-dom.mjs";

const ctx = { pageUrl: PAGE_URL, dashboardUrl: DASHBOARD_URL };
const runAll = (html) => Object.fromEntries(DOCUMENT_CHECKS.map(([id, fn]) => [id, fn(parseHTML(html), ctx)]));

test.describe("test parser (mini-dom)", () => {
  test("builds html/head/body like the HTML parser", () => {
    const doc = parseHTML(page());
    expect(doc.doctype).toEqual({ name: "html" });
    expect(doc.documentElement.localName).toBe("html");
    expect(doc.documentElement.getAttribute("lang")).toBe("en");
    expect(doc.head.children.map((el) => el.localName)).toEqual(["meta", "meta", "meta", "title", "link", "link", "script"]);
    expect(doc.body.getElementsByTagName("a")).toHaveLength(1);
    expect(doc.getElementsByTagName("a")[0].textContent).toBe("← Dashboard");
  });

  test("creates the implied elements for a fragment", () => {
    const doc = parseHTML("<title>t</title><p>hello");
    expect(doc.head.children.map((el) => el.localName)).toEqual(["title"]);
    expect(doc.body.textContent).toBe("hello");
  });

  test("non-blank text in <head> starts the body", () => {
    const doc = parseHTML("<html><head><meta charset=utf-8>text<meta name=x></head><body></body></html>");
    expect(doc.head.getElementsByTagName("meta")).toHaveLength(1);
    expect(doc.body.getElementsByTagName("meta")).toHaveLength(1);
    expect(doc.body.textContent).toBe("text");
  });

  test("head-only elements after </head> still go into <head>", () => {
    const doc = parseHTML("<head></head> <meta name=late><title>T</title><body><p>x</p></body>");
    expect(doc.head.children.map((el) => el.localName)).toEqual(["meta", "title"]);
    expect(doc.getElementsByTagName("title")[0].textContent).toBe("T");
  });

  test("script and style are raw text, title is text with references", () => {
    const doc = parseHTML(`<script>if (a < b && "</p>") {}</script><style>a > b {}</style><title>&lt;b&gt; &amp; <i>x</i></title>`);
    expect(doc.getElementsByTagName("script")[0].textContent).toBe(`if (a < b && "</p>") {}`);
    expect(doc.getElementsByTagName("style")[0].textContent).toBe("a > b {}");
    expect(doc.getElementsByTagName("title")[0].textContent).toBe("<b> & <i>x</i>");
    expect(doc.getElementsByTagName("i")).toHaveLength(0);
  });

  test("attributes: lowercase names, quotes, booleans, first one wins", () => {
    const [token] = tokenize(`<A HREF='x' data-v="1 &amp; 2" hidden href="y" n=bare />`);
    expect(token).toMatchObject({ type: "start", name: "a", selfClosing: true });
    expect(token.attrs).toEqual([["href", "x"], ["data-v", "1 & 2"], ["hidden", ""], ["href", "y"], ["n", "bare"]]);
    // As in HTML, a "/" right after an unquoted value belongs to the value.
    expect(tokenize("<a n=bare/>")[0].attrs).toEqual([["n", "bare/"]]);
    const el = parseHTML(`<a HREF='x' href="y">`).getElementsByTagName("a")[0];
    expect(el.getAttribute("href")).toBe("x");
    expect(el.getAttribute("missing")).toBeNull();
  });

  test("character references", () => {
    expect(decodeEntities("&amp;&lt;&gt;&quot;&#39;&#x41;&#66;&larr;&nbsp;")).toBe("&<>\"'AB← ");
    expect(decodeEntities("&unknown; &AMP; &#0;")).toBe("&unknown; &AMP; �");
  });

  test("comments and void elements", () => {
    const doc = parseHTML("<body><!-- <a href='../../'>x</a> --><img src=a><br><p>after</p></body>");
    expect(doc.getElementsByTagName("a")).toHaveLength(0);
    expect(doc.body.children.map((el) => el.localName)).toEqual(["img", "br", "p"]);
  });
});

test.describe("check list", () => {
  test("seven checks with unique ids, five of them read the document", () => {
    expect(CHECKS.map((c) => c.id)).toEqual(["manifest", "http", "csp", "title", "lang", "viewport", "back-link"]);
    expect(DOCUMENT_CHECKS.map(([id]) => id)).toEqual(["csp", "title", "lang", "viewport", "back-link"]);
    expect(Object.isFrozen(CHECKS)).toBe(true);
  });
});

test.describe("fixtures", () => {
  for (const fixture of FIXTURES) {
    test(fixture.name, () => {
      const results = runAll(fixture.html);
      const verdicts = Object.fromEntries(Object.entries(results).map(([id, r]) => [id, r.pass]));
      expect(verdicts).toEqual(fixture.expect);
      for (const [id, pattern] of Object.entries(fixture.detail ?? {})) expect(results[id].detail).toMatch(pattern);
      for (const result of Object.values(results)) {
        expect(typeof result.detail).toBe("string");
        expect(result.detail).not.toMatch(/[\n\r]/);
      }
    });
  }
});

test.describe("checkCsp", () => {
  test("reports the default-src it found", () => {
    expect(checkCsp(parseHTML(page()))).toEqual({ pass: true, detail: "default-src 'self'" });
  });

  test("uses the first CSP meta in <head>", () => {
    const html = page({ csp: `<meta http-equiv="Content-Security-Policy" content="default-src *"><meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'">` });
    expect(checkCsp(parseHTML(html))).toEqual({ pass: true, detail: "default-src *" });
  });

  test("parseCsp lowercases, trims and ignores repeats and junk", () => {
    const policy = parseCsp("  Default-Src 'SELF'  https://a.test ;; script-src 'self'; script-src *; b@d x; img-src");
    expect([...policy.keys()]).toEqual(["default-src", "script-src", "img-src"]);
    expect(policy.get("default-src")).toEqual(["'self'", "https://a.test"]);
    expect(policy.get("script-src")).toEqual(["'self'"]);
    expect(policy.get("img-src")).toEqual([]);
    expect(parseCsp(undefined).size).toBe(0);
  });
});

test.describe("checkTitle", () => {
  test("long titles are clipped in the detail", () => {
    const result = checkTitle(parseHTML(page({ title: `<title>${"x".repeat(100)}</title>` })));
    expect(result.pass).toBe(true);
    expect(result.detail.length).toBeLessThanOrEqual(62);
    expect(result.detail).toContain("…");
  });
});

test.describe("checkLang", () => {
  test("language tag pattern", () => {
    for (const ok of ["en", "sv", "EN", "en-GB", "zh-Hant-TW", "de-CH-1996", "haw"]) expect(LANG_RE.test(ok), ok).toBe(true);
    for (const bad of ["", "e", "en_US", "en-", "-en", "en--GB", "english language", "123", "en-toolongsubtag"]) expect(LANG_RE.test(bad), bad).toBe(false);
  });

  test("a lang attribute with no value reads as empty", () => {
    expect(checkLang(parseHTML("<html lang><title>t</title>"))).toEqual({ pass: false, detail: "<html lang> is empty" });
  });
});

test.describe("checkViewport", () => {
  test("parseViewport splits on commas and semicolons", () => {
    expect([...parseViewport("width=device-width, Initial-Scale = 1 ;user-scalable=NO, flag")]).toEqual([
      ["width", "device-width"],
      ["initial-scale", "1"],
      ["user-scalable", "no"],
      ["flag", ""],
    ]);
  });

  test("an unparsable maximum-scale does not fail the check", () => {
    const html = page({ viewport: `<meta name="viewport" content="width=device-width, maximum-scale=yes">` });
    expect(checkViewport(parseHTML(html)).pass).toBe(true);
  });
});

test.describe("checkBackLink", () => {
  test("relative links resolve against the fetched page, not this one", () => {
    const doc = parseHTML(page());
    expect(checkBackLink(doc, ctx).pass).toBe(true);
    // The same page fetched from a deeper URL has a back link to /sites/, not the dashboard.
    expect(checkBackLink(doc, { pageUrl: "http://example.test/sites/demo/deep/", dashboardUrl: DASHBOARD_URL }).pass).toBe(false);
  });

  test("works when the repository is served from a subpath", () => {
    const sub = { pageUrl: "https://example.github.io/repo/sites/demo/", dashboardUrl: "https://example.github.io/repo/" };
    expect(checkBackLink(parseHTML(page()), sub).pass).toBe(true);
    // A root-relative link breaks there: it points at the host's root.
    expect(checkBackLink(parseHTML(page({ body: `<a href="/">Dashboard</a>` })), sub)).toEqual({ pass: false, detail: "no link to the dashboard (/repo/)" });
  });

  test("reports the href and link text", () => {
    expect(checkBackLink(parseHTML(page()), ctx)).toEqual({ pass: true, detail: 'href="../../" ("← Dashboard")' });
  });

  test("an unusable <base href> is ignored", () => {
    const html = page({ afterTitle: `<base href="http://[bad">` });
    expect(checkBackLink(parseHTML(html), ctx).pass).toBe(true);
  });

  test("normalizePageUrl drops index.html, query and fragment", () => {
    expect(normalizePageUrl("http://a.test/x/index.html?q=1#f")).toBe("http://a.test/x/");
    expect(normalizePageUrl("http://a.test/x/INDEX.HTML")).toBe("http://a.test/x/");
    expect(normalizePageUrl("http://a.test/x/other.html")).toBe("http://a.test/x/other.html");
  });
});

test.describe("checkHttp", () => {
  test("passes only for 200 with HTML or no content type", () => {
    expect(checkHttp({ status: 200, contentType: "text/html; charset=utf-8" })).toEqual({ pass: true, detail: "HTTP 200, text/html" });
    expect(checkHttp({ status: 200, contentType: "TEXT/HTML" }).pass).toBe(true);
    expect(checkHttp({ status: 200, contentType: "application/xhtml+xml" }).pass).toBe(true);
    expect(checkHttp({ status: 200 })).toEqual({ pass: true, detail: "HTTP 200" });
    expect(checkHttp({ status: 404, contentType: "text/html" })).toEqual({ pass: false, detail: "HTTP 404" });
    expect(checkHttp({ status: 500 })).toEqual({ pass: false, detail: "HTTP 500" });
    expect(checkHttp({ status: 204 }).pass).toBe(false);
    expect(checkHttp({ status: 200, contentType: "application/json" })).toEqual({ pass: false, detail: "HTTP 200 but content type application/json" });
    expect(checkHttp({ status: undefined })).toEqual({ pass: false, detail: "HTTP error" });
  });
});

test.describe("checkManifestEntry", () => {
  test("wraps the entry validation", () => {
    const good = { slug: "a", path: "sites/a/", title: "A", description: "", status: "done", tags: [], created: "2026-01-01" };
    expect(checkManifestEntry(validateEntry(good)).pass).toBe(true);
    const bad = checkManifestEntry(validateEntry({ ...good, status: "finished", created: "2026-02-30" }));
    expect(bad.pass).toBe(false);
    expect(bad.detail).toContain("'status' must be one of");
    expect(bad.detail).toContain("'created' must be a real date");
    expect(checkManifestEntry(undefined)).toEqual({ pass: false, detail: "not validated" });
  });
});

test.describe("clip", () => {
  test("one line, no control characters, bounded", () => {
    expect(clip("  a\n\tb\u0000c  ")).toBe("a b c");
    expect(clip("x".repeat(70), 10)).toBe(`${"x".repeat(9)}…`);
    expect(clip(null)).toBe("");
  });
});
