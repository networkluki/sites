// Content-model rules used when inserting, moving, wrapping and retagging elements.
// They are a practical subset of the HTML content models: enough to stop the editor from
// producing markup that browsers would silently re-arrange (a <div> inside a <p>, an
// <li> outside a list, a row outside a table).

import { VOID_TAGS } from "./html.js";

export const PHRASING_ONLY = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "span", "a", "button", "label", "strong", "em", "b", "i", "small",
  "code", "legend", "caption", "dt", "summary", "q", "cite", "abbr", "mark", "sub", "sup", "time", "u", "s",
  "kbd", "var", "samp", "pre", "data", "dfn", "bdi", "bdo", "del", "ins", "output",
]);

export const PHRASING = new Set([
  "a", "abbr", "b", "bdi", "bdo", "br", "button", "cite", "code", "data", "dfn", "em", "i", "img", "input", "kbd",
  "label", "mark", "meter", "output", "picture", "progress", "q", "s", "samp", "select", "small", "span", "strong",
  "sub", "sup", "svg", "textarea", "time", "u", "var", "wbr", "video", "audio", "iframe", "canvas", "object",
  "embed", "math", "del", "ins", "map", "#text",
]);

const ONLY_CHILDREN = {
  ul: ["li", "script", "template"],
  ol: ["li", "script", "template"],
  menu: ["li", "script", "template"],
  dl: ["dt", "dd", "div", "script", "template"],
  table: ["caption", "colgroup", "thead", "tbody", "tfoot", "tr", "script", "template"],
  thead: ["tr"], tbody: ["tr"], tfoot: ["tr"],
  tr: ["td", "th", "script", "template"],
  colgroup: ["col"],
  select: ["option", "optgroup", "hr"],
  optgroup: ["option"],
  datalist: ["option"],
  picture: ["source", "img"],
};

const ONLY_PARENTS = {
  li: ["ul", "ol", "menu"],
  tr: ["table", "thead", "tbody", "tfoot"],
  td: ["tr"], th: ["tr"],
  thead: ["table"], tbody: ["table"], tfoot: ["table"], caption: ["table"], colgroup: ["table"],
  col: ["colgroup"],
  option: ["select", "optgroup", "datalist"],
  optgroup: ["select"],
  dt: ["dl", "div"], dd: ["dl", "div"],
  figcaption: ["figure"],
  summary: ["details"],
  legend: ["fieldset"],
  source: ["picture", "video", "audio"],
  track: ["video", "audio"],
};

const NO_CHILDREN = new Set(["script", "style", "textarea", "title", "iframe", "noscript", "template", "html", "head", "option"]);
const NO_SELF_NEST = new Set(["a", "button", "form", "label", "main", "p"]);

/** Can an element with tag childTag be placed directly inside parentTag? */
export function canContain(parentTag, childTag) {
  const p = String(parentTag || "").toLowerCase();
  const c = String(childTag || "").toLowerCase();
  if (!p || !c) return false;
  if (VOID_TAGS.has(p) || NO_CHILDREN.has(p)) return c === "#text" && (p === "option" || p === "textarea" || p === "title");
  if (c === "html" || c === "head" || c === "body") return false;
  if (ONLY_CHILDREN[p] && !ONLY_CHILDREN[p].includes(c)) return false;
  if (ONLY_PARENTS[c] && !ONLY_PARENTS[c].includes(p)) return false;
  if (PHRASING_ONLY.has(p) && !PHRASING.has(c)) return false;
  if (NO_SELF_NEST.has(c) && p === c) return false;
  if ((p === "a" || p === "button") && (c === "a" || c === "button" || c === "input" || c === "select" || c === "textarea")) return false;
  return true;
}

/** Tags an element may be changed into, grouped so the change keeps sensible content. */
export const RETAG_GROUPS = [
  ["h1", "h2", "h3", "h4", "h5", "h6", "p", "span", "blockquote", "div", "small", "strong", "em", "figcaption", "label", "pre", "code", "address"],
  ["div", "section", "article", "header", "footer", "nav", "main", "aside", "figure", "form", "fieldset", "details", "blockquote", "address"],
  ["ul", "ol", "menu"],
  ["a", "button", "span"],
  ["strong", "b", "em", "i", "mark", "small", "span", "u", "s", "code", "kbd"],
  ["td", "th"],
  ["thead", "tbody", "tfoot"],
];

export const RETAG_ALLOWED = new Set(RETAG_GROUPS.flat());

export function retagOptions(tag) {
  const t = String(tag || "").toLowerCase();
  const out = new Set();
  for (const group of RETAG_GROUPS) if (group.includes(t)) for (const g of group) out.add(g);
  out.delete(t);
  return [...out];
}

export const TEXT_TAGS = new Set([
  "h1", "h2", "h3", "h4", "h5", "h6", "p", "span", "a", "button", "label", "li", "td", "th", "blockquote",
  "figcaption", "small", "strong", "em", "b", "i", "dt", "dd", "caption", "legend", "summary", "cite", "q",
  "code", "pre", "address", "option", "mark", "time", "u", "s", "kbd",
]);
