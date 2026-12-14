// Smart guides and snapping for absolutely positioned elements, plus align and distribute.
// Rectangles are { x, y, w, h } in the same coordinate space (the canvas viewport).

/**
 * Snap a moving rectangle to the edges and centres of the container and sibling
 * rectangles. When nothing is within `threshold`, positions snap to `grid` (the spacing
 * scale step), measured from the container's top-left corner.
 * Returns { x, y, guides: [{ axis: "x"|"y", pos, from, to }] }.
 */
export function snapRect(rect, { container, siblings = [], threshold = 6, grid = 0, snap = true } = {}) {
  if (!snap) return { x: rect.x, y: rect.y, guides: [] };
  const targets = [];
  if (container) targets.push({ r: container, inner: true });
  for (const s of siblings) targets.push({ r: s, inner: false });
  const xs = [];
  const ys = [];
  for (const { r } of targets) {
    xs.push({ v: r.x, r }, { v: r.x + r.w / 2, r }, { v: r.x + r.w, r });
    ys.push({ v: r.y, r }, { v: r.y + r.h / 2, r }, { v: r.y + r.h, r });
  }
  const best = (edges, cands) => {
    let found = null;
    for (const [offset, value] of edges) {
      for (const c of cands) {
        const d = Math.abs(value - c.v);
        if (d <= threshold && (!found || d < found.d)) found = { d, delta: c.v - value, line: c.v, offset, r: c.r };
      }
    }
    return found;
  };
  const sx = best([[0, rect.x], [rect.w / 2, rect.x + rect.w / 2], [rect.w, rect.x + rect.w]], xs);
  const sy = best([[0, rect.y], [rect.h / 2, rect.y + rect.h / 2], [rect.h, rect.y + rect.h]], ys);
  let x = rect.x;
  let y = rect.y;
  const guides = [];
  const ox = container ? container.x : 0;
  const oy = container ? container.y : 0;
  if (sx) {
    x += sx.delta;
    guides.push({ axis: "x", pos: sx.line, from: Math.min(rect.y, sx.r.y), to: Math.max(rect.y + rect.h, sx.r.y + sx.r.h) });
  } else if (grid > 0) {
    x = ox + Math.round((rect.x - ox) / grid) * grid;
  }
  if (sy) {
    y += sy.delta;
    guides.push({ axis: "y", pos: sy.line, from: Math.min(rect.x, sy.r.x), to: Math.max(rect.x + rect.w, sy.r.x + sy.r.w) });
  } else if (grid > 0) {
    y = oy + Math.round((rect.y - oy) / grid) * grid;
  }
  return { x, y, guides };
}

/** Snap a resized rectangle's right/bottom edges (top-left fixed). Returns { w, h, guides }. */
export function snapSize(rect, opts = {}) {
  const corner = { x: rect.x + rect.w, y: rect.y + rect.h, w: 0, h: 0 };
  const s = snapRect(corner, opts);
  return { w: Math.max(4, s.x - rect.x), h: Math.max(4, s.y - rect.y), guides: s.guides };
}

/**
 * Align rectangles: "left" | "center" | "right" | "top" | "middle" | "bottom".
 * Returns new { x, y } for each rect (same order).
 */
export function alignRects(rects, how) {
  if (!rects.length) return [];
  const minX = Math.min(...rects.map((r) => r.x));
  const maxX = Math.max(...rects.map((r) => r.x + r.w));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxY = Math.max(...rects.map((r) => r.y + r.h));
  return rects.map((r) => {
    switch (how) {
      case "left": return { x: minX, y: r.y };
      case "center": return { x: (minX + maxX) / 2 - r.w / 2, y: r.y };
      case "right": return { x: maxX - r.w, y: r.y };
      case "top": return { x: r.x, y: minY };
      case "middle": return { x: r.x, y: (minY + maxY) / 2 - r.h / 2 };
      case "bottom": return { x: r.x, y: maxY - r.h };
      default: throw new Error(`unknown alignment ${how}`);
    }
  });
}

/** Distribute rectangles with equal gaps along "horizontal" or "vertical". Needs 3+. */
export function distributeRects(rects, axis) {
  if (rects.length < 3) return rects.map((r) => ({ x: r.x, y: r.y }));
  const key = axis === "horizontal" ? "x" : "y";
  const size = axis === "horizontal" ? "w" : "h";
  const order = rects.map((r, i) => ({ r, i })).sort((a, b) => a.r[key] - b.r[key]);
  const start = order[0].r[key];
  const end = Math.max(...rects.map((r) => r[key] + r[size]));
  const total = rects.reduce((s, r) => s + r[size], 0);
  const gap = (end - start - total) / (rects.length - 1);
  const out = rects.map((r) => ({ x: r.x, y: r.y }));
  let pos = start;
  for (const { r, i } of order) {
    out[i][key] = pos;
    pos += r[size] + gap;
  }
  return out;
}
