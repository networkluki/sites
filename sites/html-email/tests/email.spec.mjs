// Unit tests for the CSS inliner and the template builders, and end-to-end tests for the
// preview page (width and colour-scheme toggles, source views, copy, narrow phones).
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { computeStyle, escapeText, h, inline, parseCss, parseSelector, raw, render } from "../inliner.js";
import { COLORS, CONTENT, MAX_WIDTH, SOURCE_CSS, TEXT_WIDTH, buildEmail, buildPlainText, wrap } from "../email-template.js";

const URL = "/sites/html-email/";
const EMAIL_FILE = new globalThis.URL("../email.html", import.meta.url);
const TEXT_FILE = new globalThis.URL("../email.txt", import.meta.url);
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

// Body of the email: everything between <body ...> and </body>.
const bodyOf = (html) => html.slice(html.indexOf("<body"), html.indexOf("</body>"));
// All start tags of the email body except the Outlook conditional comments.
const startTags = (html) => Array.from(bodyOf(html).replace(/<!--[\s\S]*?-->/g, "").matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/g), (m) => ({ tag: m[1], attrs: m[2] }));

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test.describe("inliner", () => {
  test("parses rules, selector lists and keeps @media blocks for the head", () => {
    const { rules, media } = parseCss(`
      /* comment { not a rule } */
      p, .lead { color: red; margin:0 }
      td.cell { padding: 4px }
      @media only screen and (max-width: 600px) { .lead { color: blue !important; } }
    `);
    expect(rules.map((r) => r.selector)).toEqual(["p", ".lead", "td.cell"]);
    expect(rules[0].declarations).toEqual([["color", "red"], ["margin", "0"]]);
    expect(media).toHaveLength(1);
    expect(media[0]).toMatch(/^@media only screen and \(max-width: 600px\)/);
    expect(parseSelector("td.a.b").specificity).toBeGreaterThan(parseSelector(".a").specificity);
  });

  test("refuses selectors and values it cannot inline safely", () => {
    for (const css of ["td p { color: red }", "a:hover { color: red }", "#id { color: red }", "[x] { color: red }", "@import url(x.css);{}", "p { color }"]) {
      expect(() => parseCss(css), css).toThrow();
    }
    expect(() => parseCss("p { background: url(https://example.com/x.png) }")).toThrow(/unsafe/);
    expect(() => parseCss('p { font-family: "Segoe UI" }')).toThrow(/unsafe/);
    expect(() => parseCss("p { color: red; }")).not.toThrow();
  });

  test("orders declarations by specificity and lets the element's own style win", () => {
    const { rules } = parseCss("p.lead { color: green } .lead { color: blue; font-size: 18px } p { color: red; margin: 0 }");
    const node = h("p", { class: "lead", style: "margin: 4px" }, "x");
    // p.lead (more specific) beats .lead for color; the inline margin beats both.
    expect(computeStyle(rules, node)).toBe("font-size:18px;color:green;margin:4px");
    const plain = h("p", {}, "x");
    expect(computeStyle(rules, plain)).toBe("color:red;margin:0");
  });

  test("inlines a tree, keeps only the classes media queries need, and escapes text", () => {
    const tree = h("div", { class: "box keep" }, h("p", { class: "lead" }, "<script>alert(1)</script> & more"), raw("<!--[if mso]>x<![endif]-->"));
    const out = render(inline(tree, ".box { padding: 8px } .lead { color: #123456 }", { keepClasses: ["keep"] }));
    expect(out).toBe('<div class="keep" style="padding:8px"><p style="color:#123456">&lt;script&gt;alert(1)&lt;/script&gt; &amp; more</p><!--[if mso]>x<![endif]--></div>');
    expect(escapeText("<b>")).toBe("&lt;b&gt;");
    expect(() => render(h("a", { onclick: "x()" }, "x"))).toThrow(/refusing/);
    expect(render(h("a", { href: 'x" onmouseover="y' }, "t"))).toBe('<a href="x&quot; onmouseover=&quot;y">t</a>');
    expect(() => render(h("style", {}, "p{}</style><script>"))).toThrow();
  });
});

