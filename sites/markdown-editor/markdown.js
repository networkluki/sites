// A small, safe Markdown renderer.
//
// parse(markdown) returns a tree of plain objects:
//   Node = string (text) | { tag, attrs?: { name: value }, children?: Node[] }
// Only tags and attributes from SCHEMA are ever produced, and every URL has
// been checked by classifyUrl(). toDOM() builds DOM nodes from the tree with
// createElement/textContent (never innerHTML) and re-validates everything;
// toHTML() serialises the tree with escaping for the standalone export.
//
// Supported: ATX headings, paragraphs, hard line breaks, *emphasis*,
// **strong**, ~~strikethrough~~, `code`, fenced code blocks with a language
// class, [links](url "title"), ![images](src), <autolinks>, ordered and
// unordered lists (nested), task-list items, blockquotes, horizontal rules,
// GFM tables, backslash escapes and HTML entity references. Raw HTML is
// shown as text. Not supported: setext headings, indented code blocks,
// reference-style links, footnotes.

const MAX_DEPTH = 12; // nesting limit for blockquotes and lists
const MAX_DEST = 2048; // longest link destination we scan or accept
const MAX_TITLE = 1024; // longest link title we scan
const MAX_PAREN_DEPTH = 32;

// --- URLs ------------------------------------------------------------------------

// Characters browsers ignore or strip inside URLs, plus invisible formatting
// characters that could hide a scheme from a naive check.
const URL_INVISIBLE =
  // eslint-disable-next-line no-control-regex, no-misleading-character-class
  /[\u0000-\u0020\u007f-\u00a0\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3000\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufff8]/g;

