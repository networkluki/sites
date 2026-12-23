// The picture of the dependencies: a layout in rows, one row (or more) per step in the order.
// layout() is pure and tested; drawGraph() makes the SVG.
import { brief } from "./format.js?v=e264f95735";

export const NODE = Object.freeze({ height: 40, gapX: 12, gapY: 46, pad: 8, side: 34, min: 112, max: 170 });

/**
 * Places the units: { width, height, nodes: [{ name, x, y, w, h, off }], edges: [{ from, to, kind, d }] }.
 * waves: rows of names, first started first; off: units that are not started, placed last.
 */
export function layout(waves, off, links, width) {
  const w = Math.max(200, Math.floor(width));
  const inner = w - 2 * NODE.side;
  const perRow = Math.max(1, Math.floor((inner + NODE.gapX) / (NODE.min + NODE.gapX)));
  const nodeWidth = Math.min(NODE.max, Math.floor((inner - (perRow - 1) * NODE.gapX) / perRow));
  const nodes = [];
  let y = NODE.pad;
  const rowOf = new Map(); // y → [left edge, right edge]
  const place = (names, isOff) => {
    for (let i = 0; i < names.length; i += perRow) {
      const row = names.slice(i, i + perRow);
      const total = row.length * nodeWidth + (row.length - 1) * NODE.gapX;
      const left = NODE.side + (inner - total) / 2;
      row.forEach((name, k) => nodes.push({ name, x: left + k * (nodeWidth + NODE.gapX), y, w: nodeWidth, h: NODE.height, off: isOff }));
      rowOf.set(y, [left, left + total]);
      y += NODE.height + NODE.gapY;
    }
  };
  for (const wave of waves) place(wave, false);
  if (off.length) place(off, true);
  const find = new Map(nodes.map((n) => [n.name, n]));
  const shift = { requires: -14, wants: -14, after: 14 };
  const edges = [];
  const used = { left: 0, right: 0 }; // long lines so far on each side
  for (const { from, to, kind } of links) {
    // Order: the line goes from the one that is first to the one that waits. Need: from who needs to what is needed.
    const [a, b] = kind === "after" ? [find.get(to), find.get(from)] : [find.get(from), find.get(to)];
    if (!a || !b) continue;
    const x1 = a.x + a.w / 2 + shift[kind];
    const x2 = b.x + b.w / 2 + shift[kind];
    let d;
    if (a.y === b.y) {
      const right = b.x > a.x;
      const xa = right ? a.x + a.w : a.x;
      const xb = right ? b.x : b.x + b.w;
      const yy = a.y + a.h / 2 + (kind === "after" ? 8 : -8);
      // Next to each other: straight across. Otherwise under the units between them.
      d = Math.abs(xb - xa) <= NODE.gapX + 1 ? `M${xa} ${yy}L${xb} ${yy}` : `M${x1} ${a.y + a.h}C${x1} ${a.y + a.h + 26} ${x2} ${b.y + b.h + 26} ${x2} ${b.y + b.h}`;
    } else if (Math.abs(b.y - a.y) > NODE.height + NODE.gapY + 1) {
      // Past at least one row: round the outside, so that no line runs behind a unit it has nothing to do with.
      const [top, bottom] = a.y < b.y ? [a.y, b.y] : [b.y, a.y];
      const rows = [...rowOf].filter(([at]) => at >= top && at <= bottom).map(([, edge]) => edge);
      const right = kind === "after";
      const lane = 8 + (used[right ? "right" : "left"]++ % 6) * 4.5;
      const x = right ? Math.max(...rows.map((r) => r[1])) + lane : Math.min(...rows.map((r) => r[0])) - lane;
      const xa = right ? a.x + a.w : a.x;
      const xb = right ? b.x + b.w : b.x;
      // Where a row has several units, the line leaves the unit above or below it instead of through its neighbour.
      const [ya, yb] = [a.y + a.h / 2 + (b.y > a.y ? 8 : -8), b.y + b.h / 2 + (b.y > a.y ? -8 : 8)];
      const edgeOf = (n) => rowOf.get(n.y)[right ? 1 : 0];
      const between = (n, toward) => (toward ? n.y + n.h + 9 : n.y - 9);
      const start = Math.abs(edgeOf(a) - xa) < 1 ? `M${xa} ${ya}L${x} ${ya}` : `M${x1} ${b.y > a.y ? a.y + a.h : a.y}L${x1} ${between(a, b.y > a.y)}L${x} ${between(a, b.y > a.y)}`;
      const end = Math.abs(edgeOf(b) - xb) < 1 ? `L${x} ${yb}L${xb} ${yb}` : `L${x} ${between(b, a.y > b.y)}L${x2} ${between(b, a.y > b.y)}L${x2} ${a.y > b.y ? b.y + b.h : b.y}`;
      d = start + end;
    } else {
      const down = b.y > a.y;
      const ya = down ? a.y + a.h : a.y;
      const yb = down ? b.y : b.y + b.h;
      const bend = Math.min(36, Math.abs(yb - ya) / 2);
      d = `M${x1} ${ya}C${x1} ${ya + (down ? bend : -bend)} ${x2} ${yb - (down ? bend : -bend)} ${x2} ${yb}`;
    }
    edges.push({ from, to, kind, d });
  }
  return { width: w, height: Math.max(NODE.height + 2 * NODE.pad, y - NODE.gapY + NODE.pad + 4), nodes, edges };
}

const NS = "http://www.w3.org/2000/svg";
function s(tag, attrs, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}
/** Draws a layout. runs: name → result; selected: the unit whose links are highlighted. */
export function drawGraph(plan, runs, selected, label, lang) {
  const svg = s("svg", { viewBox: `0 0 ${plan.width} ${plan.height}`, width: plan.width, height: plan.height, role: "img", "aria-label": label });
  const marker = s("marker", { id: "arrow", viewBox: "0 0 8 8", refX: "7", refY: "4", markerWidth: "8", markerHeight: "8", orient: "auto-start-reverse", markerUnits: "userSpaceOnUse" }, s("path", { d: "M0 0L8 4L0 8Z", class: "arrow" }));
  svg.append(s("defs", {}, marker));
  const touches = (e) => selected && (e.from === selected || e.to === selected);
  for (const e of [...plan.edges].sort((a, b) => Number(Boolean(touches(a))) - Number(Boolean(touches(b))))) {
    const path = s("path", { d: e.d, class: `edge e-${e.kind}${touches(e) ? " lit" : selected ? " dim" : ""}` });
    if (e.kind === "after") path.setAttribute("marker-end", "url(#arrow)");
    svg.append(path);
  }
  for (const n of plan.nodes) {
    const run = runs.get(n.name);
    const dot = n.name.lastIndexOf(".");
    const base = n.name.slice(0, dot);
    const g = s("g", { class: `node${n.off ? " off" : ""}${run && run.result !== "done" ? " bad" : ""}${n.name === selected ? " selected" : ""}`, "data-unit": n.name },
      s("title", {}, n.name),
      s("rect", { x: n.x, y: n.y, width: n.w, height: n.h, rx: 7 }),
      s("text", { x: n.x + n.w / 2, y: n.y + 17 }, base.length > 17 ? `${base.slice(0, 16)}…` : base),
      s("text", { x: n.x + n.w / 2, y: n.y + 32, class: "sub" }, `${n.name.slice(dot)}${run && run.result === "done" ? ` · ${brief(run.ready, lang)}` : run ? " ✕" : ""}`));
    svg.append(g);
  }
  return svg;
}
