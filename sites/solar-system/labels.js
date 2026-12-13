// Screen-space helpers for labels and picking. Pure functions.

/**
 * Greedy label placement: items are considered in the given order (highest priority
 * first). A label is shown to the right of its point unless it would leave the view or
 * overlap a label already placed. Returns a Map id → { x, y } (top-left corner).
 */
export function layoutLabels(items, { width, height, gap = 6, margin = 2 } = {}) {
  const placed = [];
  const out = new Map();
  for (const item of items) {
    if (!item.visible || !Number.isFinite(item.x) || !Number.isFinite(item.y)) continue;
    const w = item.width ?? 60;
    const h = item.height ?? 18;
    const candidates = [
      [item.x + gap + (item.offset ?? 0), item.y - h / 2],
      [item.x - gap - (item.offset ?? 0) - w, item.y - h / 2],
      [item.x - w / 2, item.y - gap - (item.offset ?? 0) - h],
      [item.x - w / 2, item.y + gap + (item.offset ?? 0)],
    ];
    for (const [x, y] of candidates) {
      if (x < margin || y < margin || x + w > width - margin || y + h > height - margin) continue;
      const rect = { x, y, w, h };
      if (placed.some((p) => overlaps(p, rect))) continue;
      placed.push(rect);
      out.set(item.id, { x, y });
      break;
    }
  }
  return out;
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * The body under a screen point: candidates are { id, x, y, r, depth } with r the
 * projected radius in px. A point counts when it is within max(r, minRadius); among
 * hits the nearest to the camera wins, then the nearest on screen.
 */
export function pickAt(candidates, x, y, minRadius = 14) {
  let best = null;
  for (const c of candidates) {
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !(c.depth > 0)) continue;
    const d = Math.hypot(c.x - x, c.y - y);
    if (d > Math.max(c.r ?? 0, minRadius)) continue;
    const inside = d <= (c.r ?? 0);
    const score = inside ? c.depth : 1e12 + d;
    if (!best || score < best.score) best = { id: c.id, score };
  }
  return best ? best.id : null;
}
