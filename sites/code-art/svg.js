// Builds an SVG file from a scene. The output is assembled only from numbers (checked to be
// finite) and colours looked up in the palette by an allowlisted key (checked to be "#rrggbb"),
// inside a fixed set of tags and attributes. No text from the visitor's code can appear in it:
// the scene holds no text, and anything that is not a number or a known key is rejected.
//
// Scene items:
//   L  line        { x1, y1, x2, y2, s, w, a }
//   P  path        { p: [x, y, ...], s, w, a, f, fa, z (closed), q (smooth) }
//   C  circle      { x, y, r, f, fa, s, w, a }
//   R  rectangle   { x, y, rw, rh, f, fa, rr }
//   M  polylines   { ls: [[x, y, ...], ...], s, w, a }
//   S  segments    { seg: [x1, y1, x2, y2, ...], s, w, a }
//   CS circles     { c: [x, y, r, ...], f, fa, s, w, a }
// s / f are colour keys for stroke / fill (or null), w is the stroke width, a / fa opacities.
import { COLOR_KEYS } from "./palettes.js?v=f291e9a2d1";

const KEYS = new Set(COLOR_KEYS);
const HEX = /^#[0-9a-f]{6}$/;

export function svgNumber(v) {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new TypeError("not a finite number");
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
}

function colour(palette, key) {
  if (typeof key !== "string" || !KEYS.has(key)) throw new TypeError("unknown colour key");
  const value = palette[key];
  if (typeof value !== "string" || !HEX.test(value)) throw new TypeError("invalid colour");
  return value;
}

const opacity = (name, v) => {
  const a = Math.min(1, Math.max(0, typeof v === "number" ? v : 1));
  return a < 1 ? ` ${name}="${svgNumber(a)}"` : "";
};

function strokeAttrs(palette, item) {
  if (!item.s) return "";
  return ` stroke="${colour(palette, item.s)}" stroke-width="${svgNumber(item.w)}"${opacity("stroke-opacity", item.a)}`;
}

function fillAttrs(palette, item) {
  if (!item.f) return "";
  return ` fill="${colour(palette, item.f)}"${opacity("fill-opacity", item.fa)}`;
}

function pointsOf(p) {
  if (!Array.isArray(p) || p.length < 4 || p.length % 2) throw new TypeError("bad point list");
  return p.map(svgNumber);
}

function straightData(p, close) {
  const n = pointsOf(p);
  let d = `M${n[0]} ${n[1]}`;
  for (let i = 2; i < n.length; i += 2) d += `L${n[i]} ${n[i + 1]}`;
  return close ? `${d}Z` : d;
}

function smoothData(p) {
  const n = pointsOf(p);
  const count = n.length / 2;
  if (count < 3) return straightData(p, false);
  let d = `M${n[0]} ${n[1]}`;
  for (let i = 1; i < count - 1; i++) {
    d += `Q${n[i * 2]} ${n[i * 2 + 1]} ${svgNumber((p[i * 2] + p[i * 2 + 2]) / 2)} ${svgNumber((p[i * 2 + 1] + p[i * 2 + 3]) / 2)}`;
  }
  return `${d}L${n[n.length - 2]} ${n[n.length - 1]}`;
}

function itemSvg(palette, item) {
  const N = svgNumber;
  switch (item.t) {
    case "L":
      return `<line x1="${N(item.x1)}" y1="${N(item.y1)}" x2="${N(item.x2)}" y2="${N(item.y2)}"${strokeAttrs(palette, item)}/>`;
    case "P":
      return `<path d="${item.q ? smoothData(item.p) : straightData(item.p, Boolean(item.z))}"${fillAttrs(palette, item)}${strokeAttrs(palette, item)}/>`;
    case "C":
      return `<circle cx="${N(item.x)}" cy="${N(item.y)}" r="${N(item.r)}"${fillAttrs(palette, item)}${strokeAttrs(palette, item)}/>`;
    case "R":
      return `<rect x="${N(item.x)}" y="${N(item.y)}" width="${N(Math.max(0, item.rw))}" height="${N(Math.max(0, item.rh))}"${item.rr > 0 ? ` rx="${N(item.rr)}"` : ""}${fillAttrs(palette, item)}/>`;
    case "M": {
      const d = item.ls.filter((p) => p.length >= 4).map((p) => straightData(p, false)).join("");
      return d ? `<path d="${d}"${strokeAttrs(palette, item)}/>` : "";
    }
    case "S": {
      const seg = item.seg;
      if (!seg || seg.length % 4) throw new TypeError("bad segment list");
      if (!seg.length) return "";
      let d = "";
      for (let i = 0; i < seg.length; i += 4) d += `M${N(seg[i])} ${N(seg[i + 1])}L${N(seg[i + 2])} ${N(seg[i + 3])}`;
      return `<path d="${d}"${strokeAttrs(palette, item)}/>`;
    }
    case "CS": {
      if (!item.c.length) return "";
      if (item.c.length % 3) throw new TypeError("bad circle list");
      let body = "";
      for (let i = 0; i < item.c.length; i += 3) body += `<circle cx="${N(item.c[i])}" cy="${N(item.c[i + 1])}" r="${N(item.c[i + 2])}"/>`;
      return `<g${fillAttrs(palette, item)}${strokeAttrs(palette, item)}>${body}</g>`;
    }
    default:
      throw new TypeError("unknown item type");
  }
}

/** The scene as a complete SVG document (a string). Throws on anything unexpected. */
export function sceneToSvg(scene, palette) {
  const N = svgNumber;
  const W = N(scene.width);
  const H = N(scene.height);
  const bg = scene.background;
  const parts = [
    `<?xml version="1.0" encoding="UTF-8"?>\n`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    `<defs><radialGradient id="bg" gradientUnits="userSpaceOnUse" cx="${N(bg.cx)}" cy="${N(bg.cy)}" r="${N(bg.r)}">`,
    `<stop offset="0" stop-color="${colour(palette, bg.inner)}"/><stop offset="1" stop-color="${colour(palette, bg.outer)}"/>`,
    `</radialGradient></defs>`,
    `<rect width="${W}" height="${H}" fill="url(#bg)"/>`,
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">`,
  ];
  for (const item of scene.items) parts.push(itemSvg(palette, item));
  parts.push(`</g></svg>\n`);
  return parts.join("");
}
