// The picture of the town on a canvas. Each state has its own shape as well as its own colour.
import { labelHeight } from "./map.js?v=337c859c29";
import { D, E, I, R, isIsolated, isProtected } from "./town.js?v=337c859c29";

export const STATES = Object.freeze(["s", "e", "i", "r", "v", "d"]);

/** Adds the outline of a state's symbol around (x, y) to the path. */
function trace(ctx, key, x, y, r) {
  if (key === "e") {
    const q = r * 1.25;
    ctx.moveTo(x, y - q);
    ctx.lineTo(x + q, y);
    ctx.lineTo(x, y + q);
    ctx.lineTo(x - q, y);
    ctx.closePath();
  } else if (key === "i") {
    const q = r * 1.6;
    ctx.moveTo(x, y - q);
    ctx.lineTo(x + q, y + q * 0.8);
    ctx.lineTo(x - q, y + q * 0.8);
    ctx.closePath();
  } else if (key === "r") ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  else if (key === "d") {
    const q = r * 0.8;
    ctx.moveTo(x - q, y - q);
    ctx.lineTo(x + q, y + q);
    ctx.moveTo(x + q, y - q);
    ctx.lineTo(x - q, y + q);
  } else {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, 2 * Math.PI);
  }
}
/** Draws many people of one state at once. */
export function group(ctx, key, list, xs, ys, r, colours) {
  if (!list.length) return;
  ctx.beginPath();
  for (const i of list) trace(ctx, key, xs[i], ys[i], r);
  if (key === "s" || key === "d") {
    ctx.strokeStyle = colours[key];
    ctx.lineWidth = Math.max(1.1, r * 0.42);
    ctx.stroke();
  } else {
    ctx.fillStyle = colours[key];
    ctx.fill();
  }
}

/** o: { plan, x, y, colours, names: { school, work, shop, towns }, dim } */
export function drawTown(ctx, width, height, town, s, o) {
  const { plan, colours } = o;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = colours.ground;
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  if (town.towns === 2) {
    const [a, b] = plan.towns;
    ctx.fillStyle = colours.gap;
    if (a.y === b.y) ctx.fillRect(a.x + a.w + 4, 0, 2, height);
    else ctx.fillRect(0, a.y + a.h + 4, width, 2);
  }
  if (town.setup !== "mixed") {
    town.places.forEach((p, id) => {
      const b = plan.boxes[id];
      const shut = (p.kind === "school" && s.school) || (p.kind === "work" && s.work) || (p.kind === "shop" && s.shops);
      ctx.fillStyle = p.kind === "home" ? colours.home : colours.building;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      if (p.kind === "home") return;
      ctx.strokeStyle = colours.edge;
      ctx.lineWidth = 1;
      ctx.setLineDash(shut ? [4, 3] : []);
      ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      ctx.setLineDash([]);
      if (!labelHeight(b)) return;
      ctx.fillStyle = colours.text;
      ctx.font = '11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const name = shut ? o.names.closed : o.names[p.kind];
      if (ctx.measureText(name).width <= b.w - 4) ctx.fillText(name, b.x + 3, b.y + 2);
    });
  }
  const lists = { s: [], e: [], i: [], r: [], v: [], d: [] };
  const rings = [];
  for (let i = 0; i < town.n; i += 1) {
    const state = town.state[i];
    if (state === E) lists.e.push(i);
    else if (state === I) {
      lists.i.push(i);
      if (isIsolated(town, i, s)) rings.push(i);
    } else if (state === R) lists.r.push(i);
    else if (state === D) lists.d.push(i);
    else lists[isProtected(town, i, s) ? "v" : "s"].push(i);
  }
  for (const key of ["d", "s", "v", "r", "e", "i"]) group(ctx, key, lists[key], o.x, o.y, plan.radius, colours);
  if (rings.length) {
    ctx.beginPath();
    const q = plan.radius * 2.3;
    for (const i of rings) ctx.rect(o.x[i] - q, o.y[i] - q, 2 * q, 2 * q);
    ctx.strokeStyle = colours.i;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

/** The same symbols for the key beside the picture, as an SVG element. */
export function symbol(key) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "-10 -10 20 20");
  svg.setAttribute("class", `symbol symbol-${key}`);
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", {
    s: "M6 0A6 6 0 1 1-6 0A6 6 0 1 1 6 0Z", v: "M6 0A6 6 0 1 1-6 0A6 6 0 1 1 6 0Z", e: "M0-7.5L7.5 0L0 7.5L-7.5 0Z",
    i: "M0-8.5L8.5 6.5H-8.5Z", r: "M-5.5-5.5H5.5V5.5H-5.5Z", d: "M-5-5L5 5M5-5L-5 5",
  }[key]);
  svg.append(path);
  return svg;
}
