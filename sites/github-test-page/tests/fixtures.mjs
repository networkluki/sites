// HTML fixtures for the page checks, shared by the Node unit tests (parsed
// with mini-dom.mjs) and the browser contract test (parsed with DOMParser).

export const PAGE_URL = "http://example.test/sites/demo/";
export const DASHBOARD_URL = "http://example.test/";

export const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'">`;
export const VIEWPORT = `<meta name="viewport" content="width=device-width, initial-scale=1">`;
export const TITLE = `<title>Demo site</title>`;
export const BACK = `<a class="back" href="../../">&larr; Dashboard</a>`;

/** A page like the template's, with any part replaced. */
export function page({
  doctype = "<!DOCTYPE html>",
  html = `<html lang="en">`,
  charset = `<meta charset="utf-8">`,
  viewport = VIEWPORT,
  csp = CSP,
  title = TITLE,
  afterTitle = `<link rel="icon" href="data:,">\n  <link rel="stylesheet" href="style.css">\n  <script type="module" src="app.js"></script>`,
  beforeCsp = "",
  body = `<header>${BACK}</header>\n  <main><h1>Demo</h1></main>`,
} = {}) {
  return `${doctype}
${html}
<head>
  ${charset}
  ${viewport}
  ${beforeCsp}
  ${csp}
  ${title}
  ${afterTitle}
</head>
<body>
  ${body}
</body>
</html>
`;
}

const ALL_PASS = Object.freeze({ csp: true, title: true, lang: true, viewport: true, "back-link": true });
const expect = (overrides = {}) => ({ ...ALL_PASS, ...overrides });

