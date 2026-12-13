// A small CSS inliner for email templates. Pure functions, no DOM: it runs in Node
// (to generate email.html) and in the unit tests.
//
// The template is built as a tree of element nodes (see h() below) instead of an HTML
// string, so the inliner never has to parse HTML. Rules from a source stylesheet are
// matched against each element's tag and classes and written into its style attribute.
//
// Supported selectors: `tag`, `.class`, `tag.class`, `.a.b` and comma-separated lists of
// those. Anything else (descendants, pseudo-classes, attributes, ids) throws, so the
// source stylesheet stays fully inlinable. @media blocks are not inlined: they are
// returned separately for a <style> element in the <head>.

const SIMPLE_SELECTOR = /^([a-z][a-z0-9]*)?((?:\.[a-zA-Z_][\w-]*)*)$/;
const VOID_TAGS = new Set(["area", "base", "br", "col", "hr", "img", "input", "link", "meta", "source", "wbr"]);
const NAME_RE = /^[a-zA-Z][\w:.-]*$/;

/** Element node. Children may be nodes, strings (escaped text) or raw() nodes. */
export function h(tag, attrs = {}, ...children) {
  if (!NAME_RE.test(tag)) throw new Error(`invalid tag name ${JSON.stringify(tag)}`);
  return { tag: tag.toLowerCase(), attrs: { ...attrs }, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false) };
}

/** Trusted markup written by the template author (Outlook conditional comments, entities). */
export function raw(html) {
  return { raw: String(html) };
}

