// Weather icons drawn as inline SVG with DOM APIs. Colours come from classes
// in style.css, so the icons follow the light and dark themes.

import { iconKind } from "./wmo.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export function svgEl(name, attrs = {}, parent = null) {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  if (parent) parent.append(el);
  return el;
}

function sun(g, cx, cy, r) {
  const group = svgEl("g", { class: "i-sun" }, g);
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    svgEl("line", {
      x1: (cx + Math.cos(a) * (r + 4)).toFixed(1),
      y1: (cy + Math.sin(a) * (r + 4)).toFixed(1),
      x2: (cx + Math.cos(a) * (r + 9)).toFixed(1),
      y2: (cy + Math.sin(a) * (r + 9)).toFixed(1),
    }, group);
  }
  svgEl("circle", { cx, cy, r }, group);
}

function moon(g, cx, cy, r) {
  // Crescent: a disc with a second, offset disc cut out of it.
  const d = `M${cx + r * 0.2} ${cy - r} A${r} ${r} 0 1 0 ${cx + r} ${cy + r * 0.35} A${r * 0.8} ${r * 0.8} 0 1 1 ${cx + r * 0.2} ${cy - r} Z`;
  svgEl("path", { class: "i-moon", d }, g);
}

function cloud(g, dx = 0, dy = 0, scale = 1, tone = "") {
  const group = svgEl("g", { class: `i-cloud ${tone}`.trim(), transform: `translate(${dx} ${dy}) scale(${scale})` }, g);
  svgEl("circle", { cx: 24, cy: 36, r: 10 }, group);
  svgEl("circle", { cx: 36, cy: 29, r: 13 }, group);
  svgEl("circle", { cx: 47, cy: 37, r: 9 }, group);
  svgEl("rect", { x: 14, y: 36, width: 42, height: 10, rx: 5 }, group);
}

function rain(g, count, heavy = false) {
  const group = svgEl("g", { class: "i-rain" }, g);
  for (let i = 0; i < count; i += 1) {
    const x = 22 + i * (24 / Math.max(1, count - 1));
    svgEl("line", { x1: x, y1: 50, x2: x - 4, y2: heavy ? 61 : 58 }, group);
  }
}

function drops(g) {
  const group = svgEl("g", { class: "i-drop" }, g);
  for (const [x, y] of [[22, 52], [32, 56], [42, 52], [27, 60], [37, 61]]) svgEl("circle", { cx: x, cy: y, r: 1.8 }, group);
}

function flakes(g) {
  const group = svgEl("g", { class: "i-snow" }, g);
  for (const [x, y] of [[22, 53], [34, 57], [46, 53], [28, 61], [40, 62]]) {
    svgEl("circle", { cx: x, cy: y, r: 2.4 }, group);
  }
}

function ice(g) {
  const group = svgEl("g", { class: "i-ice" }, g);
  for (const [x, y] of [[27, 58], [41, 58]]) svgEl("rect", { x: x - 2.5, y: y - 2.5, width: 5, height: 5, transform: `rotate(45 ${x} ${y})` }, group);
}

function fogLines(g) {
  const group = svgEl("g", { class: "i-fog" }, g);
  for (const [y, x1, x2] of [[46, 12, 52], [53, 18, 56], [60, 10, 46]]) svgEl("line", { x1, y1: y, x2, y2: y }, group);
}

function bolt(g) {
  svgEl("path", { class: "i-bolt", d: "M34 44 L27 56 L33 56 L29 64 L40 51 L34 51 L38 44 Z" }, g);
}

function sky(g, night, cx, cy, r) {
  if (night) moon(g, cx, cy, r);
  else sun(g, cx, cy, r);
}

// Returns an <svg> for a WMO code. Decorative: the code's description is always shown as text nearby.
export function createIcon(code, isDay = true, className = "icon") {
  const { kind, night } = iconKind(code, isDay);
  const svg = svgEl("svg", { viewBox: "0 0 64 64", class: `${className} icon-${kind}`, "aria-hidden": "true", focusable: "false" });
  switch (kind) {
    case "clear":
      sky(svg, night, 32, 32, 12);
      break;
    case "mostly-clear":
      sky(svg, night, 28, 26, 11);
      cloud(svg, 18, 18, 0.7);
      break;
    case "partly-cloudy":
      sky(svg, night, 24, 22, 10);
      cloud(svg, 4, 6, 0.95);
      break;
    case "overcast":
      cloud(svg, -8, -6, 0.8, "far");
      cloud(svg, 2, 4, 1);
      break;
    case "fog":
      cloud(svg, 2, -8, 0.9, "far");
      fogLines(svg);
      break;
    case "drizzle":
      cloud(svg, 0, -4);
      drops(svg);
      break;
    case "rain":
      cloud(svg, 0, -4, 1, "dark");
      rain(svg, 4);
      break;
    case "freezing":
      cloud(svg, 0, -4, 1, "dark");
      rain(svg, 3);
      ice(svg);
      break;
    case "snow":
      cloud(svg, 0, -4);
      flakes(svg);
      break;
    case "showers":
      sky(svg, night, 20, 18, 9);
      cloud(svg, 4, -2, 0.95, "dark");
      rain(svg, 3, true);
      break;
    case "snow-showers":
      sky(svg, night, 20, 18, 9);
      cloud(svg, 4, -2, 0.95);
      flakes(svg);
      break;
    case "thunder":
      cloud(svg, 0, -6, 1, "storm");
      bolt(svg);
      break;
    default: {
      cloud(svg, 0, -2, 1, "far");
      const text = svgEl("text", { x: 35, y: 45, "text-anchor": "middle", class: "i-unknown" }, svg);
      text.textContent = "?";
    }
  }
  return svg;
}
