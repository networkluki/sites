// Unit tests for the renderer and the editing helpers. They import the pure
// modules directly and run in Node, without a browser.
import { expect, test } from "@playwright/test";
import { SCHEMA, classifyUrl, decodeEntities, parse, plainText, toHTML } from "../markdown.js";
import {
  LIMITS,
  WORDS_PER_MINUTE,
  applyAction,
  countChars,
  countWords,
  decodeImport,
  diffRange,
  documentStats,
  documentTitle,
  exportHTML,
  fileBaseName,
  formatStats,
  parseDoc,
  readingMinutes,
  serializeDoc,
} from "../editing.js";
import { STARTER_DOCUMENT } from "../starter.js";

const html = (md) => toHTML(parse(md)).trim();
const TAB = String.fromCharCode(9);
const NUL = String.fromCharCode(0);

// Walk a tree and collect every element, failing on anything outside the schema.
function elements(nodes, out = []) {
  for (const node of nodes) {
    if (typeof node === "string") continue;
    out.push(node);
    elements(node.children ?? [], out);
  }
  return out;
}

function assertSafeTree(tree) {
  for (const node of elements(tree)) {
    expect(Object.keys(SCHEMA)).toContain(node.tag);
    for (const [name, value] of Object.entries(node.attrs ?? {})) {
      expect(SCHEMA[node.tag]).toContain(name);
      expect(name.startsWith("on")).toBe(false);
      if (name === "href") expect(classifyUrl(value).kind).not.toBe("blocked");
      if (name === "src") expect(classifyUrl(value).kind).toBe("relative");
    }
  }
}