// Classify a link or image URL (after Markdown escapes and entities have been
// decoded). Returns { kind, url } where kind is "relative", "web" (http, https
// or protocol-relative), "mailto" or "blocked". Everything that is not clearly
// one of the allowed forms is blocked: javascript:, data:, vbscript:, file:,
// unknown schemes, and obfuscated variants using case, whitespace, control
// characters or HTML entities.
export function classifyUrl(input) {
  if (typeof input !== "string") return { kind: "blocked", url: "" };
  // Browsers drop ASCII tab/newline anywhere in a URL and trim C0 controls and spaces.
  // eslint-disable-next-line no-control-regex
  const url = input.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (url.length > MAX_DEST) return { kind: "blocked", url: "" };
  // Decode entities again for the check only: a stricter view never hurts.
  const probe = decodeEntities(decodeEntities(url)).replace(URL_INVISIBLE, "").toLowerCase();
  const scheme = /^([^/?#]*?):/.exec(probe);
  if (scheme) {
    const name = scheme[1];
    if (name === "http" || name === "https") return { kind: "web", url };
    if (name === "mailto") return { kind: "mailto", url };
    return { kind: "blocked", url: "" };
  }
  if (/^[/\\]{2}/.test(probe)) return { kind: "web", url }; // protocol-relative: //host/path
  return { kind: "relative", url };
}

// --- entities and escapes ----------------------------------------------------------

// A small set of named references: the common typographic ones and every name
// that is useful for hiding URL syntax (colon, tab, newline, parentheses, ...).
const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  copy: "\u00a9",
  reg: "\u00ae",
  trade: "\u2122",
  hellip: "\u2026",
  mdash: "\u2014",
  ndash: "\u2013",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201c",
  rdquo: "\u201d",
  laquo: "\u00ab",
  raquo: "\u00bb",
  times: "\u00d7",
  divide: "\u00f7",
  deg: "\u00b0",
  plusmn: "\u00b1",
  middot: "\u00b7",
  bull: "\u2022",
  euro: "\u20ac",
  pound: "\u00a3",
  yen: "\u00a5",
  cent: "\u00a2",
  sect: "\u00a7",
  para: "\u00b6",
  larr: "\u2190",
  rarr: "\u2192",
  uarr: "\u2191",
  darr: "\u2193",
  harr: "\u2194",
  shy: "\u00ad",
  colon: ":",
  semi: ";",
  comma: ",",
  period: ".",
  excl: "!",
  quest: "?",
  num: "#",
  percnt: "%",
  sol: "/",
  bsol: "\\",
  lpar: "(",
  rpar: ")",
  lsqb: "[",
  rsqb: "]",
  lbrack: "[",
  rbrack: "]",
  lcub: "{",
  rcub: "}",
  equals: "=",
  plus: "+",
  ast: "*",
  lowbar: "_",
  grave: "`",
  Tab: "\t",
  NewLine: "\n",
};

const ENTITY_RE = /&(?:#[xX]([0-9a-fA-F]{1,6})|#([0-9]{1,7})|([A-Za-z][A-Za-z0-9]{1,31}));/g;

function decodeEntity(match, hex, dec, name) {
  if (name !== undefined) return Object.hasOwn(NAMED_ENTITIES, name) ? NAMED_ENTITIES[name] : match;
  const code = hex !== undefined ? parseInt(hex, 16) : parseInt(dec, 10);
  if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "\ufffd";
  return String.fromCodePoint(code);
}

export function decodeEntities(text) {
  return text.includes("&") ? text.replace(ENTITY_RE, decodeEntity) : text;
}

const ESCAPE_OR_ENTITY_RE = new RegExp(`\\\\([!-/:-@\\[-\`{-~])|${ENTITY_RE.source}`, "g");

// Backslash escapes and entity references in one pass (for URLs and titles).
function unescapeString(text) {
  if (!text.includes("\\") && !text.includes("&")) return text;
  return text.replace(ESCAPE_OR_ENTITY_RE, (match, escaped, hex, dec, name) =>
    escaped !== undefined ? escaped : decodeEntity(match, hex, dec, name),
  );
}

// --- small helpers ------------------------------------------------------------------

const ASCII_PUNCT_RE = /[!-/:-@[-`{-~]/;
const UNICODE_PUNCT_RE = /[\p{P}\p{S}]/u;
const WHITESPACE_RE = /\s/u;

function isPunct(ch) {
  return ch !== "" && (ASCII_PUNCT_RE.test(ch) || UNICODE_PUNCT_RE.test(ch));
}

function isWhitespace(ch) {
  return ch === "" || WHITESPACE_RE.test(ch);
}

function isBlank(line) {
  return /^[ \t]*$/.test(line);
}

// Columns of leading whitespace (tabs advance to the next multiple of 4).
function indentOf(line) {
  let cols = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === " ") cols += 1;
    else if (line[i] === "\t") cols += 4 - (cols % 4);
    else break;
  }
  return cols;
}

// Remove up to n columns of leading whitespace; a tab that is only partly
// removed is replaced by the remaining spaces.
function dedent(line, n) {
  let cols = 0;
  let i = 0;
  while (i < line.length && cols < n) {
    if (line[i] === " ") {
      cols += 1;
      i += 1;
    } else if (line[i] === "\t") {
      const width = 4 - (cols % 4);
      if (cols + width > n) return " ".repeat(cols + width - n) + line.slice(i + 1);
      cols += width;
      i += 1;
    } else {
      break;
    }
  }
  return line.slice(i);
}

// Trailing spaces and tabs, removed without a regex (a regex like /[ \t]+$/
// is quadratic on long runs of spaces that do not reach the end).
function trimEndSpaces(text) {
  let end = text.length;
  while (end > 0 && (text[end - 1] === " " || text[end - 1] === "\t")) end -= 1;
  return text.slice(0, end);
}

// Heading content without the optional closing sequence of #s.
function headingText(raw) {
  let text = trimEndSpaces(raw).trimStart();
  let end = text.length;
  while (end > 0 && text[end - 1] === "#") end -= 1;
  if (end === 0) return "";
  if (end < text.length && (text[end - 1] === " " || text[end - 1] === "\t")) text = trimEndSpaces(text.slice(0, end));
  return text;
}

function el(tag, attrs, children) {
  const node = { tag };
  if (attrs && Object.keys(attrs).length) node.attrs = attrs;
  if (children) node.children = children;
  return node;
}

// --- block structure -------------------------------------------------------------------

const FENCE_RE = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const HEADING_RE = /^ {0,3}(#{1,6})(?=[ \t]|$)(.*)$/;
const HR_RE = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const QUOTE_RE = /^ {0,3}>/;
const LIST_RE = /^( {0,3})([-+*]|\d{1,9}[.)])(?:([ \t]+)(.*))?$/;
const DELIM_CELL_RE = /^:?-+:?$/;
const TASK_RE = /^\[([ xX])\](?:[ \t]+|$)/;

function matchFence(line) {
  const m = FENCE_RE.exec(line);
  if (!m) return null;
  const info = m[3];
  if (m[2][0] === "`" && info.includes("`")) return null;
  return { indent: m[1].length, char: m[2][0], length: m[2].length, info: info.trim() };
}

function matchListItem(line) {
  const m = LIST_RE.exec(line);
  if (!m) return null;
  const indent = m[1].length;
  const marker = m[2];
  const ordered = marker.length > 1 || /\d/.test(marker);
  const markerEnd = indent + marker.length;
  const spacing = m[3] ?? "";
  let content = m[4] ?? "";
  // Width of the spacing, measured in columns from the end of the marker.
  let width = 0;
  for (const ch of spacing) width += ch === "\t" ? 4 - ((markerEnd + width) % 4) : 1;
  let contentCol;
  if (!content) {
    contentCol = markerEnd + 1; // empty item
  } else if (width > 4) {
    // Five or more spaces: the item starts after one space, the rest is content.
    contentCol = markerEnd + 1;
    content = " ".repeat(width - 1) + content;
  } else {
    contentCol = markerEnd + width;
  }
  return {
    indent,
    ordered,
    bullet: ordered ? marker.slice(-1) : marker,
    start: ordered ? parseInt(marker, 10) : null,
    contentCol,
    content,
    empty: !content.trim(),
  };
}

function splitRow(line) {
  let text = line.trim();
  if (text.startsWith("|")) text = text.slice(1);
  const cells = [];
  let cell = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      cell += ch + text[i + 1];
      i += 1;
    } else if (ch === "|") {
      cells.push(cell);
      cell = "";
    } else {
      cell += ch;
    }
  }
  // A trailing pipe closes the last cell rather than opening a new one.
  if (cell.trim() || !line.trim().endsWith("|") || cells.length === 0) cells.push(cell);
  return cells.map((c) => c.trim().replace(/\\\|/g, "|"));
}

function isTableStart(lines, i) {
  if (i + 1 >= lines.length || !lines[i].includes("|") || indentOf(lines[i]) > 3) return false;
  const delim = lines[i + 1];
  if (!delim.includes("|") || indentOf(delim) > 3) return false;
  const cells = splitRow(delim);
  return cells.every((cell) => DELIM_CELL_RE.test(cell)) && splitRow(lines[i]).length === cells.length;
}

// Does this line start a block that interrupts a paragraph?
function interruptsParagraph(line) {
  if (indentOf(line) > 3) return false;
  if (matchFence(line) || HEADING_RE.test(line) || HR_RE.test(line) || QUOTE_RE.test(line)) return true;
  const item = matchListItem(line);
  return Boolean(item && !item.empty && (!item.ordered || item.start === 1));
}

function parseBlocks(lines, depth) {
  const out = [];
  let para = null;
  const flush = () => {
    if (para) {
      out.push(el("p", null, parseInline(trimEndSpaces(para.join("\n")))));
      para = null;
    }
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      flush();
      i += 1;
      continue;
    }
    const indent = indentOf(line);
    if (indent <= 3) {
      const fence = matchFence(line);
      if (fence) {
        flush();
        i = parseFence(lines, i, fence, out);
        continue;
      }
      const heading = HEADING_RE.exec(line);
      if (heading) {
        flush();
        out.push(el(`h${heading[1].length}`, null, parseInline(headingText(heading[2]))));
        i += 1;
        continue;
      }
      if (HR_RE.test(line)) {
        flush();
        out.push(el("hr"));
        i += 1;
        continue;
      }
      if (QUOTE_RE.test(line)) {
        flush();
        i = parseQuote(lines, i, depth, out);
        continue;
      }
      const item = matchListItem(line);
      if (item && (!para || (!item.empty && (!item.ordered || item.start === 1)))) {
        flush();
        i = parseList(lines, i, depth, out);
        continue;
      }
      if (isTableStart(lines, i)) {
        flush();
        i = parseTable(lines, i, out);
        continue;
      }
    }
    if (para) para.push(line.trimStart());
    else para = [line.trimStart()];
    i += 1;
  }
  flush();
  return out;
}

function sanitizeLanguage(info) {
  const word = info.split(/\s+/)[0] ?? "";
  return word.replace(/[^\w+#.-]/g, "").slice(0, 40);
}

function parseFence(lines, start, fence, out) {
  const body = [];
  let i = start + 1;
  for (; i < lines.length; i += 1) {
    const close = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(lines[i]);
    if (close && close[1][0] === fence.char && close[1].length >= fence.length) {
      i += 1;
      break;
    }
    body.push(dedent(lines[i], fence.indent));
  }
  const lang = sanitizeLanguage(fence.info);
  const text = body.length ? `${body.join("\n")}\n` : "";
  out.push(el("pre", null, [el("code", lang ? { class: `language-${lang}` } : null, text ? [text] : [])]));
  return i;
}

// Follows the lines of a container (blockquote or list item) as they are
// collected, to know whether a paragraph is open: only a paragraph can take a
// "lazy" continuation line that lacks the container's marker or indentation.
function paragraphTracker() {
  let fence = null;
  let last = "blank";
  return {
    push(line) {
      if (fence) {
        const close = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
        if (close && close[1][0] === fence.char && close[1].length >= fence.length) fence = null;
        last = "fence";
      } else if ((fence = matchFence(line))) {
        last = "fence";
      } else if (isBlank(line)) {
        last = "blank";
      } else {
        last = HEADING_RE.test(line) || HR_RE.test(line) ? "other" : "text";
      }
    },
    get open() {
      return !fence && last === "text";
    },
  };
}

function parseQuote(lines, start, depth, out) {
  const inner = [];
  const tracker = paragraphTracker();
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    if (QUOTE_RE.test(line)) {
      const stripped = line.replace(/^ {0,3}> ?/, "");
      inner.push(stripped);
      tracker.push(stripped);
      i += 1;
    } else if (!isBlank(line) && tracker.open && !interruptsParagraph(line) && !isTableStart(lines, i)) {
      inner.push(line); // lazy continuation of a paragraph
      tracker.push(line);
      i += 1;
    } else {
      break;
    }
  }
  const children =
    depth >= MAX_DEPTH ? [el("p", null, [inner.join("\n")])] : parseBlocks(inner, depth + 1);
  out.push(el("blockquote", null, children));
  return i;
}

function sameList(a, b) {
  return a.ordered === b.ordered && a.bullet === b.bullet;
}

function parseList(lines, start, depth, out) {
  const first = matchListItem(lines[start]);
  const items = [];
  let current = null;
  let loose = false;

  const begin = (item) => {
    if (current) items.push(current);
    current = { marker: item, lines: [], blankInside: false, tracker: paragraphTracker() };
    add(item.content);
  };
  const add = (line) => {
    current.lines.push(line);
    current.tracker.push(line);
  };
  begin(first);
  let i = start + 1;

  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      let k = i + 1;
      while (k < lines.length && isBlank(lines[k])) k += 1;
      if (k >= lines.length) break;
      const next = lines[k];
      const nextIndent = indentOf(next);
      if (nextIndent >= current.marker.contentCol) {
        for (let b = i; b < k; b += 1) add("");
        current.blankInside = true;
        i = k;
        continue;
      }
      const item = nextIndent <= 3 ? matchListItem(next) : null;
      if (item && sameList(first, item) && nextIndent < current.marker.indent + 2) {
        loose = true;
        i = k;
        continue;
      }
      break;
    }

    const indent = indentOf(line);
    const item = indent <= 3 ? matchListItem(line) : null;
    if (item && indent < current.marker.indent + 2) {
      if (!sameList(first, item)) break;
      begin(item);
      i += 1;
      continue;
    }
    if (indent >= current.marker.contentCol) {
      add(dedent(line, current.marker.contentCol));
      i += 1;
      continue;
    }
    // Lenient nesting: a marker indented by at least two columns more than its parent.
    if (matchListItem(dedent(line, indent)) && indent >= current.marker.indent + 2) {
      add(dedent(line, Math.min(indent, current.marker.contentCol)));
      i += 1;
      continue;
    }
    // Lazy continuation of the item's paragraph.
    if (current.tracker.open && !interruptsParagraph(line) && !isTableStart(lines, i)) {
      add(line.trimStart());
      i += 1;
      continue;
    }
    break;
  }
  if (current) items.push(current);

  // A blank line inside an item only makes the list loose if content follows it.
  for (const item of items) {
    while (item.lines.length > 1 && isBlank(item.lines[item.lines.length - 1])) item.lines.pop();
    if (item.blankInside && item.lines.some(isBlank)) loose = true;
  }

  let hasTasks = false;
  const children = items.map((item) => {
    const lines = [...item.lines];
    let task = null;
    const taskMatch = TASK_RE.exec(lines[0]);
    if (taskMatch) {
      task = taskMatch[1] !== " ";
      lines[0] = lines[0].slice(taskMatch[0].length);
      hasTasks = true;
    }
    let blocks;
    if (depth >= MAX_DEPTH) blocks = [el("p", null, [lines.join("\n")])];
    else blocks = parseBlocks(lines, depth + 1);
    let content = [];
    for (const block of blocks) {
      if (!loose && block.tag === "p") content.push(...(block.children ?? []));
      else content.push(block);
    }
    if (task !== null) {
      const box = el("input", task ? { type: "checkbox", checked: "", disabled: "" } : { type: "checkbox", disabled: "" });
      content = [box, " ", ...content];
    }
    return el("li", task !== null ? { class: "task-list-item" } : null, content);
  });

  const attrs = {};
  if (first.ordered && first.start !== 1) attrs.start = String(first.start);
  if (hasTasks) attrs.class = "contains-task-list";
  out.push(el(first.ordered ? "ol" : "ul", attrs, children));
  return i;
}

function parseTable(lines, start, out) {
  const header = splitRow(lines[start]);
  const aligns = splitRow(lines[start + 1]).map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return null;
  });
  const cell = (tag, text, col) => el(tag, aligns[col] ? { class: `align-${aligns[col]}` } : null, parseInline(text));
  const head = el("thead", null, [el("tr", null, header.map((text, col) => cell("th", text, col)))]);
  const rows = [];
  let i = start + 2;
  while (i < lines.length && !isBlank(lines[i]) && !interruptsParagraph(lines[i])) {
    const cells = splitRow(lines[i]);
    rows.push(el("tr", null, header.map((_, col) => cell("td", cells[col] ?? "", col))));
    i += 1;
  }
  out.push(el("table", null, rows.length ? [head, el("tbody", null, rows)] : [head]));
  return i;
}

// --- inline content -------------------------------------------------------------------------
//
// Nodes are kept in doubly linked lists while parsing so that wrapping a range
// in emphasis or a link is cheap; the delimiter and bracket stacks follow the
// algorithm described in the CommonMark specification (appendix "A parsing
// strategy"), including the "openers bottom" optimisation that keeps it linear.

function container() {
  return { first: null, last: null };
}

function append(parent, node) {
  node.parent = parent;
  node.prev = parent.last;
  node.next = null;
  if (parent.last) parent.last.next = node;
  else parent.first = node;
  parent.last = node;
  return node;
}

function unlink(node) {
  const parent = node.parent;
  if (node.prev) node.prev.next = node.next;
  else parent.first = node.next;
  if (node.next) node.next.prev = node.prev;
  else parent.last = node.prev;
  node.prev = null;
  node.next = null;
  node.parent = null;
}

function insertAfter(ref, node) {
  const parent = ref.parent;
  node.parent = parent;
  node.prev = ref;
  node.next = ref.next;
  if (ref.next) ref.next.prev = node;
  else parent.last = node;
  ref.next = node;
}

const TEXT_RUN_RE = /[^\n\\`*_~[\]!<&]+/y;
const BACKTICKS_RE = /`+/g;
const AUTOLINK_RE = /<([A-Za-z][A-Za-z0-9.+-]{1,31}:[^<>\u0000-\u0020]*)>/y;
const EMAIL_RE =
  /<([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)>/y;
const ENTITY_STICKY_RE = new RegExp(ENTITY_RE.source, "y");

class InlineParser {
  constructor(src) {
    this.src = src;
    this.pos = 0;
    this.root = container();
    this.delims = null;
    this.brackets = null;
    this.noCloser = new Set(); // backtick run lengths with no closer after this point
  }

  text(value) {
    return append(this.root, { type: "text", value });
  }

  parse() {
    const { src } = this;
    while (this.pos < src.length) {
      const ch = src[this.pos];
      switch (ch) {
        case "\n":
          this.newline();
          break;
        case "\\":
          this.backslash();
          break;
        case "`":
          this.codeSpan();
          break;
        case "*":
        case "_":
        case "~":
          this.delimiterRun(ch);
          break;
        case "[":
          this.pos += 1;
          this.openBracket(this.text("["), false);
          break;
        case "!":
          if (src[this.pos + 1] === "[") {
            this.pos += 2;
            this.openBracket(this.text("!["), true);
          } else {
            this.pos += 1;
            this.text("!");
          }
          break;
        case "]":
          this.closeBracket();
          break;
        case "<":
          this.autolink();
          break;
        case "&":
          this.entity();
          break;
        default: {
          TEXT_RUN_RE.lastIndex = this.pos;
          const m = TEXT_RUN_RE.exec(src);
          this.text(m[0]);
          this.pos += m[0].length;
        }
      }
    }
    this.processEmphasis(null);
    return this.root;
  }

  newline() {
    const last = this.root.last;
    let hard = false;
    if (last && last.type === "text" && !last.delim) {
      const trimmed = trimEndSpaces(last.value);
      hard = last.value.length - trimmed.length >= 2 && last.value.endsWith("  ");
      last.value = trimmed;
    }
    append(this.root, hard ? { type: "br" } : { type: "text", value: "\n" });
    this.pos += 1;
    while (this.src[this.pos] === " " || this.src[this.pos] === "\t") this.pos += 1;
  }

  backslash() {
    const next = this.src[this.pos + 1];
    if (next === "\n") {
      append(this.root, { type: "br" });
      this.pos += 2;
      while (this.src[this.pos] === " " || this.src[this.pos] === "\t") this.pos += 1;
    } else if (next !== undefined && ASCII_PUNCT_RE.test(next)) {
      this.text(next);
      this.pos += 2;
    } else {
      this.text("\\");
      this.pos += 1;
    }
  }

  codeSpan() {
    const { src } = this;
    const start = this.pos;
    while (src[this.pos] === "`") this.pos += 1;
    const length = this.pos - start;
    const run = src.slice(start, this.pos);
    if (this.noCloser.has(length)) {
      this.text(run);
      return;
    }
    BACKTICKS_RE.lastIndex = this.pos;
    let m;
    while ((m = BACKTICKS_RE.exec(src))) {
      if (m[0].length === length) {
        let content = src.slice(this.pos, m.index).replace(/\n/g, " ");
        if (content.length > 2 && content[0] === " " && content[content.length - 1] === " " && content.trim()) {
          content = content.slice(1, -1);
        }
        append(this.root, { type: "code", value: content });
        this.pos = m.index + length;
        return;
      }
    }
    this.noCloser.add(length);
    this.text(run);
  }

  charBefore(index) {
    if (index <= 0) return "";
    const code = this.src.charCodeAt(index - 1);
    if (code >= 0xdc00 && code <= 0xdfff && index >= 2) return this.src.slice(index - 2, index);
    return this.src[index - 1];
  }

  charAt(index) {
    if (index >= this.src.length) return "";
    return String.fromCodePoint(this.src.codePointAt(index));
  }

  delimiterRun(ch) {
    const { src } = this;
    const start = this.pos;
    while (src[this.pos] === ch) this.pos += 1;
    const count = this.pos - start;
    const run = src.slice(start, this.pos);
    if (ch === "~" && count !== 2) {
      this.text(run);
      return;
    }
    const before = this.charBefore(start);
    const after = this.charAt(this.pos);
    const beforeSpace = isWhitespace(before);
    const afterSpace = isWhitespace(after);
    const beforePunct = isPunct(before);
    const afterPunct = isPunct(after);
    const leftFlanking = !afterSpace && (!afterPunct || beforeSpace || beforePunct);
    const rightFlanking = !beforeSpace && (!beforePunct || afterSpace || afterPunct);
    let canOpen;
    let canClose;
    if (ch === "_") {
      canOpen = leftFlanking && (!rightFlanking || beforePunct);
      canClose = rightFlanking && (!leftFlanking || afterPunct);
    } else {
      canOpen = leftFlanking;
      canClose = rightFlanking;
    }
    const node = this.text(run);
    node.delim = true;
    if (!canOpen && !canClose) return;
    const delim = { ch, count, orig: count, node, canOpen, canClose, prev: this.delims, next: null };
    if (this.delims) this.delims.next = delim;
    this.delims = delim;
  }

  removeDelim(delim) {
    if (delim.prev) delim.prev.next = delim.next;
    if (delim.next) delim.next.prev = delim.prev;
    else this.delims = delim.prev;
  }

  processEmphasis(bottom) {
    const openersBottom = new Map();
    let closer = this.delims;
    while (closer && closer.prev !== bottom) closer = closer.prev;
    while (closer) {
      if (!closer.canClose) {
        closer = closer.next;
        continue;
      }
      const key = `${closer.ch}${closer.canOpen ? 1 : 0}${closer.orig % 3}`;
      const limit = openersBottom.has(key) ? openersBottom.get(key) : bottom;
      let opener = closer.prev;
      let found = false;
      while (opener && opener !== bottom && opener !== limit) {
        if (opener.ch === closer.ch && opener.canOpen) {
          if (closer.ch === "~") {
            found = opener.count === closer.count;
          } else {
            const oddMatch =
              (closer.canOpen || opener.canClose) && closer.orig % 3 !== 0 && (opener.orig + closer.orig) % 3 === 0;
            found = !oddMatch;
          }
          if (found) break;
        }
        opener = opener.prev;
      }
      const oldCloser = closer;
      if (found) {
        const use = closer.ch === "~" ? 2 : closer.count >= 2 && opener.count >= 2 ? 2 : 1;
        opener.count -= use;
        closer.count -= use;
        opener.node.value = opener.node.value.slice(0, opener.node.value.length - use);
        closer.node.value = closer.node.value.slice(0, closer.node.value.length - use);
        const tag = closer.ch === "~" ? "del" : use === 2 ? "strong" : "em";
        const wrapper = { type: "el", tag, kids: container() };
        let n = opener.node.next;
        while (n && n !== closer.node) {
          const next = n.next;
          unlink(n);
          append(wrapper.kids, n);
          n = next;
        }
        insertAfter(opener.node, wrapper);
        // Delimiters between opener and closer can no longer match.
        opener.next = closer;
        closer.prev = opener;
        if (opener.count === 0) {
          unlink(opener.node);
          this.removeDelim(opener);
        }
        if (closer.count === 0) {
          const next = closer.next;
          unlink(closer.node);
          this.removeDelim(closer);
          closer = next;
        }
      } else {
        closer = closer.next;
        openersBottom.set(key, oldCloser.prev);
        if (!oldCloser.canOpen) this.removeDelim(oldCloser);
      }
    }
    while (this.delims && this.delims !== bottom) this.removeDelim(this.delims);
  }

  openBracket(node, image) {
    this.brackets = { node, image, active: true, prev: this.brackets, prevDelim: this.delims };
  }

  closeBracket() {
    this.pos += 1;
    const opener = this.brackets;
    if (!opener) {
      this.text("]");
      return;
    }
    if (!opener.active) {
      this.brackets = opener.prev;
      this.text("]");
      return;
    }
    const after = this.pos;
    const link = this.inlineLink();
    let target = null;
    if (link) {
      const checked = classifyUrl(link.dest);
      const allowed = opener.image ? checked.kind === "relative" || checked.kind === "web" : checked.kind !== "blocked";
      if (allowed) target = { ...checked, title: link.title };
    }
    if (!target) {
      // Not a (safe) link: the brackets and everything after them stay literal text.
      this.pos = after;
      this.brackets = opener.prev;
      this.text("]");
      return;
    }
    const node = {
      type: "el",
      tag: opener.image ? "img" : "a",
      url: target.url,
      kind: target.kind,
      title: target.title,
      kids: container(),
    };
    this.processEmphasis(opener.prevDelim);
    let n = opener.node.next;
    while (n) {
      const next = n.next;
      unlink(n);
      append(node.kids, n);
      n = next;
    }
    unlink(opener.node);
    append(this.root, node);
    this.brackets = opener.prev;
    if (!opener.image) {
      // No links inside links: deactivate earlier "[" openers. Everything below
      // an inactive "[" was already deactivated, so stop there (keeps it linear).
      for (let b = this.brackets; b; b = b.prev) {
        if (b.image) continue;
        if (!b.active) break;
        b.active = false;
      }
    }
  }

  skipSpaces() {
    let newlines = 0;
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos];
      if (ch === "\n") {
        newlines += 1;
        if (newlines > 1) break;
      } else if (ch !== " " && ch !== "\t") {
        break;
      }
      this.pos += 1;
    }
  }

  // Parses "(destination "title")" at this.pos. Returns { dest, title } and
  // advances past ")" on success; returns null otherwise (pos is then undefined).
  inlineLink() {
    const { src } = this;
    if (src[this.pos] !== "(") return null;
    this.pos += 1;
    this.skipSpaces();
    const dest = this.linkDestination();
    if (dest === null) return null;
    const beforeTitle = this.pos;
    this.skipSpaces();
    let title = null;
    if (this.pos > beforeTitle && (src[this.pos] === '"' || src[this.pos] === "'" || src[this.pos] === "(")) {
      title = this.linkTitle();
      if (title === null) return null;
      this.skipSpaces();
    }
    if (src[this.pos] !== ")") return null;
    this.pos += 1;
    return { dest, title };
  }

  linkDestination() {
    const { src } = this;
    const start = this.pos;
    if (src[start] === "<") {
      let i = start + 1;
      while (i < src.length && i - start <= MAX_DEST) {
        const ch = src[i];
        if (ch === "\\" && ASCII_PUNCT_RE.test(src[i + 1] ?? "")) i += 2;
        else if (ch === ">") {
          this.pos = i + 1;
          return unescapeString(src.slice(start + 1, i));
        } else if (ch === "<" || ch === "\n") return null;
        else i += 1;
      }
      return null;
    }
    let i = start;
    let depth = 0;
    while (i < src.length) {
      if (i - start > MAX_DEST) return null;
      const ch = src[i];
      const code = src.charCodeAt(i);
      if (ch === "\\" && ASCII_PUNCT_RE.test(src[i + 1] ?? "")) {
        i += 2;
        continue;
      }
      if (code <= 0x20 || code === 0x7f) break;
      if (ch === "(") {
        depth += 1;
        if (depth > MAX_PAREN_DEPTH) return null;
      } else if (ch === ")") {
        if (depth === 0) break;
        depth -= 1;
      }
      i += 1;
    }
    if (depth !== 0) return null;
    this.pos = i;
    return unescapeString(src.slice(start, i));
  }

  linkTitle() {
    const { src } = this;
    const open = src[this.pos];
    const close = open === "(" ? ")" : open;
    const start = this.pos + 1;
    let i = start;
    while (i < src.length && i - start <= MAX_TITLE) {
      const ch = src[i];
      if (ch === "\\" && ASCII_PUNCT_RE.test(src[i + 1] ?? "")) {
        i += 2;
        continue;
      }
      if (ch === close) {
        this.pos = i + 1;
        return unescapeString(src.slice(start, i));
      }
      if (open === "(" && ch === "(") return null;
      i += 1;
    }
    return null;
  }

  autolink() {
    const { src } = this;
    for (const re of [AUTOLINK_RE, EMAIL_RE]) {
      re.lastIndex = this.pos;
      const m = re.exec(src);
      if (!m) continue;
      const isEmail = re === EMAIL_RE;
      const checked = classifyUrl(isEmail ? `mailto:${m[1]}` : m[1]);
      if (checked.kind !== "web" && checked.kind !== "mailto") break;
      const node = { type: "el", tag: "a", url: checked.url, kind: checked.kind, title: null, kids: container() };
      append(node.kids, { type: "text", value: m[1] });
      append(this.root, node);
      this.pos += m[0].length;
      return;
    }
    this.text("<");
    this.pos += 1;
  }

  entity() {
    ENTITY_STICKY_RE.lastIndex = this.pos;
    const m = ENTITY_STICKY_RE.exec(this.src);
    if (m) {
      const decoded = decodeEntity(m[0], m[1], m[2], m[3]);
      if (decoded !== m[0]) {
        this.text(decoded);
        this.pos += m[0].length;
        return;
      }
    }
    this.text("&");
    this.pos += 1;
  }
}

