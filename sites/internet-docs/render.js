// Builds the documentation DOM from the structured content. Text is always inserted as text
// nodes; emphasis segments become elements. Nothing here uses innerHTML.
import { cellRich, diagramText, toPlain } from "./richtext.js";

const RELATIVE_LINKS = new Set(["../internet-size/"]);
const TONES = new Set(["good", "warn", "bad", "muted"]);
const BOX_TONES = new Set(["info", "warn", "danger", "success"]);
const PILL_TONES = new Set(["never", "always", "default", "friends"]);

/** Only https links and a few known relative links are rendered as links. */
export function safeHref(href) {
  if (typeof href !== "string") return null;
  if (RELATIVE_LINKS.has(href)) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" && url.href === href ? href : null;
  } catch {
    return null;
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** Appends rich text (a string or an array of segments) to an element. */
export function appendRich(parent, rich) {
  if (typeof rich === "string") {
    parent.append(rich);
    return;
  }
  if (!Array.isArray(rich)) return;
  for (const seg of rich) {
    if (typeof seg === "string") parent.append(seg);
    else if (!seg || typeof seg !== "object") continue;
    else if (seg.br) parent.append(document.createElement("br"));
    else if (typeof seg.b === "string") parent.append(el("strong", null, seg.b));
    else if (typeof seg.i === "string") parent.append(el("em", null, seg.i));
    else if (typeof seg.code === "string") parent.append(el("code", null, seg.code));
    else if (typeof seg.hl === "string") parent.append(el("span", "hl", seg.hl));
    else if (typeof seg.hl2 === "string") parent.append(el("span", "hl2", seg.hl2));
    else if (typeof seg.hl3 === "string") parent.append(el("span", "hl3", seg.hl3));
    else if (typeof seg.link === "string") {
      const href = safeHref(seg.href);
      if (!href) {
        parent.append(seg.link);
        continue;
      }
      const a = el("a", null, seg.link);
      a.href = href;
      if (href.startsWith("https:")) a.rel = "noopener";
      parent.append(a);
    }
  }
}

function richEl(tag, className, rich) {
  const node = el(tag, className);
  appendRich(node, rich);
  return node;
}

/** A horizontally scrolling container; app.js makes it focusable when it overflows. */
function scroller(label, child) {
  const wrap = el("div", "scroll-x");
  wrap.dataset.label = label;
  wrap.append(child);
  return wrap;
}

function renderTable(block, label) {
  const table = el("table");
  const thead = el("thead");
  const headRow = el("tr");
  for (const head of block.head) {
    const th = el("th", null, head);
    th.scope = "col";
    headRow.append(th);
  }
  thead.append(headRow);
  const tbody = el("tbody");
  for (const row of block.rows) {
    const tr = el("tr");
    row.forEach((cell, i) => {
      const td = el(i === 0 ? "th" : "td");
      if (i === 0) td.scope = "row";
      appendRich(td, cellRich(cell));
      if (cell && typeof cell === "object" && !Array.isArray(cell) && TONES.has(cell.tone)) td.classList.add(`tone-${cell.tone}`);
      tr.append(td);
    });
    tbody.append(tr);
  }
  table.append(thead, tbody);
  return scroller(label, table);
}

function renderDiagram(block, label, ui) {
  const figure = el("figure", "diagram");
  const bar = el("div", "diagram-bar");
  const button = el("button", "copy-btn");
  button.type = "button";
  button.append(ui.copy, el("span", "visually-hidden", ` ${ui.copyWhat(label)}`));
  const status = el("span", "copy-status");
  status.setAttribute("role", "status");
  bar.append(button, status);
  const pre = el("pre");
  block.lines.forEach((line, i) => {
    if (i > 0) pre.append("\n");
    appendRich(pre, line);
  });
  figure.append(bar, scroller(ui.diagramLabel(label), pre));
  return { figure, copy: { button, status, pre, text: diagramText(block) } };
}

function renderBox(block) {
  const tone = BOX_TONES.has(block.tone) ? block.tone : "info";
  const box = el("div", `box box-${tone}`);
  if (block.title) box.append(richEl("p", "box-title", [{ b: block.title }]));
  box.append(richEl("p", "box-text", block.text));
  return box;
}

function renderCards(block, titleTag) {
  const list = el("ul", "card-grid");
  list.setAttribute("role", "list");
  for (const card of block.items) {
    const item = el("li", "card");
    const icon = el("span", "card-icon", card.icon);
    icon.setAttribute("aria-hidden", "true");
    item.append(icon, el(titleTag, "card-title", card.title), richEl("p", null, card.text));
    list.append(item);
  }
  return list;
}

function renderSettings(block) {
  const list = el("ul", "settings-list");
  list.setAttribute("role", "list");
  for (const item of block.items) {
    const li = el("li");
    const tone = PILL_TONES.has(item.tone) ? item.tone : "default";
    const desc = el("div", "desc");
    desc.append(el("strong", null, item.title), el("span", null, item.text));
    li.append(el("span", `pill pill-${tone}`, item.pill), desc);
    list.append(li);
  }
  return list;
}

/** A label for a table or diagram: its own bold title line, the latest h3 or the section title. */
function labeler() {
  const used = new Map();
  return (base) => {
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  };
}

/**
 * Renders one section. Returns the element and the copy targets of its diagrams.
 * Card titles are h3 unless the section already has an h3 before them, then h4.
 */
export function renderSection(section, ui) {
  const node = el("section", "doc-section");
  node.id = section.id;
  node.dataset.cat = section.cat;
  const h2 = el("h2", "section-title");
  h2.tabIndex = -1;
  const icon = el("span", "section-icon", section.icon);
  icon.setAttribute("aria-hidden", "true");
  h2.append(icon, el("span", null, section.title));
  node.append(h2);

  const label = labeler();
  const copies = [];
  let lastH3 = null;
  for (const block of section.blocks) {
    switch (block.type) {
      case "lead":
        node.append(richEl("p", "lead", block.text));
        break;
      case "p":
        node.append(richEl("p", null, block.text));
        break;
      case "h3":
        lastH3 = toPlain(block.text);
        node.append(el("h3", null, lastH3));
        break;
      case "cards":
        node.append(renderCards(block, lastH3 ? "h4" : "h3"));
        break;
      case "table":
        node.append(renderTable(block, ui.tableLabel(label(lastH3 ?? section.title))));
        break;
      case "diagram": {
        const first = block.lines[0];
        const own = Array.isArray(first) && first.length === 1 && typeof first[0]?.b === "string" ? first[0].b : null;
        const { figure, copy } = renderDiagram(block, label(own ?? lastH3 ?? section.title), ui);
        copies.push(copy);
        node.append(figure);
        break;
      }
      case "box":
        node.append(renderBox(block));
        break;
      case "steps": {
        const ol = el("ol", "step-list");
        ol.setAttribute("role", "list");
        for (const item of block.items) ol.append(richEl("li", null, item));
        node.append(ol);
        break;
      }
      case "list": {
        const ul = el("ul", "bullets");
        for (const item of block.items) ul.append(richEl("li", null, item));
        node.append(ul);
        break;
      }
      case "settings":
        node.append(renderSettings(block));
        break;
      default:
        break;
    }
  }
  return { node, copies };
}