export function escapeText(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escapeAttr(value) {
  return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function parseDeclarations(text) {
  const out = [];
  for (const part of text.split(";")) {
    const index = part.indexOf(":");
    if (index === -1) {
      if (part.trim()) throw new Error(`invalid declaration ${JSON.stringify(part.trim())}`);
      continue;
    }
    const property = part.slice(0, index).trim().toLowerCase();
    const value = part.slice(index + 1).trim().replace(/\s+/g, " ");
    if (!/^-?[a-z][a-z0-9-]*$/.test(property) || !value) throw new Error(`invalid declaration ${JSON.stringify(part.trim())}`);
    if (/[<>{}"]|expression\s*\(|javascript:|url\s*\(/i.test(value)) throw new Error(`unsafe value for ${property}`);
    out.push([property, value]);
  }
  return out;
}

export function parseSelector(text) {
  const selector = text.trim();
  const match = SIMPLE_SELECTOR.exec(selector);
  if (!selector || !match) throw new Error(`unsupported selector ${JSON.stringify(selector)} (use tag, .class or tag.class)`);
  const tag = match[1] || null;
  const classes = match[2] ? match[2].slice(1).split(".") : [];
  // Specificity as a single number: classes weigh more than tags.
  return { selector, tag, classes, specificity: classes.length * 100 + (tag ? 1 : 0) };
}

/**
 * Split a stylesheet into inlinable rules and @media blocks (kept as text).
 * Returns { rules: [{ selector, tag, classes, specificity, order, declarations }], media: [string] }.
 */
export function parseCss(css) {
  const text = stripComments(String(css));
  const rules = [];
  const media = [];
  let i = 0;
  let order = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i);
    if (open === -1) {
      if (text.slice(i).trim()) throw new Error("unexpected text after the last rule");
      break;
    }
    const prelude = text.slice(i, open).trim();
    if (prelude.startsWith("@")) {
      if (!/^@media\b/.test(prelude)) throw new Error(`unsupported at-rule ${JSON.stringify(prelude)}`);
      // Find the matching closing brace of the @media block.
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth > 0) {
        if (text[j] === "{") depth += 1;
        else if (text[j] === "}") depth -= 1;
        j += 1;
      }
      if (depth !== 0) throw new Error("unclosed @media block");
      media.push(text.slice(i, j).split("\n").map((line) => line.trim()).filter(Boolean).join("\n"));
      i = j;
      continue;
    }
    const close = text.indexOf("}", open);
    if (close === -1) throw new Error("unclosed rule");
    const body = text.slice(open + 1, close);
    if (body.includes("{")) throw new Error("nested rules are not supported");
    const declarations = parseDeclarations(body);
    for (const part of prelude.split(",")) {
      rules.push({ ...parseSelector(part), order: order++, declarations });
    }
    i = close + 1;
  }
  return { rules, media };
}

function classList(node) {
  return String(node.attrs.class || "").split(/\s+/).filter(Boolean);
}

export function matches(rule, node) {
  if (rule.tag && rule.tag !== node.tag) return false;
  const classes = classList(node);
  return rule.classes.every((c) => classes.includes(c));
}

export function parseStyleAttribute(style) {
  return style ? parseDeclarations(style) : [];
}

function serializeDeclarations(declarations) {
  // Later declarations win; keep the position of the last occurrence of each property.
  const map = new Map();
  for (const [property, value] of declarations) {
    map.delete(property);
    map.set(property, value);
  }
  return Array.from(map, ([p, v]) => `${p}:${v}`).join(";");
}

/** Compute the inline style for one node: matching rules by specificity, then its own style. */
export function computeStyle(rules, node) {
  const matching = rules.filter((rule) => matches(rule, node)).sort((a, b) => a.specificity - b.specificity || a.order - b.order);
  const declarations = matching.flatMap((rule) => rule.declarations);
  declarations.push(...parseStyleAttribute(node.attrs.style));
  return serializeDeclarations(declarations);
}

/**
 * Return a copy of the tree with styles inlined.
 * Classes listed in keepClasses stay on the element (they are needed by @media rules);
 * all other class attributes are removed.
 */
export function inline(tree, css, { keepClasses = [] } = {}) {
  const { rules } = typeof css === "string" ? parseCss(css) : css;
  const keep = new Set(keepClasses);
  const walk = (node) => {
    if (typeof node === "string" || node.raw !== undefined) return node;
    const attrs = { ...node.attrs };
    if (node.tag !== "html" && node.tag !== "head" && !["meta", "title", "style"].includes(node.tag)) {
      const style = computeStyle(rules, node);
      if (style) attrs.style = style;
      else delete attrs.style;
    }
    const kept = classList(node).filter((c) => keep.has(c));
    if (kept.length) attrs.class = kept.join(" ");
    else delete attrs.class;
    return { tag: node.tag, attrs, children: node.children.map(walk) };
  };
  return walk(tree);
}

// Elements that start on their own line when rendering with { pretty: true }.
const BLOCK_TAGS = new Set(["body", "table", "tbody", "tr", "td", "th", "div", "p", "h1", "h2", "h3", "ul", "ol", "li"]);
const hasBlockChild = (node) => node.children.some((c) => c && c.tag && BLOCK_TAGS.has(c.tag));

/**
 * Serialise a tree to HTML. Text is escaped; raw() nodes are written as they are.
 * With { pretty: true } block elements are indented for the code view; whitespace is only
 * added between block elements, where email clients ignore it.
 */
export function render(node, { pretty = false } = {}, depth = 0) {
  if (typeof node === "string" || typeof node === "number") return escapeText(node);
  if (node.raw !== undefined) return node.raw;
  const attrs = Object.entries(node.attrs)
    .filter(([, v]) => v !== null && v !== undefined && v !== false)
    .map(([k, v]) => {
      if (!NAME_RE.test(k) || /^on/i.test(k)) throw new Error(`refusing attribute ${JSON.stringify(k)}`);
      return v === true ? ` ${k}` : ` ${k}="${escapeAttr(v)}"`;
    })
    .join("");
  if (VOID_TAGS.has(node.tag)) return `<${node.tag}${attrs}>`;
  // <style> content is CSS written by the template author, not text to escape,
  // but it must not be able to close the element early.
  if (node.tag === "style") {
    const css = node.children.map((c) => (typeof c === "string" ? c : render(c))).join("");
    if (/<\//.test(css)) throw new Error("style content must not contain '</'");
    return `<style${attrs}>${css}</style>`;
  }
  const options = { pretty };
  if (pretty && hasBlockChild(node)) {
    const pad = "  ".repeat(depth + 1);
    const inner = node.children
      .map((c) => {
        const block = (c && c.tag && BLOCK_TAGS.has(c.tag)) || (c && c.raw !== undefined);
        return block ? `\n${pad}${render(c, options, depth + 1)}` : render(c, options, depth + 1);
      })
      .join("");
    return `<${node.tag}${attrs}>${inner}\n${"  ".repeat(depth)}</${node.tag}>`;
  }
  return `<${node.tag}${attrs}>${node.children.map((c) => render(c, options, depth + 1)).join("")}</${node.tag}>`;
}