// Text content of an inline subtree, without recursion (subtrees can be deep).
function plainTextOf(parent) {
  let out = "";
  const stack = [parent.first];
  while (stack.length) {
    const n = stack.pop();
    if (!n) continue;
    stack.push(n.next);
    if (n.type === "text" || n.type === "code") out += n.value;
    else if (n.type === "br") out += " ";
    else if (n.kids) stack.push(n.kids.first);
  }
  return out;
}

const EXTERNAL_REL = "noopener noreferrer";

// Deeper inline nesting than this (for example thousands of nested *emphasis*)
// is flattened to text, which keeps later recursive passes within stack limits.
const MAX_INLINE_DEPTH = 32;

function finish(parent, inLink, depth = 0) {
  const out = [];
  const pushText = (value) => {
    if (!value) return;
    if (typeof out[out.length - 1] === "string") out[out.length - 1] += value;
    else out.push(value);
  };
  for (let n = parent.first; n; n = n.next) {
    if (n.type === "text") pushText(n.value);
    else if (n.type === "br") out.push(el("br"));
    else if (n.type === "code") out.push(el("code", null, n.value ? [n.value] : []));
    else if (n.tag === "a") {
      if (depth >= MAX_INLINE_DEPTH) {
        pushText(plainTextOf(n.kids));
        continue;
      }
      const children = finish(n.kids, true, depth + 1);
      if (inLink) {
        for (const child of children) typeof child === "string" ? pushText(child) : out.push(child);
        continue;
      }
      const attrs = { href: n.url };
      if (n.title) attrs.title = n.title;
      if (n.kind === "web" || n.kind === "mailto") attrs.rel = EXTERNAL_REL;
      if (n.kind === "web") attrs.target = "_blank";
      out.push(el("a", attrs, children));
    } else if (n.tag === "img") {
      const alt = plainTextOf(n.kids);
      if (n.kind === "relative") {
        const attrs = { src: n.url, alt };
        if (n.title) attrs.title = n.title;
        out.push(el("img", attrs));
      } else if (inLink) {
        pushText(alt); // a remote image inside a link: no nested <a>
      } else {
        // The page's CSP only allows same-origin images: link to remote ones instead.
        out.push(
          el(
            "a",
            {
              href: n.url,
              rel: EXTERNAL_REL,
              target: "_blank",
              class: "remote-image",
              title: n.title || "Remote image (not loaded)",
            },
            [alt || n.url],
          ),
        );
      }
    } else if (depth >= MAX_INLINE_DEPTH) {
      pushText(plainTextOf(n.kids));
    } else {
      out.push(el(n.tag, null, finish(n.kids, inLink, depth + 1)));
    }
  }
  return out;
}

