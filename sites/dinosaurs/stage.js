// The picture at the top: draws the line-up on the ground and handles pointing, dragging and keys.
// What the line-up is lives in app.js; this file only shows it and reports what the reader wants.
import { getAnimal, nameOf } from "./animals.js?v=f4486934cb";
import { figure, s, textWidth } from "./figure.js?v=f4486934cb";
import { fill, metres, plain } from "./format.js?v=f4486934cb";
import { layout } from "./lineup.js?v=f4486934cb";

const LABEL_ROWS = 3;
const ROW = 15;
const FOOT = LABEL_ROWS * ROW + 8; // room under the ground for the names
const CLOSEST = 0.6; // metres across at full zoom
export const niceStep = (span) => {
  const raw = span / 5;
  const base = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * base).find((v) => v >= raw);
};

/** The scale (pixels per metre) and the metre at the left edge for a zoom from 0 (all) to 100 (closest). */
export function viewOf(scene, width, height, zoom, centre) {
  const pad = Math.max(0.03, (scene.right - scene.left) * 0.03);
  const across = scene.right - scene.left + 2 * pad;
  const whole = Math.min(width / across, (height - FOOT - 8) / Math.max(0.05, scene.top));
  const closest = Math.max(whole, width / CLOSEST);
  const scale = whole * (closest / whole) ** (zoom / 100);
  const seen = width / scale;
  const middle = (scene.left + scene.right) / 2;
  if (seen >= across) return { scale, left: middle - seen / 2, seen };
  const at = Math.min(scene.right + pad - seen / 2, Math.max(scene.left - pad + seen / 2, centre ?? middle));
  return { scale, left: at - seen / 2, seen };
}

/** Finds a row for every name so that none collide; null when they do not fit (unless forced). */
export function arrange(labels, width, words, force = false) {
  const ends = Array.from({ length: LABEL_ROWS }, () => -Infinity);
  const placed = [];
  for (const label of labels) {
    const text = words(label);
    const w = textWidth(text, 13, label.chosen) + 8;
    const at = Math.min(width - w / 2 - 2, Math.max(w / 2 + 2, label.x));
    let row = ends.findIndex((end) => end <= at - w / 2);
    if (row < 0 && !force) return null;
    if (row < 0) row = ends.indexOf(Math.min(...ends));
    ends[row] = at + w / 2;
    placed.push({ label, text, at, row });
  }
  return placed;
}
/** The zoom (0 to 100) that lets one item fill most of the picture. */
export function zoomOn(scene, item, width, height) {
  const whole = viewOf(scene, width, height, 0, null).scale;
  const closest = Math.max(whole, width / CLOSEST);
  const wanted = Math.min(width / (item.width * 1.3), (height - FOOT) / (item.height * 1.2));
  return closest <= whole * 1.001 ? 0 : Math.round(Math.min(100, Math.max(0, (100 * Math.log(wanted / whole)) / Math.log(closest / whole))));
}