function assertSafeHTML(output) {
  expect(output).not.toMatch(/<(script|iframe|object|embed|svg|math|style|link|meta|form|base)\b/i);
  // Attribute values are always double-quoted with quotes escaped, so dropping
  // them leaves only attribute names to check.
  const names = output.replace(/"[^"]*"/g, '""');
  expect(names).not.toMatch(/<[^>]*\s(on[a-z]+|style|srcdoc|formaction)\s*=/i);
  expect(output).not.toMatch(/(href|src)\s*=\s*"\s*(javascript|vbscript|data|file):/i);
}

test.describe("renderer: blocks", () => {
  test("ATX headings", () => {
    expect(html("# One")).toBe("<h1>One</h1>");
    expect(html("###### Six ######")).toBe("<h6>Six</h6>");
    expect(html("## Closing # ##")).toBe("<h2>Closing #</h2>");
    expect(html("# keep#")).toBe("<h1>keep#</h1>");
    expect(html("#")).toBe("<h1></h1>");
    expect(html("#hashtag")).toBe("<p>#hashtag</p>");
    expect(html("####### seven")).toBe("<p>####### seven</p>");
    expect(html("   ## indented")).toBe("<h2>indented</h2>");
    expect(html("# *em* and `code`")).toBe("<h1><em>em</em> and <code>code</code></h1>");
  });

  test("paragraphs, soft breaks and hard breaks", () => {
    expect(html("one\ntwo\n\nthree")).toBe("<p>one\ntwo</p>\n<p>three</p>");
    expect(html("hard  \nbreak")).toBe("<p>hard<br>break</p>");
    expect(html("back\\\nslash")).toBe("<p>back<br>slash</p>");
    expect(html("trailing  ")).toBe("<p>trailing</p>");
    expect(html("one space \nsoft")).toBe("<p>one space\nsoft</p>");
  });

  test("fenced code blocks keep text and get a language class", () => {
    expect(html("```js\nlet a = '<b>' && 1;\n```")).toBe(
      '<pre><code class="language-js">let a = &#39;&lt;b&gt;&#39; &amp;&amp; 1;\n</code></pre>',
    );
    expect(html("~~~\n# not a heading\n~~~")).toBe("<pre><code># not a heading\n</code></pre>");
    expect(html("```\nunclosed\n\nstill code")).toBe("<pre><code>unclosed\n\nstill code\n</code></pre>");
    expect(html("````\n```\n````")).toBe("<pre><code>```\n</code></pre>");
    expect(html('```"><script>x onload=y\nz\n```')).toBe('<pre><code class="language-scriptx">z\n</code></pre>');
    expect(html("```c++ extra words\nx\n```")).toBe('<pre><code class="language-c++">x\n</code></pre>');
    expect(html("  ```\n  indented\n    more\n  ```")).toBe("<pre><code>indented\n  more\n</code></pre>");
  });

  test("unordered, ordered and nested lists", () => {
    expect(html("- a\n- b")).toBe("<ul><li>a</li>\n<li>b</li>\n</ul>");
    expect(html("* a\n+ b")).toBe("<ul><li>a</li>\n</ul>\n<ul><li>b</li>\n</ul>");
    expect(html("3. c\n4. d")).toBe('<ol start="3"><li>c</li>\n<li>d</li>\n</ol>');
    expect(html("1) a")).toBe("<ol><li>a</li>\n</ol>");
    expect(html("- a\n  - b\n  - c\n- d")).toBe("<ul><li>a<ul><li>b</li>\n<li>c</li>\n</ul>\n</li>\n<li>d</li>\n</ul>");
    expect(html("1. a\n   - b")).toBe("<ol><li>a<ul><li>b</li>\n</ul>\n</li>\n</ol>");
    // Two-space nesting under an ordered item is accepted too.
    expect(html("1. a\n  - b")).toBe("<ol><li>a<ul><li>b</li>\n</ul>\n</li>\n</ol>");
    expect(html("- a\n\n- b")).toBe("<ul><li><p>a</p>\n</li>\n<li><p>b</p>\n</li>\n</ul>");
    expect(html("- a\nlazy")).toBe("<ul><li>a\nlazy</li>\n</ul>");
    expect(html("- ```\n  code\n  ```\nafter")).toBe("<ul><li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>after</p>");
    expect(html("- item\n\n  ```js\n  code\n  ```\n- next")).toBe(
      '<ul><li><p>item</p>\n<pre><code class="language-js">code\n</code></pre>\n</li>\n<li><p>next</p>\n</li>\n</ul>',
    );
    expect(html("text\n- item")).toBe("<p>text</p>\n<ul><li>item</li>\n</ul>");
    expect(html("text\n2. not a list")).toBe("<p>text\n2. not a list</p>");
    expect(html("-not a list")).toBe("<p>-not a list</p>");
  });

  test("task list items get disabled checkboxes", () => {
    expect(html("- [ ] todo\n- [x] done\n- [X] also\n- plain")).toBe(
      '<ul class="contains-task-list"><li class="task-list-item"><input type="checkbox" disabled> todo</li>\n' +
        '<li class="task-list-item"><input type="checkbox" checked disabled> done</li>\n' +
        '<li class="task-list-item"><input type="checkbox" checked disabled> also</li>\n' +
        "<li>plain</li>\n</ul>",
    );
    expect(html("- [y] no")).toBe("<ul><li>[y] no</li>\n</ul>");
  });

  test("blockquotes, nesting and lazy continuation", () => {
    expect(html("> quote")).toBe("<blockquote><p>quote</p>\n</blockquote>");
    expect(html("> a\n> > b")).toBe("<blockquote><p>a</p>\n<blockquote><p>b</p>\n</blockquote>\n</blockquote>");
    expect(html("> a\nlazy")).toBe("<blockquote><p>a\nlazy</p>\n</blockquote>");
    expect(html("> a\n\nafter")).toBe("<blockquote><p>a</p>\n</blockquote>\n<p>after</p>");
    expect(html("> # h\n> - x")).toBe("<blockquote><h1>h</h1>\n<ul><li>x</li>\n</ul>\n</blockquote>");
    // Only an open paragraph takes a lazy line; a closed fence or a heading does not.
    expect(html("> ```\n> code\n> ```\nafter")).toBe("<blockquote><pre><code>code\n</code></pre>\n</blockquote>\n<p>after</p>");
    expect(html("> # h\nafter")).toBe("<blockquote><h1>h</h1>\n</blockquote>\n<p>after</p>");
  });

  test("horizontal rules", () => {
    for (const rule of ["---", "***", "___", "- - -", " * * * ", "-----"]) expect(html(rule)).toBe("<hr>");
    expect(html("--")).toBe("<p>--</p>");
    expect(html("para\n---")).toBe("<p>para</p>\n<hr>");
  });

  test("GFM tables with alignment, escaped pipes and ragged rows", () => {
    expect(html("| a | b | c |\n|:--|:-:|--:|\n| 1 | `x\\|y` | 3 | extra |\n| 4 |")).toBe(
      "<table><thead><tr>" +
        '<th class="align-left">a</th><th class="align-center">b</th><th class="align-right">c</th>' +
        "</tr>\n</thead>\n<tbody><tr>" +
        '<td class="align-left">1</td><td class="align-center"><code>x|y</code></td><td class="align-right">3</td>' +
        "</tr>\n<tr>" +
        '<td class="align-left">4</td><td class="align-center"></td><td class="align-right"></td>' +
        "</tr>\n</tbody>\n</table>",
    );
    expect(html("a | b\n--|--")).toBe("<table><thead><tr><th>a</th><th>b</th></tr>\n</thead>\n</table>");
    expect(html("| a | b |\n|---|")).toBe("<p>| a | b |\n|---|</p>");
    expect(html("| *em* |\n|---|\n| **x** |\n\nafter")).toBe(
      "<table><thead><tr><th><em>em</em></th></tr>\n</thead>\n<tbody><tr><td><strong>x</strong></td></tr>\n</tbody>\n</table>\n<p>after</p>",
    );
  });

  test("backslash escapes and entities", () => {
    expect(html("\\*no\\* \\_no\\_ \\# \\[x](y) \\` \\\\")).toBe("<p>*no* _no_ # [x](y) ` \\</p>");
    expect(html("\\a stays")).toBe("<p>\\a stays</p>");
    expect(html("&copy; &amp; &#65; &#x42; &#0; &nosuch; & alone")).toBe(
      "<p>\u00a9 &amp; A B \ufffd &amp;nosuch; &amp; alone</p>",
    );
    expect(html("&#42;not em&#42;")).toBe("<p>*not em*</p>");
    expect(decodeEntities("&lt;&colon;&Tab;")).toBe(`<:${TAB}`);
  });
});

test.describe("renderer: inline", () => {
  test("emphasis, strong and strikethrough", () => {
    expect(html("*a* _b_ **c** __d__ ~~e~~")).toBe("<p><em>a</em> <em>b</em> <strong>c</strong> <strong>d</strong> <del>e</del></p>");
    expect(html("***both***")).toBe("<p><em><strong>both</strong></em></p>");
    expect(html("*a **b** c*")).toBe("<p><em>a <strong>b</strong> c</em></p>");
    expect(html("snake_case_name and 2*3*4")).toBe("<p>snake_case_name and 2<em>3</em>4</p>");
    expect(html("* not emphasis *")).toBe("<ul><li>not emphasis *</li>\n</ul>");
    expect(html("a * b * c")).toBe("<p>a * b * c</p>");
    expect(html("~single~ ~~~triple~~~")).toBe("<p>~single~ ~~~triple~~~</p>");
    expect(html("**unclosed")).toBe("<p>**unclosed</p>");
  });

  test("code spans", () => {
    expect(html("`a <b>`")).toBe("<p><code>a &lt;b&gt;</code></p>");
    expect(html("`` a ` b ``")).toBe("<p><code>a ` b</code></p>");
    expect(html("`*not em*` *em*")).toBe("<p><code>*not em*</code> <em>em</em></p>");
    expect(html("`unclosed and *em*")).toBe("<p>`unclosed and <em>em</em></p>");
    expect(html("`multi\nline`")).toBe("<p><code>multi line</code></p>");
    expect(html("`\\*`")).toBe("<p><code>\\*</code></p>");
  });

  test("links, titles and autolinks", () => {
    expect(html('[site](https://example.com "Title")')).toBe(
      '<p><a href="https://example.com" title="Title" rel="noopener noreferrer" target="_blank">site</a></p>',
    );
    expect(html("[rel](docs/a.md) [abs](/x) [frag](#top) [q](?a=1)")).toBe(
      '<p><a href="docs/a.md">rel</a> <a href="/x">abs</a> <a href="#top">frag</a> <a href="?a=1">q</a></p>',
    );
    expect(html("[mail](mailto:a@example.com)")).toBe('<p><a href="mailto:a@example.com" rel="noopener noreferrer">mail</a></p>');
    expect(html("[p](<with space.md>) [b](a(b)c)")).toBe('<p><a href="with space.md">p</a> <a href="a(b)c">b</a></p>');
    expect(html("[**bold** link](x)")).toBe('<p><a href="x"><strong>bold</strong> link</a></p>');
    expect(html("[a [b](c)](d)")).toBe('<p>[a <a href="c">b</a>](d)</p>');
    expect(html("[not a link] (x)")).toBe("<p>[not a link] (x)</p>");
    expect(html("<https://example.com/a?b=1&c=2>")).toBe(
      '<p><a href="https://example.com/a?b=1&amp;c=2" rel="noopener noreferrer" target="_blank">https://example.com/a?b=1&amp;c=2</a></p>',
    );
    expect(html("<me@example.com>")).toBe('<p><a href="mailto:me@example.com" rel="noopener noreferrer">me@example.com</a></p>');
    expect(html("[x](https://a.com 'single') [y](https://a.com (paren))")).toContain('title="paren"');
    expect(html("[&amp;](https://a.com?x=1&amp;y=2)")).toBe(
      '<p><a href="https://a.com?x=1&amp;y=2" rel="noopener noreferrer" target="_blank">&amp;</a></p>',
    );
  });

  test("images: relative paths load, remote images become links", () => {
    expect(html('![alt *text*](img/a.png "T")')).toBe('<p><img src="img/a.png" alt="alt text" title="T"></p>');
    expect(html("![remote](https://example.com/a.png)")).toBe(
      '<p><a href="https://example.com/a.png" rel="noopener noreferrer" target="_blank" class="remote-image" title="Remote image (not loaded)">remote</a></p>',
    );
    expect(html("![](https://example.com/a.png)")).toContain(">https://example.com/a.png</a>");
    expect(html("![p](//cdn.example.com/a.png)")).toContain('class="remote-image"');
    expect(html("[![logo](img/l.png)](https://example.com)")).toBe(
      '<p><a href="https://example.com" rel="noopener noreferrer" target="_blank"><img src="img/l.png" alt="logo"></a></p>',
    );
    // A remote image inside a link becomes its alt text: no nested links.
    expect(html("[![logo](https://x.com/l.png)](https://example.com)")).toBe(
      '<p><a href="https://example.com" rel="noopener noreferrer" target="_blank">logo</a></p>',
    );
    expect(html("![mail](mailto:a@b.c)")).toBe("<p>![mail](mailto:a@b.c)</p>");
  });
});

test.describe("renderer: security", () => {
  const XSS = [
    "<script>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    '<a href="javascript:alert(1)">x</a>',
    "<svg onload=alert(1)>",
    "<iframe srcdoc='<script>alert(1)</script>'></iframe>",
    "[x](javascript:alert(1))",
    "[x](JaVaScRiPt:alert(1))",
    "[x](java&#115;cript:alert(1))",
    "[x](&#106;avascript:alert(1))",
    "[x](&#x6A;&#x61;vascript:alert(1))",
    "[x](javascript&colon;alert(1))",
    "[x](jav&Tab;ascript:alert(1))",
    "[x](jav&#x09;ascript:alert(1))",
    "[x](jav&NewLine;ascript:alert(1))",
    "[x](&#0000106avascript:alert(1))",
    "[x](&amp;#106;avascript:alert(1))",
    "[x]( javascript:alert(1))",
    "[x](\njavascript:alert(1))",
    "[x](<javascript:alert(1)>)",
    "[x](<java script:alert(1)>)",
    "[x](<java\tscript:alert(1)>)",
    "[x](\\javascript:alert(1))",
    "[x](javascript\\:alert(1))",
    "[x](vbscript:msgbox(1))",
    "[x](VBScript:msgbox(1))",
    "[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)",
    "[x](DATA:text/html,<script>alert(1)</script>)",
    "[x](file:///etc/passwd)",
    "[x](blob:https://example.com/uuid)",
    "[x](%6Aavascript:alert(1))",
    "[x](java%0ascript:alert(1))",
    "![x](javascript:alert(1))",
    "![x](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+)",
    "![x](data:image/png;base64,AAAA)",
    "<javascript:alert(1)>",
    "<JAVASCRIPT:alert(1)>",
    "<data:text/html,x>",
    '[x](https://ok.example "a\\" onmouseover=\\"alert(1)")',
    '[x](https://ok.example "\'><script>alert(1)</script>")',
    "[<img src=x onerror=alert(1)>](https://ok.example)",
    "**[a](javascript:alert(1))**",
    "*<script>*alert(1)*</script>*",
    "[a](https://x.com)<b onclick=alert(1)>b</b>",
    "```\n</code></pre><script>alert(1)</script>\n```",
    "```js\" onmouseover=\"alert(1)\nx\n```",
    "| <script>alert(1)</script> |\n|---|\n| [x](javascript:alert(1)) |",
    "- [ ] <img src=x onerror=alert(1)>",
    "> <style>body{display:none}</style>",
    "&lt;script&gt;alert(1)&lt;/script&gt;",
    "[x](javascript:alert(1) \"t\")",
    "[[x](javascript:alert(1))](https://ok.example)",
    "[x](https://ok.example)[y](javascript:alert(1))",
    "![x](https://ok.example/a.png\" onerror=\"alert(1))",
  ];

  test("payloads never produce unsafe elements, attributes or URLs", () => {
    for (const payload of XSS) {
      const tree = parse(payload);
      assertSafeTree(tree);
      assertSafeHTML(toHTML(tree));
    }
  });

  test("raw HTML is shown as text", () => {
    expect(html("<script>alert(1)</script>")).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
    expect(html("<img src=x onerror=alert(1)>")).toBe("<p>&lt;img src=x onerror=alert(1)&gt;</p>");
    expect(plainText(parse("<b>bold?</b>"))).toBe("<b>bold?</b>\n");
  });

  test("unsafe links stay plain text, including obfuscated schemes", () => {
    const cases = {
      "[x](javascript:alert(1))": "[x](javascript:alert(1))",
      "[x](JaVaScRiPt:alert(1))": "[x](JaVaScRiPt:alert(1))",
      "[x](java&#115;cript:alert(1))": "[x](javascript:alert(1))",
      "[x]( javascript:alert(1))": "[x]( javascript:alert(1))",
      "[x](data:text/html,hi)": "[x](data:text/html,hi)",
      "[x](vbscript:msgbox(1))": "[x](vbscript:msgbox(1))",
    };
    for (const [input, text] of Object.entries(cases)) {
      const tree = parse(input);
      expect(elements(tree).map((n) => n.tag)).toEqual(["p"]);
      expect(plainText(tree)).toBe(`${text}\n`);
    }
  });

  test("titles and attributes are escaped in HTML output", () => {
    const out = html('[x](https://ok.example "a\\" onmouseover=\\"alert(1)")');
    expect(out).toBe(
      '<p><a href="https://ok.example" title="a&quot; onmouseover=&quot;alert(1)" rel="noopener noreferrer" target="_blank">x</a></p>',
    );
  });

  test("classifyUrl allows only http(s), mailto and relative URLs", () => {
    const kinds = {
      "https://example.com": "web",
      "HTTP://EXAMPLE.COM": "web",
      "//example.com/x": "web",
      "/\\example.com": "web",
      "mailto:a@b.c": "mailto",
      "page.html": "relative",
      "./a/b.png": "relative",
      "../up": "relative",
      "/root": "relative",
      "#frag": "relative",
      "?q=1": "relative",
      "a/b:c": "relative",
      "": "relative",
      "javascript:alert(1)": "blocked",
      " JavaScript:alert(1)": "blocked",
      "java\nscript:alert(1)": "blocked",
      [`java${TAB}script:alert(1)`]: "blocked",
      [`${NUL}javascript:alert(1)`]: "blocked",
      "java&#115;cript:alert(1)": "blocked",
      "java&amp;#115;cript:alert(1)": "blocked",
      "javascript&colon;alert(1)": "blocked",
      "jav\u200bascript:alert(1)": "blocked",
      "data:image/png;base64,AA": "blocked",
      "vbscript:x": "blocked",
      "file:///etc/passwd": "blocked",
      "ftp://example.com": "blocked",
      "tel:123": "blocked",
      "unknown:thing": "blocked",
      [`https://example.com/${"a".repeat(3000)}`]: "blocked",
    };
    for (const [url, kind] of Object.entries(kinds)) expect([url, classifyUrl(url).kind]).toEqual([url, kind]);
    expect(classifyUrl(42).kind).toBe("blocked");
  });

  test("hand-made trees are validated again when serialised", () => {
    expect(toHTML([{ tag: "script", children: ["alert(1)"] }])).toBe("");
    expect(toHTML([{ tag: "a", attrs: { href: "javascript:alert(1)", onclick: "x", style: "y" }, children: ["z"] }])).toBe("<a>z</a>");
    expect(toHTML([{ tag: "img", attrs: { src: "https://evil.example/x.png", alt: "a" } }])).toBe("");
    expect(toHTML([{ tag: "img", attrs: { src: "ok.png", onerror: "x" } }])).toBe('<img src="ok.png">');
    expect(toHTML([{ tag: "input", attrs: { type: "text" } }])).toBe("");
    expect(toHTML([{ tag: "code", attrs: { class: '"><script>' } }])).toBe("<code></code>");
    expect(toHTML([{ tag: "a", attrs: { href: "x", rel: "opener", target: "_top" }, children: ["<b>"] }])).toBe('<a href="x">&lt;b&gt;</a>');
    expect(toHTML([{ tag: "p", children: [{ tag: "iframe" }, "ok"] }])).toBe("<p>ok</p>\n");
  });

  test("deep nesting and huge inputs render within a time bound", () => {
    const N = 200_000;
    const inputs = {
      stars: "*".repeat(N),
      starWords: "a*".repeat(N / 2),
      underscores: "_a".repeat(N / 2),
      strong: "**a".repeat(N / 3),
      nestedEm: `${"*a ".repeat(N / 6)}${" a*".repeat(N / 6)}`,
      openBrackets: "[".repeat(N),
      closeBrackets: "]".repeat(N),
      linkOpeners: "[a](".repeat(N / 4),
      pointyLinks: "[a](<".repeat(N / 5),
      parens: `[x](${"(".repeat(N)}`,
      images: "![".repeat(N / 2),
      backticks: "`".repeat(N),
      tickRuns: Array.from({ length: 4000 }, (_, i) => `${"`".repeat((i % 60) + 1)}x`).join(""),
      angles: "<".repeat(N),
      autolinkish: "<a".repeat(N / 2),
      ampersands: "&#".repeat(N / 2),
      quotes: `${">".repeat(N)} a`,
      listMarkers: `${"- ".repeat(N / 2)}a`,
      listLines: "- a\n".repeat(N / 4),
      indentedLists: Array.from({ length: 10_000 }, (_, i) => `${" ".repeat((i % 30) * 2)}- a`).join("\n"),
      trailingSpaces: `a${" ".repeat(N)}b\nc`,
      headingSpaces: `# a${" ".repeat(N)}#x`,
      table: `| a | b |\n|---|---|\n${"| x | y |\n".repeat(N / 10)}`,
      tableSpaces: `| a |\n|-${" ".repeat(N)}x`,
      fences: "```\n".repeat(N / 4),
      escapes: "\\".repeat(N),
      mixed: "*[`<&_~!]\\\n".repeat(N / 11),
    };
    for (const [name, text] of Object.entries(inputs)) {
      const started = performance.now();
      const tree = parse(text);
      toHTML(tree);
      plainText(tree);
      const ms = performance.now() - started;
      expect([name, ms < 1500]).toEqual([name, true]);
    }
  });

  test("the starter document renders every feature safely", () => {
    const tree = parse(STARTER_DOCUMENT);
    assertSafeTree(tree);
    const tags = new Set(elements(tree).map((n) => n.tag));
    for (const tag of ["h1", "h2", "p", "strong", "em", "del", "code", "pre", "a", "img", "ul", "ol", "li", "input", "blockquote", "hr", "table", "th", "td", "br"]) {
      expect([tag, tags.has(tag)]).toEqual([tag, true]);
    }
    expect(toHTML(tree)).toContain("[this one](javascript:alert(1))");
    expect(toHTML(tree)).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});

test.describe("editing helpers", () => {
  const sel = (text, start, end = start) => ({ text, start, end });

  test("bold and italic wrap, insert placeholders and toggle off", () => {
    expect(applyAction("bold", sel("say hi", 4, 6))).toEqual({ text: "say **hi**", start: 6, end: 8 });
    expect(applyAction("bold", sel("say **hi**", 6, 8))).toEqual({ text: "say hi", start: 4, end: 6 });
    expect(applyAction("bold", sel("say **hi**", 4, 10))).toEqual({ text: "say hi", start: 4, end: 6 });
    expect(applyAction("bold", sel("", 0))).toEqual({ text: "**bold text**", start: 2, end: 11 });
    expect(applyAction("italic", sel("a b", 2, 3))).toEqual({ text: "a *b*", start: 3, end: 4 });
    expect(applyAction("italic", sel("x", 5, 0))).toEqual({ text: "*x*", start: 1, end: 2 });
    expect(() => applyAction("nope", sel("", 0))).toThrow("Unknown action");
  });

  test("headings cycle through levels", () => {
    expect(applyAction("heading", sel("Title", 2))).toEqual({ text: "# Title", start: 4, end: 4 });
    expect(applyAction("heading", sel("# Title", 4)).text).toBe("## Title");
    expect(applyAction("heading", sel("## Title", 4)).text).toBe("### Title");
    expect(applyAction("heading", sel("### Title", 6)).text).toBe("Title");
    expect(applyAction("heading", sel("a\nline two", 4)).text).toBe("a\n# line two");
  });

  test("links, inline code and code blocks", () => {
    expect(applyAction("link", sel("see docs", 4, 8))).toEqual({ text: "see [docs](https://)", start: 11, end: 19 });
    expect(applyAction("link", sel("https://example.com", 0, 19))).toEqual({
      text: "[link text](https://example.com)",
      start: 1,
      end: 10,
    });
    expect(applyAction("link", sel("", 0)).text).toBe("[link text](https://)");
    expect(applyAction("code", sel("run ls now", 4, 6)).text).toBe("run `ls` now");
    expect(applyAction("code", sel("a`b", 0, 3)).text).toBe("`` a`b ``");
    expect(applyAction("codeblock", sel("x = 1", 0, 5))).toEqual({ text: "```\nx = 1\n```", start: 4, end: 9 });
    expect(applyAction("codeblock", sel("before", 6)).text).toBe("before\n```\ncode\n```");
    expect(applyAction("codeblock", sel("has ``` fence", 0, 13)).text).toBe("````\nhas ``` fence\n````");
  });

  test("lists and quotes toggle on every selected line", () => {
    expect(applyAction("list", sel("a\nb\n\nc", 0, 6))).toEqual({ text: "- a\n- b\n\n- c", start: 0, end: 12 });
    expect(applyAction("list", sel("- a\n- b", 0, 7)).text).toBe("a\nb");
    expect(applyAction("list", sel("x\ny", 1))).toEqual({ text: "- x\ny", start: 3, end: 3 });
    expect(applyAction("quote", sel("one\ntwo", 0, 7)).text).toBe("> one\n> two");
    expect(applyAction("quote", sel("> one\n> two", 0, 11)).text).toBe("one\ntwo");
    // A selection that ends right after a newline does not include the next line.
    expect(applyAction("quote", sel("a\nb", 0, 2)).text).toBe("> a\nb");
  });

  test("diffRange finds the smallest replacement", () => {
    expect(diffRange("say hi", "say **hi**")).toEqual({ start: 4, end: 6, insert: "**hi**" });
    expect(diffRange("ab", "aXb")).toEqual({ start: 1, end: 1, insert: "X" });
    expect(diffRange("abc", "abc")).toEqual({ start: 3, end: 3, insert: "" });
    expect(diffRange("**x**", "x")).toEqual({ start: 0, end: 5, insert: "x" });
    expect(diffRange("aXb", "aYb")).toEqual({ start: 1, end: 2, insert: "Y" });
  });

  test("word, character and reading-time statistics", () => {
    expect(countWords("Hello, world! It's 2026 - e-mail")).toBe(5);
    expect(countWords("   ")).toBe(0);
    expect(countWords("Grüße aus Köln")).toBe(3);
    expect(countChars("abc")).toBe(3);
    expect(countChars(String.fromCodePoint(0x1f600) + "a")).toBe(2);
    expect(WORDS_PER_MINUTE).toBe(238);
    expect([0, 1, 119, 238, 357, 2380].map(readingMinutes)).toEqual([0, 1, 1, 1, 2, 10]);
    const stats = documentStats("# Hi\n\n**two words** `x`", parse("# Hi\n\n**two words** `x`"));
    expect(stats).toEqual({ words: 4, chars: 23, minutes: 1 });
    expect(formatStats({ words: 1, chars: 1234, minutes: 0 })).toEqual({
      words: "1 word",
      chars: "1,234 characters",
      reading: "No reading time",
    });
    expect(formatStats({ words: 2, chars: 1, minutes: 3 }).reading).toBe("3 min read");
  });

  test("titles and file names", () => {
    expect(documentTitle(parse("intro\n\n## Café *Menu*\n\n# Later"))).toBe("Café Menu");
    expect(documentTitle(parse("no heading"))).toBe("");
    expect(fileBaseName("Café Menu: 2026!")).toBe("cafe-menu-2026");
    expect(fileBaseName("../../etc/passwd")).toBe("etc-passwd");
    expect(fileBaseName("")).toBe("document");
    expect(fileBaseName("***")).toBe("document");
    expect(fileBaseName("x".repeat(100)).length).toBe(60);
  });

  test("imports are limited to UTF-8 text files of a sane size", () => {
    const utf8 = (text) => new TextEncoder().encode(text);
    expect(decodeImport("notes.md", utf8("# Hi\r\nthere"))).toEqual({ ok: true, text: "# Hi\nthere" });
    expect(decodeImport("a.TXT", Uint8Array.of(0xef, 0xbb, 0xbf, 0x61))).toEqual({ ok: true, text: "a" });
    expect(decodeImport("a.markdown", utf8("x")).ok).toBe(true);
    expect(decodeImport("image.png", utf8("x")).error).toMatch(/Only .md/);
    expect(decodeImport("a.md.exe", utf8("x")).ok).toBe(false);
    expect(decodeImport("bad.md", Uint8Array.of(0x61, 0xff, 0xfe)).error).toBe("The file is not valid UTF-8 text.");
    expect(decodeImport("nul.md", Uint8Array.of(0x61, 0x00, 0x62)).error).toMatch(/binary/);
    expect(decodeImport("big.md", new Uint8Array(LIMITS.importBytes + 1)).error).toMatch(/larger than/);
    expect(decodeImport("long.md", utf8("é".repeat(LIMITS.chars + 1))).error).toMatch(/longer than/);
  });

  test("stored documents are versioned and validated", () => {
    expect(parseDoc(serializeDoc("hello", 5))).toEqual({ text: "hello", savedAt: 5, error: null });
    expect(parseDoc(null)).toEqual({ text: null, savedAt: null, error: null });
    expect(parseDoc("{oops").error).toBe("not valid JSON");
    expect(parseDoc('"text"').error).toBe("not a saved document");
    expect(parseDoc('{"version":9,"text":"x"}').error).toMatch(/unsupported version/);
    expect(parseDoc('{"version":1,"text":5}').error).toBe("missing the document text");
    expect(parseDoc(JSON.stringify({ version: 1, text: "x".repeat(LIMITS.chars + 1) })).error).toMatch(/longer/);
    expect(parseDoc('{"version":1,"text":"","savedAt":"soon"}')).toEqual({ text: "", savedAt: null, error: null });
  });

  test("the standalone HTML export is a complete, script-free document", () => {
    const tree = parse("# Report <draft>\n\nText with [link](https://example.com) and <script>alert(1)</script>.");
    const out = exportHTML(tree);
    expect(out.startsWith("<!DOCTYPE html>\n<html lang=\"en\">")).toBe(true);
    expect(out).toContain('<meta charset="utf-8">');
    expect(out).toContain("<title>Report &lt;draft&gt;</title>");
    expect(out).toContain("default-src 'none'");
    expect(out).toMatch(/<style>\n[^<]*\.align-center[^<]*<\/style>/);
    expect(out).toContain("<h1>Report &lt;draft&gt;</h1>");
    expect(out).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(out).not.toMatch(/<script/i);
    expect(exportHTML(parse("no heading"))).toContain("<title>Document</title>");
    expect(exportHTML(parse("x"), { title: 'a"b' })).toContain("<title>a&quot;b</title>");
  });
});