export function parseInline(text) {
  const parser = new InlineParser(text);
  return finish(parser.parse(), false);
}

// --- public API ---------------------------------------------------------------------------------

export function parse(markdown) {
  const text = String(markdown ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "\ufffd");
  return parseBlocks(text.split("\n"), 0);
}

// Allowed tags and their allowed attributes. Anything else is dropped.
export const SCHEMA = Object.freeze({
  p: [],
  h1: [],
  h2: [],
  h3: [],
  h4: [],
  h5: [],
  h6: [],
  blockquote: [],
  pre: [],
  code: ["class"],
  em: [],
  strong: [],
  del: [],
  ul: ["class"],
  ol: ["start", "class"],
  li: ["class"],
  hr: [],
  br: [],
  a: ["href", "title", "rel", "target", "class"],
  img: ["src", "alt", "title"],
  input: ["type", "checked", "disabled"],
  table: [],
  thead: [],
  tbody: [],
  tr: [],
  th: ["class"],
  td: ["class"],
});

const VOID_TAGS = new Set(["br", "hr", "img", "input"]);
const CLASS_RE = /^[\w+#. -]{0,80}$/;

// Validate one attribute; returns the value to use or null to drop it.
function safeAttr(tag, name, value) {
  if (!Object.hasOwn(SCHEMA, tag) || !SCHEMA[tag].includes(name) || typeof value !== "string") return null;
  switch (name) {
    case "href": {
      const { kind, url } = classifyUrl(value);
      return kind === "blocked" ? null : url;
    }
    case "src": {
      const { kind, url } = classifyUrl(value);
      return kind === "relative" ? url : null;
    }
    case "class":
      return CLASS_RE.test(value) ? value : null;
    case "start":
      return /^\d{1,9}$/.test(value) ? value : null;
    case "type":
      return value === "checkbox" ? value : null;
    case "checked":
    case "disabled":
      return "";
    case "rel":
      return value === EXTERNAL_REL ? value : null;
    case "target":
      return value === "_blank" ? value : null;
    default:
      return value; // title, alt: plain text, set via setAttribute or escaped
  }
}

function safeNode(node) {
  if (typeof node === "string") return true;
  if (!node || typeof node !== "object" || !Object.hasOwn(SCHEMA, node.tag)) return false;
  if (node.tag === "img" && safeAttr("img", "src", node.attrs?.src) === null) return false;
  if (node.tag === "input" && node.attrs?.type !== "checkbox") return false;
  return true;
}

// Build DOM nodes. Uses only createElement, setAttribute and text nodes.
export function toDOM(nodes, doc = globalThis.document) {
  const fragment = doc.createDocumentFragment();
  const build = (node, parent) => {
    if (!safeNode(node)) return;
    if (typeof node === "string") {
      parent.append(doc.createTextNode(node));
      return;
    }
    const element = doc.createElement(node.tag);
    for (const [name, value] of Object.entries(node.attrs ?? {})) {
      const safe = safeAttr(node.tag, name, value);
      if (safe !== null) element.setAttribute(name, safe);
    }
    if (node.tag === "input") element.disabled = true;
    if (!VOID_TAGS.has(node.tag)) for (const child of node.children ?? []) build(child, element);
    parent.append(element);
  };
  for (const node of nodes) build(node, fragment);
  return fragment;
}

export function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

const BLOCK_TAGS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "ul", "ol", "li", "hr", "table", "thead", "tbody", "tr"]);

