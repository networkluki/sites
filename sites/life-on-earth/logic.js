// Pure logic: filters, search, how the timeline's labels are laid out, and the tree of life.
import { place } from "./time.js?v=f7e941184f";

const fold = (text) => text.toLocaleLowerCase("sv").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Entries that match the filters. Search looks in title and text in the chosen language. */
export function filterEntries(entries, { q = "", cats = [], cert = "all" }, lang) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    if (cats.length && !cats.includes(entry.cat)) return false;
    if (cert !== "all" && entry.certainty !== cert) return false;
    const text = words.length ? fold(`${entry[lang].title} ${entry[lang].text}`) : "";
    return words.every((word) => text.includes(word));
  });
}

/**
 * Lays out labels on lanes without overlap. The most important entries get a place first; those that
 * do not fit are gathered into groups on a lane of their own.
 * Returns { items: [{ entry, x, left, lane, width }], groups: [{ entries, x, left }] } in pixels.
 */
export function layout(entries, view, scale, { width, lanes, labelWidth, groupWidth = 44, gap = 4 }) {
  const items = [];
  const rest = [];
  const taken = Array.from({ length: lanes }, () => []);
  const visible = entries.filter((e) => e.ma <= view.from && e.ma >= view.to).map((entry) => ({ entry, x: place(entry.ma, view, scale) * width }));
  const ordered = [...visible].sort((a, b) => b.entry.importance - a.entry.importance || a.x - b.x);
  for (const item of ordered) {
    const w = Math.min(labelWidth(item.entry), width);
    const left = Math.min(Math.max(0, item.x - Math.min(18, w / 2)), width - w);
    const lane = taken.findIndex((list) => list.every(([a, b]) => left + w + gap <= a || left >= b + gap));
    if (lane < 0) { rest.push(item); continue; }
    taken[lane].push([left, left + w]);
    items.push({ ...item, left, lane, width: w });
  }
  const groups = [];
  for (const item of rest.sort((a, b) => a.x - b.x)) {
    const last = groups[groups.length - 1];
    if (last && item.x - last.start < groupWidth + gap) { last.entries.push(item.entry); last.end = item.x; } else groups.push({ entries: [item.entry], start: item.x, end: item.x });
  }
  let free = 0;
  for (const group of groups) {
    group.x = (group.start + group.end) / 2;
    group.left = Math.max(free, Math.min(width - groupWidth, Math.max(0, group.x - groupWidth / 2)));
    free = group.left + groupWidth + gap;
  }
  // Push back from the right edge if the last groups were shoved outside.
  let edge = width;
  for (const group of [...groups].reverse()) { group.left = Math.min(group.left, edge - groupWidth); edge = group.left - gap; }
  return { items, groups };
}

/** The entries closest to a time, measured on the readable scale by the caller's distance function. */
export const nearest = (entries, distance, count) => [...entries].sort((a, b) => distance(a) - distance(b) || b.importance - a.importance).slice(0, count);

/** The path of ids from a node or leaf up to the root of the tree. */
export function pathUp(id, nodes, leaves) {
  const parents = new Map([...nodes, ...leaves].map((n) => [n.id, n.parent]));
  const path = [];
  for (let at = id; at && parents.has(at) && path.length < 100; at = parents.get(at)) path.push(at);
  return path;
}
/** The nearest shared ancestor of two leaves, or null when they are the same or unknown. */
export function sharedAncestor(a, b, nodes, leaves) {
  if (a === b) return null;
  const up = new Set(pathUp(a, nodes, leaves));
  const id = pathUp(b, nodes, leaves).find((x) => up.has(x));
  return nodes.find((n) => n.id === id) ?? null;
}
