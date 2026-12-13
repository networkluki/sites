// Live preview of the assembled document, word/character counts and the outline.

import { blockText, outline, snippetSegments, stats, toMarkdown, toPlainText } from "./document.js";
import { $, el } from "./dom.js";

export function createPreview(ctx) {
  const doc = $("preview-doc");
  const src = $("preview-src");
  const emptyNote = $("preview-empty");
  const statsLine = $("doc-stats");
  const outlineList = $("outline-list");
  const outlineEmpty = $("outline-empty");
  const outlineCount = $("outline-count");
  let view = "formatted";
  let frame = 0;

  // Paragraph text keeps single line breaks (CSS pre-wrap); blank lines start a new <p>.
  function paragraphs(text) {
    return text.split(/\n{2,}/).map((chunk) => el("p", { text: chunk }));
  }

  function renderFormatted(blocks) {
    const nodes = [];
    for (const block of blocks) {
      if (block.type === "heading") {
        const text = blockText(block);
        // Offset by two so the outline of the page itself stays intact (h1 page, h2 panel).
        if (text) nodes.push(el(`h${block.level + 2}`, { className: `pv-h${block.level}`, text }));
      } else if (block.type === "text") {
        const text = blockText(block);
        if (text) nodes.push(...paragraphs(text));
      } else if (block.type === "snippet") {
        const p = el("p", { className: "pv-snippet" });
        for (const segment of snippetSegments(block)) {
          if (segment.type === "blank") p.append(el("mark", { className: "blank", text: segment.text, title: "Not filled in yet" }));
          else p.append(segment.text);
        }
        if (p.textContent.trim()) nodes.push(p);
      }
    }
    doc.replaceChildren(...nodes);
    return nodes.length;
  }

  function renderOutline(blocks) {
    const items = outline(blocks);
    outlineList.replaceChildren(
      ...items.map((h) =>
        el("li", { className: `ol-h${h.level}` }, [
          el("button", { type: "button", className: "link", dataset: { id: h.id }, text: h.text || `(empty heading, block ${h.index + 1})` }),
        ]),
      ),
    );
    outlineEmpty.hidden = items.length > 0;
    outlineCount.textContent = `(${items.length})`;
  }

  function refresh() {
    cancelAnimationFrame(frame);
    frame = 0;
    const blocks = ctx.state.blocks;
    const count = renderFormatted(blocks);
    const markdown = view === "markdown" ? toMarkdown(blocks) : "";
    const plain = view === "plain" ? toPlainText(blocks) : "";
    src.textContent = view === "markdown" ? markdown : plain;
    doc.hidden = view !== "formatted" || count === 0;
    src.hidden = view === "formatted" || count === 0;
    emptyNote.hidden = count > 0;

    const s = stats(blocks);
    const plural = (n, word) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;
    statsLine.textContent = `${plural(s.blocks, "block")} · ${plural(s.words, "word")} · ${plural(s.characters, "character")}${
      s.blanks ? ` · ${plural(s.blanks, "blank")} still empty` : ""
    }`;
    renderOutline(blocks);
  }

  function refreshSoon() {
    if (!frame) frame = requestAnimationFrame(refresh);
  }

  for (const radio of document.querySelectorAll('input[name="view"]')) {
    radio.addEventListener("change", () => {
      view = radio.value;
      refresh();
    });
  }

  outlineList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-id]");
    if (!button) return;
    const input = document.querySelector(`li.block[data-id="${CSS.escape(button.dataset.id)}"] .heading-input`);
    input?.focus();
    input?.scrollIntoView({ block: "center" });
  });

  return { refresh, refreshSoon };
}
