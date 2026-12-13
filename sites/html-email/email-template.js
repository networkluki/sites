// The networkluki developer newsletter template: content, source stylesheet and the
// builders for the HTML and plain-text versions. Pure module (no DOM), used by
// build-email.mjs to write email.html / email.txt and by the unit tests.
//
// All addresses and links are placeholders on example.com (RFC 2606 reserved names).

import { h, inline, parseCss, raw, render } from "./inliner.js";

export const MAX_WIDTH = 600;
const SITE = "https://example.com/networkluki";

export const CONTENT = Object.freeze({
  subject: "networkluki dev notes #12: release vX.Y, docs updates, contributor call",
  title: "networkluki developer newsletter – issue 12",
  preheader: "What changed in vX.Y, two new guides, and how to join the next contributor call.",
  brand: "networkluki",
  tagline: "Developer newsletter",
  issue: "Issue 12 · December 2026",
  logoAlt: "networkluki logo: three connected nodes",
  hero: {
    kicker: "Release",
    title: "networkluki vX.Y is ready to try",
    paragraphs: [
      "Placeholder lead story: two or three sentences on what changed in this release and why it matters to the people who build with networkluki.",
      "Link to the full release notes rather than repeating them here; short emails are read more often and are less likely to be clipped.",
    ],
    cta: { label: "Read the release notes", href: `${SITE}/releases` },
  },
  items: [
    { title: "Upgrade notes", body: "Placeholder: anything people must change when they upgrade, in one short paragraph." },
    { title: "Fixed in this release", body: "Placeholder: the two or three fixes readers asked about most, each with a link to its issue." },
  ],
  cards: [
    {
      title: "New in the docs",
      body: "Placeholder: a sentence about a new guide or tutorial and who it is for.",
      link: { label: "Open the guide", href: `${SITE}/docs` },
    },
    {
      title: "Contributor call",
      body: "Placeholder: date, time zone and agenda for the next open call. Everyone is welcome.",
      link: { label: "See the agenda", href: `${SITE}/community` },
    },
  ],
  code: {
    title: "Try it locally",
    lines: ["git pull --rebase", "make test"],
    note: "Placeholder commands: replace them with the project's real upgrade steps.",
  },
  footer: {
    reason: "You are receiving this email because you subscribed to networkluki developer updates.",
    contact: "dev@example.com",
    address: "[Postal address placeholder]",
    links: [
      { label: "View in browser", href: `${SITE}/newsletter/12` },
      { label: "Manage preferences", href: `${SITE}/preferences` },
      { label: "Unsubscribe", href: `${SITE}/unsubscribe` },
    ],
  },
});

// Colours: mid-tone brand colours that keep their contrast when a client darkens the
// background, no pure white or black, and a dark palette for clients that support
// prefers-color-scheme.
export const COLORS = Object.freeze({
  light: { page: "#eef1f5", card: "#ffffff", text: "#1f2933", muted: "#4f5d6b", brand: "#0b6e99", buttonBg: "#0b6e99", buttonText: "#ffffff", code: "#f3f5f8", line: "#d9dee5" },
  dark: { page: "#0f141a", card: "#18202a", text: "#e6edf3", muted: "#a9b6c2", brand: "#7cc4e8", buttonBg: "#7cc4e8", buttonText: "#0f141a", code: "#0f141a", line: "#2c3743" },
});

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";
const L = COLORS.light;
const D = COLORS.dark;