// Each fixture: name, html, expected pass (true) / fail (false) per document
// check, and optionally a pattern the failing detail must match.
export const FIXTURES = [
  { name: "the template page passes everything", html: page(), expect: expect() },

  // Content-Security-Policy
  { name: "csp: missing", html: page({ csp: "" }), expect: expect({ csp: false }), detail: { csp: /no <meta http-equiv/ } },
  { name: "csp: in <body> instead of <head>", html: page({ csp: "", body: `${CSP}\n${BACK}` }), expect: expect({ csp: false }), detail: { csp: /outside <head>/ } },
  { name: "csp: text in <head> closes it, so a later CSP lands in <body>", html: page({ beforeCsp: "oops" }), expect: expect({ csp: false, title: true }), detail: { csp: /outside <head>/ } },
  { name: "csp: empty content", html: page({ csp: `<meta http-equiv="Content-Security-Policy" content="  ">` }), expect: expect({ csp: false }), detail: { csp: /empty content/ } },
  { name: "csp: no content attribute", html: page({ csp: `<meta http-equiv="Content-Security-Policy">` }), expect: expect({ csp: false }), detail: { csp: /empty content/ } },
  { name: "csp: no default-src", html: page({ csp: `<meta http-equiv="Content-Security-Policy" content="script-src 'self'; img-src 'self'">` }), expect: expect({ csp: false }), detail: { csp: /no default-src/ } },
  { name: "csp: script-src allows 'unsafe-inline'", html: page({ csp: `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'">` }), expect: expect({ csp: false }), detail: { csp: /'unsafe-inline'/ } },
  { name: "csp: default-src allows 'unsafe-eval' and there is no script-src", html: page({ csp: `<meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-eval'">` }), expect: expect({ csp: false }), detail: { csp: /'unsafe-eval'/ } },
  { name: "csp: a strict script-src overrides a loose default-src", html: page({ csp: `<meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline'; script-src 'self'">` }), expect: expect() },
  { name: "csp: a repeated directive is ignored after the first", html: page({ csp: `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; script-src 'unsafe-inline'">` }), expect: expect() },
  { name: "csp: names are case-insensitive", html: page({ csp: `<meta HTTP-EQUIV="content-security-policy" CONTENT="DEFAULT-SRC 'SELF'">` }), expect: expect() },
  { name: "csp: an extra connect-src for an API is fine", html: page({ csp: `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src https://api.example.test">` }), expect: expect() },
  { name: "csp: after a stylesheet it does not cover", html: page({ beforeCsp: `<link rel="stylesheet" href="style.css">` }), expect: expect({ csp: false }), detail: { csp: /after a <link>/ } },
  { name: "csp: after a script it does not cover", html: page({ beforeCsp: `<script src="early.js"></script>` }), expect: expect({ csp: false }), detail: { csp: /after a <script>/ } },
  { name: "csp: after an inline <style>", html: page({ beforeCsp: `<style>body{}</style>` }), expect: expect({ csp: false }), detail: { csp: /after a <style>/ } },
  { name: "csp: after a data: icon, which loads nothing", html: page({ beforeCsp: `<link rel="icon" href="data:,">` }), expect: expect() },

  // <title>
  { name: "title: missing", html: page({ title: "" }), expect: expect({ title: false }), detail: { title: /no <title>/ } },
  { name: "title: empty", html: page({ title: "<title></title>" }), expect: expect({ title: false }), detail: { title: /empty/ } },
  { name: "title: only whitespace and a no-break space", html: page({ title: "<title> \n &nbsp; </title>" }), expect: expect({ title: false }), detail: { title: /empty/ } },
  { name: "title: markup inside is text", html: page({ title: "<title><b>Bold</b> &amp; more</title>" }), expect: expect(), detail: { title: /"<b>Bold<\/b> & more"/ } },
  { name: "title: whitespace is collapsed", html: page({ title: "<title>\n  Two\n  lines  </title>" }), expect: expect(), detail: { title: /^"Two lines"$/ } },
  { name: "title: in <body> still counts", html: page({ title: "", body: `<title>Late title</title>${BACK}` }), expect: expect() },

  // lang
  { name: "lang: missing", html: page({ html: "<html>" }), expect: expect({ lang: false }), detail: { lang: /no lang attribute/ } },
  { name: "lang: empty", html: page({ html: `<html lang="">` }), expect: expect({ lang: false }), detail: { lang: /empty/ } },
  { name: "lang: only spaces", html: page({ html: `<html lang="   ">` }), expect: expect({ lang: false }), detail: { lang: /empty/ } },
  { name: "lang: Swedish", html: page({ html: `<html lang="sv">` }), expect: expect(), detail: { lang: /lang="sv"/ } },
  { name: "lang: region subtag", html: page({ html: `<html lang="en-GB">` }), expect: expect() },
  { name: "lang: script and region subtags", html: page({ html: `<html lang="zh-Hant-TW">` }), expect: expect() },
  { name: "lang: upper case", html: page({ html: `<html LANG="EN">` }), expect: expect() },
  { name: "lang: words are not a language tag", html: page({ html: `<html lang="english language">` }), expect: expect({ lang: false }), detail: { lang: /not a language tag/ } },
  { name: "lang: underscore is not a separator", html: page({ html: `<html lang="en_US">` }), expect: expect({ lang: false }) },
  { name: "lang: one letter is too short", html: page({ html: `<html lang="e">` }), expect: expect({ lang: false }) },
  { name: "lang: no <html> tag at all", html: `<!DOCTYPE html><meta charset="utf-8">${VIEWPORT}${CSP}${TITLE}${BACK}`, expect: expect({ lang: false }) },

  // viewport
  { name: "viewport: missing", html: page({ viewport: "" }), expect: expect({ viewport: false }), detail: { viewport: /no <meta name="viewport">/ } },
  { name: "viewport: in <body>", html: page({ viewport: "", body: `${VIEWPORT}${BACK}` }), expect: expect({ viewport: false }), detail: { viewport: /outside <head>/ } },
  { name: "viewport: fixed width", html: page({ viewport: `<meta name="viewport" content="width=600">` }), expect: expect({ viewport: false }), detail: { viewport: /no width=device-width/ } },
  { name: "viewport: only initial-scale", html: page({ viewport: `<meta name="viewport" content="initial-scale=1">` }), expect: expect({ viewport: false }) },
  { name: "viewport: zoom disabled", html: page({ viewport: `<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">` }), expect: expect({ viewport: false }), detail: { viewport: /user-scalable=no/ } },
  { name: "viewport: maximum-scale below 2", html: page({ viewport: `<meta name="viewport" content="width=device-width, maximum-scale=1">` }), expect: expect({ viewport: false }), detail: { viewport: /maximum-scale=1/ } },
  { name: "viewport: maximum-scale of 2 is allowed", html: page({ viewport: `<meta name="viewport" content="width=device-width, maximum-scale=2">` }), expect: expect() },
  { name: "viewport: user-scalable=yes is fine", html: page({ viewport: `<meta name="viewport" content="width=device-width, user-scalable=yes">` }), expect: expect() },
  { name: "viewport: semicolons and viewport-fit", html: page({ viewport: `<meta name="viewport" content="width=device-width; initial-scale=1; viewport-fit=cover">` }), expect: expect() },
  { name: "viewport: upper case", html: page({ viewport: `<meta NAME="Viewport" content="WIDTH=DEVICE-WIDTH">` }), expect: expect() },

  // back link
  { name: "back link: missing", html: page({ body: "<main>No way back</main>" }), expect: expect({ "back-link": false }), detail: { "back-link": /no link to the dashboard/ } },
  { name: "back link: one level up only reaches sites/", html: page({ body: `<a href="../">Up</a>` }), expect: expect({ "back-link": false }) },
  { name: "back link: root-relative", html: page({ body: `<a href="/">Home</a>` }), expect: expect() },
  { name: "back link: to index.html", html: page({ body: `<a href="../../index.html">Dashboard</a>` }), expect: expect() },
  { name: "back link: absolute URL", html: page({ body: `<a href="http://example.test/">Dashboard</a>` }), expect: expect() },
  { name: "back link: a fragment does not matter", html: page({ body: `<a href="../../#top">Dashboard</a>` }), expect: expect() },
  { name: "back link: another origin", html: page({ body: `<a href="https://elsewhere.test/">Dashboard</a>` }), expect: expect({ "back-link": false }) },
  { name: "back link: javascript: URL", html: page({ body: `<a href="javascript:history.back()">Back</a>` }), expect: expect({ "back-link": false }) },
  { name: "back link: empty href is this page", html: page({ body: `<a href="">Dashboard</a>` }), expect: expect({ "back-link": false }) },
  { name: "back link: no text", html: page({ body: `<a href="../../"></a>` }), expect: expect({ "back-link": false }), detail: { "back-link": /no text or aria-label/ } },
  { name: "back link: only whitespace", html: page({ body: `<a href="../../">  \n </a>` }), expect: expect({ "back-link": false }) },
  { name: "back link: aria-label names an icon link", html: page({ body: `<a href="../../" aria-label="Dashboard"><svg></svg></a>` }), expect: expect() },
  { name: "back link: an unnamed one and a named one", html: page({ body: `<a href="../../"></a><a href="../../">Dashboard</a>` }), expect: expect() },
  { name: "back link: <base href> changes where it points", html: page({ beforeCsp: "", afterTitle: `<base href="/sites/demo/deeper/">`, body: BACK }), expect: expect({ "back-link": false }) },
  { name: "back link: <a> without href is not a link", html: page({ body: `<a name="../../">Dashboard</a>` }), expect: expect({ "back-link": false }) },

  // A hostile page: none of this may run or load; the checks just read it.
  {
    name: "hostile markup is only read",
    html: page({
      afterTitle: `<script>window.__pwned = true;</script><script src="evil.js"></script>`,
      body: `${BACK}<img src="x" onerror="window.__pwned = true"><iframe src="javascript:parent.__pwned=1"></iframe><div id="injected-marker"></div>`,
    }),
    expect: expect(),
  },
];
