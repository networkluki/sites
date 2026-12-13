// Builds the inline SVG diagram with DOM APIs (no innerHTML) and handles
// highlighting for step mode and node selection.
import { EDGES, HEADER_FIELDS, LAYOUTS, NODES, edgePath, headerFieldRects, pick, sidePath } from "./content.js";

const SVG = "http://www.w3.org/2000/svg";

function el(name, attrs = {}, text) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Split a label into lines of at most maxChars characters (on spaces). */
export function wrapText(text, maxChars) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    if (line && (line + " " + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function rectsFor(layoutName) {
  const layout = LAYOUTS[layoutName];
  const rects = { ...layout.nodes };
  Object.assign(rects, headerFieldRects(layout.nodes.block));
  return rects;
}

/**
 * Create the diagram inside `container`. onSelect(id) is called when a node is
 * activated. Returns an API to re-render, highlight and select.
 */
export function createDiagram(container, { onSelect }) {
  let layoutName = "wide";
  let consensus = "pow";
  let highlight = null; // { nodes: Set, edges: Set } or null
  let selected = null;
  let svg = null;
  const nodeEls = new Map();
  const edgeEls = new Map();

  function render() {
    const layout = LAYOUTS[layoutName];
    const rects = rectsFor(layoutName);
    nodeEls.clear();
    edgeEls.clear();
    svg = el("svg", {
      id: "diagram",
      viewBox: layout.viewBox.join(" "),
      "aria-labelledby": "diagram-svg-title diagram-svg-desc",
      "data-layout": layoutName,
      "data-consensus": consensus,
      class: "diagram",
    });
    svg.append(el("title", { id: "diagram-svg-title" }, "Diagram: how a cryptocurrency payment works"));
    svg.append(
      el(
        "desc",
        { id: "diagram-svg-desc" },
        "Private key, public key and address lead to a signed transaction, which is broadcast to the peer-to-peer network, waits in the mempool, is packed into a block by a miner or validator, secured by proof of work or proof of stake, appended to the blockchain and confirmed.",
      ),
    );
    const defs = el("defs");
    for (const [id, cls] of [
      ["arrow", "arrow"],
      ["arrow-active", "arrow arrow-active"],
    ]) {
      const marker = el("marker", { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" });
      marker.append(el("path", { d: "M 0 0 L 10 5 L 0 10 z", class: cls }));
      defs.append(marker);
    }
    svg.append(defs);

    // Edges first so nodes sit on top of them.
    const edgeLayer = el("g", { class: "edges" });
    const margin = layout.viewBox[2] - 18;
    for (const edge of EDGES) {
      const a = rects[edge.from];
      const b = rects[edge.to];
      // In the tall layout an edge that skips nodes runs down the right-hand margin.
      const skips = layoutName === "tall" && Math.abs(b[1] - (a[1] + a[3])) > 60 && b[1] > a[1];
      const route = skips ? sidePath(a, b, margin) : edgePath(a, b);
      const g = el("g", { class: "edge", "data-id": edge.id });
      g.append(el("path", { d: route.d, class: "edge-line", "marker-end": "url(#arrow)" }));
      const anchor = route.axis === "v" ? "start" : "middle";
      const label = el("text", { x: route.labelX, y: route.labelY, class: "edge-label", "text-anchor": anchor }, pick(edge, "label", consensus));
      // Side routes run along the right margin: write their label along the line.
      if (route.axis === "side") label.setAttribute("transform", `rotate(90 ${margin + 8} ${route.labelY})`), label.setAttribute("x", margin + 8);
      g.append(label);
      edgeLayer.append(g);
      edgeEls.set(edge.id, g);
    }
    svg.append(edgeLayer);

    const nodeLayer = el("g", { class: "nodes" });
    for (const node of NODES) {
      if (node.parent) continue;
      nodeLayer.append(buildNode(node, rects[node.id], rects));
    }
    svg.append(nodeLayer);

    container.replaceChildren(svg);
    applyHighlight();
  }

  function focusable(g, node, label) {
    g.setAttribute("role", "button");
    g.setAttribute("tabindex", "0");
    g.setAttribute("aria-label", label);
    g.setAttribute("aria-pressed", "false");
    g.dataset.id = node.id;
    g.addEventListener("click", (event) => {
      event.stopPropagation();
      onSelect(node.id);
    });
    g.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        onSelect(node.id);
      }
    });
    nodeEls.set(node.id, g);
  }

  function buildNode(node, rect, rects) {
    const [x, y, w, h] = rect;
    const label = pick(node, "label", consensus);
    const sub = pick(node, "sub", consensus);
    const g = el("g", { class: `node node-${node.id}` });
    focusable(g, node, sub ? `${label}: ${sub}` : label);
    g.append(el("rect", { x, y, width: w, height: h, rx: 10, class: "node-box" }));
    if (node.id === "block") {
      g.append(el("text", { x: x + 14, y: y + 24, class: "node-label" }, layoutName === "wide" ? "Block" : "Block"));
      g.append(el("text", { x: x + 14, y: y + 40, class: "node-sub" }, "Header fields (select one):"));
      for (const fieldId of HEADER_FIELDS) {
        const field = NODES.find((n) => n.id === fieldId);
        const [fx, fy, fw, fh] = rects[fieldId];
        const fg = el("g", { class: "node field" });
        const fieldLabel = pick(field, "label", consensus);
        focusable(fg, field, `Block header field: ${fieldLabel}`);
        fg.append(el("rect", { x: fx, y: fy, width: fw, height: fh, rx: 5, class: "field-box" }));
        fg.append(el("text", { x: fx + 10, y: fy + fh / 2 + 5, class: "field-label" }, fieldLabel));
        if (consensus === "pos" && (fieldId === "nonce" || fieldId === "target")) fg.classList.add("unused");
        g.append(fg);
      }
      return g;
    }
    const maxChars = Math.floor((w - 24) / 8.2);
    const lines = wrapText(label, maxChars);
    const subLines = sub ? wrapText(sub, Math.floor((w - 24) / 6.6)) : [];
    const total = lines.length * 19 + subLines.length * 15;
    let ty = y + (h - total) / 2 + 15;
    if (node.id === "chain") ty = y + 22;
    for (const line of lines) {
      g.append(el("text", { x: x + w / 2, y: ty, class: "node-label", "text-anchor": "middle" }, line));
      ty += 19;
    }
    for (const line of subLines) {
      g.append(el("text", { x: x + w / 2, y: ty - 3, class: "node-sub", "text-anchor": "middle" }, line));
      ty += 15;
    }
    if (node.id === "chain") {
      // Three little blocks, each pointing back to the previous one.
      const bw = Math.min(70, (w - 80) / 3);
      const by = y + h - 32;
      const gap = (w - 3 * bw) / 4;
      for (let i = 0; i < 3; i += 1) {
        const bx = x + gap + i * (bw + gap);
        g.append(el("rect", { x: bx, y: by, width: bw, height: 22, rx: 4, class: "mini-block" }));
        g.append(el("text", { x: bx + bw / 2, y: by + 15, class: "mini-label", "text-anchor": "middle" }, `#${101 + i}`));
        if (i > 0) g.append(el("path", { d: `M ${bx} ${by + 11} L ${bx - gap + 2} ${by + 11}`, class: "mini-link", "marker-end": "url(#arrow)" }));
      }
    }
    return g;
  }

  function applyHighlight() {
    if (!svg) return;
    svg.classList.toggle("stepping", Boolean(highlight));
    for (const [id, g] of nodeEls) {
      const active = Boolean(highlight?.nodes.has(id));
      g.classList.toggle("active", active);
      g.setAttribute("aria-pressed", String(id === selected));
      g.classList.toggle("selected", id === selected);
    }
    for (const [id, g] of edgeEls) {
      const active = Boolean(highlight?.edges.has(id));
      g.classList.toggle("active", active);
      g.querySelector("path").setAttribute("marker-end", active ? "url(#arrow-active)" : "url(#arrow)");
    }
  }

  return {
    setLayout(name) {
      if (name === layoutName || !LAYOUTS[name]) return;
      layoutName = name;
      render();
    },
    setConsensus(name) {
      if (name === consensus) return;
      consensus = name;
      render();
    },
    setHighlight(step) {
      highlight = step ? { nodes: new Set(step.nodes), edges: new Set(step.edges) } : null;
      applyHighlight();
    },
    select(id) {
      selected = id;
      applyHighlight();
    },
    focus(id) {
      nodeEls.get(id)?.focus();
    },
    render,
    get layout() {
      return layoutName;
    },
  };
}
