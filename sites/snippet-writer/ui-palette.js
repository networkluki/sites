// Command palette (Ctrl/Cmd+K): fuzzy search over every snippet, arrow keys to choose,
// Enter to insert. Uses <dialog> for focus containment and Escape handling.

import { $, el, highlighted } from "./dom.js";
import { rankItems } from "./library.js";

const LIMIT = 50;

export function createPalette(ctx) {
  const dialog = $("palette");
  const input = $("palette-input");
  const list = $("palette-list");
  const status = $("palette-status");
  const openButton = $("open-palette");
  let results = [];
  let active = 0;
  let frame = 0;

  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  $("palette-kbd").textContent = isMac ? "⌘K" : "Ctrl K";

  function setActive(index, scroll = true) {
    if (!results.length) {
      input.removeAttribute("aria-activedescendant");
      return;
    }
    active = (index + results.length) % results.length;
    for (const [i, option] of [...list.children].entries()) option.setAttribute("aria-selected", String(i === active));
    const option = list.children[active];
    input.setAttribute("aria-activedescendant", option.id);
    if (scroll) option.scrollIntoView({ block: "nearest" });
  }

  function render() {
    frame = 0;
    const items = ctx.allItems().filter((item) => !(item.builtin && ctx.state.library.hidden.includes(item.id)));
    const ranked = rankItems(items, input.value, LIMIT);
    results = ranked.results;
    list.replaceChildren(
      ...results.map(({ item, ranges }, i) =>
        el("li", { id: `pal-opt-${i}`, role: "option", className: "palette-option", "aria-selected": "false", dataset: { index: String(i) } }, [
          el("span", { className: "opt-title" }, [highlighted(item.title, ranges)]),
          el("span", { className: "opt-meta" }, [item.groupName, item.label ? ` · ${item.label} (${item.labelEn})` : ""]),
        ]),
      ),
    );
    if (!input.value.trim()) status.textContent = `${ranked.total} snippets. Type to search.`;
    else if (!ranked.total) status.textContent = "No snippets match.";
    else status.textContent = ranked.total > LIMIT ? `Showing the best ${LIMIT} of ${ranked.total} matches.` : `${ranked.total} match${ranked.total === 1 ? "" : "es"}.`;
    setActive(0, false);
    list.scrollTop = 0;
  }

  function open() {
    if (dialog.open) return;
    input.value = "";
    render();
    dialog.showModal();
    input.focus();
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  function choose(index) {
    const result = results[index];
    if (!result) return;
    close();
    ctx.ops.insertItem(result.item);
  }

  // Typing schedules one refresh per frame. Navigation keys and Enter run a pending
  // refresh first, or the refresh would reset the choice they just made. Clicks need no
  // flush: they pick from the list on screen, which matches `results` until it refreshes.
  function flush() {
    if (!frame) return;
    cancelAnimationFrame(frame);
    render();
  }

  input.addEventListener("input", () => {
    if (!frame) frame = requestAnimationFrame(render);
  });
  input.addEventListener("keydown", (event) => {
    if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Enter"].includes(event.key)) flush();
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive(active + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(active - 1);
    } else if (event.key === "PageDown") {
      event.preventDefault();
      setActive(Math.min(active + 8, results.length - 1));
    } else if (event.key === "PageUp") {
      event.preventDefault();
      setActive(Math.max(active - 8, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(active);
    }
  });
  list.addEventListener("click", (event) => {
    const option = event.target.closest("[role=option]");
    if (option) choose(Number(option.dataset.index));
  });
  list.addEventListener("mousemove", (event) => {
    const option = event.target.closest("[role=option]");
    if (option && Number(option.dataset.index) !== active) setActive(Number(option.dataset.index), false);
  });
  // Clicking the backdrop (outside the dialog box) closes it.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  $("palette-close").addEventListener("click", close);
  openButton.addEventListener("click", open);

  return {
    open,
    close,
    isOpen: () => dialog.open,
    toggle: () => (dialog.open ? close() : open()),
  };
}
