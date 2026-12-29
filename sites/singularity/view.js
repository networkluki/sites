// Everything the experiments share when they draw: the canvas, colours, labels and the river of space.
import { flow } from "./physics.js?v=57bb2271b2";

// The stage shows space, so it is dark in both themes.
export const INK = Object.freeze({
  bg: "#07080f", text: "#f0eef8", dim: "#a9a6bd", grid: "#2b2b3f", star: "#ffb45c", hot: "#fff0d0",
  horizon: "#b9a4ff", point: "#ff6b57", light: "#ffe27a", free: "#7fe0b0", flow: "#6fb1ff", fast: "#ff9d5c",
});
export const TAU = Math.PI * 2;

export function makePainter(canvas) {
  const g = canvas.getContext("2d");
  const p = { g, w: 0, h: 0, main: null, side: null, font: 14 };
  p.resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(p, { w, h, font: w < 520 ? 13 : 15 });
    // The picture and the diagram stand side by side when there is room, otherwise on top of each other.
    if (w > h * 1.25) {
      const split = Math.round(w * 0.58);
      p.main = { x: 0, y: 0, w: split, h };
      p.side = { x: split, y: 0, w: w - split, h };
    } else {
      const split = Math.round(h * 0.56);
      p.main = { x: 0, y: 0, w, h: split };
      p.side = { x: 0, y: split, w, h: h - split };
    }
    return true;
  };
  p.clear = () => {
    g.globalAlpha = 1;
    g.setLineDash([]);
    g.fillStyle = INK.bg;
    g.fillRect(0, 0, p.w, p.h);
  };
  p.clip = (box, draw) => {
    g.save();
    g.beginPath();
    g.rect(box.x, box.y, box.w, box.h);
    g.clip();
    draw();
    g.restore();
  };
  p.circle = (x, y, r, { stroke, fill, width = 1.5, dash = [], alpha = 1 } = {}) => {
    if (!(r > 0)) return;
    g.globalAlpha = alpha;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.setLineDash(dash);
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.stroke();
      g.setLineDash([]);
    }
    g.globalAlpha = 1;
  };
  p.path = (points, { stroke = INK.text, width = 2, dash = [], alpha = 1, fill = null } = {}) => {
    if (points.length < 2) return;
    g.globalAlpha = alpha;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    } else {
      g.setLineDash(dash);
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.lineJoin = "round";
      g.stroke();
      g.setLineDash([]);
    }
    g.globalAlpha = 1;
  };
  /** Text with a dark edge, moved so that it stays inside the box. */
  p.label = (text, x, y, { color = INK.text, align = "center", box = null, size = p.font, bold = false } = {}) => {
    g.font = `${bold ? 600 : 400} ${size}px "Space Grotesk", system-ui, sans-serif`;
    const w = g.measureText(text).width;
    let left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    const area = box ?? { x: 0, y: 0, w: p.w, h: p.h };
    left = Math.max(area.x + 6, Math.min(left, area.x + area.w - w - 6));
    const top = Math.max(area.y + size, Math.min(y, area.y + area.h - 6));
    g.textAlign = "left";
    g.lineWidth = 4;
    g.lineJoin = "round";
    g.strokeStyle = INK.bg;
    g.strokeText(text, left, top);
    g.fillStyle = color;
    g.fillText(text, left, top);
  };
  p.zigzag = (x, y0, y1, color = INK.point) => {
    const points = [];
    for (let y = y0, i = 0; y > y1; y -= 5, i += 1) points.push([x + (i % 2 ? 3 : -3), y]);
    p.path(points, { stroke: color, width: 2 });
  };
  /** A frame for a diagram. Returns functions from values to pixels. */
  p.diagram = ({ x: [x0, x1], y: [y0, y1], xLabel, yLabel }) => {
    const s = p.side;
    const f = { x: s.x + 34, y: s.y + 34, w: s.w - 54, h: s.h - 72 };
    p.path([[f.x, f.y], [f.x, f.y + f.h], [f.x + f.w, f.y + f.h]], { stroke: INK.dim, width: 1 });
    p.label(yLabel, f.x - 14, f.y - 12, { color: INK.dim, align: "left", size: p.font - 1 });
    p.label(xLabel, f.x + f.w, f.y + f.h + 24, { color: INK.dim, align: "right", size: p.font - 1 });
    return { ...f, box: f, px: (v) => f.x + ((v - x0) / (x1 - x0)) * f.w, py: (v) => f.y + f.h - ((v - y0) / (y1 - y0)) * f.h };
  };
  return p;
}

/** Repeatable "random" numbers, so that the same picture comes back every time. */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Motes that drift with space towards the centre. They move faster than light inside the horizon. */
export function makeRiver(count, reach) {
  const random = dice(7);
  const motes = Array.from({ length: count }, () => ({ r: reach * Math.sqrt(random()), a: random() * TAU }));
  return {
    step(dt) {
      for (const m of motes) {
        // Exact for this flow: r^(3/2) falls evenly with time.
        const left = m.r ** 1.5 - 1.5 * Math.SQRT2 * dt;
        if (left > 0.01) m.r = left ** (2 / 3);
        else Object.assign(m, { r: reach * (0.9 + 0.1 * random()), a: random() * TAU });
      }
    },
    draw(p, cx, cy, scale, alpha = 0.75) {
      for (const m of motes) {
        const v = flow(m.r);
        const tail = Math.min(0.1 + 0.16 * v, m.r);
        const [c, s] = [Math.cos(m.a) * scale, Math.sin(m.a) * scale];
        p.path([[cx + c * m.r, cy + s * m.r], [cx + c * (m.r + tail), cy + s * (m.r + tail)]], { stroke: m.r < 2 ? INK.fast : INK.flow, width: 1.4, alpha: alpha * (m.r < 2 ? 0.9 : 0.6) });
      }
    },
  };
}
/** The horizon seen from above, with its dark inside and the centre. */
export function drawHole(p, cx, cy, scale, t) {
  p.circle(cx, cy, 2 * scale, { fill: "#000", alpha: 0.55 });
  p.circle(cx, cy, 2 * scale, { stroke: INK.horizon, width: 2.5 });
  p.circle(cx, cy, 4, { fill: INK.point });
  p.label(t.word.horizon, cx, cy - 2 * scale - 8, { color: INK.horizon, box: p.main });
  p.label(t.word.singularity, cx, cy + 22, { color: INK.point, box: p.main });
}
