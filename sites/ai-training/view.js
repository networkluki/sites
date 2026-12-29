// Everything the experiments share when they draw: the canvas, colours, lines, labels and diagrams.

// The stage is dark in both themes.
export const INK = Object.freeze({
  bg: "#07080f", text: "#f0eef8", dim: "#a9a6bd", grid: "#2b2b3f",
  ai: "#b9a4ff", human: "#ffb45c", good: "#7fe0b0", bad: "#ff7b69", faint: "#6d6a80",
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
  /** Text with a dark edge (unless it stands on a colour), moved so that it stays inside the box. */
  p.label = (text, x, y, { color = INK.text, align = "center", box = null, size = p.font, bold = false, edge = true } = {}) => {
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
    if (edge) g.strokeText(text, left, top);
    g.fillStyle = color;
    g.fillText(text, left, top);
  };
  /** Text that is broken into at most `most` lines; the last one gets an ellipsis if something is left. */
  p.lines = (text, x, y, width, { most = 3, size = p.font, bold = false, color = INK.text } = {}) => {
    g.font = `${bold ? 600 : 400} ${size}px "Space Grotesk", system-ui, sans-serif`;
    const rows = [""];
    for (const word of text.split(" ")) {
      const next = `${rows.at(-1)} ${word}`.trim();
      if (rows.at(-1) && g.measureText(next).width > width) rows.push(word);
      else rows[rows.length - 1] = next;
    }
    rows.slice(0, most).forEach((row, i) => p.label(i === most - 1 && rows.length > most ? `${row} …` : row, x, y + i * size * 1.35, { align: "left", size, bold, color }));
  };
  /** A sign in the middle of a dot. */
  p.mark = (sign, x, y, size) => {
    g.font = `600 ${size}px "Space Grotesk", system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = INK.bg;
    g.fillText(sign, x, y + 1);
    g.textBaseline = "alphabetic";
  };
  /** A frame for a diagram. Returns functions from values to pixels. */
  p.diagram = ({ x: [x0, x1], y: [y0, y1], xLabel, yLabel, area: s = p.side }) => {
    const f = { x: s.x + 34, y: s.y + 34, w: s.w - 54, h: s.h - 72 };
    p.path([[f.x, f.y], [f.x, f.y + f.h], [f.x + f.w, f.y + f.h]], { stroke: INK.dim, width: 1 });
    p.label(yLabel, f.x - 14, f.y - 12, { color: INK.dim, align: "left", size: p.font - 1 });
    p.label(xLabel, f.x + f.w, f.y + f.h + 24, { color: INK.dim, align: "right", size: p.font - 1 });
    return { ...f, box: f, px: (v) => f.x + ((v - x0) / (x1 - x0)) * f.w, py: (v) => f.y + f.h - ((v - y0) / (y1 - y0)) * f.h };
  };
  return p;
}