// Source stylesheet: inlined into style attributes by inliner.js. The @media block is
// kept in a <style> element for clients that support it (single-column on phones).
export const SOURCE_CSS = `
body { margin:0; padding:0; width:100%; background-color:${L.page}; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
table { border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }
td { font-family:${FONT}; }
img { border:0; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; display:block; }
a { color:${L.brand}; text-decoration:underline; }
p { margin:0 0 16px 0; font-size:16px; line-height:24px; color:${L.text}; }
h1 { margin:0 0 16px 0; font-family:${FONT}; font-size:28px; line-height:34px; font-weight:700; color:${L.text}; }
h2 { margin:0 0 12px 0; font-family:${FONT}; font-size:20px; line-height:26px; font-weight:700; color:${L.text}; }
h3 { margin:0 0 8px 0; font-family:${FONT}; font-size:17px; line-height:23px; font-weight:700; color:${L.text}; }
.preheader { display:none; max-height:0; max-width:0; overflow:hidden; opacity:0; mso-hide:all; font-size:1px; line-height:1px; color:${L.page}; }
.wrapper { width:100%; background-color:${L.page}; }
.wrapper-cell { padding:24px 12px; }
.container { width:100%; max-width:${MAX_WIDTH}px; }
.header { padding:8px 8px 20px 8px; }
.brand { font-size:20px; line-height:24px; font-weight:700; color:${L.text}; }
.tagline { font-size:13px; line-height:18px; color:${L.muted}; }
.issue { font-size:13px; line-height:18px; color:${L.muted}; text-align:right; }
.card { background-color:${L.card}; border:1px solid ${L.line}; border-radius:8px; padding:32px; }
.kicker { margin:0 0 8px 0; font-size:13px; line-height:18px; font-weight:700; letter-spacing:1px; text-transform:uppercase; color:${L.brand}; }
.muted { color:${L.muted}; }
.spacer { font-size:0; line-height:0; height:16px; }
.btn-cell { background-color:${L.buttonBg}; border-radius:6px; mso-padding-alt:12px 24px; }
.btn-link { display:inline-block; padding:12px 24px; font-family:${FONT}; font-size:16px; line-height:20px; font-weight:700; color:${L.buttonText}; text-decoration:none; border-radius:6px; }
.item { padding:0 0 12px 0; }
.column-inner { background-color:${L.card}; border:1px solid ${L.line}; border-radius:8px; padding:24px; }
.code { background-color:${L.code}; border:1px solid ${L.line}; border-radius:6px; padding:16px; font-family:${MONO}; font-size:14px; line-height:22px; color:${L.text}; }
.footer { padding:24px 16px 8px 16px; text-align:center; }
.footer-text { margin:0 0 8px 0; font-size:13px; line-height:20px; color:${L.muted}; }
.footer-link { color:${L.muted}; text-decoration:underline; }
@media only screen and (max-width: 620px) {
  .wrapper-cell { padding:12px 0 !important; }
  .card { padding:24px 16px !important; border-radius:0 !important; }
  .column { display:block !important; width:100% !important; padding:0 0 16px 0 !important; box-sizing:border-box !important; }
  .column-inner { border-radius:0 !important; }
  .issue { text-align:left !important; padding-top:8px !important; }
  .header-col { display:block !important; width:100% !important; }
  h1 { font-size:24px !important; line-height:30px !important; }
}
`;

