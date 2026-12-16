// Shortest paths on a small network (Dijkstra) for the "route around a broken link" demo.

/**
 * A small, made-up network of autonomous systems. Link costs are illustrative delays in ms.
 * x/y are positions in the demo drawing (viewBox 0 0 600 320).
 */
export const DEMO_NETWORK = Object.freeze({
  nodes: [
    { id: "A", x: 70, y: 160 },
    { id: "B", x: 230, y: 70 },
    { id: "C", x: 400, y: 80 },
    { id: "D", x: 220, y: 250 },
    { id: "F", x: 390, y: 250 },
    { id: "E", x: 540, y: 160 },
  ],
  links: [
    { id: "A-B", a: "A", b: "B", ms: 5 },
    { id: "A-D", a: "A", b: "D", ms: 3 },
    { id: "B-C", a: "B", b: "C", ms: 10 },
    { id: "B-E", a: "B", b: "E", ms: 25 },
    { id: "C-E", a: "C", b: "E", ms: 6 },
    { id: "D-C", a: "D", b: "C", ms: 15 },
    { id: "D-F", a: "D", b: "F", ms: 8 },
    { id: "F-E", a: "F", b: "E", ms: 12 },
  ],
  from: "A",
  to: "E",
});

export const LINK_IDS = DEMO_NETWORK.links.map((l) => l.id);

/**
 * Dijkstra's algorithm. `broken` is a Set of link ids that cannot be used.
 * Returns { nodes, links, cost } for the cheapest path, or null when `to` cannot be reached.
 * Ties are broken by node id so the result is deterministic.
 */
export function shortestPath(network, from, to, broken = new Set()) {
  const ids = new Set(network.nodes.map((n) => n.id));
  if (!ids.has(from) || !ids.has(to)) return null;
  const adjacent = new Map([...ids].map((id) => [id, []]));
  for (const link of network.links) {
    if (broken.has(link.id) || !(link.ms >= 0)) continue;
    adjacent.get(link.a)?.push({ to: link.b, link });
    adjacent.get(link.b)?.push({ to: link.a, link });
  }
  const dist = new Map([...ids].map((id) => [id, Infinity]));
  const prev = new Map();
  const done = new Set();
  dist.set(from, 0);
  while (done.size < ids.size) {
    let current = null;
    for (const id of [...ids].sort()) {
      if (!done.has(id) && dist.get(id) < Infinity && (current === null || dist.get(id) < dist.get(current))) current = id;
    }
    if (current === null) break;
    if (current === to) break;
    done.add(current);
    for (const edge of adjacent.get(current)) {
      const candidate = dist.get(current) + edge.link.ms;
      if (candidate < dist.get(edge.to)) {
        dist.set(edge.to, candidate);
        prev.set(edge.to, { node: current, link: edge.link.id });
      }
    }
  }
  if (dist.get(to) === Infinity) return null;
  const nodes = [to];
  const links = [];
  for (let at = to; at !== from; ) {
    const step = prev.get(at);
    links.unshift(step.link);
    nodes.unshift(step.node);
    at = step.node;
  }
  return { nodes, links, cost: dist.get(to) };
}