test.describe("template", () => {
  const html = buildEmail();

  test("the committed email.html and email.txt match the builders", async () => {
    // Regenerate with: node sites/html-email/build-email.mjs
    expect(await readFile(EMAIL_FILE, "utf8")).toBe(html);
    expect(await readFile(TEXT_FILE, "utf8")).toBe(buildPlainText());
  });

  test("is a complete document with preheader first and no script", () => {
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toMatch(/<html lang="en"/);
    expect(html).toMatch(/<meta name="viewport"/);
    expect(html).toMatch(/<meta name="color-scheme" content="light dark">/);
    expect(html).toMatch(/@media \(prefers-color-scheme: dark\)/);
    expect(html).not.toMatch(/<script|javascript:|\son[a-z]+=/i);
    expect(startTags(html)[0]).toEqual(expect.objectContaining({ tag: "body" }));
    expect(startTags(html)[1].tag).toBe("div");
    expect(startTags(html)[1].attrs).toMatch(/class="preheader"[^>]*display:none/);
    expect(bodyOf(html)).toContain(CONTENT.preheader);
  });

  test("every visible element carries inline styles", () => {
    const tags = startTags(html);
    expect(tags.length).toBeGreaterThan(50);
    const unstyled = tags.filter(({ tag, attrs }) => !["br", "tr"].includes(tag) && !/\sstyle="[^"]+"/.test(attrs));
    expect(unstyled).toEqual([]);
    // Layout tables are presentational.
    for (const { attrs } of tags.filter((t) => t.tag === "table")) expect(attrs).toContain('role="presentation"');
    // No layout CSS that Gmail strips.
    expect(bodyOf(html)).not.toMatch(/display:\s*(flex|grid)|position:/);
  });

  test("all images have alt text", () => {
    const images = startTags(html).filter((t) => t.tag === "img");
    expect(images.length).toBeGreaterThan(0);
    for (const { attrs } of images) {
      expect(attrs).toMatch(/\salt="[^"]{5,}"/);
      expect(attrs).toMatch(/\ssrc="data:image\/svg\+xml/);
    }
  });

  test("no width is larger than 600 px", () => {
    const widths = [
      ...Array.from(html.matchAll(/\swidth="(\d+)"/g), (m) => Number(m[1])),
      ...Array.from(html.matchAll(/(?:^|[;"\s{])(?:max-|min-)?width:\s*(\d+)px/g), (m) => Number(m[1])),
    ];
    expect(widths.length).toBeGreaterThan(3);
    expect(Math.max(...widths)).toBeLessThanOrEqual(MAX_WIDTH);
    expect(html).toContain(`max-width:${MAX_WIDTH}px`);
  });

  test("the button is bulletproof and the unsubscribe link is present", () => {
    expect(html).toMatch(/<td class="btn-cell"[^>]*bgcolor="#0b6e99"[^>]*><a class="btn-link" href="https:\/\/example\.com\/networkluki\/releases"/);
    expect(html).toMatch(/<a class="footer-link" href="https:\/\/example\.com\/networkluki\/unsubscribe"[^>]*>Unsubscribe<\/a>/);
  });

  test("contains only example.com addresses and links", async () => {
    for (const text of [html, buildPlainText(), await readFile(EMAIL_FILE, "utf8"), await readFile(TEXT_FILE, "utf8")]) {
      const emails = text.match(EMAIL_RE) || [];
      expect(emails.length).toBeGreaterThan(0);
      for (const email of emails) expect(email).toBe("dev@example.com");
      for (const [, url] of text.matchAll(/https?:\/\/([^/\s"'<>]+)/g)) {
        expect(["example.com", "www.w3.org"]).toContain(url);
      }
    }
  });

  test("user-supplied content is escaped by the builder", () => {
    const evil = { ...CONTENT, hero: { ...CONTENT.hero, title: '<img src=x onerror="alert(1)">' } };
    const out = buildEmail(evil);
    expect(out).toContain("&lt;img src=x onerror=\"alert(1)\"&gt;");
    expect(out).not.toMatch(/<img src=x/);
  });

  test("colour pairs meet WCAG AA contrast in both schemes", () => {
    for (const scheme of ["light", "dark"]) {
      const c = COLORS[scheme];
      expect(contrast(c.text, c.card), `${scheme} text`).toBeGreaterThanOrEqual(7);
      expect(contrast(c.muted, c.card), `${scheme} muted`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.muted, c.page), `${scheme} footer`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.brand, c.card), `${scheme} links`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.buttonText, c.buttonBg), `${scheme} button`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("plain text is wrapped, has every link and no markup", () => {
    const text = buildPlainText();
    expect(text).not.toMatch(/<[a-z!/]/i);
    for (const line of text.split("\n")) {
      if (!/https?:\/\//.test(line)) expect(line.length, line).toBeLessThanOrEqual(TEXT_WIDTH);
    }
    for (const link of [CONTENT.hero.cta, ...CONTENT.cards.map((c) => c.link), ...CONTENT.footer.links]) expect(text).toContain(link.href);
    expect(text).toContain("Unsubscribe: https://example.com/networkluki/unsubscribe");
    expect(wrap("aaa bbb ccc", 7)).toBe("aaa bbb\nccc");
    expect(wrap(`x ${"y".repeat(30)}`, 10)).toBe(`x\n${"y".repeat(30)}`);
    expect(SOURCE_CSS).toContain("@media only screen");
  });
});

test.describe("page", () => {
  const frameLocator = (page) => page.frameLocator("#preview");
  const emailFrame = async (page) => {
    const handle = await page.locator("#preview").elementHandle();
    const frame = await handle.contentFrame();
    await frame.waitForLoadState("load");
    return frame;
  };
  const bodyBg = (frame) => frame.evaluate(() => getComputedStyle(document.querySelector(".wrapper")).backgroundColor);

  test("the preview is a sandboxed same-origin frame without scripts", async ({ page }) => {
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(URL);
    const iframe = page.locator("#preview");
    await expect(iframe).toHaveAttribute("src", "email.html");
    const sandbox = await iframe.getAttribute("sandbox");
    expect(sandbox.split(/\s+/)).not.toContain("allow-scripts");
    await expect(frameLocator(page).getByRole("heading", { level: 1 })).toHaveText(CONTENT.hero.title);
    await expect(frameLocator(page).getByRole("img")).toHaveAttribute("alt", CONTENT.logoAlt);
    expect(errors).toEqual([]);
  });

  test("width toggle switches between desktop and mobile and the columns stack", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(URL);
    const iframe = page.locator("#preview");
    const frame = await emailFrame(page);
    const columnsTop = () => frame.evaluate(() => Array.from(document.querySelectorAll(".column"), (c) => Math.round(c.getBoundingClientRect().top)));

    await expect(page.locator("#width-desktop")).toHaveAttribute("aria-pressed", "true");
    expect((await iframe.boundingBox()).width).toBeGreaterThanOrEqual(MAX_WIDTH);
    let tops = await columnsTop();
    expect(tops[0]).toBe(tops[1]); // side by side

    await page.locator("#width-mobile").click();
    await expect(page.locator("#width-mobile")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#width-desktop")).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => Math.round((await iframe.boundingBox()).width)).toBe(375);
    await expect(page.locator("#preview-status")).toContainText("Mobile width");
    tops = await columnsTop();
    expect(tops[1]).toBeGreaterThan(tops[0]); // stacked
    // The frame grows to fit the taller single-column email.
    const height = (await iframe.boundingBox()).height;
    expect(height).toBeGreaterThan(await frame.evaluate(() => document.documentElement.scrollHeight) - 2);

    await page.locator("#width-desktop").click();
    await expect.poll(async () => (await iframe.boundingBox()).width).toBeGreaterThanOrEqual(MAX_WIDTH);
  });

  test("dark preview applies the email's dark palette, light preview overrides a dark OS", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(URL);
    const frame = await emailFrame(page);
    // Light is the default and wins even though the viewer prefers dark.
    await expect.poll(() => bodyBg(frame)).toBe("rgb(238, 241, 245)");
    await page.locator("#scheme-dark").click();
    await expect(page.locator("#scheme-dark")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => bodyBg(frame)).toBe("rgb(15, 20, 26)");
    expect(await frame.evaluate(() => getComputedStyle(document.querySelector("h1")).color)).toBe("rgb(230, 237, 243)");
    expect(await frame.evaluate(() => getComputedStyle(document.querySelector(".btn-cell")).backgroundColor)).toBe("rgb(124, 196, 232)");
    await page.locator("#scheme-light").click();
    await expect.poll(() => bodyBg(frame)).toBe("rgb(238, 241, 245)");

    // Switching width keeps the chosen scheme.
    await page.emulateMedia({ colorScheme: "light" });
    await page.locator("#scheme-dark").click();
    await page.locator("#width-mobile").click();
    await expect.poll(() => bodyBg(frame)).toBe("rgb(15, 20, 26)");
  });

  test("copy HTML puts the exact email source on the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(URL);
    const copy = page.locator("#copy-html");
    await expect(copy).toBeEnabled();
    await expect(page.locator("#html-meta")).toContainText("KB");
    await expect(page.locator("#html-code")).toContainText("<!DOCTYPE html>");
    await copy.click();
    await expect(copy).toHaveText("Copied");
    await expect(page.locator("#copy-status")).toHaveText("HTML copied to the clipboard.");
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toBe(await readFile(EMAIL_FILE, "utf8"));
    // Shown as text, not parsed: the code view contains no elements from the email.
    await expect(page.locator("#html-code table")).toHaveCount(0);
  });

  test("plain-text tab shows and copies the text version", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(URL);
    await expect(page.locator("#panel-text")).toBeHidden();
    await page.getByRole("tab", { name: "Plain text" }).click();
    await expect(page.getByRole("tab", { name: "Plain text" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#panel-text")).toBeVisible();
    await expect(page.locator("#panel-html")).toBeHidden();
    await expect(page.locator("#text-code")).toContainText("Unsubscribe: https://example.com/networkluki/unsubscribe");
    await page.getByRole("button", { name: "Copy text" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await readFile(TEXT_FILE, "utf8"));
    // Keyboard: arrow keys move between tabs.
    await page.getByRole("tab", { name: "Plain text" }).press("ArrowLeft");
    await expect(page.getByRole("tab", { name: "HTML" })).toBeFocused();
    await expect(page.locator("#panel-html")).toBeVisible();
  });

  test("never shows a real email address: only example.com", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator("#html-code")).toContainText("dev@example.com");
    await expect(page.locator("#text-code")).toContainText("dev@example.com");
    const frame = await emailFrame(page);
    const sources = [
      await page.locator("body").innerText(),
      await page.locator("#html-code").textContent(),
      await page.locator("#text-code").textContent(),
      await frame.content(),
    ];
    for (const text of sources) {
      for (const email of text.match(EMAIL_RE) || []) expect(email.endsWith("@example.com"), email).toBe(true);
    }
    const mailto = await frameLocator(page).locator('a[href^="mailto:"]').getAttribute("href");
    expect(mailto).toBe("mailto:dev@example.com");
  });

  test("a failed source request shows an error instead of crashing", async ({ page }) => {
    await page.route("**/sites/html-email/email.html", (route) =>
      route.request().resourceType() === "fetch" ? route.fulfill({ status: 500, body: "nope" }) : route.continue(),
    );
    await page.route("**/sites/html-email/email.txt", (route) => route.abort());
    await page.goto(URL);
    await expect(page.locator("#html-meta")).toHaveText("Could not load email.html: HTTP 500.");
    await expect(page.getByRole("button", { name: "Copy HTML" })).toBeDisabled();
    await expect(page.locator("#text-meta")).toContainText("Could not load email.txt");
    // The preview itself still loads.
    await expect(frameLocator(page).getByRole("heading", { level: 1 })).toBeVisible();
  });

  for (const [width, height] of [[360, 740], [320, 640]]) {
    test(`no horizontal scrolling at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(URL);
      await page.locator("#width-mobile").click();
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      const box = await page.locator("#preview").boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      // The email inside the frame does not scroll sideways either.
      const frame = await emailFrame(page);
      expect(await frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      await page.getByRole("tab", { name: "Plain text" }).click();
      expect(await overflow()).toBeLessThanOrEqual(0);
    });
  }
});