// Head-only CSS (not inlined): colour-scheme support and dark-mode overrides. Kept in its
// own <style> element so a client that rejects one block still applies the other.
export const DARK_CSS = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .body, .wrapper { background-color:${D.page} !important; }
  .card, .column-inner { background-color:${D.card} !important; border-color:${D.line} !important; }
  .t-main, h1, h2, h3, p { color:${D.text} !important; }
  .brand { color:${D.text} !important; }
  .muted, .tagline, .issue, .footer-text, .footer-link { color:${D.muted} !important; }
  .kicker, .link { color:${D.brand} !important; }
  .btn-cell { background-color:${D.buttonBg} !important; }
  .btn-link { color:${D.buttonText} !important; }
  .code { background-color:${D.code} !important; border-color:${D.line} !important; color:${D.text} !important; }
  .preheader { color:${D.page} !important; }
}
`;

// Classes referenced by the @media rules above stay on the elements after inlining.
export const KEEP_CLASSES = [
  "body", "wrapper", "wrapper-cell", "card", "column", "column-inner", "issue", "header-col",
  "t-main", "brand", "muted", "tagline", "footer-text", "footer-link", "kicker", "link",
  "btn-cell", "btn-link", "code", "preheader",
];

// A small network-graph logo as an SVG data URI. caniemail.com reports that Gmail does
// not show base64/SVG images, so the layout never depends on it: the brand name is
// live text and the image has alt text.
export function logoDataUri() {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">',
    '<g fill="none" stroke="#7a8aa0" stroke-width="3" stroke-linecap="round"><path d="M14 33 24 13 35 31Z"/></g>',
    '<circle cx="24" cy="13" r="6" fill="#0b6e99"/>',
    '<circle cx="14" cy="33" r="6" fill="#22a3a3"/>',
    '<circle cx="35" cy="31" r="6" fill="#e0a526"/>',
    "</svg>",
  ].join("");
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const table = (attrs, ...rows) =>
  h("table", { role: "presentation", border: "0", cellpadding: "0", cellspacing: "0", ...attrs }, ...rows);

function button({ label, href }) {
  // Padding-based bulletproof button: the colour sits on the table cell, so Outlook for
  // Windows (which ignores padding on links) still shows a solid button.
  return table(
    { class: "btn" },
    h("tr", {}, h("td", { class: "btn-cell", align: "center", bgcolor: L.buttonBg }, h("a", { class: "btn-link", href, target: "_blank" }, label))),
  );
}

function card(...children) {
  return h("tr", {}, h("td", { class: "card", bgcolor: L.card }, ...children));
}

const spacerRow = () => h("tr", {}, h("td", { class: "spacer", height: "16" }, raw("&nbsp;")));

export function buildTree(content = CONTENT) {
  const c = content;
  const header = h(
    "tr",
    {},
    h(
      "td",
      { class: "header" },
      table(
        { width: "100%" },
        h(
          "tr",
          {},
          h(
            "td",
            { class: "header-col", valign: "middle" },
            table(
              {},
              h(
                "tr",
                {},
                h("td", { valign: "middle", width: "48", style: "padding-right:12px" }, h("img", { src: logoDataUri(), width: "48", height: "48", alt: c.logoAlt, style: `width:48px;height:48px;font-family:${FONT};font-size:12px;color:${L.muted}` })),
                h("td", { valign: "middle" }, h("div", { class: "brand" }, c.brand), h("div", { class: "tagline" }, c.tagline)),
              ),
            ),
          ),
          h("td", { class: "header-col issue", valign: "middle" }, c.issue),
        ),
      ),
    ),
  );

  const hero = card(
    h("p", { class: "kicker" }, c.hero.kicker),
    h("h1", {}, c.hero.title),
    ...c.hero.paragraphs.map((text) => h("p", {}, text)),
    button(c.hero.cta),
  );

  const items = card(
    h("h2", {}, "In this issue"),
    ...c.items.map((item) =>
      table({ width: "100%" }, h("tr", {}, h("td", { class: "item" }, h("h3", {}, item.title), h("p", { class: "muted", style: "margin:0" }, item.body)))),
    ),
  );

  const column = (entry, i) =>
    h(
      "td",
      { class: "column", width: "50%", valign: "top", style: i ? "padding:0 0 0 8px" : "padding:0 8px 0 0" },
      table(
        { width: "100%" },
        h(
          "tr",
          {},
          h(
            "td",
            { class: "column-inner", bgcolor: L.card },
            h("h3", {}, entry.title),
            h("p", {}, entry.body),
            h("p", { style: "margin:0" }, h("a", { class: "link", href: entry.link.href, target: "_blank" }, entry.link.label)),
          ),
        ),
      ),
    );
  const columns = h("tr", {}, h("td", { style: "padding:0 0 0 0" }, table({ width: "100%" }, h("tr", {}, ...c.cards.map(column)))));

  const code = card(
    h("h2", {}, c.code.title),
    table({ width: "100%" }, h("tr", {}, h("td", { class: "code", bgcolor: L.code }, ...c.code.lines.flatMap((line, i) => (i ? [h("br"), `$ ${line}`] : [`$ ${line}`]))))),
    h("p", { class: "muted", style: "margin:12px 0 0 0;font-size:14px;line-height:20px" }, c.code.note),
  );

  const footerLinks = c.footer.links.flatMap((link, i) => [i ? raw(" &middot; ") : null, h("a", { class: "footer-link", href: link.href, target: "_blank" }, link.label)]);
  const footer = h(
    "tr",
    {},
    h(
      "td",
      { class: "footer" },
      h("p", { class: "footer-text" }, c.footer.reason),
      h("p", { class: "footer-text" }, "Questions or feedback? Reply to this email or write to ", h("a", { class: "footer-link", href: `mailto:${c.footer.contact}` }, c.footer.contact), "."),
      h("p", { class: "footer-text" }, ...footerLinks),
      h("p", { class: "footer-text" }, c.footer.address),
    ),
  );

  const container = table(
    { class: "container", width: String(MAX_WIDTH), align: "center" },
    header,
    hero,
    spacerRow(),
    items,
    spacerRow(),
    columns,
    spacerRow(),
    code,
    footer,
  );

  const body = h(
    "body",
    { class: "body" },
    h("div", { class: "preheader" }, c.preheader, raw("&zwnj;&nbsp;".repeat(40))),
    table(
      { class: "wrapper", width: "100%", bgcolor: L.page },
      h(
        "tr",
        {},
        h(
          "td",
          { class: "wrapper-cell", align: "center" },
          raw(`<!--[if mso]><table role="presentation" align="center" width="${MAX_WIDTH}" border="0" cellpadding="0" cellspacing="0"><tr><td><![endif]-->`),
          container,
          raw("<!--[if mso]></td></tr></table><![endif]-->"),
        ),
      ),
    ),
  );

  return { body };
}

export function buildEmail(content = CONTENT) {
  const parsed = parseCss(SOURCE_CSS);
  const { body } = buildTree(content);
  const inlined = inline(body, parsed, { keepClasses: KEEP_CLASSES });
  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="x-apple-disable-message-reformatting">',
    '<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">',
    '<meta name="color-scheme" content="light dark">',
    '<meta name="supported-color-schemes" content="light dark">',
    // Only matters for the browser preview (mail clients drop it): no scripts, no remote loads.
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">`,
    `<title>${render(content.title)}</title>`,
    "<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->",
    render(h("style", {}, `\n${parsed.media.join("\n")}\n`)),
    render(h("style", {}, `${DARK_CSS.trim().replace(/\n\s*/g, "\n")}\n`)),
  ];
  return [
    "<!DOCTYPE html>",
    '<html lang="en" dir="ltr" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">',
    "<head>",
    ...head,
    "</head>",
    render(inlined, { pretty: true }),
    "</html>",
    "",
  ].join("\n");
}

