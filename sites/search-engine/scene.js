// The map of the invented web: pages as circles, links as arrows.
import { PAGES } from "./web.js?v=690a119c93";

export const INK = Object.freeze({ stage: "#12162a", link: "#4b567f", lit: "#8fb4ff", text: "#ffffff", dim: "#8c97bd", edge: "#070913", kept: "#5d86e6", queue: "#f4be62", closed: "#8c97bd", gone: "#ff8078", copy: "#c79bff", hidden: "#1a2038", found: "#63d391", now: "#ffffff" });
const PAD = 34;
export const place = (p, page) => [PAD + (page.at[0] / 100) * (p.w - 2 * PAD), 20 + (page.at[1] / 100) * (p.h - 52)];
/** The page that was pointed at, or null. */
export function hit(p, x, y) {
  const [id, d] = PAGES.map((page) => [page.id, Math.hypot(place(p, page)[0] - x, place(p, page)[1] - y)]).sort((a, b) => a[1] - b[1])[0];
  return d < 30 ? id : null;
}
/** size: how large each page is drawn, 0–1. marks: text in the circle. lit: pages to point out. */
export function drawWeb(p, { crawler, chosen, size, marks, lit, names }) {
  p.clear(INK.stage);
  const small = p.w < 520;
  const at = Object.fromEntries(PAGES.map((page) => [page.id, place(p, page)]));
  const r = Object.fromEntries(PAGES.map((page) => [page.id, size ? 6 + 20 * Math.sqrt(size[page.id] ?? 0) : small ? 9 : 12]));
  const state = (id) => crawler.state[id] ?? (crawler.queue.includes(id) ? "queue" : "hidden");
  for (const { id } of PAGES) {
    if (!["kept", "copy"].includes(state(id))) continue;
    for (const to of crawler.links(id)) {
      const [[ax, ay], [bx, by]] = [at[id], at[to]];
      const d = Math.hypot(bx - ax, by - ay);
      const [dx, dy] = [(bx - ax) / d, (by - ay) / d];
      const near = chosen && (chosen === id || chosen === to);
      const end = [bx - dx * (r[to] + 3), by - dy * (r[to] + 3)];
      const look = { stroke: near ? INK.lit : INK.link, width: near ? 2 : 1, alpha: chosen && !near ? 0.45 : 1 };
      p.path([[ax + dx * r[id], ay + dy * r[id]], end], look);
      p.path([[end[0] - dx * 7 - dy * 3.5, end[1] - dy * 7 + dx * 3.5], end, [end[0] - dx * 7 + dy * 3.5, end[1] - dy * 7 - dx * 3.5]], look);
    }
  }
  for (const { id } of PAGES) {
    const [x, y] = at[id];
    const what = state(id);
    const seen = what !== "hidden";
    const dull = lit && !lit.has(id);
    p.circle(x, y, r[id], { fill: what === "kept" ? (lit?.has(id) ? INK.found : INK.kept) : INK.hidden, stroke: id === chosen ? INK.now : seen ? INK[what] : INK.link, width: id === chosen ? 3 : seen ? 2.5 : 1, alpha: dull && seen ? 0.5 : 1 });
    if (crawler.now === id && crawler.queue.length) p.circle(x, y, r[id] + 5, { stroke: INK.now, width: 2 });
    const mark = marks?.[id] ?? { queue: "…", closed: "–", gone: "×", copy: "=", hidden: "?" }[what];
    if (mark) p.label(mark, x, y, { color: what === "kept" ? "#06122e" : INK.text, size: Math.max(11, Math.min(15, r[id] * 1.1)), bold: true });
    // On a small screen there is only room for the names that matter right now.
    const near = id === chosen || lit?.has(id) || (chosen && crawler.state[chosen] && crawler.links(chosen).includes(id));
    p.label(seen && (!small || near) ? names[id] : "", x, y + r[id] + 10, { color: dull ? INK.dim : INK.text, edge: INK.edge, size: small ? 11 : 13, bold: id === chosen });
  }
}
