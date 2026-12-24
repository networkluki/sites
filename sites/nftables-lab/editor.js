// The text area with line numbers, marks and coloured lines. Only the lines in view are drawn, so a long
// file costs no more than a short one. The text itself is always the text area's own value.
import { h } from "./dom.js?v=7b76a23bcf";
import { MARKS } from "./trace.js?v=7b76a23bcf";

const EXTRA = 3; // lines drawn above and below the view

export function createEditor({ source, gutter, bands }) {
  let marks = new Map();
  let count = 1;
  const numbers = h("div", { class: "rows" });
  const stripes = h("div", { class: "rows" });
  gutter.replaceChildren(numbers);
  bands.replaceChildren(stripes);

  function draw() {
    const style = getComputedStyle(source);
    const line = Number.parseFloat(style.lineHeight) || 20;
    const top = source.scrollTop;
    const first = Math.max(0, Math.floor(top / line) - EXTRA);
    const last = Math.min(count, Math.ceil((top + source.clientHeight) / line) + EXTRA);
    const shift = `translateY(${first * line - top + Number.parseFloat(style.paddingTop)}px)`;
    const left = [];
    const right = [];
    for (let n = first + 1; n <= last; n += 1) {
      const mark = marks.get(n);
      left.push(h("div", { class: "ln", attrs: mark ? { "data-mark": mark.kind } : {} }, h("span", { class: "mk", text: mark?.first ? mark.sign : "" }), h("span", { class: "no", text: String(n) })));
      right.push(h("div", { class: "band", attrs: mark ? { "data-mark": mark.kind } : {} }));
    }
    numbers.replaceChildren(...left);
    stripes.replaceChildren(...right);
    numbers.style.setProperty("transform", shift);
    stripes.style.setProperty("transform", shift);
    gutter.style.setProperty("--digits", String(Math.max(3, String(count).length)));
  }
  source.addEventListener("scroll", draw, { passive: true });
  if (typeof ResizeObserver === "function") new ResizeObserver(draw).observe(source);

  return {
    draw,
    /** lineMarks: Map line → { mark, end }; errors and notes: lists of { line }. */
    mark(lineMarks, errors, notes) {
      marks = new Map();
      for (const [line, { mark, end }] of lineMarks) for (let n = line; n <= Math.min(end, line + 400); n += 1) marks.set(n, { kind: mark, sign: MARKS[mark], first: n === line });
      for (const n of notes) if (!["accept", "drop", "reject", "yes"].includes(marks.get(n.line)?.kind)) marks.set(n.line, { kind: "maybe", sign: "?", first: true });
      for (const e of errors) marks.set(e.line, { kind: "error", sign: "!", first: true });
      draw();
    },
    /** Scrolls the text so that a line can be seen, without taking the focus. */
    reveal(line) {
      const height = Number.parseFloat(getComputedStyle(source).lineHeight) || 20;
      const at = (line - 1) * height;
      if (at < source.scrollTop || at + 2 * height > source.scrollTop + source.clientHeight) source.scrollTop = Math.max(0, at - source.clientHeight / 2);
      draw();
    },
    recount() {
      let n = 1;
      for (let i = source.value.indexOf("\n"); i >= 0; i = source.value.indexOf("\n", i + 1)) n += 1;
      count = n;
    },
    /** Selects a place in the text and scrolls it into view. */
    go(line, col = 1, end = null) {
      const text = source.value;
      let start = 0;
      for (let n = 1; n < line; n += 1) {
        const next = text.indexOf("\n", start);
        if (next < 0) break;
        start = next + 1;
      }
      let stop = text.indexOf("\n", start);
      if (stop < 0) stop = text.length;
      const from = Math.min(start + Math.max(0, col - 1), stop);
      source.focus({ preventScroll: true });
      source.setSelectionRange(end === null ? start : from, end === null ? stop : Math.min(start + Math.max(end - 1, col), stop));
      const height = Number.parseFloat(getComputedStyle(source).lineHeight) || 20;
      source.scrollTop = Math.max(0, (line - 1) * height - source.clientHeight / 3);
      source.scrollLeft = 0;
      draw();
      source.scrollIntoView({ block: "nearest" });
    },
  };
}