// --- plain-text alternative ---------------------------------------------------------

export const TEXT_WIDTH = 72;

/** Greedy word wrap. Words longer than the width (URLs) get a line of their own. */
export function wrap(text, width = TEXT_WIDTH) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= width) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.join("\n");
}

const underline = (text, char) => `${text}\n${char.repeat(Math.min(text.length, TEXT_WIDTH))}`;

export function buildPlainText(content = CONTENT) {
  const c = content;
  const parts = [
    underline(`${c.brand} – ${c.tagline}`, "="),
    c.issue,
    "",
    c.hero.kicker.toUpperCase(),
    underline(c.hero.title, "-"),
    ...c.hero.paragraphs.flatMap((p) => [wrap(p), ""]),
    `${c.hero.cta.label}:`,
    c.hero.cta.href,
    "",
    underline("In this issue", "-"),
    ...c.items.flatMap((item) => [`* ${item.title}`, wrap(item.body, TEXT_WIDTH - 2).replace(/^/gm, "  "), ""]),
    ...c.cards.flatMap((entry) => [underline(entry.title, "-"), wrap(entry.body), `${entry.link.label}: ${entry.link.href}`, ""]),
    underline(c.code.title, "-"),
    ...c.code.lines.map((line) => `    $ ${line}`),
    "",
    wrap(c.code.note),
    "",
    "-- ",
    wrap(c.footer.reason),
    `Questions or feedback? Reply to this email or write to ${c.footer.contact}.`,
    "",
    ...c.footer.links.map((link) => `${link.label}: ${link.href}`),
    "",
    c.footer.address,
    "",
  ];
  return parts.join("\n");
}