export function makeStage(box, on) {
  const back = s("g", { class: "back", "aria-hidden": "true" });
  const items = s("g", {});
  const front = s("g", { class: "names", "aria-hidden": "true" });
  const svg = s("svg", { role: "group", "aria-describedby": "stage-help stage-summary", class: "stage-svg" }, back, items, front);
  box.replaceChildren(svg);
  const nodes = new Map(); // id → { key, g, body, hit }
  let now = null; // { state, view, scene, text … } of the latest drawing

  let drag = null;
  function draw({ state, chosen, zoom, centre, lang, t }) {
    const width = Math.max(120, box.clientWidth);
    const height = Math.max(120, box.clientHeight);
    const scene = layout(state);
    const view = drag?.id && drag.moved ? drag.view : viewOf(scene, width, height, zoom, centre); // still while an animal is dragged
    const ground = height - FOOT;
    const X = (m) => (m - view.left) * view.scale;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("aria-label", t.stageLabel);
    now = { view, scene, ground, width };

    // Lines for the height, and a bar for the length.
    const step = niceStep(Math.min(view.seen, (ground / view.scale) * 2));
    back.replaceChildren(s("rect", { class: "sky", width, height: ground }), s("rect", { class: "soil", y: ground, width, height: FOOT }));
    for (let m = step; m * view.scale < ground - 6; m += step) {
      const y = ground - m * view.scale;
      back.append(s("line", { class: "grid", x1: 0, x2: width, y1: y, y2: y }), s("text", { class: "grid-text", x: 4, y: y - 3 }, m < 1 ? metres(m, lang) : `${plain(m, lang)} m`));
    }

    // The animals. The groups are kept from one drawing to the next, so that the focus stays.
    const wanted = new Set(state.items.map((i) => i.id));
    for (const [id, node] of nodes) if (!wanted.has(id)) { node.g.remove(); nodes.delete(id); }
    const labels = [];
    for (const item of scene.list) {
      const key = `${item.old}:${state.feathers}`;
      let node = nodes.get(item.id);
      if (!node) {
        node = { g: s("g", { class: "item", tabindex: "0", role: "button", "data-item": item.id }), hit: s("rect", { class: "hit" }) };
        node.g.append(node.hit);
        nodes.set(item.id, node);
        items.append(node.g);
      }
      if (node.key !== key) {
        node.body?.remove();
        node.body = figure(item.id, { old: item.old, feathers: state.feathers });
        node.g.append(node.body);
        node.key = key;
      }
      const k = item.k * view.scale;
      const x = X(item.x);
      const w = item.width * view.scale;
      const h = item.height * view.scale;
      node.body.setAttribute("transform", item.turned ? `translate(${x + w} ${ground}) scale(${-k} ${k})` : `translate(${x} ${ground}) scale(${k})`);
      const [hw, hh] = [Math.max(44, w), Math.max(44, h)];
      for (const [name, value] of Object.entries({ x: x + w / 2 - hw / 2, y: ground - hh, width: hw, height: hh })) node.hit.setAttribute(name, value);
      const animal = getAnimal(item.id);
      const name = animal ? nameOf(animal, lang) : t.props[item.id];
      const size = animal ? metres(item.measure, lang) : item.id === "human" ? `${state.human} cm` : `${plain(item.measure, lang)} m`;
      node.g.setAttribute("aria-label", fill(t.itemLabel, { name, size, height: metres(item.height, lang) }));
      node.g.setAttribute("aria-pressed", String(item.id === chosen));
      node.g.classList.toggle("chosen", item.id === chosen);
      node.g.dataset.width = item.width.toFixed(4);
      node.g.dataset.height = item.height.toFixed(4);
      if (x + w > 0 && x < width) labels.push({ name, size, x: Math.min(width - 4, Math.max(4, x + w / 2)), chosen: item.id === chosen, h, w, left: x, order: -item.height });
    }
    // The low ones stand in front. Only moved when the order has changed, since moving drops the focus.
    const order = [...scene.list].sort((a, b) => b.height - a.height).map((i) => nodes.get(i.id).g);
    if (order.some((g, i) => items.children[i] !== g)) {
      const focused = items.contains(document.activeElement) ? document.activeElement : null;
      items.append(...order);
      focused?.focus({ preventScroll: true });
    }

    // Names under the ground, in up to three rows so that they do not collide.
    front.replaceChildren();
    labels.sort((a, b) => a.x - b.x);
    const placed = arrange(labels, width, (l) => `${l.name} ${l.size}`) ?? arrange(labels, width, (l) => (l.chosen ? `${l.name} ${l.size}` : l.name)) ?? arrange(labels, width, (l) => l.name, true);
    for (const { label, text, at, row } of placed) {
      const y = ground + 14 + row * ROW;
      if (row) front.prepend(s("line", { class: "leader", x1: label.x, x2: label.x, y1: ground + 1, y2: y - 11 }));
      front.append(s("text", { class: label.chosen ? "name chosen" : "name", x: at, y, "text-anchor": "middle" }, text));
    }
    front.append(...front.querySelectorAll(".chosen")); // on top, so that no rim covers its line
    if (!scene.list.length) front.append(s("text", { class: "name", x: width / 2, y: ground / 2, "text-anchor": "middle" }, t.stageEmpty));
    return { seen: view.seen, centre: view.left + view.seen / 2, scene };
  }

  // --- Pointing and dragging -------------------------------------------------------------------------------
  const itemAt = (event) => {
    const list = document.elementsFromPoint(event.clientX, event.clientY).filter((el) => items.contains(el));
    return (list.find((el) => el.tagName !== "rect") ?? list[0])?.closest(".item") ?? null;
  };
  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !now) return;
    const g = itemAt(event);
    drag = { id: g?.dataset.item ?? null, x: event.clientX, from: event.clientX, view: now.view, scale: now.view.scale * (svg.getBoundingClientRect().width / now.width), moved: false, pointer: event.pointerId };
    svg.setPointerCapture(event.pointerId);
    if (g) { on.choose(drag.id); g.focus({ preventScroll: true }); event.preventDefault(); }
  });
  svg.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 4) return;
    const first = !drag.moved;
    drag.moved = true;
    drag.x = event.clientX;
    if (drag.id) on.move(drag.id, (event.clientX - drag.from) / drag.scale, first);
    else on.pan(-dx / drag.scale);
  });
  const stop = (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const done = drag.moved && drag.id;
    drag = null;
    if (done) on.settled();
  };
  svg.addEventListener("pointerup", stop);
  svg.addEventListener("pointercancel", stop);
  svg.addEventListener("keydown", (event) => {
    const g = event.target.closest?.(".item");
    if (!g || event.ctrlKey || event.metaKey || event.altKey) return;
    const id = g.dataset.item;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") on.step(id, event.key === "ArrowLeft" ? -1 : 1, event.shiftKey);
    else if (event.key === "Delete" || event.key === "Backspace") on.remove(id);
    else if (event.key === "Enter" || event.key === " ") on.choose(id);
    else return;
    event.preventDefault();
  });
  svg.addEventListener("focusin", (event) => { const g = event.target.closest?.(".item"); if (g && !drag) on.choose(g.dataset.item); });
  return { draw, seen: () => now?.view.seen ?? 1, size: () => [Math.max(120, box.clientWidth), Math.max(120, box.clientHeight)], focus: (id) => nodes.get(id)?.g.focus({ preventScroll: true }) };
}

/** What the picture shows, as one sentence for screen readers. */
export function describe(state, scene, lang, t) {
  if (!scene.list.length) return t.stageEmpty;
  const list = [...scene.list].sort((a, b) => a.x - b.x).map((i) => {
    const animal = getAnimal(i.id);
    return fill(t.summaryItem, { name: animal ? nameOf(animal, lang) : t.props[i.id], size: i.id === "human" ? `${state.human} cm` : `${plain(Math.round(i.measure * 100) / 100, lang)} m` });
  });
  return fill(t.summary, { list: list.join("; ") });
}
