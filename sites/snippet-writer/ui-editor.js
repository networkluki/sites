// Document editor: renders blocks with keyed reconciliation (existing block elements are
// reused, so typing is never interrupted), inline inputs for blanks, drag and drop and
// keyboard reordering. User text is only ever set through .value / textContent.

import { HEADING_LEVELS, partsOf } from "./document.js";
import { $, el, scrollIntoViewIfNeeded } from "./dom.js";
import { LIMITS } from "./template.js";

const humanize = (name) => name.replace(/-/g, " ");
const FIELD_SIZING = typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content");

function autoGrow(textarea) {
  if (FIELD_SIZING) return;
  textarea.style.setProperty("height", "auto");
  textarea.style.setProperty("height", `${textarea.scrollHeight + 2}px`);
}

function sizeInput(input) {
  const len = Math.max(input.value.length, (input.placeholder || "").length) + 1;
  input.size = Math.min(Math.max(len, 6), 48);
}

function kindLabel(block, ctx) {
  if (block.type === "text") return "Paragraph";
  if (block.type === "heading") return "Heading";
  const item = ctx.itemById(block.snippetId);
  if (item?.master) return "Master prompt";
  return item ? `Snippet · ${item.groupName}` : "Snippet";
}

export function createEditor(ctx) {
  const list = $("blocks");
  const empty = $("doc-empty");
  const nodes = new Map(); // block id -> <li>
  let dragId = null;

  // --- building block elements ------------------------------------------------------

  function actionButton(action, text, extra = {}) {
    return el("button", { type: "button", className: `act act-${action}`, dataset: { action, focus: action }, text, ...extra });
  }

  function buildSnippetBody(block) {
    const line = el("div", { className: `snippet-line${block.long?.length ? " has-long" : ""}` });
    const counts = {};
    const parts = partsOf(block.template);
    const isLong = (p) => p?.type === "slot" && block.long?.includes(p.name);
    for (const [i, part] of parts.entries()) {
      if (part.type === "text") {
        // A multi-line blank is a block of its own: drop the line breaks around it.
        let text = part.value;
        if (isLong(parts[i + 1])) text = text.replace(/\n$/, "");
        if (isLong(parts[i - 1])) text = text.replace(/^\n/, "");
        if (text) line.append(el("span", { className: "lit", text }));
        continue;
      }
      const k = (counts[part.name] = (counts[part.name] ?? -1) + 1);
      const value = Object.hasOwn(block.values, part.name) ? block.values[part.name] : "";
      if (block.long?.includes(part.name)) {
        const area = el("textarea", {
          className: "long-input",
          rows: "6",
          maxlength: String(LIMITS.longValue),
          placeholder: "Describe your idea",
          dataset: { name: part.name, focus: `slot:${part.name}:${k}`, slot: "" },
        });
        area.value = value;
        line.append(area);
      } else {
        const input = el("input", {
          type: "text",
          className: "slot-input",
          autocomplete: "off",
          maxlength: String(LIMITS.value),
          placeholder: humanize(part.name),
          dataset: { name: part.name, focus: `slot:${part.name}:${k}`, slot: "" },
        });
        input.value = value;
        sizeInput(input);
        line.append(input);
      }
    }
    return line;
  }

  function buildBody(block) {
    if (block.type === "snippet") return buildSnippetBody(block);
    if (block.type === "text") {
      const area = el("textarea", { className: "text-input", rows: "3", maxlength: "10000", placeholder: "Write a paragraph…", dataset: { field: "text", focus: "text" } });
      area.value = block.text;
      return el("div", { className: "text-body" }, [area]);
    }
    const select = el(
      "select",
      { className: "level-input", dataset: { field: "level", focus: "level" } },
      HEADING_LEVELS.map((level) => el("option", { value: String(level), text: `H${level}` })),
    );
    select.value = String(block.level);
    const input = el("input", { type: "text", className: "heading-input", maxlength: "200", autocomplete: "off", placeholder: "Heading", dataset: { field: "heading", focus: "text" } });
    input.value = block.text;
    return el("div", { className: "heading-body" }, [select, input]);
  }

  function build(block) {
    const titleId = `bt-${block.id}`;
    const li = el("li", { className: `block block-${block.type}`, dataset: { id: block.id }, "aria-labelledby": titleId }, [
      el("div", { className: "block-bar" }, [
        el("span", { className: "handle", draggable: "true", title: "Drag to reorder", "aria-hidden": "true", dataset: { focus: "handle" } }),
        el("span", { className: "block-title", id: titleId }, [el("span", { className: "block-num" }), el("span", { className: "block-kind" })]),
        el("div", { className: "block-actions" }, [
          actionButton("up", "↑"),
          actionButton("down", "↓"),
          actionButton("duplicate", "Duplicate"),
          actionButton("delete", "Delete", { className: "act act-delete danger" }),
        ]),
      ]),
      buildBody(block),
    ]);
    li.querySelector(".block-kind").textContent = kindLabel(block, ctx);
    return li;
  }

  // Labels that depend on the position of the block.
  function label(li, block, index, total) {
    const n = index + 1;
    li.querySelector(".block-num").textContent = `${n}`;
    const set = (action, text, disabled) => {
      const button = li.querySelector(`[data-action="${action}"]`);
      button.setAttribute("aria-label", text);
      button.title = text;
      // aria-disabled instead of disabled, so a focused button keeps focus at the edges.
      if (disabled) button.setAttribute("aria-disabled", "true");
      else button.removeAttribute("aria-disabled");
    };
    set("up", `Move block ${n} up`, index === 0);
    set("down", `Move block ${n} down`, index === total - 1);
    set("duplicate", `Duplicate block ${n}`, false);
    set("delete", `Delete block ${n}`, false);
    if (block.type === "snippet") {
      for (const input of li.querySelectorAll("[data-slot]")) {
        input.setAttribute("aria-label", `${humanize(input.dataset.name)}, blank in block ${n}`);
      }
    } else if (block.type === "text") {
      li.querySelector(".text-input").setAttribute("aria-label", `Paragraph text, block ${n}`);
    } else {
      li.querySelector(".level-input").setAttribute("aria-label", `Heading level, block ${n}`);
      li.querySelector(".heading-input").setAttribute("aria-label", `Heading text, block ${n}`);
    }
  }

  // --- rendering ---------------------------------------------------------------------------

  function focusTarget(focus) {
    if (!focus) return;
    if (!focus.id) {
      $("add-text").focus();
      return;
    }
    const li = nodes.get(focus.id);
    if (!li) return;
    let target = null;
    if (focus.target === "first") target = li.querySelector("[data-slot], .text-input, .heading-input") ?? li.querySelector('[data-action="delete"]');
    else if (focus.target === "keep") target = focus.element?.isConnected ? focus.element : null;
    else if (focus.target === "handle") target = li.querySelector('[data-action="up"]');
    else target = li.querySelector(`[data-action="${focus.target}"]`);
    if (!target) return;
    const selection = focus.selection;
    target.focus({ preventScroll: true });
    if (selection && "setSelectionRange" in target) {
      try {
        target.setSelectionRange(selection[0], selection[1]);
      } catch {
        // not a text control
      }
    }
    scrollIntoViewIfNeeded(li);
  }

  function render(focus) {
    const blocks = ctx.state.blocks;
    const wanted = new Set(blocks.map((b) => b.id));
    for (const [id, li] of nodes) {
      if (!wanted.has(id)) {
        li.remove();
        nodes.delete(id);
      }
    }
    blocks.forEach((block, index) => {
      let li = nodes.get(block.id);
      if (!li) {
        li = build(block);
        nodes.set(block.id, li);
      }
      const current = list.children[index];
      if (current !== li) list.insertBefore(li, current ?? null);
      label(li, block, index, blocks.length);
    });
    empty.hidden = blocks.length > 0;
    list.hidden = blocks.length === 0;
    for (const area of list.querySelectorAll("textarea")) autoGrow(area);
    focusTarget(focus);
  }

  // --- events --------------------------------------------------------------------------------

  const blockOf = (node) => node?.closest?.("li.block");

  list.addEventListener("input", (event) => {
    const target = event.target;
    const li = blockOf(target);
    if (!li) return;
    const id = li.dataset.id;
    if (target.matches("[data-slot]")) {
      // The same placeholder can appear more than once: keep all copies in step.
      for (const other of li.querySelectorAll(`[data-slot][data-name="${target.dataset.name}"]`)) {
        if (other !== target) other.value = target.value;
        if (other.matches("input")) sizeInput(other);
      }
      ctx.ops.update(id, { name: target.dataset.name, value: target.value });
    } else if (target.matches(".text-input")) {
      ctx.ops.update(id, { text: target.value });
    } else if (target.matches(".heading-input")) {
      ctx.ops.update(id, { text: target.value });
    }
    if (target.matches("textarea")) autoGrow(target);
  });

  list.addEventListener("change", (event) => {
    const li = blockOf(event.target);
    if (li && event.target.matches(".level-input")) ctx.ops.update(li.dataset.id, { level: Number(event.target.value) });
  });

  list.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    const li = blockOf(button);
    if (!li || button.getAttribute("aria-disabled") === "true") return;
    const id = li.dataset.id;
    const action = button.dataset.action;
    if (action === "up") ctx.ops.move(id, -1);
    else if (action === "down") ctx.ops.move(id, 1);
    else if (action === "duplicate") ctx.ops.duplicate(id);
    else if (action === "delete") ctx.ops.remove(id);
  });

  list.addEventListener("keydown", (event) => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    const li = blockOf(event.target);
    if (!li) return;
    event.preventDefault();
    const element = document.activeElement;
    const selection = "selectionStart" in element && element.selectionStart !== null ? [element.selectionStart, element.selectionEnd] : null;
    ctx.ops.move(li.dataset.id, event.key === "ArrowUp" ? -1 : 1, { id: li.dataset.id, target: "keep", element, selection });
  });

  // Drag and drop by the handle (buttons and Alt+arrows do the same without a pointer).
  function clearIndicators() {
    for (const node of list.querySelectorAll(".drop-before, .drop-after, .dragging")) node.classList.remove("drop-before", "drop-after", "dragging");
  }

  function dropIndex(clientY) {
    const items = [...list.children];
    for (const [i, li] of items.entries()) {
      const rect = li.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) return i;
    }
    return items.length;
  }

  list.addEventListener("dragstart", (event) => {
    const handle = event.target.closest?.(".handle");
    if (!handle) return;
    const li = blockOf(handle);
    dragId = li.dataset.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-snippet-writer-block", dragId);
    try {
      event.dataTransfer.setDragImage(li, 16, 16);
    } catch {
      // older browsers
    }
    li.classList.add("dragging");
  });

  list.addEventListener("dragover", (event) => {
    if (!dragId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const index = dropIndex(event.clientY);
    for (const node of list.querySelectorAll(".drop-before, .drop-after")) node.classList.remove("drop-before", "drop-after");
    const items = list.children;
    if (index < items.length) items[index].classList.add("drop-before");
    else items[items.length - 1]?.classList.add("drop-after");
  });

  list.addEventListener("drop", (event) => {
    if (!dragId) return;
    event.preventDefault();
    const insertion = dropIndex(event.clientY);
    const from = ctx.state.blocks.findIndex((b) => b.id === dragId);
    const id = dragId;
    dragId = null;
    clearIndicators();
    if (from >= 0) ctx.ops.moveTo(id, insertion > from ? insertion - 1 : insertion);
  });

  list.addEventListener("dragend", () => {
    dragId = null;
    clearIndicators();
  });

  return { render };
}