// Serialise the tree to an HTML string with the same validation as toDOM().
export function toHTML(nodes) {
  let out = "";
  const write = (node) => {
    if (!safeNode(node)) return;
    if (typeof node === "string") {
      out += escapeHTML(node);
      return;
    }
    out += `<${node.tag}`;
    for (const [name, value] of Object.entries(node.attrs ?? {})) {
      const safe = safeAttr(node.tag, name, value);
      if (safe === null) continue;
      out += safe === "" && (name === "checked" || name === "disabled") ? ` ${name}` : ` ${name}="${escapeHTML(safe)}"`;
    }
    if (node.tag === "input") out += node.attrs?.disabled === undefined ? " disabled" : "";
    out += ">";
    if (VOID_TAGS.has(node.tag)) {
      if (BLOCK_TAGS.has(node.tag)) out += "\n";
      return;
    }
    for (const child of node.children ?? []) write(child);
    out += `</${node.tag}>`;
    if (BLOCK_TAGS.has(node.tag)) out += "\n";
  };
  for (const node of nodes) write(node);
  return out;
}

// Readable text of a tree (for word counts and titles).
export function plainText(nodes) {
  const parts = [];
  const walk = (node) => {
    if (typeof node === "string") {
      parts.push(node);
      return;
    }
    if (!node || typeof node !== "object") return;
    if (node.tag === "img") parts.push(node.attrs?.alt ?? "");
    if (node.tag === "br") parts.push("\n");
    for (const child of node.children ?? []) walk(child);
    if (BLOCK_TAGS.has(node.tag) || node.tag === "td" || node.tag === "th") parts.push("\n");
  };
  for (const node of nodes) walk(node);
  return parts.join("");
}

export function render(markdown) {
  return parse(markdown);
}
