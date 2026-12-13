// Draws the repository diagram as SVG and shows details for the selected part.

import { EDGES, LAYOUTS, NODES, connections, edgeGeometry, layoutFor, nodeBox, nodeById } from "./diagram.js";
import { h, s } from "./dom.js";

export function initDiagram() {
  const canvas = document.getElementById("diagram-canvas");
  const title = document.getElementById("node-detail-title");
  const text = document.getElementById("node-detail-text");
  const paths = document.getElementById("node-detail-paths");
  const links = document.getElementById("node-detail-links");
  const list = document.getElementById("connections");

  let layoutName = null;
  let selected = null;

  list.replaceChildren(...EDGES.map((edge) => h("li", { text: edge.text })));

  function render(name) {
    layoutName = name;
    const layout = LAYOUTS[name];
    const geometry = edgeGeometry(name);
    const defs = s("defs", {}, [
      s("marker", { id: "arrow", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" }, [
        s("path", { d: "M 0 0 L 10 5 L 0 10 z", className: "arrow-head" }),
      ]),
      s("marker", { id: "arrow-on", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" }, [
        s("path", { d: "M 0 0 L 10 5 L 0 10 z", className: "arrow-head on" }),
      ]),
    ]);

    const edges = s("g", { className: "edges", "aria-hidden": "true" }, geometry.map((g) => {
      const group = s("g", { className: `edge edge-${g.kind}`, dataset: { from: g.edge.from, to: g.edge.to } }, [
        s("path", { d: g.d, className: "edge-line", "marker-end": "url(#arrow)" }),
      ]);
      if (g.label) {
        const label = s("text", { x: g.label.x, y: g.label.y, className: "edge-label", "text-anchor": g.label.anchor ?? "middle", "dominant-baseline": "middle", text: g.edge.label });
        group.append(label);
      }
      return group;
    }));

    const nodes = s("g", { className: "nodes" }, NODES.map((node) => {
      const box = nodeBox(name, node.id);
      const group = s("g", {
        className: `node kind-${node.kind}`,
        tabindex: "0",
        role: "button",
        "aria-pressed": node.id === selected ? "true" : "false",
        "aria-label": `${node.label}: ${node.sub}`,
        dataset: { node: node.id },
      }, [
        s("rect", { x: box.x, y: box.y, width: box.w, height: box.h, rx: "10", className: "node-box" }),
        s("text", { x: box.cx, y: box.cy - 8, className: "node-label", "text-anchor": "middle", "dominant-baseline": "middle", text: node.label }),
        s("text", { x: box.cx, y: box.cy + 12, className: "node-sub", "text-anchor": "middle", "dominant-baseline": "middle", text: node.sub }),
      ]);
      return group;
    }));

    const svg = s("svg", {
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      className: `diagram-svg layout-${name}`,
      role: "group",
      "aria-label": "Repository diagram",
      dataset: { layout: name },
    }, [defs, edges, nodes]);
    canvas.replaceChildren(svg);
    highlight();
  }

  function highlight() {
    const svg = canvas.querySelector("svg");
    if (!svg) return;
    svg.classList.toggle("has-selection", Boolean(selected));
    for (const node of svg.querySelectorAll(".node")) {
      const id = node.dataset.node;
      const on = id === selected;
      const near = selected && EDGES.some((e) => (e.from === selected && e.to === id) || (e.to === selected && e.from === id));
      node.setAttribute("aria-pressed", on ? "true" : "false");
      node.classList.toggle("selected", on);
      node.classList.toggle("near", Boolean(near));
    }
    for (const edge of svg.querySelectorAll(".edge")) {
      const on = Boolean(selected) && (edge.dataset.from === selected || edge.dataset.to === selected);
      edge.classList.toggle("on", on);
      edge.querySelector(".edge-line").setAttribute("marker-end", on ? "url(#arrow-on)" : "url(#arrow)");
    }
  }

  function select(id) {
    const node = nodeById(id);
    if (!node) return;
    selected = selected === id ? null : id;
    highlight();
    if (!selected) {
      title.textContent = "Select a part";
      text.textContent = "Choose a box in the diagram, with a click or with Tab and Enter, to see what it is for and what it connects to.";
      paths.replaceChildren();
      links.replaceChildren();
      return;
    }
    title.textContent = node.label;
    text.textContent = node.text;
    paths.replaceChildren(...node.paths.map((p) => h("li", {}, [h("code", { text: p })])));
    links.replaceChildren(...connections(id).map((c) =>
      h("li", { className: c.direction }, [
        h("span", { className: "dir", text: c.direction === "out" ? "→" : "←", "aria-hidden": "true" }),
        h("span", { text: c.text }),
      ])));
  }

  canvas.addEventListener("click", (event) => {
    const node = event.target.closest(".node");
    if (node) select(node.dataset.node);
  });
  canvas.addEventListener("keydown", (event) => {
    const node = event.target.closest(".node");
    if (!node) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(node.dataset.node);
    } else if (event.key === "Escape" && selected) {
      select(selected);
    }
  });

  const update = () => {
    const name = layoutFor(canvas.clientWidth || window.innerWidth);
    if (name !== layoutName) {
      const focused = document.activeElement?.closest?.(".node")?.dataset.node;
      render(name);
      if (focused) canvas.querySelector(`[data-node="${focused}"]`)?.focus();
    }
  };
  // Re-render in the next frame: drawing changes the canvas height, and doing
  // that inside the observer callback would trip the ResizeObserver loop limit.
  let frame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  }).observe(canvas);
  update();
}
